import { describe, expect, it } from "bun:test";
import {
	attachUserDate,
	clearIdentityClock,
	dayLine,
	identityNow,
	installIdentityClock,
	stripUserDate,
} from "../../src/extensions/identity.js";

const MONDAY = new Date("2026-11-30T15:00:00.000Z");
const MONDAY_LINE = "Today is 2026-11-30 (Monday), time zone UTC.";

describe("dayLine", () => {
	it("names the calendar day, weekday, and time zone", () => {
		expect(dayLine("UTC", MONDAY)).toBe(MONDAY_LINE);
		expect(
			dayLine("America/New_York", new Date("2026-11-30T03:30:00.000Z")),
		).toBe("Today is 2026-11-29 (Sunday), time zone America/New_York.");
	});

	it("stays byte-identical within one local day and changes after midnight", () => {
		const morning = dayLine("UTC", new Date("2026-11-30T00:30:00.000Z"));
		const evening = dayLine("UTC", new Date("2026-11-30T23:30:00.000Z"));
		const next = dayLine("UTC", new Date("2026-12-01T00:30:00.000Z"));
		expect(evening).toBe(morning);
		expect(next).not.toBe(morning);
		expect(next).toBe("Today is 2026-12-01 (Tuesday), time zone UTC.");
	});
});

describe("attachUserDate and stripUserDate", () => {
	it("round-trips a day line in front of the original text", () => {
		const line = dayLine("UTC", MONDAY);
		const text = attachUserDate("Hello", line);
		expect(text).toBe(`<date>\n${MONDAY_LINE}\n</date>\nHello`);
		expect(stripUserDate(text)).toBe("Hello");
	});

	it("keeps multiline user text, including a lookalike tag in the body", () => {
		const body = "line one\nline two\n<date>\nnot our tag\n</date>";
		expect(stripUserDate(attachUserDate(body, MONDAY_LINE))).toBe(body);
	});

	it("leaves text with no tag unchanged", () => {
		expect(stripUserDate("Hello")).toBe("Hello");
		expect(stripUserDate("")).toBe("");
	});

	it("does not strip similar text that is not the tag", () => {
		const samples = [
			MONDAY_LINE,
			`<date>${MONDAY_LINE}</date>\nHello`,
			`<date>\n${MONDAY_LINE}\n</date>Hello`,
			`Hello\n<date>\n${MONDAY_LINE}\n</date>\n`,
			`<date>\nTomorrow is 2026-11-30 (Monday), time zone UTC.\n</date>\nHello`,
			`<Date>\n${MONDAY_LINE}\n</Date>\nHello`,
		];
		for (const sample of samples) {
			expect(stripUserDate(sample)).toBe(sample);
		}
	});
});

describe("identityNow", () => {
	it("uses the installed clock and otherwise the current time", () => {
		const frozen = new Date("2026-11-30T12:00:00.000Z");
		installIdentityClock(() => frozen);
		try {
			expect(identityNow()).toBe(frozen);
			expect(dayLine("UTC", identityNow())).toBe(MONDAY_LINE);
		} finally {
			clearIdentityClock();
		}
		const now = identityNow();
		expect(now).not.toBe(frozen);
		expect(Math.abs(now.getTime() - Date.now())).toBeLessThan(5_000);
	});
});
