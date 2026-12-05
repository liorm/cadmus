import { describe, expect, it } from "bun:test";
import {
	ADMIN_SETTINGS_TABS,
	cloneDraft,
	defaultTabForRole,
	draftsEqual,
	isTabForRole,
	isUserPrefTab,
	type SettingsDraftBundle,
	settingsTabsForRole,
	USER_SETTINGS_TABS,
} from "./settings-model";

function sampleDraft(
	patch?: Partial<SettingsDraftBundle>,
): SettingsDraftBundle {
	return {
		member: {
			mentions: true,
			scheduleAlerts: false,
			theme: "dark",
			displayName: "Ada",
		},
		profile: { name: "Northwind", timezone: "UTC" },
		elevation: { armed: false },
		inviteEmail: "",
		...patch,
	};
}

describe("settingsTabsForRole", () => {
	it("returns preference + governance tabs for account-admin", () => {
		const tabs = settingsTabsForRole("account-admin");
		expect(tabs.map((t) => t.id)).toEqual([
			...USER_SETTINGS_TABS.map((t) => t.id),
			...ADMIN_SETTINGS_TABS.map((t) => t.id),
		]);
		expect(tabs.some((t) => t.id === "members")).toBe(true);
		expect(tabs.some((t) => t.id === "notifications")).toBe(true);
		expect(tabs.some((t) => t.id === "theme")).toBe(true);
		expect(tabs.some((t) => t.id === "display-name")).toBe(true);
	});

	it("returns preference tabs for user", () => {
		const tabs = settingsTabsForRole("user");
		expect(tabs.map((t) => t.id)).toEqual(USER_SETTINGS_TABS.map((t) => t.id));
		expect(tabs.some((t) => t.id === "theme")).toBe(true);
		expect(tabs.some((t) => t.id === "usage")).toBe(true);
		expect(tabs.some((t) => t.id === "elevation")).toBe(false);
	});

	it("includes usage for both roles", () => {
		expect(USER_SETTINGS_TABS.some((t) => t.id === "usage")).toBe(true);
		expect(isTabForRole("user", "usage")).toBe(true);
		expect(isTabForRole("account-admin", "usage")).toBe(true);
	});
});

describe("defaultTabForRole / isTabForRole", () => {
	it("defaults and validates per role", () => {
		expect(defaultTabForRole("account-admin")).toBe("members");
		expect(defaultTabForRole("user")).toBe("notifications");
		expect(isTabForRole("account-admin", "providers")).toBe(true);
		expect(isTabForRole("account-admin", "notifications")).toBe(true);
		expect(isTabForRole("user", "providers")).toBe(false);
		expect(isTabForRole("user", "display-name")).toBe(true);
		expect(isUserPrefTab("usage")).toBe(true);
		expect(isUserPrefTab("members")).toBe(false);
	});
});

describe("draft helpers", () => {
	it("clones and compares drafts", () => {
		const a = sampleDraft();
		const b = cloneDraft(a);
		expect(draftsEqual(a, b)).toBe(true);
		b.member.theme = "light";
		expect(draftsEqual(a, b)).toBe(false);
		expect(a.member.theme).toBe("dark");
	});
});
