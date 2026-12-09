import { describe, expect, it } from "bun:test";
import { toolDisplayName, workingPhrase } from "./working-status";

describe("workingPhrase", () => {
	it("cycles waiting phrases when idle-busy", () => {
		const a = workingPhrase(0);
		const b = workingPhrase(1);
		expect(a).toContain("…");
		expect(b).toContain("…");
		expect(a).not.toBe(b);
	});

	it("prefers tool phrases when tools have run", () => {
		expect(
			workingPhrase(0, { toolCallCount: 2, lastToolName: "web.fetch" }),
		).toMatch(/tools|Digging|Checking/i);
		expect(workingPhrase(1, { toolCallCount: 1 })).toMatch(
			/tools|Digging|Checking/i,
		);
	});

	it("uses streaming phrases when text is flowing", () => {
		expect(workingPhrase(0, { hasStream: true })).toMatch(
			/Writing|Drafting|Almost|Putting/i,
		);
	});
});

describe("toolDisplayName", () => {
	it("maps known tool names to user-facing labels", () => {
		expect(toolDisplayName("web.search")).toEqual({
			label: "Web search",
			isCode: false,
		});
		expect(toolDisplayName("bash")).toEqual({
			label: "Shell",
			isCode: false,
		});
	});

	it("preserves unknown tool names as code identifiers", () => {
		expect(toolDisplayName("custom_tool")).toEqual({
			label: "custom_tool",
			isCode: true,
		});
	});
});
