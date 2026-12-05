import { postOfflineSnapshotToSw } from "@/lib/offline-cache";

let registrationPromise: Promise<ServiceWorkerRegistration | null> | null =
	null;

/**
 * Register the mobile-app service worker for production HTTPS (and localhost).
 * Scope matches Vite `base` (`/app/`) so the SW only controls the member PWA.
 *
 * Updates are **not** auto-applied: the waiting worker activates only after the
 * UI posts `SKIP_WAITING` (Reload). Callers should use `getMobileSwRegistration`
 * + `registration.update()` on resume / reconnect.
 */
export function registerMobileServiceWorker(): Promise<ServiceWorkerRegistration | null> {
	if (registrationPromise) return registrationPromise;

	registrationPromise = (async () => {
		if (typeof window === "undefined") return null;
		if (!("serviceWorker" in navigator)) return null;
		// Browsers require a secure context for SW (https:// or localhost).
		if (!window.isSecureContext) return null;

		const base = import.meta.env.BASE_URL || "/app/";
		const swUrl = new URL("sw.js", window.location.origin + base).pathname;

		const boot = () =>
			navigator.serviceWorker
				.register(swUrl, { scope: base, updateViaCache: "none" })
				.then((registration) => {
					postOfflineSnapshotToSw();
					navigator.serviceWorker.addEventListener("controllerchange", () => {
						postOfflineSnapshotToSw();
					});
					return registration;
				})
				.catch(() => null);

		if (document.readyState === "complete") {
			return boot();
		}
		return new Promise((resolve) => {
			window.addEventListener(
				"load",
				() => {
					void boot().then(resolve);
				},
				{ once: true },
			);
		});
	})();

	return registrationPromise;
}

export function getMobileSwRegistration(): Promise<ServiceWorkerRegistration | null> {
	return registerMobileServiceWorker();
}

/** Test helper — reset the memoized registration promise. */
export function resetMobileSwRegistrationForTests(): void {
	registrationPromise = null;
}
