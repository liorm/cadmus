/** Wait this long while disconnected before showing “connection lost”. */
export const DISCONNECT_UI_DELAY_MS = 30_000;

/** How long the “Back online” flash stays visible after a shown lost state. */
export const BACK_ONLINE_FLASH_MS = 2_400;

export type DisconnectUiPhase = "idle" | "pending" | "lost" | "back-online";

export type DisconnectUiEvent =
	| { type: "offline" }
	| { type: "online" }
	| { type: "delay_elapsed" }
	| { type: "flash_elapsed" }
	/** PWA resume while still offline: hide lost and restart the 30s wait. */
	| { type: "restart_debounce" };

/**
 * Debounced disconnect banner state:
 * - `pending`: disconnected, timer running; bar hidden
 * - `lost`: still disconnected after delay; show “connection lost”
 * - `back-online`: reconnected after a shown lost state; brief flash
 * - Reconnect during `pending` → `idle` (no flash)
 * - `restart_debounce`: force `pending` (used when the app becomes active again)
 */
export function reduceDisconnectUi(
	phase: DisconnectUiPhase,
	event: DisconnectUiEvent,
): DisconnectUiPhase {
	switch (event.type) {
		case "offline":
			if (phase === "lost" || phase === "pending") return phase;
			return "pending";
		case "online":
			if (phase === "lost") return "back-online";
			if (phase === "back-online") return "back-online";
			return "idle";
		case "delay_elapsed":
			return phase === "pending" ? "lost" : phase;
		case "flash_elapsed":
			return phase === "back-online" ? "idle" : phase;
		case "restart_debounce":
			return "pending";
	}
}

/** True when the document is in the foreground (PWA / tab visible). */
export function isDocumentActive(
	doc: { visibilityState: string } = document,
): boolean {
	return doc.visibilityState === "visible";
}
