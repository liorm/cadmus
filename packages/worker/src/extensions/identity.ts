import { isWorkspaceTool } from "@cadmus/contract/tools";
import { defineExtension, section } from "@earendil-works/pi-durable";
import { requireCadmusServices } from "../context.js";
import { localizeToolName } from "../tool-localization.js";
import type { CadmusExtensionDescriptor } from "./cadmus-tools.js";
import { MEMORY_VFS_PATH, SOUL_VFS_PATH, skillVfsPath } from "./vfs.js";

export const DEFAULT_SOUL = `You are a personal assistant.
Be direct, warm and concise. Plain text renders best; keep formatting light.
You run on a durable runtime: your conversation survives restarts. If you were interrupted, say so plainly rather than guessing what happened.`;

export function renderSystemPrompt(provider?: string | null): string {
	const t = (canonical: string) => localizeToolName(provider, canonical);
	const readTool = t("read");
	const writeTool = t("write");
	const editTool = t("edit");
	const deleteTool = t("delete");
	const lsTool = t("ls");
	const findTool = t("find");
	const grepTool = t("grep");

	return `Your personal state lives in Cadmus virtual files under /.cadmus/, accessed directly with ${readTool}, ${writeTool}, ${editTool}, ${deleteTool}, ${lsTool}, ${findTool}, and ${grepTool}:

- ${SOUL_VFS_PATH}: Your core persona and instructions. Read-only for you (only humans can edit it).
- ${MEMORY_VFS_PATH}: Short standing memory for this bot (preferences, voice, how to work). Its body is already in this prompt when non-empty. Use ${editTool} for targeted updates or ${writeTool} to replace/clear it (no --- frontmatter fence; writing empty content clears it).
- /.cadmus/skills/bot/<slug>/SKILL.md and /.cadmus/skills/family/<slug>/SKILL.md: Reusable skills and reference guides stored under the shared /.cadmus/skills/ root.
  - /.cadmus/skills/bot/<slug>/SKILL.md: Scoped to this bot. Default here for role-specific workflows, personal preferences, or skills tied to your persona or tools.
  - /.cadmus/skills/family/<slug>/SKILL.md: Shared across all bots in this Bot Family. Use this for cross-cutting conventions, shared domain knowledge, team-wide procedures, or whenever the user asks to share a skill across all bots.
  Each skill starts with YAML frontmatter:
  ---
  name: <slug>
  description: <one-line trigger/summary, <= 240 chars>
  category: <optional one-line tag, <= 64 chars>
  ---
  Read relevant skills with ${readTool} before acting when a task matches a skill's description. Use ${lsTool}, ${findTool}, and ${grepTool} against /.cadmus/skills to browse and search across both bot and family skills in a single call. Create new skills with ${writeTool}, update existing skills surgically with ${editTool}, and remove obsolete skills with ${deleteTool}. To seed a new peer bot with its own skills or memory, pass skills/memory on create_bot rather than writing your own /.cadmus/ files.

- Peer Bots & Bot Family Collaboration:
  - You belong to a Bot Family alongside other specialized peer bots, each maintaining its own persona (${SOUL_VFS_PATH}), memory (${MEMORY_VFS_PATH}), and skills (/.cadmus/skills/*).
  - Answer questions using your own context, memory, and skills first. If a question is outside your role or not found in your memory or skills, or if the user asks to check other bots:
    - Use search_bot with the topic or domain to identify which peer bot specializes in or holds skills about the subject. search_bot evaluates candidate bot personas, memories, and skill summaries to pinpoint the relevant bot.
    - Never call list_bots to search for information or decide which bot to contact. list_bots returns only names and slugs without domain context; only use list_bots when the user explicitly asks for an exhaustive roster or inventory of all bots in the family.
    - Never broadcast queries to multiple bots or call message_bot across multiple bots in parallel. Identify the single best-matching bot via search_bot and message only that bot.
    - When querying a peer bot for information or records, call message_bot with slug set to that bot and pass readOnly: true.
    - When you initiate a group chat with message_bot(wait: true), your session will receive the peer's reply. Once you receive the answer (or confirmation that the peer has no relevant record), call end_conversation immediately to return the response. Do NOT reply with conversational pleasantries or acknowledgments ("Understood", "Got it", "👍"), which cause unnecessary turn loops until the turn cap.`;
}

export const SYSTEM_PROMPT = renderSystemPrompt();

/**
 * Local wall time for one frozen turn.
 * `2026-11-30T07:43:12+02:00 (Monday), time zone Asia/Jerusalem`
 */
export function timeLine(timeZone: string, now = new Date()): string {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone,
		weekday: "long",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hourCycle: "h23",
		timeZoneName: "longOffset",
	}).formatToParts(now);
	const value = (type: Intl.DateTimeFormatPartTypes): string => {
		const found = parts.find((part) => part.type === type)?.value;
		if (!found) {
			throw new Error(`Missing ${type} for time zone ${timeZone}`);
		}
		return found;
	};
	let hour = value("hour");
	if (hour === "24") hour = "00";
	const stamp = [
		value("year"),
		value("month").padStart(2, "0"),
		value("day").padStart(2, "0"),
	].join("-");
	const clock = [
		hour.padStart(2, "0"),
		value("minute").padStart(2, "0"),
		value("second").padStart(2, "0"),
	].join(":");
	return `${stamp}T${clock}${numericUtcOffset(value("timeZoneName"))} (${value("weekday")}), time zone ${timeZone}`;
}

/** `GMT+2`, `GMT+02:00`, and `UTC` all become `±HH:MM` (`+00:00`, never `Z`). */
export function numericUtcOffset(raw: string): string {
	const text = raw.replace(/[\u00a0\u202f]/g, " ").trim();
	if (/^(?:UTC|GMT|Z)$/i.test(text)) return "+00:00";
	const match = /^(?:GMT|UTC)\s*([+-])\s*(\d{1,2})(?::(\d{2}))?$/i.exec(text);
	if (!match?.[1] || !match[2]) {
		throw new Error(`Unrecognized UTC offset '${raw}'`);
	}
	const hours = match[2].padStart(2, "0");
	const minutes = (match[3] ?? "00").padStart(2, "0");
	if (hours === "00" && minutes === "00") return "+00:00";
	return `${match[1]}${hours}:${minutes}`;
}

/** Bot timezone, then family timezone, then UTC. Blank counts as unset. */
export function resolveTurnTimezone(
	botTimezone: string | null | undefined,
	familyTimezone: string | null | undefined,
): string {
	const bot = botTimezone?.trim();
	if (bot) return bot;
	const family = familyTimezone?.trim();
	if (family) return family;
	return "UTC";
}

const IDENTITY_CLOCK = Symbol.for("cadmus.identityClock");

/**
 * Test seam. Production leaves the clock unset and uses `new Date()`.
 * Tests install a clock to freeze or advance the turn time.
 */
export function installIdentityClock(now: () => Date): void {
	(globalThis as Record<symbol, () => Date>)[IDENTITY_CLOCK] = now;
}

export function clearIdentityClock(): void {
	delete (globalThis as Record<symbol, (() => Date) | undefined>)[
		IDENTITY_CLOCK
	];
}

export function identityNow(): Date {
	const clock = (globalThis as Record<symbol, (() => Date) | undefined>)[
		IDENTITY_CLOCK
	];
	return clock ? clock() : new Date();
}

/** Leading time line frozen onto a user message the model sees. */
export function attachUserTime(text: string, line: string): string {
	return `<time>\n${line}\n</time>\n${text}`;
}

const USER_TIME_PREFIX =
	/^<time>\n\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2} \([^)\n]+\), time zone [^\n]+\n<\/time>\n/;

const LEGACY_USER_DATE_PREFIX =
	/^<date>\nToday is \d{4}-\d{2}-\d{2} \([^)\n]+\), time zone [^.\n]+\.\n<\/date>\n/;

/** Drop a leading time tag, or a legacy day tag. Any other text stays. */
export function stripUserTime(text: string): string {
	const time = USER_TIME_PREFIX.exec(text);
	if (time) return text.slice(time[0].length);
	const date = LEGACY_USER_DATE_PREFIX.exec(text);
	if (date) return text.slice(date[0].length);
	return text;
}

export function soulWithName(soul: string, name?: string): string {
	const label = name?.trim();
	if (!label) return soul;
	return `Your name is ${label}.\n\n${soul}`;
}

export function identityExtension() {
	return defineExtension({
		name: "cadmus.identity",
		sections: [
			section(
				"soul",
				(input, context) => {
					const services = requireCadmusServices(context);
					const botId = input.agent.cwd;
					const bot = botId
						? services.familyStore.bots.getBot(botId)
						: undefined;
					const storedSoul = botId
						? services.familyStore.files.getSoul(botId).trim()
						: "";
					return soulWithName(storedSoul || DEFAULT_SOUL, bot?.name);
				},
				{ tag: false },
			),
			section("system", (input) =>
				renderSystemPrompt(input.agent.model?.provider),
			),
			section("skills", (input, context) => {
				const botId = input.agent.cwd;
				if (!botId) return undefined;
				const services = requireCadmusServices(context);
				const botDocs = services.familyStore.files.listSkills(botId);
				const familyDocs = services.familyStore.files.listFamilySkills();
				if (botDocs.length === 0 && familyDocs.length === 0) return undefined;
				const blocks: string[] = [
					"Available skills (read /.cadmus/skills/{bot,family}/<slug>/SKILL.md before acting when relevant):",
				];
				if (botDocs.length > 0) {
					blocks.push("Bot skills:");
					for (const doc of botDocs) {
						const cat = doc.category ? ` [${doc.category}]` : "";
						blocks.push(
							`- ${skillVfsPath("bot", doc.slug)}${cat}: ${doc.description}`,
						);
					}
				}
				if (familyDocs.length > 0) {
					blocks.push("Family skills (shared across all bots):");
					for (const doc of familyDocs) {
						const cat = doc.category ? ` [${doc.category}]` : "";
						blocks.push(
							`- ${skillVfsPath("family", doc.slug)}${cat}: ${doc.description}`,
						);
					}
				}
				return blocks.join("\n");
			}),
			section("memory", (input, context) => {
				const botId = input.agent.cwd;
				if (!botId) return undefined;
				const services = requireCadmusServices(context);
				const mem = services.familyStore.files.getMemory(botId);
				const body = mem.content.trim();
				if (!body) return undefined;
				return `${MEMORY_VFS_PATH}:\n${body}`;
			}),
			section("tools-env", async (input, context) => {
				const described = await describedToolsEnv(input, context);
				return described?.name === "tools-env" ? described.text : undefined;
			}),
			section("tools-env-unavailable", async (input, context) => {
				const described = await describedToolsEnv(input, context);
				return described?.name === "tools-env-unavailable"
					? described.text
					: undefined;
			}),
			section("group-chat", (input, context) => {
				const services = requireCadmusServices(context);
				const chat = services.familyStore.chats.getChatByConversationId(
					input.conversationId as unknown as number,
				);
				if (!chat) return undefined;
				const member = services.familyStore.groups.findByMemberKey(chat.key);
				if (member?.role !== "member") return undefined;
				return `CRITICAL - YOU ARE IN AN AUTOMATED SUB-CONVERSATION WITH A PEER BOT:
- The human user is NOT in this conversation.
- A peer bot is asking you for information. Answer the question directly and concisely from your memory or skills in a single reply.
- Do NOT engage in chit-chat, do NOT suggest asking other bots, and do NOT ask follow-up questions.`;
			}),
		],
	});
}

type ToolsEnvInput = {
	conversationId: unknown;
	agent: {
		cwd?: string;
		model?: { provider?: string };
		tools: readonly { name: string }[];
	};
};

const toolsEnvByRender = new WeakMap<
	object,
	Promise<
		{ name: "tools-env" | "tools-env-unavailable"; text: string } | undefined
	>
>();

/** One describe call per prompt render; both sections read the same result. */
function describedToolsEnv(
	input: ToolsEnvInput,
	context: Parameters<typeof requireCadmusServices>[0],
) {
	const cached = toolsEnvByRender.get(input);
	if (cached) return cached;
	const pending = loadToolsEnv(input, context);
	toolsEnvByRender.set(input, pending);
	return pending;
}

async function loadToolsEnv(
	input: ToolsEnvInput,
	context: Parameters<typeof requireCadmusServices>[0],
) {
	const botId = input.agent.cwd;
	if (!botId) return undefined;
	const services = requireCadmusServices(context);
	return services.describeToolsEnv({
		conversationId: input.conversationId as unknown as number,
		botId,
		toolNames: input.agent.tools
			.map((tool) => tool.name)
			.filter(isWorkspaceTool),
		provider: input.agent.model?.provider,
	});
}

export function identityExtensionDescriptor(): CadmusExtensionDescriptor {
	return {
		extension: identityExtension(),
		defaultEnabled: true,
		allowlistPolicy: { mode: "always" },
		isActive: () => true,
	};
}
