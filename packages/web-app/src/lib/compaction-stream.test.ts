import { describe, expect, it } from "bun:test";
import type { TranscriptMessageView } from "@cadmus/contract/types";
import { countTurnsSincePreviousBoundary } from "./compaction-stream";

describe("compaction-stream", () => {
	it("counts turns summarized before each compaction/reset boundary", () => {
		const msgs: TranscriptMessageView[] = [
			{
				id: 1,
				role: "user",
				text: "u1",
				visibleToUser: true,
				visibleToModel: false,
			},
			{
				id: 2,
				role: "assistant",
				text: "a1",
				visibleToUser: true,
				visibleToModel: false,
			},
			{
				id: 3,
				role: "user",
				text: "u2",
				visibleToUser: true,
				visibleToModel: false,
			},
			{
				id: 4,
				role: "compaction",
				text: "Summary",
				visibleToUser: true,
				visibleToModel: true,
			},
			{
				id: 5,
				role: "user",
				text: "u3",
				visibleToUser: true,
				visibleToModel: true,
			},
			{
				id: 6,
				role: "compaction",
				text: "Summary 2",
				visibleToUser: true,
				visibleToModel: true,
			},
		];
		expect(countTurnsSincePreviousBoundary(msgs, 3)).toBe(2);
		expect(countTurnsSincePreviousBoundary(msgs, 5)).toBe(1);
	});
});
