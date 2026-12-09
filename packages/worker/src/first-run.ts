import type {
	AskQuestionArgs,
	AskQuestionOption,
} from "@cadmus/contract/tools";
import { stripUserTime } from "./extensions/identity.js";

/** User-message marker for the one-shot create-time bootstrap turn. */
export const FIRST_RUN_MARKER = "[FIRST_RUN]";

const FOCUS_OPTIONS_OPEN = "[[focus_options]]";
const FOCUS_OPTIONS_CLOSE = "[[/focus_options]]";

export function firstRunRequestId(botId: string): string {
	return `first-run:${botId}`;
}

export function firstRunScheduleId(chatKey: string): string {
	return `first-run:${chatKey}`;
}

/** True when the (time-stripped) user text is the create-time bootstrap prompt. */
export function isFirstRunPrompt(text: string): boolean {
	const body = stripUserTime(text).trimStart();
	return body.startsWith(FIRST_RUN_MARKER);
}

export function parseBoolEnvFlag(raw: string | undefined): boolean | undefined {
	if (raw === undefined) return undefined;
	const trimmed = raw.trim().toLowerCase();
	if (trimmed === "") return undefined;
	if (
		trimmed === "0" ||
		trimmed === "false" ||
		trimmed === "off" ||
		trimmed === "no"
	) {
		return false;
	}
	if (
		trimmed === "1" ||
		trimmed === "true" ||
		trimmed === "on" ||
		trimmed === "yes"
	) {
		return true;
	}
	return undefined;
}

/**
 * Whether create should kick off the first-run greeting.
 * Explicit `override` wins; otherwise `CADMUS_BOT_FIRST_RUN` (default on).
 */
export function shouldRunFirstRunBootstrap(
	override: boolean | undefined,
	envRaw: string | undefined,
): boolean {
	if (override !== undefined) return override;
	const fromEnv = parseBoolEnvFlag(envRaw);
	return fromEnv !== false;
}

const DEFAULT_OPTIONS: AskQuestionOption[] = [
	{
		id: "organize",
		label: "Help me get organized",
		description: "Tasks, reminders, and keeping track of what matters.",
	},
	{
		id: "thinking",
		label: "Be my thinking partner",
		description: "Brainstorm, reason through decisions, and challenge ideas.",
	},
	{
		id: "project",
		label: "Focus on a specific project",
		description: "Dive into one project or domain and stay oriented there.",
	},
];

function codingOptions(): AskQuestionOption[] {
	return [
		{
			id: "build",
			label: "Build or ship code",
			description: "Implement features, fix bugs, and review changes.",
		},
		{
			id: "debug",
			label: "Debug and troubleshoot",
			description: "Hunt failures, read logs, and stabilize the system.",
		},
		{
			id: "learn-code",
			label: "Explain and teach code",
			description: "Walk through designs, APIs, and how things work.",
		},
	];
}

function researchOptions(): AskQuestionOption[] {
	return [
		{
			id: "research",
			label: "Research topics deeply",
			description: "Gather sources, summarize findings, and keep notes.",
		},
		{
			id: "monitor",
			label: "Monitor news and signals",
			description: "Watch for updates and surface what matters.",
		},
		{
			id: "brief",
			label: "Write briefings",
			description: "Turn raw material into clear, usable summaries.",
		},
	];
}

function scheduleOptions(): AskQuestionOption[] {
	return [
		{
			id: "reminders",
			label: "Reminders and follow-ups",
			description: "Nudge me on time-sensitive commitments.",
		},
		{
			id: "routines",
			label: "Daily or weekly routines",
			description: "Keep recurring check-ins and habits on track.",
		},
		{
			id: "planning",
			label: "Plan my calendar",
			description: "Help prioritize what to do next.",
		},
	];
}

/**
 * Pick three focus options tailored to the bot soul (deterministic heuristics).
 * Empty / default souls get the general assistant trio.
 */
export function buildFirstRunFocusOptions(
	soul: string,
	_botName?: string,
): AskQuestionArgs {
	const text = soul.trim().toLowerCase();
	void _botName;
	// Speak to the human ("you" / "me"), never paste soul lines like "You are…".
	const question = "What would you like me to focus on?";

	let options = DEFAULT_OPTIONS;
	if (
		/\b(code|coding|software|engineer|developer|program|debug|api|repo)\b/.test(
			text,
		)
	) {
		options = codingOptions();
	} else if (
		/\b(research|search|investigat|analy[sz]e|news|brief|osint)\b/.test(text)
	) {
		options = researchOptions();
	} else if (
		/\b(schedul|remind|calendar|agenda|routine|habit|deadline)\b/.test(text)
	) {
		options = scheduleOptions();
	}

	return {
		question,
		type: "single",
		options: options.slice(0, 3),
	};
}

/**
 * User-facing greeting. Never quote SOUL.md — that file addresses the bot
 * ("You are a …"), which reads as if the human were the bot.
 */
export function buildFirstRunGreeting(botName: string, _soul?: string): string {
	const name = botName.trim() || "your assistant";
	void _soul;
	return `Hi — I'm ${name}. Nice to meet you — what would you like me to focus on?`;
}

export type FirstRunFocusPayload = AskQuestionArgs & { greeting: string };

/**
 * Bootstrap user prompt. Hidden from the user transcript; faux/echo parses the
 * embedded focus_options block so the ask_question call is deterministic.
 */
export function buildFirstRunPrompt(soul: string, botName: string): string {
	const focus = buildFirstRunFocusOptions(soul, botName);
	const greeting = buildFirstRunGreeting(botName, soul);
	const payload: FirstRunFocusPayload = { ...focus, greeting };
	return [
		FIRST_RUN_MARKER,
		"This is your first turn with a new human.",
		"Speak to them as the human user (you/your). Refer to yourself as I/me.",
		'Your soul shapes tone and options only — never paste or paraphrase soul lines such as "You are a …" at the user.',
		`Greet them warmly in one or two short sentences (similar to: ${JSON.stringify(greeting)}).`,
		'Then call ask_question exactly once with type "single", a clear focus question addressed to the human (e.g. "What would you like me to focus on?"), and exactly 3 options tailored to your soul.',
		"Prefer the embedded focus_options below unless your soul clearly calls for a better trio.",
		"The UI also offers a free-text other answer — do not add an Other option yourself.",
		"After they answer, acknowledge the choice briefly and record it in /.cadmus/MEMORY.md if useful.",
		FOCUS_OPTIONS_OPEN,
		JSON.stringify(payload),
		FOCUS_OPTIONS_CLOSE,
	].join("\n");
}

/** Extract the embedded focus_options JSON from a first-run prompt. */
export function parseFirstRunFocusPayload(
	userText: string,
): FirstRunFocusPayload | null {
	const body = stripUserTime(userText);
	const start = body.indexOf(FOCUS_OPTIONS_OPEN);
	const end = body.indexOf(FOCUS_OPTIONS_CLOSE);
	if (start < 0 || end < 0 || end <= start) return null;
	const json = body.slice(start + FOCUS_OPTIONS_OPEN.length, end).trim();
	try {
		const parsed = JSON.parse(json) as FirstRunFocusPayload;
		if (
			!parsed ||
			typeof parsed.question !== "string" ||
			typeof parsed.greeting !== "string" ||
			(parsed.type !== "single" && parsed.type !== "multiple") ||
			!Array.isArray(parsed.options) ||
			parsed.options.length !== 3
		) {
			return null;
		}
		return parsed;
	} catch {
		return null;
	}
}

/** @deprecated Prefer parseFirstRunFocusPayload */
export function parseFirstRunFocusArgs(
	userText: string,
): AskQuestionArgs | null {
	const payload = parseFirstRunFocusPayload(userText);
	if (!payload) return null;
	return {
		question: payload.question,
		type: payload.type,
		options: payload.options,
	};
}
