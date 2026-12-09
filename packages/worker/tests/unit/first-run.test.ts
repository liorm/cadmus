import { describe, expect, it } from "vitest";
import {
	buildFirstRunFocusOptions,
	buildFirstRunGreeting,
	buildFirstRunPrompt,
	isFirstRunPrompt,
	parseBoolEnvFlag,
	parseFirstRunFocusPayload,
	shouldRunFirstRunBootstrap,
} from "../../src/first-run.js";

describe("first-run helpers", () => {
	it("detects the bootstrap marker after a time prefix", () => {
		expect(isFirstRunPrompt("[FIRST_RUN]\nhello")).toBe(true);
		expect(
			isFirstRunPrompt(
				"<time>\n2026-12-09T10:00:00+00:00 (Tuesday), time zone UTC\n</time>\n[FIRST_RUN]\nhello",
			),
		).toBe(true);
		expect(isFirstRunPrompt("Hello")).toBe(false);
	});

	it("defaults focus options for empty soul", () => {
		const focus = buildFirstRunFocusOptions("");
		expect(focus.type).toBe("single");
		expect(focus.options).toHaveLength(3);
		expect(focus.options.map((o) => o.id)).toEqual([
			"organize",
			"thinking",
			"project",
		]);
	});

	it("tailors options for coding souls", () => {
		const focus = buildFirstRunFocusOptions(
			"You are a senior software engineer who loves debugging code.",
		);
		expect(focus.options.map((o) => o.id)).toEqual([
			"build",
			"debug",
			"learn-code",
		]);
	});

	it("embeds greeting and options for faux/echo", () => {
		const soul =
			"You are a scheduler who loves reminders and calendar routines.";
		const prompt = buildFirstRunPrompt(soul, "Ada");
		expect(prompt.startsWith("[FIRST_RUN]")).toBe(true);
		const payload = parseFirstRunFocusPayload(prompt);
		expect(payload?.greeting).toBe(
			"Hi — I'm Ada. Nice to meet you — what would you like me to focus on?",
		);
		expect(payload?.question).toBe("What would you like me to focus on?");
		// Soul addresses the bot; never leak that second-person voice to the human.
		expect(payload?.greeting.toLowerCase()).not.toContain("you are a");
		expect(payload?.question.toLowerCase()).not.toContain("you are a");
		expect(payload?.options).toHaveLength(3);
		expect(payload?.options.map((o) => o.id)).toEqual([
			"reminders",
			"routines",
			"planning",
		]);
		expect(buildFirstRunGreeting("Ada", soul)).not.toMatch(/you are a/i);
	});

	it("honors firstRun override and CADMUS_BOT_FIRST_RUN", () => {
		expect(parseBoolEnvFlag("0")).toBe(false);
		expect(parseBoolEnvFlag("true")).toBe(true);
		expect(shouldRunFirstRunBootstrap(undefined, undefined)).toBe(true);
		expect(shouldRunFirstRunBootstrap(undefined, "0")).toBe(false);
		expect(shouldRunFirstRunBootstrap(true, "0")).toBe(true);
		expect(shouldRunFirstRunBootstrap(false, undefined)).toBe(false);
	});
});
