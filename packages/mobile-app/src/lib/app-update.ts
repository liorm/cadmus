import {
	fetchRemoteAppVersion,
	getClientAppVersion,
	isRemoteBuildNewer,
} from "@/lib/app-version";

export type AppUpdateCheckResult = {
	/** Remote version.json reports a different build id. */
	versionMismatch: boolean;
	/** A waiting service worker is ready to activate. */
	waitingWorker: boolean;
};

/**
 * Probe for a published update: compare `/app/version.json` and ask the SW
 * registration to check for a new script (`registration.update()`).
 */
export async function checkForAppUpdate(
	registration: ServiceWorkerRegistration | null,
	fetchImpl: typeof fetch = fetch,
): Promise<AppUpdateCheckResult> {
	const client = getClientAppVersion();
	const remote = await fetchRemoteAppVersion(fetchImpl);
	const versionMismatch = remote ? isRemoteBuildNewer(client, remote) : false;

	let waitingWorker = Boolean(registration?.waiting);
	if (registration) {
		try {
			const updated = await registration.update();
			waitingWorker = Boolean(updated.waiting ?? registration.waiting);
		} catch {
			/* offline / blocked SW — version.json may still show a mismatch */
		}
	}

	return { versionMismatch, waitingWorker };
}

export function isUpdateAvailable(result: AppUpdateCheckResult): boolean {
	return result.versionMismatch || result.waitingWorker;
}

/**
 * Activate a waiting service worker (SKIP_WAITING) then reload.
 * Callers should persist unsent composer drafts before invoking.
 */
export async function activateWaitingWorkerAndReload(
	registration: ServiceWorkerRegistration | null,
): Promise<void> {
	const waiting = registration?.waiting;
	if (!waiting) {
		window.location.reload();
		return;
	}

	await new Promise<void>((resolve) => {
		let settled = false;
		const finish = () => {
			if (settled) return;
			settled = true;
			resolve();
		};

		navigator.serviceWorker.addEventListener(
			"controllerchange",
			() => finish(),
			{ once: true },
		);
		waiting.postMessage({ type: "SKIP_WAITING" });
		// Controllers that already claimed (or missing controllerchange) still reload.
		window.setTimeout(finish, 1_500);
	});

	window.location.reload();
}
