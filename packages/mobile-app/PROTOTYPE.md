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
2. **Home / bots** — contact list; tap a bot → full-screen stream (phone) or sidepanel + canvas (wide).
3. **Stream** — continuous conversation, composer, back to list on phone.
4. **Settings** — identity chip → sheet. **User** sees member prefs; **Account admin** sees members / providers / audit / elevation stubs.
5. **Offline** — prototype dock toggles offline; recent bots + last stream stay readable; send disabled with clear state.
6. **Role swap (reviewer only)** — prototype dock can switch hat to compare settings panels; not part of login.

## Out of scope here

Product scaffold, `/admin` hard cut of `web-app`, assemble-web, real PWA caching strategy beyond demo SW, Capacitor, `@cadmus/ui`.
