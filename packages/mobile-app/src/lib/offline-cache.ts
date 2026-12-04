import type { Bot, StreamMessage } from "@/lib/mock-data";

const STORAGE_KEY = "cadmus.mobile.offline.v1";

type OfflinePayload = {
	recentBots: Bot[];
	streams: Record<string, StreamMessage[]>;
	lastStreamBotId: string | null;
};

function load(): OfflinePayload {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) {
			return { recentBots: [], streams: {}, lastStreamBotId: null };
		}
		return JSON.parse(raw) as OfflinePayload;
	} catch {
		return { recentBots: [], streams: {}, lastStreamBotId: null };
	}
}

function save(payload: OfflinePayload) {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
	} catch {
		/* ignore */
	}
}

export function cacheRecentBots(bots: Bot[]) {
	const prev = load();
	save({ ...prev, recentBots: bots });
}

export function readCachedBots(): Bot[] {
	return load().recentBots;
}

export function cacheLastStream(botId: string, messages: StreamMessage[]) {
	const prev = load();
	save({
		...prev,
		lastStreamBotId: botId,
		streams: { ...prev.streams, [botId]: messages },
	});
}

export function readCachedStream(botId: string): StreamMessage[] | null {
	const stream = load().streams[botId];
	return stream?.length ? stream : null;
}

export function getLastStreamBotId(): string | null {
	return load().lastStreamBotId;
}

/** Best-effort: push localStorage snapshot into the active service worker cache. */
export function postOfflineSnapshotToSw() {
	if (!("serviceWorker" in navigator)) return;
	const controller = navigator.serviceWorker.controller;
	if (!controller) return;

	const bots = readCachedBots();
	const botId = getLastStreamBotId();
	const messages = botId ? readCachedStream(botId) : null;
	const lastStream =
		botId && messages
			? { botId, messages }
			: botId
				? { botId, messages: [] as StreamMessage[] }
				: null;

	controller.postMessage({
		type: "CACHE_OFFLINE_DATA",
		bots,
		lastStream,
	});
}
