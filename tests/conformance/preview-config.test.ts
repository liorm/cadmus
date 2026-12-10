import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { APP_STATIC_ASSET_PATHS } from "../../packages/worker/src/web-routes";

const repoRoot = resolve(__dirname, "../..");
const PRODUCTION_D1_ID = "6149a8ca-f5f8-4040-bca9-c8f03a6fc402";
const PREVIEW_D1_ID = "bd31fe4a-31f3-4a67-9f76-73907732557f";
const PREVIEW_D1_NAME = "cadmus-admin-staging";

function stripJsonComments(jsonString: string): string {
	return jsonString.replace(
		/\\"|"(?:\\"|[^"])*"|(\/\/.*|\/\*[\s\S]*?\*\/)/g,
		(m, g) => (g ? "" : m),
	);
}

function loadWranglerConfig() {
	const raw = readFileSync(resolve(repoRoot, "wrangler.jsonc"), "utf8");
	return JSON.parse(stripJsonComments(raw));
}

describe("wrangler preview config", () => {
	const config = loadWranglerConfig();

	it("enables preview_urls and sets preview_database_id on production D1 binding", () => {
		expect(config.name).toBe("cadmus");
		expect(config.env).toBeUndefined();
		expect(config.preview_urls).toBe(true);
		expect(config.workers_dev).toBe(false);
		expect(config.keep_vars).toBe(true);
		expect(config.d1_databases[0]).toEqual(
			expect.objectContaining({
				binding: "CADMUS_ADMIN_DB",
				database_name: "cadmus-admin",
				database_id: PRODUCTION_D1_ID,
				preview_database_id: PREVIEW_D1_ID,
			}),
		);
	});

	it("configures preview D1, Durable Objects, and preview vars inside previews block", () => {
		const previews = config.previews;
		expect(previews).toBeDefined();
		expect(previews.d1_databases[0]).toEqual(
			expect.objectContaining({
				binding: "CADMUS_ADMIN_DB",
				database_name: PREVIEW_D1_NAME,
				database_id: PREVIEW_D1_ID,
			}),
		);
		expect(previews.durable_objects.bindings).toEqual([
			{
				name: "CADMUS_BOT_FAMILY",
				class_name: "CadmusBotFamilyDO",
			},
			{
				name: "CADMUS_ENV",
				class_name: "CadmusEnvDO",
			},
			{
				name: "CADMUS_AUTH_LIMITER",
				class_name: "CadmusAuthLimiterDO",
			},
		]);
		expect(previews.vars).toEqual(
			expect.objectContaining({
				IS_PREVIEW: "true",
				CADMUS_PUBLIC_URL: "",
				CADMUS_DEFAULT_TIMEZONE: "UTC",
				CADMUS_COMPACT_SETTLE_DELAY_MS: "60000",
				CADMUS_LOG_LEVEL: "debug",
			}),
		);
	});

	it("has deploy:preview script in package.json", () => {
		const pkg = JSON.parse(
			readFileSync(resolve(repoRoot, "package.json"), "utf8"),
		);
		expect(pkg.scripts["deploy:preview"]).toBe("wrangler preview");
	});

	it("excludes mobile PWA shell files from run_worker_first so Static Assets serve them", () => {
		const runWorkerFirst = config.assets.run_worker_first as string[];
		expect(runWorkerFirst).toContain("/app/*");
		expect(runWorkerFirst).toContain("!/app/assets/*");
		for (const path of APP_STATIC_ASSET_PATHS) {
			expect(runWorkerFirst, path).toContain(`!${path}`);
		}
	});

	it("ensures KV namespace bindings (if defined) have isolated preview namespaces", () => {
		const topLevelKv = (config.kv_namespaces ?? []) as Array<{
			binding: string;
			id: string;
		}>;
		const previewKv = (config.previews?.kv_namespaces ?? []) as Array<{
			binding: string;
			id: string;
		}>;
		const cacheKv = topLevelKv.find((kv) => kv.binding === "CADMUS_CACHE_KV");
		if (cacheKv) {
			const previewCacheKv = previewKv.find(
				(kv) => kv.binding === "CADMUS_CACHE_KV",
			);
			expect(previewCacheKv).toBeDefined();
			expect(previewCacheKv?.id).toBeDefined();
			expect(previewCacheKv?.id).not.toBe(cacheKv.id);
		}
	});

	it("declares the auth rate limits and the lockout Durable Object in production and previews (issue #3 phase 8)", () => {
		const limits = (block: {
			ratelimits: {
				name: string;
				namespace_id: string;
				simple: { limit: number; period: number };
			}[];
		}) =>
			Object.fromEntries(
				block.ratelimits.map((r) => [
					r.name,
					`${r.simple.limit}/${r.simple.period}s`,
				]),
			);
		expect(limits(config)).toEqual({
			CADMUS_AUTH_RATELIMIT: "20/60s",
			CADMUS_AUTH_REFRESH_RATELIMIT: "120/60s",
			CADMUS_AUTH_RPC_RATELIMIT: "60/60s",
		});
		expect(limits(config.previews)).toEqual(limits(config));
		// A namespace id names one limiter, so production and previews must not share it.
		const ids = [...config.ratelimits, ...config.previews.ratelimits].map(
			(r: { namespace_id: string }) => r.namespace_id,
		);
		expect(new Set(ids).size).toBe(ids.length);
		expect(config.durable_objects.bindings).toContainEqual({
			name: "CADMUS_AUTH_LIMITER",
			class_name: "CadmusAuthLimiterDO",
		});
		expect(config.migrations.at(-1)).toEqual({
			tag: "v7",
			new_sqlite_classes: [
				"CadmusBotFamilyDO",
				"CadmusEnvDO",
				"CadmusAuthLimiterDO",
			],
		});
	});
});
