---
domain: renderer-ui
title: Renderer UI: design system, primitives, settings and fixtures
when: Building or restyling any React surface - components, settings panes, dialogs, lists, chat visuals, fixtures or screenshots.
paths:
  - "src/renderer/src/components/**"
  - "src/renderer/src/component-fixtures/**"
  - "src/renderer/src/assets/**"
  - "docs/STYLEGUIDE.md"
  - "docs/styleguide/**"
  - "config/oxlint-design-system.json"
keywords:
  - "UI"
  - "design system"
  - "component"
  - "settings"
  - "fixture"
  - "screenshot"
  - "tailwind"
  - "token"
  - "shadcn"
---

# Renderer UI: design system, primitives, settings and fixtures

## Purpose

The renderer is the product surface. This doc records how to build a screen
that fits the existing system, where the canonical tokens and primitives live,
and how to verify a UI change without stealing the user's focus.

## Key decisions

- Canonical primitives are only in `src/renderer/src/components/ui/**`
  (button, dialog, dropdown-menu, context-menu, popover, select, command, sheet,
  tabs, tooltip, hover-card, form controls, badge, card, accordion,
  virtualized-list, LoadingSpinner, ShortcutKeyCombo and others). Do not write a
  second implementation of a primitive; extend the wrapper.
- Primitive conventions: `data-slot` on the root, `cn()` with the caller's
  `className` last, CVA for variants, Radix underneath
  (`docs/styleguide/components.md`).
- Settings panes live in `src/renderer/src/components/settings/<area>/` and use
  the shared frame: `section-layout/SettingsGroup.tsx`, `SettingsSection.tsx`,
  `SearchableSetting.tsx`, `form-controls/SettingsFormControls.tsx`, navigation
  in `navigation/SettingsSidebar.tsx`. Every card that holds rows is a
  `SettingsGroup`; do not re-create its padding or dividers locally.
- Tokens live only in `src/renderer/src/assets/main.css` (`:root`, `.dark`,
  `@theme inline`); terminal surface tokens are in `terminal.css`. Never hardcode
  a hex value, and never use raw Tailwind palette colors
  (`config/oxlint-design-system.json` enforces `no-raw-colors`). Tints are
  `color-mix(in srgb, var(--token) N%, var(--background))`; a new token is added
  in both light and dark.
- Typography: Geist for sans (never Inter or system sans), `var(--font-mono)`
  for code and paths, scale steps 14/13/12/11px with `text-2xs`/`text-3xs`
  utilities instead of arbitrary values; body letter-spacing is global.
- Elevation has exactly three levels: hairline `border`, `shadow-xs`,
  `shadow-floating` (notices use `shadow-notice`).
- Component choice is prescribed: `Tooltip` names icon controls only,
  `HoverCard` for rich previews, `DropdownMenu` for click menus, `ContextMenu`
  for right-click, `Popover` for click-revealed forms, `Dialog` for blocking
  decisions, `Sheet` for edge panels, `Command` inside `Popover` for search,
  `sonner` for transient confirmation. Trust/approval dialogs use
  `DialogContent surface="security"` so plugin themes cannot restyle them.
- Icons are `lucide-react`, `size-4`, inherited color. Shortcut chips are
  `<ShortcutKeyCombo />`, never a hand-written `<kbd>` or keys baked into copy.
- Copy must not overclaim: result verbs ("deleted", "found", "verified") only
  when real result data exists; pending states use neutral process language.
- Fixtures are the fast visual loop: 500+ `*.fixture.tsx` files next to
  components, registered through `src/renderer/src/component-fixtures/**`
  (`defineFixture`, `component-fixture-registry.ts`). Shot them with
  `pnpm fixtures:shot <id|glob> [--theme both] [--scale 2] [--out dir]`; PNGs
  land in `.cache/fixtures/`. `pnpm dev:fixtures` serves the explorer at
  `/fixtures`.

## Gotchas

- `shadcn/no-restyle` forbids overriding a primitive's style from outside
  (only layout utilities are allowed). If you need a different look, add a
  variant to the primitive instead of fighting it with classes.
- `require-static-classes` means classes must be literal: template-composed class
  strings are not seen by the linter and silently drop styles.
- Fixtures are dev-only; importing a `*.fixture` file statically from production
  code is an oxlint error. Fixtures also must not use real user data.
- React Compiler is enabled (`config/build-plugins/react-compiler.ts`,
  `ORCA_REACT_COMPILER=0` disables). New compiler bailouts and memo hazards are
  ratcheted: read hooks before `useMemo` blocks, do not read the store inside a
  memo block, do not hide live values behind refs.
- A `memo()` component that calls `translate()` must subscribe with
  `useUiLanguageRevision`/`useTranslation`/`useTranslate`; the ratchet baseline
  is empty and any new violation fails. Calls to `translate()`/`getIntlLocale()`
  in render paths are also ratcheted - use `useTranslate()`/`useIntlLocale()`.
- Do not assume a window is focused or visible: agent runs use
  `ORCA_BACKGROUND_LAUNCH=1`, and UI verification is done with CDP screenshots
  of hidden renderers, not by bringing windows forward.
- Every UI change must hold on macOS, Linux, Windows and in both themes; check
  keyboard shortcuts with `metaKey` on Mac and `ctrlKey` elsewhere.

## Related domains

- [localization.md](localization.md) — every string goes through a catalog key.
- [build-and-test.md](build-and-test.md) — design-system lint, ratchets, fixtures.
- [app-architecture.md](app-architecture.md) — where the renderer gets its data.
