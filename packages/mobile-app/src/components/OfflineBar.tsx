import { RefreshCw, Wifi, WifiOff } from "lucide-react";
import { useEffect, useReducer, useState } from "react";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import {
	BACK_ONLINE_FLASH_MS,
	DISCONNECT_UI_DELAY_MS,
	reduceDisconnectUi,
} from "@/lib/offline-bar-status";
import { useEffectiveOffline } from "@/lib/prototype-state";

/**
 * Light offline / reconnect affordance while cached bots & streams are shown.
 * Disconnect UI is debounced so brief connecting blips (reload) stay silent.
 */
export function OfflineBar() {
	const { client, connectionStatus, refreshDirectory } = useMemberWorkspace();
	const offline = useEffectiveOffline(connectionStatus !== "connected");
	const [phase, dispatch] = useReducer(reduceDisconnectUi, "idle");
	const [retrying, setRetrying] = useState(false);

	// Drive pending/lost from connectivity; clear the 30s timer on early reconnect.
	useEffect(() => {
		if (offline) {
			dispatch({ type: "offline" });
			const t = setTimeout(() => {
				dispatch({ type: "delay_elapsed" });
			}, DISCONNECT_UI_DELAY_MS);
			return () => clearTimeout(t);
		}
		dispatch({ type: "online" });
	}, [offline]);

	// “Back online” flash only after a shown lost state.
	useEffect(() => {
		if (phase !== "back-online") return;
		const t = setTimeout(() => {
			dispatch({ type: "flash_elapsed" });
		}, BACK_ONLINE_FLASH_MS);
		return () => clearTimeout(t);
	}, [phase]);

	const retry = () => {
		if (retrying) return;
		setRetrying(true);
		try {
			client.connectWebSocket();
			void refreshDirectory().finally(() => setRetrying(false));
		} catch {
			setRetrying(false);
		}
	};

	if (phase === "back-online") {
		return (
			<div
				className="anim-bar-in sticky top-0 z-30 flex items-center justify-center gap-2 border-b border-[color-mix(in_oklab,var(--ok)_35%,transparent)] bg-[color-mix(in_oklab,var(--ok)_14%,#0b0c0e)] px-3 py-2 text-sm text-[color-mix(in_oklab,var(--ok)_85%,white)]"
				role="status"
			>
				<Wifi className="size-4 shrink-0" aria-hidden />
				<span className="font-medium">Back online</span>
			</div>
		);
	}

	if (phase !== "lost") return null;

	const reconnecting =
		connectionStatus === "connecting" || connectionStatus === "disconnected";
	const label =
		typeof navigator !== "undefined" && !navigator.onLine
			? "You’re offline — showing cached bots & streams"
			: reconnecting
				? "Connection lost — showing cached bots & streams"
				: "Offline — showing cached bots & streams";

	return (
		<div
			className="anim-bar-in sticky top-0 z-30 flex items-center justify-center gap-2 border-b border-amber-500/25 bg-[color-mix(in_oklab,var(--accent)_16%,#1a1408)] px-3 py-2 text-sm text-accent"
			role="status"
		>
			<WifiOff className="size-4 shrink-0" aria-hidden />
			<span className="font-medium">{label}</span>
			<button
				type="button"
				onClick={retry}
				disabled={retrying}
				className="ml-1 inline-flex items-center gap-1 rounded-lg border border-accent/30 bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent hover:bg-accent/20 disabled:opacity-60"
			>
				<RefreshCw
					className={`size-3.5 ${retrying ? "animate-spin" : ""}`}
					aria-hidden
				/>
				{retrying ? "Retrying…" : "Retry"}
			</button>
		</div>
	);
}
