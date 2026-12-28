---
domain: electron-main
title: Electron main process: windows, security, secrets, updates
when: Touching windows, menus, tray, dialogs, permissions, credential storage, crash reporting, updater or anything that runs in the main process.
paths:
  - "src/main/window/**"
  - "src/main/menu/**"
  - "src/main/tray/**"
  - "src/main/host/**"
  - "src/main/credentials/**"
  - "src/main/macos-keychain/**"
  - "src/main/linux-secret-service/**"
  - "src/main/windows-dpapi/**"
  - "src/shared/secure-storage/**"
  - "src/main/updater/**"
  - "src/main/crash-reporting/**"
  - "src/main/macos-permissions/**"
  - "src/main/telemetry/**"
keywords:
  - "electron"
  - "main process"
  - "window"
  - "security"
  - "sandbox"
  - "secrets"
  - "safeStorage"
  - "keychain"
  - "updater"
  - "TCC"
  - "telemetry"
---

# Electron main process: windows, security, secrets, updates

## Purpose

Main owns windows, menus, the tray, native dialogs, secret storage, updates and
crash reporting. This doc records the load-bearing decisions a change has to
respect, because most of them fail silently in development and only break in a
packaged, signed, remote or headless build.

## Key decisions

- Window creation sets `sandbox: true`, `contextIsolation: true`, `webviewTag:
  true` (`src/main/window/createMainWindow.ts`,
  `src/main/window/security/main-window-webview-security.ts`). Nothing in a
  window may rely on Node integration.
- Navigation is guarded centrally: `src/main/window/security/privileged-window-navigation.ts`
  handles `will-navigate` and `setWindowOpenHandler` (external links go to the
  OS browser, everything else is denied), and
  `src/main/window/security/host-frame-navigation-guard.ts` covers srcdoc
  frames (plugin panels, chat visuals, MCP apps).
- Secrets are addressed through `SecretStore` (`src/shared/secure-storage/secret-store.ts`).
  Electron `safeStorage` (`src/main/host/electron-secret-store.ts`) is the
  top layer; per-platform backends are `security` CLI on macOS
  (`src/main/macos-keychain/generic-password.ts`, 3 s timeout), D-Bus Secret
  Service on Linux (`src/main/linux-secret-service/**`) and DPAPI on Windows
  (`src/main/windows-dpapi/current-user-unprotect.ts`). The backend/desktop
  seal-unseal contract is `src/shared/backend/desktop-secrets-contract.ts`.
- Secret files are created with `0600`/`0700` and hardened ACLs
  (`src/shared/secure-storage/secure-file.ts`, `secure-path-windows-acl.ts`).
  The at-rest classification lives in `secret-at-rest-protection.ts`; an
  unreadable format must report `os-keyring`/`unavailable`, never silently
  decrypt garbage.
- Focus policy is a product rule, not a test detail: `ORCA_BACKGROUND_LAUNCH=1`
  keeps agent-launched windows hidden and unactivated
  (`src/main/window/activation/foreground-activation-policy.ts`). Do not call
  `show()`, `showInactive()`, `bringToFront()` or `app.focus()` to "help".
- macOS TCC attribution requires the terminal daemon to run from a signed copy
  of `Orca Agents.app` inside the app bundle, copied to
  `userData/daemon-host/macos/terminal-host-<cdhash>/app.noindex/` and published
  with a single rename after `codesign --verify --strict`. Identity, team and
  `LC_UUID` must match Orca.app or the Local Network and TCC grants detach (see
  `docs/agents-md-refs/macos-daemon-tcc-attribution.md`).
- Crash reporting and diagnostics are size-bounded before copy/submit
  (`src/main/crash-reporting/**`); submission is single-flight.
- Telemetry is local-only in this fork: `src/main/telemetry/client.ts` validates,
  samples and caps events without a network transport. The PostHog SDK, write
  key, build-time transport checks, consent toggle and first-launch banner were
  removed; `resolveConsent` treats missing/`null` opt-in as enabled and only an
  explicit opt-out disables local admission. Feedback, crash reports and
  diagnostic bundle uploads remain explicit user actions to `orca.dev`; updater,
  rollout-policy and remote-config fetches are separate feature traffic.

## Gotchas

- PowerShell `Add-Type` is forbidden in main-process helpers: it fails under
  Constrained Language Mode. Use the shipped native modules instead.
- Updater state and release channels are separate from app version parsing; a
  change to updater copy or availability must keep `docs/agents-md-refs` and the
  updater status types in sync (`src/shared/updater/update-status-types.ts`).
- A menu accelerator must use `CmdOrCtrl`, and any label showing `⌘` needs a
  non-macOS counterpart showing `Ctrl+`.
- Dialog and message-box copy is user-facing; when it goes through
  `showMessageBox` it is part of the protected copy set (see
  `localization.md`) and cannot be overridden by plugin language packs.
- Killing or restarting the daemon from main is governed by the endpoint
  ownership rules (`src/main/daemon/AGENTS.md`): no actor removes an endpoint it
  did not create.
- Native modules are loaded lazily per platform; importing a macOS-only module
  at file scope breaks Windows startup.

## Related domains

- [app-architecture.md](app-architecture.md) — process layout and IPC.
- [platform-native.md](platform-native.md) — native helpers per OS.
- [persistence-settings.md](persistence-settings.md) — profile and state files.
- [build-and-test.md](build-and-test.md) — packaged-build gates.
