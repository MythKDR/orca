// Telemetry is admitted and validated locally; this fork has no network transport.
import { arch as osArch, platform as osPlatform, release as osRelease } from 'node:os'
import type * as events from '../../shared/telemetry/telemetry-event-classification'
import type { OptInVia } from '../../shared/telemetry/schemas/telemetry-property-schemas'
import type { TelemetryConsentState } from '../../shared/telemetry/telemetry-consent-types'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import type { Store } from '../persistence/loading-store/store'
import { onTeamCapabilitiesInvalidated } from '../orca-profiles/cloud-auth/active-team-capabilities'
import { setRolloutInstallId } from '../updater/rollout/rollout-flags'
import { consumeBurstToken, resetBurstCapsForSession } from './burst-cap'
import * as sampling from './event-sampling'
import * as openPerformanceSummary from './open-performance-summary'
import * as protectedMilestones from './protected-milestones'
import { bindAgentHookTelemetrySession, syncFirstHookHeardListener } from './agent-hook-telemetry'
import { getCohortAtEmit } from './cohort-classifier'
import { recordSharingAtLaunch, resolveConsent, telemetryWithOptIn } from './consent'
import { flushPickerAccepts, rollUpPickerAccept } from './picker-accept-rollup'
import * as remote from './remote-outcome-rollup'
import {
  resolveTrackedDashboardActive,
  saveDashboardActiveDay,
  shouldSkipPersistedDashboardActiveDay,
  trackedDashboardActiveDays
} from './agent-dashboard-active-days'
import { validate } from './validator'
import { createAppOpenedTracker, mergeAppOpenedProps } from './signing-provider'
import { createListenerSet } from '../../shared/collections/listener-set'

export type StartScheduler = (start: () => void) => void

export type TelemetryCaptureSink = (
  event: events.EventName,
  properties: Readonly<Record<string, unknown>>
) => void
let telemetryCaptureSinkForTests: TelemetryCaptureSink | null = null

export function _setTelemetryCaptureSinkForTests(sink: TelemetryCaptureSink | null): void {
  telemetryCaptureSinkForTests = sink
}

let storeRef: Store | null = null
let shuttingDown = false
let dailyRows = 0
const observationExpiries: Record<'item' | 'other', number[]> = { item: [], other: [] }
let stopObservingTeamCapabilities: (() => void) | null = null

const telemetryAdmissionListeners = createListenerSet()

const appOpened = createAppOpenedTracker(
  (platformProps) => {
    const tracked = track('app_opened', { ...getCohortAtEmit(), ...platformProps })
    if (tracked) {
      flushPickerAccepts(Date.now(), storeRef, track)
      remote.flushRemoteOutcomes()
    }
    return tracked
  },
  () => shuttingDown
)

export function initTelemetry(store: Store, _scheduleStart: StartScheduler): void {
  storeRef = store
  setRolloutInstallId(store.getSettings().telemetry?.installId ?? null)
  resetBurstCapsForSession()
  dailyRows = observationExpiries.item.length = observationExpiries.other.length = 0
  sampling.resetEventSamplingForSession()
  openPerformanceSummary.resetOpenPerformanceSummary()
  shuttingDown = false
  appOpened.reset()
  trackedDashboardActiveDays.clear()
  protectedMilestones.bindSession(store, () => {}, isTelemetryEnabled)
  remote.bindRemoteOutcomeSession(store, activeInstallId, track)
  bindAgentHookTelemetrySession(store, track, onTelemetryAvailable, isTelemetryEnabled)
  stopObservingTeamCapabilities?.()
  stopObservingTeamCapabilities = null
  recordSharingAtLaunch(store)
  openPerformanceSummary.bindOpenPerformanceSummary(store, isTelemetryEnabled, track)
  let lastEffective: TelemetryConsentState['effective'] = resolveConsent(
    store.getSettings()
  ).effective
  stopObservingTeamCapabilities = onTeamCapabilitiesInvalidated(() => {
    if (!storeRef) {
      return
    }
    recordSharingAtLaunch(storeRef)
    const effective = resolveConsent(storeRef.getSettings()).effective
    const becameEnabled = effective === 'enabled' && lastEffective !== 'enabled'
    lastEffective = effective
    if (effective !== 'enabled') {
      syncFirstHookHeardListener()
    } else if (becameEnabled) {
      telemetryAdmissionListeners.notify()
    }
  })
  telemetryAdmissionListeners.notify()
}

export const isTelemetryInitialized = (): boolean => storeRef !== null

export const telemetrySettings = (): GlobalSettings['telemetry'] | undefined =>
  storeRef?.getSettings().telemetry

function activeInstallId(): string | null {
  if (shuttingDown || !storeRef) {
    return null
  }
  return storeRef.getSettings().telemetry?.installId ?? null
}

export function isTelemetryEnabled(): boolean {
  return (
    !shuttingDown &&
    storeRef !== null &&
    resolveConsent(storeRef.getSettings()).effective === 'enabled'
  )
}

export const onTelemetryAvailable = telemetryAdmissionListeners.subscribe

export function track<N extends events.EventName>(name: N, props: events.EventProps<N>): boolean {
  if (shuttingDown || !storeRef) {
    return false
  }
  const installId = storeRef.getSettings().telemetry?.installId ?? null
  if (name === 'remote_outcome_observed') {
    const key = props && typeof props === 'object' && 'key' in props ? props.key : null
    const bucket = typeof key === 'string' && key.startsWith('bot_item_show_') ? 'item' : 'other'
    const expiries = observationExpiries[bucket]
    if (!installId || !remote.inCohort(installId) || performance.now() < (expiries.at(-30) ?? 0)) {
      return false
    }
    observationExpiries[bucket] = [...expiries.slice(-29), performance.now() + 60_000]
    const result = isTelemetryEnabled() && validate(name, props)
    return result && result.ok && remote.rollUpRemoteOutcome(result.props)
  }
  const now = Date.now()
  const installSampleRate = installId
    ? sampling.telemetryInstallSampleRate(name, props, installId)
    : undefined
  const sampleRate =
    installSampleRate ?? sampling.telemetryEventSampleRate(name, props, now, telemetrySettings)
  const sampledOut =
    sampleRate === 0 ||
    (installSampleRate === undefined && sampleRate < 1 && Math.random() >= sampleRate)
  const milestoneDay = protectedMilestones.observationDay(name)
  if (sampledOut && milestoneDay === null) {
    return false
  }

  const dashboardActive = resolveTrackedDashboardActive(name, props, now)
  if (dashboardActive?.alreadyTracked) {
    return false
  }

  const withinBudget =
    !sampledOut && (name === 'remote_outcomes_daily' ? dailyRows++ < 10 : consumeBurstToken(name))
  if (!withinBudget && milestoneDay === null) {
    return false
  }

  const settings = storeRef.getSettings()
  const consent = resolveConsent(settings)
  if (consent.effective !== 'enabled') {
    return false
  }

  const result = validate(name, props)
  if (!result.ok) {
    return false
  }
  if (milestoneDay !== null) {
    protectedMilestones.record(name, result.props, settings, milestoneDay)
  }
  if (!withinBudget) {
    return false
  }
  if (
    dashboardActive &&
    shouldSkipPersistedDashboardActiveDay(settings, dashboardActive.surface, dashboardActive.day)
  ) {
    return false
  }
  const captureProps =
    name === 'app_opened'
      ? mergeAppOpenedProps(result.props, settings, storeRef.getActivityBarPosition())
      : sampleRate < 1
        ? { ...result.props, sample_rate: sampleRate }
        : result.props
  if (name === 'native_chat_picker_item_accepted') {
    return rollUpPickerAccept(result.props, now, storeRef, track)
  }
  telemetryCaptureSinkForTests?.(name, {
    platform: osPlatform(),
    arch: osArch(),
    os_release: osRelease(),
    ...(installId ? { install_id: installId } : {}),
    ...captureProps
  })
  sampling.noteTelemetryEventQueued(name, result.props, now, storeRef)
  if (dashboardActive) {
    saveDashboardActiveDay(storeRef, settings, dashboardActive.surface, dashboardActive.day)
  }
  return true
}

export async function setOptIn(via: OptInVia, optedIn: boolean): Promise<void> {
  if (!storeRef) {
    return
  }
  const settings = storeRef.getSettings()
  storeRef.updateSettings(
    { telemetry: telemetryWithOptIn(settings, optedIn) },
    { notifyListeners: true }
  )
  if (!optedIn) {
    openPerformanceSummary.clearOpenPerformanceSummary()
    syncFirstHookHeardListener()
    remote.clearRemoteOutcomes()
    return
  }
  trackAppOpenedOnce()
  track('telemetry_opted_in', { via })
  telemetryAdmissionListeners.notify()
}

export const trackAppOpenedOnce = appOpened.trackOnce

export async function shutdownTelemetry(): Promise<void> {
  appOpened.flushPending()
  openPerformanceSummary.flushOpenPerformanceSummary()
  remote.flushRemoteOutcomes(true)
  shuttingDown = true
  dailyRows = observationExpiries.item.length = observationExpiries.other.length = 0
  bindAgentHookTelemetrySession(null)
  stopObservingTeamCapabilities?.()
  stopObservingTeamCapabilities = null
}

export function _setStoreForTests(store: Store | null): void {
  storeRef = store
  appOpened.reset()
}
