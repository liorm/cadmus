import { RefreshCw } from "lucide-react";
import { useAppUpdate } from "@/context/AppUpdateContext";
import { uiCopy } from "@/lib/ui-copy";

/**
 * Unobtrusive sticky bar when a newer build / waiting SW is available.
 * Reload activates the waiting worker (SKIP_WAITING) then reloads the page.
 * Composer drafts live in sessionStorage so unsent input survives the reload.
 */
export function UpdateBanner() {
	const { updateAvailable, reloading, reloadToUpdate } = useAppUpdate();

	if (!updateAvailable) return null;

	return (
		<div
			className="anim-bar-in sticky top-0 z-[35] flex items-center justify-center gap-2 border-b border-[color-mix(in_oklab,var(--accent)_40%,transparent)] bg-[color-mix(in_oklab,var(--accent)_18%,#0b0c0e)] px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-sm text-accent"
			role="status"
			aria-live="polite"
		>
			<span className="font-medium">{uiCopy.updateAvailableTitle}</span>
			<span className="hidden text-muted sm:inline">
				{uiCopy.updateAvailableBody}
			</span>
			<button
				type="button"
				onClick={() => void reloadToUpdate()}
				disabled={reloading}
				className="ml-1 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-accent/30 bg-accent/10 px-3 text-xs font-semibold text-accent transition hover:bg-accent/20 active:scale-95 disabled:opacity-60"
			>
				<RefreshCw
					className={`size-3.5 ${reloading ? "animate-spin" : ""}`}
					aria-hidden
				/>
				{reloading ? uiCopy.reloading : uiCopy.reload}
			</button>
		</div>
	);
}
