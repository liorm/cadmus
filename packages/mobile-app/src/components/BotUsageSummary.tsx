import type { FamilyUsageResult } from "@cadmus/contract/types";
import { useCallback, useEffect, useState } from "react";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import { formatUsdCost } from "@/lib/format-usage";

type BotCostSummary = {
	today: number | null;
	week: number | null;
};

export function BotUsageSummary({
	botId,
	timezone,
}: {
	botId: string;
	timezone?: string;
}) {
	const { client } = useMemberWorkspace();
	const [costs, setCosts] = useState<BotCostSummary>({
		today: null,
		week: null,
	});
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	const load = useCallback(async () => {
		setLoading(true);
		setError(null);
		const tzPayload = timezone?.trim() ? { timezone: timezone.trim() } : {};
		try {
			const [todayRes, weekRes] = await Promise.all([
				client.callRpc<FamilyUsageResult>("family.usage", {
					botId,
					range: "today",
					...tzPayload,
				}),
				client.callRpc<FamilyUsageResult>("family.usage", {
					botId,
					range: "7d",
					...tzPayload,
				}),
			]);
			if (!todayRes.ok || !todayRes.result || !weekRes.ok || !weekRes.result) {
				setError(
					todayRes.error?.message ??
						weekRes.error?.message ??
						"Could not load usage.",
				);
				setCosts({ today: null, week: null });
				return;
			}
			setCosts({
				today: todayRes.result.totals.cost,
				week: weekRes.result.totals.cost,
			});
		} catch (err: unknown) {
			setError(err instanceof Error ? err.message : "Could not load usage.");
			setCosts({ today: null, week: null });
		} finally {
			setLoading(false);
		}
	}, [client, botId, timezone]);

	useEffect(() => {
		void load();
	}, [load]);

	return (
		<section aria-label="Usage">
			<p className="text-xs font-medium tracking-wide text-muted uppercase">
				Usage
			</p>
			{error ? (
				<p
					role="alert"
					className="mt-3 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
				>
					{error}
				</p>
			) : (
				<dl className="mt-3 space-y-2 text-sm">
					<div className="flex justify-between gap-2">
						<dt className="text-muted">Today</dt>
						<dd className="tabular-nums text-text">
							{loading && costs.today === null
								? "…"
								: formatUsdCost(costs.today ?? 0)}
						</dd>
					</div>
					<div className="flex justify-between gap-2">
						<dt className="text-muted">This week</dt>
						<dd className="tabular-nums text-text">
							{loading && costs.week === null
								? "…"
								: formatUsdCost(costs.week ?? 0)}
						</dd>
					</div>
				</dl>
			)}
		</section>
	);
}
