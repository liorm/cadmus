import { describe, expect, it } from "bun:test";
import { connectionUiFlags, isRawOffline } from "./connection-status";

describe("isRawOffline", () => {
	it("is offline when the browser reports offline", () => {
		expect(
			isRawOffline({
				browserOnline: false,
				connectionStatus: "connected",
				offlineSim: false,
				isDev: false,
			}),
		).toBe(true);
	});

	it("is offline when the workspace socket is not connected", () => {
		expect(
			isRawOffline({
				browserOnline: true,
				connectionStatus: "connecting",
				offlineSim: false,
				isDev: false,
			}),
		).toBe(true);
		expect(
			isRawOffline({
				browserOnline: true,
				connectionStatus: "disconnected",
				offlineSim: false,
				isDev: false,
			}),
		).toBe(true);
	});

	it("is online only when browser + socket are up", () => {
		expect(
			isRawOffline({
				browserOnline: true,
				connectionStatus: "connected",
				offlineSim: false,
				isDev: false,
			}),
		).toBe(false);
	});

	it("honors DEV offlineSim only in development", () => {
		expect(
			isRawOffline({
				browserOnline: true,
				connectionStatus: "connected",
				offlineSim: true,
				isDev: true,
			}),
		).toBe(true);
		expect(
			isRawOffline({
				browserOnline: true,
				connectionStatus: "connected",
				offlineSim: true,
				isDev: false,
			}),
		).toBe(false);
	});
});

describe("connectionUiFlags", () => {
	it("exposes offline UI only for the debounced lost phase", () => {
		expect(connectionUiFlags("idle")).toEqual({
			showLost: false,
			showBackOnline: false,
			offline: false,
		});
		expect(connectionUiFlags("pending")).toEqual({
			showLost: false,
			showBackOnline: false,
			offline: false,
		});
		expect(connectionUiFlags("lost")).toEqual({
			showLost: true,
			showBackOnline: false,
			offline: true,
		});
		expect(connectionUiFlags("back-online")).toEqual({
			showLost: false,
			showBackOnline: true,
			offline: false,
		});
	});
});
