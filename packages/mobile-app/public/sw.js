/* Cadmus mobile-app service worker — shell precache + structured offline payloads. */
const CACHE = "cadmus-mobile-v2";
const OFFLINE_BOTS_URL = "/app/__offline/recent-bots.json";
const OFFLINE_STREAM_URL = "/app/__offline/last-stream.json";
const PRECACHE = [
	"/app/",
	"/app/index.html",
	"/app/manifest.webmanifest",
	"/app/icon.svg",
	"/app/icon-192.png",
	"/app/icon-512.png",
	"/app/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll(PRECACHE))
			.then(() => self.skipWaiting()),
	);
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

	event.respondWith(
		caches.match(request).then((cached) => {
			const network = fetch(request)
				.then((response) => {
					if (response.ok) {
						const clone = response.clone();
						void caches.open(CACHE).then((c) => c.put(request, clone));
					}
					return response;
				})
				.catch(() => cached);
			return cached || network;
		}),
	);
});
