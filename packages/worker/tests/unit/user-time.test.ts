import { describe, expect, it } from "bun:test";
import {
	attachUserTime,
	clearIdentityClock,
	identityNow,
	installIdentityClock,
	numericUtcOffset,
	resolveTurnTimezone,
	stripUserTime,
	timeLine,
} from "../../src/extensions/identity.js";

const MONDAY = new Date("2026-11-30T15:00:00.000Z");
const UTC_LINE = "2026-11-30T15:00:00+00:00 (Monday), time zone UTC";
const JERUSALEM_LINE =
	"2026-11-30T07:43:12+02:00 (Monday), time zone Asia/Jerusalem";
const LEGACY_DATE =
	"<date>\nToday is 2026-11-30 (Monday), time zone UTC.\n</date>\n";

describe("timeLine", () => {
	it("prints local wall time, a numeric offset, the weekday, and the zone", () => {
		expect(timeLine("UTC", MONDAY)).toBe(UTC_LINE);
		expect(timeLine("UTC", MONDAY)).not.toContain("Z");
		expect(
			timeLine("Asia/Jerusalem", new Date("2026-11-30T05:43:12.000Z")),
		).toBe(JERUSALEM_LINE);
		expect(
			timeLine("America/New_York", new Date("2026-11-30T05:43:12.000Z")),
		).toBe("2026-11-30T00:43:12-05:00 (Monday), time zone America/New_York");
		expect(
			timeLine("America/New_York", new Date("2026-07-01T16:00:00.000Z")),
		).toBe("2026-07-01T12:00:00-04:00 (Wednesday), time zone America/New_York");
		expect(timeLine("Asia/Kolkata", new Date("2026-11-30T05:43:12.000Z"))).toBe(
			"2026-11-30T11:13:12+05:30 (Monday), time zone Asia/Kolkata",
		);
	});

	it("is byte-identical for one instant and changes after a second or midnight", () => {
		const line = timeLine("UTC", MONDAY);
		expect(timeLine("UTC", new Date(MONDAY.getTime()))).toBe(line);
		expect(timeLine("Asia/Jerusalem", MONDAY)).toBe(
			timeLine("Asia/Jerusalem", new Date(MONDAY.getTime())),
		);
		expect(timeLine("UTC", new Date("2026-11-30T15:00:01.000Z"))).not.toBe(
			line,
		);
		const beforeMidnight = timeLine(
			"UTC",
			new Date("2026-11-30T23:59:59.000Z"),
		);
		const midnight = timeLine("UTC", new Date("2026-12-01T00:00:00.000Z"));
		expect(midnight).not.toBe(beforeMidnight);
		expect(beforeMidnight).toBe(
			"2026-11-30T23:59:59+00:00 (Monday), time zone UTC",
		);
		expect(midnight).toBe("2026-12-01T00:00:00+00:00 (Tuesday), time zone UTC");
	});
});

describe("numericUtcOffset", () => {
	it("normalizes engine offset names to ±HH:MM", () => {
		expect(numericUtcOffset("UTC")).toBe("+00:00");
		expect(numericUtcOffset("GMT")).toBe("+00:00");
		expect(numericUtcOffset("GMT+0")).toBe("+00:00");
		expect(numericUtcOffset("GMT+00:00")).toBe("+00:00");
		expect(numericUtcOffset("GMT+2")).toBe("+02:00");
		expect(numericUtcOffset("GMT+02:00")).toBe("+02:00");
		expect(numericUtcOffset("GMT-5")).toBe("-05:00");
		expect(numericUtcOffset("GMT-05:00")).toBe("-05:00");
		expect(numericUtcOffset("GMT+5:30")).toBe("+05:30");
	});
});

describe("resolveTurnTimezone", () => {
	it("prefers the bot, then the family, then UTC", () => {
		expect(resolveTurnTimezone("Asia/Jerusalem", "UTC")).toBe("Asia/Jerusalem");
		expect(resolveTurnTimezone("  Asia/Jerusalem  ", "America/New_York")).toBe(
			"Asia/Jerusalem",
		);
		expect(resolveTurnTimezone(undefined, "America/New_York")).toBe(
			"America/New_York",
		);
		expect(resolveTurnTimezone(null, "America/New_York")).toBe(
			"America/New_York",
		);
		expect(resolveTurnTimezone("", "America/New_York")).toBe(
			"America/New_York",
		);
		expect(resolveTurnTimezone("   ", "America/New_York")).toBe(
			"America/New_York",
		);
		expect(resolveTurnTimezone(undefined, undefined)).toBe("UTC");
		expect(resolveTurnTimezone(null, null)).toBe("UTC");
		expect(resolveTurnTimezone("", "  ")).toBe("UTC");
		expect(resolveTurnTimezone(undefined, "")).toBe("UTC");
	});
});

describe("attachUserTime and stripUserTime", () => {
	it("round-trips a time line in front of the original text", () => {
		const line = timeLine("UTC", MONDAY);
		const text = attachUserTime("Hello", line);
		expect(text).toBe(`<time>\n${UTC_LINE}\n</time>\nHello`);
		expect(stripUserTime(text)).toBe("Hello");
	});

	it("keeps multiline user text, including a lookalike tag in the body", () => {
		const body = "line one\nline two\n<time>\nnot our tag\n</time>";
		expect(stripUserTime(attachUserTime(body, UTC_LINE))).toBe(body);
	});

	it("leaves text with no tag unchanged", () => {
		expect(stripUserTime("Hello")).toBe("Hello");
		expect(stripUserTime("")).toBe("");
	});

	it("does not strip similar text that is not the tag", () => {
		const samples = [
			UTC_LINE,
			`<time>${UTC_LINE}</time>\nHello`,
			`<time>\n${UTC_LINE}\n</time>Hello`,
			`Hello\n<time>\n${UTC_LINE}\n</time>\n`,
			`<time>\n2026-11-30T15:00:00Z (Monday), time zone UTC\n</time>\nHello`,
			`<Time>\n${UTC_LINE}\n</Time>\nHello`,
			LEGACY_DATE.trimEnd(),
			`<date>\nToday is 2026-11-30 (Monday), time zone UTC.\n</date>Hello`,
			`<date>\nTomorrow is 2026-11-30 (Monday), time zone UTC.\n</date>\nHello`,
		];
		for (const sample of samples) {
			expect(stripUserTime(sample)).toBe(sample);
		}
	});

	it("removes a leading legacy date tag", () => {
		expect(stripUserTime(`${LEGACY_DATE}Hello`)).toBe("Hello");
		const body = "line one\nline two\n<date>\nnot our tag\n</date>";
		expect(stripUserTime(`${LEGACY_DATE}${body}`)).toBe(body);
	});
});

describe("identityNow", () => {
	it("uses the installed clock and otherwise the current time", () => {
		const frozen = new Date("2026-11-30T15:00:00.000Z");
		installIdentityClock(() => frozen);
		try {
			expect(identityNow()).toBe(frozen);
			expect(timeLine("UTC", identityNow())).toBe(UTC_LINE);
		} finally {
			clearIdentityClock();
		}
		const now = identityNow();
		expect(now).not.toBe(frozen);
		expect(Math.abs(now.getTime() - Date.now())).toBeLessThan(5_000);
	});
});
