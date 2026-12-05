import { describe, expect, it } from "bun:test";
import {
	APP_VERSION_PATH,
	isRemoteBuildNewer,
	parseAppVersionPayload,
} from "./app-version";

describe("parseAppVersionPayload", () => {
	it("requires a non-empty buildId", () => {
		expect(parseAppVersionPayload(null)).toBeNull();
		expect(parseAppVersionPayload({})).toBeNull();
		expect(parseAppVersionPayload({ buildId: "  " })).toBeNull();
		expect(parseAppVersionPayload({ buildId: "abc" })).toEqual({
			version: "0.0.0",
			buildId: "abc",
			builtAt: "",
		});
		expect(
			parseAppVersionPayload({
				version: "1.2.3",
				buildId: "deadbeef-20260101",
				builtAt: "2026-01-01T00:00:00.000Z",
			}),
		).toEqual({
			version: "1.2.3",
			buildId: "deadbeef-20260101",
			builtAt: "2026-01-01T00:00:00.000Z",
		});
	});
});

describe("isRemoteBuildNewer", () => {
	it("treats any differing buildId as an update", () => {
		expect(
			isRemoteBuildNewer(
				{ version: "0.1.0", buildId: "a", builtAt: "" },
				{ version: "0.1.0", buildId: "b", builtAt: "" },
			),
		).toBe(true);
		expect(
			isRemoteBuildNewer(
				{ version: "0.1.0", buildId: "a", builtAt: "" },
				{ version: "9.9.9", buildId: "a", builtAt: "later" },
			),
		).toBe(false);
	});
});

describe("APP_VERSION_PATH", () => {
	it("is the public no-auth static path under /app", () => {
		expect(APP_VERSION_PATH).toBe("/app/version.json");
	});
});
