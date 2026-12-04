import { describe, expect, it } from "bun:test";
import {
	closeUnclosedFences,
	markdownUrlTransform,
	parseIconName,
	safeHref,
	safeImageSrc,
	toKebabIconName,
} from "./markdown";

describe("safeHref", () => {
	it("allows http, https, mailto, and rooted paths", () => {
		expect(safeHref("https://example.com")).toBe("https://example.com");
		expect(safeHref("http://example.com")).toBe("http://example.com");
		expect(safeHref("mailto:a@b.com")).toBe("mailto:a@b.com");
		expect(safeHref("/docs/soul")).toBe("/docs/soul");
	});

	it("drops javascript and protocol-relative URLs", () => {
		expect(safeHref("javascript:alert(1)")).toBeUndefined();
		expect(safeHref("//evil.example")).toBeUndefined();
		expect(safeHref("data:text/html,hi")).toBeUndefined();
	});
});

describe("safeImageSrc", () => {
	it("allows https and data:image payloads", () => {
		expect(safeImageSrc("https://cdn.example/a.png")).toBe(
			"https://cdn.example/a.png",
		);
		expect(safeImageSrc("data:image/png;base64,abc")).toBe(
			"data:image/png;base64,abc",
		);
		expect(safeImageSrc("data:image/svg+xml,<svg></svg>")).toBe(
			"data:image/svg+xml,<svg></svg>",
		);
	});

	it("rejects non-image data URLs and javascript", () => {
		expect(safeImageSrc("data:text/html,hi")).toBeUndefined();
		expect(safeImageSrc("javascript:alert(1)")).toBeUndefined();
	});
});

describe("parseIconName / toKebabIconName", () => {
	it("parses icon: and lucide: URLs into kebab-case names", () => {
		expect(parseIconName("icon:check")).toBe("check");
		expect(parseIconName("lucide:CheckCircle")).toBe("check-circle");
		expect(parseIconName("icon:arrow_left")).toBe("arrow-left");
		expect(parseIconName("https://example.com/x.png")).toBeUndefined();
	});

	it("normalizes PascalCase and snake_case", () => {
		expect(toKebabIconName("CheckCircle2")).toBe("check-circle2");
		expect(toKebabIconName("arrow_left")).toBe("arrow-left");
	});
});

describe("markdownUrlTransform", () => {
	it("keeps icon URLs and safe image/link URLs", () => {
		expect(markdownUrlTransform("icon:sparkles")).toBe("icon:sparkles");
		expect(markdownUrlTransform("https://x.test/a.png")).toBe(
			"https://x.test/a.png",
		);
		expect(markdownUrlTransform("javascript:alert(1)")).toBe("");
	});
});

describe("closeUnclosedFences", () => {
	it("leaves balanced fences unchanged", () => {
		const src = "```ts\nconst x = 1;\n```";
		expect(closeUnclosedFences(src)).toBe(src);
	});

	it("closes a trailing open fence for streaming", () => {
		expect(closeUnclosedFences("```ts\nconst x = 1;")).toBe(
			"```ts\nconst x = 1;\n```\n",
		);
	});
});
