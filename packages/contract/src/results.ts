import { type Static, Type } from "typebox";
import {
	AccountMemberSchema,
	AccountRecordSchema,
	BotRecordSchema,
	ChatCompactionSnapshotSchema,
	ChatRecordSchema,
	ChatStatusCompactionSchema,
	ChatTaskLoopSchema,
	ChatTaskSchema,
	ConfinementPolicySchema,
	CredentialSummarySchema,
	EffectiveToolsEnvSchema,
	FamilyRecordSchema,
	HarvestNoteSchema,
	ModelInfoSchema,
	RawTranscriptEntrySchema,
	ScheduleRecordSchema,
	SkillScopeSchema,
	SystemAccountMetricsSchema,
	SystemSessionRecordSchema,
	ThinkingLevelSchema,
	TranscriptMessageViewSchema,
	TurnBlockSchema,
	UsageAvailableModelSchema,
	UsageDateRangeSchema,
	UsageModelBreakdownSchema,
	UsageReportTotalsSchema,
	UsageSummarySchema,
	UsageTimeSeriesPointSchema,
} from "./records.js";

// ─── RPC Results & Definitions ───────────────────────────────────────────────

/**
 * Result returned by account.get containing the account record, members, families, and credential summaries.
 */
export const AccountGetResultSchema = Type.Object(
	{
		account: AccountRecordSchema,
		members: Type.Array(AccountMemberSchema, {
			description: "List of user members and their roles in this account.",
		}),
		families: Type.Array(FamilyRecordSchema, {
			description: "List of bot families belonging to this account.",
		}),
		credentials: Type.Array(CredentialSummarySchema, {
			description:
				"Summaries of configured AI provider credentials (excluding secrets).",
		}),
	},
	{
		description:
			"Full account details including membership, configured bot families, and provider credentials.",
	},
);
export type AccountGetResult = Static<typeof AccountGetResultSchema>;

/**
 * Result returned by account.update containing the updated account record.
 */
export const AccountUpdateResultSchema = Type.Object(
	{
		account: AccountRecordSchema,
	},
	{
		description:
			"Result payload returned by account.update containing the modified account record.",
	},
);
export type AccountUpdateResult = Static<typeof AccountUpdateResultSchema>;

/**
 * Result returned by account.members.list containing account membership records.
 */
export const AccountMembersListResultSchema = Type.Object(
	{
		members: Type.Array(AccountMemberSchema, {
			description: "List of members belonging to this account.",
		}),
	},
	{
		description:
			"Result payload returned by account.members.list containing the list of account members.",
	},
);
export type AccountMembersListResult = Static<
	typeof AccountMembersListResultSchema
>;

export const AccountMembersInviteResultSchema = Type.Object(
	{
		invite: Type.Object(
			{
				id: Type.String(),
				email: Type.String(),
				roles: Type.Array(Type.String()),
				invitedBy: Type.Union([Type.String(), Type.Null()]),
				createdAt: Type.Number(),
				expiresAt: Type.Number(),
				acceptedAt: Type.Union([Type.Number(), Type.Null()]),
				revokedAt: Type.Union([Type.Number(), Type.Null()]),
			},
			{ description: "One invite." },
		),
	},
	{ description: "Result payload returned by account.members.invite." },
);
export type AccountMembersInviteResult = Static<
	typeof AccountMembersInviteResultSchema
>;

export const AccountMembersUpdateResultSchema = Type.Object(
	{ updated: Type.Boolean() },
	{ description: "Result payload returned by account.members.update." },
);
export type AccountMembersUpdateResult = Static<
	typeof AccountMembersUpdateResultSchema
>;

export const AccountMembersRemoveResultSchema = Type.Object(
	{
		removed: Type.Boolean(),
		sessionsRevoked: Type.Number(),
	},
	{ description: "Result payload returned by account.members.remove." },
);
export type AccountMembersRemoveResult = Static<
	typeof AccountMembersRemoveResultSchema
>;

export const AccountInvitesListResultSchema = Type.Object(
	{
		invites: Type.Array(
			Type.Object(
				{
					id: Type.String(),
					email: Type.String(),
					roles: Type.Array(Type.String()),
					invitedBy: Type.Union([Type.String(), Type.Null()]),
					createdAt: Type.Number(),
					expiresAt: Type.Number(),
					acceptedAt: Type.Union([Type.Number(), Type.Null()]),
					revokedAt: Type.Union([Type.Number(), Type.Null()]),
				},
				{ description: "One invite." },
			),
		),
	},
	{ description: "Result payload returned by account.invites.list." },
);
export type AccountInvitesListResult = Static<
	typeof AccountInvitesListResultSchema
>;

export const AccountInvitesRevokeResultSchema = Type.Object(
	{ revoked: Type.Boolean() },
	{ description: "Result payload returned by account.invites.revoke." },
);
export type AccountInvitesRevokeResult = Static<
	typeof AccountInvitesRevokeResultSchema
>;

/**
 * Result returned by account.credentials.list containing configured provider credential summaries.
 */
export const AccountCredentialsListResultSchema = Type.Object(
	{
		credentials: Type.Array(CredentialSummarySchema, {
			description:
				"List of configured provider credential summaries (excluding secret tokens).",
		}),
	},
	{
		description:
			"Result payload returned by account.credentials.list containing configured provider summaries.",
	},
);
export type AccountCredentialsListResult = Static<
	typeof AccountCredentialsListResultSchema
>;

/**
 * Result returned by account.credentials.set containing the newly stored or updated credential summary.
 */
export const AccountCredentialsSetResultSchema = Type.Object(
	{
		credential: CredentialSummarySchema,
	},
	{
		description:
			"Result payload returned by account.credentials.set containing the saved credential summary.",
	},
);
export type AccountCredentialsSetResult = Static<
	typeof AccountCredentialsSetResultSchema
>;

/**
 * Result returned by account.credentials.delete confirming credential removal.
 */
export const AccountCredentialsDeleteResultSchema = Type.Object(
	{
		deleted: Type.String({
			description: "Provider identifier whose credentials were deleted.",
		}),
	},
	{
		description:
			"Result payload returned by account.credentials.delete confirming removal of provider credentials.",
	},
);
export type AccountCredentialsDeleteResult = Static<
	typeof AccountCredentialsDeleteResultSchema
>;

/**
 * Result returned by account.credentials.test indicating whether the provider credential worked.
 */
export const AccountCredentialsTestResultSchema = Type.Object(
	{
		providerId: Type.String({
			description: "Provider identifier that was tested.",
		}),
		modelId: Type.String({
			description: "Model identifier used for the test request.",
		}),
		ok: Type.Boolean({
			description:
				"True if the provider responded successfully using the configured credential.",
		}),
		latencyMs: Type.Number({
			description: "Round-trip duration of the test request in milliseconds.",
		}),
		error: Type.Optional(
			Type.String({
				description:
					"Error message returned by the provider when the test failed.",
			}),
		),
	},
	{
		description:
			"Result payload returned by account.credentials.test with verification status and latency.",
	},
);
export type AccountCredentialsTestResult = Static<
	typeof AccountCredentialsTestResultSchema
>;

/**
 * Result returned by account.models.list containing available models and their capabilities.
 */
export const AccountModelsListResultSchema = Type.Object(
	{
		models: Type.Array(ModelInfoSchema, {
			description:
				"List of available AI models, their capabilities, and authentication status.",
		}),
	},
	{
		description:
			"Result payload returned by account.models.list containing available AI models.",
	},
);
export type AccountModelsListResult = Static<
	typeof AccountModelsListResultSchema
>;

/**
 * Result returned by auth.whoami: the principal resolved at the edge.
 */
export const AuthWhoamiResultSchema = Type.Object(
	{
		principal: Type.Object(
			{
				kind: Type.Union(
					[Type.Literal("user"), Type.Literal("token"), Type.Literal("daemon")],
					{ description: "Credential kind that authenticated the request." },
				),
				userId: Type.Optional(
					Type.String({ description: "Authenticated user id, when known." }),
				),
				name: Type.Optional(
					Type.String({
						description:
							"Display name from the user record. Absent for credentials with no user row.",
					}),
				),
				email: Type.Optional(
					Type.String({
						description:
							"Primary email from the user record. Absent when the user has none.",
					}),
				),
				avatarUrl: Type.Optional(
					Type.String({
						description:
							"Profile avatar URL from the OAuth provider, when available.",
					}),
				),
				givenName: Type.Optional(
					Type.String({
						description:
							"Given (first) name from the OAuth provider, when available.",
					}),
				),
				familyName: Type.Optional(
					Type.String({
						description:
							"Family (last) name from the OAuth provider, when available.",
					}),
				),
				locale: Type.Optional(
					Type.String({
						description:
							"Preferred locale from the OAuth provider, when available.",
					}),
				),
				accountId: Type.String({ description: "Account the request acts in." }),
				elevatedUntil: Type.Optional(
					Type.Number({
						description:
							"Epoch ms when admin mode on this session ends. Absent when it is off.",
					}),
				),
				role: Type.Union(
					[
						Type.Literal("user"),
						Type.Literal("account-admin"),
						Type.Literal("super-admin"),
					],
					{
						description: "Session hat. Grants and the shell follow this role.",
					},
				),
				provisional: Type.Optional(
					Type.Boolean({
						description:
							"True when this sign-in is the short role-choice session. Assume a role to open a full session.",
					}),
				),
			},
			{ description: "Resolved principal." },
		),
	},
	{ description: "Result payload returned by auth.whoami." },
);
export type AuthWhoamiResult = Static<typeof AuthWhoamiResultSchema>;

export const UserUpdateResultSchema = Type.Object(
	{
		userId: Type.String({ description: "Updated user identifier." }),
		name: Type.String({ description: "Updated display name." }),
		givenName: Type.Optional(
			Type.String({ description: "Updated given (first) name." }),
		),
		familyName: Type.Optional(
			Type.String({ description: "Updated family (last) name." }),
		),
		avatarUrl: Type.Optional(
			Type.String({ description: "Updated profile avatar URL." }),
		),
		locale: Type.Optional(
			Type.String({ description: "Updated preferred locale." }),
		),
	},
	{ description: "Result payload returned by user.update." },
);
export type UserUpdateResult = Static<typeof UserUpdateResultSchema>;

export const AuthTicketResultSchema = Type.Object(
	{
		ticket: Type.String({
			description: "Single-use ticket. Send it as the ticket query parameter.",
		}),
		expiresAt: Type.Number({
			description: "Epoch ms when the ticket expires.",
		}),
	},
	{ description: "Result payload returned by auth.ticket." },
);
export type AuthTicketResult = Static<typeof AuthTicketResultSchema>;

export const AuthSessionsListResultSchema = Type.Object(
	{
		sessions: Type.Array(
			Type.Object(
				{
					id: Type.String(),
					accountId: Type.String(),
					current: Type.Boolean(),
					loginMethod: Type.Optional(
						Type.String({ description: "Login method provider, e.g. google." }),
					),
					client: Type.Optional(
						Type.Union([Type.Literal("web"), Type.Literal("cli")], {
							description:
								"Where the session was started. Absent on rows created before this field.",
						}),
					),
					tokenId: Type.Optional(Type.String()),
					userAgent: Type.Optional(
						Type.String({
							description:
								"Browser user agent, or a Cadmus CLI label (version, OS, arch, hostname).",
						}),
					),
					ipCountry: Type.Optional(Type.String()),
					createdAt: Type.Number(),
					lastUsedAt: Type.Number(),
				},
				{ description: "One active session." },
			),
		),
	},
	{ description: "Result payload returned by auth.sessions.list." },
);
export type AuthSessionsListResult = Static<
	typeof AuthSessionsListResultSchema
>;

export const AuthSessionsRevokeResultSchema = Type.Object(
	{
		revoked: Type.Boolean({
			description: "True when the session was active and is now revoked.",
		}),
	},
	{ description: "Result payload returned by auth.sessions.revoke." },
);
export type AuthSessionsRevokeResult = Static<
	typeof AuthSessionsRevokeResultSchema
>;

export const SystemAccountSummarySchema = Type.Object(
	{
		id: Type.String({ description: "Tenant account id." }),
		name: Type.String({ description: "Display name." }),
		timezone: Type.String({ description: "IANA timezone." }),
		createdAt: Type.Number({ description: "Epoch ms of creation." }),
		status: Type.Union([Type.Literal("active"), Type.Literal("suspended")], {
			description: "Whether the account accepts sign-ins and commands.",
		}),
		suspendedAt: Type.Optional(
			Type.Number({ description: "Epoch ms when it was suspended." }),
		),
		memberCount: Type.Number({ description: "Number of members." }),
	},
	{ description: "A tenant account as the system console sees it." },
);
export type SystemAccountSummary = Static<typeof SystemAccountSummarySchema>;

export const SystemAccountsListResultSchema = Type.Object(
	{ accounts: Type.Array(SystemAccountSummarySchema) },
	{ description: "Result payload returned by system.accounts.list." },
);
export type SystemAccountsListResult = Static<
	typeof SystemAccountsListResultSchema
>;

export const SystemAccountsCreateResultSchema = Type.Object(
	{ account: SystemAccountSummarySchema },
	{ description: "Result payload returned by system.accounts.create." },
);
export type SystemAccountsCreateResult = Static<
	typeof SystemAccountsCreateResultSchema
>;

export const SystemAccountsSuspendResultSchema = Type.Object(
	{
		account: SystemAccountSummarySchema,
		changed: Type.Boolean({
			description: "False when the account was already suspended.",
		}),
	},
	{ description: "Result payload returned by system.accounts.suspend." },
);
export type SystemAccountsSuspendResult = Static<
	typeof SystemAccountsSuspendResultSchema
>;

export const SystemAccountsResumeResultSchema = Type.Object(
	{
		account: SystemAccountSummarySchema,
		changed: Type.Boolean({
			description: "False when the account was already active.",
		}),
	},
	{ description: "Result payload returned by system.accounts.resume." },
);
export type SystemAccountsResumeResult = Static<
	typeof SystemAccountsResumeResultSchema
>;

export const SystemAccountsRenameResultSchema = Type.Object(
	{
		account: SystemAccountSummarySchema,
		changed: Type.Boolean({
			description: "False when the name was already the same.",
		}),
	},
	{ description: "Result payload returned by system.accounts.rename." },
);
export type SystemAccountsRenameResult = Static<
	typeof SystemAccountsRenameResultSchema
>;

export const AccountAuditEventSchema = Type.Object(
	{
		id: Type.String({ description: "Audit row id." }),
		accountId: Type.String({ description: "Account the row is kept in." }),
		actorUserId: Type.Optional(Type.String({ description: "Acting user." })),
		actorKind: Type.String({ description: "Kind of actor." }),
		action: Type.String({ description: "What happened." }),
		targetAccountId: Type.Optional(
			Type.String({ description: "Account the action was about." }),
		),
		target: Type.Optional(Type.String({ description: "Target id." })),
		data: Type.Optional(
			Type.Unknown({
				description:
					"Action details. Show as text; its shape depends on the action.",
			}),
		),
		at: Type.Number({ description: "Epoch ms." }),
	},
	{ description: "One audit event kept in an account." },
);
export type AccountAuditEvent = Static<typeof AccountAuditEventSchema>;

export const AccountAuditListResultSchema = Type.Object(
	{ events: Type.Array(AccountAuditEventSchema) },
	{ description: "Result payload returned by account.audit.list." },
);
export type AccountAuditListResult = Static<
	typeof AccountAuditListResultSchema
>;

export const SystemAuditEventSchema = Type.Object(
	{
		id: Type.String({ description: "Audit row id." }),
		accountId: Type.String({ description: "Account the row is kept in." }),
		actorUserId: Type.Optional(Type.String({ description: "Acting user." })),
		actorKind: Type.String({ description: "Kind of actor." }),
		action: Type.String({ description: "What happened." }),
		targetAccountId: Type.Optional(
			Type.String({ description: "Account the action was about." }),
		),
		target: Type.Optional(Type.String({ description: "Target id." })),
		data: Type.Optional(Type.Unknown({ description: "Action details." })),
		at: Type.Number({ description: "Epoch ms." }),
	},
	{ description: "One system-scope audit event." },
);
export type SystemAuditEvent = Static<typeof SystemAuditEventSchema>;

export const SystemAuditListResultSchema = Type.Object(
	{ events: Type.Array(SystemAuditEventSchema) },
	{ description: "Result payload returned by system.audit.list." },
);
export type SystemAuditListResult = Static<typeof SystemAuditListResultSchema>;

export const SystemMemberSchema = Type.Object(
	{
		userId: Type.String({ description: "User id." }),
		name: Type.String({ description: "Display name." }),
		email: Type.Optional(Type.String({ description: "Primary email." })),
		roles: Type.Array(Type.String(), {
			description: "Stored roles in this account, lowest rank first.",
		}),
		createdAt: Type.Number({ description: "Epoch ms the membership began." }),
		disabledAt: Type.Optional(
			Type.Number({ description: "Epoch ms the user was disabled." }),
		),
	},
	{
		description: "A member of a tenant account as the system console sees it.",
	},
);
export type SystemMember = Static<typeof SystemMemberSchema>;

export const SystemMembersListResultSchema = Type.Object(
	{ members: Type.Array(SystemMemberSchema) },
	{ description: "Result payload returned by system.members.list." },
);
export type SystemMembersListResult = Static<
	typeof SystemMembersListResultSchema
>;

export const SystemUsersDisableResultSchema = Type.Object(
	{ changed: Type.Boolean({ description: "False when already disabled." }) },
	{ description: "Result payload returned by system.users.disable." },
);
export type SystemUsersDisableResult = Static<
	typeof SystemUsersDisableResultSchema
>;

export const SystemUsersEnableResultSchema = Type.Object(
	{ changed: Type.Boolean({ description: "False when already enabled." }) },
	{ description: "Result payload returned by system.users.enable." },
);
export type SystemUsersEnableResult = Static<
	typeof SystemUsersEnableResultSchema
>;

export const SystemUsersRevokeSessionsResultSchema = Type.Object(
	{ revoked: Type.Number({ description: "Sessions revoked." }) },
	{ description: "Result payload returned by system.users.revokeSessions." },
);
export type SystemUsersRevokeSessionsResult = Static<
	typeof SystemUsersRevokeSessionsResultSchema
>;

export const SystemMetricsResultSchema = Type.Object(
	{
		totalAccounts: Type.Number(),
		activeAccounts: Type.Number(),
		suspendedAccounts: Type.Number(),
		totalUsers: Type.Number(),
		disabledUsers: Type.Number(),
		totalFamilies: Type.Number(),
		activeSessions: Type.Number(),
		pendingInvites: Type.Number(),
		auditEvents24h: Type.Number(),
		perAccount: Type.Array(SystemAccountMetricsSchema),
	},
	{ description: "Result payload returned by system.metrics." },
);
export type SystemMetricsResult = Static<typeof SystemMetricsResultSchema>;

export const SystemAccountsGetResultSchema = Type.Object(
	{
		account: SystemAccountSummarySchema,
		familyCount: Type.Number(),
		pendingInviteCount: Type.Number(),
		activeSessionCount: Type.Number(),
		connectedProviders: Type.Array(Type.String()),
		auditEvents24h: Type.Number(),
		activeSessions: Type.Array(SystemSessionRecordSchema),
	},
	{ description: "Result payload returned by system.accounts.get." },
);
export type SystemAccountsGetResult = Static<
	typeof SystemAccountsGetResultSchema
>;

export const SystemSessionsRevokeResultSchema = Type.Object(
	{
		revoked: Type.Boolean(),
		sessionId: Type.String(),
	},
	{ description: "Result payload returned by system.sessions.revoke." },
);
export type SystemSessionsRevokeResult = Static<
	typeof SystemSessionsRevokeResultSchema
>;

export const AuthElevateResultSchema = Type.Object(
	{
		elevatedUntil: Type.Number({
			description: "Epoch ms when admin mode on this session ends.",
		}),
	},
	{ description: "Result payload returned by auth.elevate." },
);
export type AuthElevateResult = Static<typeof AuthElevateResultSchema>;

export const AuthElevationEndResultSchema = Type.Object(
	{
		ended: Type.Boolean({
			description: "True when admin mode was on and is now off.",
		}),
	},
	{ description: "Result payload returned by auth.elevation.end." },
);
export type AuthElevationEndResult = Static<
	typeof AuthElevationEndResultSchema
>;

export const AuthSessionsRevokeOthersResultSchema = Type.Object(
	{
		revoked: Type.Number({ description: "Number of other sessions revoked." }),
	},
	{ description: "Result payload returned by auth.sessions.revokeOthers." },
);
export type AuthSessionsRevokeOthersResult = Static<
	typeof AuthSessionsRevokeOthersResultSchema
>;

export const AuthMethodsListResultSchema = Type.Object(
	{
		methods: Type.Array(
			Type.Object(
				{
					id: Type.String(),
					provider: Type.String(),
					display: Type.Optional(Type.String()),
					createdAt: Type.Number(),
					lastUsedAt: Type.Optional(Type.Number()),
				},
				{ description: "One active login method." },
			),
		),
	},
	{ description: "Result payload returned by auth.methods.list." },
);
export type AuthMethodsListResult = Static<typeof AuthMethodsListResultSchema>;

export const AuthMembershipsListResultSchema = Type.Object(
	{
		memberships: Type.Array(
			Type.Object(
				{
					accountId: Type.String(),
					name: Type.String(),
					roles: Type.Array(Type.String(), {
						description: "Stored roles, lowest rank first.",
					}),
				},
				{ description: "One active account the caller belongs to." },
			),
		),
	},
	{ description: "Result payload returned by auth.memberships.list." },
);
export type AuthMembershipsListResult = Static<
	typeof AuthMembershipsListResultSchema
>;

export const AuthMethodsDeleteResultSchema = Type.Object(
	{
		deleted: Type.Boolean({
			description: "True when the method was active and is now deleted.",
		}),
		sessionsRevoked: Type.Number({
			description: "Sessions opened through the method that were revoked.",
		}),
	},
	{ description: "Result payload returned by auth.methods.delete." },
);
export type AuthMethodsDeleteResult = Static<
	typeof AuthMethodsDeleteResultSchema
>;

/**
 * Result returned by family.list containing all bot families in the account.
 */
export const FamilyListResultSchema = Type.Object(
	{
		families: Type.Array(FamilyRecordSchema, {
			description: "List of bot families registered to the account.",
		}),
	},
	{
		description:
			"Result payload returned by family.list. Each family includes teamLeaderBotId when a Team Leader is set.",
	},
);
export type FamilyListResult = Static<typeof FamilyListResultSchema>;

/**
 * Result returned by family.create containing the newly created family record.
 */
export const FamilyCreateResultSchema = Type.Object(
	{
		family: FamilyRecordSchema,
	},
	{
		description:
			"Result payload returned by family.create containing the newly registered family record.",
	},
);
export type FamilyCreateResult = Static<typeof FamilyCreateResultSchema>;

/**
 * Result returned by family.get containing metadata for a bot family.
 */
export const FamilyGetResultSchema = Type.Object(
	{
		family: FamilyRecordSchema,
	},
	{
		description:
			"Result payload returned by family.get, including teamLeaderBotId when a Team Leader is set.",
	},
);
export type FamilyGetResult = Static<typeof FamilyGetResultSchema>;

/**
 * Result returned by family.update containing the updated family metadata.
 */
export const FamilyUpdateResultSchema = Type.Object(
	{
		family: FamilyRecordSchema,
	},
	{
		description:
			"Result payload returned by family.update, including teamLeaderBotId when a Team Leader is set.",
	},
);
export type FamilyUpdateResult = Static<typeof FamilyUpdateResultSchema>;

/**
 * Result returned by family.delete confirming family deletion.
 */
export const FamilyDeleteResultSchema = Type.Object(
	{
		deleted: Type.String({
			description: "Identifier of the bot family that was deleted.",
		}),
	},
	{
		description:
			"Result payload returned by family.delete confirming deletion of the bot family.",
	},
);
export type FamilyDeleteResult = Static<typeof FamilyDeleteResultSchema>;

/**
 * Result returned by bot.list containing all bots in the family.
 */
export const BotListResultSchema = Type.Object(
	{
		bots: Type.Array(BotRecordSchema, {
			description: "List of bots configured within this bot family.",
		}),
	},
	{
		description:
			"Result payload returned by bot.list containing all bots in the family.",
	},
);
export type BotListResult = Static<typeof BotListResultSchema>;

/**
 * Result returned by bot.create containing the newly created bot record.
 */
export const BotCreateResultSchema = Type.Object(
	{
		bot: BotRecordSchema,
	},
	{
		description:
			"Result payload returned by bot.create containing the newly created bot record.",
	},
);
export type BotCreateResult = Static<typeof BotCreateResultSchema>;

/**
 * Result returned by bot.get containing bot metadata, /.cadmus/SOUL.md prompt, /.cadmus/MEMORY.md content with version, and skills.
 */
export const BotGetResultSchema = Type.Object(
	{
		bot: BotRecordSchema,
		soul: Type.String({
			description:
				"Raw system prompt and personality instructions loaded from /.cadmus/SOUL.md.",
		}),
		memory: Type.Object(
			{
				content: Type.String({
					description: "Current markdown content of /.cadmus/MEMORY.md.",
				}),
				version: Type.Number({
					description:
						"Current version sequence number of /.cadmus/MEMORY.md for optimistic concurrency control.",
				}),
			},
			{ description: "Long-term memory file state and version." },
		),
		skills: Type.Array(
			Type.Object(
				{
					slug: Type.String({
						description:
							"Unique skill slug used for /.cadmus/skills/<slug>/SKILL.md.",
					}),
					description: Type.String({
						description:
							"Skill summary used by model tools to decide when to read this skill.",
					}),
					category: Type.Optional(
						Type.String({
							description: "Optional categorization tag.",
						}),
					),
					version: Type.Number({
						description: "Current version sequence number of the skill.",
					}),
					body: Type.String({
						description: "Full markdown content body of the skill.",
					}),
				},
				{ description: "Individual skill record." },
			),
			{
				description: "List of all skills associated with this bot.",
			},
		),
		toolsEnvEnabled: Type.Optional(Type.Boolean()),
		toolsEnvEnabledSource: Type.Optional(Type.String()),
		effectiveToolsEnv: Type.Optional(
			Type.Union([EffectiveToolsEnvSchema, Type.Null()]),
		),
		toolsEnvBindingSource: Type.Optional(Type.String()),
		toolsEnvStatus: Type.Optional(Type.String()),
		toolsEnvConnectedAt: Type.Optional(
			Type.Union([Type.Number(), Type.Null()]),
		),
		toolsEnvLastError: Type.Optional(Type.Union([Type.String(), Type.Null()])),
	},
	{
		description:
			"Comprehensive bot state including configuration, system prompt (SOUL.md), memory, and knowledge base.",
	},
);
export type BotGetResult = Static<typeof BotGetResultSchema>;

/**
 * Result returned by bot.update containing the modified bot record.
 */
export const BotUpdateResultSchema = Type.Object(
	{
		bot: BotRecordSchema,
	},
	{
		description:
			"Result payload returned by bot.update containing the updated bot record.",
	},
);
export type BotUpdateResult = Static<typeof BotUpdateResultSchema>;

/**
 * Result returned by bot.delete confirming bot deletion.
 */
export const BotDeleteResultSchema = Type.Object(
	{
		deleted: Type.String({
			description: "Identifier of the bot that was deleted.",
		}),
	},
	{
		description:
			"Result payload returned by bot.delete confirming deletion of the bot.",
	},
);
export type BotDeleteResult = Static<typeof BotDeleteResultSchema>;

/**
 * Result returned by chat.list containing matching chat sessions.
 */
export const ChatListResultSchema = Type.Object(
	{
		chats: Type.Array(ChatRecordSchema, {
			description: "List of chat sessions matching the query.",
		}),
	},
	{
		description:
			"Result payload returned by chat.list containing chat sessions.",
	},
);
export type ChatListResult = Static<typeof ChatListResultSchema>;

/**
 * Result returned by chat.get containing chat session details, active busy status, compaction state, paginated continuous messages, optional raw entries, and harvest notes.
 */
export const ChatGetResultSchema = Type.Object(
	{
		chat: ChatRecordSchema,
		busy: Type.Boolean({
			description:
				"True if the chat is actively executing a model turn or scheduled task.",
		}),
		compacting: Type.Boolean({
			description: "True while one or more compaction tasks are running.",
		}),
		compaction: Type.Optional(ChatCompactionSnapshotSchema),
		messages: Type.Array(TranscriptMessageViewSchema, {
			description:
				"Continuous transcript message exchange history in ascending chronological order.",
		}),
		entries: Type.Optional(
			Type.Array(RawTranscriptEntrySchema, {
				description:
					"Raw durable transcript entries, populated only when raw === true.",
			}),
		),
		hasMore: Type.Boolean({
			description:
				"True if older transcript history exists before oldestEntryId.",
		}),
		oldestEntryId: Type.Optional(
			Type.Number({
				description:
					"Entry ID cursor to pass as beforeEntryId when fetching the next older page.",
			}),
		),
		notes: Type.Array(HarvestNoteSchema, {
			description:
				"Historical harvest notes recording memory and knowledge updates from this chat.",
		}),
		tasks: Type.Optional(
			Type.Array(ChatTaskSchema, {
				description: "Chat tasks for this session.",
			}),
		),
		taskLoop: Type.Optional(ChatTaskLoopSchema),
		toolsEnvEnabled: Type.Optional(Type.Boolean()),
		toolsEnvEnabledSource: Type.Optional(Type.String()),
		effectiveToolsEnv: Type.Optional(
			Type.Union([EffectiveToolsEnvSchema, Type.Null()]),
		),
		toolsEnvBindingSource: Type.Optional(Type.String()),
		toolsEnvStatus: Type.Optional(Type.String()),
		toolsEnvConnectedAt: Type.Optional(
			Type.Union([Type.Number(), Type.Null()]),
		),
		toolsEnvLastError: Type.Optional(Type.Union([Type.String(), Type.Null()])),
	},
	{
		description:
			"Full chat session state including compaction telemetry, paginated continuous messages, optional raw entries, and harvest audit notes.",
	},
);
export type ChatGetResult = Static<typeof ChatGetResultSchema>;

/**
 * Structured runtime status record for a chat session.
 */
export const ChatStatusRecordSchema = Type.Object(
	{
		chatKey: Type.String({
			description: "Chat session routing key.",
		}),
		conversationId: Type.Number({
			description:
				"Internal durable conversation sequence ID backing this chat.",
		}),
		botId: Type.String({
			description: "Identifier of the bot participating in this chat.",
		}),
		botName: Type.String({
			description: "Display name of the participating bot.",
		}),
		model: Type.String({
			description: "Active model identifier used for turns in this chat.",
		}),
		thinking: ThinkingLevelSchema,
		tools: Type.Union(
			[
				Type.Array(Type.String(), {
					description: "List of permitted tool names or patterns.",
				}),
				Type.Literal("all", {
					description: "All registered tools are permitted.",
				}),
			],
			{
				description:
					"Permitted tools for this chat. An array is the bot allowlist, and an empty array allows no gated tools. 'all' is the default when bot.tools is omitted.",
			},
		),
		busy: Type.Boolean({
			description:
				"True if a model turn is currently in progress, false if idle.",
		}),
		entryCount: Type.Number({
			description:
				"Number of transcript entries in the active model context window.",
		}),
		totalEntryCount: Type.Number({
			description:
				"Total number of durable transcript entries across all compactions.",
		}),
		compactionCount: Type.Number({
			description:
				"Number of durable pi.compaction summary entries in the conversation transcript.",
			minimum: 0,
		}),
		compaction: ChatStatusCompactionSchema,
		harvestWatermark: Type.Number({
			description:
				"Highest transcript entry sequence number harvested into long-term memory.",
		}),
		nextWakeAt: Type.Union([Type.Number(), Type.Null()], {
			description:
				"Epoch timestamp in milliseconds of the next scheduled alarm wake, or null if no alarm is pending.",
		}),
		usage: UsageSummarySchema,
		botUsage: UsageSummarySchema,
		tasks: Type.Optional(
			Type.Object(
				{
					open: Type.Integer({
						minimum: 0,
						description: "Pending plus in-progress task count.",
					}),
					done: Type.Integer({
						minimum: 0,
						description: "Finished task count still on the chat.",
					}),
					loopRound: Type.Integer({
						minimum: 0,
						description: "Current auto-continue round.",
					}),
				},
				{ additionalProperties: false },
			),
		),
		toolsEnv: Type.Optional(
			Type.Object(
				{
					enabled: Type.Boolean(),
					enabledSource: Type.String(),
					kind: Type.Optional(Type.String()),
					envId: Type.Optional(Type.String()),
					bindingSource: Type.Optional(Type.String()),
					status: Type.Optional(Type.String()),
					connectedAt: Type.Optional(Type.Number()),
					lastError: Type.Optional(Type.String()),
				},
				{ additionalProperties: false },
			),
		),
	},
	{
		description:
			"Live runtime execution status, active model configuration, and alarm scheduling for a chat session.",
	},
);
export type ChatStatusRecord = Static<typeof ChatStatusRecordSchema>;

/**
 * Result payload returned by chat.status.
 */
export const ChatStatusResultSchema = Type.Object(
	{
		status: ChatStatusRecordSchema,
	},
	{
		description: "Live runtime status for a chat session.",
	},
);
export type ChatStatusResult = Static<typeof ChatStatusResultSchema>;

/**
 * Result returned by chat.reset confirming conversation reset.
 */
export const ChatResetResultSchema = Type.Object(
	{
		chat: ChatRecordSchema,
		reset: Type.Literal(true, {
			description:
				"Always true, confirming the conversation transcript was reset.",
		}),
	},
	{
		description:
			"Result payload returned by chat.reset confirming conversation history reset.",
	},
);
export type ChatResetResult = Static<typeof ChatResetResultSchema>;

/**
 * Result returned when a model turn completes synchronously or settles.
 */
export const TurnSettledResultSchema = Type.Object(
	{
		chatKey: Type.String({
			description: "Target chat session routing key.",
		}),
		conversationId: Type.Number({
			description:
				"Internal durable conversation sequence ID backing this chat.",
		}),
		reply: Type.String({
			description: "Final assistant text response message.",
		}),
		entryId: Type.Optional(
			Type.Number({
				description:
					"Transcript entry sequence number assigned to this completed turn.",
			}),
		),
		blocks: Type.Optional(
			Type.Array(TurnBlockSchema, {
				description:
					"Structured content blocks (thinking, tool calls, text) produced during the turn.",
			}),
		),
	},
	{
		description:
			"Result payload returned upon synchronous completion of a model turn.",
	},
);
export type TurnSettledResult = Static<typeof TurnSettledResultSchema>;

/**
 * Result payload returned by turn.submit.
 */
export const TurnSubmitResultSchema = TurnSettledResultSchema;
export type TurnSubmitResult = Static<typeof TurnSubmitResultSchema>;

/**
 * Result returned by turn.steer.
 */
export const TurnSteerResultSchema = TurnSettledResultSchema;
export type TurnSteerResult = Static<typeof TurnSteerResultSchema>;

/**
 * Result returned by turn.interrupt or turn.abort confirming turn cancellation.
 */
export const TurnInterruptResultSchema = Type.Object(
	{
		aborted: Type.Literal(true, {
			description:
				"Always true, confirming the in-progress turn was interrupted and aborted.",
		}),
		chatKey: Type.String({
			description: "Chat session routing key where the turn was aborted.",
		}),
	},
	{
		description:
			"Result payload returned by turn.interrupt or turn.abort confirming cancellation.",
	},
);
export type TurnInterruptResult = Static<typeof TurnInterruptResultSchema>;
export type TurnAbortResult = TurnInterruptResult;

/**
 * Result returned by ask_question.answer confirming the answer was delivered.
 */
export const AskQuestionAnswerResultSchema = Type.Object(
	{
		ok: Type.Literal(true, {
			description: "Always true when the answer was accepted and delivered.",
		}),
		chatKey: Type.String({
			description: "Chat session routing key that owned the tool call.",
		}),
		toolCallId: Type.String({
			description: "Tool call id that was completed.",
		}),
		answer: Type.Object(
			{
				selected: Type.Array(Type.String(), {
					description: "Selected option ids that were delivered.",
				}),
				other: Type.Optional(
					Type.String({
						description: "Free-text other answer, when provided.",
					}),
				),
			},
			{ description: "Normalized answer delivered to the tool." },
		),
	},
	{
		description:
			"Result payload returned by ask_question.answer confirming delivery.",
	},
);
export type AskQuestionAnswerResult = Static<
	typeof AskQuestionAnswerResultSchema
>;

/**
 * Summary metadata for a single virtual file (/.cadmus/SOUL.md, /.cadmus/MEMORY.md, /.cadmus/skills/bot/<slug>/SKILL.md, or /.cadmus/skills/family/<slug>/SKILL.md).
 */
export const FileListItemSchema = Type.Object(
	{
		path: Type.String({
			description:
				"Virtual file path (e.g. '/.cadmus/SOUL.md', '/.cadmus/MEMORY.md', '/.cadmus/skills/bot/topic/SKILL.md', '/.cadmus/skills/family/shared/SKILL.md').",
		}),
		kind: Type.Union(
			[
				Type.Literal("soul", {
					description: "Bot system prompt / personality instructions file.",
				}),
				Type.Literal("memory", {
					description: "Bot long-term memory file.",
				}),
				Type.Literal("skill", {
					description:
						"Skill document (/.cadmus/skills/bot/<slug>/SKILL.md or /.cadmus/skills/family/<slug>/SKILL.md).",
				}),
			],
			{
				description:
					"File classification: 'soul' (/.cadmus/SOUL.md), 'memory' (/.cadmus/MEMORY.md), or 'skill' (/.cadmus/skills/{bot,family}/<slug>/SKILL.md).",
			},
		),
		size: Type.Number({
			description: "File content size in bytes.",
		}),
		version: Type.Optional(
			Type.Number({
				description:
					"Version sequence number for optimistic concurrency control (CAS).",
			}),
		),
		scope: Type.Optional(SkillScopeSchema),
		slug: Type.Optional(
			Type.String({
				description: "Skill slug / identifier (for skill files).",
			}),
		),
		description: Type.Optional(
			Type.String({
				description: "Skill summary description (for skill files).",
			}),
		),
		category: Type.Optional(
			Type.String({
				description: "Optional categorization tag (for skill files).",
			}),
		),
	},
	{
		description: "Summary descriptor of a virtual file.",
	},
);
export type FileListItem = Static<typeof FileListItemSchema>;

/**
 * Result returned by file.list containing virtual files.
 */
export const FileListResultSchema = Type.Object(
	{
		files: Type.Array(FileListItemSchema, {
			description:
				"List of virtual files (/.cadmus/SOUL.md, /.cadmus/MEMORY.md, /.cadmus/skills/bot/<slug>/SKILL.md, and /.cadmus/skills/family/<slug>/SKILL.md).",
		}),
	},
	{
		description:
			"Result payload returned by file.list containing virtual files.",
	},
);
export type FileListResult = Static<typeof FileListResultSchema>;

/**
 * Result returned by file.read when reading a single document.
 */
export const FileReadDocResultSchema = Type.Object(
	{
		path: Type.String({
			description: "Virtual file path.",
		}),
		content: Type.String({
			description: "Full raw file content string.",
		}),
		text: Type.String({
			description: "Text content of the file (alias for content).",
		}),
		version: Type.Number({
			description:
				"Current version sequence number for optimistic concurrency control.",
		}),
		scope: Type.Optional(SkillScopeSchema),
		slug: Type.Optional(
			Type.String({
				description: "Skill slug / identifier (for skill files).",
			}),
		),
		description: Type.Optional(
			Type.String({
				description: "Skill summary description (for skill files).",
			}),
		),
		category: Type.Optional(
			Type.String({
				description: "Optional categorization tag (for skill files).",
			}),
		),
		body: Type.Optional(
			Type.String({
				description:
					"Skill markdown body without YAML frontmatter (for skill files).",
			}),
		),
	},
	{
		description: "Content and version metadata of a single virtual file.",
	},
);
export type FileReadDocResult = Static<typeof FileReadDocResultSchema>;

/**
 * Result returned by file.read: either a single document result or a file list result (when path is omitted).
 */
export const FileReadResultSchema = Type.Union(
	[FileListResultSchema, FileReadDocResultSchema],
	{
		description:
			"Result payload returned by file.read: document content or file listing.",
	},
);
export type FileReadResult = Static<typeof FileReadResultSchema>;

/**
 * Result returned by file.write: either confirming deletion (when delete is true) or returning updated file metadata.
 */
export const FileWriteResultSchema = Type.Union(
	[
		Type.Object(
			{
				deleted: Type.String({
					description: "Virtual file path that was deleted.",
				}),
			},
			{ description: "Confirmation of file deletion." },
		),
		Type.Object(
			{
				path: Type.String({
					description: "Virtual file path that was written.",
				}),
				version: Type.Number({
					description: "New version sequence number assigned after the write.",
				}),
				content: Type.Optional(
					Type.String({
						description: "Written file content string.",
					}),
				),
				scope: Type.Optional(SkillScopeSchema),
				slug: Type.Optional(
					Type.String({
						description: "Skill slug / identifier (for skill files).",
					}),
				),
				description: Type.Optional(
					Type.String({
						description: "Skill summary description (for skill files).",
					}),
				),
				category: Type.Optional(
					Type.String({
						description: "Optional categorization tag (for skill files).",
					}),
				),
				body: Type.Optional(
					Type.String({
						description: "Skill markdown body (for skill files).",
					}),
				),
			},
			{ description: "Metadata and new version of written file." },
		),
	],
	{
		description:
			"Result payload returned by file.write confirming file write or deletion.",
	},
);
export type FileWriteResult = Static<typeof FileWriteResultSchema>;

/**
 * Result returned by file.delete confirming file deletion.
 */
export const FileDeleteResultSchema = Type.Object(
	{
		deleted: Type.String({
			description: "Virtual file path that was deleted.",
		}),
	},
	{
		description:
			"Result payload returned by file.delete confirming deletion of the file.",
	},
);
export type FileDeleteResult = Static<typeof FileDeleteResultSchema>;

/**
 * Result returned by schedule.create containing the created schedule record.
 */
export const ScheduleCreateResultSchema = Type.Object(
	{
		schedule: ScheduleRecordSchema,
	},
	{
		description:
			"Result payload returned by schedule.create containing the newly registered schedule record.",
	},
);
export type ScheduleCreateResult = Static<typeof ScheduleCreateResultSchema>;

/**
 * Result returned by schedule.list containing scheduled tasks.
 */
export const ScheduleListResultSchema = Type.Object(
	{
		schedules: Type.Array(ScheduleRecordSchema, {
			description: "List of scheduled tasks.",
		}),
	},
	{
		description:
			"Result payload returned by schedule.list containing scheduled tasks.",
	},
);
export type ScheduleListResult = Static<typeof ScheduleListResultSchema>;

/**
 * Result returned by schedule.update containing the updated schedule record.
 */
export const ScheduleUpdateResultSchema = Type.Object(
	{
		schedule: ScheduleRecordSchema,
	},
	{
		description:
			"Result payload returned by schedule.update containing updated schedule settings.",
	},
);
export type ScheduleUpdateResult = Static<typeof ScheduleUpdateResultSchema>;

/**
 * Result returned by schedule.delete confirming schedule deletion.
 */
export const ScheduleDeleteResultSchema = Type.Object(
	{
		deleted: Type.String({
			description: "Identifier of the schedule that was deleted.",
		}),
	},
	{
		description:
			"Result payload returned by schedule.delete confirming deletion of the schedule.",
	},
);
export type ScheduleDeleteResult = Static<typeof ScheduleDeleteResultSchema>;

export const ChatUpdateResultSchema = Type.Object({
	chat: ChatRecordSchema,
});
export type ChatUpdateResult = Static<typeof ChatUpdateResultSchema>;

export const ChatTasksListResultSchema = Type.Object(
	{
		tasks: Type.Array(ChatTaskSchema, {
			description: "All tasks for the chat, including details.",
		}),
	},
	{ description: "Result of chat.tasks.list." },
);
export type ChatTasksListResult = Static<typeof ChatTasksListResultSchema>;

export const ChatTasksGetResultSchema = Type.Object(
	{
		task: ChatTaskSchema,
	},
	{ description: "Result of chat.tasks.get." },
);
export type ChatTasksGetResult = Static<typeof ChatTasksGetResultSchema>;

export const ToolsEnvRecordSchema = Type.Object({
	envId: Type.String(),
	kind: Type.Union([Type.Literal("just-bash"), Type.Literal("local-daemon")]),
	label: Type.Optional(Type.String()),
	persist: Type.Boolean(),
	confineToWorkspace: Type.Boolean(),
	confinementPolicy: Type.Optional(ConfinementPolicySchema),
	sharedWorkspace: Type.Optional(Type.Boolean()),
	updatedAt: Type.Number(),
	supportsConfinement: Type.Boolean(),
	connection: Type.Optional(
		Type.Object(
			{
				status: Type.Union([
					Type.Literal("connected"),
					Type.Literal("disconnected"),
				]),
				connectedAt: Type.Optional(Type.Number()),
				lastError: Type.Optional(Type.String()),
				workspacePath: Type.Optional(
					Type.String({
						description:
							"Directory reported by the connected daemon. Omitted while disconnected.",
					}),
				),
				confined: Type.Optional(
					Type.Boolean({
						description:
							"Effective confinement state of the active connection.",
					}),
				),
			},
			{ additionalProperties: false },
		),
	),
});
export type ToolsEnvRecord = Static<typeof ToolsEnvRecordSchema>;

export const AccountToolsEnvsListResultSchema = Type.Object({
	default: Type.Union([
		Type.Object({ envId: Type.String() }, { additionalProperties: false }),
		Type.Null(),
	]),
	envs: Type.Array(ToolsEnvRecordSchema),
});
export type AccountToolsEnvsListResult = Static<
	typeof AccountToolsEnvsListResultSchema
>;

export const AccountToolsEnvsCreateResultSchema = Type.Object({
	env: ToolsEnvRecordSchema,
	pairingToken: Type.Optional(Type.String()),
	expiresAt: Type.Optional(Type.Integer({ minimum: 0 })),
	command: Type.Optional(Type.String()),
});
export type AccountToolsEnvsCreateResult = Static<
	typeof AccountToolsEnvsCreateResultSchema
>;

export const AccountToolsEnvsPairResultSchema = Type.Object({
	envId: Type.String(),
	pairingToken: Type.String(),
	expiresAt: Type.Integer({ minimum: 0 }),
	command: Type.String(),
});
export type AccountToolsEnvsPairResult = Static<
	typeof AccountToolsEnvsPairResultSchema
>;

export const AccountToolsEnvsDeregisterResultSchema = Type.Object({
	deregistered: Type.String(),
});
export type AccountToolsEnvsDeregisterResult = Static<
	typeof AccountToolsEnvsDeregisterResultSchema
>;

export const AccountToolsEnvsUpdateResultSchema = Type.Object({
	env: ToolsEnvRecordSchema,
});
export type AccountToolsEnvsUpdateResult = Static<
	typeof AccountToolsEnvsUpdateResultSchema
>;

export const AccountToolsEnvsDeleteResultSchema = Type.Object({
	deleted: Type.String(),
});
export type AccountToolsEnvsDeleteResult = Static<
	typeof AccountToolsEnvsDeleteResultSchema
>;

export const FamilyUsageResultSchema = Type.Object(
	{
		range: UsageDateRangeSchema,
		startDate: Type.String(),
		endDate: Type.String(),
		timezone: Type.String(),
		totals: UsageReportTotalsSchema,
		series: Type.Array(UsageTimeSeriesPointSchema),
		models: Type.Array(UsageModelBreakdownSchema),
		availableModels: Type.Array(UsageAvailableModelSchema),
	},
	{
		additionalProperties: false,
		description: "Aggregated usage report for a bot family.",
	},
);
export type FamilyUsageResult = Static<typeof FamilyUsageResultSchema>;
