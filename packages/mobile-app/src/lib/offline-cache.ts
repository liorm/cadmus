import type { TranscriptMessageView } from "@cadmus/contract/types";

const STORAGE_KEY = "cadmus.mobile.offline.v1";

export type OfflineBot = {
	id: string;
	name: string;
	hue: string;
	lastPreview?: string;
	lastAt?: string;
	unread?: number;
};

export type OfflineStreamMessage = {
	id: string;
	role: "user" | "assistant" | "system";
	body: string;
	at?: string;
};

type OfflinePayload = {
	recentBots: OfflineBot[];
	streams: Record<string, OfflineStreamMessage[]>;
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

export function cacheRecentBots(bots: OfflineBot[]) {
	const prev = load();
	save({ ...prev, recentBots: bots });
}

export function readCachedBots(): OfflineBot[] {
	return load().recentBots;
}

export function cacheLastStream(
	botId: string,
	messages: OfflineStreamMessage[],
) {
	const prev = load();
	save({
		...prev,
		lastStreamBotId: botId,
		streams: { ...prev.streams, [botId]: messages },
	});
}

export function readCachedStream(botId: string): OfflineStreamMessage[] | null {
	const stream = load().streams[botId];
	return stream?.length ? stream : null;
}

export function getLastStreamBotId(): string | null {
	return load().lastStreamBotId;
}

export function transcriptToOffline(
	messages: TranscriptMessageView[],
): OfflineStreamMessage[] {
	return messages
		.filter((m) => m.visibleToUser && m.text.trim())
		.map((m) => ({
			id: String(m.id),
			role:
				m.role === "user"
					? "user"
					: m.role === "assistant"
						? "assistant"
						: "system",
			body: m.text,
			at: m.timestamp ? formatShort(m.timestamp) : undefined,
		}));
}

function formatShort(timestamp: number): string {
	return new Date(timestamp).toLocaleTimeString(undefined, {
		hour: "numeric",
		minute: "2-digit",
	});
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
				? { botId, messages: [] as OfflineStreamMessage[] }
				: null;

	controller.postMessage({
		type: "CACHE_OFFLINE_DATA",
		bots,
		lastStream,
	});
}
