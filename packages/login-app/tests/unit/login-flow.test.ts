import { describe, expect, it } from "bun:test";
import {
	authErrorMessage,
	buildGoogleStartUrl,
	hatChoices,
	resolveLoginStage,
	resolvePostLoginDestination,
	sanitizeNextPath,
} from "../../src/lib/login-flow";

describe("sanitizeNextPath", () => {
	it("accepts /app and /admin paths with search and hash", () => {
		expect(sanitizeNextPath("/app")).toBe("/app");
		expect(sanitizeNextPath("/app/chat/abc?view=raw#bottom")).toBe(
			"/app/chat/abc?view=raw#bottom",
		);
		expect(sanitizeNextPath("/admin")).toBe("/admin");
		expect(sanitizeNextPath("/admin/system/tenants")).toBe(
			"/admin/system/tenants",
		);
	});

	it("rejects open-redirect and non-SPA targets", () => {
		for (const bad of [
			null,
			undefined,
			"",
			"/",
			"/login",
			"/app-evil",
			"/admin-evil",
			"//evil.example/app",
			"https://evil.example/app",
			"javascript:alert(1)",
			"/app\\evil",
		]) {
			expect(sanitizeNextPath(bad), String(bad)).toBe("/app");
		}
	});
});

describe("authErrorMessage", () => {
	it("maps known auth_error codes and falls back cleanly", () => {
		expect(authErrorMessage(null)).toBeNull();
		expect(authErrorMessage("")).toBeNull();
		expect(authErrorMessage("not_invited")).toContain("invited");
		expect(authErrorMessage("rate_limited")).toContain("Too many");
		expect(authErrorMessage("no_matching_role")).toContain("role");
		expect(authErrorMessage("unknown_code")).toContain("Sign-in failed");
	});
});

describe("hatChoices", () => {
	it("sorts by role rank (user -> account-admin -> super-admin) then label", () => {
		const choices = hatChoices([
			{ accountId: "sys", name: "System", roles: ["super-admin"] },
			{ accountId: "b", name: "Beta", roles: ["account-admin", "user"] },
			{ accountId: "a", name: "Alpha", roles: ["user"] },
		]);
		expect(choices.map((c) => `${c.role}@${c.accountName}`)).toEqual([
			"user@Alpha",
			"user@Beta",
			"account-admin@Beta",
			"super-admin@System",
		]);
	});
});

describe("buildGoogleStartUrl", () => {
	it("sends member autoRole for plain default /app login", () => {
		expect(
			buildGoogleStartUrl({
				chooseRole: false,
				deviceCode: null,
				next: "/app",
			}),
		).toBe("/api/auth/login/google/start?autoRole=account-admin&autoRole=user");
	});

	it("sends admin autoRole (any role, prefer super-admin) and returnTo for /admin", () => {
		expect(
			buildGoogleStartUrl({
				chooseRole: false,
				deviceCode: null,
				next: "/admin",
			}),
		).toBe(
			"/api/auth/login/google/start?autoRole=super-admin&autoRole=account-admin&autoRole=user&returnTo=%2Fadmin",
		);
	});

	it("keeps member-only autoRole for /app deep links", () => {
		expect(
			buildGoogleStartUrl({
				chooseRole: false,
				deviceCode: null,
				next: "/app/settings",
			}),
		).toBe(
			"/api/auth/login/google/start?autoRole=account-admin&autoRole=user&returnTo=%2Fapp%2Fsettings",
		);
	});

	it("includes chooseRole=1 and deep /app returnTo when requested", () => {
		expect(
			buildGoogleStartUrl({
				chooseRole: true,
				deviceCode: null,
				next: "/app/settings/security",
			}),
		).toBe(
			"/api/auth/login/google/start?chooseRole=1&returnTo=%2Fapp%2Fsettings%2Fsecurity",
		);
	});

	it("forces returnTo=/login/device when approving a device", () => {
		expect(
			buildGoogleStartUrl({
				chooseRole: true,
				deviceCode: "ABCD-EFGH",
				next: "/app/chat/1",
			}),
		).toBe(
			"/api/auth/login/google/start?chooseRole=1&returnTo=%2Flogin%2Fdevice",
		);
	});
});

describe("resolvePostLoginDestination", () => {
	it("keeps any role on explicit /admin next", () => {
		expect(resolvePostLoginDestination({ next: "/admin", role: "user" })).toBe(
			"/admin/",
		);
		expect(
			resolvePostLoginDestination({
				next: "/admin/system",
				role: "account-admin",
			}),
		).toBe("/admin/system");
		expect(
			resolvePostLoginDestination({
				next: "/admin/",
				role: "super-admin",
			}),
		).toBe("/admin/");
	});

	it("sends super-admin from bare /app to /admin, leaves members on /app", () => {
		expect(
			resolvePostLoginDestination({ next: "/app", role: "super-admin" }),
		).toBe("/admin/");
		expect(resolvePostLoginDestination({ next: "/app/", role: "user" })).toBe(
			"/app/",
		);
		expect(
			resolvePostLoginDestination({
				next: "/app/chat/1",
				role: "super-admin",
			}),
		).toBe("/app/chat/1");
	});
});

describe("resolveLoginStage", () => {
	it("resolves boot, sign-in, 2-stage role picker, device approval, and app redirect", () => {
		expect(
			resolveLoginStage({
				bootPhase: "loading",
				signedIn: false,
				provisional: false,
				deviceCode: null,
			}),
		).toBe("loading");
		expect(
			resolveLoginStage({
				bootPhase: "retrying",
				signedIn: false,
				provisional: false,
				deviceCode: null,
			}),
		).toBe("retrying");
		expect(
			resolveLoginStage({
				bootPhase: "unavailable",
				signedIn: false,
				provisional: false,
				deviceCode: null,
			}),
		).toBe("unavailable");
		expect(
			resolveLoginStage({
				bootPhase: "ready",
				signedIn: false,
				provisional: false,
				deviceCode: null,
			}),
		).toBe("sign-in");
		expect(
			resolveLoginStage({
				bootPhase: "ready",
				signedIn: true,
				provisional: true,
				deviceCode: null,
			}),
		).toBe("choose-role");
		expect(
			resolveLoginStage({
				bootPhase: "ready",
				signedIn: true,
				provisional: true,
				deviceCode: "ABCD-EFGH",
			}),
		).toBe("choose-role");
		expect(
			resolveLoginStage({
				bootPhase: "ready",
				signedIn: true,
				provisional: false,
				deviceCode: "ABCD-EFGH",
			}),
		).toBe("device-approve");
		expect(
			resolveLoginStage({
				bootPhase: "ready",
				signedIn: true,
				provisional: false,
				deviceCode: null,
			}),
		).toBe("redirect-app");
	});
});
