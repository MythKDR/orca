---
domain: localization
title: Localization catalogs, language switching and the extraction pipeline
when: Adding or changing user-facing copy, editing src/renderer/src/i18n/**, touching locale JSON, plural forms, placeholders, language switching or the copy-audit scripts.
paths:
  - 'src/renderer/src/i18n/**'
  - 'src/shared/i18n/**'
  - 'src/main/i18n/**'
  - 'src/renderer/src/components/languages/**'
  - 'src/renderer/src/components/settings/appearance/**'
  - 'config/scripts/localization/**'
  - 'config/scripts/locale-catalog/**'
  - 'config/localization-coverage-allowlist.json'
  - 'config/mobile-localization-coverage-allowlist.json'
keywords:
  - 'i18n'
  - 'localization'
  - 'translation'
  - 'locale'
  - 'catalog'
  - 'plural'
  - 'CLDR'
  - 'language switcher'
  - 'ru.json'
  - 'copy'
---

# Localization catalogs, language switching and the extraction pipeline

## Purpose

Every user-facing string in Orca ships through a catalog key so the UI can be
switched to another language at runtime. This domain explains where the
catalogs are, how a string becomes translatable, which scripts police the
catalogs, and which rules a change must satisfy to pass CI.

## Key decisions

- `src/renderer/src/i18n/locales/en.json` is the translator source of truth.
  Other locales are keyed identically; a missing key falls back to English at
  runtime, so a partially translated locale is shippable but visibly mixed.
- Catalogs are committed as canonical `JSON.stringify(catalog, null, 2)` with a
  trailing newline. Keeping that shape makes diffs reviewable; a reformat hides
  real changes in thousands of lines.
- Plural entries are separate sibling keys with CLDR category suffixes
  (`_one`, `_few`, `_many`, `_other`; `_zero`/`_two` exist for locales that use
  them). Built-in catalogs must contain every category the locale's CLDR rules
  can select, not just `_one`/`_other` copied from English.
- English is inlined for the most common strings through
  `src/renderer/src/i18n/en-runtime-required.json`; other catalogs are fetched
  as data URLs (`i18n.ts`) so a rejected module import cannot poison Chromium's
  module cache for the session.
- Renderer code localizes through `useTranslate()` (React) or `translate(key,
  'English default')` from `@/i18n/i18n` (plain `.ts`); the second argument is
  the inline English default that the extraction verifier compares against
  `en.json`.
- Language switching is a product feature, not a dev flag:
  `UI_LANGUAGE_CHOICES` in `src/renderer/src/i18n/supported-languages.ts` feeds
  Settings → Appearance → Language (`AppearanceLanguageSetting.tsx`) and the
  onboarding language picker. `SHOW_UI_LANGUAGE_SETTING` gates the row.
- Escape hatches stay English on purpose. The "Language", "Switch back to …",
  "Community translation …" strings in
  `src/renderer/src/components/languages/**` and
  `src/renderer/src/components/onboarding/OnboardingLanguageSwitcher.tsx` are
  marked `lang="en"` with a `// Why English literal:` comment: if the active
  community pack is broken, the user must still be able to read the way out.

## Gotchas

- Never hardcode a new user-facing string. `pnpm verify:localization-coverage`
  scans the renderer AST and fails on any new candidate that is not in
  `config/localization-coverage-allowlist.json`. Allowlist entries are reviewed
  exceptions (brand names, fixture text, English escape hatches), not a dumping
  ground; remove an entry when you localize the string.
- `pnpm verify:localization-extraction` requires inline English defaults to be
  byte-identical to `en.json` (it reports "0 inline defaults differ"). Changing
  a catalog value without changing the inline default breaks the check.
- `auto.*` keys are generated from the source location by the extraction
  pipeline, including a hash suffix. Do not invent them by hand; add the string
  in code, run the pipeline, and let it produce the key. Hand-written keys in
  curated namespaces (`settings.*`, `editor.*`, `components.*`) are fine.
- Placeholders (`{{name}}`, `{{count, number}}`) and rich-text tags
  (`<settingsLink>…</settingsLink>`) must survive translation exactly. A missing
  slot silently renders as an empty string; an extra slot renders as `{{x}}`.
- Plural forms are selected by CLDR rules for the active locale. Russian needs
  `one/few/many/other` with genuinely different noun forms; copying one string
  into all four categories produces "после 5 попытки". English `_one` often has
  no `{{count}}` while the Russian form needs one, so key-by-key copying from
  English is wrong.
- Plugin language packs may ship only `_one`/`_other`; the runtime fills the
  remaining categories from `_other` (`withPluralCategoriesFromOther`), so a
  plugin pack is never broken, only less precise.
- `config/scripts/locale-catalog/bootstrap-locale-catalog.mjs` is a
  translator-assist tool and is not wired into `package.json`; the catalog
  verifier with `--fix` only repairs structure, it does not translate new keys.
- Locale-specific fixup modules in `config/scripts/locale-catalog/`
  (`locale-plural-forms.mjs`, `locale-ja-*`, `locale-ko-*`, `locale-zh-*`,
  `locale-brand-mistranslations.mjs`) encode rules that translators must not
  undo by hand.

## Related domains

- [renderer-ui.md](renderer-ui.md) — where localized copy is consumed.
- [build-and-test.md](build-and-test.md) — gate commands.
- [knowledge-layer.md](knowledge-layer.md) — this doc's own delivery.
