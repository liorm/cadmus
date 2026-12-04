import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { streamBubbleClass } from "@/lib/stream-bubbles";
import { workingPhrase } from "@/lib/working-status";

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

	useEffect(() => {
		const id = window.setInterval(() => {
			setTick((n) => n + 1);
		}, 2200);
		return () => window.clearInterval(id);
	}, []);

	const phrase = workingPhrase(tick, {
		toolCallCount,
		lastToolName,
		hasStream: Boolean(streamText?.trim()),
	});

	const toolsLabel =
		toolCallCount > 0
			? `${toolCallCount} tool call${toolCallCount === 1 ? "" : "s"}`
			: null;

	return (
		<div
			role="status"
			aria-live="polite"
			aria-label={toolsLabel ? `${phrase}. ${toolsLabel}` : phrase}
			className={cn(streamBubbleClass("assistant", grouped), className)}
		>
			<div className="flex items-center gap-2.5 text-muted">
				<span className="working-dots" aria-hidden>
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
					{lastToolName ? (
						<span className="text-muted/80"> · {lastToolName}</span>
					) : null}
				</p>
			) : null}
			{streamText?.trim() ? (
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
