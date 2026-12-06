import { describe, expect, it } from "bun:test";
import {
	defaultRouteForRole,
	isRouteAllowedForRole,
	normalizePathname,
	normalizePersonaRole,
} from "./persona-routing";

describe("persona-routing", () => {
	it("normalizes roles and maps each persona to its debug-shell home", () => {
		expect(normalizePersonaRole("super-admin")).toBe("super-admin");
		expect(normalizePersonaRole("account-admin")).toBe("account-admin");
		expect(normalizePersonaRole("user")).toBe("user");
		expect(normalizePersonaRole(undefined)).toBe("user");
		expect(defaultRouteForRole("super-admin")).toBe("/system");
		expect(defaultRouteForRole("account-admin")).toBe("/admin");
		expect(defaultRouteForRole("user")).toBe("/bots");
	});

	it("normalizes browser mount paths without collapsing account-admin routes", () => {
		expect(normalizePathname("/bots")).toBe("/bots");
		expect(normalizePathname("/admin/bots")).toBe("/bots");
		expect(normalizePathname("/admin/system/tenants")).toBe("/system/tenants");
		expect(normalizePathname("/admin")).toBe("/admin");
		expect(normalizePathname("/admin/members")).toBe("/admin/members");
		expect(normalizePathname("/admin/admin")).toBe("/admin");
		expect(normalizePathname("/admin/admin/providers")).toBe(
			"/admin/providers",
		);
		expect(normalizePathname("/app/bots")).toBe("/bots");
	});

	it("gates routes by persona inside the /admin debug shell", () => {
		expect(isRouteAllowedForRole("/bots", "user")).toBe(true);
		expect(isRouteAllowedForRole("/bot/scribe", "user")).toBe(true);
		expect(isRouteAllowedForRole("/admin/bots", "user")).toBe(true);
		expect(isRouteAllowedForRole("/schedules", "user")).toBe(true);
		expect(isRouteAllowedForRole("/system", "user")).toBe(false);
		expect(isRouteAllowedForRole("/admin", "user")).toBe(false);
		expect(isRouteAllowedForRole("/admin/members", "user")).toBe(false);

		expect(isRouteAllowedForRole("/admin", "account-admin")).toBe(true);
		expect(isRouteAllowedForRole("/admin/members", "account-admin")).toBe(true);
		expect(isRouteAllowedForRole("/admin/admin", "account-admin")).toBe(true);
		expect(
			isRouteAllowedForRole("/admin/admin/providers", "account-admin"),
		).toBe(true);
		expect(isRouteAllowedForRole("/bots", "account-admin")).toBe(false);
		expect(isRouteAllowedForRole("/system", "account-admin")).toBe(false);

		expect(isRouteAllowedForRole("/system", "super-admin")).toBe(true);
		expect(
			isRouteAllowedForRole("/system/tenants/acc_123", "super-admin"),
		).toBe(true);
		expect(isRouteAllowedForRole("/admin/system", "super-admin")).toBe(true);
		expect(isRouteAllowedForRole("/admin/system/tenants", "super-admin")).toBe(
			true,
		);
		expect(isRouteAllowedForRole("/bots", "super-admin")).toBe(false);
		expect(isRouteAllowedForRole("/admin/members", "super-admin")).toBe(false);
	});
});
