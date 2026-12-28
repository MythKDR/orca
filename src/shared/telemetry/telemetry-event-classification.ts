import type { z } from 'zod'

import type { eventSchemas } from './telemetry-event-registry'
import type { cohortSchema } from './schemas/telemetry-onboarding-foundation-schemas'

export type EventMap = { [N in keyof typeof eventSchemas]: z.infer<(typeof eventSchemas)[N]> }
export type EventName = keyof EventMap
export type EventProps<N extends EventName> = EventMap[N]

// Inject only declared fields; strict schemas reject undeclared cohort properties.
// Derived from the compile-time-verified roster so importing this module does not materialize all event schemas.
const COHORT_EXTENDED_EVENTS = [
  'app_opened',
  'app_starred_orca',
  'star_nag_outcome',
  'feature_interaction_usage_bucket_reached',
  'repo_added',
  'add_repo_setup_step_action',
  'add_repo_existing_workspaces_detected',
  'add_repo_default_checkout_handoff',
  'add_repo_nested_scan_result',
  'add_repo_nested_import_action',
  'add_repo_nested_import_result',
  'multi_repo_project_changed',
  'workspace_created',
  'workspace_create_failed',
  'setup_script_prompt_shown',
  'setup_script_prompt_action',
  'agent_started',
  'agent_prompt_sent',
  'agent_error',
  'orca_cli_feature_tip_shown',
  'orca_cli_feature_tip_setup_clicked',
  'orca_cli_feature_tip_setup_result',
  'cmd_j_palette_feature_tip_shown',
  'cmd_j_palette_feature_tip_acknowledged',
  'chat_ui_feature_tip_shown',
  'chat_ui_feature_tip_action',
  'chat_ui_feature_tip_exposure',
  'agent_default_surface_changed'
] as const
const COHORT_EXTENDED_SET: ReadonlySet<EventName> = new Set(COHORT_EXTENDED_EVENTS)

type _CohortExtendedRoster = (typeof COHORT_EXTENDED_EVENTS)[number]
// Strict empty payloads infer string index signatures; exclude those from keyed rosters.
type _KnownPayloadKeys<T> = string extends keyof T ? never : keyof T
type _DerivedCohortExtendedEvents = {
  [N in EventName]: 'nth_repo_added' extends _KnownPayloadKeys<EventMap[N]> ? N : never
}[EventName]
type _CohortExtendedRosterSync = _CohortExtendedRoster extends _DerivedCohortExtendedEvents
  ? _DerivedCohortExtendedEvents extends _CohortExtendedRoster
    ? true
    : never
  : never
const _cohortExtendedRosterSyncCheck: _CohortExtendedRosterSync = true
void _cohortExtendedRosterSyncCheck

export function isCohortExtendedEvent(name: EventName): boolean {
  return COHORT_EXTENDED_SET.has(name)
}

// Inject cohort only into schemas declaring it; other strict schemas reject it.
export type OnboardingCohort = NonNullable<z.infer<typeof cohortSchema>>

// Catch removed cohort fields at compile time; optional fields would hide the drift at runtime.
const ONBOARDING_COHORT_EVENTS = [
  'onboarding_started',
  'onboarding_step_viewed',
  'onboarding_step_completed',
  'onboarding_step_skipped',
  'onboarding_tour_outcome',
  'onboarding_step4_path_clicked',
  'onboarding_step4_path_failed',
  'onboarding_task_sources_snapshot',
  'onboarding_windows_terminal_snapshot',
  'onboarding_completed',
  'onboarding_dismissed',
  'onboarding_agent_picked',
  'onboarding_ghostty_discovered',
  'onboarding_ghostty_import_clicked',
  'onboarding_ghostty_import_failed',
  'onboarding_feature_setup_toggled',
  'onboarding_feature_setup_run',
  'onboarding_feature_setup_terminal_opened',
  'onboarding_feature_setup_terminal_interacted'
] as const
const ONBOARDING_COHORT_SET: ReadonlySet<EventName> = new Set(ONBOARDING_COHORT_EVENTS)
type _OnboardingCohortRoster = (typeof ONBOARDING_COHORT_EVENTS)[number]
type _DerivedOnboardingCohortEvents = {
  [N in EventName]: 'cohort' extends _KnownPayloadKeys<EventMap[N]> ? N : never
}[EventName]
type _OnboardingCohortRosterSync = _OnboardingCohortRoster extends _DerivedOnboardingCohortEvents
  ? _DerivedOnboardingCohortEvents extends _OnboardingCohortRoster
    ? true
    : never
  : never
const _onboardingCohortRosterSyncCheck: _OnboardingCohortRosterSync = true
void _onboardingCohortRosterSyncCheck

export function isOnboardingEvent(name: EventName): boolean {
  return ONBOARDING_COHORT_SET.has(name)
}
