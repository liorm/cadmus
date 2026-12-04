import type { ConnectionStatus } from "@cadmus/contract/client";
import type { DisconnectUiPhase } from "@/lib/offline-bar-status";

/** Inputs that feed the shared connection / offline detector. */
export type RawOfflineInput = {
	browserOnline: boolean;
	connectionStatus: ConnectionStatus;
	/** DEV PrototypeDock offline simulation. */
	offlineSim: boolean;
	isDev: boolean;
};

/**
 * Immediate offline: browser offline, workspace socket not connected, or DEV sim.
 * Does not apply the 30s “lost” debounce — that lives in `reduceDisconnectUi`.
 */
export function isRawOffline(input: RawOfflineInput): boolean {
	return (
		!input.browserOnline ||
		input.connectionStatus !== "connected" ||
		(input.isDev && input.offlineSim)
	);
}

/** Debounced chrome that OfflineBar / cached-bots label / stream offline mode share. */
export function connectionUiFlags(phase: DisconnectUiPhase): {
	showLost: boolean;
	showBackOnline: boolean;
	/** Alias for showLost — shared offline UI signal. */
	offline: boolean;
} {
	const showLost = phase === "lost";
	const showBackOnline = phase === "back-online";
	return { showLost, showBackOnline, offline: showLost };
}
