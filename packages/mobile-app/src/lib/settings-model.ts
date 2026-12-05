import type { LucideIcon } from "lucide-react";
import {
	BarChart3,
	Bell,
	KeyRound,
	Lock,
	Palette,
	ScrollText,
	Shield,
	UserRound,
	Users,
} from "lucide-react";

export type DisplayRole = "account-admin" | "user";

export type AdminTabId =
	| "members"
	| "providers"
	| "audit"
	| "elevation"
	| "profile";

export type UserTabId = "notifications" | "theme" | "display-name" | "usage";

export type SettingsTabId = AdminTabId | UserTabId;

export type SettingsTabDef = {
	id: SettingsTabId;
	label: string;
	hint: string;
	icon: LucideIcon;
};

export const ADMIN_SETTINGS_TABS: ReadonlyArray<SettingsTabDef> = [
	{
		id: "members",
		label: "Members & invites",
		hint: "Grant, revoke, remove",
		icon: Users,
	},
	{
		id: "providers",
		label: "AI providers",
		hint: "BYOK / OAuth credentials",
		icon: KeyRound,
	},
	{
		id: "audit",
		label: "Account audit",
		hint: "Recent governance events",
		icon: ScrollText,
	},
	{
		id: "elevation",
		label: "Elevation",
		hint: "Read-only · Arm for mutations",
		icon: Lock,
	},
	{
		id: "profile",
		label: "Account profile",
		hint: "Name, timezone",
		icon: Shield,
	},
];

export const USER_SETTINGS_TABS: ReadonlyArray<SettingsTabDef> = [
	{
		id: "notifications",
		label: "Notifications",
		hint: "Mentions & schedule alerts",
		icon: Bell,
	},
	{
		id: "theme",
		label: "Theme",
		hint: "Appearance",
		icon: Palette,
	},
	{
		id: "display-name",
		label: "Display name",
		hint: "How bots address you",
		icon: UserRound,
	},
	{
		id: "usage",
		label: "Usage",
		hint: "Runs, tokens & cost",
		icon: BarChart3,
	},
];

/** Account-admin gets every member preference tab plus governance tabs. */
export function settingsTabsForRole(
	role: DisplayRole,
): ReadonlyArray<SettingsTabDef> {
	if (role === "account-admin") {
		return [...USER_SETTINGS_TABS, ...ADMIN_SETTINGS_TABS];
	}
	return USER_SETTINGS_TABS;
}

export function defaultTabForRole(role: DisplayRole): SettingsTabId {
	return role === "account-admin" ? "members" : "notifications";
}

export function isTabForRole(role: DisplayRole, tab: SettingsTabId): boolean {
	return settingsTabsForRole(role).some((t) => t.id === tab);
}

export function isAdminOnlyTab(tab: SettingsTabId): boolean {
	return ADMIN_SETTINGS_TABS.some((t) => t.id === tab);
}

export function isUserPrefTab(tab: SettingsTabId): boolean {
	return USER_SETTINGS_TABS.some((t) => t.id === tab);
}

export type ThemePreference = "dark" | "light" | "sepia";

export type MemberSettingsDraft = {
	mentions: boolean;
	scheduleAlerts: boolean;
	theme: ThemePreference;
	displayName: string;
};

export type AccountProfileDraft = {
	name: string;
	timezone: string;
};

export type ElevationDraft = {
	armed: boolean;
};

export type SettingsDraftBundle = {
	member: MemberSettingsDraft;
	profile: AccountProfileDraft;
	elevation: ElevationDraft;
	inviteEmail: string;
};

const MEMBER_PREFS_KEY = "cadmus.mobile-app.member-prefs.v1";

export function loadMemberPrefs(
	fallbackDisplayName: string,
): MemberSettingsDraft {
	const defaults: MemberSettingsDraft = {
		mentions: true,
		scheduleAlerts: true,
		theme: "dark",
		displayName: fallbackDisplayName,
	};
	try {
		const raw = localStorage.getItem(MEMBER_PREFS_KEY);
		if (!raw) return defaults;
		const parsed = JSON.parse(raw) as Partial<MemberSettingsDraft>;
		return {
			mentions: parsed.mentions ?? defaults.mentions,
			scheduleAlerts: parsed.scheduleAlerts ?? defaults.scheduleAlerts,
			theme:
				parsed.theme === "light" || parsed.theme === "sepia"
					? parsed.theme
					: "dark",
			displayName:
				typeof parsed.displayName === "string" && parsed.displayName.trim()
					? parsed.displayName.trim()
					: fallbackDisplayName,
		};
	} catch {
		return defaults;
	}
}

export function saveMemberPrefs(draft: MemberSettingsDraft): void {
	try {
		localStorage.setItem(MEMBER_PREFS_KEY, JSON.stringify(draft));
	} catch {
		/* ignore quota */
	}
}

export function applyThemePreference(theme: ThemePreference): void {
	if (typeof document === "undefined") return;
	document.documentElement.dataset.theme = theme;
}

export function cloneDraft(bundle: SettingsDraftBundle): SettingsDraftBundle {
	return {
		member: { ...bundle.member },
		profile: { ...bundle.profile },
		elevation: { ...bundle.elevation },
		inviteEmail: bundle.inviteEmail,
	};
}

export function draftsEqual(
	a: SettingsDraftBundle,
	b: SettingsDraftBundle,
): boolean {
	return (
		a.inviteEmail === b.inviteEmail &&
		a.elevation.armed === b.elevation.armed &&
		a.profile.name === b.profile.name &&
		a.profile.timezone === b.profile.timezone &&
		a.member.mentions === b.member.mentions &&
		a.member.scheduleAlerts === b.member.scheduleAlerts &&
		a.member.theme === b.member.theme &&
		a.member.displayName === b.member.displayName
	);
}

export const COMMON_TIMEZONES = [
	"UTC",
	"America/New_York",
	"America/Chicago",
	"America/Denver",
	"America/Los_Angeles",
	"Europe/London",
	"Europe/Berlin",
	"Europe/Paris",
	"Asia/Jerusalem",
	"Asia/Tokyo",
	"Australia/Sydney",
] as const;
