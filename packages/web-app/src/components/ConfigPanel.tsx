import type {
	BotRecord,
	ModelInfo,
	ToolsEnvRecord,
	ToolsEnvSetting,
} from "@cadmus/contract/types";
import { useEffect, useState } from "react";
import { BottomSheet } from "@/components/BottomSheet";
import { ColorSwatches } from "@/components/ColorSwatches";
import { ModelSelect } from "@/components/ModelSelect";
import { SegmentedControl } from "@/components/SegmentedControl";
import { HintSkeleton, LoadError } from "@/components/Skeleton";
import { TimezoneCombobox } from "@/components/TimezoneCombobox";
import { Button } from "@/components/ui/button";
import { useCadmus } from "@/context/CadmusContext";
import { allowlistCount } from "@/lib/allowlist-count";
import { type BotPaletteSlot, botColor } from "@/lib/bot-color";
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
import type { LoadPhase } from "@/lib/load-state";
import {
	clampThinkingForModel,
	findModelByRef,
	getThinkingOptionsForModel,
} from "@/lib/thinking-levels";
import { toolsEnvLabel } from "@/lib/tools-env-label";

export function ConfigPanel({
	bot,
	noteCount,
	notesPhase,
	onRetryNotes,
	onOpenTools,
	onOpenHarvest,
	onChanged,
	onDeleted,
}: {
	bot: BotRecord;
	noteCount: number;
	notesPhase: LoadPhase;
	onRetryNotes: () => void;
	onOpenTools: () => void;
	onOpenHarvest: () => void;
	onChanged: () => Promise<void>;
	onDeleted: () => void;
}) {
	const { client } = useCadmus();
	const [models, setModels] = useState<ModelInfo[]>([]);
	const [modelsReady, setModelsReady] = useState(false);
	const [envs, setEnvs] = useState<ToolsEnvRecord[]>([]);
	const [envsReady, setEnvsReady] = useState(false);
	const [configError, setConfigError] = useState<string | null>(null);
	const [configAttempt, setConfigAttempt] = useState(0);
	const [envOpen, setEnvOpen] = useState(false);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const idleMs = bot.compactIdleMs ?? DEFAULT_COMPACT_IDLE_MS;
	const [idleUnit, setIdleUnit] = useState<IdleUnit>(() =>
		preferIdleUnit(idleMs),
	);
	const [idleValue, setIdleValue] = useState(() =>
		String(idleMsToUnitValue(idleMs, preferIdleUnit(idleMs))),
	);
	const [maxContextK, setMaxContextK] = useState(() =>
		String(
			tokensToK(
				bot.compactMaxContextTokens ?? DEFAULT_COMPACT_MAX_CONTEXT_TOKENS,
			),
		),
	);
	const [compactError, setCompactError] = useState<string | null>(null);
	const slot = botColor(bot);
	const envNames = Object.fromEntries(
		envs.map((env) => [env.envId, env.label?.trim() || env.envId]),
	);
	const count = allowlistCount(bot.tools, bot.model);
	const selectedModel = modelsReady
		? findModelByRef(models, bot.model)
		: undefined;
	const thinkingOptions = getThinkingOptionsForModel(
		selectedModel,
		bot.thinking,
	);

	useEffect(() => {
		let cancelled = false;
		void configAttempt;
		setModelsReady(false);
		setEnvsReady(false);
		setConfigError(null);
		void client
			.callRpc<{ models?: ModelInfo[] }>("account.models.list")
			.then((res) => {
				if (cancelled) return;
				if (!res.ok) {
					setConfigError(res.error?.message ?? "Could not load models");
					return;
				}
				const listed = res.result?.models ?? [];
				setModels(listed);
				setModelsReady(true);
			})
			.catch((err: unknown) => {
				if (!cancelled) {
					setConfigError(
						err instanceof Error ? err.message : "Could not load models",
					);
				}
			});
		void client
			.callRpc<{
				envs?: ToolsEnvRecord[];
				default?: { envId?: string } | null;
			}>("account.toolsEnvs.list")
			.then((res) => {
				if (cancelled) return;
				if (!res.ok) {
					setConfigError(
						res.error?.message ?? "Could not load tools environments",
					);
					return;
				}
				setEnvs(res.result?.envs ?? []);
				setEnvsReady(true);
			})
			.catch((err: unknown) => {
				if (!cancelled) {
					setConfigError(
						err instanceof Error
							? err.message
							: "Could not load tools environments",
					);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [client, configAttempt]);

	async function patch(payload: Record<string, unknown>) {
		const res = await client.callRpc("bot.update", {
			botId: bot.id,
			...payload,
		});
		if (!res.ok) {
			setConfigError(res.error?.message ?? "Could not save bot settings");
			return;
		}
		setConfigError(null);
		await onChanged();
	}

	async function setToolsEnv(toolsEnv: ToolsEnvSetting) {
		await patch({ toolsEnv });
		setEnvOpen(false);
	}

	useEffect(() => {
		const nextIdle = bot.compactIdleMs ?? DEFAULT_COMPACT_IDLE_MS;
		const unit = preferIdleUnit(nextIdle);
		setIdleUnit(unit);
		setIdleValue(String(idleMsToUnitValue(nextIdle, unit)));
		setMaxContextK(
			String(
				tokensToK(
					bot.compactMaxContextTokens ?? DEFAULT_COMPACT_MAX_CONTEXT_TOKENS,
				),
			),
		);
		setCompactError(null);
	}, [bot.compactIdleMs, bot.compactMaxContextTokens]);

	async function saveCompaction() {
		const idleNum = parsePositiveNumber(idleValue);
		const maxKNum = parsePositiveNumber(maxContextK);
		if (idleNum === undefined || maxKNum === undefined) {
			setCompactError("Enter positive idle duration and max context values.");
			return;
		}
		setCompactError(null);
		await patch({
			compactIdleMs: idleUnitValueToMs(idleNum, idleUnit),
			compactMaxContextTokens: kToTokens(maxKNum),
		});
	}

	return (
		<div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
			{configError ? (
				<LoadError
					message={configError}
					onRetry={() => setConfigAttempt((n) => n + 1)}
				/>
			) : null}
			<section className="mb-4">
				<h2 className="mb-2 text-[length:var(--fs-xs)] font-semibold uppercase tracking-wide text-text-muted">
					Model
				</h2>
				<div className="space-y-1.5 rounded-md border border-border bg-surface px-3 py-2">
					<ModelSelect
						ariaLabel="Model"
						disabled={!modelsReady}
						models={models}
						value={bot.model}
						onChange={(nextRef) => {
							const nextModel = findModelByRef(models, nextRef);
							const nextThinking = clampThinkingForModel(
								bot.thinking,
								nextModel,
							);
							void patch({
								model: nextRef,
								...(nextThinking !== bot.thinking
									? { thinking: nextThinking }
									: {}),
							});
						}}
					/>
					<span className="block text-[length:var(--fs-sm)] text-text-muted">
						Model used for this bot
					</span>
				</div>
			</section>
			<section className="mb-4">
				<h2 className="mb-2 text-[length:var(--fs-xs)] font-semibold uppercase tracking-wide text-text-muted">
					Thinking level
				</h2>
				{thinkingOptions.length > 0 ? (
					<SegmentedControl
						ariaLabel="Thinking level"
						scroll
						value={bot.thinking}
						onValueChange={(thinking) => void patch({ thinking })}
						options={thinkingOptions}
					/>
				) : (
					<p className="rounded-md border border-border bg-surface px-3 py-2 text-[length:var(--fs-sm)] text-text-muted">
						Selected model does not support thinking levels.
					</p>
				)}
			</section>
			<section className="mb-4">
				<h2 className="mb-2 text-[length:var(--fs-xs)] font-semibold uppercase tracking-wide text-text-muted">
					Tools
				</h2>
				<div className="overflow-hidden rounded-md border border-border bg-surface">
					<button
						type="button"
						className="flex min-h-tap w-full flex-col border-b border-border px-3 py-2 text-left"
						onClick={onOpenTools}
					>
						<span className="font-semibold">Tool allowlist</span>
						<span className="text-[length:var(--fs-sm)] text-text-muted">
							{count.label}
						</span>
					</button>
					<button
						type="button"
						className="flex min-h-tap w-full flex-col px-3 py-2 text-left"
						disabled={!envsReady}
						onClick={() => setEnvOpen(true)}
					>
						<span className="font-semibold">Tools environment</span>
						<span className="text-[length:var(--fs-sm)] text-text-muted">
							{envsReady ? (
								toolsEnvLabel(bot.toolsEnv, envNames)
							) : (
								<HintSkeleton />
							)}
						</span>
					</button>
				</div>
			</section>
			<section className="mb-4">
				<h2 className="mb-2 text-[length:var(--fs-xs)] font-semibold uppercase tracking-wide text-text-muted">
					General
				</h2>
				<div className="overflow-hidden rounded-md border border-border bg-surface">
					<label
						htmlFor="bot-timezone"
						className="flex flex-col border-b border-border px-3 py-2"
					>
						<span className="font-semibold">Timezone</span>
						<TimezoneCombobox
							id="bot-timezone"
							label="Timezone"
							value={bot.timezone}
							className="text-[length:var(--fs-sm)] text-text-muted"
							onChange={(timezone) => void patch({ timezone })}
						/>
					</label>
					<div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2">
						<div>
							<div className="font-semibold">Colour</div>
							<div className="text-[length:var(--fs-sm)] text-text-muted">
								{bot.metadata?.color
									? bot.metadata.color
									: "default from bot id"}
							</div>
						</div>
						<ColorSwatches
							value={slot}
							onChange={(next: BotPaletteSlot) =>
								void patch({ metadata: { color: `bot-${next}` } })
							}
						/>
					</div>
					<div className="flex min-h-tap w-full items-center justify-between px-3 py-2">
						<button
							type="button"
							className="flex min-w-0 flex-1 flex-col text-left"
							onClick={onOpenHarvest}
						>
							<span className="font-semibold">Harvest</span>
							<span className="text-[length:var(--fs-sm)] text-text-muted">
								{notesPhase === "ready" ? (
									`${noteCount} ${noteCount === 1 ? "note" : "notes"}`
								) : notesPhase === "loading" ? (
									<HintSkeleton />
								) : (
									"Failed to load notes"
								)}
							</span>
						</button>
						{notesPhase === "error" ? (
							<Button type="button" variant="ghost" onClick={onRetryNotes}>
								Retry
							</Button>
						) : null}
					</div>
				</div>
			</section>
			<section className="mb-4">
				<h2 className="mb-2 text-[length:var(--fs-xs)] font-semibold uppercase tracking-wide text-text-muted">
					Compaction
				</h2>
				<div className="space-y-3 rounded-md border border-border bg-surface px-3 py-3">
					<label className="flex flex-col gap-1">
						<span className="font-semibold">Idle before compact</span>
						<div className="flex gap-2">
							<input
								type="number"
								min={0.01}
								step="any"
								value={idleValue}
								onChange={(e) => setIdleValue(e.target.value)}
								className="min-h-tap w-full rounded-md border border-border bg-bg px-3 text-[length:var(--fs-base)] text-text outline-none"
								aria-label="Idle duration before compaction"
							/>
							<select
								value={idleUnit}
								onChange={(e) => setIdleUnit(e.target.value as IdleUnit)}
								className="min-h-tap min-w-[6.5rem] rounded-md border border-border bg-bg px-2 text-[length:var(--fs-base)] text-text outline-none"
								aria-label="Idle duration unit"
							>
								<option value="hours">hours</option>
								<option value="days">days</option>
							</select>
						</div>
					</label>
					<label className="flex flex-col gap-1">
						<span className="font-semibold">Max context before compact</span>
						<div className="flex items-center gap-2">
							<input
								type="number"
								min={0.1}
								step="any"
								value={maxContextK}
								onChange={(e) => setMaxContextK(e.target.value)}
								className="min-h-tap w-full rounded-md border border-border bg-bg px-3 text-[length:var(--fs-base)] text-text outline-none"
								aria-label="Max context in thousands of tokens"
							/>
							<span className="shrink-0 text-[length:var(--fs-sm)] text-text-muted">
								k tokens
							</span>
						</div>
						<span className="text-[length:var(--fs-sm)] text-text-muted">
							Size compact runs at turn end once context reaches this bar.
						</span>
					</label>
					{compactError ? (
						<p className="text-[length:var(--fs-sm)] text-danger">
							{compactError}
						</p>
					) : null}
					<Button type="button" onClick={() => void saveCompaction()}>
						Save compaction
					</Button>
				</div>
			</section>
			<Button
				variant="danger"
				className="w-full"
				onClick={() => setConfirmDelete(true)}
			>
				Delete bot
			</Button>
			<p className="mt-2 text-center text-[length:var(--fs-sm)] text-text-muted">
				Also deletes this bot's chats, files and schedules
			</p>
			<BottomSheet
				open={envOpen}
				onOpenChange={setEnvOpen}
				title="Tools environment"
			>
				<button
					type="button"
					className="flex min-h-tap w-full text-left"
					onClick={() => void setToolsEnv(null)}
				>
					Inherit
				</button>
				<button
					type="button"
					className="flex min-h-tap w-full text-left"
					onClick={() => void setToolsEnv({ enabled: false })}
				>
					Off
				</button>
				{envs.map((env) => (
					<button
						key={env.envId}
						type="button"
						className="flex min-h-tap w-full text-left"
						onClick={() =>
							void setToolsEnv({
								enabled: true,
								binding: { envId: env.envId },
							})
						}
					>
						On · {env.label?.trim() || env.envId}
					</button>
				))}
			</BottomSheet>
			<BottomSheet
				open={confirmDelete}
				onOpenChange={setConfirmDelete}
				title={`Delete ${bot.name}?`}
				description="This also deletes all of its chats, files and schedules. This can't be undone."
			>
				<Button
					variant="danger"
					onClick={() => {
						void client
							.callRpc("bot.delete", { botId: bot.id })
							.then(() => onDeleted());
					}}
				>
					Delete {bot.name}
				</Button>
			</BottomSheet>
		</div>
	);
}
