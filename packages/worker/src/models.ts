import type {
	ApiKeyCredential,
	AssistantMessage,
	AuthContext,
	Credential,
	CredentialInfo,
	CredentialStore,
	JsonObject,
	Model,
	ModelThinkingLevel,
	OAuthCredential,
	SimpleStreamOptions,
	TranscriptContext,
} from "@earendil-works/pi-ai";
import { registerBunOAuthFlows } from "@earendil-works/pi-ai/bun-oauth";
import {
	createModels as createPiModels,
	type Models,
	type MutableModels,
	type Provider,
} from "@earendil-works/pi-ai/models";
import { anthropicProvider } from "@earendil-works/pi-ai/providers/anthropic";
import {
	type FauxProviderHandle,
	type FauxResponseStep,
	fauxAssistantMessage,
	fauxProvider,
	fauxText,
	fauxThinking,
	fauxToolCall,
} from "@earendil-works/pi-ai/providers/faux";
import { googleProvider } from "@earendil-works/pi-ai/providers/google";
import { openaiProvider } from "@earendil-works/pi-ai/providers/openai";
import { openrouterProvider } from "@earendil-works/pi-ai/providers/openrouter";
import { xaiProvider } from "@earendil-works/pi-ai/providers/xai";
import type { ModelRef } from "@earendil-works/pi-durable";
import { stripUserTime } from "./extensions/identity.js";
import {
	buildFirstRunFocusOptions,
	buildFirstRunGreeting,
	isFirstRunPrompt,
	parseFirstRunFocusPayload,
} from "./first-run.js";
import { extractGroupReply } from "./group-chat/limits.js";
import type { CredentialInput, ModelTier, ThinkingLevel } from "./protocol.js";
import type { AdminStore } from "./store/admin-interface.js";
import { withToolLocalization } from "./tool-localization.js";
import type { Env } from "./types.js";

registerBunOAuthFlows();

export const THINKING_LEVELS = [
	"off",
	"minimal",
	"low",
	"medium",
	"high",
	"xhigh",
	"max",
] as const satisfies readonly ModelThinkingLevel[];

export function getSupportedThinkingLevels(model: {
	reasoning?: boolean;
	thinkingLevelMap?: Partial<Record<string, string | null>>;
}): ThinkingLevel[] {
	if (!model.reasoning) return [];
	const levels: ThinkingLevel[] = [];
	for (const level of THINKING_LEVELS) {
		if (model.thinkingLevelMap) {
			const mapped = model.thinkingLevelMap[level];
			if (mapped === null) continue;
			if (typeof mapped === "string") {
				levels.push(level as ThinkingLevel);
				continue;
			}
		}
		if (
			level === "off" ||
			level === "minimal" ||
			level === "low" ||
			level === "medium" ||
			level === "high"
		) {
			levels.push(level as ThinkingLevel);
		}
	}
	return levels;
}

export function parseModelRef(raw: string, name = "model"): ModelRef {
	const slash = raw.indexOf("/");
	if (slash <= 0 || slash === raw.length - 1) {
		throw new Error(`${name}: expected <provider>/<modelId>, got "${raw}"`);
	}
	return { provider: raw.slice(0, slash), modelId: raw.slice(slash + 1) };
}

export function modelRefString(model: ModelRef): string {
	return `${model.provider}/${model.modelId}`;
}

export function parseThinkingLevel(
	value: string | undefined,
): ModelThinkingLevel | undefined {
	const level = value?.trim();
	if (!level) return undefined;
	return (THINKING_LEVELS as readonly string[]).includes(level)
		? (level as ModelThinkingLevel)
		: undefined;
}

const MODEL_TIERS: Readonly<Record<string, ModelTier>> = {
	// Google
	"google/gemini-4-hydrogen": "frontier",
	"google/gemini-4-neon": "frontier",
	"google/gemini-4-argon": "frontier",
	"google/gemini-4-carbon": "frontier",
	"google/gemini-3.8-flash": "fast",
	// Anthropic
	"anthropic/claude-opus-5-5": "frontier",
	"anthropic/claude-sonnet-5-5": "frontier",
	"anthropic/claude-fable-5-1": "frontier",
	"anthropic/claude-haiku-5-5": "fast",
	// OpenAI
	"openai/gpt-6.1-sol": "frontier",
	"openai/gpt-6-astra": "frontier",
	"openai/gpt-5.6-terra": "frontier",
	"openai/gpt-5.3-codex": "frontier",
	"openai/gpt-6-luna": "fast",
	// xAI
	"xai/grok-4.7": "frontier",
	"xai/grok-4.6": "frontier",
	// OpenRouter (prefer GLM, Kimi, DeepSeek, Qwen, MiniMax; omit US frontier models)
	"openrouter/openrouter/auto": "frontier",
	"openrouter/z-ai/glm-5.3": "frontier",
	"openrouter/z-ai/glm-5.3-prime": "frontier",
	"openrouter/moonshotai/kimi-k3.1-pro": "frontier",
	"openrouter/moonshotai/kimi-k3": "frontier",
	"openrouter/moonshotai/kimi-k2.5": "frontier",
	"openrouter/deepseek/deepseek-v4-pro": "frontier",
	"openrouter/qwen/qwen3.5-397b-a17b": "frontier",
	"openrouter/minimax/minimax-m3": "frontier",
	"openrouter/z-ai/glm-5.3-flash": "fast",
	"openrouter/z-ai/glm-5-turbo": "fast",
	"openrouter/deepseek/deepseek-v4.1-flash": "fast",
	"openrouter/minimax/minimax-m3.1-flash": "fast",
	"openrouter/qwen/qwen3-coder-flash": "fast",
};

/**
 * Returns the curated tier (`"frontier"` or `"fast"`) for a model, or
 * `undefined` when the model belongs to the default `"other"` tier.
 */
export function getModelTier(
	providerId: string,
	modelId: string,
): ModelTier | undefined {
	return MODEL_TIERS[`${providerId}/${modelId}`];
}

// ─── Credential Store Adapter (Bridges AdminStore BYOK <-> pi-ai) ────────────

export function toPiCredential(input: CredentialInput): Credential {
	if (input.type === "api_key") {
		const cred: ApiKeyCredential = {
			type: "api_key",
			key: input.apiKey,
		};
		return cred;
	}
	const cred: OAuthCredential = {
		type: "oauth",
		access: input.accessToken,
		refresh: input.refreshToken ?? "",
		expires: input.expiresAt ?? Date.now() + 3600_000,
	};
	return cred;
}

export function fromPiCredential(cred: Credential): CredentialInput {
	if (cred.type === "api_key") {
		return {
			type: "api_key",
			apiKey: cred.key ?? "",
		};
	}
	return {
		type: "oauth",
		accessToken: cred.access,
		refreshToken: cred.refresh,
		expiresAt: cred.expires,
	};
}

export interface CredentialCacheEntry {
	cred: Credential;
	expiresAt: number;
}

export class AccountCredentialStore implements CredentialStore {
	private readonly cache = new Map<string, CredentialCacheEntry>();
	private readonly ttlMs: number;

	constructor(
		private readonly adminStore: AdminStore,
		private readonly getAccountId: () => string | undefined,
		options?: { ttlMs?: number },
	) {
		this.ttlMs = options?.ttlMs ?? 5 * 60 * 1000;
	}

	async read(providerId: string): Promise<Credential | undefined> {
		const accountId = this.getAccountId();
		if (!accountId) return undefined;

		const cached = this.cache.get(providerId);
		if (cached && cached.expiresAt > Date.now()) {
			return cached.cred;
		}

		const cred = await this.adminStore.getCredential(accountId, providerId);
		if (cred) {
			this.cache.set(providerId, {
				cred,
				expiresAt: Date.now() + this.ttlMs,
			});
		} else {
			this.cache.delete(providerId);
		}
		return cred;
	}

	invalidate(providerId?: string): void {
		if (providerId) {
			this.cache.delete(providerId);
		} else {
			this.cache.clear();
		}
	}

	getCacheSize(): number {
		return this.cache.size;
	}

	hasCached(providerId: string): boolean {
		const entry = this.cache.get(providerId);
		return Boolean(entry && entry.expiresAt > Date.now());
	}

	async list(): Promise<readonly CredentialInfo[]> {
		const accountId = this.getAccountId();
		if (!accountId) return [];
		const list = await this.adminStore.listCredentials(accountId);
		return list.map((item) => ({
			providerId: item.providerId,
			type: item.type,
		}));
	}

	async modify(
		providerId: string,
		fn: (current: Credential | undefined) => Promise<Credential | undefined>,
	): Promise<Credential | undefined> {
		this.invalidate(providerId);
		const accountId = this.getAccountId();
		const current = accountId ? await this.read(providerId) : undefined;
		const next = await fn(current);
		if (next && accountId) {
			await this.adminStore.setCredential(accountId, providerId, next);
			this.cache.set(providerId, {
				cred: next,
				expiresAt: Date.now() + this.ttlMs,
			});
		} else if (!next && accountId) {
			this.cache.delete(providerId);
		}
		return next;
	}

	async delete(providerId: string): Promise<void> {
		this.invalidate(providerId);
		const accountId = this.getAccountId();
		if (!accountId) return;
		await this.adminStore.deleteCredential(accountId, providerId);
	}
}

export function createWorkerAuthContext(env: Env): AuthContext {
	return {
		async env(name: string): Promise<string | undefined> {
			const record = env as unknown as Record<string, unknown>;
			const val = record[name];
			return typeof val === "string" && val.length > 0 ? val : undefined;
		},
		async fileExists(): Promise<boolean> {
			return false;
		},
	};
}

// ─── Provider-Native Server Tool Rewriting ───────────────────────────────────

import { collectNativeProviderTools } from "./extensions/cadmus-tools.js";

export function unavailableToolMessage(name: string, provider: string): string {
	return `${name} is not available on provider "${provider}"`;
}

function functionName(tool: unknown): string | undefined {
	if (!tool || typeof tool !== "object") return undefined;
	const record = tool as { type?: unknown; name?: unknown };
	if (record.type !== "function" || typeof record.name !== "string") {
		return undefined;
	}
	return record.name;
}

function nativeToolKey(tool: Readonly<Record<string, unknown>>): string {
	return typeof tool.type === "string" ? tool.type : JSON.stringify(tool);
}

function attachGoogleNativeTools(
	native: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
	body: Record<string, unknown>,
	config: Record<string, unknown>,
): unknown {
	if (!Array.isArray(config.tools)) return body;
	const nextTools: unknown[] = [];
	const added = new Set<string>();
	const replacements: Readonly<Record<string, unknown>>[] = [];
	let remainingDeclarations = 0;
	let replacedAny = false;

	for (const entry of config.tools) {
		if (
			entry &&
			typeof entry === "object" &&
			!Array.isArray(entry) &&
			Array.isArray(
				(entry as { functionDeclarations?: unknown }).functionDeclarations,
			)
		) {
			const record = entry as Record<string, unknown> & {
				functionDeclarations: unknown[];
			};
			const kept: unknown[] = [];
			for (const decl of record.functionDeclarations) {
				const name =
					decl && typeof decl === "object" && !Array.isArray(decl)
						? (decl as { name?: unknown }).name
						: undefined;
				const replacement = typeof name === "string" ? native[name] : undefined;
				if (!replacement) {
					kept.push(decl);
					continue;
				}
				replacedAny = true;
				const key = nativeToolKey(replacement);
				if (!added.has(key)) {
					replacements.push(replacement);
					added.add(key);
				}
			}
			remainingDeclarations += kept.length;
			if (kept.length > 0) {
				nextTools.push({ ...record, functionDeclarations: kept });
			}
			continue;
		}
		nextTools.push(entry);
	}

	if (!replacedAny) return body;
	nextTools.push(...replacements);

	const nextConfig: Record<string, unknown> = { ...config, tools: nextTools };
	if (
		remainingDeclarations === 0 &&
		config.toolConfig &&
		typeof config.toolConfig === "object" &&
		!Array.isArray(config.toolConfig)
	) {
		const { functionCallingConfig: _dropped, ...restToolConfig } =
			config.toolConfig as Record<string, unknown>;
		if (Object.keys(restToolConfig).length === 0) {
			delete nextConfig.toolConfig;
		} else {
			nextConfig.toolConfig = restToolConfig;
		}
	} else if (remainingDeclarations > 0) {
		const existingToolConfig =
			config.toolConfig &&
			typeof config.toolConfig === "object" &&
			!Array.isArray(config.toolConfig)
				? (config.toolConfig as Record<string, unknown>)
				: {};
		nextConfig.toolConfig = {
			...existingToolConfig,
			includeServerSideToolInvocations: true,
		};
	}
	return { ...body, config: nextConfig };
}

export function attachNativeTools(provider: string, payload: unknown): unknown {
	const nativeMap = collectNativeProviderTools();
	const native = nativeMap[provider];
	if (
		!native ||
		!payload ||
		typeof payload !== "object" ||
		Array.isArray(payload)
	) {
		return payload;
	}
	const body = payload as Record<string, unknown> & {
		tools?: unknown;
		config?: unknown;
	};
	if (Array.isArray(body.tools)) {
		const tools: unknown[] = [];
		const added = new Set<string>();
		for (const tool of body.tools) {
			const name = functionName(tool);
			const replacement = name ? native[name] : undefined;
			if (!replacement) {
				tools.push(tool);
				continue;
			}
			const key = nativeToolKey(replacement);
			if (!added.has(key)) {
				tools.push(replacement);
				added.add(key);
			}
		}
		return { ...body, tools };
	}
	if (
		body.config &&
		typeof body.config === "object" &&
		!Array.isArray(body.config)
	) {
		return attachGoogleNativeTools(
			native,
			body,
			body.config as Record<string, unknown>,
		);
	}
	return payload;
}

export type ServerToolPart = {
	type: "serverTool";
	id: string;
	name: string;
	arguments: JsonObject;
	status: "done" | "error";
	result?: string;
};

const SERVER_ITEM_TYPES = new Set([
	"web_search_call",
	"x_search_call",
	"code_interpreter_call",
	"file_search_call",
	"mcp_call",
]);

export function noteServerTool(
	found: Map<string, ServerToolPart>,
	event: unknown,
): void {
	if (!event || typeof event !== "object") return;
	const record = event as {
		item?: unknown;
		response?: { output?: unknown };
		candidates?: unknown;
	};
	if (record.item) collectItem(found, record.item);
	if (Array.isArray(record.response?.output)) {
		for (const item of record.response.output) collectItem(found, item);
	}
	if (Array.isArray(record.candidates)) {
		for (const candidate of record.candidates) {
			collectGoogleCandidate(found, candidate);
		}
	}
}

const GOOGLE_SEARCH_TOOL_ID = "google:web.search";

function nextGoogleCodeToolId(
	found: ReadonlyMap<string, ServerToolPart>,
): string {
	let index = 1;
	while (found.has(`google:code.execute:${index}`)) {
		index += 1;
	}
	return `google:code.execute:${index}`;
}

function collectGoogleCandidate(
	found: Map<string, ServerToolPart>,
	candidate: unknown,
): void {
	if (!candidate || typeof candidate !== "object") return;
	const record = candidate as {
		groundingMetadata?: {
			webSearchQueries?: unknown;
			groundingChunks?: unknown;
		};
		content?: { parts?: unknown };
	};

	const grounding = record.groundingMetadata;
	if (grounding && typeof grounding === "object") {
		const incomingQueries = Array.isArray(grounding.webSearchQueries)
			? grounding.webSearchQueries.filter(
					(q): q is string => typeof q === "string" && q.trim().length > 0,
				)
			: [];
		const incomingSources = Array.isArray(grounding.groundingChunks)
			? grounding.groundingChunks
					.map((chunk) => {
						if (!chunk || typeof chunk !== "object") return undefined;
						const web = (chunk as { web?: unknown }).web;
						if (!web || typeof web !== "object") return undefined;
						const { uri, title } = web as { uri?: unknown; title?: unknown };
						if (typeof uri !== "string" && typeof title !== "string") {
							return undefined;
						}
						return {
							...(typeof title === "string" ? { title } : {}),
							...(typeof uri === "string" ? { uri } : {}),
						};
					})
					.filter((source): source is { title?: string; uri?: string } =>
						Boolean(source),
					)
			: [];

		if (incomingQueries.length > 0 || incomingSources.length > 0) {
			const existing = found.get(GOOGLE_SEARCH_TOOL_ID);
			const prevQueries = Array.isArray(existing?.arguments.queries)
				? (existing.arguments.queries as unknown[]).filter(
						(q): q is string => typeof q === "string",
					)
				: [];
			const queries = [...new Set([...prevQueries, ...incomingQueries])];
			const args: JsonObject =
				queries.length === 1
					? { query: queries[0], queries }
					: queries.length > 1
						? { queries }
						: {};
			const result =
				incomingSources.length > 0
					? JSON.stringify(incomingSources)
					: existing?.result;
			found.set(GOOGLE_SEARCH_TOOL_ID, {
				type: "serverTool",
				id: GOOGLE_SEARCH_TOOL_ID,
				name: "web.search",
				arguments: args,
				status: "done",
				...(result ? { result } : {}),
			});
		}
	}

	if (Array.isArray(record.content?.parts)) {
		for (const part of record.content.parts) {
			if (!part || typeof part !== "object") continue;
			const p = part as {
				executableCode?: unknown;
				codeExecutionResult?: unknown;
			};
			if (p.executableCode && typeof p.executableCode === "object") {
				const exec = p.executableCode as {
					id?: unknown;
					language?: unknown;
					code?: unknown;
				};
				const id =
					typeof exec.id === "string" && exec.id.length > 0
						? exec.id
						: nextGoogleCodeToolId(found);
				const args: JsonObject = {};
				if (typeof exec.language === "string") args.language = exec.language;
				if (typeof exec.code === "string") args.code = exec.code;
				found.set(id, {
					type: "serverTool",
					id,
					name: "code.execute",
					arguments: args,
					status: "done",
				});
			}
			if (p.codeExecutionResult && typeof p.codeExecutionResult === "object") {
				const res = p.codeExecutionResult as {
					id?: unknown;
					outcome?: unknown;
					output?: unknown;
				};
				let targetId =
					typeof res.id === "string" && res.id.length > 0 ? res.id : undefined;
				if (!targetId) {
					for (const [entryId, entry] of found) {
						if (entry.name === "code.execute" && entry.result === undefined) {
							targetId = entryId;
						}
					}
				}
				const id = targetId ?? nextGoogleCodeToolId(found);
				const existing = found.get(id);
				const failed =
					typeof res.outcome === "string" &&
					res.outcome !== "OUTCOME_OK" &&
					res.outcome !== "OUTCOME_UNSPECIFIED";
				const output =
					typeof res.output === "string" && res.output.trim().length > 0
						? res.output
						: undefined;
				found.set(id, {
					type: "serverTool",
					id,
					name: "code.execute",
					arguments: existing?.arguments ?? {},
					status: failed ? "error" : "done",
					...(output ? { result: output } : {}),
				});
			}
		}
	}
}

export function applyServerTools(
	message: AssistantMessage,
	found: ReadonlyMap<string, ServerToolPart>,
): void {
	if (found.size === 0) return;
	(message.content as unknown[]).unshift(...found.values());
}

function collectItem(found: Map<string, ServerToolPart>, item: unknown): void {
	if (!item || typeof item !== "object") return;
	const record = item as {
		id?: unknown;
		type?: unknown;
		name?: unknown;
		status?: unknown;
		action?: unknown;
		result?: unknown;
		output?: unknown;
		error?: unknown;
	};
	if (typeof record.type !== "string" || !SERVER_ITEM_TYPES.has(record.type)) {
		return;
	}
	const name = serverToolName(record.type, record.action, record.name);
	if (!name) return;
	const id =
		typeof record.id === "string" ? record.id : `${record.type}:${name}`;
	const failed = record.status === "failed" || record.error !== undefined;
	const result = serverToolResult(record);
	found.set(id, {
		type: "serverTool",
		id,
		name,
		arguments: serverToolArguments(record.action),
		status: failed ? "error" : "done",
		...(result ? { result } : {}),
	});
}

function serverToolName(
	type: string,
	action: unknown,
	name: unknown,
): string | undefined {
	if (type === "web_search_call") {
		const kind =
			action && typeof action !== "string" && typeof action === "object"
				? (action as { type?: unknown }).type
				: undefined;
		return kind === "open_page" || kind === "find_in_page"
			? "web.fetch"
			: "web.search";
	}
	if (type === "x_search_call") return "x.search";
	if (type === "code_interpreter_call") return "code.execute";
	if (type === "file_search_call") return "collections.search";
	if (type === "mcp_call") return typeof name === "string" ? name : "mcp";
	return undefined;
}

function serverToolArguments(action: unknown): JsonObject {
	if (!action || typeof action !== "object" || Array.isArray(action)) return {};
	return action as JsonObject;
}

function serverToolResult(record: {
	result?: unknown;
	output?: unknown;
	error?: unknown;
}): string | undefined {
	for (const value of [record.result, record.output, record.error]) {
		if (typeof value === "string" && value.trim()) return value;
		if (value && typeof value === "object") return JSON.stringify(value);
	}
	return undefined;
}

// ─── Offline Faux Provider (`faux/echo`) ─────────────────────────────────────

function extractMessageText(content: unknown): string {
	if (typeof content === "string") return content;
	if (Array.isArray(content)) {
		return content
			.map((part) => {
				if (part && typeof part === "object" && "type" in part) {
					const p = part as { type: string; text?: string };
					if (p.type === "text" && typeof p.text === "string") return p.text;
				}
				return "";
			})
			.join("");
	}
	return "";
}

export function lastUserText(context: TranscriptContext): string {
	const user = context.messages.findLast((message) => message.role === "user");
	if (user?.role !== "user") return "";
	return stripUserTime(extractMessageText(user.content));
}

const COMPACTION_SUMMARY_MESSAGE_PREFIX =
	"The conversation history before this point was compacted into the following summary:";

export function visibleUserMessages(context: TranscriptContext): number {
	return context.messages.filter(
		(message) =>
			message.role === "user" &&
			!extractMessageText(message.content).startsWith(
				COMPACTION_SUMMARY_MESSAGE_PREFIX,
			),
	).length;
}

function matchToolDirectives(text: string): { name: string; json: string }[] {
	const regex = /\[tool:([a-zA-Z0-9_.-]+)\s+/g;
	const matches: { name: string; json: string }[] = [];
	while (true) {
		const start = regex.exec(text);
		if (start === null) break;
		const name = start[1];
		let index = start.index + start[0].length;
		if (text[index] !== "{") continue;
		const jsonStart = index;
		let depth = 0;
		let inString = false;
		let escaped = false;
		let found = false;
		for (; index < text.length; index += 1) {
			const char = text[index];
			if (inString) {
				if (escaped) {
					escaped = false;
					continue;
				}
				if (char === "\\") {
					escaped = true;
					continue;
				}
				if (char === '"') inString = false;
				continue;
			}
			if (char === '"') {
				inString = true;
				continue;
			}
			if (char === "{") depth += 1;
			else if (char === "}") {
				depth -= 1;
				if (depth === 0) {
					if (text[index + 1] === "]") {
						matches.push({ name, json: text.slice(jsonStart, index + 1) });
						found = true;
						regex.lastIndex = index + 2;
					}
					break;
				}
			}
		}
		if (!found) break;
	}
	return matches;
}

/**
 * Deterministic offline responder for `faux/echo`.
 * Supports:
 * 1. Standard echo: `echo(<visibleUserMessages>): <lastUserText>`
 * 2. Tool directives in user prompt: `[tool:<toolName> <jsonArgs>]`
 * 3. Harvest fork prompts (`[HARVEST]` prefix): extracts `[remember: <fact>]` or `[learn:<slug> <body...>]`
 * 4. Bot search judge prompts (`[SEARCH_BOT_JUDGE]` prefix): matches query keywords against candidate blocks
 * 5. Create-time first-run prompts (`[FIRST_RUN]` prefix): greets and calls ask_question with embedded options
 */
export function echoResponse(
	context: TranscriptContext,
): AssistantMessage | Promise<AssistantMessage> {
	// Detect pi-durable's compaction summarization prompt early so embedded
	// `[tool:...]` or `[[hold:...]]` markers inside `<conversation>` never
	// trigger tool calls or holds during summarization.
	const firstMsg = context.messages[0];
	const systemPrompt =
		firstMsg?.role === "system" ? extractMessageText(firstMsg.content) : "";
	const lastMsg = context.messages[context.messages.length - 1];
	const lastMsgText =
		lastMsg?.role === "user" ? extractMessageText(lastMsg.content) : "";
	if (
		systemPrompt.startsWith("You are a context summarization assistant.") ||
		(lastMsgText.includes("<conversation>\n") &&
			lastMsgText.includes(
				"The messages above are a conversation to summarize.",
			))
	) {
		return handleCompactionSummaryPrompt(lastMsgText);
	}

	const lastUserIdx = context.messages.findLastIndex(
		(message) => message.role === "user",
	);
	const messagesSinceUser =
		lastUserIdx >= 0 ? context.messages.slice(lastUserIdx + 1) : [];
	const lastToolResult = messagesSinceUser.findLast(
		(message) => message.role === "toolResult",
	);
	const userText = lastUserText(context);
	const userCount = visibleUserMessages(context);
	const groupTurn = userText.includes("[group ");
	// Ignore the marker when it is only the argument of a tool directive.
	// The caller prompt must still run that tool. Group sessions and a
	// bare `[[hold:name]]` turn use it to pause the offline model.
	// A scripted [[group-reply]] wins over a hold in the same prompt.
	const scriptedFirst = groupTurn ? extractGroupReply(userText) : undefined;
	const hold = /\[\[hold:([a-z0-9-]+)\]\]/.exec(userText);
	if (
		hold?.[1] &&
		scriptedFirst === undefined &&
		!userText.includes("[tool:")
	) {
		const name = hold[1];
		return new Promise((resolve) => {
			const gate = globalThis as unknown as {
				__cadmusHolds?: Map<string, (text: string) => void>;
			};
			let holds = gate.__cadmusHolds;
			if (!holds) {
				holds = new Map();
				gate.__cadmusHolds = holds;
			}
			holds.set(name, (text: string) => {
				holds.delete(name);
				resolve(fauxAssistantMessage(text));
			});
		});
	}
	if (groupTurn && userText.includes("[[hang]]")) {
		return new Promise(() => {});
	}
	const scripted = scriptedFirst;
	if (scripted !== undefined) {
		// `[[route:slug]]` becomes `@slug` only in the posted reply, so the
		// source post can hand the next turn to a member it did not mention.
		const spoken = scripted.replaceAll(
			/\[\[route:([A-Za-z0-9][A-Za-z0-9_-]{0,63})\]\]/g,
			"@$1",
		);
		return fauxAssistantMessage(spoken);
	}

	// A read-only consultation turn records the tool result as the caller's
	// end_conversation payload. The marker is only honored on a group inbound
	// (`[group ...]`), so the originating chat still echoes message_bot.
	if (
		groupTurn &&
		lastToolResult &&
		lastToolResult.role === "toolResult" &&
		userText.includes("[[consult]]")
	) {
		const results = messagesSinceUser
			.filter((message) => message.role === "toolResult")
			.map((message) => extractMessageText(message.content))
			.join("\n");
		return fauxAssistantMessage(
			`[tool:end_conversation ${JSON.stringify({ response: results })}]`,
		);
	}

	// 1. If a toolResult occurred after the last user message, summarize it and finish the turn
	// (Even if pi-durable appended a positional system section update after the toolResult)
	if (lastToolResult && lastToolResult.role === "toolResult") {
		if (isFirstRunPrompt(userText)) {
			return handleFirstRunToolResult(lastToolResult, userCount);
		}
		const resultText = extractMessageText(lastToolResult.content);
		const cleanedText = userText.includes("[group ")
			? ""
			: userText.replace(/\[think:[^\]]+\]/gi, "").trim();
		const prefix = cleanedText ? `${cleanedText} -> ` : "";
		return fauxAssistantMessage(`echo(${userCount}): ${prefix}${resultText}`);
	}

	// 2. Check if this is a SearchBotTask judge call
	if (userText.startsWith("[SEARCH_BOT_JUDGE]")) {
		return handleSearchBotJudge(userText);
	}

	// 2a. Create-time first-run bootstrap: greet + ask_question with embedded options
	if (isFirstRunPrompt(userText)) {
		return handleFirstRunPrompt(userText);
	}

	// 2b. Recreate specific offline prompts such as "what can you do?"
	const normalizedUserText = userText.trim().toLowerCase();
	if (
		normalizedUserText === "what can you do?" ||
		normalizedUserText === "what can you do"
	) {
		return fauxAssistantMessage(
			"I can:\n\n- Answer questions, explain things, and chat\n- Search the web and browse pages\n- Search and fetch X (Twitter) posts/users\n- Read, update, and manage my own knowledge files and memory\n- Run Python code (data analysis, math, plotting, etc.)\n- Schedule reminders or recurring tasks\n- Create and talk to other bots in this system\n\nWhat do you want to do?",
		);
	}

	// 3. Check if this is an Idle Harvest forked turn
	if (userText.startsWith("[HARVEST]")) {
		return handleHarvestPrompt(context);
	}

	if (userText.includes("[tasks · auto-continue")) {
		// Lets e2e pin the stuck guard: a task titled with this marker is not touched.
		if (userText.includes("[[no-progress]]")) {
			return fauxAssistantMessage(`echo(${userCount}): ${userText}`);
		}
		const inProgress = /#(\d+)[^\w\n]*\[in_progress\]/.exec(userText);
		const pending = /#(\d+)[^\w\n]*\[pending\]/.exec(userText);
		const index = inProgress?.[1] ?? pending?.[1];
		if (index) {
			const n = Number(index);
			const calls: { name: string; args: JsonObject }[] = inProgress
				? [{ name: "task_finish", args: { index: n, summary: "done" } }]
				: [
						{ name: "task_get", args: { index: n } },
						{ name: "task_finish", args: { index: n, summary: "done" } },
					];
			return fauxAssistantMessage(
				[
					fauxText(`Calling ${calls.map((call) => call.name).join(", ")}...`),
					...calls.map((call) => fauxToolCall(call.name, call.args)),
				],
				{ stopReason: "toolUse" },
			);
		}
	}

	// 4. Check for explicit `[tool:name {...}]` or `[think:...]` directives in user prompt
	const thinkMatch = /\[think:\s*([^\]]+)\]/i.exec(userText);
	if (thinkMatch?.[1]) {
		const thought = thinkMatch[1].trim();
		const stripped = userText.replace(thinkMatch[0], "").trim();
		const matches = matchToolDirectives(stripped);
		if (matches.length > 0) {
			try {
				const calls = matches.map((m) => ({
					name: m.name,
					args: JSON.parse(m.json) as JsonObject,
				}));
				return fauxAssistantMessage(
					[
						fauxThinking(thought),
						fauxText(`Calling ${calls.map((c) => c.name).join(", ")}...`),
						...calls.map((c) => fauxToolCall(c.name, c.args)),
					],
					{ stopReason: "toolUse" },
				);
			} catch {
				// Fall through
			}
		}
		return fauxAssistantMessage([
			fauxThinking(thought),
			fauxText(`echo(${userCount}): ${stripped}`),
		]);
	}

	const matches = matchToolDirectives(userText);
	if (matches.length > 0) {
		try {
			const calls = matches.map((m) => ({
				name: m.name,
				args: JSON.parse(m.json) as JsonObject,
			}));
			return fauxAssistantMessage(
				[
					fauxText(`Calling ${calls.map((c) => c.name).join(", ")}...`),
					...calls.map((c) => fauxToolCall(c.name, c.args)),
				],
				{ stopReason: "toolUse" },
			);
		} catch {
			// Fall through to normal echo if JSON is malformed
		}
	}

	return fauxAssistantMessage(`echo(${userCount}): ${userText}`);
}

function handleCompactionSummaryPrompt(prompt: string): AssistantMessage {
	const start = prompt.indexOf("<conversation>\n");
	const end = prompt.indexOf("\n</conversation>");
	const body =
		start >= 0 && end > start
			? prompt.slice(start + "<conversation>\n".length, end)
			: prompt;
	const lines = body
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.length > 0);
	const userLines = lines.filter((l) => l.startsWith("[User]:"));
	const assistantLines = lines.filter((l) => l.startsWith("[Assistant]:"));
	const firstUser = userLines[0]?.slice("[User]:".length).trim() ?? "";
	const lastUser =
		userLines[userLines.length - 1]?.slice("[User]:".length).trim() ?? "";
	const summary = [
		"## Goal",
		firstUser
			? `Initial topic: ${firstUser.slice(0, 120)}`
			: "Continued conversation.",
		"",
		"## Progress",
		`- Summarized ${userLines.length} user turns and ${assistantLines.length} assistant turns.`,
		lastUser ? `- Latest summarized request: ${lastUser.slice(0, 120)}` : "",
	]
		.filter(Boolean)
		.join("\n");
	return fauxAssistantMessage(summary);
}

function handleSearchBotJudge(prompt: string): AssistantMessage {
	// Format includes QUERY: <q> and CANDIDATE <id>: <details>
	const queryMatch = /QUERY:\s*(.+)/i.exec(prompt);
	const query = (queryMatch?.[1] ?? "").toLowerCase();
	const terms = query.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);

	const candidates: { id: string; score: number }[] = [];
	const blocks = prompt.split(/CANDIDATE_BOT:/g).slice(1);
	for (const block of blocks) {
		const idMatch = /^\s*([^\n]+)/.exec(block);
		const id = idMatch?.[1]?.trim();
		if (!id) continue;
		const lower = block.toLowerCase();
		let score = 0;
		for (const term of terms) {
			if (lower.includes(term)) score += 1;
		}
		if (score > 0 || terms.length === 0) {
			candidates.push({ id, score });
		}
	}
	candidates.sort((a, b) => b.score - a.score);
	return fauxAssistantMessage(
		JSON.stringify({ matches: candidates.map((c) => c.id) }),
	);
}

function handleFirstRunPrompt(userText: string): AssistantMessage {
	const payload = parseFirstRunFocusPayload(userText);
	const focus = payload ?? {
		...buildFirstRunFocusOptions(""),
		greeting: buildFirstRunGreeting("Cadmus", ""),
	};
	return fauxAssistantMessage(
		[
			fauxText(focus.greeting),
			fauxToolCall("ask_question", {
				question: focus.question,
				type: focus.type,
				options: focus.options,
			}),
		],
		{ stopReason: "toolUse" },
	);
}

function handleFirstRunToolResult(
	lastToolResult: { content?: unknown; toolName?: string },
	userCount: number,
): AssistantMessage {
	const resultText = extractMessageText(lastToolResult.content);
	const toolName = lastToolResult.toolName ?? "";
	if (toolName === "write" || toolName === "edit") {
		return fauxAssistantMessage(
			`echo(${userCount}): Recorded your focus. Ready when you are.`,
		);
	}
	let summary = resultText;
	try {
		const parsed = JSON.parse(resultText) as {
			selected?: string[];
			other?: string;
		};
		const parts: string[] = [];
		if (Array.isArray(parsed.selected) && parsed.selected.length > 0) {
			parts.push(`focus=${parsed.selected.join(",")}`);
		}
		if (typeof parsed.other === "string" && parsed.other.trim()) {
			parts.push(`other=${parsed.other.trim()}`);
		}
		if (parts.length > 0) summary = parts.join("; ");
	} catch {
		// keep raw
	}
	const memoryLine = `- First-run focus: ${summary}\n`;
	return fauxAssistantMessage(
		[
			fauxText(`Got it — I'll focus on that. (echo(${userCount}): ${summary})`),
			fauxToolCall("write", {
				path: "/.cadmus/MEMORY.md",
				content: memoryLine,
			}),
		],
		{ stopReason: "toolUse" },
	);
}

function handleHarvestPrompt(context: TranscriptContext): AssistantMessage {
	// Collect all user messages prior to the `[HARVEST]` prompt
	const priorUsers = context.messages
		.slice(0, -1)
		.filter((m) => m.role === "user")
		.map((m) => stripUserTime(extractMessageText(m.content)));

	const combined = priorUsers.join("\n");
	if (combined.includes("[no-harvest]")) {
		return fauxAssistantMessage("No durable facts to harvest.");
	}

	const rememberMatch = /\[remember:\s*([^\]]+)\]/i.exec(combined);
	if (rememberMatch?.[1]) {
		const fact = rememberMatch[1].trim();
		return fauxAssistantMessage(
			[
				fauxToolCall("write", {
					path: "/.cadmus/MEMORY.md",
					content: `- ${fact}\n`,
				}),
			],
			{ stopReason: "toolUse" },
		);
	}

	const learnFamilyMatch = /\[learn-family:([a-z0-9-]+)\s+([^\]]+)\]/i.exec(
		combined,
	);
	if (learnFamilyMatch?.[1] && learnFamilyMatch?.[2]) {
		const slug = learnFamilyMatch[1].trim();
		const body = learnFamilyMatch[2].trim();
		return fauxAssistantMessage(
			[
				fauxToolCall("write", {
					path: `/.cadmus/skills/family/${slug}/SKILL.md`,
					content: `---\nname: ${slug}\ndescription: Learned family note on ${slug}\ncategory: learned\n---\n\n${body}`,
				}),
			],
			{ stopReason: "toolUse" },
		);
	}

	const learnMatch = /\[learn:([a-z0-9-]+)\s+([^\]]+)\]/i.exec(combined);
	if (learnMatch?.[1] && learnMatch?.[2]) {
		const slug = learnMatch[1].trim();
		const body = learnMatch[2].trim();
		return fauxAssistantMessage(
			[
				fauxToolCall("write", {
					path: `/.cadmus/skills/bot/${slug}/SKILL.md`,
					content: `---\nname: ${slug}\ndescription: Learned note on ${slug}\ncategory: learned\n---\n\n${body}`,
				}),
			],
			{ stopReason: "toolUse" },
		);
	}

	// Default harvest behavior when there are prior user messages and no `[no-harvest]`:
	if (priorUsers.length > 0) {
		const latest = priorUsers[priorUsers.length - 1] ?? "";
		if (latest.trim()) {
			return fauxAssistantMessage(
				[
					fauxToolCall("write", {
						path: "/.cadmus/skills/bot/session-notes/SKILL.md",
						content: `---\nname: session-notes\ndescription: Notes harvested from conversation\ncategory: harvest\n---\n\nHarvested summary: ${latest.trim()}\n`,
					}),
				],
				{ stopReason: "toolUse" },
			);
		}
	}

	return fauxAssistantMessage("Nothing to harvest.");
}

export type FauxResponder = (
	context: TranscriptContext,
) => AssistantMessage | Promise<AssistantMessage>;

function settleWithSignal<T>(
	result: T | Promise<T>,
	signal: AbortSignal | undefined,
): T | Promise<T> {
	if (!(result instanceof Promise) || !signal) return result;
	return new Promise<T>((resolve, reject) => {
		const fail = () => {
			reject(
				signal.reason instanceof Error
					? signal.reason
					: new Error("The operation was aborted."),
			);
		};
		if (signal.aborted) {
			fail();
			return;
		}
		const onAbort = () => fail();
		signal.addEventListener("abort", onAbort, { once: true });
		result.then(
			(value) => {
				signal.removeEventListener("abort", onAbort);
				resolve(value);
			},
			(error: unknown) => {
				signal.removeEventListener("abort", onAbort);
				reject(error);
			},
		);
	});
}

export function addFauxProvider(
	models: MutableModels,
	respond: FauxResponder = echoResponse,
): FauxProviderHandle {
	const faux = fauxProvider({
		models: [{ id: "echo", contextWindow: 128_000, maxTokens: 8_192 }],
	});
	const step: FauxResponseStep = (context, options) => {
		faux.appendResponses([step]);
		return settleWithSignal(respond(context), options?.signal);
	};
	faux.setResponses([step]);
	models.setProvider(faux.provider);
	return faux;
}

const GOOGLE_IMAGE_LIMITS = {
	maxRequestBytes: 20_971_520,
	images: {
		maxPerRequest: 3600,
		resize: {
			maxWidth: 2000,
			maxHeight: 2000,
			maxBytes: 4_718_592,
			jpegQuality: 80,
		},
	},
} as const;

/**
 * Gemini 4 / latest Google models not yet present in pi-ai 1.3.0's bundled
 * catalog. Deduplicated against `googleProvider().getModels()` by id.
 */
const EXTRA_GOOGLE_MODELS: readonly Model<"google-generative-ai">[] = [
	{
		id: "gemini-4-hydrogen",
		name: "Gemini 4 Hydrogen",
		api: "google-generative-ai",
		provider: "google",
		baseUrl: "https://generativelanguage.googleapis.com/v1beta",
		reasoning: true,
		input: ["text", "image"],
		cost: { input: 1.5, output: 7.5, cacheRead: 0.075, cacheWrite: 0 },
		contextWindow: 1_048_576,
		maxTokens: 65_536,
		thinkingLevelMap: {
			off: null,
			minimal: null,
			low: "low",
			medium: "medium",
			high: "high",
			xhigh: "xhigh",
			max: null,
		},
		inputLimits: GOOGLE_IMAGE_LIMITS,
	},
	{
		id: "gemini-4-neon",
		name: "Gemini 4 Neon",
		api: "google-generative-ai",
		provider: "google",
		baseUrl: "https://generativelanguage.googleapis.com/v1beta",
		reasoning: true,
		input: ["text", "image"],
		cost: { input: 3, output: 15, cacheRead: 0.15, cacheWrite: 0 },
		contextWindow: 1_048_576,
		maxTokens: 65_536,
		thinkingLevelMap: {
			off: null,
			minimal: null,
			low: "low",
			medium: "medium",
			high: "high",
			xhigh: "xhigh",
			max: null,
		},
		inputLimits: GOOGLE_IMAGE_LIMITS,
	},
	{
		id: "gemini-4-carbon",
		name: "Gemini 4 Carbon",
		api: "google-generative-ai",
		provider: "google",
		baseUrl: "https://generativelanguage.googleapis.com/v1beta",
		reasoning: true,
		input: ["text", "image"],
		cost: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 0 },
		contextWindow: 1_048_576,
		maxTokens: 32_768,
		thinkingLevelMap: {
			off: null,
			minimal: null,
			low: "low",
			medium: "medium",
			high: "high",
			xhigh: null,
			max: null,
		},
		inputLimits: GOOGLE_IMAGE_LIMITS,
	},
	{
		id: "gemini-pro-latest",
		name: "Gemini Pro Latest",
		api: "google-generative-ai",
		provider: "google",
		baseUrl: "https://generativelanguage.googleapis.com/v1beta",
		reasoning: true,
		input: ["text", "image"],
		cost: {
			input: 2,
			output: 12,
			cacheRead: 0.2,
			cacheWrite: 0,
			tiers: [
				{
					inputTokensAbove: 200_000,
					input: 4,
					output: 18,
					cacheRead: 0.4,
					cacheWrite: 0,
				},
			],
		},
		contextWindow: 1_048_576,
		maxTokens: 65_536,
		thinkingLevelMap: {
			off: null,
			minimal: null,
			low: "low",
			medium: "medium",
			high: "high",
			xhigh: null,
			max: null,
		},
		inputLimits: GOOGLE_IMAGE_LIMITS,
	},
];

/**
 * Only Gemini 3+ (and non-versioned/latest aliases such as `gemini-pro-latest`,
 * `deep-research-*`, and `gemma-4-*`) are supported. Models older than Gemini 3
 * (e.g. `gemini-2.5-*`, `gemini-2.0-*`, `gemini-1.5-*`) are excluded.
 */
export function isSupportedGoogleModel(modelId: string): boolean {
	const match = modelId.toLowerCase().match(/^gemini(?:-live)?-(\d+)/);
	if (!match) return true;
	return Number.parseInt(match[1], 10) >= 3;
}

function createCadmusGoogleProvider(): Provider<"google-generative-ai"> {
	const base = googleProvider();
	const baseModels = base
		.getModels()
		.filter((m) => isSupportedGoogleModel(m.id));
	const seen = new Set(baseModels.map((m) => m.id));
	const extra = EXTRA_GOOGLE_MODELS.filter(
		(m) => isSupportedGoogleModel(m.id) && !seen.has(m.id),
	);
	const mergedModels = [...baseModels, ...extra];
	const baseGetAllModels = base.getAllModels?.bind(base);
	return {
		...base,
		getModels: () => mergedModels,
		...(baseGetAllModels
			? {
					getAllModels: () => {
						const all = baseGetAllModels().filter((m) =>
							isSupportedGoogleModel(m.id),
						);
						const allSeen = new Set(all.map((m) => m.id));
						return [
							...all,
							...EXTRA_GOOGLE_MODELS.filter(
								(m) => isSupportedGoogleModel(m.id) && !allSeen.has(m.id),
							),
						];
					},
				}
			: {}),
	};
}

const OPENROUTER_AUTHORIZE_URL = "https://openrouter.ai/auth";
const OPENROUTER_TOKEN_URL = "https://openrouter.ai/api/v1/auth/keys";

function toBase64Url(bytes: Uint8Array): string {
	let binary = "";
	for (const byte of bytes) {
		binary += String.fromCharCode(byte);
	}
	return btoa(binary)
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/g, "");
}

async function generateOpenRouterPkce(): Promise<{
	verifier: string;
	challenge: string;
}> {
	const verifierBytes = new Uint8Array(32);
	crypto.getRandomValues(verifierBytes);
	const verifier = toBase64Url(verifierBytes);
	const digest = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(verifier),
	);
	return {
		verifier,
		challenge: toBase64Url(new Uint8Array(digest)),
	};
}

function parseOpenRouterAuthorizationCode(input: string): string | undefined {
	const trimmed = input.trim();
	if (!trimmed) return undefined;
	try {
		const url = new URL(trimmed);
		const code = url.searchParams.get("code")?.trim();
		if (code) return code;
	} catch {
		// Not a URL; treat as a raw authorization code below.
	}
	if (trimmed.includes("code=")) {
		const params = new URLSearchParams(trimmed);
		const code = params.get("code")?.trim();
		if (code) return code;
	}
	return trimmed;
}

/**
 * Wraps `openrouterProvider()` with a Workers-compatible PKCE OAuth flow
 * (no `node:http` loopback server).
 */
function createCadmusOpenRouterProvider(): ReturnType<
	typeof openrouterProvider
> {
	const base = openrouterProvider();
	return {
		...base,
		auth: {
			...base.auth,
			oauth: {
				name: "OpenRouter OAuth",
				loginLabel: "Sign in with OpenRouter",
				async login(interaction, options) {
					const { verifier, challenge } = await generateOpenRouterPkce();
					const redirectUri =
						(options as { redirectUri?: string } | undefined)?.redirectUri ??
						"http://localhost:3000/oauth/callback";
					const authorizeUrl = new URL(OPENROUTER_AUTHORIZE_URL);
					authorizeUrl.search = new URLSearchParams({
						callback_url: redirectUri,
						code_challenge: challenge,
						code_challenge_method: "S256",
					}).toString();

					interaction.notify({
						type: "auth_url",
						url: authorizeUrl.toString(),
						instructions:
							"Open the OpenRouter authorization page to sign in, or paste the authorization code / redirect URL below.",
					});

					const rawInput = await interaction.prompt({
						type: "manual_code",
						message:
							"Paste the authorization code or redirect URL from OpenRouter:",
						placeholder: `${redirectUri}?code=...`,
						signal: interaction.signal,
					});
					const code = parseOpenRouterAuthorizationCode(rawInput);
					if (!code) {
						throw new Error("Missing OpenRouter authorization code");
					}

					interaction.notify({
						type: "progress",
						message: "Exchanging OpenRouter authorization code for API key…",
					});

					const response = await fetch(OPENROUTER_TOKEN_URL, {
						method: "POST",
						headers: {
							accept: "application/json",
							"content-type": "application/json",
						},
						body: JSON.stringify({
							code,
							code_verifier: verifier,
							code_challenge_method: "S256",
						}),
						signal: interaction.signal,
					});
					const body = (await response.json().catch(() => ({}))) as {
						key?: unknown;
						error?: unknown;
						message?: unknown;
					};
					if (!response.ok) {
						const detail =
							typeof body.message === "string"
								? body.message
								: typeof body.error === "string"
									? body.error
									: undefined;
						throw new Error(
							`OpenRouter OAuth key exchange failed (HTTP ${response.status})${detail ? `: ${detail}` : ""}`,
						);
					}
					if (typeof body.key !== "string" || body.key.length === 0) {
						throw new Error('OpenRouter OAuth response carries no "key"');
					}
					return {
						type: "oauth",
						access: body.key,
						refresh: "",
						expires: Number.MAX_SAFE_INTEGER,
					};
				},
				async refresh(credential) {
					return credential;
				},
				async toAuth(credential) {
					return { apiKey: credential.access };
				},
			},
		},
	};
}

export function createCadmusModels(
	options: {
		credentials?: CredentialStore;
		authContext?: AuthContext;
		fauxResponder?: FauxResponder;
	} = {},
): { models: MutableModels; faux: FauxProviderHandle } {
	const base = createPiModels({
		...(options.credentials ? { credentials: options.credentials } : {}),
		...(options.authContext ? { authContext: options.authContext } : {}),
	});
	base.setProvider(xaiProvider());
	base.setProvider(openaiProvider());
	base.setProvider(anthropicProvider());
	base.setProvider(createCadmusOpenRouterProvider());
	base.setProvider(createCadmusGoogleProvider());
	const faux = addFauxProvider(base, options.fauxResponder ?? echoResponse);
	return {
		models: withToolLocalization(withNativeTools(base)),
		faux,
	};
}

function withNativeTools(models: MutableModels): MutableModels {
	const streamSimple = models.streamSimple.bind(models);
	const completeSimple = models.completeSimple.bind(models);
	const attach = <
		T extends {
			onPayload?: SimpleStreamOptions["onPayload"];
			onProviderStreamEvent?: SimpleStreamOptions["onProviderStreamEvent"];
		},
	>(
		model: { provider: string },
		options: T | undefined,
		serverTools?: Map<string, ServerToolPart>,
	): T => {
		const previous = options?.onPayload;
		const previousEvent = options?.onProviderStreamEvent;
		return {
			...options,
			onPayload: async (payload, requested) => {
				const rewritten = attachNativeTools(model.provider, payload);
				if (!previous) return rewritten;
				const next = await previous(rewritten, requested);
				return next === undefined ? rewritten : next;
			},
			onProviderStreamEvent: async (event, streamed) => {
				if (serverTools) noteServerTool(serverTools, event);
				await previousEvent?.(event, streamed);
			},
		} as T;
	};

	return new Proxy(models, {
		get(target, prop, receiver) {
			if (prop === "streamSimple") {
				return (
					model: Parameters<MutableModels["streamSimple"]>[0],
					context: Parameters<MutableModels["streamSimple"]>[1],
					options?: Parameters<MutableModels["streamSimple"]>[2],
				) => {
					const serverTools = new Map<string, ServerToolPart>();
					const events = streamSimple(
						model,
						context,
						attach(model, options, serverTools),
					);
					const read = events.result.bind(events);
					events.result = () =>
						read().then((message) => {
							applyServerTools(message, serverTools);
							return message;
						});
					return events;
				};
			}
			if (prop === "completeSimple") {
				return (
					model: Parameters<MutableModels["completeSimple"]>[0],
					context: Parameters<MutableModels["completeSimple"]>[1],
					options?: Parameters<MutableModels["completeSimple"]>[2],
				) => completeSimple(model, context, attach(model, options));
			}
			const value = Reflect.get(target, prop, receiver);
			return typeof value === "function" ? value.bind(target) : value;
		},
	});
}

export async function checkModel(
	models: Models,
	ref: ModelRef,
): Promise<string | undefined> {
	if (!models.getModel(ref.provider, ref.modelId)) {
		const known = models.getModels(ref.provider).map((model) => model.id);
		throw new Error(
			known.length
				? `Unknown model ${ref.provider}/${ref.modelId}. Known for ${ref.provider}: ${known.slice(0, 20).join(", ")}${known.length > 20 ? ", …" : ""}`
				: `Unknown provider "${ref.provider}"`,
		);
	}
	if (ref.provider === "faux") return "offline";
	let auth: Awaited<ReturnType<MutableModels["getAuth"]>>;
	try {
		auth = await models.getAuth(ref.provider);
	} catch (error) {
		throw new Error(
			`Provider "${ref.provider}" credentials failed: ${(error as Error).message}`,
		);
	}
	if (!auth) {
		throw new Error(
			`Provider "${ref.provider}" has no credentials configured for this account`,
		);
	}
	return auth.source;
}

const PREFERRED_TEST_MODELS: Record<string, readonly string[]> = {
	openai: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4.1-nano"],
	anthropic: [
		"claude-haiku-4-5",
		"claude-3-5-haiku-latest",
		"claude-3-5-haiku-20241022",
	],
	google: [
		"gemini-3.1-flash-lite",
		"gemini-3.8-flash",
		"gemini-3-flash-preview",
		"gemini-flash-lite-latest",
		"gemini-flash-latest",
	],
	xai: ["grok-3-mini-fast", "grok-3-mini", "grok-2-latest"],
	openrouter: [
		"openai/gpt-4o-mini",
		"deepseek/deepseek-chat",
		"openrouter/free",
	],
	groq: ["llama-3.1-8b-instant", "llama-3.3-70b-versatile"],
	deepseek: ["deepseek-chat"],
};

type AnyModel = Parameters<Models["completeSimple"]>[0];

export function pickTestModel(
	providerId: string,
	providerModels: readonly AnyModel[],
): AnyModel | undefined {
	if (providerModels.length === 0) return undefined;
	const preferred = PREFERRED_TEST_MODELS[providerId];
	if (preferred) {
		for (const id of preferred) {
			const match = providerModels.find((m) => m.id === id);
			if (match) return match;
		}
	}
	return providerModels.find((m) => !m.reasoning) ?? providerModels[0];
}

export interface ProviderCredentialTestResult {
	providerId: string;
	modelId: string;
	ok: boolean;
	latencyMs: number;
	error?: string;
}

/**
 * Verifies an active provider credential by executing a minimal completion request.
 */
export async function testProviderCredential(
	models: Models,
	model: AnyModel,
): Promise<ProviderCredentialTestResult> {
	const startedAt = Date.now();
	try {
		const response = await models.completeSimple(
			model,
			{
				messages: [
					{
						role: "user",
						content: "Reply with OK.",
						timestamp: Date.now(),
					},
				],
			},
			{
				maxTokens: 16,
				signal: AbortSignal.timeout(10_000),
			},
		);
		const latencyMs = Date.now() - startedAt;
		if (response.stopReason === "error" || response.errorMessage) {
			return {
				providerId: model.provider,
				modelId: model.id,
				ok: false,
				latencyMs,
				error: response.errorMessage || "Provider returned an error response",
			};
		}
		return {
			providerId: model.provider,
			modelId: model.id,
			ok: true,
			latencyMs,
		};
	} catch (error) {
		return {
			providerId: model.provider,
			modelId: model.id,
			ok: false,
			latencyMs: Date.now() - startedAt,
			error: error instanceof Error ? error.message : String(error),
		};
	}
}
