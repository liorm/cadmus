import type {
	FamilyUsageResult,
	UsageDateRange,
	UsageTimeSeriesPoint,
} from "@cadmus/contract/types";
import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useCadmus } from "@/context/CadmusContext";
import {
	formatChartDateLabel,
	formatTokenCount,
	formatUsdCost,
} from "@/lib/format-usage";
import { providerDisplayName } from "@/lib/model-select";
import { cn } from "@/lib/utils";

const RANGE_OPTIONS: ReadonlyArray<{ id: UsageDateRange; label: string }> = [
	{ id: "today", label: "Today" },
	{ id: "7d", label: "7 days" },
	{ id: "30d", label: "30 days" },
	{ id: "all", label: "All time" },
];

export function UsagePanel() {
	const { client, bots } = useCadmus();
	const [botId, setBotId] = useState<string>("");
	const [model, setModel] = useState<string>("");
	const [range, setRange] = useState<UsageDateRange>("30d");
	const [data, setData] = useState<FamilyUsageResult | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [hoveredPoint, setHoveredPoint] = useState<UsageTimeSeriesPoint | null>(
		null,
	);

	const loadUsage = useCallback(async () => {
		setLoading(true);
		setError(null);
		try {
			const res = await client.callRpc<FamilyUsageResult>("family.usage", {
				range,
				...(botId ? { botId } : {}),
				...(model ? { model } : {}),
			});
			if (!res.ok || !res.result) {
				setError(res.error?.message ?? "Could not load usage metrics.");
				return;
			}
			setData(res.result);
		} catch (err: unknown) {
			setError(
				err instanceof Error ? err.message : "Could not load usage metrics.",
			);
		} finally {
			setLoading(false);
		}
	}, [client, range, botId, model]);

	useEffect(() => {
		void loadUsage();
	}, [loadUsage]);

	const maxTokens = useMemo(() => {
		if (!data?.series.length) return 0;
		return data.series.reduce((max, pt) => Math.max(max, pt.tokens), 0);
	}, [data]);

	const totals = data?.totals ?? {
		runs: 0,
		calls: 0,
		tokens: 0,
		input: 0,
		cached: 0,
		output: 0,
		cost: 0,
	};

	const series = data?.series ?? [];
	const modelRows = data?.models ?? [];
	const availableModels = data?.availableModels ?? [];

	return (
		<section aria-label="Usage" className="space-y-4">
			{error ? (
				<div
					role="alert"
					className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
				>
					{error}
				</div>
			) : null}

			{/* Bot & Model Filters */}
			<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
				<label className="block space-y-1.5">
					<span className="block text-xs font-medium text-text-muted">Bot</span>
					<div className="relative">
						<select
							aria-label="Filter by bot"
							value={botId}
							onChange={(e) => setBotId(e.target.value)}
							className="w-full appearance-none rounded-full border border-border bg-bg/60 py-2 pl-3.5 pr-8 text-xs text-text outline-none transition-colors duration-150 ease-out focus:border-accent motion-reduce:transition-none"
						>
							<option value="">All bots</option>
							{bots.map((bot) => (
								<option key={bot.id} value={bot.id}>
									{bot.name || bot.id}
								</option>
							))}
						</select>
						<ChevronDown
							aria-hidden="true"
							className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
						/>
					</div>
				</label>

				<label className="block space-y-1.5">
					<span className="block text-xs font-medium text-text-muted">
						Model
					</span>
					<div className="relative">
						<select
							aria-label="Filter by model"
							value={model}
							onChange={(e) => setModel(e.target.value)}
							className="w-full appearance-none rounded-full border border-border bg-bg/60 py-2 pl-3.5 pr-8 text-xs text-text outline-none transition-colors duration-150 ease-out focus:border-accent motion-reduce:transition-none"
						>
							<option value="">All models</option>
							{availableModels.map((m) => (
								<option key={m.model} value={m.model}>
									{m.displayName} ({providerDisplayName(m.provider)})
								</option>
							))}
						</select>
						<ChevronDown
							aria-hidden="true"
							className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
						/>
					</div>
				</label>
			</div>

			{/* Date Range Segmented Control */}
			<div className="space-y-1.5">
				<span className="block text-xs font-medium text-text-muted">
					Date range
				</span>
				<fieldset
					aria-label="Date range"
					className="grid grid-cols-4 rounded-full border border-border bg-bg/50 p-1"
				>
					{RANGE_OPTIONS.map((opt) => {
						const active = range === opt.id;
						return (
							<button
								key={opt.id}
								type="button"
								aria-pressed={active}
								onClick={() => setRange(opt.id)}
								className={cn(
									"rounded-full px-2 py-1.5 text-center text-xs font-medium transition-colors duration-150 ease-out motion-reduce:transition-none",
									active
										? "bg-surface-raised text-text shadow-sm"
										: "text-text-muted hover:text-text",
								)}
							>
								{opt.label}
							</button>
						);
					})}
				</fieldset>
			</div>

			{/* KPI Summary Cards */}
			<div className="grid grid-cols-3 gap-2.5">
				<div className="rounded-xl border border-border bg-bg/40 px-3.5 py-3">
					<div className="text-[11px] text-text-muted">Runs</div>
					<div className="mt-1 text-lg font-semibold tabular-nums text-text sm:text-xl">
						{loading && !data ? "..." : formatTokenCount(totals.runs)}
					</div>
				</div>
				<div className="rounded-xl border border-border bg-bg/40 px-3.5 py-3">
					<div className="text-[11px] text-text-muted">Tokens</div>
					<div className="mt-1 text-lg font-semibold tabular-nums text-text sm:text-xl">
						{loading && !data ? "..." : formatTokenCount(totals.tokens)}
					</div>
				</div>
				<div className="rounded-xl border border-border bg-bg/40 px-3.5 py-3">
					<div className="text-[11px] text-text-muted">Cost</div>
					<div className="mt-1 text-lg font-semibold tabular-nums text-text sm:text-xl">
						{loading && !data ? "..." : formatUsdCost(totals.cost)}
					</div>
				</div>
			</div>

			{/* Usage Over Time Chart */}
			<div className="rounded-xl border border-border bg-bg/40 p-3.5">
				<div className="flex items-center justify-between gap-2">
					<span className="text-xs font-medium text-text-muted">
						Usage over time
					</span>
					{hoveredPoint ? (
						<span className="text-[11px] tabular-nums text-text-muted">
							{formatChartDateLabel(hoveredPoint.date)} ·{" "}
							{formatTokenCount(hoveredPoint.tokens)} tokens ·{" "}
							{formatUsdCost(hoveredPoint.cost)}
						</span>
					) : null}
				</div>

				<div className="mt-3 flex h-24 items-end gap-1">
					{series.length === 0 ? (
						<div className="flex h-full w-full items-center justify-center text-xs text-text-muted">
							{loading ? "Loading…" : "No data"}
						</div>
					) : (
						series.map((pt) => {
							const ratio = maxTokens > 0 ? pt.tokens / maxTokens : 0;
							const heightPct = pt.tokens > 0 ? Math.max(12, ratio * 100) : 0;
							return (
								<button
									key={pt.date}
									type="button"
									aria-label={`${formatChartDateLabel(pt.date)}: ${formatTokenCount(pt.tokens)} tokens, ${formatUsdCost(pt.cost)}`}
									className="group flex h-full flex-1 items-end justify-center outline-none"
									onMouseEnter={() => setHoveredPoint(pt)}
									onMouseLeave={() => setHoveredPoint(null)}
									onFocus={() => setHoveredPoint(pt)}
									onBlur={() => setHoveredPoint(null)}
								>
									{pt.tokens > 0 ? (
										<span
											title={`${formatChartDateLabel(pt.date)}: ${formatTokenCount(pt.tokens)} tokens (${formatUsdCost(pt.cost)})`}
											style={{ height: `${heightPct}%` }}
											className="block w-full max-w-[14px] rounded-full bg-text/75 transition-colors duration-150 ease-out group-hover:bg-accent group-focus-visible:bg-accent motion-reduce:transition-none"
										/>
									) : null}
								</button>
							);
						})
					)}
				</div>

				{data ? (
					<div className="mt-2 flex items-center justify-between text-[11px] text-text-muted">
						<span>{formatChartDateLabel(data.startDate)}</span>
						<span>{formatChartDateLabel(data.endDate)}</span>
					</div>
				) : null}
			</div>

			{/* Per-Model Breakdown Table */}
			<div className="overflow-hidden rounded-xl border border-border bg-bg/40">
				<div className="overflow-x-auto">
					<table className="w-full min-w-[460px] border-collapse text-left">
						<thead>
							<tr className="border-b border-border text-[11px] font-medium text-text-muted">
								<th className="px-3.5 py-2.5 font-medium">Model</th>
								<th className="px-2.5 py-2.5 text-right font-medium">Calls</th>
								<th className="px-2.5 py-2.5 text-right font-medium">Input</th>
								<th className="px-2.5 py-2.5 text-right font-medium">Cached</th>
								<th className="px-2.5 py-2.5 text-right font-medium">Output</th>
								<th className="px-3.5 py-2.5 text-right font-medium">Cost</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-border/70">
							{modelRows.length === 0 ? (
								<tr>
									<td
										colSpan={6}
										className="px-3.5 py-6 text-center text-xs text-text-muted"
									>
										{loading
											? "Loading usage…"
											: "No usage recorded for this period."}
									</td>
								</tr>
							) : (
								modelRows.map((row) => (
									<tr key={row.model} className="hover:bg-surface/40">
										<td className="px-3.5 py-2.5">
											<div className="text-xs font-medium text-text">
												{row.displayName}
											</div>
											<div className="text-[11px] text-text-muted">
												{providerDisplayName(row.provider)}
											</div>
										</td>
										<td className="px-2.5 py-2.5 text-right text-xs tabular-nums text-text">
											{formatTokenCount(row.calls)}
										</td>
										<td className="px-2.5 py-2.5 text-right text-xs tabular-nums text-text">
											{formatTokenCount(row.input)}
										</td>
										<td className="px-2.5 py-2.5 text-right text-xs tabular-nums text-text">
											{formatTokenCount(row.cached)}
										</td>
										<td className="px-2.5 py-2.5 text-right text-xs tabular-nums text-text">
											{formatTokenCount(row.output)}
										</td>
										<td className="px-3.5 py-2.5 text-right text-xs tabular-nums text-text">
											{formatUsdCost(row.cost)}
										</td>
									</tr>
								))
							)}
						</tbody>
					</table>
				</div>
			</div>
		</section>
	);
}
