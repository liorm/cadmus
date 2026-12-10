# Virtual Files, Knowledge Store & Idle Harvest

Cadmus manages each bot's persona, long-term memory, and reference notes **out-of-band** from the `pi-durable` conversation log using the `BotFileStore` interface (`packages/worker/src/store/family-interface.ts`), backed by SQLite tables inside `CadmusBotFamilyDO` (`packages/worker/src/store/sqlite-family.ts`).

---

## Why Out-of-Band Storage (`BotFileStore`) Instead of Session Docs?

1. **Per-Bot Isolation**: In `pi-durable`, session-scoped documents are global to the entire session, whereas conversation-scoped documents are tied to a single chat. Bot files (`SOUL.md`, `MEMORY.md`, `knowledge/<slug>.md`) must be scoped **per bot** across all of that bot's chats.
2. **Indexed Search**: Storing `knowledge/<slug>.md` in dedicated SQLite tables (`cadmus_bot_knowledge`) allows fast SQL keyword/category filtering (`searchKnowledge`) without loading every document into memory.
3. **Storage Abstraction**: Hiding file persistence behind `BotFileStore` makes it trivial to swap or tier large knowledge bases to Cloudflare R2 or Vectorize in the future without touching extensions or tools.

---

## Virtual File Types & Constraints

| Virtual Path | Backing Table | Limits & Concurrency Rules |
| :--- | :--- | :--- |
| `SOUL.md` | `cadmus_bot_souls` | Persona markdown injected into every prompt. |
| `MEMORY.md` | `cadmus_bot_memories` | Max **32 KiB** (`32,768` bytes). Enforces Compare-And-Swap (`expectedVersion`); increments `version` on every write. |
| `knowledge/<slug>.md` | `cadmus_bot_knowledge` | Max **64 KiB** (`65,536` bytes) per file, max **200** files per bot. Slug must match `/^[a-z0-9][a-z0-9-]{0,63}$/`. Requires non-empty `description` (frontmatter when accessed via `file.write` / `file.read`). Enforces Compare-And-Swap (`expectedVersion`). |

---

## Prompt Assembly (`cadmus.identity` in `packages/worker/src/extensions/identity.ts`)

Before each model turn, `identityExtension` renders three positional system prompt sections:
1. **`cadmus.soul`**: The bot's `SOUL.md` instructions.
2. **`cadmus.memory`**: The bot's `MEMORY.md` content (with its current `version` so the model can call `memory_update` with the right `expectedVersion`).
3. **`cadmus.knowledgeIndex`**: A compact index of the bot's `knowledge/<slug>.md` files (`slug`, `category`, `version`, and `description`)—never the full bodies, keeping the prompt token footprint small until the model calls `knowledge_read` or `knowledge_search`.

---

## Harvest-before-compact (`executeHarvestFork` + host compact in `packages/worker/src/schedules.ts`)

Standalone idle harvest is gone. Harvest runs only as part of the host-managed compact lifecycle (`compact:<chatKey>`):

1. **Arm compact schedule**: After a user turn, `CadmusBotFamilyDO` upserts `compact:<chatKey>` (`internal: true`, `target: { mode: "fork", chatKey, compact: true }`). Wake is either immediate (`now`) when context size ≥ the bot's `compactMaxContextTokens` (default 150k), or `now + bot.compactIdleMs` (default 1 day).
2. **On fire**: Re-check size/idle. If either qualifies, run harvest over entries since the last `pi.compaction` (or harvest watermark), outside `CompactionTask`:
   - Snapshot the bot's `MEMORY.md` / skills files, fork at the tip, restrict tools to `HARVEST_TOOLS`, submit `DEFAULT_HARVEST_PROMPT`.
   - Persist a `HarvestNote` when files change (`harvest.note` event) and advance the watermark.
3. **Then compact**: `Conversation.compact()` with Cadmus `beforeCompact` summary (Active Task / Calibration, Conversation Summary, Key Facts). pi-durable automatic compaction stays `enabled: false`.
