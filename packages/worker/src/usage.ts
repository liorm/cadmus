import type { Context } from "@earendil-works/chord/context";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import {
	AssistantEntry,
	type ConversationId,
	type Cursor,
	type EntryRecord,
	type Harness,
	type UsageState,
	UserEntry,
} from "@earendil-works/pi-durable";
import type {
	ChatRecord,
	FamilyUsageResult,
	UsageAvailableModel,
	UsageBucket,
	UsageCost,
	UsageDateRange,
	UsageModelBreakdown,
	UsageSources,
	UsageSummary,
	UsageTimeSeriesPoint,
} from "./protocol.js";
import type {
	FamilyStore,
	UsageEventRecord,
} from "./store/family-interface.js";

export function createEmptyUsageBucket(): UsageBucket {
	return {
		input: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		reasoning: 0,
		totalTokens: 0,
		cost: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			total: 0,
		},
	};
}

export function createEmptyUsageSummary(): UsageSummary {
	return {
		totals: createEmptyUsageBucket(),
		sources: {
			direct: createEmptyUsageBucket(),
			harvest: createEmptyUsageBucket(),
			schedules: createEmptyUsageBucket(),
			botMessages: createEmptyUsageBucket(),
			search: createEmptyUsageBucket(),
		},
		models: {},
		tools: {},
	};
}

export function accumulateUsageBucket(
	target: UsageBucket,
	item:
		| {
				input?: number;
				output?: number;
				cacheRead?: number;
				cacheWrite?: number;
				reasoning?: number;
				totalTokens?: number;
				cost?: Partial<UsageCost>;
		  }
		| undefined,
): void {
	if (!item) return;
	target.input += item.input ?? 0;
	target.output += item.output ?? 0;
	target.cacheRead += item.cacheRead ?? 0;
	target.cacheWrite += item.cacheWrite ?? 0;
	if (item.reasoning !== undefined) {
		target.reasoning = (target.reasoning ?? 0) + item.reasoning;
	}
	target.totalTokens += item.totalTokens ?? 0;
	if (item.cost) {
		target.cost.input += item.cost.input ?? 0;
		target.cost.output += item.cost.output ?? 0;
		target.cost.cacheRead += item.cost.cacheRead ?? 0;
		target.cost.cacheWrite += item.cost.cacheWrite ?? 0;
		target.cost.total += item.cost.total ?? 0;
	}
}

export function accumulateUsageState(
	target: UsageSummary,
	sourceKey: keyof UsageSources,
	state: Readonly<UsageState> | undefined,
): void {
	if (!state) return;
	const sourceBucket = target.sources[sourceKey];
	const models = state.models ?? {};
	for (const [modelKey, modelUsage] of Object.entries(models)) {
		if (!modelUsage) continue;
		let modelBucket = target.models[modelKey];
		if (!modelBucket) {
			modelBucket = createEmptyUsageBucket();
			target.models[modelKey] = modelBucket;
		}
		accumulateUsageBucket(modelBucket, modelUsage as unknown as UsageBucket);
		if (sourceBucket) {
			accumulateUsageBucket(sourceBucket, modelUsage as unknown as UsageBucket);
		}
		accumulateUsageBucket(target.totals, modelUsage as unknown as UsageBucket);
	}
	const tools = state.tools ?? {};
	for (const [toolKey, toolUsage] of Object.entries(tools)) {
		if (!toolUsage) continue;
		let toolBucket = target.tools[toolKey];
		if (!toolBucket) {
			toolBucket = createEmptyUsageBucket();
			target.tools[toolKey] = toolBucket;
		}
		accumulateUsageBucket(toolBucket, toolUsage as unknown as UsageBucket);
		if (sourceBucket) {
			accumulateUsageBucket(sourceBucket, toolUsage as unknown as UsageBucket);
		}
		accumulateUsageBucket(target.totals, toolUsage as unknown as UsageBucket);
	}
}

export function accumulateSummary(
	target: UsageSummary,
	source: UsageSummary,
): void {
	accumulateUsageBucket(target.totals, source.totals);
	for (const key of Object.keys(source.sources) as (keyof UsageSources)[]) {
		const targetBucket = target.sources[key];
		const srcBucket = source.sources[key];
		if (targetBucket && srcBucket) {
			accumulateUsageBucket(targetBucket, srcBucket);
		}
	}
	for (const [modelKey, modelBucket] of Object.entries(source.models)) {
		if (!modelBucket) continue;
		let targetBucket = target.models[modelKey];
		if (!targetBucket) {
			targetBucket = createEmptyUsageBucket();
			target.models[modelKey] = targetBucket;
		}
		accumulateUsageBucket(targetBucket, modelBucket);
	}
	for (const [toolKey, toolBucket] of Object.entries(source.tools)) {
		if (!toolBucket) continue;
		let targetBucket = target.tools[toolKey];
		if (!targetBucket) {
			targetBucket = createEmptyUsageBucket();
			target.tools[toolKey] = targetBucket;
		}
		accumulateUsageBucket(targetBucket, toolBucket);
	}
}

export async function computeChatUsage(
	chat: ChatRecord,
	store: FamilyStore,
	readUsageState: (conversationId: number) => Promise<UsageState | undefined>,
): Promise<UsageSummary> {
	const summary = createEmptyUsageSummary();
	const directRoutes = store.chats.listConversationRoutes(chat.key);
	const childChats = store.chats.listChildChats(chat.key);

	const seenConvIds = new Set<number>();

	for (const route of directRoutes) {
		if (seenConvIds.has(route.conversationId)) continue;
		seenConvIds.add(route.conversationId);
		const state = await readUsageState(route.conversationId);
		let source: keyof UsageSources;
		if (route.kind === "harvest") {
			source = "harvest";
		} else if (route.kind === "search") {
			source = "search";
		} else if (route.kind === "schedules") {
			source = "schedules";
		} else if (chat.key.startsWith("gmem:") || chat.kind === "group-member") {
			source = "botMessages";
		} else if (chat.kind === "scheduled") {
			source = "schedules";
		} else {
			source = "direct";
		}
		accumulateUsageState(summary, source, state);
	}

	for (const child of childChats) {
		const childRoutes = store.chats.listConversationRoutes(child.key);
		for (const route of childRoutes) {
			if (seenConvIds.has(route.conversationId)) continue;
			seenConvIds.add(route.conversationId);
			const state = await readUsageState(route.conversationId);
			let source: keyof UsageSources;
			if (route.kind === "harvest") {
				source = "harvest";
			} else if (route.kind === "search") {
				source = "search";
			} else if (route.kind === "schedules") {
				source = "schedules";
			} else if (
				child.key.startsWith("gmem:") ||
				child.kind === "group-member"
			) {
				source = "botMessages";
			} else if (child.kind === "scheduled") {
				source = "schedules";
			} else {
				source = "botMessages";
			}
			accumulateUsageState(summary, source, state);
		}
	}

	return summary;
}

export async function computeBotUsage(
	botId: string,
	store: FamilyStore,
	readUsageState: (conversationId: number) => Promise<UsageState | undefined>,
): Promise<UsageSummary> {
	const summary = createEmptyUsageSummary();
	const allChats = store.chats.listChats({ botId });
	// Top-level chats are direct/scheduled chats not initiated as children of another chat
	for (const chat of allChats) {
		if (
			chat.originChatKey ||
			chat.key.startsWith("gmem:") ||
			chat.kind === "group-member"
		) {
			continue;
		}
		const chatUsage = await computeChatUsage(chat, store, readUsageState);
		accumulateSummary(summary, chatUsage);
	}
	return summary;
}

const MS_PER_DAY = 86_400_000;

function resolveValidTimeZone(tz: string | undefined): string {
	const candidate = tz?.trim();
	if (!candidate) return "UTC";
	try {
		new Intl.DateTimeFormat("en-CA", { timeZone: candidate });
		return candidate;
	} catch {
		return "UTC";
	}
}

function formatDateInTimeZone(timestampMs: number, timeZone: string): string {
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(new Date(timestampMs));
	const year = parts.find((p) => p.type === "year")?.value ?? "1970";
	const month = parts.find((p) => p.type === "month")?.value ?? "01";
	const day = parts.find((p) => p.type === "day")?.value ?? "01";
	return `${year}-${month}-${day}`;
}

function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
	const [y, m, d] = isoDate.split("-").map(Number);
	const utcMs = Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + deltaDays);
	return new Date(utcMs).toISOString().slice(0, 10);
}

function enumerateIsoDates(startDate: string, endDate: string): string[] {
	if (startDate > endDate) return [endDate];
	const dates: string[] = [];
	let current = startDate;
	// Guard against runaway ranges on corrupted timestamps.
	for (let i = 0; i < 3660 && current <= endDate; i++) {
		dates.push(current);
		current = addDaysToIsoDate(current, 1);
	}
	return dates;
}

export async function syncFamilyUsageEvents(
	store: FamilyStore,
	harness: Harness,
	context: Context,
): Promise<void> {
	const routes = store.chats.listAllConversationRoutes();
	const seenConvIds = new Set<number>();

	for (const route of routes) {
		if (seenConvIds.has(route.conversationId)) continue;
		seenConvIds.add(route.conversationId);

		const watermark = store.usage.getWatermark(route.conversationId);
		const conv = await harness.conversation(
			route.conversationId as unknown as ConversationId,
			context,
		);
		if (!conv) continue;

		const freshEntries: EntryRecord[] = [];
		let cursor: Cursor | undefined;
		let done = false;
		while (!done) {
			const page = await conv.entries(
				{ order: "descending" },
				500,
				cursor,
				context,
			);
			for (const entry of page.items) {
				if (Number(entry.id) <= watermark) {
					done = true;
					break;
				}
				freshEntries.push(entry);
			}
			if (page.next === undefined) break;
			cursor = page.next;
		}

		if (freshEntries.length === 0) continue;
		freshEntries.sort((a, b) => Number(a.id) - Number(b.id));

		let currentUserEntryId = watermark;
		let maxEntryId = watermark;
		const events: UsageEventRecord[] = [];

		for (const entry of freshEntries) {
			const entryId = Number(entry.id);
			if (entryId > maxEntryId) maxEntryId = entryId;
			if (UserEntry.is(entry)) {
				currentUserEntryId = entryId;
				continue;
			}
			if (!AssistantEntry.is(entry)) continue;
			const assistant = entry.model?.[0] as AssistantMessage | undefined;
			if (!assistant?.usage) continue;

			const provider = assistant.provider?.trim() || "unknown";
			const modelId = assistant.model?.trim() || "unknown";
			const input = Math.max(0, Math.round(assistant.usage.input ?? 0));
			const output = Math.max(0, Math.round(assistant.usage.output ?? 0));
			const cacheRead = Math.max(0, Math.round(assistant.usage.cacheRead ?? 0));
			const cacheWrite = Math.max(
				0,
				Math.round(assistant.usage.cacheWrite ?? 0),
			);
			const totalTokens = Math.max(
				0,
				Math.round(
					assistant.usage.totalTokens ??
						input + output + cacheRead + cacheWrite,
				),
			);
			const costTotal = Math.max(0, Number(assistant.usage.cost?.total ?? 0));
			const timestampMs =
				typeof assistant.timestamp === "number" &&
				Number.isFinite(assistant.timestamp)
					? assistant.timestamp
					: Date.now();

			events.push({
				conversationId: route.conversationId,
				entryId,
				botId: route.botId,
				chatKey: route.chatKey,
				runKey: `${route.conversationId}:${currentUserEntryId}`,
				provider,
				modelId,
				modelRef: `${provider}/${modelId}`,
				inputTokens: input,
				outputTokens: output,
				cacheReadTokens: cacheRead,
				cacheWriteTokens: cacheWrite,
				totalTokens,
				costTotal,
				timestampMs,
			});
		}

		if (events.length > 0) {
			store.usage.upsertEvents(events);
		}
		if (maxEntryId > watermark) {
			store.usage.setWatermark(route.conversationId, maxEntryId);
		}
	}
}

export function buildFamilyUsageReport(input: {
	store: FamilyStore;
	range: UsageDateRange;
	botId?: string;
	model?: string;
	timezone?: string;
	nowMs?: number;
	resolveDisplayName?: (provider: string, modelId: string) => string;
}): FamilyUsageResult {
	const nowMs = input.nowMs ?? Date.now();
	const timeZone = resolveValidTimeZone(input.timezone);
	const endDate = formatDateInTimeZone(nowMs, timeZone);

	let sinceMs: number | undefined;
	let startDate: string;
	if (input.range === "today") {
		startDate = endDate;
		sinceMs = nowMs - 2 * MS_PER_DAY;
	} else if (input.range === "7d") {
		startDate = addDaysToIsoDate(endDate, -6);
		sinceMs = nowMs - 8 * MS_PER_DAY;
	} else if (input.range === "30d") {
		startDate = addDaysToIsoDate(endDate, -29);
		sinceMs = nowMs - 31 * MS_PER_DAY;
	} else {
		startDate = endDate;
		sinceMs = undefined;
	}

	const rawEvents = input.store.usage.listEvents({
		botId: input.botId,
		model: input.model,
		sinceMs,
	});

	const filteredEvents: Array<UsageEventRecord & { dateStr: string }> = [];
	for (const ev of rawEvents) {
		const dateStr = formatDateInTimeZone(ev.timestampMs, timeZone);
		if (input.range !== "all") {
			if (dateStr < startDate || dateStr > endDate) continue;
		} else if (dateStr < startDate) {
			startDate = dateStr;
		}
		filteredEvents.push({ ...ev, dateStr });
	}

	const runKeys = new Set<string>();
	let totalCalls = 0;
	let totalTokens = 0;
	let totalInput = 0;
	let totalCached = 0;
	let totalOutput = 0;
	let totalCost = 0;

	const dailyMap = new Map<
		string,
		{ runs: Set<string>; calls: number; tokens: number; cost: number }
	>();
	const modelMap = new Map<string, UsageModelBreakdown>();

	const resolveName = (provider: string, modelId: string) =>
		input.resolveDisplayName?.(provider, modelId) ?? modelId;

	for (const ev of filteredEvents) {
		runKeys.add(ev.runKey);
		const cached = ev.cacheReadTokens + ev.cacheWriteTokens;
		totalCalls += 1;
		totalTokens += ev.totalTokens;
		totalInput += ev.inputTokens;
		totalCached += cached;
		totalOutput += ev.outputTokens;
		totalCost += ev.costTotal;

		let day = dailyMap.get(ev.dateStr);
		if (!day) {
			day = { runs: new Set(), calls: 0, tokens: 0, cost: 0 };
			dailyMap.set(ev.dateStr, day);
		}
		day.runs.add(ev.runKey);
		day.calls += 1;
		day.tokens += ev.totalTokens;
		day.cost += ev.costTotal;

		let mod = modelMap.get(ev.modelRef);
		if (!mod) {
			mod = {
				model: ev.modelRef,
				provider: ev.provider,
				modelId: ev.modelId,
				displayName: resolveName(ev.provider, ev.modelId),
				calls: 0,
				input: 0,
				cached: 0,
				output: 0,
				tokens: 0,
				cost: 0,
			};
			modelMap.set(ev.modelRef, mod);
		}
		mod.calls += 1;
		mod.input += ev.inputTokens;
		mod.cached += cached;
		mod.output += ev.outputTokens;
		mod.tokens += ev.totalTokens;
		mod.cost += ev.costTotal;
	}

	const seriesDates = enumerateIsoDates(startDate, endDate);
	const series: UsageTimeSeriesPoint[] = seriesDates.map((date) => {
		const bucket = dailyMap.get(date);
		return {
			date,
			runs: bucket ? bucket.runs.size : 0,
			calls: bucket?.calls ?? 0,
			tokens: bucket?.tokens ?? 0,
			cost: bucket?.cost ?? 0,
		};
	});

	const models = [...modelMap.values()].sort(
		(a, b) => b.cost - a.cost || b.tokens - a.tokens,
	);

	const availableModels: UsageAvailableModel[] = input.store.usage
		.listDistinctModels({ botId: input.botId })
		.map((m) => ({
			model: m.modelRef,
			provider: m.provider,
			modelId: m.modelId,
			displayName: resolveName(m.provider, m.modelId),
		}))
		.sort((a, b) => a.displayName.localeCompare(b.displayName));

	return {
		range: input.range,
		startDate,
		endDate,
		timezone: timeZone,
		totals: {
			runs: runKeys.size,
			calls: totalCalls,
			tokens: totalTokens,
			input: totalInput,
			cached: totalCached,
			output: totalOutput,
			cost: totalCost,
		},
		series,
		models,
		availableModels,
	};
}
