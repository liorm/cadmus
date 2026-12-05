import { describe, expect, it } from "bun:test";
import type { Env } from "../../src/types.js";
import {
	APP_STATIC_ASSET_PATHS,
	clearSessionHintCookieHeader,
	handleWebRoute,
	SESSION_HINT_COOKIE,
	sanitizeAppNextPath,
	sanitizeGoogleReturnTo,
	sessionHintCookieHeader,
	WEB_HTML_CSP,
} from "../../src/web-routes.js";

function mockAssetsEnv(): {
	env: Env;
	fetched: Array<{ method: string; url: string }>;
} {
	const fetched: Array<{ method: string; url: string }> = [];
	const env = {
		ASSETS: {
			async fetch(input: RequestInfo | URL) {
				const req =
					input instanceof Request ? input : new Request(String(input));
				fetched.push({ method: req.method, url: req.url });
				const pathname = new URL(req.url).pathname;
				if (pathname.endsWith(".webmanifest")) {
					return new Response('{"name":"Cadmus"}', {
						status: 200,
						headers: { "content-type": "application/manifest+json" },
					});
				}
				if (pathname.endsWith(".js")) {
					return new Response("/* sw */", {
						status: 200,
						headers: { "content-type": "application/javascript" },
					});
				}
				if (pathname.endsWith(".json")) {
					return new Response('{"buildId":"test"}', {
						status: 200,
						headers: { "content-type": "application/json" },
					});
				}
				if (pathname.endsWith(".png") || pathname.endsWith(".svg")) {
					return new Response("icon", {
						status: 200,
						headers: { "content-type": "image/png" },
					});
				}
				return new Response(`<html>${pathname}</html>`, {
					status: 200,
					headers: { "content-type": "text/html; charset=utf-8" },
				});
			},
		},
	} as unknown as Env;
	return { env, fetched };
}

describe("web-routes helpers", () => {
	it("sanitizes /app and /admin next paths and rejects external paths", () => {
		expect(sanitizeAppNextPath("/app")).toBe("/app");
		expect(sanitizeAppNextPath("/app/")).toBe("/app/");
		expect(sanitizeAppNextPath("/app/chat/abc?view=raw")).toBe(
			"/app/chat/abc?view=raw",
		);
		expect(sanitizeAppNextPath("/admin")).toBe("/admin");
		expect(sanitizeAppNextPath("/admin/system")).toBe("/admin/system");
		expect(sanitizeAppNextPath("/app-evil")).toBeUndefined();
		expect(sanitizeAppNextPath("/admin-evil")).toBeUndefined();
		expect(sanitizeAppNextPath("/login")).toBeUndefined();
		expect(sanitizeAppNextPath("//evil.example/app")).toBeUndefined();
		expect(sanitizeAppNextPath("https://evil.example/app")).toBeUndefined();
		expect(sanitizeAppNextPath("/app\\evil")).toBeUndefined();
		expect(sanitizeAppNextPath("/app/\nfoo")).toBeUndefined();
		expect(sanitizeAppNextPath("")).toBeUndefined();
		expect(sanitizeAppNextPath(null)).toBeUndefined();
	});

	it("sanitizes Google returnTo to /app/*, /admin/*, or /login/device only", () => {
		expect(sanitizeGoogleReturnTo("/login/device")).toBe("/login/device");
		expect(sanitizeGoogleReturnTo("/app/settings")).toBe("/app/settings");
		expect(sanitizeGoogleReturnTo("/admin/system")).toBe("/admin/system");
		expect(sanitizeGoogleReturnTo("/login/device?code=1")).toBeUndefined();
		expect(sanitizeGoogleReturnTo("/login")).toBeUndefined();
		expect(sanitizeGoogleReturnTo("https://evil.example")).toBeUndefined();
	});

	it("formats session hint set and clear cookie headers", () => {
		const header = sessionHintCookieHeader({
			sessionId: "s1",
			accessToken: "cad_at_1",
			refreshToken: "cad_rt_1",
			accessExpiresAt: Date.now() + 60_000,
			refreshExpiresAt: Date.now() + 3600_000,
		});
		expect(header).toContain(`${SESSION_HINT_COOKIE}=1; Path=/;`);
		expect(header).toContain("HttpOnly; Secure; SameSite=Lax;");
		expect(clearSessionHintCookieHeader()).toBe(
			`${SESSION_HINT_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
		);
	});
});

describe("handleWebRoute", () => {
	it("serves /login/index.html with CSP and no-store for /login and /login/device", async () => {
		const { env, fetched } = mockAssetsEnv();
		for (const path of ["/login", "/login/device?code=ABCD-EFGH"]) {
			const url = new URL(`https://example.com${path}`);
			const res = await handleWebRoute(new Request(url), url, env);
			expect(res?.status).toBe(200);
			expect(res?.headers.get("content-security-policy")).toBe(WEB_HTML_CSP);
			expect(res?.headers.get("cache-control")).toBe("no-store");
			expect(await res?.text()).toBe("<html>/login/index.html</html>");
		}
		expect(fetched).toEqual([
			{ method: "GET", url: "https://example.com/login/index.html" },
			{ method: "GET", url: "https://example.com/login/index.html" },
		]);
	});

	it("serves /app/index.html with CSP when SESSION_HINT_COOKIE=1 is present", async () => {
		const { env, fetched } = mockAssetsEnv();
		const url = new URL("https://example.com/app/chat/123");
		const res = await handleWebRoute(
			new Request(url, {
				headers: { cookie: `${SESSION_HINT_COOKIE}=1` },
			}),
			url,
			env,
		);
		expect(res?.status).toBe(200);
		expect(res?.headers.get("content-security-policy")).toBe(WEB_HTML_CSP);
		expect(res?.headers.get("cache-control")).toBe("no-store");
		expect(await res?.text()).toBe("<html>/app/index.html</html>");
		expect(fetched).toEqual([
			{ method: "GET", url: "https://example.com/app/index.html" },
		]);
	});

	it("serves /admin/index.html with CSP when SESSION_HINT_COOKIE=1 is present", async () => {
		const { env, fetched } = mockAssetsEnv();
		const url = new URL("https://example.com/admin/system");
		const res = await handleWebRoute(
			new Request(url, {
				headers: { cookie: `${SESSION_HINT_COOKIE}=1` },
			}),
			url,
			env,
		);
		expect(res?.status).toBe(200);
		expect(res?.headers.get("content-security-policy")).toBe(WEB_HTML_CSP);
		expect(await res?.text()).toBe("<html>/admin/index.html</html>");
		expect(fetched).toEqual([
			{ method: "GET", url: "https://example.com/admin/index.html" },
		]);
	});

	it("passes /login/assets/*, /app/assets/*, and /admin/assets/* through to env.ASSETS", async () => {
		const { env, fetched } = mockAssetsEnv();
		const url = new URL("https://example.com/login/assets/login-abc.js");
		const res = await handleWebRoute(new Request(url), url, env);
		expect(res?.status).toBe(200);
		expect(fetched).toEqual([
			{ method: "GET", url: "https://example.com/login/assets/login-abc.js" },
		]);
	});

	it("serves mobile PWA shell assets from ASSETS without session cookie or SPA HTML", async () => {
		const { env, fetched } = mockAssetsEnv();
		expect(APP_STATIC_ASSET_PATHS.size).toBeGreaterThan(0);
		for (const path of APP_STATIC_ASSET_PATHS) {
			fetched.length = 0;
			const url = new URL(`https://example.com${path}`);
			const res = await handleWebRoute(new Request(url), url, env);
			expect(res?.status, path).toBe(200);
			expect(res?.headers.get("content-type"), path).not.toContain("text/html");
			expect(await res?.text(), path).not.toContain("<html>");
			expect(fetched, path).toEqual([
				{ method: "GET", url: `https://example.com${path}` },
			]);
		}
	});

	it("still SPA-serves unknown /app routes as HTML when signed in", async () => {
		const { env, fetched } = mockAssetsEnv();
		const url = new URL("https://example.com/app/bots/demo");
		const res = await handleWebRoute(
			new Request(url, {
				headers: { cookie: `${SESSION_HINT_COOKIE}=1` },
			}),
			url,
			env,
		);
		expect(res?.status).toBe(200);
		expect(await res?.text()).toBe("<html>/app/index.html</html>");
		expect(fetched).toEqual([
			{ method: "GET", url: "https://example.com/app/index.html" },
		]);
	});

	it("redirects unauthenticated /app root to bare /login but preserves /admin next", async () => {
		const { env } = mockAssetsEnv();

		const appRoot = new URL("https://example.com/app");
		const appRes = await handleWebRoute(new Request(appRoot), appRoot, env);
		expect(appRes?.status).toBe(302);
		expect(appRes?.headers.get("location")).toBe("/login");

		const adminRoot = new URL("https://example.com/admin");
		const adminRes = await handleWebRoute(
			new Request(adminRoot),
			adminRoot,
			env,
		);
		expect(adminRes?.status).toBe(302);
		expect(adminRes?.headers.get("location")).toBe("/login?next=%2Fadmin");

		const adminSlash = new URL("https://example.com/admin/");
		const adminSlashRes = await handleWebRoute(
			new Request(adminSlash),
			adminSlash,
			env,
		);
		expect(adminSlashRes?.status).toBe(302);
		expect(adminSlashRes?.headers.get("location")).toBe(
			"/login?next=%2Fadmin%2F",
		);

		const adminDeep = new URL("https://example.com/admin/system");
		const adminDeepRes = await handleWebRoute(
			new Request(adminDeep),
			adminDeep,
			env,
		);
		expect(adminDeepRes?.status).toBe(302);
		expect(adminDeepRes?.headers.get("location")).toBe(
			"/login?next=%2Fadmin%2Fsystem",
		);
	});

	it("ignores non-GET/HEAD requests and unknown paths", async () => {
		const { env } = mockAssetsEnv();
		const postLogin = new URL("https://example.com/login");
		expect(
			await handleWebRoute(
				new Request(postLogin, { method: "POST" }),
				postLogin,
				env,
			),
		).toBeNull();
		const apiUrl = new URL("https://example.com/api/auth/whoami");
		expect(await handleWebRoute(new Request(apiUrl), apiUrl, env)).toBeNull();
	});
});
