/**
 * Build-time app version for the member PWA.
 * `VITE_APP_*` values are injected by the Vite `cadmus-app-version` plugin.
 */

export type AppVersionInfo = {
	version: string;
	buildId: string;
	builtAt: string;
};

export const APP_VERSION_PATH = "/app/version.json";

/** Interval for foreground version / SW update polls. */
export const APP_UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export function getClientAppVersion(): AppVersionInfo {
	return {
		version: String(import.meta.env.VITE_APP_VERSION ?? "0.0.0-dev"),
		buildId: String(import.meta.env.VITE_APP_BUILD_ID ?? "dev"),
		builtAt: String(import.meta.env.VITE_APP_BUILT_AT ?? ""),
	};
}

export function parseAppVersionPayload(raw: unknown): AppVersionInfo | null {
	if (!raw || typeof raw !== "object") return null;
	const rec = raw as Record<string, unknown>;
	const buildId = rec.buildId;
	if (typeof buildId !== "string" || !buildId.trim()) return null;
	return {
		version:
			typeof rec.version === "string" && rec.version.trim()
				? rec.version
				: "0.0.0",
		buildId: buildId.trim(),
		builtAt: typeof rec.builtAt === "string" ? rec.builtAt : "",
	};
}

/**
 * Fetch `/app/version.json` with `cache: "no-store"` so CDN / browser HTTP
 * caches never serve a stale build id.
 */
export async function fetchRemoteAppVersion(
	fetchImpl: typeof fetch = fetch,
): Promise<AppVersionInfo | null> {
	try {
		const res = await fetchImpl(APP_VERSION_PATH, {
			cache: "no-store",
			headers: { Accept: "application/json" },
		});
		if (!res.ok) return null;
		return parseAppVersionPayload(await res.json());
	} catch {
		return null;
	}
}

/** True when the published build id differs from this running client. */
export function isRemoteBuildNewer(
	client: AppVersionInfo,
	remote: AppVersionInfo,
): boolean {
	return remote.buildId !== client.buildId;
}
