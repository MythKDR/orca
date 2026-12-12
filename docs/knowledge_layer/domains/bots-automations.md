---
domain: bots-automations
title: Bots, automations and connectors
when: Working on bots (digital coworkers), their home folders, access rules, scheduled or event automations, or chat connectors (Slack, Telegram, GitHub, Linear, Google, webhooks).
paths:
  - 'src/main/bots/**'
  - 'src/main/automations/**'
  - 'src/main/connector-cloud/**'
  - 'src/main/telegram/**'
  - 'src/main/lark/**'
  - 'src/main/slack/**'
  - 'src/shared/bots/**'
  - 'src/shared/automations/**'
  - 'src/shared/connectors/**'
keywords:
  - 'bot'
  - 'automation'
  - 'cron'
  - 'connector'
  - 'slack'
  - 'telegram'
  - 'webhook'
  - 'soul'
  - 'memory'
---

# Bots, automations and connectors

## Purpose

Bots are long-lived "digital coworkers" with their own home folders, memory and
chat surfaces; automations run agents on a schedule or an event; connectors
bring outside messages in. This doc covers how the three fit together and where
the failure modes are.

## Key decisions

- A bot is backed by a home folder (SOUL.md, MEMORY.md) inside a folder
  workspace in a hidden Bots group
  (`src/main/bots/bot-controller.ts`, `bot-home.ts`, `bot-home-workspace.ts`).
  Home files are the bot's durable state.
- Each person gets a Home Chat with a bot; background runs are bounded by an
  awake limit (`src/main/bots/bot-background-run.ts`).
- Access is explicit: "who can ask" rules, owner-only tool approvals and access
  requests are part of the bot surface. RPC methods that bots may call declare a
  `share` scope (`src/shared/bots/bot-share-rpc-methods.ts`).
- Automations are a scheduler plus event triggers: cron/RRULE presets,
  prechecks, run history and terminal retention. A run goes through
  `agent.launch` and either creates a workspace or reuses a chat
  (`src/main/automations/launch/automation-chat-session-reuse.ts`).
- Connectors split by custody: Slack, GitHub, Linear and generic webhooks go
  through Orca Cloud; Telegram and Lark run locally against the provider API with
  credentials in the local encrypted store; Google talks to Google directly from
  the computer (`src/main/connector-cloud/connector-cloud.ts`,
  `docs/site/content/docs/bots/connectors.mdx`).
- Connector-specific copy and cards are provider contracts under
  `src/shared/connectors/**`; generic behavior must not take a GitHub-only name.

## Gotchas

- Dispatch is at-most-once. A retry after an uncertain send duplicates a message
  or a run; use the operation ledger instead of retrying blindly.
- A restart can skip or replay scheduled runs; catch-up logic must be explicit
  and bounded, not "run everything that was missed".
- Reusing a chat session for a new run can collide with a running turn - check
  session state before reuse.
- Bot home files are written by several paths; a non-atomic write loses memory.
  Write through the bot storage layer, not with `fs.writeFile` from a caller.
- Credentials are custody-sensitive: a connector that keeps credentials in the
  cloud cannot read them locally, and signing out or switching accounts must
  invalidate the connector state, not just the token.
- Connector delivery has its own outbox/ack semantics; assuming a webhook
  response means "delivered" is wrong.
- A host that is offline pauses its bots and automations; copy must say that
  instead of claiming a run happened.

## Related domains

- [agent-sessions.md](agent-sessions.md) — the launch intent automations use.
- [remote-hosts.md](remote-hosts.md) — host availability and capabilities.
- [persistence-settings.md](persistence-settings.md) — run history storage.
