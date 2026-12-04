import { describe, expect, it } from "bun:test";
import {
	defaultRouteForRole,
	isRouteAllowedForRole,
	normalizePersonaRole,
} from "./persona-routing";

describe("persona-routing", () => {
	it("normalizes roles safely and maps default routes", () => {
		expect(normalizePersonaRole("super-admin")).toBe("super-admin");
		expect(normalizePersonaRole("account-admin")).toBe("account-admin");
		expect(normalizePersonaRole("user")).toBe("user");
		expect(normalizePersonaRole(undefined)).toBe("user");
		expect(defaultRouteForRole("super-admin")).toBe("/system");
		expect(defaultRouteForRole("account-admin")).toBe("/system");
		expect(defaultRouteForRole("user")).toBe("/system");
	});

	it("allows only super-admin /system routes in the ops app", () => {
		expect(isRouteAllowedForRole("/bots", "user")).toBe(false);
		expect(isRouteAllowedForRole("/app/bot/scribe", "user")).toBe(false);
		expect(isRouteAllowedForRole("/admin/bots", "user")).toBe(false);
		expect(isRouteAllowedForRole("/admin", "account-admin")).toBe(false);
		expect(isRouteAllowedForRole("/admin/members", "account-admin")).toBe(
			false,
		);

		expect(isRouteAllowedForRole("/system", "super-admin")).toBe(true);
		expect(
			isRouteAllowedForRole("/system/tenants/acc_123", "super-admin"),
		).toBe(true);
		expect(isRouteAllowedForRole("/admin/system", "super-admin")).toBe(true);
		expect(isRouteAllowedForRole("/admin/system/tenants", "super-admin")).toBe(
			true,
		);
		expect(isRouteAllowedForRole("/bots", "super-admin")).toBe(false);
	});
});
