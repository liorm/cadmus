import type { ConnectionStatus } from "@cadmus/contract/client";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useReducer,
	useRef,
	useState,
} from "react";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import { connectionUiFlags, isRawOffline } from "@/lib/connection-status";
import {
	BACK_ONLINE_FLASH_MS,
	DISCONNECT_UI_DELAY_MS,
	type DisconnectUiPhase,
	isDocumentActive,
	reduceDisconnectUi,
} from "@/lib/offline-bar-status";
import { useBrowserOnline, usePrototypeUi } from "@/lib/prototype-state";

export type ConnectionUi = {
	connectionStatus: ConnectionStatus;
	browserOnline: boolean;
	/** Document/PWA foreground — visibility + pageshow/pagehide/focus. */
	appActive: boolean;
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
	/**
	 * Same path as OfflineBar Retry: reopen `/ws` and refresh the directory.
	 * Called automatically when the app becomes active again.
	 */
	reconnect: () => Promise<void>;
};

const Ctx = createContext<ConnectionUi | null>(null);

/**
 * Foreground / background for the PWA: pause the disconnect debounce while
 * hidden, and treat resume as a fresh 30s window + auto-reconnect.
 */
function useAppActive(): boolean {
	const [active, setActive] = useState(() =>
		typeof document === "undefined" ? true : isDocumentActive(),
	);

	useEffect(() => {
		const syncVisibility = () => setActive(isDocumentActive());
		const onPageHide = () => setActive(false);
		const onPageShow = () => setActive(true);
		const onFocus = () => {
			if (isDocumentActive()) setActive(true);
		};

		document.addEventListener("visibilitychange", syncVisibility);
		window.addEventListener("pagehide", onPageHide);
		window.addEventListener("pageshow", onPageShow);
		window.addEventListener("focus", onFocus);
		syncVisibility();

		return () => {
			document.removeEventListener("visibilitychange", syncVisibility);
			window.removeEventListener("pagehide", onPageHide);
			window.removeEventListener("pageshow", onPageShow);
			window.removeEventListener("focus", onFocus);
		};
	}, []);

	return active;
}

/**
 * Single detector for connection-lost / online UI (includes the 30s debounce).
 * Mount once under MemberWorkspaceProvider + PrototypeProvider.
 */
export function ConnectionStatusProvider({
	children,
}: {
	children: ReactNode;
}) {
	const { client, connectionStatus, refreshDirectory } = useMemberWorkspace();
	const { offlineSim } = usePrototypeUi();
	const browserOnline = useBrowserOnline();
	const appActive = useAppActive();
	const wasActiveRef = useRef(appActive);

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

	const reconnect = useCallback(async () => {
		client.connectWebSocket();
		await refreshDirectory();
	}, [client, refreshDirectory]);

	// Drive pending/lost from connectivity; pause the 30s timer while inactive;
	// on PWA resume, restart the debounce from zero and auto-reconnect.
	useEffect(() => {
		const resumed = appActive && !wasActiveRef.current;
		wasActiveRef.current = appActive;

		if (!appActive) {
			// Timer paused: no delay_elapsed while backgrounded.
			return;
		}

		if (resumed) {
			void reconnect().catch(() => {
				// Status / OfflineBar Retry path already surfaces failures.
			});
		}

		if (rawOffline) {
			dispatch({ type: resumed ? "restart_debounce" : "offline" });
			const t = setTimeout(() => {
				dispatch({ type: "delay_elapsed" });
			}, DISCONNECT_UI_DELAY_MS);
			return () => clearTimeout(t);
		}
		dispatch({ type: "online" });
	}, [appActive, rawOffline, reconnect]);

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
			appActive,
			rawOffline,
			phase,
			reconnect,
			...flags,
		};
	}, [
		appActive,
		browserOnline,
		connectionStatus,
		phase,
		rawOffline,
		reconnect,
	]);

	return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useConnectionStatus(): ConnectionUi {
	const ctx = useContext(Ctx);
	if (!ctx) {
		throw new Error("useConnectionStatus outside ConnectionStatusProvider");
	}
	return ctx;
}
