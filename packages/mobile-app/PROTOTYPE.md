# `@cadmus/mobile-app` — M2 scaffold + UI prototype (#52)

Member + account-admin PWA scaffold wiring on top of the clickable mid-fi prototype (bots / stream / settings / dock). **Assemble** owns `/app` in dev; this package is the `/app` Vite app.

## Run

From repo root (after `bun install`):

```bash
bun run mobile-app:dev
```

Open **http://localhost:5176/app/** (Vite redirects `/` → `/app/`).

With assemble + worker up, API routes proxy to `localhost:8787`, `/login` to `5175`, `/admin` to `5174`.

Tailscale (when Serve + Vite are up): **https://coding-sandbox.cassowary-minnow.ts.net/app/**

Or from this package:

```bash
bun run --cwd packages/mobile-app dev
```

## M2 scaffold (wired)

- **Vite proxy** — worker APIs, shared login, web-app admin (same patterns as `@cadmus/web-app`).
- **Real login** — primary CTA → `/login?next=/app` (server `autoRole: ["account-admin","user"]`).
- **`@cadmus/contract`** — `createMemberCadmusClient`, `probeHealth`, `probePrincipal` in `src/lib/cadmus-client.ts`; thin `CadmusStubContext` for dock/settings footer.
- **Offline helpers** — `offline-cache.ts` (localStorage) + SW `CACHE_OFFLINE_DATA` → `/app/__offline/*.json`; prototype dock offline toggle still demos UI.

## Flows to click

1. **Login** — sign in with Cadmus (needs worker/login) or “prototype session” (stub `autoRole`, offline-friendly).
2. **Home / bots** — contact list; tap a bot → bot settings + stream.
3. **Bot settings (skeleton)** — readonly name + color; **Edit** sheet; schedules/envs/skills as later slots.
4. **Stream** — conversation canvas; account identity stays on bots-list settings chip.
5. **Account settings** — elevation for account-admin only in settings sheet.
6. **Offline** — dock toggles offline; recent bots + last stream read from cache when populated.
7. **Role swap (reviewer only)** — prototype dock switches hat for settings comparison.

## Gaps (later milestones)

- **M3** — full `SessionBoot`, cookie/session auth e2e, live RPC/stream (not stub probes).
- **M4** — replace mock bots/streams with product features; `@cadmus/ui` / Capacitor as needed.

## Out of scope here

`/admin` hard cut of `web-app`, production PWA strategy beyond demo SW + cache helpers.