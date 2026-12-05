import { describe, expect, it } from "bun:test";
import { buildLoginRedirectUrl } from "./session";

describe("buildLoginRedirectUrl", () => {
	it("keeps /app root clean, preserves /admin next, and encodes deep links", () => {
		expect(buildLoginRedirectUrl("/app", "")).toBe("/login");
		expect(buildLoginRedirectUrl("/app/", "")).toBe("/login");
		expect(buildLoginRedirectUrl("/admin", "")).toBe("/login?next=%2Fadmin");
		expect(buildLoginRedirectUrl("/admin/", "")).toBe(
			"/login?next=%2Fadmin%2F",
		);
		expect(buildLoginRedirectUrl("/app/chat/abc", "?view=raw")).toBe(
			"/login?next=%2Fapp%2Fchat%2Fabc%3Fview%3Draw",
		);
		expect(buildLoginRedirectUrl("/admin/system/tenants", "?q=1")).toBe(
			"/login?next=%2Fadmin%2Fsystem%2Ftenants%3Fq%3D1",
		);
		expect(buildLoginRedirectUrl("/app", "?tab=1")).toBe(
			"/login?next=%2Fapp%3Ftab%3D1",
		);
		expect(buildLoginRedirectUrl("/other", "")).toBe("/login");
	});
});
