import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const sw = readFileSync(resolve(import.meta.dir, "../../public/sw.js"), "utf8");

describe("mobile-app service worker cache policy", () => {
	it("does not auto skipWaiting on install (user Reload only)", () => {
		expect(sw).toContain('data?.type === "SKIP_WAITING"');
		expect(sw).toContain("void self.skipWaiting()");
		// install handler must not call skipWaiting itself
		const installBlock = sw.slice(
			sw.indexOf('self.addEventListener("install"'),
			sw.indexOf('self.addEventListener("activate"'),
		);
		expect(installBlock).not.toContain("skipWaiting");
	});

	it("never caches version.json or sw.js and does not precache HTML/manifest", () => {
		expect(sw).toContain('"/app/version.json"');
		expect(sw).toContain('"/app/sw.js"');
		expect(sw).toContain("NEVER_CACHE");
		const precache = sw.slice(
			sw.indexOf("const PRECACHE"),
			sw.indexOf("const NEVER_CACHE"),
		);
		expect(precache).not.toContain("index.html");
		expect(precache).not.toContain("manifest.webmanifest");
		expect(precache).not.toContain("version.json");
	});

	it("uses cache-first only for hashed /app/assets/", () => {
		expect(sw).toContain('url.pathname.startsWith("/app/assets/")');
		expect(sw).toContain("cacheFirst(request)");
		expect(sw).toContain("networkFirst(request");
	});

	it("bumps the cache name so old cache-first shells are dropped", () => {
		expect(sw).toContain('const CACHE = "cadmus-mobile-v4"');
	});
});
