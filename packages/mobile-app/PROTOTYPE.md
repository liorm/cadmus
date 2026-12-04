# `@cadmus/mobile-app` — UI prototype (#52)

Clickable mid-fi for the **needs-ui-prototype** gate. Stub data only — no contract client, no auth, no assemble cutover.

## Run

From repo root (after `bun install`):

```bash
bun run mobile-app:dev
```

Open **http://localhost:5176/app/** (Vite redirects `/` → `/app/`).

Tailscale (when Serve + Vite are up): **https://coding-sandbox.cassowary-minnow.ts.net/app/**

Or from this package:

```bash
bun run --cwd packages/mobile-app dev
```

## Flows to click

1. **Login** — no hat picker. Stub mirrors contract `autoRole: ["account-admin","user"]` (mutually exclusive with `chooseRole`); session boots on the highest matching held role (`account-admin` here).
2. **Home / bots** — contact list (look unchanged); tap a bot → bot settings panel + stream.
3. **Bot settings (skeleton)** — readonly name + color; **Edit** opens a settings-style sheet (not a page). Schedules/envs/skills listed as later slots only. Wide: panel on the **right** of stream; phone: stream header opens the same panel as a sheet.
4. **Stream** — conversation canvas; no account identity/role in stream chrome (account Settings stays on the bots-list chip).
5. **Account settings** — identity chip on bots list → sheet. Elevation for account-admin lives **only** here. **User** sees member prefs.
6. **Offline** — prototype dock toggles offline; recent bots + last stream stay readable; send disabled with clear state.
7. **Role swap (reviewer only)** — prototype dock can switch hat to compare account settings panels; not part of login.

## Out of scope here

Product scaffold, `/admin` hard cut of `web-app`, assemble-web, real PWA caching strategy beyond demo SW, Capacitor, `@cadmus/ui`.
