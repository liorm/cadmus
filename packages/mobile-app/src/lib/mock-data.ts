export type Role = "account-admin" | "user";

export type Bot = {
	id: string;
	name: string;
	tagline: string;
	hue: string;
	unread: number;
	lastPreview: string;
	lastAt: string;
	cachedOffline: boolean;
};

export type StreamMessage = {
	id: string;
	role: "user" | "bot" | "system";
	body: string;
	at: string;
};

export const HATS: Array<{
	role: Role;
	label: string;
	accountId: string;
	accountName: string;
	hint: string;
}> = [
	{
		role: "account-admin",
		label: "Account admin",
		accountId: "acct_northwind",
		accountName: "Northwind Labs",
		hint: "Members, providers, audit — then the same bots workspace",
	},
	{
		role: "user",
		label: "User",
		accountId: "acct_northwind",
		accountName: "Northwind Labs",
		hint: "Daily bots, streams, and member preferences",
	},
];

/**
 * Mirrors contract `autoRole` on auth.login.* (branch user_roles_api_permissions):
 * priority-ordered roles; first held role wins; mutually exclusive with chooseRole.
 * Member app asks for account-admin before user — never a login hat picker.
 */
export const MEMBER_APP_AUTO_ROLE: readonly Role[] = ["account-admin", "user"];

/** Held roles for the prototype principal (both hats). */
export const PROTOTYPE_HELD_ROLES: readonly Role[] = HATS.map((h) => h.role);

export function pickAutoRole(
	held: readonly Role[],
	priority: readonly Role[] = MEMBER_APP_AUTO_ROLE,
): Role | null {
	for (const role of priority) {
		if (held.includes(role)) return role;
	}
	return null;
}

export const BOTS: Bot[] = [
	{
		id: "bot_atlas",
		name: "Atlas",
		tagline: "Ops research",
		hue: "#ef6b6b",
		unread: 2,
		lastPreview: "Drafted the weekly capacity note — open to review.",
		lastAt: "2m",
		cachedOffline: true,
	},
	{
		id: "bot_mira",
		name: "Mira",
		tagline: "Writing partner",
		hue: "#6d8cff",
		unread: 0,
		lastPreview: "Tightened the intro; kept the gold metaphor.",
		lastAt: "1h",
		cachedOffline: true,
	},
	{
		id: "bot_keel",
		name: "Keel",
		tagline: "On-call triage",
		hue: "#4caf7a",
		unread: 1,
		lastPreview: "Pager quiet. Two runbooks flagged for refresh.",
		lastAt: "Yesterday",
		cachedOffline: true,
	},
	{
		id: "bot_nori",
		name: "Nori",
		tagline: "Product notes",
		hue: "#d46bb3",
		unread: 0,
		lastPreview: "Captured three open questions from standup.",
		lastAt: "Mon",
		cachedOffline: false,
	},
	{
		id: "bot_quill",
		name: "Quill",
		tagline: "Docs gardener",
		hue: "#d4b03a",
		unread: 0,
		lastPreview: "SOUL.md still matches the shipped voice.",
		lastAt: "Sun",
		cachedOffline: false,
	},
];

export const STREAMS: Record<string, StreamMessage[]> = {
	bot_atlas: [
		{
			id: "m1",
			role: "user",
			body: "Summarize what changed in capacity since Monday.",
			at: "09:12",
		},
		{
			id: "m2",
			role: "bot",
			body: "Three deltas matter: GPU queue depth dropped 18%, staging bots gained a second tools-env, and the Friday harvest flagged two stale schedules.",
			at: "09:12",
		},
		{
			id: "m3",
			role: "system",
			body: "Compacted · View summary",
			at: "09:40",
		},
		{
			id: "m4",
			role: "user",
			body: "Draft the weekly capacity note for the team channel.",
			at: "10:04",
		},
		{
			id: "m5",
			role: "bot",
			body: "Drafted the weekly capacity note — open to review.\n\n• Queue healthy after Monday spike\n• Staging tools-env cloned for Keel\n• Two schedules need owners before Friday",
			at: "10:05",
		},
	],
	bot_mira: [
		{
			id: "m1",
			role: "user",
			body: "Make the landing line warmer without sounding soft.",
			at: "Yesterday",
		},
		{
			id: "m2",
			role: "bot",
			body: "Tightened the intro; kept the gold metaphor. Cadmus reads like a desk lamp in a dark workshop — precise, not precious.",
			at: "Yesterday",
		},
	],
	bot_keel: [
		{
			id: "m1",
			role: "bot",
			body: "Pager quiet. Two runbooks flagged for refresh.",
			at: "08:01",
		},
		{
			id: "m2",
			role: "user",
			body: "Which ones?",
			at: "08:04",
		},
		{
			id: "m3",
			role: "bot",
			body: "`incident-gpu-starve` and `tools-env-rotate`. Both still cite the old /app ops shell.",
			at: "08:04",
		},
	],
	bot_nori: [
		{
			id: "m1",
			role: "bot",
			body: "Captured three open questions from standup. Offline cache for this bot is intentionally empty in the prototype.",
			at: "Mon",
		},
	],
	bot_quill: [
		{
			id: "m1",
			role: "bot",
			body: "SOUL.md still matches the shipped voice.",
			at: "Sun",
		},
	],
};

export function botById(id: string): Bot | undefined {
	return BOTS.find((b) => b.id === id);
}
