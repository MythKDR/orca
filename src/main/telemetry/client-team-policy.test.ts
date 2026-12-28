import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import { getDefaultSettings } from '../../shared/orca-profiles/constants'
import type { Store } from '../persistence/loading-store/store'

const TEAM_ROOT = '/tmp/orca-telemetry-team-policy-test'
const PROFILE = {
  id: 'profile-1',
  name: 'Work',
  avatar: { kind: 'initials' as const, initials: 'W', color: 'neutral' as const },
  kind: 'cloud-linked' as const,
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  lastOpenedAt: 1_700_000_000_000,
  cloud: {
    userId: 'user-1',
    cloudProfileId: 'cp-1',
    email: 'alice@acme.com',
    activeOrgId: 'org-1',
    linkedAt: 1_700_000_000_000
  }
}

function makeTeamSession(disableTelemetry: boolean) {
  return {
    accessToken: 'test-access-token',
    refreshToken: 'test-refresh-token',
    expiresAt: 1_700_003_600_000,
    identity: {
      userId: 'user-1',
      cloudProfileId: 'cp-1'
    },
    organizations: [{ orgId: 'org-1', name: 'Acme', role: 'member' }],
    capabilities: {
      activeOrgId: 'org-1',
      orgName: 'Acme',
      orgSlug: 'acme',
      tier: 'enterprise' as const,
      flags: { team_settings: true },
      teamPolicy: { orgIds: ['org-1'], disableTelemetry },
      refreshedAt: 1_700_000_000_000
    }
  }
}

function makeStore(optedIn = true): Store {
  let settings: GlobalSettings = {
    ...getDefaultSettings('/home'),
    telemetry: {
      optedIn,
      installId: '11111111-1111-4111-8111-111111111111',
      existedBeforeTelemetryRelease: false
    }
  }
  const stub: Pick<Store, 'getActivityBarPosition' | 'getSettings' | 'updateSettings'> = {
    getActivityBarPosition: () => 'side',
    getSettings: () => settings,
    updateSettings: (patch: Partial<GlobalSettings>) => {
      settings = { ...settings, ...patch }
      return settings
    }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: stub implements the Store methods used by the client.
  return stub as unknown as Store
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('telemetry client live teamPolicy.disableTelemetry sync', () => {
  beforeEach(() => {
    vi.resetModules()
    for (const envVar of [
      'DO_NOT_TRACK',
      'ORCA_TELEMETRY_DISABLED',
      'CI',
      'GITHUB_ACTIONS',
      'GITLAB_CI',
      'CIRCLECI',
      'TRAVIS',
      'BUILDKITE',
      'JENKINS_URL',
      'TEAMCITY_VERSION'
    ]) {
      vi.stubEnv(envVar, '')
    }
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('re-enables telemetry when a live cloud disableTelemetry veto is lifted, and disables it when re-enabled', async () => {
    const { initializeActiveTeamProfile, observeActiveTeamSession } =
      await import('../orca-profiles/cloud-auth/active-team-capabilities')
    const applyInitialSession = initializeActiveTeamProfile(TEAM_ROOT, PROFILE)
    applyInitialSession(makeTeamSession(true))
    await flushMicrotasks()

    const { initTelemetry, isTelemetryEnabled, onTelemetryAvailable, shutdownTelemetry, track } =
      await import('./client')
    const { firstHookHeardObserver } = await import('./agent-hook-telemetry')

    const store = makeStore()
    initTelemetry(store, () => {})
    expect(store.getSettings().telemetry?.sharingWasOff).toBe(true)
    expect(store.getSettings().telemetry?.sharingResumedDay).toBeUndefined()
    expect(isTelemetryEnabled()).toBe(false)
    expect(firstHookHeardObserver.onHook).toBeNull()

    const availableListener = vi.fn()
    const stopListening = onTelemetryAvailable(availableListener)

    observeActiveTeamSession(TEAM_ROOT, PROFILE.id, makeTeamSession(false))
    await flushMicrotasks()

    expect(isTelemetryEnabled()).toBe(true)
    expect(firstHookHeardObserver.onHook).not.toBeNull()
    expect(availableListener).toHaveBeenCalledTimes(1)
    // Sharing resumed mid-session: stamp the day so activity from while it was off is never sent.
    expect(store.getSettings().telemetry?.sharingWasOff).toBe(false)
    expect(store.getSettings().telemetry?.sharingResumedDay).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(track('app_opened', {})).toBe(true)

    // Session refreshes without a consent change must not re-admit listeners.
    observeActiveTeamSession(TEAM_ROOT, PROFILE.id, makeTeamSession(false))
    await flushMicrotasks()
    expect(availableListener).toHaveBeenCalledTimes(1)

    observeActiveTeamSession(TEAM_ROOT, PROFILE.id, makeTeamSession(true))
    await flushMicrotasks()

    expect(isTelemetryEnabled()).toBe(false)
    expect(firstHookHeardObserver.onHook).toBeNull()
    expect(store.getSettings().telemetry?.sharingWasOff).toBe(true)
    expect(track('app_opened', {})).toBe(false)

    stopListening()
    await shutdownTelemetry()

    observeActiveTeamSession(TEAM_ROOT, PROFILE.id, makeTeamSession(false))
    await flushMicrotasks()
    expect(availableListener).toHaveBeenCalledTimes(1)
  })

  it('caps agent_hook_ran_long at once every two UTC days across restarts and skips it when telemetry is off', async () => {
    const { initTelemetry, shutdownTelemetry, track } = await import('./client')
    const { validate } = await import('./validator')
    const day0 = Date.UTC(2026, 11, 20, 12, 0, 0)
    const day0Number = Math.floor(day0 / 86_400_000)
    let now = day0
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => now)
    try {
      // Strict schema rejects identifiers, paths or payloads.
      expect(
        validate('agent_hook_ran_long', {
          agent: 'claude',
          stage: 'input',
          paneKey: 'tab:pane'
        }).ok
      ).toBe(false)

      const startClient = (store: Store): void => {
        initTelemetry(store, () => {})
      }

      // Opted out: never emits and never consumes the two-day window.
      const optedOutStore = makeStore(false)
      startClient(optedOutStore)
      expect(track('agent_hook_ran_long', { agent: 'claude', stage: 'input' })).toBe(false)
      expect(optedOutStore.getSettings().telemetry?.agentHookRanLongDay).toBeUndefined()
      await shutdownTelemetry()

      // Opted in: sends on day 0, drops repeat on day 0 and day +1 (even after restart), sends on day +2.
      const store = makeStore(true)
      startClient(store)
      expect(track('agent_hook_ran_long', { agent: 'claude', stage: 'input' })).toBe(true)
      expect(track('agent_hook_ran_long', { agent: 'antigravity', stage: 'listener' })).toBe(false)
      expect(store.getSettings().telemetry?.agentHookRanLongDay).toBe(day0Number)

      now = day0 + 86_400_000
      expect(track('agent_hook_ran_long', { agent: 'claude', stage: 'files' })).toBe(false)

      // Simulate restart on day +1: persisted day must still suppress day +1.
      await shutdownTelemetry()
      startClient(store)
      expect(track('agent_hook_ran_long', { agent: 'claude', stage: 'files' })).toBe(false)

      now = day0 + 2 * 86_400_000
      expect(track('agent_hook_ran_long', { agent: 'claude', stage: 'start' })).toBe(true)
      expect(store.getSettings().telemetry?.agentHookRanLongDay).toBe(day0Number + 2)
      await shutdownTelemetry()
    } finally {
      nowSpy.mockRestore()
    }
  })
})
