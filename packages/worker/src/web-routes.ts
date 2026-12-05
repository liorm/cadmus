import { readCookie } from "./auth.js";
import type { SessionTokens } from "./store/d1-sessions.js";
import type { Env } from "./types.js";

/**
 * Non-credential presence cookie scoped to `/` so both `/app` (member) and
 * `/admin` (ops) HTML navigations can gate on the same hint without dual cookies.
 *
 * Carries only the literal `"1"` (never a token, user id, or secret) so the
 * edge can 302-redirect unauthenticated SPA navigations to `/login` without
 * serving SPA HTML or loading the main app bundle, while keeping
 * `__Secure-cadmus_refresh` strictly isolated on `/api/auth/session`.
 */
export const SESSION_HINT_COOKIE = "__Secure-cadmus_signed_in";
export const SESSION_HINT_PATH = "/";

/**
 * Content-Security-Policy applied to Worker-served HTML documents (Cloudflare
 * Static Assets `_headers` is not applied to `env.ASSETS.fetch()` responses).
 * Kept in lockstep with `packages/web-app/public/_headers` (enforced by test).
 *
 * `manifest-src 'self'` is required: with `default-src 'none'`, Chrome blocks
 * `<link rel="manifest">` fetches and fails PWA installability
 * (`manifest-parsing-or-network-error` / `no-manifest`).
 */
export const WEB_HTML_CSP =
	"default-src 'none'; script-src 'self' 'sha256-ju9Bcp5J4voBN4+1tq2r4ccodPkoNuEjg3kxpbPAfVs=' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'";

export function sessionHintCookieHeader(tokens: SessionTokens): string {
	const maxAge = Math.max(
		0,
		Math.floor((tokens.refreshExpiresAt - Date.now()) / 1000),
	);
	return `${SESSION_HINT_COOKIE}=1; Path=${SESSION_HINT_PATH}; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearSessionHintCookieHeader(): string {
	return `${SESSION_HINT_COOKIE}=; Path=${SESSION_HINT_PATH}; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

const SENTINEL_ORIGIN = "https://cadmus.invalid";
const ALLOWED_NEXT_BASES = ["/app", "/admin"] as const;

function hasUnsafePathChars(raw: string): boolean {
	for (let i = 0; i < raw.length; i++) {
		const code = raw.charCodeAt(i);
		if (code < 0x20 || code === 0x7f) return true;
	}
	return raw.includes("\\");
}

function isAllowedSpaPath(pathname: string): boolean {
	return ALLOWED_NEXT_BASES.some(
		(base) => pathname === base || pathname.startsWith(`${base}/`),
	);
}

/**
 * Validates a relative `/app` or `/admin` destination (pathname + optional query).
 * Rejects scheme-relative (`//`), cross-origin, backslash, and other paths.
 */
export function sanitizeAppNextPath(
	raw: string | null | undefined,
): string | undefined {
	if (!raw) return undefined;
	const trimmed = raw.trim();
	if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return undefined;
	if (hasUnsafePathChars(trimmed)) return undefined;
	let parsed: URL;
	try {
		parsed = new URL(trimmed, SENTINEL_ORIGIN);
	} catch {
		return undefined;
	}
	if (parsed.origin !== SENTINEL_ORIGIN) return undefined;
	if (!isAllowedSpaPath(parsed.pathname)) return undefined;
	return `${parsed.pathname}${parsed.search}`;
}

/**
 * Validates a post-login Google OAuth `returnTo` destination stored in the
 * signed OAuth transaction cookie. Only `/app`, `/app/*`, `/admin`, `/admin/*`,
 * and `/login/device` are accepted.
 */
export function sanitizeGoogleReturnTo(
	raw: string | null | undefined,
): string | undefined {
	if (!raw) return undefined;
	const trimmed = raw.trim();
	if (trimmed === "/login/device") return "/login/device";
	return sanitizeAppNextPath(trimmed);
}

function redirectResponse(location: string): Response {
	return new Response(null, {
		status: 302,
		headers: {
			location,
			"cache-control": "no-store",
		},
	});
}

/**
 * Public `/app` shell files from `@cadmus/mobile-app/public` (manifest, SW,
 * icons). These must be served as real static assets — never SPA HTML and
 * never gated behind `SESSION_HINT_COOKIE` — or Chrome installability fails
 * (invalid manifest MIME, SW script is HTML, icons 404/HTML).
 *
 * Keep in sync with `assets.run_worker_first` negations in `wrangler.jsonc`.
 */
export const APP_STATIC_ASSET_PATHS: ReadonlySet<string> = new Set([
	"/app/manifest.webmanifest",
	"/app/sw.js",
	"/app/version.json",
	"/app/icon-192.png",
	"/app/icon-512.png",
	"/app/icon-512-maskable.png",
	"/app/apple-touch-icon.png",
]);

function isStaticWebAssetPath(pathname: string): boolean {
	return (
		pathname.startsWith("/login/assets/") ||
		pathname.startsWith("/app/assets/") ||
		pathname.startsWith("/admin/assets/") ||
		APP_STATIC_ASSET_PATHS.has(pathname)
	);
}

async function serveStaticAsset(request: Request, env: Env): Promise<Response> {
	if (!env.ASSETS) {
		return new Response("Not found", {
			status: 404,
			headers: { "cache-control": "no-store" },
		});
	}
	return env.ASSETS.fetch(request);
}

async function serveHtmlAsset(
	request: Request,
	url: URL,
	env: Env,
	assetPath: string,
): Promise<Response> {
	if (!env.ASSETS) {
		return new Response("Not found", {
			status: 404,
			headers: { "cache-control": "no-store" },
		});
	}
	const assetUrl = new URL(assetPath, url.origin);
	const res = await env.ASSETS.fetch(
		new Request(assetUrl.toString(), { method: request.method }),
	);
	const out = new Response(res.body, res);
	out.headers.set("content-security-policy", WEB_HTML_CSP);
	out.headers.set("cache-control", "no-store");
	return out;
}

function unauthenticatedLoginRedirect(
	pathname: string,
	search: string,
): string {
	const next = sanitizeAppNextPath(`${pathname}${search}`);
	if (!next) return "/login";
	// Keep `/app` root as a clean `/login` URL (member default next). Always
	// preserve `/admin` so post-login returns to the ops/debug shell (and
	// login prefers super-admin when held, while still accepting any role).
	if (next === "/app" || next === "/app/") return "/login";
	return `/login?next=${encodeURIComponent(next)}`;
}

/**
 * Handles browser document navigations for `/`, `/sign-in*`, `/login*`, `/app*`,
 * and `/admin*` (plus asset passthrough). Returns `null` when the request belongs
 * to the API/RPC/WS/auth handlers.
 */
export async function handleWebRoute(
	request: Request,
	url: URL,
	env: Env,
): Promise<Response | null> {
	if (request.method !== "GET" && request.method !== "HEAD") return null;
	const { pathname, search } = url;

	if (pathname === "/") {
		return redirectResponse("/app");
	}

	if (pathname === "/sign-in" || pathname.startsWith("/sign-in/")) {
		const suffix = pathname.slice("/sign-in".length);
		return redirectResponse(`/login${suffix}${search}`);
	}

	if (isStaticWebAssetPath(pathname)) {
		return serveStaticAsset(request, env);
	}

	if (pathname === "/login" || pathname.startsWith("/login/")) {
		return serveHtmlAsset(request, url, env, "/login/index.html");
	}

	if (pathname === "/app" || pathname.startsWith("/app/")) {
		if (readCookie(request, SESSION_HINT_COOKIE) !== "1") {
			return redirectResponse(unauthenticatedLoginRedirect(pathname, search));
		}
		return serveHtmlAsset(request, url, env, "/app/index.html");
	}

	if (pathname === "/admin" || pathname.startsWith("/admin/")) {
		if (readCookie(request, SESSION_HINT_COOKIE) !== "1") {
			return redirectResponse(unauthenticatedLoginRedirect(pathname, search));
		}
		return serveHtmlAsset(request, url, env, "/admin/index.html");
	}

	return null;
}
