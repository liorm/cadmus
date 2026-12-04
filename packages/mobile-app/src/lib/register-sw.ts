import { postOfflineSnapshotToSw } from "@/lib/offline-cache";

/**
 * Register the mobile-app service worker for production HTTPS (and localhost).
 * Scope matches Vite `base` (`/app/`) so the SW only controls the member PWA.
 */
export function registerMobileServiceWorker() {
	if (typeof window === "undefined") return;
	if (!("serviceWorker" in navigator)) return;
	// Browsers require a secure context for SW (https:// or localhost).
	if (!window.isSecureContext) return;

	const base = import.meta.env.BASE_URL || "/app/";
	const swUrl = new URL("sw.js", window.location.origin + base).pathname;

	const boot = () => {
		void navigator.serviceWorker
			.register(swUrl, { scope: base })
			.then(() => navigator.serviceWorker.ready)
			.then(() => {
				postOfflineSnapshotToSw();
				navigator.serviceWorker.addEventListener("controllerchange", () => {
					postOfflineSnapshotToSw();
				});
			})
			.catch(() => {
				/* best-effort — HTTP preview / blocked SW should not break the app */
			});
	};

	if (document.readyState === "complete") boot();
	else window.addEventListener("load", boot, { once: true });
}
