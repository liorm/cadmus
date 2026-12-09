import type { ChatStatusRecord } from "@cadmus/contract/types";
import { contextUsageFromStatus } from "@/lib/context-usage";
import { cn } from "@/lib/utils";

export function ContextUsageMeter({
	status,
	className,
}: {
	status: ChatStatusRecord | undefined | null;
	className?: string;
}) {
	const snap = contextUsageFromStatus(status);
	if (!snap) {
		return (
			<section
				aria-label="Conversation context usage"
				className={cn(
					"rounded-md border border-border bg-bg/40 px-2.5 py-2 text-[11px] text-text-muted",
					className,
				)}
			>
				Context usage will appear once chat status loads.
			</section>
		);
	}

	const pct = snap.percent ?? 0;
	const barTone =
		pct >= 90 ? "bg-destructive" : pct >= 70 ? "bg-accent" : "bg-accent/70";

	return (
		<section
			aria-label="Conversation context usage"
			className={cn(
				"rounded-md border border-border bg-bg/40 px-2.5 py-2",
				className,
			)}
		>
			<div className="flex items-baseline justify-between gap-2">
				<span className="text-[11px] font-semibold tracking-wide text-text-muted uppercase">
					Context
				</span>
				<span className="font-mono text-[11px] text-text">{snap.label}</span>
			</div>
			{snap.contextWindow !== null ? (
				<div
					className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-raised"
					role="progressbar"
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={Math.round(pct)}
					aria-label="Context window fill"
				>
					<div
						className={cn("h-full rounded-full transition-[width]", barTone)}
						style={{ width: `${pct}%` }}
					/>
				</div>
			) : null}
			<p className="mt-1.5 text-[11px] text-text-muted">{snap.detail}</p>
		</section>
	);
}
