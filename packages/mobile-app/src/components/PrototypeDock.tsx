import { Eye, Wifi, WifiOff } from "lucide-react";
import { cn } from "@/lib/cn";
import { usePrototype } from "@/lib/prototype-state";

/** Reviewer-only controls — not product chrome. */
export function PrototypeDock() {
	const { role, setRole, offline, setOffline, signedIn } = usePrototype();
	if (!signedIn) return null;

	return (
		<div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-start p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:justify-end md:p-3">
			<div className="pointer-events-auto flex max-w-[min(100%,22rem)] flex-wrap items-center gap-1 rounded-2xl border border-border/80 bg-surface/95 px-2 py-1.5 text-xs shadow-lg backdrop-blur-md">
				<span className="inline-flex items-center gap-1 px-2 text-muted">
					<Eye className="size-3.5" aria-hidden />
					<span className="hidden sm:inline">Prototype</span>
				</span>
				<button
					type="button"
					onClick={() => setRole("account-admin")}
					className={cn(
						"rounded-xl px-2.5 py-1.5 font-medium transition",
						role === "account-admin"
							? "bg-accent text-on-accent"
							: "text-muted hover:bg-ink-wash hover:text-text",
					)}
				>
					Admin hat
				</button>
				<button
					type="button"
					onClick={() => setRole("user")}
					className={cn(
						"rounded-xl px-2.5 py-1.5 font-medium transition",
						role === "user"
							? "bg-accent text-on-accent"
							: "text-muted hover:bg-ink-wash hover:text-text",
					)}
				>
					User hat
				</button>
				<span className="mx-0.5 h-4 w-px bg-border" aria-hidden />
				<button
					type="button"
					onClick={() => setOffline(!offline)}
					className={cn(
						"inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-medium transition",
						offline
							? "bg-accent/20 text-accent"
							: "text-muted hover:bg-ink-wash hover:text-text",
					)}
					aria-pressed={offline}
				>
					{offline ? (
						<WifiOff className="size-3.5" aria-hidden />
					) : (
						<Wifi className="size-3.5" aria-hidden />
					)}
					{offline ? "Offline" : "Online"}
				</button>
			</div>
		</div>
	);
}
