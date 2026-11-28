import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
	getSubmitKeyPreference,
	getTimestampsPreference,
	setSubmitKeyPreference,
	setTimestampsPreference,
} from "./preferences.ts";

function createMemoryStorage() {
	const map = new Map<string, string>();
	return {
		getItem: (key: string) => map.get(key) ?? null,
		setItem: (key: string, value: string) => {
			map.set(key, value);
		},
		removeItem: (key: string) => {
			map.delete(key);
		},
		clear: () => {
			map.clear();
		},
	};
}

describe("workspace preferences", () => {
	const originalLocalStorage = Object.getOwnPropertyDescriptor(
		globalThis,
		"localStorage",
	);
	const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");

	beforeEach(() => {
		const storage = createMemoryStorage();
		const target = new EventTarget();
		Object.defineProperty(globalThis, "localStorage", {
			value: storage,
			writable: true,
			configurable: true,
		});
		Object.defineProperty(globalThis, "window", {
			value: target,
			writable: true,
			configurable: true,
		});
	});

	afterEach(() => {
		if (originalLocalStorage) {
			Object.defineProperty(globalThis, "localStorage", originalLocalStorage);
		} else {
			Reflect.deleteProperty(globalThis, "localStorage");
		}
		if (originalWindow) {
			Object.defineProperty(globalThis, "window", originalWindow);
		} else {
			Reflect.deleteProperty(globalThis, "window");
		}
	});

	it("persists timestamp preference and dispatches cadmus:pref", () => {
		expect(getTimestampsPreference()).toBe("relative");

		let events = 0;
		globalThis.window.addEventListener("cadmus:pref", () => {
			events += 1;
		});

		setTimestampsPreference("clock");
		expect(getTimestampsPreference()).toBe("clock");
		expect(events).toBe(1);

		setTimestampsPreference("relative");
		expect(getTimestampsPreference()).toBe("relative");
		expect(events).toBe(2);
	});

	it("persists submit key preference and dispatches cadmus:pref", () => {
		expect(getSubmitKeyPreference()).toBe("enter");

		let events = 0;
		globalThis.window.addEventListener("cadmus:pref", () => {
			events += 1;
		});

		setSubmitKeyPreference("mod-enter");
		expect(getSubmitKeyPreference()).toBe("mod-enter");
		expect(events).toBe(1);
	});
});
