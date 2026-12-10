import type { BotRecord, ModelInfo } from "@cadmus/contract/types";
import { useNavigate } from "@tanstack/react-router";
import { X } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { ModelSelect } from "@/components/ModelSelect";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import {
	BOT_COLOR_CHOICES,
	botHue,
	colorTokenFromHue,
	DEFAULT_BOT_HUE,
} from "@/lib/bot-colors";
import {
	BOT_EDIT_SECTIONS,
	type BotEditMode,
	botEditSheetTitle,
	botEditSubmitLabel,
} from "@/lib/bot-edit-model";
import { cn } from "@/lib/cn";
import {
	DEFAULT_COMPACT_IDLE_MS,
	DEFAULT_COMPACT_MAX_CONTEXT_TOKENS,
	type IdleUnit,
	idleMsToUnitValue,
	idleUnitValueToMs,
	kToTokens,
	parsePositiveNumber,
	preferIdleUnit,
	tokensToK,
} from "@/lib/compact-settings";
import { pickDefaultModelRef } from "@/lib/model-options";
import { usePrototypeUi } from "@/lib/prototype-state";

type BotEditSheetProps =
	| {
			mode: "create";
			onClose: () => void;
			onCreated?: (botId: string) => void;
	  }
	| {
			mode: "edit";
			botId: string;
			onClose: () => void;
	  };

function initialName(mode: BotEditMode, bot: BotRecord | undefined): string {
	return mode === "edit" ? (bot?.name ?? "") : "";
}

function initialHue(mode: BotEditMode, bot: BotRecord | undefined): string {
	if (mode === "edit" && bot) return botHue(bot);
	return DEFAULT_BOT_HUE;
}

function initialModel(
	mode: BotEditMode,
	bot: BotRecord | undefined,
	models: ModelInfo[],
): string {
	if (mode === "edit" && bot?.model) return bot.model;
	return pickDefaultModelRef(models) ?? "";
}

/** Create or edit bot name, color, and model (same sheet, both modes). */
export function BotEditSheet(props: BotEditSheetProps) {
	const { mode, onClose } = props;
	const botId = mode === "edit" ? props.botId : undefined;
	const { botById, client, refreshDirectory } = useMemberWorkspace();
	const { setBotDraft } = usePrototypeUi();
	const navigate = useNavigate();
	const bot = botId ? botById(botId) : undefined;

	const [name, setName] = useState(() => initialName(mode, bot));
	const [hue, setHue] = useState(() => initialHue(mode, bot));
	const [model, setModel] = useState(() => initialModel(mode, bot, []));
	const initialIdleMs =
		mode === "edit" && bot
			? (bot.compactIdleMs ?? DEFAULT_COMPACT_IDLE_MS)
			: DEFAULT_COMPACT_IDLE_MS;
	const [idleUnit, setIdleUnit] = useState<IdleUnit>(() =>
		preferIdleUnit(initialIdleMs),
	);
	const [idleValue, setIdleValue] = useState(() =>
		String(idleMsToUnitValue(initialIdleMs, preferIdleUnit(initialIdleMs))),
	);
	const [maxContextK, setMaxContextK] = useState(() =>
		String(
			tokensToK(
				mode === "edit" && bot
					? (bot.compactMaxContextTokens ?? DEFAULT_COMPACT_MAX_CONTEXT_TOKENS)
					: DEFAULT_COMPACT_MAX_CONTEXT_TOKENS,
			),
		),
	);
	const [models, setModels] = useState<ModelInfo[]>([]);
	const [modelsReady, setModelsReady] = useState(false);
	const [modelsError, setModelsError] = useState<string | undefined>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | undefined>();

	useEffect(() => {
		if (mode === "edit" && !bot) return;
		setName(initialName(mode, bot));
		setHue(initialHue(mode, bot));
		const idleMs =
			mode === "edit" && bot
				? (bot.compactIdleMs ?? DEFAULT_COMPACT_IDLE_MS)
				: DEFAULT_COMPACT_IDLE_MS;
		const unit = preferIdleUnit(idleMs);
		setIdleUnit(unit);
		setIdleValue(String(idleMsToUnitValue(idleMs, unit)));
		setMaxContextK(
			String(
				tokensToK(
					mode === "edit" && bot
						? (bot.compactMaxContextTokens ??
								DEFAULT_COMPACT_MAX_CONTEXT_TOKENS)
						: DEFAULT_COMPACT_MAX_CONTEXT_TOKENS,
				),
			),
		);
	}, [bot, mode]);

	useEffect(() => {
		let cancelled = false;
		setModelsReady(false);
		setModelsError(undefined);
		void client
			.callRpc<{ models?: ModelInfo[] }>("account.models.list")
			.then((res) => {
				if (cancelled) return;
				if (!res.ok) {
					setModelsError(res.error?.message ?? "Could not load models");
					setModels([]);
					setModelsReady(true);
					return;
				}
				const listed = res.result?.models ?? [];
				setModels(listed);
				setModelsReady(true);
				setModel((current) => {
					if (current) return current;
					return initialModel(mode, bot, listed);
				});
			})
			.catch((err: unknown) => {
				if (cancelled) return;
				setModelsError(
					err instanceof Error ? err.message : "Could not load models",
				);
				setModelsReady(true);
			});
		return () => {
			cancelled = true;
		};
	}, [bot, client, mode]);

	if (mode === "edit" && !bot) return null;

	const title = botEditSheetTitle(mode);
	const heading = name.trim() || (mode === "create" ? "New bot" : "Bot");
	const parsedIdle = parsePositiveNumber(idleValue);
	const parsedMaxK = parsePositiveNumber(maxContextK);
	const canSubmit =
		name.trim().length > 0 &&
		parsedIdle !== undefined &&
		parsedMaxK !== undefined &&
		!busy;

	async function handleSubmit(event: FormEvent) {
		event.preventDefault();
		const trimmed = name.trim();
		const idleNum = parsePositiveNumber(idleValue);
		const maxKNum = parsePositiveNumber(maxContextK);
		if (!trimmed || busy || idleNum === undefined || maxKNum === undefined) {
			setError("Idle duration and max context must be positive numbers.");
			return;
		}
		setBusy(true);
		setError(undefined);
		const color = colorTokenFromHue(hue);
		const modelPayload = model.trim() || undefined;
		const compactIdleMs = idleUnitValueToMs(idleNum, idleUnit);
		const compactMaxContextTokens = kToTokens(maxKNum);

		try {
			if (mode === "create") {
				const res = await client.callRpc<{ bot: BotRecord }>("bot.create", {
					name: trimmed,
					...(modelPayload ? { model: modelPayload } : {}),
					compactIdleMs,
					compactMaxContextTokens,
					metadata: { color },
				});
				if (!res.ok || !res.result?.bot) {
					setError(res.error?.message ?? "Could not create bot");
					setBusy(false);
					return;
				}
				const created = res.result.bot;
				setBotDraft(
					created.id,
					{ name: created.name, hue },
					{ name: trimmed, hue },
				);
				await refreshDirectory();
				if (props.mode === "create" && props.onCreated) {
					props.onCreated(created.id);
				} else {
					onClose();
					void navigate({
						to: "/bots/$botId",
						params: { botId: created.id },
					});
				}
				return;
			}

			if (!botId) {
				setBusy(false);
				return;
			}
			const res = await client.callRpc("bot.update", {
				botId,
				name: trimmed,
				...(modelPayload ? { model: modelPayload } : {}),
				compactIdleMs,
				compactMaxContextTokens,
				metadata: { color },
			});
			if (!res.ok) {
				setError(res.error?.message ?? "Could not save bot");
				setBusy(false);
				return;
			}
			setBotDraft(botId, { name: trimmed, hue }, { name: trimmed, hue });
			await refreshDirectory();
			onClose();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not save bot");
			setBusy(false);
		}
	}

	return (
		<div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
			<button
				type="button"
				aria-label="Close edit"
				className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
				onClick={onClose}
				disabled={busy}
			/>
			<section
				role="dialog"
				aria-modal="true"
				aria-labelledby="bot-edit-title"
				className="anim-slide-up relative flex max-h-[min(92dvh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-border bg-surface shadow-2xl md:rounded-3xl"
			>
				<header className="flex items-start justify-between gap-3 border-b border-border px-5 pt-5 pb-4">
					<div>
						<p className="text-xs font-medium tracking-wide text-accent uppercase">
							{title}
						</p>
						<h2
							id="bot-edit-title"
							className="font-display mt-1 text-xl font-semibold tracking-tight"
						>
							{heading}
						</h2>
					</div>
					<button
						type="button"
						onClick={onClose}
						disabled={busy}
						className="flex size-10 items-center justify-center rounded-full bg-ink-wash text-muted hover:text-text disabled:opacity-50"
						aria-label="Close"
					>
						<X className="size-5" />
					</button>
				</header>

				<form
					onSubmit={(e) => void handleSubmit(e)}
					className="flex min-h-0 flex-1 flex-col"
				>
					<div className="space-y-6 overflow-y-auto px-5 py-5">
						{BOT_EDIT_SECTIONS.map((section) => {
							if (section.id === "identity") {
								return (
									<label key={section.id} className="block">
										<span className="text-sm font-medium text-muted">
											Display name
										</span>
										<input
											type="text"
											value={name}
											onChange={(e) => setName(e.target.value)}
											autoComplete="off"
											required
											disabled={busy}
											placeholder="e.g. Research assistant"
											className="mt-2 w-full rounded-2xl border border-border bg-ink-wash px-3.5 py-2.5 text-[15px] text-text outline-none disabled:opacity-60"
										/>
									</label>
								);
							}

							if (section.id === "appearance") {
								return (
									<div key={section.id}>
										<p className="text-sm font-medium text-muted">
											Accent color
										</p>
										<div className="mt-3 flex flex-wrap gap-2">
											{BOT_COLOR_CHOICES.map((choice) => (
												<button
													key={choice}
													type="button"
													disabled={busy}
													onClick={() => setHue(choice)}
													className={cn(
														"size-10 rounded-full ring-offset-2 ring-offset-bg disabled:opacity-60",
														hue === choice
															? "ring-2 ring-accent"
															: "ring-1 ring-border/60",
													)}
													style={{ background: choice }}
													aria-label={`Color ${choice}`}
												/>
											))}
										</div>
									</div>
								);
							}

							if (section.id === "model") {
								return (
									<div key={section.id}>
										<p className="text-sm font-medium text-muted">Model</p>
										<div className="mt-2">
											<ModelSelect
												ariaLabel="Model"
												models={models}
												value={model}
												onChange={setModel}
												disabled={busy || !modelsReady}
												placeholder={
													modelsReady ? "Select a model…" : "Loading models…"
												}
											/>
										</div>
										{modelsError ? (
											<p className="mt-2 text-sm text-danger">{modelsError}</p>
										) : (
											<p className="mt-2 text-sm text-muted">
												Model used for this bot
											</p>
										)}
									</div>
								);
							}

							if (section.id === "compaction") {
								return (
									<div key={section.id} className="space-y-4">
										<p className="text-sm font-medium text-muted">
											{section.label}
										</p>
										<label className="block">
											<span className="text-sm text-muted">
												Idle before compact
											</span>
											<div className="mt-2 flex gap-2">
												<input
													type="number"
													min={0.01}
													step="any"
													value={idleValue}
													onChange={(e) => setIdleValue(e.target.value)}
													disabled={busy}
													inputMode="decimal"
													className="w-full rounded-2xl border border-border bg-ink-wash px-3.5 py-2.5 text-base text-text outline-none disabled:opacity-60"
													aria-label="Idle duration before compaction"
												/>
												<select
													value={idleUnit}
													onChange={(e) =>
														setIdleUnit(e.target.value as IdleUnit)
													}
													disabled={busy}
													className="min-w-[6.5rem] rounded-2xl border border-border bg-ink-wash px-3 py-2.5 text-base text-text outline-none disabled:opacity-60"
													aria-label="Idle duration unit"
												>
													<option value="hours">hours</option>
													<option value="days">days</option>
												</select>
											</div>
										</label>
										<label className="block">
											<span className="text-sm text-muted">
												Max context before compact
											</span>
											<div className="mt-2 flex items-center gap-2">
												<input
													type="number"
													min={0.1}
													step="any"
													value={maxContextK}
													onChange={(e) => setMaxContextK(e.target.value)}
													disabled={busy}
													inputMode="decimal"
													className="w-full rounded-2xl border border-border bg-ink-wash px-3.5 py-2.5 text-base text-text outline-none disabled:opacity-60"
													aria-label="Max context in thousands of tokens"
												/>
												<span className="shrink-0 text-sm text-muted">
													k tokens
												</span>
											</div>
											<p className="mt-2 text-sm text-muted">
												Size compact runs at turn end once context reaches this
												bar. Idle compact waits the duration above.
											</p>
										</label>
									</div>
								);
							}

							return null;
						})}

						{error ? (
							<p className="rounded-2xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
								{error}
							</p>
						) : null}
					</div>

					<footer className="border-t border-border px-5 py-4">
						<button
							type="submit"
							disabled={!canSubmit}
							className="tap-row flex h-12 w-full items-center justify-center rounded-2xl bg-accent font-semibold text-on-accent transition disabled:cursor-not-allowed disabled:opacity-50"
						>
							{botEditSubmitLabel(mode, busy)}
						</button>
					</footer>
				</form>
			</section>
		</div>
	);
}
