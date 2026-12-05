import { beforeEach, describe, expect, it } from "bun:test";
import {
	clearComposerDraft,
	composerDraftKey,
	readComposerDraft,
	writeComposerDraft,
} from "./composer-draft";

function memoryStorage(): Storage {
	const map = new Map<string, string>();
	return {
		get length() {
			return map.size;
		},
		clear() {
			map.clear();
		},
		getItem(key: string) {
			return map.has(key) ? (map.get(key) as string) : null;
		},
		key() {
			return null;
		},
		removeItem(key: string) {
			map.delete(key);
		},
		setItem(key: string, value: string) {
			map.set(key, String(value));
		},
	};
}

describe("composer-draft", () => {
	let storage: Storage;

	beforeEach(() => {
		storage = memoryStorage();
	});

	it("round-trips unsent text per bot id", () => {
		expect(composerDraftKey("bot-1")).toBe("cadmus.mobile.composer.bot-1");
		writeComposerDraft("bot-1", "hello", storage);
		expect(readComposerDraft("bot-1", storage)).toBe("hello");
		expect(readComposerDraft("bot-2", storage)).toBe("");
		clearComposerDraft("bot-1", storage);
		expect(readComposerDraft("bot-1", storage)).toBe("");
	});

	it("clears when writing empty text", () => {
		writeComposerDraft("bot-1", "x", storage);
		writeComposerDraft("bot-1", "", storage);
		expect(storage.getItem(composerDraftKey("bot-1"))).toBeNull();
	});
});
