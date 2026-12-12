---
domain: platform-native
title: Platform specifics and native helpers
when: Writing platform-conditional code, spawning shells or processes, building native modules, or debugging macOS TCC, Windows job objects or Linux glibc limits.
paths:
  - 'native/**'
  - 'src/main/windows*/**'
  - 'src/main/macos-*/**'
  - 'src/main/linux-*/**'
  - 'src/main/wsl/**'
  - 'src/main/node-runtime/**'
  - 'src/shared/node-runtime/**'
  - 'docs/agents-md-refs/cross-platform-support.md'
  - 'docs/agents-md-refs/macos-daemon-tcc-attribution.md'
  - 'config/scripts/native-build/**'
keywords:
  - 'macOS'
  - 'Windows'
  - 'Linux'
  - 'native'
  - 'Rust'
  - 'Swift'
  - 'TCC'
  - 'DPAPI'
  - 'glibc'
  - 'job object'
---

# Platform specifics and native helpers

## Purpose

Orca ships on macOS, Windows and Linux, including WSL and SSH targets. This doc
collects the platform rules that exist because a "portable" assumption broke
somewhere, and maps the native helpers so a change goes to the right place.

## Key decisions

- Cross-platform rules (`docs/agents-md-refs/cross-platform-support.md`): no
  hardcoded `metaKey` (check the platform; `CmdOrCtrl` in menus), paths via
  `path.join`, Windows setup scripts are `.cmd` without shebang and are not run
  through `cmd.exe /c` from Git Bash. `rg` is bundled for every platform, WSL and
  SSH - do not add local fallbacks.
- Windows process inspection goes through
  `src/main/windows/windows-process-table.ts`; do not fork PowerShell for it.
  MSYS panes need a job without `JOB_OBJECT_LIMIT_BREAKAWAY_OK`.
- WSL argv is built only by `buildWslExecArgs` (`--exec`) and
  `buildWslCapturedLoginShellCommand`; hand-built strings break quoting.
- EDR-hostile constructs (`-ExecutionPolicy Bypass`, `-EncodedCommand`,
  per-operation interpreters, runtime `Add-Type`) are not added without review.
- The Linux glibc floor is Ubuntu 20.04 / glibc 2.31; packaging fails if a
  dependency requires newer.
- macOS: the terminal daemon runs from a signed `Orca Agents.app` copy inside the
  bundle, published by rename and started via launchd with label
  `com.stablyai.orca.terminal.<profile hash>.v<protocol>`; identity, team and
  `LC_UUID` match Orca.app or TCC/Local Network grants detach (TN3179). Fallback
  reasons are `prepare-failed`, `deadline`, `bootstrap-refused`,
  `exited-before-ready`, `endpoint-taken`; copies are cleaned only when `lsof`
  shows them unused; the floor is macOS 13.5.
- Native helpers live under `native/`: `orca-sidecar` (Rust file watcher:
  FSEvents/inotify/ReadDirectoryChangesW), `orca-terminal-host` (Rust PTY host),
  `provider-exec`, `journal-file-lock`, `wayland-clipboard` (+X11 bridge),
  `computer-use-*` (AT-SPI Python, Swift, PowerShell),
  `keyboard-layout-macos`, `menu-bar-macos`, `notification-status-macos`,
  `process-footprint-macos`, `socket-owner-macos`, `macos-history-swipe`,
  `windows-cli-launcher`, `windows-agent-hook`, `windows-notifications`,
  `windows-registry`, `windows-security`, `linux-launcher-badge`.
- `pnpm build:native` builds only the platform set from
  `config/scripts/native-build/composition/build-native-for-platform.mjs`; the
  Rust `orca-sidecar` and `orca-terminal-host` binaries are produced by the
  electron-builder `afterPack` hook, not by `build:native`.
- Secret backends are platform-specific (macOS `security`, Linux D-Bus Secret
  Service, Windows DPAPI); the shared entry point stays `SecretStore` (see
  `electron-main.md`).

## Gotchas

- A macOS-only module imported at file scope breaks Windows startup; load
  platform helpers lazily.
- PowerShell `Add-Type` fails under Constrained Language Mode: use the shipped
  native modules, not inline C#.
- Building the Linux clipboard helper needs a running Docker daemon; `pnpm build`
  and packaging fail without it on Linux.
- Cross-architecture builds (including `pnpm build:mac`) need
  `pnpm install:release` first, otherwise the native binaries are the host arch.
- Deleting daemon helper copies while a process still uses them invalidates the
  signature path; always check `lsof` first.
- Job objects and `BREAKAWAY_OK` decide whether child processes survive; changing
  the job flags silently kills MSYS terminals.
- Windows ACLs are part of secret protection (`secure-path-windows-acl.ts`); a
  file copied without them is readable by other users.

## Related domains

- [electron-main.md](electron-main.md) — window security and secrets.
- [terminals-pty.md](terminals-pty.md) — the PTY host.
- [remote-hosts.md](remote-hosts.md) — WSL and SSH hosts.
- [build-and-test.md](build-and-test.md) — native build entry points.
