import type { AskQuestionAnswer } from "@cadmus/contract/tools";
import { useState } from "react";
import {
	formatAskQuestionAnswerSummary,
	parseAskQuestionAnswer,
	parseAskQuestionArgs,
} from "@/lib/ask-question";
import { cn } from "@/lib/cn";

export interface AskQuestionCardProps {
	toolCallId: string;
	args: unknown;
	resultContent?: string;
	readOnly?: boolean;
	submitting?: boolean;
	onSubmit?: (answer: AskQuestionAnswer) => void | Promise<void>;
}

export function AskQuestionCard({
	toolCallId,
	args,
	resultContent,
	readOnly = false,
	submitting = false,
	onSubmit,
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
				className="rounded-2xl border border-border bg-surface px-3 py-2 text-sm text-muted"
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
				className="rounded-2xl border border-border bg-surface px-3 py-2.5 text-sm text-text"
			>
				<div className="font-medium">{question.question}</div>
				<div className="mt-1 text-muted">
					Answered: {formatAskQuestionAnswerSummary(question, answered)}
				</div>
			</div>
		);
	}

	return (
		<div
			data-testid={`ask-question-${toolCallId}`}
			data-answered="false"
			className="rounded-2xl border border-border bg-surface px-3 py-3 text-sm text-text"
		>
			<div className="font-medium">{question.question}</div>
			<p className="mt-1 text-xs text-muted">
				{question.type === "single"
					? "Choose one option"
					: "Choose any that apply"}
				{" · "}
				Or type another answer
			</p>
			<ul className="mt-2 space-y-2">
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
									"tap-row flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99]",
									checked
										? "border-accent bg-accent/10"
										: "border-border hover:bg-surface-raised",
									(locked || submitting) && "opacity-80",
								)}
							>
								<span
									aria-hidden
									className={cn(
										"mt-0.5 flex size-5 shrink-0 items-center justify-center border text-[11px]",
										question.type === "single" ? "rounded-full" : "rounded-md",
										checked
											? "border-accent bg-accent text-[#0b0c0e]"
											: "border-border text-transparent",
									)}
								>
									{checked ? "✓" : "·"}
								</span>
								<span className="min-w-0 flex-1">
									<span className="block font-medium">{option.label}</span>
									{option.description ? (
										<span className="mt-0.5 block text-xs text-muted">
											{option.description}
										</span>
									) : null}
								</span>
							</button>
						</li>
					);
				})}
			</ul>
			<div className="mt-3 space-y-2">
				<label className="flex min-h-11 items-center gap-3 text-sm text-muted">
					<input
						type="checkbox"
						checked={otherEnabled}
						disabled={locked || submitting}
						onChange={(e) => {
							setOtherEnabled(e.target.checked);
							setError(undefined);
						}}
						className="size-5 accent-[var(--accent)]"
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
						className="w-full resize-none rounded-xl border border-border bg-bg px-3 py-2.5 text-base text-text outline-none focus-visible:ring-2 focus-visible:ring-accent md:text-[15px]"
					/>
				) : null}
			</div>
			{error ? (
				<p className="mt-2 text-xs text-status-failed" role="alert">
					{error}
				</p>
			) : null}
			{!locked ? (
				<button
					type="button"
					disabled={!canSubmit}
					onClick={() => void submit()}
					className={cn(
						"mt-3 flex min-h-11 w-full items-center justify-center rounded-xl px-3 text-sm font-medium transition active:scale-[0.99]",
						canSubmit
							? "bg-accent text-[#0b0c0e]"
							: "bg-surface-raised text-muted",
					)}
				>
					{submitting ? "Sending…" : "Submit answer"}
				</button>
			) : null}
		</div>
	);
}
