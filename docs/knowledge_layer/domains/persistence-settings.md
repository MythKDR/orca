---
domain: persistence-settings
title: Persistence, profiles and settings storage
when: Storing new state, adding a setting, changing a schema or migration, or debugging "state disappeared / profile requires a newer version".
paths:
  - 'src/main/persistence/**'
  - 'src/main/sqlite/**'
  - 'src/main/orca-profiles/**'
  - 'src/main/foreign-sqlite-readers/**'
  - 'src/shared/orca-profiles/**'
  - 'src/shared/settings/**'
keywords:
  - 'persistence'
  - 'sqlite'
  - 'database'
  - 'migration'
  - 'settings'
  - 'profile'
  - 'userData'
  - 'schema'
---

# Persistence, profiles and settings storage

## Purpose

Where Orca keeps state, how it migrates, and which storage is allowed to be
authoritative. Getting this wrong is expensive: a bad write can lose a user's
projects or lock them out of a profile.

## Key decisions

- Profile layout: `profiles/<id>/` under `userData`, indexed by
  `orca-profile-index.json` with `profile-move-intents/` for interrupted moves
  (`src/main/orca-profiles/profile-storage-paths.ts`,
  `profile-index-schema.ts`).
- Profile state is SQLite: `profiles/<id>/profile-state.db` with schema v3
  (`src/main/persistence/profile-state/database/profile-state-database-schema.ts`,
  tables `profile_state_meta`, `documents`, `document_parts`, `automation_runs`).
  `orca-data.json` is import/export/recovery only
  (`src/main/persistence/profile-state/legacy-json/README.md`).
- A writable Store requires SQLite authority; the marker file
  `profile-state.db.authority` records it
  (`profile-state-authority-marker.ts`). Without it the store loads read-only.
- Migrations run in a single write transaction keyed by `PRAGMA user_version`
  (`migrateProfileStateSchema` in `profile-state-database.ts`). A database with a
  higher version than the app is opened read-only and surfaces "This profile
  requires a newer version of Orca".
- All writes funnel through the writer thread
  (`src/main/persistence/profile-state/writer/profile-state-writer-thread.ts`)
  and are flushed per request write scope (`src/main/persistence/request-write-scope.ts`).
- Cache databases may be recreated when stale or corrupt
  (`src/main/sqlite/versioned-cache-database.ts`); every database file is
  chmod 0600 (`harden-database-files.ts`). SQLite is wrapped by
  `src/main/sqlite/sync-database.ts`.
- Databases owned by other apps (Cursor, Codex, OpenCode, browser history) are
  read only in a worker through
  `src/main/foreign-sqlite-readers/foreign-sqlite-reader-protocol.ts` - never
  open them on the main thread and never write to them.
- Sidecar files such as `orca-github-cache.json` and mobile pairing files are
  not authoritative; they are rebuildable or explicitly versioned.

## Gotchas

- Do not add a new JSON file for state that must survive restarts: it belongs in
  profile state (a document or a table), or it must be declared rebuildable.
- A schema change without a migration leaves `user_version` behind and the next
  write silently fails or writes into a table that does not exist.
- Writing outside the writer thread races the flush and can lose the last
  update; the failure shows up only under load.
- Migrating in multiple transactions means a crash leaves a half-migrated
  profile; keep one transaction per version step.
- Downgrading the app after a migration makes the profile read-only - that is
  intended, and the message must stay actionable.
- A foreign database opened read-write can be locked or corrupted by the other
  app; read-only access from the reader worker avoids it.
- Secrets never live in these files in plaintext; they go through `SecretStore`
  (see `electron-main.md`).

## Related domains

- [electron-main.md](electron-main.md) — secret storage and native paths.
- [app-architecture.md](app-architecture.md) — who may call the store.
- [remote-hosts.md](remote-hosts.md) — per-host settings and catalogs.
