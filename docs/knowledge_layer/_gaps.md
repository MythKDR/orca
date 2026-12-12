# Knowledge layer gaps

A gap is knowledge an agent will otherwise have to rediscover by reading code or
guessing. Close a gap by writing it into the matching domain doc; do not remove
an entry because "it is obvious now".

## Open gaps

| Area                                | What is missing                                                                                        | Where it belongs                            |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Cloud and relay                     | No domain doc for `cloud/` (relay, push, deployment, limits), E2EE details, offline behavior           | new `cloud-relay.md`                        |
| Mobile                              | `mobile/` app structure, its own i18n mirror, bridge capabilities and release process are undocumented | new `mobile.md`                             |
| Web client                          | Pairing flow, what the web client cannot do, capability degradation rules                              | extend `remote-hosts.md`                    |
| CLI                                 | `src/cli` command surface, output contracts, exit codes, `orca` vs `orca-ide` differences              | new `cli.md`                                |
| AI vault / search                   | `src/main/ai-vault*`, indexing and query behavior                                                      | extend `persistence-settings.md` or new doc |
| Computer use                        | `src/main/computer`, `native/computer-use-*`, emulator streaming, permissions                          | extend `platform-native.md`                 |
| Jira / Linear / Google integrations | Auth, rate limits, caching, error surfaces                                                             | new `integrations.md`                       |
| Speech / text generation            | Provider selection, streaming, fallbacks                                                               | new doc when touched                        |
| Telemetry                           | What is collected, where events go, opt-out                                                            | extend `electron-main.md`                   |
| Release process                     | Release cut workflow, channels, rollback, version pinning                                              | extend `build-and-test.md`                  |
| Localization quality                | No automated check that translations read naturally; only structure and coverage are enforced          | `localization.md`                           |

## Closed gaps

| Area                                                              | Closed by                                 |
| ----------------------------------------------------------------- | ----------------------------------------- |
| Localization pipeline, catalogs, plural rules, language switching | `domains/localization.md`                 |
| Knowledge-layer delivery (router, hooks, adapters)                | `domains/knowledge-layer.md`              |
| Build/test gates and ratchets                                     | `domains/build-and-test.md`               |
| Process layout, IPC and RPC boundaries                            | `domains/app-architecture.md`             |
| Remote host model and capability parity                           | `domains/remote-hosts.md`                 |
| Agent launch, provider registration, structured chat              | `domains/agent-sessions.md`               |
| Terminals, PTY ownership, shell integration                       | `domains/terminals-pty.md`                |
| Workspaces, worktrees, source control                             | `domains/git-worktrees-source-control.md` |
| Bots, automations, connectors                                     | `domains/bots-automations.md`             |
| Persistence and profiles                                          | `domains/persistence-settings.md`         |
| Plugins, skills, MCP                                              | `domains/plugins-skills-mcp.md`           |
| Platform and native helpers                                       | `domains/platform-native.md`              |
| Renderer design system and fixtures                               | `domains/renderer-ui.md`                  |
| Electron main security and secrets                                | `domains/electron-main.md`                |
