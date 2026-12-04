import { describe, expect, it } from "bun:test";
import { buildLoginRedirectUrl } from "./session";

describe("buildLoginRedirectUrl", () => {
	it("returns bare /login from /app roots", () => {
		expect(buildLoginRedirectUrl("/app", "")).toBe("/login");
		expect(buildLoginRedirectUrl("/app/", "")).toBe("/login");
	});

	it("encodes deep /app links as next", () => {
		expect(buildLoginRedirectUrl("/app/bots/atlas", "")).toBe(
			"/login?next=%2Fapp%2Fbots%2Fatlas",
		);
		expect(buildLoginRedirectUrl("/app/bots/atlas", "?view=1")).toBe(
			"/login?next=%2Fapp%2Fbots%2Fatlas%3Fview%3D1",
		);
	});

	it("falls back to /login for non-app paths", () => {
		expect(buildLoginRedirectUrl("/admin", "")).toBe("/login");
		expect(buildLoginRedirectUrl("/other", "?x=1")).toBe("/login");
	});
});
