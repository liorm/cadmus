import { RefreshCw, Wifi, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import { useEffectiveOffline } from "@/lib/prototype-state";

/**
 * Light offline / reconnect affordance while cached bots & streams are shown.
 */
export function OfflineBar() {
	const { client, connectionStatus, refreshDirectory } = useMemberWorkspace();
	const offline = useEffectiveOffline(connectionStatus !== "connected");
	const [wasOffline, setWasOffline] = useState(false);
	const [reconnectedFlash, setReconnectedFlash] = useState(false);
	const [retrying, setRetrying] = useState(false);

	useEffect(() => {
		if (offline) {
			setWasOffline(true);
			setReconnectedFlash(false);
			return;
		}
		if (!wasOffline) return;
		setReconnectedFlash(true);
		const t = setTimeout(() => {
			setReconnectedFlash(false);
			setWasOffline(false);
		}, 2_400);
		return () => clearTimeout(t);
	}, [offline, wasOffline]);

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

	if (reconnectedFlash && !offline) {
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

	if (!offline) return null;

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
