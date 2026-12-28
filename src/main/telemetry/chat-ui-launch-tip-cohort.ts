import type { Store } from '../persistence/loading-store/store'
import type { ChatUiLaunchTipCohort } from '../../shared/telemetry/telemetry-settings-types'

export type { ChatUiLaunchTipCohort }

/** Only reads back a saved assignment; nothing new is assigned. */
export function ensureChatUiLaunchTipCohort(store: Store): ChatUiLaunchTipCohort | undefined {
  try {
    const telemetry = store.getSettings().telemetry
    return telemetry?.chatUiLaunchTipRolloutCohort ?? telemetry?.chatUiLaunchTipCohort
  } catch (err) {
    // Startup must not fail over this read; the tip still follows the saved settings.
    console.warn('[telemetry] chat UI launch tip settings read failed', err)
    return undefined
  }
}
