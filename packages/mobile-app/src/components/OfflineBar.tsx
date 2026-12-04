import { WifiOff } from "lucide-react";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import { useEffectiveOffline } from "@/lib/prototype-state";

export function OfflineBar() {
	const { connectionStatus } = useMemberWorkspace();
	const offline = useEffectiveOffline(connectionStatus !== "connected");
	if (!offline) return null;

	return (
		<div
			className="anim-bar-in sticky top-0 z-30 flex items-center justify-center gap-2 border-b border-amber-500/25 bg-[color-mix(in_oklab,var(--accent)_16%,#1a1408)] px-3 py-2 text-sm text-accent"
			role="status"
		>
			<WifiOff className="size-4 shrink-0" aria-hidden />
			<span className="font-medium">
				Offline — recent bots & cached streams are readable
			</span>
		</div>
	);
}
