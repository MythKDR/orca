---
domain: build-and-test
title: Build, test, typecheck and the ratchet gates
when: Running or changing build/test/lint commands, adding a test, or a ratchet check blocks a change.
paths:
  - 'package.json'
  - 'config/scripts/**'
  - 'config/vitest*.ts'
  - 'config/tsconfig*.json'
  - 'tests/**'
  - '.github/workflows/**'
keywords:
  - 'build'
  - 'test'
  - 'vitest'
  - 'typecheck'
  - 'lint'
  - 'oxlint'
  - 'oxfmt'
  - 'ratchet'
  - 'check:changed'
  - 'golden journey'
  - 'CI'
---

# Build, test, typecheck and the ratchet gates

## Purpose

Which command proves a change, when to run it, and why some checks look like
arbitrary counters. The repository gates changes with generated scripts under
`config/scripts/**`; AGENTS.md and `.github/CONTRIBUTING.md` are the short form
of the rules, this doc is the map.

## Key decisions

- One gate runs everything a change affects: `pnpm check:changed`. It formats,
  lints, typechecks and runs affected tests. AGENTS.md says: run it once when
  done, never with `--no-verify`.
- While iterating, run only what you touched: `pnpm test <file> --maxWorkers=2`,
  `pnpm tc:node|tc:web|tc:cli`, `pnpm exec oxlint <files>`,
  `pnpm exec oxfmt --write <files>`. Transitive suites are CI's job.
- `pnpm test` is a wrapper (`config/scripts/test-runtime/execution-policy`),
  not raw vitest: it keeps the transform cache, builds workspace packages
  first and installs the native runtime. Calling `vitest` directly loses that
  setup.
- "Ratchet" checks (`config/scripts/static-analysis/ratchets/**`, exposed as
  `pnpm check:*-ratchet`) freeze a known-bad metric or a banned pattern (file
  length, `@ts-nocheck`, vague module names, whole-store selectors, direct
  translate subscriptions on render paths, legacy relay fences, PTY retirement,
  daemon blocking calls). Baselines live in `config/*-baseline.txt` and may only
  shrink: a new violation fails, and a stale baseline entry also fails until it
  is pruned. `--init` only creates a baseline; it never lowers one.
- Max-lines budgets are hard caps, not suggestions: 300 lines for `.ts`, 400 for
  `.tsx`, 600 for `.mjs`, 800 for tests. Split the file instead of suppressing.
- `pnpm check:changed` resolves a base ref (`origin/main`, `main`, or
  `--base=<ref>`), caches a passing run in `.cache/check-changed.json`, and
  exports `ORCA_BACKGROUND_LAUNCH=1` to child processes. It is not a substitute
  for CI.
- E2E flows: `pnpm test:e2e` (Playwright, `electron-headless` project) with
  `--workers=1`, per-flow entries such as `test:e2e:source-control-golden`, and
  `pnpm test:e2e:computer` for computer-use coverage. E2E needs a build with
  `--mode e2e` (it exposes `window.__store`); `SKIP_BUILD=1` is only valid while
  that build is current.
- `.electron.test.ts` files launch real Electron through
  `src/main/browser/electron-fixtures/electron-fixture-run.ts`; they are slow by
  design and should stay rare.
- Tests are the exception, not the default deliverable. Write one when a silent
  regression is expensive: parsers/round-trips, security boundaries, data
  persistence/migrations, concurrency and state machines, cross-platform paths.
  Do not test UI behavior, wiring, mock calls, copy, constants, or timing.
- Critical user flows belong in `tests/e2e/golden-journeys`, not in unit tests.
- Performance contracts live in `*.performance.test.*` only.
- `pnpm test:node`, `pnpm test:node-server`, `pnpm exec vitest run --config
  config/vitest.config.ts` exist for narrower runs, but the default entry stays
  `pnpm test`.

## Gotchas

- A test that passes alone but fails after others is an isolation leak: add
  `// @orca-isolated-worker` to the file, or set `ORCA_VITEST_ISOLATE_EVERY_FILE=1`
  to confirm. Windows always isolates every file because native addons kept
  across files corrupt the heap.
- `pnpm install` compiles native modules (`node-pty`); a fresh machine without a
  C++ toolchain and Python 3 fails at install time, not at test time.
  `mobile/` has its own lockfile: `pnpm -C mobile install --frozen-lockfile` is
  required before build and lint.
- `pnpm build:packages` must run before the localization extraction verifier and
  other tools that import `@orca/process-host`; otherwise they fail with
  `ERR_MODULE_NOT_FOUND` on a `dist/` path.
- Typecheck caches live in `.cache/typecheck/`; delete it when a result looks
  stale. `pnpm tc` is incremental and much faster than the full `pnpm typecheck`.
- Electron UI work must not steal focus: run apps and tests with
  `ORCA_BACKGROUND_LAUNCH=1` and verify with CDP screenshots.
- Linux CI needs `xvfb` for `*.electron.test.ts` when `DISPLAY` is unset; macOS
  needs Xcode CLT; Windows needs Visual Studio Build Tools.
- Do not add a test file to satisfy a ratchet; delete low-value tests you touch.

## Related domains

- [localization.md](localization.md) — catalog verifiers.
- [renderer-ui.md](renderer-ui.md) — design-system lint and fixtures.
- [app-architecture.md](app-architecture.md) — what the processes are.
