import { translate } from '@/i18n/i18n'
import { searchKeywords } from '../search/settings-search-keywords'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'

export const PRIVACY_SETTING_ANCHORS = {
  overview: 'privacy-overview',
  diagnostics: 'privacy-diagnostics'
} as const

export const getPrivacyPaneSearchEntries = createLocalizedCatalog(() => [
  {
    targetSectionId: PRIVACY_SETTING_ANCHORS.overview,
    title: translate('auto.components.settings.privacy.search.a966af0840', 'Privacy & telemetry'),
    description: translate(
      'auto.components.settings.privacy.search.aa3b794c17',
      'Anonymous product usage data, diagnostics, and telemetry controls.'
    ),
    keywords: searchKeywords([
      ['auto.components.settings.privacy.search.10124159f1', 'privacy'],
      ['auto.components.settings.privacy.search.77d3180def', 'telemetry'],
      ['auto.components.settings.privacy.search.4104f6f0f3', 'analytics'],
      ['auto.components.settings.privacy.search.79c319948b', 'usage'],
      ['auto.components.settings.privacy.search.b021b9cb81', 'anonymous'],
      ['auto.components.settings.privacy.search.3922051573', 'data'],
      ['auto.components.settings.privacy.search.2b5a5c312f', 'posthog'],
      ['auto.components.settings.privacy.search.27a27b2f63', 'opt out'],
      ['auto.components.settings.privacy.search.4d4bb76bf4', 'opt in']
    ])
  },
  {
    targetSectionId: PRIVACY_SETTING_ANCHORS.diagnostics,
    title: translate('auto.components.settings.privacy.search.6d258d2ed6', 'Diagnostics'),
    description: translate(
      'auto.components.settings.privacy.search.8b08f32366',
      'App diagnostics and support sharing controls.'
    ),
    keywords: searchKeywords([
      ['auto.components.settings.privacy.search.c0494ff48a', 'diagnostics'],
      ['auto.components.settings.privacy.search.1686c07fee', 'support']
    ])
  }
])
