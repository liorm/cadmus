# Cadmus Architecture Overview

Cadmus is the cloud-native V2 runtime for `pi-bot`, built on **Cloudflare Workers**, **Cloudflare D1**, **SQLite-backed Durable Objects**, and `@earendil-works/pi-durable`.

This document serves as the **high-level architectural index**. Detailed design, schemas, and lifecycle flows live in focused sub-documents so this overview remains stable over time.

---

## High-Level Topology

```mermaid
flowchart TD
    Client["Client (Standalone TUI / CLI / Future Native UI)"]
    Worker["Cloudflare Worker Entrypoint (packages/worker/src/index.ts)"]
    D1[("Cloudflare D1: CADMUS_ADMIN_DB\n(D1AdminStore)")]
    DO["CadmusBotFamilyDO\n(One SQLite Durable Object per Bot Family)"]
    SQLite[("DO SQLite: cadmus_pi_* + cadmus_*\n(pi-durable + SqliteFamilyStore)")]

    Client <-->|"ProtocolShim\n(/rpc, /api, /ws, /events)"| Worker
    Worker <-->|"Auth, Accounts, Members,\nFamily Registry, Encrypted Keys"| D1
    Worker <-->|"Name: cadmus:<accountId>:<familyId>"| DO
    DO <--> SQLite
    DO -.->|"Provider Credential Lookup"| D1
```

---

## Core Architectural Pillars

1. **Global Admin vs. Family Conversation Storage Split**
   - **Global Admin Store (`D1AdminStore` on Cloudflare D1)**: Manages accounts, users/members, bearer tokens, AES-GCM encrypted LLM provider credentials, and the registry mapping `(accountId, familyId)` to Durable Object names (`cadmus:<accountId>:<familyId>`).
   - **Per-Family Store (`SqliteFamilyStore` + `pi-durable` inside `CadmusBotFamilyDO`)**: Everything required for low-latency bot turns, transcripts, virtual files (`SOUL.md`, `MEMORY.md`, `knowledge/<slug>.md`), schedules, and harvest watermarks lives inside the family's SQLite Durable Object behind the `FamilyStore` interface.
   - See **[Accounts, Multi-Tenancy & Storage Split](./architecture/accounts-and-storage.md)**.

2. **UI-Agnostic Protocol & Adapter Shims**
   - All interactions flow through a strongly-typed TypeBox protocol (`ClientCommand`, `CommandResultFrame`, `ServerEvent`) mediated by a pluggable `ProtocolShim` (`packages/worker/src/shim.ts`).
   - Supports HTTP RPC (`POST /rpc`), a REST translation of the same commands (`/api/*`), bidirectional WebSockets (`GET /ws`), and Server-Sent Events (`GET /events`).
   - Live runtime status is the `chat.status` RPC. Slash commands on `turn.submit` return `unsupported_command` and never reach `conv.submit()`.
   - See **[Protocol, Shims & Out-of-Band Commands](./architecture/protocol-and-turns.md)**.

3. **Out-of-Band Bot Files & Forked Idle Harvest**
   - Bot identity and knowledge (`SOUL.md`, `MEMORY.md`, and `knowledge/<slug>.md`) are stored in dedicated SQLite tables (`cadmus_bot_souls`, `cadmus_bot_memories`, `cadmus_bot_knowledge`) with Compare-And-Swap (`expectedVersion`) optimistic concurrency control—never inside `pi-durable` session docs.
   - Host-managed compaction (`compact:<chatKey>`) fires on context size or idle; before compacting it harvests entries since the last compaction (memory/knowledge tools only), records unified diffs as a `HarvestNote`, then runs `Conversation.compact()` with a custom summary that retains task/calibration instructions.
   - See **[Virtual Files, Knowledge Store & Idle Harvest](./architecture/knowledge-and-harvest.md)**.

4. **Unified Durable Schedules, Alarms & Inter-Bot Collaboration**
   - Cron (`5-field` timezone-aware), one-shot (`when`), and host-compact (`compact:<chatKey>`) timers all share a single durable task primitive (`ScheduleTask` / `"cadmus.schedule"`) backed by `cadmus_schedules` and the Durable Object's hardware alarm (`ctx.storage.setAlarm`).
   - Bots within the same family can discover (`search_bot`), inspect (`list_bots`), spawn (`create_bot`), and converse (`message_bot`) with sibling bots. `message_bot` opens a durable group chat. It waits for the chat to finish, or with `wait: false` returns immediately and later wakes the caller with the target's reply. `readOnly: true` limits each target to memory and knowledge read tools.
   - See **[Schedules, Alarms & Inter-Bot Collaboration](./architecture/schedules-alarms-and-bots.md)**.

---

## Sub-Documents Index

| Sub-Document | Scope |
| :--- | :--- |
| **[Accounts, Multi-Tenancy & Storage Split](./architecture/accounts-and-storage.md)** | `AdminStore` (D1) vs `FamilyStore` (DO SQLite), shared Cloudflare account `cadmus_` prefixing, auth modes (`cf-access`, `token`, `none`), and AES-GCM provider key encryption. |
| **[Protocol, Shims & Out-of-Band Commands](./architecture/protocol-and-turns.md)** | TypeBox `ClientCommand` / `ServerEvent` envelopes, `ProtocolShim` adapter layer, `/rpc` + `/api` + `/ws` + `/events` transports, standalone TUI boundary, and `chat.status`. |
| **[Virtual Files, Knowledge Store & Idle Harvest](./architecture/knowledge-and-harvest.md)** | `BotFileStore` interface, `SOUL.md` / `MEMORY.md` / `knowledge/<slug>.md` limits & CAS versioning, `cadmus.identity` prompt assembly, and forked idle harvest with unified diffs. |
| **[Schedules, Alarms & Inter-Bot Collaboration](./architecture/schedules-alarms-and-bots.md)** | Unified `ScheduleTask` (`cron`, `when`, `compact:<chatKey>`), `syncDurableObjectAlarm`, `SearchBotTask` / `ChatWithBotTask`, and `cadmus.tool-gate`. |
| **[Web UI Information Architecture](./ui-architecture.md)** | Persona surfaces (`super-admin`, `account-admin`, `user`), Desktop & Mobile form factors, single continuous bot streams, inline elevation, and route guards. |
