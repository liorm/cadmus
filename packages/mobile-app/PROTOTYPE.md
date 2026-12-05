# `@cadmus/mobile-app` — member PWA (#52)

Member + account-admin PWA at `/app`. **Assemble** owns the dev proxy; this package is the Vite app.

## Run

From repo root (after `bun install`):

```bash
bun run mobile-app:dev
```

Open **http://localhost:5176/app/** (Vite redirects `/` → `/app/`).

With assemble + worker + login-app up, API routes proxy to the worker, `/login` to login-app, `/admin` to web-app.

```bash
bun run --cwd packages/mobile-app dev
```

## M3 — SessionBoot (live auth)

- `src/lib/session.ts` — refresh cookie exchange, `buildLoginRedirectUrl` for `/app` paths, in-memory `onSessionTokens` + `refreshSession`.
- `src/context/SessionContext.tsx` — `SessionBoot` + `useSession`; unauthenticated or provisional sessions redirect to shared `/login?next=…` before the router mounts.
- `main.tsx` wraps the router in `SessionBoot` → `MemberWorkspaceProvider`.
- No in-app prototype sign-in in production. `/app/login` route removed; use shared login only.
- **DEV:** `PrototypeDock` can simulate offline and override displayed hat for settings comparison.

## M4 — Member workspace (live bots + stream)

- `src/context/MemberWorkspaceContext.tsx` — lean `CadmusClient` (`useTickets: true`), `bot.list` / `chat.get` / `turn.submit`, WebSocket `turn.delta` / `turn.completed` / `chat.state`, token refresh loop → `client.setToken`.
- **BotList** — live `BotRecord` rows + chat previews from `chatStates`; offline reads `offline-cache`.
- **StreamView** — `loadBotChat`, plain-text bubbles, live `streamText`, `queueTurn` send; caches transcript when online.
- **Identity / settings** — real `principal` from session; sign-out calls `/api/auth/session/logout` then `/login?next=/app`.

## Flows

1. Open `/app/` → SessionBoot refresh + whoami → bots list.
2. Tap bot → stream loads `chat.get`; send submits `turn.submit`; deltas stream in the header state.
3. Sign out from settings → shared login.
4. Offline (browser offline, disconnected socket, or DEV dock) → cached bots/last stream.

## M5 — Scaffold hardening

- Google Fonts removed; CSS uses system stacks so Worker CSP `font-src 'self'` stays intact.
- Super-admin sessions redirect to `/admin/` from SessionBoot.
- Offline cache stores live bot rows + transcript messages; SW still receives `CACHE_OFFLINE_DATA`.
- Assemble smoke covered by `tests/conformance/web-artifacts.test.ts` (login + app + admin).
- Playwright member suite migration **not** in this PR (parked web-app flows still target legacy paths) — leftover.

## PWA

- Manifest at `/app/manifest.webmanifest` — `name`/`short_name` Cadmus, `display: standalone`, `start_url`/`scope` `/app/`, theme/background `#0b0c0e`, any + maskable icons.
- Soft `InstallHint`: Chromium `beforeinstallprompt`, iOS Safari Share → Add to Home Screen; dismissible with 30-day cooldown.
- SW (`public/sw.js`) registers only in a secure context with scope `/app/`; icons precached; hashed `/app/assets/*` cache-first; HTML/manifest network-first; `/app/version.json` + `sw.js` never SW-cached. Updates activate only after the user taps Reload (`SKIP_WAITING`).
- Build injects `VITE_APP_VERSION` / `VITE_APP_BUILD_ID` / `VITE_APP_BUILT_AT` and emits `/app/version.json` (`Cache-Control: no-store`). `AppUpdateProvider` checks on resume/reconnect + periodically; `UpdateBanner` prompts Reload. Composer drafts persist in `sessionStorage` across reload.
- `ConnectionStatusProvider` is the single detector for raw offline + debounced “lost” (30s). `OfflineBar`, BotList “Showing cached bots only”, and StreamView offline mode all subscribe to it — no per-view `useEffectiveOffline`.

## Gaps (later)

- Tool cards, compaction UI, family CRUD, bot create/edit against worker.
- Unread badges / last-seen (currently preview text only).
- Playwright member smoke under `packages/mobile-app/tests`.

## Boundaries

`mobile-app` imports only `@cadmus/contract/{types,routes,tools,client}` plus local session/UI helpers (mirrors login-app patterns).