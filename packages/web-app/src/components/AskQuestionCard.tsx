import type {
	AskQuestionAnswer,
	AskQuestionArgs,
} from "@cadmus/contract/tools";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	formatAskQuestionAnswerSummary,
	parseAskQuestionAnswer,
	parseAskQuestionArgs,
} from "@/lib/ask-question";
import { cn } from "@/lib/utils";

export interface AskQuestionCardProps {
	toolCallId: string;
	args: unknown;
	resultContent?: string;
	readOnly?: boolean;
	submitting?: boolean;
	onSubmit?: (answer: AskQuestionAnswer) => void | Promise<void>;
	compact?: boolean;
}

export function AskQuestionCard({
	toolCallId,
	args,
	resultContent,
	readOnly = false,
	submitting = false,
	onSubmit,
	compact = false,
}: AskQuestionCardProps) {
	const question = parseAskQuestionArgs(args);
	const answered = parseAskQuestionAnswer(resultContent);
	const locked = readOnly || Boolean(answered) || !onSubmit;

	const [selected, setSelected] = useState<string[]>(
		() => answered?.selected ?? [],
	);
	const [otherEnabled, setOtherEnabled] = useState(() =>
		Boolean(answered?.other),
	);
	const [otherText, setOtherText] = useState(() => answered?.other ?? "");
	const [error, setError] = useState<string | undefined>();

	if (!question) {
		return (
			<div
				data-testid={`ask-question-${toolCallId}`}
				className="rounded-md border border-border bg-surface px-3 py-2 text-xs text-text-muted"
			>
				Invalid ask_question payload
			</div>
		);
	}

	const toggle = (id: string) => {
		if (locked || submitting) return;
		setError(undefined);
		if (question.type === "single") {
			setSelected([id]);
			return;
		}
		setSelected((prev) =>
			prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
		);
	};

	const otherValue =
		otherEnabled && otherText.trim() ? otherText.trim() : undefined;
	const canSubmit =
		!locked && !submitting && (selected.length > 0 || Boolean(otherValue));

	const submit = async () => {
		if (!canSubmit || !onSubmit) return;
		const payload: AskQuestionAnswer = {
			selected,
			...(otherValue ? { other: otherValue } : {}),
		};
		if (payload.selected.length === 0 && !payload.other) {
			setError("Select an option or type another answer.");
			return;
		}
		try {
			await onSubmit(payload);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not submit answer.");
		}
	};

	if (answered) {
		return (
			<div
				data-testid={`ask-question-${toolCallId}`}
				data-answered="true"
				className={cn(
					"rounded-md border border-border bg-surface text-text",
					compact
						? "px-2 py-1.5 text-xs"
						: "px-3 py-2 text-[length:var(--fs-sm)]",
				)}
			>
				<div className="font-medium text-text">{question.question}</div>
				<div className="mt-1 text-text-muted">
					Answered: {formatAskQuestionAnswerSummary(question, answered)}
				</div>
			</div>
		);
	}

	return (
		<div
			data-testid={`ask-question-${toolCallId}`}
			data-answered="false"
			className={cn(
				"rounded-md border border-border bg-surface text-text",
				compact ? "px-2 py-2" : "px-3 py-3",
			)}
		>
			<div
				className={cn(
					"font-medium",
					compact ? "text-xs" : "text-[length:var(--fs-sm)]",
				)}
			>
				{question.question}
			</div>
			<p className="mt-1 text-[11px] text-text-muted">
				{question.type === "single"
					? "Choose one option"
					: "Choose any that apply"}
				{" · "}
				Or type another answer
			</p>
			<ul className="mt-2 space-y-1.5">
				{question.options.map((option) => {
					const checked = selected.includes(option.id);
					return (
						<li key={option.id}>
							<button
								type="button"
								disabled={locked || submitting}
								aria-pressed={checked}
								onClick={() => toggle(option.id)}
								className={cn(
									"flex w-full items-start gap-2 rounded-md border px-2.5 py-2 text-left transition",
									checked
										? "border-accent bg-accent/10"
										: "border-border hover:bg-surface-raised",
									(locked || submitting) && "cursor-default opacity-80",
								)}
							>
								<span
									aria-hidden
									className={cn(
										"mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border text-[10px]",
										question.type === "single" ? "rounded-full" : "rounded-sm",
										checked
											? "border-accent bg-accent text-[#0b0c0e]"
											: "border-border text-transparent",
									)}
								>
									{checked ? "✓" : "·"}
								</span>
								<span className="min-w-0 flex-1">
									<span className="block text-[length:var(--fs-sm)] font-medium">
										{option.label}
									</span>
									{option.description ? (
										<span className="mt-0.5 block text-[11px] text-text-muted">
											{option.description}
										</span>
									) : null}
								</span>
							</button>
						</li>
					);
				})}
			</ul>
			<div className="mt-2 space-y-1.5">
				<label className="flex items-center gap-2 text-[length:var(--fs-xs)] text-text-muted">
					<input
						type="checkbox"
						checked={otherEnabled}
						disabled={locked || submitting}
						onChange={(e) => {
							setOtherEnabled(e.target.checked);
							setError(undefined);
						}}
						className="size-4 accent-[var(--accent)]"
					/>
					Other
				</label>
				{otherEnabled ? (
					<textarea
						value={otherText}
						disabled={locked || submitting}
						onChange={(e) => {
							setOtherText(e.target.value);
							setError(undefined);
						}}
						rows={2}
						placeholder="Type another option…"
						className="w-full resize-none rounded-md border border-border bg-bg px-2.5 py-2 text-[length:var(--fs-sm)] text-text outline-none focus-visible:ring-2 focus-visible:ring-accent"
					/>
				) : null}
			</div>
			{error ? (
				<p className="mt-2 text-[11px] text-status-failed" role="alert">
					{error}
				</p>
			) : null}
			{!locked ? (
				<div className="mt-3 flex justify-end">
					<Button
						type="button"
						disabled={!canSubmit}
						onClick={() => void submit()}
						className="min-h-0 h-8 px-3 text-[length:var(--fs-xs)]"
					>
						{submitting ? "Sending…" : "Submit answer"}
					</Button>
				</div>
			) : null}
		</div>
	);
}

/** Narrow helper for typed props construction. */
export type AskQuestionView = AskQuestionArgs;
