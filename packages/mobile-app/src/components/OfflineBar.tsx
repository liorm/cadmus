import { RefreshCw, Wifi, WifiOff } from "lucide-react";
import { useState } from "react";
import { useConnectionStatus } from "@/context/ConnectionStatusContext";

/**
 * Light offline / reconnect affordance while cached bots & streams are shown.
 * Phase comes from the shared ConnectionStatusProvider (30s debounce).
 */
export function OfflineBar() {
	const {
		connectionStatus,
		browserOnline,
		showLost,
		showBackOnline,
		reconnect,
	} = useConnectionStatus();
	const [retrying, setRetrying] = useState(false);

	const retry = () => {
		if (retrying) return;
		setRetrying(true);
		void reconnect().finally(() => setRetrying(false));
	};

	if (showBackOnline) {
		return (
			<div
				className="anim-bar-in sticky top-0 z-30 flex items-center justify-center gap-2 border-b border-[color-mix(in_oklab,var(--ok)_35%,transparent)] bg-[color-mix(in_oklab,var(--ok)_14%,#0b0c0e)] px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-sm text-[color-mix(in_oklab,var(--ok)_85%,white)]"
				role="status"
			>
				<Wifi className="size-4 shrink-0" aria-hidden />
				<span className="font-medium">Back online</span>
			</div>
		);
	}

	if (!showLost) return null;

	const reconnecting =
		connectionStatus === "connecting" || connectionStatus === "disconnected";
	const label = !browserOnline
		? "You’re offline — showing cached bots & streams"
		: reconnecting
			? "Connection lost — showing cached bots & streams"
			: "Offline — showing cached bots & streams";

	return (
		<div
			className="anim-bar-in sticky top-0 z-30 flex items-center justify-center gap-2 border-b border-amber-500/25 bg-[color-mix(in_oklab,var(--accent)_16%,#1a1408)] px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-sm text-accent"
			role="status"
		>
			<WifiOff className="size-4 shrink-0" aria-hidden />
			<span className="font-medium">{label}</span>
			<button
				type="button"
				onClick={retry}
				disabled={retrying}
				className="ml-1 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-accent/30 bg-accent/10 px-3 text-xs font-semibold text-accent transition hover:bg-accent/20 active:scale-95 disabled:opacity-60"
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
