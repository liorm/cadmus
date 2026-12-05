/* Cadmus mobile-app service worker — selective cache + offline payloads.
 *
 * Cache-bust policy:
 * - Do not call skipWaiting() on install. A waiting worker activates only after
 *   the page posts { type: "SKIP_WAITING" } (user clicked Reload), or on the
 *   first install when no controller exists yet.
 * - On activate, claim clients so the Reload path takes control before reload.
 * - Never precache or cache version.json / sw.js.
 * - Hashed /app/assets/* are cache-first (immutable filenames).
 * - HTML, manifest, and other shell GETs are network-first so updates land
 *   while online; cached copies remain for offline SPA fallback.
 */
const CACHE = "cadmus-mobile-v4";
const OFFLINE_BOTS_URL = "/app/__offline/recent-bots.json";
const OFFLINE_STREAM_URL = "/app/__offline/last-stream.json";
const PRECACHE = [
	"/app/icon-192.png",
	"/app/icon-512.png",
	"/app/icon-512-maskable.png",
	"/app/apple-touch-icon.png",
];
const NEVER_CACHE = new Set(["/app/version.json", "/app/sw.js"]);

self.addEventListener("install", (event) => {
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)),
				),
			)
			.then(() => self.clients.claim()),
	);
});

self.addEventListener("message", (event) => {
	const data = event.data;
	if (data?.type === "SKIP_WAITING") {
		void self.skipWaiting();
		return;
	}
	if (data?.type !== "CACHE_OFFLINE_DATA") return;

	void caches.open(CACHE).then(async (cache) => {
		if (data.bots) {
			await cache.put(
				OFFLINE_BOTS_URL,
				new Response(JSON.stringify(data.bots), {
					headers: { "Content-Type": "application/json" },
				}),
			);
		}
		if (data.lastStream) {
			await cache.put(
				OFFLINE_STREAM_URL,
				new Response(JSON.stringify(data.lastStream), {
					headers: { "Content-Type": "application/json" },
				}),
			);
		}
	});
});

self.addEventListener("fetch", (event) => {
	const { request } = event;
	if (request.method !== "GET") return;
	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;
	if (!url.pathname.startsWith("/app")) return;

	if (NEVER_CACHE.has(url.pathname)) {
		event.respondWith(fetch(request));
		return;
	}

	if (url.pathname.startsWith("/app/assets/")) {
		event.respondWith(cacheFirst(request));
		return;
	}

	if (
		url.pathname === OFFLINE_BOTS_URL ||
		url.pathname === OFFLINE_STREAM_URL
	) {
		event.respondWith(
			caches.match(request).then((cached) => cached || fetch(request)),
		);
		return;
	}

	const isNav =
		request.mode === "navigate" ||
		(request.headers.get("accept") || "").includes("text/html");

	event.respondWith(networkFirst(request, isNav));
});

async function cacheFirst(request) {
	const cached = await caches.match(request);
	if (cached) return cached;
	const response = await fetch(request);
	if (response.ok) {
		const cache = await caches.open(CACHE);
		void cache.put(request, response.clone());
	}
	return response;
}

async function networkFirst(request, isNav) {
	try {
		const response = await fetch(request);
		if (response.ok) {
			const cache = await caches.open(CACHE);
			void cache.put(request, response.clone());
			if (isNav) {
				void cache.put(new Request("/app/index.html"), response.clone());
				void cache.put(new Request("/app/"), response.clone());
			}
		}
		return response;
	} catch {
		const cached = await caches.match(request);
		if (cached) return cached;
		if (isNav) {
			const shell =
				(await caches.match("/app/index.html")) ||
				(await caches.match("/app/"));
			if (shell) return shell;
		}
		return new Response("Offline", {
			status: 503,
			statusText: "Service Unavailable",
		});
	}
}
