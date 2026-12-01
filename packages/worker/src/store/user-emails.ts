import { randomId } from "./random-id.js";

const USER_ID_BYTES = 12;

/** Trim and lowercase. Dots and plus-tags stay; they are part of the address. */
export function normalizeLoginEmail(email: string): string {
	return email.trim().toLowerCase();
}

export function isLoginEmail(email: string): boolean {
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Statements that insert a user and a primary email when the address is new.
 * A later statement in the same batch can read the row. When the address
 * already exists, the statements insert nothing.
 */
export function insertPrimaryUserStatements(
	db: D1Database,
	email: string,
	name: string,
	now: number,
	userId = randomId("usr_", USER_ID_BYTES),
): { userId: string; statements: D1PreparedStatement[] } {
	return {
		userId,
		statements: [
			db
				.prepare(
					`INSERT INTO cadmus_users (id, name, email, primary_email, created_at)
           SELECT ?1, ?2, ?3, ?3, ?4
           WHERE NOT EXISTS (SELECT 1 FROM cadmus_user_emails WHERE email = ?3)`,
				)
				.bind(userId, name, email, now),
			db
				.prepare(
					`INSERT INTO cadmus_user_emails (email, user_id, kind)
           SELECT ?1, ?2, 'primary'
           WHERE EXISTS (SELECT 1 FROM cadmus_users WHERE id = ?2)
             AND NOT EXISTS (SELECT 1 FROM cadmus_user_emails WHERE email = ?1)`,
				)
				.bind(email, userId),
		],
	};
}

/** Profile fields for the signed-in user. Missing when the id has no user row. */
export async function userProfile(
	db: D1Database,
	userId: string,
): Promise<
	| {
			name?: string;
			email?: string;
			avatarUrl?: string;
			givenName?: string;
			familyName?: string;
			locale?: string;
	  }
	| undefined
> {
	const row = await db
		.prepare(
			`SELECT name, COALESCE(primary_email, email) AS email,
              avatar_url, given_name, family_name, locale
       FROM cadmus_users WHERE id = ?1`,
		)
		.bind(userId)
		.first<{
			name: string | null;
			email: string | null;
			avatar_url: string | null;
			given_name: string | null;
			family_name: string | null;
			locale: string | null;
		}>();
	if (!row) return undefined;
	const name = row.name?.trim() || undefined;
	const email = row.email?.trim() || undefined;
	const avatarUrl = row.avatar_url?.trim() || undefined;
	const givenName = row.given_name?.trim() || undefined;
	const familyName = row.family_name?.trim() || undefined;
	const locale = row.locale?.trim() || undefined;
	if (!name && !email && !avatarUrl && !givenName && !familyName && !locale) {
		return undefined;
	}
	return {
		...(name ? { name } : {}),
		...(email ? { email } : {}),
		...(avatarUrl ? { avatarUrl } : {}),
		...(givenName ? { givenName } : {}),
		...(familyName ? { familyName } : {}),
		...(locale ? { locale } : {}),
	};
}

export interface UserProfileUpdate {
	name?: string;
	givenName?: string;
	familyName?: string;
	avatarUrl?: string;
	locale?: string;
}

export interface UpdatedUserProfile {
	userId: string;
	name: string;
	givenName?: string;
	familyName?: string;
	avatarUrl?: string;
	locale?: string;
}

/** Update profile fields on a real user row. */
export async function updateUserProfile(
	db: D1Database,
	userId: string,
	updates: UserProfileUpdate,
): Promise<UpdatedUserProfile | undefined> {
	const setClauses: string[] = [];
	const values: (string | null)[] = [];
	if (updates.name !== undefined) {
		const trimmed = updates.name.trim();
		if (!trimmed) return undefined;
		setClauses.push(`name = ?${values.length + 1}`);
		values.push(trimmed);
	}
	if (updates.givenName !== undefined) {
		setClauses.push(`given_name = ?${values.length + 1}`);
		values.push(updates.givenName.trim() || null);
	}
	if (updates.familyName !== undefined) {
		setClauses.push(`family_name = ?${values.length + 1}`);
		values.push(updates.familyName.trim() || null);
	}
	if (updates.avatarUrl !== undefined) {
		setClauses.push(`avatar_url = ?${values.length + 1}`);
		values.push(updates.avatarUrl.trim() || null);
	}
	if (updates.locale !== undefined) {
		setClauses.push(`locale = ?${values.length + 1}`);
		values.push(updates.locale.trim() || null);
	}
	if (setClauses.length > 0) {
		const res = await db
			.prepare(
				`UPDATE cadmus_users SET ${setClauses.join(", ")} WHERE id = ?${values.length + 1}`,
			)
			.bind(...values, userId)
			.run();
		if ((res.meta?.changes ?? 0) === 0) return undefined;
	}
	const profile = await userProfile(db, userId);
	if (!profile || !profile.name) return undefined;
	return {
		userId,
		name: profile.name,
		...(profile.givenName ? { givenName: profile.givenName } : {}),
		...(profile.familyName ? { familyName: profile.familyName } : {}),
		...(profile.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
		...(profile.locale ? { locale: profile.locale } : {}),
	};
}

/** Update the display name on a real user row. */
export async function updateUserName(
	db: D1Database,
	userId: string,
	name: string,
): Promise<{ userId: string; name: string } | undefined> {
	const trimmed = name.trim();
	if (!trimmed) return undefined;
	const res = await db
		.prepare(`UPDATE cadmus_users SET name = ?1 WHERE id = ?2`)
		.bind(trimmed, userId)
		.run();
	if ((res.meta?.changes ?? 0) === 0) return undefined;
	return { userId, name: trimmed };
}

export async function userIdForEmail(
	db: D1Database,
	email: string,
): Promise<string | undefined> {
	const row = await db
		.prepare(`SELECT user_id FROM cadmus_user_emails WHERE email = ?1`)
		.bind(email)
		.first<{ user_id: string }>();
	return row?.user_id;
}

/**
 * Deletes a pre-login user when they have no login method, no membership, and
 * no other pending invite. The email row goes with them.
 */
export async function deleteUnclaimedPreloginUser(
	db: D1Database,
	email: string,
	now: number,
): Promise<void> {
	const userId = await userIdForEmail(db, email);
	if (!userId) return;
	const methods = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM cadmus_login_methods WHERE user_id = ?1`,
		)
		.bind(userId)
		.first<{ n: number }>();
	const members = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM cadmus_account_members WHERE user_id = ?1`,
		)
		.bind(userId)
		.first<{ n: number }>();
	const invites = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM cadmus_invites
       WHERE email IN (SELECT email FROM cadmus_user_emails WHERE user_id = ?1)
         AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > ?2`,
		)
		.bind(userId, now)
		.first<{ n: number }>();
	if ((methods?.n ?? 0) > 0 || (members?.n ?? 0) > 0 || (invites?.n ?? 0) > 0) {
		return;
	}
	await db.batch([
		db
			.prepare(`DELETE FROM cadmus_user_emails WHERE user_id = ?1`)
			.bind(userId),
		db
			.prepare(
				`DELETE FROM cadmus_users WHERE id = ?1
         AND NOT EXISTS (SELECT 1 FROM cadmus_login_methods WHERE user_id = ?1)
         AND NOT EXISTS (SELECT 1 FROM cadmus_account_members WHERE user_id = ?1)`,
			)
			.bind(userId),
	]);
}
