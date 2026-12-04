import { describe, expect, it } from "bun:test";
import {
	BACK_ONLINE_FLASH_MS,
	DISCONNECT_UI_DELAY_MS,
	type DisconnectUiPhase,
	reduceDisconnectUi,
} from "./offline-bar-status";

describe("reduceDisconnectUi", () => {
	it("exposes a 30s disconnect delay and short back-online flash", () => {
		expect(DISCONNECT_UI_DELAY_MS).toBe(30_000);
		expect(BACK_ONLINE_FLASH_MS).toBe(2_400);
	});

	it("starts pending on offline from idle (bar stays hidden)", () => {
		expect(reduceDisconnectUi("idle", { type: "offline" })).toBe("pending");
	});

	it("ignores duplicate offline while pending or lost", () => {
		expect(reduceDisconnectUi("pending", { type: "offline" })).toBe("pending");
		expect(reduceDisconnectUi("lost", { type: "offline" })).toBe("lost");
	});

	it("promotes pending to lost only after delay_elapsed", () => {
		expect(reduceDisconnectUi("pending", { type: "delay_elapsed" })).toBe(
			"lost",
		);
		expect(reduceDisconnectUi("idle", { type: "delay_elapsed" })).toBe("idle");
		expect(reduceDisconnectUi("lost", { type: "delay_elapsed" })).toBe("lost");
	});

	it("clears pending on online without back-online flash", () => {
		expect(reduceDisconnectUi("pending", { type: "online" })).toBe("idle");
		expect(reduceDisconnectUi("idle", { type: "online" })).toBe("idle");
	});

	it("flashes back-online only after a shown lost state", () => {
		expect(reduceDisconnectUi("lost", { type: "online" })).toBe("back-online");
		expect(reduceDisconnectUi("back-online", { type: "online" })).toBe(
			"back-online",
		);
		expect(reduceDisconnectUi("back-online", { type: "flash_elapsed" })).toBe(
			"idle",
		);
	});

	it("covers initial-load reconnect before 30s (no flash)", () => {
		let phase: DisconnectUiPhase = "idle";
		phase = reduceDisconnectUi(phase, { type: "offline" });
		expect(phase).toBe("pending");
		// Timer cleared on reconnect — online before delay_elapsed
		phase = reduceDisconnectUi(phase, { type: "online" });
		expect(phase).toBe("idle");
	});

	it("covers sustained disconnect then reconnect flash", () => {
		let phase: DisconnectUiPhase = "idle";
		phase = reduceDisconnectUi(phase, { type: "offline" });
		phase = reduceDisconnectUi(phase, { type: "delay_elapsed" });
		expect(phase).toBe("lost");
		phase = reduceDisconnectUi(phase, { type: "online" });
		expect(phase).toBe("back-online");
		phase = reduceDisconnectUi(phase, { type: "flash_elapsed" });
		expect(phase).toBe("idle");
	});
});
