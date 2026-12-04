import type { ConnectionStatus } from "@cadmus/contract/client";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useMemo,
	useReducer,
} from "react";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import { connectionUiFlags, isRawOffline } from "@/lib/connection-status";
import {
	BACK_ONLINE_FLASH_MS,
	DISCONNECT_UI_DELAY_MS,
	type DisconnectUiPhase,
	reduceDisconnectUi,
} from "@/lib/offline-bar-status";
import { useBrowserOnline, usePrototypeUi } from "@/lib/prototype-state";

export type ConnectionUi = {
	connectionStatus: ConnectionStatus;
	browserOnline: boolean;
	/** Immediate offline from browser, WS, or DEV sim. */
	rawOffline: boolean;
	phase: DisconnectUiPhase;
	/** Debounced: show “connection lost” chrome / cached bots messaging. */
	showLost: boolean;
	showBackOnline: boolean;
	/**
	 * Shared offline UI signal (`showLost`). OfflineBar, BotList, and StreamView
	 * must use this instead of computing offline locally.
	 */
	offline: boolean;
};

const Ctx = createContext<ConnectionUi | null>(null);

/**
 * Single detector for connection-lost / online UI (includes the 30s debounce).
 * Mount once under MemberWorkspaceProvider + PrototypeProvider.
 */
export function ConnectionStatusProvider({
	children,
}: {
	children: ReactNode;
}) {
	const { connectionStatus } = useMemberWorkspace();
	const { offlineSim } = usePrototypeUi();
	const browserOnline = useBrowserOnline();

	const rawOffline = isRawOffline({
		browserOnline,
		connectionStatus,
		offlineSim,
		isDev: import.meta.env.DEV,
	});

	const [phase, dispatch] = useReducer(
		reduceDisconnectUi,
		"idle" as DisconnectUiPhase,
	);

	// Drive pending/lost from connectivity; clear the 30s timer on early reconnect.
	useEffect(() => {
		if (rawOffline) {
			dispatch({ type: "offline" });
			const t = setTimeout(() => {
				dispatch({ type: "delay_elapsed" });
			}, DISCONNECT_UI_DELAY_MS);
			return () => clearTimeout(t);
		}
		dispatch({ type: "online" });
	}, [rawOffline]);

	// “Back online” flash only after a shown lost state.
	useEffect(() => {
		if (phase !== "back-online") return;
		const t = setTimeout(() => {
			dispatch({ type: "flash_elapsed" });
		}, BACK_ONLINE_FLASH_MS);
		return () => clearTimeout(t);
	}, [phase]);

	const value = useMemo<ConnectionUi>(() => {
		const flags = connectionUiFlags(phase);
		return {
			connectionStatus,
			browserOnline,
			rawOffline,
			phase,
			...flags,
		};
	}, [browserOnline, connectionStatus, phase, rawOffline]);

	return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useConnectionStatus(): ConnectionUi {
	const ctx = useContext(Ctx);
	if (!ctx) {
		throw new Error("useConnectionStatus outside ConnectionStatusProvider");
	}
	return ctx;
}
