import { afterEach, beforeAll, describe, expect, it } from "bun:test";
import {
	dismissInstallHint,
	INSTALL_HINT_COOLDOWN_MS,
	isInstallHintCoolingDown,
	isIosSafari,
	isStandaloneDisplay,
	readInstallHintDismissedAt,
} from "./install-hint";

const DISMISS_KEY = "cadmus.mobile.install-hint.v1";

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
	localStorage.removeItem(DISMISS_KEY);
});

describe("install-hint", () => {
	it("tracks dismiss cooldown", () => {
		expect(readInstallHintDismissedAt()).toBeNull();
		expect(isInstallHintCoolingDown(1_000)).toBe(false);

		dismissInstallHint(1_000);
		expect(readInstallHintDismissedAt()).toBe(1_000);
		expect(isInstallHintCoolingDown(1_000 + 1_000)).toBe(true);
		expect(isInstallHintCoolingDown(1_000 + INSTALL_HINT_COOLDOWN_MS + 1)).toBe(
			false,
		);
	});

	it("detects standalone display modes", () => {
		const standalone = {
			matchMedia: (q: string) => ({
				matches: q.includes("standalone"),
			}),
			navigator: {},
		} as unknown as Window;
		expect(isStandaloneDisplay(standalone)).toBe(true);

		const browser = {
			matchMedia: () => ({ matches: false }),
			navigator: {},
		} as unknown as Window;
		expect(isStandaloneDisplay(browser)).toBe(false);

		const iosHome = {
			matchMedia: () => ({ matches: false }),
			navigator: { standalone: true },
		} as unknown as Window;
		expect(isStandaloneDisplay(iosHome)).toBe(true);
	});

	it("detects iOS Safari vs other iOS browsers", () => {
		expect(
			isIosSafari({
				userAgent:
					"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
				maxTouchPoints: 5,
			}),
		).toBe(true);

		expect(
			isIosSafari({
				userAgent:
					"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1",
				maxTouchPoints: 5,
			}),
		).toBe(false);

		expect(
			isIosSafari({
				userAgent:
					"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
				maxTouchPoints: 0,
			}),
		).toBe(false);
	});
});
