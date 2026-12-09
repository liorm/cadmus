import { useEffect, useState } from "react";
import { useAppActive } from "@/lib/app-active";
import { cn } from "@/lib/cn";
import { streamBubbleClass } from "@/lib/stream-bubbles";
import { toolDisplayName, workingPhrase } from "@/lib/working-status";

export function WorkingStatus({
	streamText,
	toolCallCount = 0,
	lastToolName,
	grouped = false,
	className,
}: {
	streamText?: string;
	toolCallCount?: number;
	lastToolName?: string;
	grouped?: boolean;
	className?: string;
}) {
	const [tick, setTick] = useState(0);
	const appActive = useAppActive();

	useEffect(() => {
		if (!appActive) return;
		const id = window.setInterval(() => {
			setTick((n) => n + 1);
		}, 2200);
		return () => window.clearInterval(id);
	}, [appActive]);

	const hasStream = Boolean(streamText?.trim());
	const phrase = workingPhrase(tick, {
		toolCallCount,
		lastToolName,
		hasStream,
	});

	const toolsLabel =
		toolCallCount > 0
			? `${toolCallCount} tool call${toolCallCount === 1 ? "" : "s"}`
			: null;
	const toolDisplay = lastToolName ? toolDisplayName(lastToolName) : null;
	const statusSummary = [
		toolCallCount > 0 ? "Using tools" : hasStream ? "Writing reply" : "Working",
		toolsLabel,
		toolDisplay?.label,
	]
		.filter(Boolean)
		.join(". ");

	return (
		<div className={cn(streamBubbleClass("assistant", grouped), className)}>
			<span role="status" className="sr-only">
				{statusSummary}
			</span>
			<div className="flex items-center gap-2.5 text-muted" aria-hidden>
				<span className="working-dots">
					<span />
					<span />
					<span />
				</span>
				<span key={phrase} className="working-phrase font-medium text-text/90">
					{phrase}
				</span>
			</div>
			{toolsLabel ? (
				<p className="mt-1.5 text-[12px] text-muted tabular-nums">
					{toolsLabel}
					{toolDisplay ? (
						<span
							className="text-muted/80"
							translate={toolDisplay.isCode ? "no" : undefined}
						>
							{" "}
							· {toolDisplay.label}
						</span>
					) : null}
				</p>
			) : null}
			{hasStream ? (
				<div className="mt-2 whitespace-pre-wrap text-text">
					{streamText}
					<span className="working-caret ml-0.5 inline-block" aria-hidden>
						▍
					</span>
				</div>
			) : (
				<div className="working-shimmer mt-2.5" aria-hidden />
			)}
		</div>
	);
}
