import { Eye, Wifi, WifiOff } from "lucide-react";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import { cn } from "@/lib/cn";
import { usePrototypeUi } from "@/lib/prototype-state";

/** Reviewer-only controls — not product chrome (`import.meta.env.DEV` only). */
export function PrototypeDock() {
	const { offlineSim, setOfflineSim, devRoleOverride, setDevRoleOverride } =
		usePrototypeUi();
	const { connectionStatus } = useMemberWorkspace();

	return (
		<div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-start p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:justify-end md:p-3">
			<div className="pointer-events-auto flex max-w-[min(100%,22rem)] flex-wrap items-center gap-1 rounded-2xl border border-border/80 bg-surface/95 px-2 py-1.5 text-xs shadow-lg backdrop-blur-md">
				<span
					className="inline-flex max-w-[9rem] flex-col px-2 text-muted sm:max-w-none"
					title={connectionStatus}
				>
					<span className="inline-flex items-center gap-1">
						<Eye className="size-3.5 shrink-0" aria-hidden />
						<span className="hidden truncate sm:inline">DEV review</span>
					</span>
					<span className="hidden truncate text-[10px] text-muted/80 sm:block">
						{connectionStatus}
					</span>
				</span>
				<button
					type="button"
					onClick={() => setDevRoleOverride("account-admin")}
					className={cn(
						"rounded-xl px-2.5 py-1.5 font-medium transition",
						devRoleOverride === "account-admin"
							? "bg-accent text-on-accent"
							: "text-muted hover:bg-ink-wash hover:text-text",
					)}
				>
					Admin hat
				</button>
				<button
					type="button"
					onClick={() => setDevRoleOverride("user")}
					className={cn(
						"rounded-xl px-2.5 py-1.5 font-medium transition",
						devRoleOverride === "user"
							? "bg-accent text-on-accent"
							: "text-muted hover:bg-ink-wash hover:text-text",
					)}
				>
					User hat
				</button>
				<span className="mx-0.5 h-4 w-px bg-border" aria-hidden />
				<button
					type="button"
					onClick={() => setOfflineSim(!offlineSim)}
					className={cn(
						"inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-medium transition",
						offlineSim
							? "bg-accent/20 text-accent"
							: "text-muted hover:bg-ink-wash hover:text-text",
					)}
					aria-pressed={offlineSim}
				>
					{offlineSim ? (
						<WifiOff className="size-3.5" aria-hidden />
					) : (
						<Wifi className="size-3.5" aria-hidden />
					)}
					{offlineSim ? "Offline sim" : "Online"}
				</button>
			</div>
		</div>
	);
}
