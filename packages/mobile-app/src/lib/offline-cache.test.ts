import { afterEach, beforeAll, describe, expect, it } from "bun:test";
import {
	cacheLastStream,
	cacheRecentBots,
	getLastStreamBotId,
	readCachedBots,
	readCachedStream,
	transcriptToOffline,
} from "./offline-cache";

const STORAGE_KEY = "cadmus.mobile.offline.v1";

beforeAll(() => {
	const store = new Map<string, string>();
	Object.defineProperty(globalThis, "localStorage", {
		configurable: true,
		value: {
			getItem: (key: string) => store.get(key) ?? null,
			setItem: (key: string, value: string) => {
				store.set(key, value);
			},
			removeItem: (key: string) => {
				store.delete(key);
			},
			clear: () => {
				store.clear();
			},
		},
	});
});

afterEach(() => {
	localStorage.removeItem(STORAGE_KEY);
});

describe("offline-cache", () => {
	it("round-trips recent bots and last stream", () => {
		cacheRecentBots([
			{
				id: "bot_a",
				name: "Atlas",
				hue: "#ef6b6b",
				lastPreview: "hello",
			},
		]);
		expect(readCachedBots()).toEqual([
			{
				id: "bot_a",
				name: "Atlas",
				hue: "#ef6b6b",
				lastPreview: "hello",
			},
		]);

		cacheLastStream("bot_a", [
			{ id: "1", role: "user", body: "hi", at: "9:00 AM" },
			{ id: "2", role: "assistant", body: "hey", at: "9:01 AM" },
		]);
		expect(getLastStreamBotId()).toBe("bot_a");
		expect(readCachedStream("bot_a")?.length).toBe(2);
	});

	it("maps transcript messages for offline storage", () => {
		const offline = transcriptToOffline([
			{
				id: 1,
				role: "user",
				text: "ping",
				visibleToUser: true,
				visibleToModel: true,
				timestamp: 1_700_000_000_000,
			},
			{
				id: 2,
				role: "assistant",
				text: "pong",
				visibleToUser: true,
				visibleToModel: true,
				timestamp: 1_700_000_000_500,
			},
			{
				id: 3,
				role: "system",
				text: "hidden",
				visibleToUser: false,
				visibleToModel: false,
			},
		]);
		expect(offline).toHaveLength(2);
		expect(offline[0]?.role).toBe("user");
		expect(offline[1]?.role).toBe("assistant");
		expect(offline[0]?.body).toBe("ping");
	});
});
