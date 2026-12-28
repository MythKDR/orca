// Typed renderer-side wrapper around the preload bridge: gives call sites EventMap type safety, while main stays the single validator.
// Security invariant: the renderer sends telemetry over IPC only; main validates and admits events.

import type {
  EventName,
  EventProps
} from '../../../../shared/telemetry/telemetry-event-classification'
import type { TelemetryConsentState } from '../../../../shared/telemetry/telemetry-consent-types'
import { utcDayIndex } from '../../../../shared/telemetry/telemetry-day'

let lastTerminalUserInputAt: number | null = null

/** Report admitted xterm input once a minute within each UTC day; main owns consent and daily deduplication. */
export function recordAdmittedTerminalUserInput(): void {
  const now = Date.now()
  if (
    lastTerminalUserInputAt !== null &&
    utcDayIndex(lastTerminalUserInputAt) === utcDayIndex(now) &&
    now >= lastTerminalUserInputAt &&
    now - lastTerminalUserInputAt < 60_000
  ) {
    return
  }
  try {
    const noteUserInput = window.api?.pty?.noteUserInput
    if (noteUserInput) {
      lastTerminalUserInputAt = now
      noteUserInput()
    }
  } catch (err) {
    console.warn('[telemetry] terminal user input IPC failed', err)
  }
}

// Why: the IPC boundary is untyped at runtime, so validate before the Privacy pane trusts a payload from main.
function isTelemetryConsentState(x: unknown): x is TelemetryConsentState {
  if (!x || typeof x !== 'object') {
    return false
  }
  const e = (x as { effective?: unknown }).effective
  if (e === 'enabled' || e === 'pending_banner') {
    return true
  }
  if (e === 'disabled') {
    const r = (x as { reason?: unknown }).reason
    return r === 'do_not_track' || r === 'orca_disabled' || r === 'ci' || r === 'user_opt_out'
  }
  return false
}

export function track<N extends EventName>(name: N, props: EventProps<N>): void {
  void trackWithResult(name, props)
}

// Undefined supports older bridges; false lets visible-use observations retry a rejected attempt.
export function trackWithResult<N extends EventName>(
  name: N,
  props: EventProps<N>
): Promise<boolean | void> {
  // Telemetry must never throw into renderer callers; log IPC failure for breadcrumbs instead of rethrowing or silently swallowing.
  try {
    return (
      window.api?.telemetryTrack?.(name, { ...props })?.catch((err) => {
        console.warn('[telemetry] IPC track failed', err)
        return false
      }) ?? Promise.resolve(false)
    )
  } catch (err) {
    console.warn('[telemetry] IPC track threw synchronously', err)
    return Promise.resolve(false)
  }
}

// Fails closed to `pending_banner` when the bridge is missing, so callers do not observe without confirmed consent.
export async function getConsentState(): Promise<TelemetryConsentState> {
  try {
    const result = await window.api?.telemetryGetConsentState?.()
    return isTelemetryConsentState(result) ? result : { effective: 'pending_banner' }
  } catch (err) {
    console.warn('[telemetry] IPC getConsentState failed', err)
    return { effective: 'pending_banner' }
  }
}
