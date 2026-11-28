import { describe, expect, it } from "bun:test";
import { formatUserAgent } from "./format-ua.ts";

describe("formatUserAgent", () => {
	it("returns Unknown device for empty or missing input", () => {
		expect(formatUserAgent()).toBe("Unknown device");
		expect(formatUserAgent(null)).toBe("Unknown device");
		expect(formatUserAgent("")).toBe("Unknown device");
		expect(formatUserAgent("   ")).toBe("Unknown device");
	});

	it("parses HeadlessChrome before Chrome", () => {
		expect(
			formatUserAgent(
				"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/124.0.0.0 Safari/537.36",
			),
		).toBe("Headless Chrome · Linux");
	});

	it("parses Chrome and Chromium", () => {
		expect(
			formatUserAgent(
				"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
			),
		).toBe("Chrome · macOS");
		expect(
			formatUserAgent(
				"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chromium/120.0.0.0 Safari/537.36",
			),
		).toBe("Chrome · Linux");
	});

	it("parses Edge without matching Chrome", () => {
		expect(
			formatUserAgent(
				"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0",
			),
		).toBe("Edge · Windows");
		expect(
			formatUserAgent(
				"Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 EdgiOS/124.2478.50 Mobile/15E148 Safari/605.1.15",
			),
		).toBe("Edge · iOS");
	});

	it("parses Firefox", () => {
		expect(
			formatUserAgent(
				"Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0",
			),
		).toBe("Firefox · Linux");
	});

	it("parses Safari on macOS and iOS without matching Chrome", () => {
		expect(
			formatUserAgent(
				"Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4.1 Safari/605.1.15",
			),
		).toBe("Safari · macOS");
		expect(
			formatUserAgent(
				"Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
			),
		).toBe("Safari · iOS");
	});

	it("parses Android before Linux", () => {
		expect(
			formatUserAgent(
				"Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
			),
		).toBe("Chrome · Android");
	});

	it("preserves curl version", () => {
		expect(formatUserAgent("curl/8.5.0")).toBe("curl/8.5.0");
	});

	it("parses Cadmus CLI, bun, and node", () => {
		expect(formatUserAgent("cadmus-cli/0.1.0 (linux x64; devbox)")).toBe(
			"Cadmus CLI · Linux",
		);
		expect(formatUserAgent("Cadmus CLI/1.0 (darwin arm64)")).toBe(
			"Cadmus CLI · macOS",
		);
		expect(formatUserAgent("Bun/1.2.0")).toBe("Bun");
		expect(formatUserAgent("node-fetch/3.0")).toBe("Node.js");
	});

	it("falls back to raw or truncated string when unrecognized", () => {
		expect(formatUserAgent("CustomClient/1.0")).toBe("CustomClient/1.0");
		const longUa =
			"SomeVeryLongUnrecognizedAgentString/1.0.0 (Build 1234567890; Extra Metadata)";
		const formatted = formatUserAgent(longUa);
		expect(formatted.endsWith("…")).toBe(true);
		expect(formatted.length).toBe(48);
	});
});
