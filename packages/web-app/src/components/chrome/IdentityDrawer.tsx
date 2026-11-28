import type {
	AccountRecord,
	CredentialSummary,
	ModelInfo,
	ToolsEnvRecord,
} from "@cadmus/contract/types";
import {
	Building2,
	Check,
	Copy,
	KeyRound,
	Lock,
	LogOut,
	Palette,
	Shield,
	ShieldAlert,
	ShieldCheck,
	Terminal,
	Trash2,
	User,
	Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PersonaBadge } from "@/components/chrome/PersonaBadge";
import {
	SettingsDialog,
	type SettingsDialogTab,
} from "@/components/chrome/SettingsDialog";
import { TimezoneCombobox } from "@/components/TimezoneCombobox";
import { useCadmus } from "@/context/CadmusContext";
import { formatRemaining, useElevation } from "@/context/ElevationContext";
import { useSession } from "@/context/SessionContext";
import { useMemberships } from "@/hooks/useMemberships";
import { formatRelative } from "@/lib/format-time";
import { formatUserAgent } from "@/lib/format-ua";
import { normalizePersonaRole, type PersonaRole } from "@/lib/persona-routing";
import { selectAccount, signOut } from "@/lib/session";
import { orderSessions } from "@/lib/session-order";
import { cn } from "@/lib/utils";
import { EnvsPanel } from "@/surfaces/user/EnvsPage";
import { getTheme, setTheme, THEMES, type ThemeName } from "@/theme/theme";

type SettingsTabId =
	| "profile"
	| "workspace"
	| "envs"
	| "appearance"
	| "security";

interface SessionRow {
	id: string;
	accountId: string;
	current: boolean;
	loginMethod?: string;
	client?: "web" | "cli";
	userAgent?: string;
	ipCountry?: string;
	createdAt: number;
	lastUsedAt: number;
}

interface MethodRow {
	id: string;
	provider: string;
	display?: string;
	createdAt: number;
	lastUsedAt?: number;
}

type TimestampPref = "relative" | "clock";
type SubmitKeyPref = "enter" | "mod-enter";

const PREF_TIMESTAMPS_KEY = "cadmus.pref.timestamps";
const PREF_SUBMIT_KEY = "cadmus.pref.submitKey";

function readStoragePref<T extends string>(
	key: string,
	allowed: readonly T[],
	fallback: T,
): T {
	if (typeof localStorage === "undefined") return fallback;
	try {
		const raw = localStorage.getItem(key);
		if (raw && (allowed as readonly string[]).includes(raw)) {
			return raw as T;
		}
	} catch {
		/* private mode */
	}
	return fallback;
}

function writeStoragePref(key: string, value: string): void {
	if (typeof localStorage === "undefined") return;
	try {
		localStorage.setItem(key, value);
	} catch {
		/* private mode */
	}
}

function getInitials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return "?";
	if (parts.length === 1) return (parts[0] ?? "").slice(0, 2).toUpperCase();
	return `${parts[0]?.[0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
}

const ROLE_META: Record<PersonaRole, { label: string; hint: string }> = {
	user: {
		label: "User",
		hint: "Bots, streams & envs",
	},
	"account-admin": {
		label: "Account Admin",
		hint: "Members, providers & settings",
	},
	"super-admin": {
		label: "Super Admin",
		hint: "Platform tenants & audit",
	},
};

function formatRoleMeta(role: string): { label: string; hint: string } {
	return ROLE_META[normalizePersonaRole(role)];
}

const THEME_PALETTES: Record<
	ThemeName,
	{
		label: string;
		subtitle: string;
		bg: string;
		surface: string;
		border: string;
		text: string;
		accent: string;
	}
> = {
	dark: {
		label: "Dark",
		subtitle: "Obsidian & Amber",
		bg: "#0c0d0f",
		surface: "#131519",
		border: "#252932",
		text: "#eceef2",
		accent: "#e5a93c",
	},
	light: {
		label: "Light",
		subtitle: "Paper & Indigo",
		bg: "#f4f4f2",
		surface: "#ffffff",
		border: "#e4e4e0",
		text: "#1a1a1c",
		accent: "#3d5fd9",
	},
	sepia: {
		label: "Sepia",
		subtitle: "Warm Parchment",
		bg: "#f3ead8",
		surface: "#faf4e6",
		border: "#e0d4bc",
		text: "#3b2f1f",
		accent: "#8b5a2b",
	},
};

export function IdentityDrawer({
	open,
	onClose,
}: {
	open: boolean;
	onClose: () => void;
}) {
	const { client } = useCadmus();
	const session = useSession();
	const memberships = useMemberships();
	const elevation = useElevation();
	const principal = session.principal;
	const normalizedRole = normalizePersonaRole(principal?.role);
	const isSuperAdmin = normalizedRole === "super-admin";
	const isAccountAdmin = normalizedRole === "account-admin";

	const tabs = useMemo<ReadonlyArray<SettingsDialogTab<SettingsTabId>>>(() => {
		const list: SettingsDialogTab<SettingsTabId>[] = [
			{ id: "profile", label: "Profile", icon: User },
		];
		if (!isSuperAdmin) {
			list.push(
				{ id: "workspace", label: "Workspace", icon: Building2 },
				{ id: "envs", label: "Envs", icon: Terminal },
			);
		}
		list.push(
			{ id: "appearance", label: "Appearance", icon: Palette },
			{ id: "security", label: "Security", icon: Shield },
		);
		return list;
	}, [isSuperAdmin]);

	const [tab, setTab] = useState<SettingsTabId>("profile");
	const activeTab: SettingsTabId = tabs.some((t) => t.id === tab)
		? tab
		: "profile";

	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [editingProfileName, setEditingProfileName] = useState(false);
	const [profileNameDraft, setProfileNameDraft] = useState("");
	const [profileGivenNameDraft, setProfileGivenNameDraft] = useState("");
	const [profileFamilyNameDraft, setProfileFamilyNameDraft] = useState("");
	const [profileLocaleDraft, setProfileLocaleDraft] = useState("");
	const [profileAvatarUrlDraft, setProfileAvatarUrlDraft] = useState("");
	const [profileSaving, setProfileSaving] = useState(false);
	const [copiedUserId, setCopiedUserId] = useState(false);

	// Workspace state (lazy-loaded when workspace tab is active)
	const [loadingWorkspace, setLoadingWorkspace] = useState(false);
	const [workspaceLoaded, setWorkspaceLoaded] = useState(false);
	const [wsAccount, setWsAccount] = useState<AccountRecord | null>(null);
	const [wsCredentials, setWsCredentials] = useState<CredentialSummary[]>([]);
	const [wsModels, setWsModels] = useState<ModelInfo[]>([]);
	const [wsEnvs, setWsEnvs] = useState<ToolsEnvRecord[]>([]);
	const [wsDefaultEnvId, setWsDefaultEnvId] = useState("");
	const [wsName, setWsName] = useState("");
	const [wsTimezone, setWsTimezone] = useState("UTC");
	const [wsEditDefaultEnvId, setWsEditDefaultEnvId] = useState("");
	const [wsSaving, setWsSaving] = useState(false);
	const [wsSavedNote, setWsSavedNote] = useState<string | null>(null);

	// Appearance state
	const [theme, setThemeState] = useState<ThemeName>(() => getTheme());
	const [timestampPref, setTimestampPref] = useState<TimestampPref>(() =>
		readStoragePref(PREF_TIMESTAMPS_KEY, ["relative", "clock"], "relative"),
	);
	const [submitKeyPref, setSubmitKeyPref] = useState<SubmitKeyPref>(() =>
		readStoragePref(PREF_SUBMIT_KEY, ["enter", "mod-enter"], "enter"),
	);

	// Security state (lazy-loaded when security tab is active)
	const [sessions, setSessions] = useState<SessionRow[]>([]);
	const [methods, setMethods] = useState<MethodRow[]>([]);
	const [loadingSecurity, setLoadingSecurity] = useState(false);
	const [sessionFilter, setSessionFilter] = useState<"all" | "web" | "cli">(
		"all",
	);
	const [showAllSessions, setShowAllSessions] = useState(false);

	const loadWorkspace = useCallback(async () => {
		setLoadingWorkspace(true);
		setError(null);
		try {
			const [accRes, credRes, modRes, envRes] = await Promise.all([
				client.callRpc<{ account?: AccountRecord }>("account.get"),
				client.callRpc<{ credentials?: CredentialSummary[] }>(
					"account.credentials.list",
				),
				client.callRpc<{ models?: ModelInfo[] }>("account.models.list"),
				client.callRpc<{
					envs?: ToolsEnvRecord[];
					default?: { envId?: string } | null;
				}>("account.toolsEnvs.list"),
			]);
			if (!accRes.ok) {
				setError(accRes.error?.message ?? "Could not load workspace details.");
				return;
			}
			const account = accRes.result?.account ?? null;
			const defaultId = envRes.ok ? (envRes.result?.default?.envId ?? "") : "";
			setWsAccount(account);
			setWsCredentials(credRes.ok ? (credRes.result?.credentials ?? []) : []);
			setWsModels(modRes.ok ? (modRes.result?.models ?? []) : []);
			setWsEnvs(envRes.ok ? (envRes.result?.envs ?? []) : []);
			setWsDefaultEnvId(defaultId);
			if (account) {
				setWsName(account.name);
				setWsTimezone(account.timezone);
			}
			setWsEditDefaultEnvId(defaultId);
			setWorkspaceLoaded(true);
		} catch (err: unknown) {
			setError(
				err instanceof Error
					? err.message
					: "Could not load workspace details.",
			);
		} finally {
			setLoadingWorkspace(false);
		}
	}, [client]);

	const loadSecurity = useCallback(async () => {
		setLoadingSecurity(true);
		setError(null);
		try {
			const [sessionsRes, methodsRes] = await Promise.all([
				client.callRpc<{ sessions?: SessionRow[] }>("auth.sessions.list"),
				client.callRpc<{ methods?: MethodRow[] }>("auth.methods.list"),
			]);
			if (!sessionsRes.ok || !methodsRes.ok) {
				setError(
					sessionsRes.error?.message ??
						methodsRes.error?.message ??
						"Could not load security details.",
				);
				return;
			}
			setSessions(orderSessions(sessionsRes.result?.sessions ?? []));
			setMethods(methodsRes.result?.methods ?? []);
		} catch (err: unknown) {
			setError(
				err instanceof Error ? err.message : "Could not load security details.",
			);
		} finally {
			setLoadingSecurity(false);
		}
	}, [client]);

	useEffect(() => {
		if (!open) {
			setWorkspaceLoaded(false);
			setError(null);
			setWsSavedNote(null);
			return;
		}
		if (activeTab === "workspace" && !isSuperAdmin) {
			void loadWorkspace();
		} else if (activeTab === "security") {
			void loadSecurity();
		}
	}, [open, activeTab, isSuperAdmin, loadWorkspace, loadSecurity]);

	const handleAssumeRole = async (role: string, accountId: string) => {
		if (!session.tokens) return;
		setBusy(true);
		setError(null);
		try {
			const res = await fetch("/api/auth/assumeRole", {
				method: "POST",
				credentials: "same-origin",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${session.tokens.accessToken}`,
					Origin: window.location.origin,
				},
				body: JSON.stringify({
					id: "assume-role",
					type: "auth.assumeRole",
					payload: { role, accountId },
				}),
			});
			if (!res.ok) {
				const body = (await res.json().catch(() => null)) as {
					error?: { message?: string; code?: string };
				} | null;
				setError(
					body?.error?.message ??
						(body?.error?.code === "role_unchanged"
							? "That is already your active role."
							: "Could not switch role."),
				);
				return;
			}
			selectAccount(null);
			window.location.assign("/app/");
		} catch {
			setError("Network error while switching role.");
		} finally {
			setBusy(false);
		}
	};

	const handleWorkspaceSave = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!wsName.trim()) return;
		setError(null);
		setWsSavedNote(null);
		await elevation.runProtected(
			"save workspace settings",
			"Updates the account display name, default timezone, and account default tools environment.",
			async () => {
				setWsSaving(true);
				const res = await client.callRpc("account.update", {
					name: wsName.trim(),
					timezone: wsTimezone,
					defaultToolsEnv: wsEditDefaultEnvId
						? { envId: wsEditDefaultEnvId }
						: null,
				});
				setWsSaving(false);
				if (!res.ok) {
					setError(
						res.error?.message ?? "Could not update workspace settings.",
					);
					return;
				}
				setWsSavedNote("Workspace settings saved.");
				await loadWorkspace();
			},
		);
	};

	const handleRevokeSession = async (sessionId: string) => {
		setBusy(true);
		setError(null);
		const res = await client.callRpc("auth.sessions.revoke", { sessionId });
		setBusy(false);
		if (!res.ok) {
			setError(res.error?.message ?? "Could not revoke session.");
			return;
		}
		await loadSecurity();
	};

	const handleRevokeOthers = async () => {
		setBusy(true);
		setError(null);
		const res = await client.callRpc("auth.sessions.revokeOthers");
		setBusy(false);
		if (!res.ok) {
			setError(res.error?.message ?? "Could not sign out other sessions.");
			return;
		}
		await loadSecurity();
	};

	const handleDeleteMethod = async (methodId: string) => {
		setBusy(true);
		setError(null);
		const res = await client.callRpc("auth.methods.delete", { methodId });
		setBusy(false);
		if (!res.ok) {
			setError(res.error?.message ?? "Could not remove login method.");
			return;
		}
		await loadSecurity();
	};

	const handleSignOut = async () => {
		setBusy(true);
		const ended = await signOut();
		setBusy(false);
		if (ended) {
			window.location.assign("/login");
		} else {
			setError("Could not sign out. Check your connection and try again.");
		}
	};

	const handleCopyUserId = () => {
		if (!principal?.userId) return;
		void navigator.clipboard?.writeText(principal.userId).then(() => {
			setCopiedUserId(true);
			setTimeout(() => setCopiedUserId(false), 1800);
		});
	};

	const activeAccountId = principal?.accountId;
	const activeMembership = memberships.find(
		(m) => m.accountId === activeAccountId,
	);
	const activeWorkspaceName = activeMembership?.name ?? activeAccountId ?? "—";
	const canSwitchToAccountAdmin =
		normalizedRole === "user" &&
		Boolean(activeAccountId) &&
		Boolean(activeMembership?.roles.includes("account-admin"));

	const displayName =
		principal?.name?.trim() ||
		principal?.email?.trim() ||
		principal?.userId ||
		"Active User";
	const showEmail = Boolean(
		principal?.email && principal.email.trim() !== displayName,
	);

	const filteredSessions = useMemo(() => {
		if (sessionFilter === "all") return sessions;
		return sessions.filter((row) =>
			sessionFilter === "cli" ? row.client === "cli" : row.client !== "cli",
		);
	}, [sessions, sessionFilter]);

	const visibleSessions = showAllSessions
		? filteredSessions
		: filteredSessions.slice(0, 5);

	const configuredProvidersCount = wsCredentials.length;
	const availableModelsCount = wsModels.filter(
		(m) => m.authenticated || m.credentialConfigured,
	).length;
	const defaultEnvName =
		wsEnvs.find((e) => e.envId === wsDefaultEnvId)?.label ||
		wsDefaultEnvId ||
		"None";

	const isElevationArmed =
		typeof elevation.until === "number" && elevation.until > elevation.now;

	return (
		<SettingsDialog
			open={open}
			onClose={onClose}
			title="Settings"
			tabs={tabs}
			activeTab={activeTab}
			onTabChange={(next) => {
				setError(null);
				setTab(next);
			}}
			closeLabel="Close settings dialog"
			tabsLabel="Settings sections"
			railFooter={
				<button
					type="button"
					disabled={busy}
					onClick={() => void handleSignOut()}
					className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-text-muted transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
				>
					<LogOut className="h-3.5 w-3.5 shrink-0" />
					<span>Sign out</span>
				</button>
			}
		>
			{error ? (
				<div
					role="alert"
					className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
				>
					{error}
				</div>
			) : null}

			{activeTab === "profile" ? (
				<>
					<section className="rounded-xl border border-border bg-bg/60 p-3.5">
						<div className="flex items-start justify-between gap-3">
							<div className="flex min-w-0 items-start gap-3">
								<div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-accent/30 bg-accent/15 text-xs font-semibold text-accent">
									{principal?.avatarUrl ? (
										<img
											src={principal.avatarUrl}
											alt={displayName}
											referrerPolicy="no-referrer"
											className="h-full w-full object-cover"
										/>
									) : (
										getInitials(displayName)
									)}
								</div>
								<div className="min-w-0 flex-1">
									{editingProfileName ? (
										<form
											onSubmit={(e) => {
												e.preventDefault();
												const nextName = profileNameDraft.trim();
												if (!nextName || profileSaving) return;
												setProfileSaving(true);
												setError(null);
												void client
													.callRpc<{
														userId: string;
														name: string;
														givenName?: string;
														familyName?: string;
														avatarUrl?: string;
														locale?: string;
													}>("user.update", {
														name: nextName,
														givenName: profileGivenNameDraft.trim(),
														familyName: profileFamilyNameDraft.trim(),
														locale: profileLocaleDraft.trim(),
														avatarUrl: profileAvatarUrlDraft.trim(),
													})
													.then((res) => {
														if (!res.ok) {
															setError(
																res.error?.message ??
																	"Could not update profile.",
															);
															return;
														}
														session.updatePrincipalProfile?.({
															name: res.result?.name ?? nextName,
															givenName: res.result?.givenName,
															familyName: res.result?.familyName,
															avatarUrl: res.result?.avatarUrl,
															locale: res.result?.locale,
														});
														setEditingProfileName(false);
													})
													.finally(() => setProfileSaving(false));
											}}
											className="space-y-2"
										>
											<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
												<input
													aria-label="Display name"
													placeholder="Display name"
													value={profileNameDraft}
													onChange={(e) => setProfileNameDraft(e.target.value)}
													maxLength={120}
													disabled={profileSaving}
													className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text outline-none focus:border-accent sm:col-span-2"
												/>
												<input
													aria-label="Given name"
													placeholder="Given name"
													value={profileGivenNameDraft}
													onChange={(e) =>
														setProfileGivenNameDraft(e.target.value)
													}
													maxLength={120}
													disabled={profileSaving}
													className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text outline-none focus:border-accent"
												/>
												<input
													aria-label="Family name"
													placeholder="Family name"
													value={profileFamilyNameDraft}
													onChange={(e) =>
														setProfileFamilyNameDraft(e.target.value)
													}
													maxLength={120}
													disabled={profileSaving}
													className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text outline-none focus:border-accent"
												/>
												<input
													aria-label="Locale"
													placeholder="Locale (e.g. en)"
													value={profileLocaleDraft}
													onChange={(e) =>
														setProfileLocaleDraft(e.target.value)
													}
													maxLength={32}
													disabled={profileSaving}
													className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text outline-none focus:border-accent"
												/>
												<input
													aria-label="Avatar URL"
													placeholder="Avatar URL"
													value={profileAvatarUrlDraft}
													onChange={(e) =>
														setProfileAvatarUrlDraft(e.target.value)
													}
													maxLength={2048}
													disabled={profileSaving}
													className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text outline-none focus:border-accent"
												/>
											</div>
											<div className="flex flex-wrap items-center gap-2">
												<button
													type="submit"
													disabled={profileSaving || !profileNameDraft.trim()}
													className="inline-flex h-8 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-on-accent disabled:opacity-50"
												>
													{profileSaving ? "Saving…" : "Save"}
												</button>
												<button
													type="button"
													disabled={profileSaving}
													onClick={() => setEditingProfileName(false)}
													className="inline-flex h-8 items-center rounded-lg border border-border px-2.5 text-xs text-text-muted hover:text-text"
												>
													Cancel
												</button>
											</div>
										</form>
									) : (
										<div className="flex items-center gap-2">
											<div className="truncate text-sm font-semibold text-text">
												{displayName}
											</div>
											<button
												type="button"
												onClick={() => {
													setProfileNameDraft(
														principal?.name?.trim() || displayName,
													);
													setProfileGivenNameDraft(
														principal?.givenName?.trim() || "",
													);
													setProfileFamilyNameDraft(
														principal?.familyName?.trim() || "",
													);
													setProfileLocaleDraft(
														principal?.locale?.trim() || "",
													);
													setProfileAvatarUrlDraft(
														principal?.avatarUrl?.trim() || "",
													);
													setEditingProfileName(true);
												}}
												className="rounded px-1.5 py-0.5 text-[11px] font-medium text-accent hover:bg-accent/10"
											>
												Edit
											</button>
										</div>
									)}
									{showEmail ? (
										<div className="truncate text-xs text-text-muted">
											{principal?.email}
										</div>
									) : null}
									{principal?.givenName ||
									principal?.familyName ||
									principal?.locale ? (
										<div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-text-muted">
											{principal.givenName || principal.familyName ? (
												<span>
													{[principal.givenName, principal.familyName]
														.filter(Boolean)
														.join(" ")}
												</span>
											) : null}
											{principal.locale ? (
												<span>Locale: {principal.locale}</span>
											) : null}
										</div>
									) : null}
									<div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-muted">
										<span>
											Workspace:{" "}
											<span className="font-medium text-text">
												{activeWorkspaceName}
											</span>
										</span>
										{principal?.userId ? (
											<span className="inline-flex items-center gap-1">
												<span>ID:</span>
												<span className="font-mono text-text">
													{principal.userId}
												</span>
												<button
													type="button"
													onClick={handleCopyUserId}
													aria-label="Copy User ID"
													className="inline-flex items-center rounded p-0.5 text-text-muted transition hover:bg-surface-raised hover:text-text"
												>
													{copiedUserId ? (
														<Check className="h-3 w-3 text-status-done" />
													) : (
														<Copy className="h-3 w-3" />
													)}
												</button>
											</span>
										) : null}
									</div>
								</div>
							</div>
							<PersonaBadge persona={principal?.role} />
						</div>
					</section>

					{memberships.length > 0 ? (
						<section
							aria-label="Workspace and role switcher"
							className="space-y-2.5"
						>
							<div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
								<Users className="h-3.5 w-3.5" />
								<span>Workspace &amp; Role</span>
							</div>
							<div className="space-y-2.5">
								{memberships.map((membership) => (
									<div
										key={membership.accountId}
										className="overflow-hidden rounded-xl border border-border bg-bg/40"
									>
										<div className="flex items-center justify-between gap-2 border-b border-border/70 bg-surface-raised/40 px-3 py-2">
											<span className="truncate text-xs font-semibold text-text">
												{membership.name}
											</span>
											<span className="truncate font-mono text-[11px] text-text-muted">
												{membership.accountId}
											</span>
										</div>
										<div className="divide-y divide-border/60">
											{membership.roles.map((role) => {
												const isCurrent =
													role === principal?.role &&
													membership.accountId === activeAccountId;
												const sameRoleDifferentAccount =
													role === principal?.role &&
													membership.accountId !== activeAccountId;
												const meta = formatRoleMeta(role);
												return (
													<button
														key={`${membership.accountId}:${role}`}
														type="button"
														disabled={busy || isCurrent}
														onClick={() => {
															if (sameRoleDifferentAccount) {
																selectAccount(membership.accountId);
																window.location.reload();
															} else {
																void handleAssumeRole(
																	role,
																	membership.accountId,
																);
															}
														}}
														className="flex min-h-tap w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-surface-raised/60 disabled:cursor-default disabled:hover:bg-transparent"
													>
														<span className="min-w-0">
															<span className="block font-medium text-text">
																{meta.label}
															</span>
															<span className="block text-[11px] text-text-muted">
																{meta.hint}
															</span>
														</span>
														{isCurrent ? (
															<span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent">
																<Check className="h-3 w-3" />
																Active
															</span>
														) : (
															<span className="shrink-0 text-[11px] font-medium text-accent">
																Switch
															</span>
														)}
													</button>
												);
											})}
										</div>
									</div>
								))}
							</div>
						</section>
					) : null}

					<div className="pt-1 sm:hidden">
						<button
							type="button"
							disabled={busy}
							onClick={() => void handleSignOut()}
							className="flex min-h-tap w-full items-center justify-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-4 text-xs font-semibold text-destructive transition hover:bg-destructive/15 disabled:opacity-50"
						>
							<LogOut className="h-3.5 w-3.5" />
							Sign out
						</button>
					</div>
				</>
			) : null}

			{activeTab === "workspace" && !isSuperAdmin ? (
				<section aria-label="Workspace settings" className="space-y-4">
					{loadingWorkspace && !workspaceLoaded ? (
						<p className="text-xs text-text-muted">Loading workspace…</p>
					) : (
						<>
							<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
								<div className="rounded-xl border border-border bg-bg/50 p-3">
									<div className="text-[11px] text-text-muted">Account ID</div>
									<div className="mt-1 truncate font-mono text-xs text-text">
										{wsAccount?.id ?? activeAccountId ?? "—"}
									</div>
								</div>
								<div className="rounded-xl border border-border bg-bg/50 p-3">
									<div className="text-[11px] text-text-muted">
										AI Providers
									</div>
									<div className="mt-1 text-xs font-medium text-text">
										{configuredProvidersCount} configured ·{" "}
										{availableModelsCount} available{" "}
										{availableModelsCount === 1 ? "model" : "models"}
									</div>
								</div>
							</div>

							{isAccountAdmin ? (
								<form
									onSubmit={(e) => void handleWorkspaceSave(e)}
									className="space-y-3 rounded-xl border border-border bg-bg/40 p-3.5"
								>
									<div className="text-xs font-semibold uppercase tracking-wide text-text-muted">
										Workspace Configuration
									</div>
									{wsSavedNote ? (
										<div className="rounded-lg border border-status-done/40 bg-status-done/10 px-3 py-1.5 text-xs text-status-done">
											{wsSavedNote}
										</div>
									) : null}
									<label className="block space-y-1">
										<span className="text-[11px] font-medium text-text-muted">
											Account Name
										</span>
										<input
											type="text"
											value={wsName}
											onChange={(e) => setWsName(e.target.value)}
											disabled={wsSaving}
											className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text outline-none focus:border-accent"
										/>
									</label>
									<div className="space-y-1">
										<span className="block text-[11px] font-medium text-text-muted">
											Default Timezone
										</span>
										<TimezoneCombobox
											value={wsTimezone}
											onChange={setWsTimezone}
											disabled={wsSaving}
											label="Default Timezone"
											className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text outline-none focus:border-accent"
										/>
									</div>
									<label className="block space-y-1">
										<span className="text-[11px] font-medium text-text-muted">
											Default Tools Env
										</span>
										<select
											value={wsEditDefaultEnvId}
											onChange={(e) => setWsEditDefaultEnvId(e.target.value)}
											disabled={wsSaving}
											className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text outline-none focus:border-accent"
										>
											<option value="">None</option>
											{wsEnvs.map((env) => (
												<option key={env.envId} value={env.envId}>
													{env.label || env.envId}
												</option>
											))}
										</select>
									</label>
									<div className="flex justify-end pt-1">
										<button
											type="submit"
											disabled={wsSaving || !wsName.trim()}
											className="inline-flex min-h-tap items-center justify-center rounded-lg bg-accent px-4 text-xs font-semibold text-on-accent transition hover:opacity-90 disabled:opacity-50"
										>
											{wsSaving ? "Saving…" : "Save changes"}
										</button>
									</div>
								</form>
							) : (
								<div className="space-y-3 rounded-xl border border-border bg-bg/40 p-3.5">
									<div className="text-xs font-semibold uppercase tracking-wide text-text-muted">
										Workspace Defaults
									</div>
									<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
										<div>
											<div className="text-[11px] text-text-muted">
												Account Name
											</div>
											<div className="mt-0.5 truncate text-xs font-medium text-text">
												{wsAccount?.name ?? activeWorkspaceName}
											</div>
										</div>
										<div>
											<div className="text-[11px] text-text-muted">
												Default Timezone
											</div>
											<div className="mt-0.5 truncate text-xs font-medium text-text">
												{wsAccount?.timezone ?? "UTC"}
											</div>
										</div>
										<div>
											<div className="text-[11px] text-text-muted">
												Default Tools Env
											</div>
											<div className="mt-0.5 truncate text-xs font-medium text-text">
												{defaultEnvName}
											</div>
										</div>
									</div>
									{canSwitchToAccountAdmin && activeAccountId ? (
										<div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3">
											<span className="text-[11px] text-text-muted">
												Switch to Account Admin to edit workspace settings.
											</span>
											<button
												type="button"
												disabled={busy}
												onClick={() =>
													void handleAssumeRole(
														"account-admin",
														activeAccountId,
													)
												}
												className="shrink-0 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent transition hover:bg-accent/15 disabled:opacity-50"
											>
												Switch to Account Admin
											</button>
										</div>
									) : null}
								</div>
							)}
						</>
					)}
				</section>
			) : null}

			{activeTab === "envs" && !isSuperAdmin ? <EnvsPanel embedded /> : null}

			{activeTab === "appearance" ? (
				<div className="space-y-5">
					<section aria-label="Theme" className="space-y-2.5">
						<div className="flex items-center justify-between gap-2">
							<div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
								<Palette className="h-3.5 w-3.5" />
								<span>Theme</span>
							</div>
							<span className="text-[11px] text-text-muted">
								Saved locally in this browser.
							</span>
						</div>
						<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
							{THEMES.map((option) => {
								const p = THEME_PALETTES[option];
								const active = theme === option;
								return (
									<button
										key={option}
										type="button"
										onClick={() => {
											setTheme(option);
											setThemeState(option);
										}}
										className={cn(
											"flex flex-col rounded-xl border p-2.5 text-left transition",
											active
												? "border-accent bg-accent/10"
												: "border-border bg-bg/50 hover:border-text-muted/40",
										)}
									>
										<div
											className="mb-2 flex h-12 w-full items-center gap-1.5 rounded-lg border p-2"
											style={{
												backgroundColor: p.bg,
												borderColor: p.border,
											}}
										>
											<div
												className="h-full w-6 rounded border"
												style={{
													backgroundColor: p.surface,
													borderColor: p.border,
												}}
											/>
											<div className="flex flex-1 flex-col gap-1">
												<div
													className="h-1.5 w-3/4 rounded-full"
													style={{ backgroundColor: p.text, opacity: 0.8 }}
												/>
												<div
													className="h-1.5 w-1/2 rounded-full"
													style={{ backgroundColor: p.accent }}
												/>
											</div>
										</div>
										<div className="flex items-center justify-between gap-1">
											<span className="text-xs font-semibold text-text">
												{p.label}
											</span>
											{active ? (
												<Check className="h-3.5 w-3.5 text-accent" />
											) : null}
										</div>
										<span className="text-[11px] text-text-muted">
											{p.subtitle}
										</span>
									</button>
								);
							})}
						</div>
					</section>

					<section aria-label="Browser preferences" className="space-y-3">
						<div className="text-xs font-semibold uppercase tracking-wide text-text-muted">
							Preferences
						</div>

						<div className="flex flex-col gap-2 rounded-xl border border-border bg-bg/50 p-3 sm:flex-row sm:items-center sm:justify-between">
							<div>
								<div className="text-xs font-medium text-text">
									Message timestamps
								</div>
								<div className="text-[11px] text-text-muted">
									How timestamps appear in bot streams
								</div>
							</div>
							<div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
								{(
									[
										{ id: "relative", label: "Relative" },
										{ id: "clock", label: "Clock" },
									] as const
								).map((opt) => (
									<button
										key={opt.id}
										type="button"
										onClick={() => {
											setTimestampPref(opt.id);
											writeStoragePref(PREF_TIMESTAMPS_KEY, opt.id);
										}}
										className={cn(
											"rounded-md px-2.5 py-1 text-[11px] font-medium transition",
											timestampPref === opt.id
												? "bg-accent/15 text-accent"
												: "text-text-muted hover:text-text",
										)}
									>
										{opt.label}
									</button>
								))}
							</div>
						</div>

						<div className="flex flex-col gap-2 rounded-xl border border-border bg-bg/50 p-3 sm:flex-row sm:items-center sm:justify-between">
							<div>
								<div className="text-xs font-medium text-text">
									Composer submit key
								</div>
								<div className="text-[11px] text-text-muted">
									Keyboard shortcut to send messages
								</div>
							</div>
							<div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
								{(
									[
										{ id: "enter", label: "Enter to send" },
										{ id: "mod-enter", label: "Cmd/Ctrl + Enter" },
									] as const
								).map((opt) => (
									<button
										key={opt.id}
										type="button"
										onClick={() => {
											setSubmitKeyPref(opt.id);
											writeStoragePref(PREF_SUBMIT_KEY, opt.id);
										}}
										className={cn(
											"rounded-md px-2.5 py-1 text-[11px] font-medium transition",
											submitKeyPref === opt.id
												? "bg-accent/15 text-accent"
												: "text-text-muted hover:text-text",
										)}
									>
										{opt.label}
									</button>
								))}
							</div>
						</div>
					</section>
				</div>
			) : null}

			{activeTab === "security" ? (
				<>
					{elevation.eligible ? (
						<section
							aria-label="Admin mode elevation"
							className="rounded-xl border border-border bg-bg/60 p-3.5"
						>
							<div className="flex items-center justify-between gap-3">
								<div className="flex items-center gap-2.5">
									{isElevationArmed ? (
										<ShieldCheck className="h-4 w-4 shrink-0 text-status-needs-you" />
									) : (
										<ShieldAlert className="h-4 w-4 shrink-0 text-text-muted" />
									)}
									<div>
										<div className="text-xs font-semibold text-text">
											{isElevationArmed
												? `Admin mode armed (${formatRemaining(
														(elevation.until as number) - elevation.now,
													)})`
												: "Read-only"}
										</div>
										<div className="text-[11px] text-text-muted">
											{isElevationArmed
												? "Protected admin mutations are unlocked."
												: "Arm admin mode for 15 minutes to make protected changes."}
										</div>
									</div>
								</div>
								{isElevationArmed ? (
									<button
										type="button"
										disabled={elevation.busy}
										onClick={() => void elevation.toggle(false)}
										className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-text hover:bg-surface-raised disabled:opacity-50"
									>
										<Lock className="h-3 w-3" />
										Lock now
									</button>
								) : (
									<button
										type="button"
										disabled={elevation.busy}
										onClick={() => void elevation.toggle(true)}
										className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-accent/40 bg-accent/15 px-2.5 py-1.5 text-xs font-semibold text-accent hover:bg-accent/20 disabled:opacity-50"
									>
										Arm 15m
									</button>
								)}
							</div>
						</section>
					) : null}

					{methods.length > 0 ? (
						<section aria-label="Login methods" className="space-y-2">
							<div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
								<KeyRound className="h-3.5 w-3.5" />
								<span>Login methods</span>
							</div>
							<ul className="space-y-1.5">
								{methods.map((method) => (
									<li
										key={method.id}
										className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg/50 px-3 py-2 text-xs"
									>
										<div className="min-w-0">
											<div className="flex items-center gap-2">
												<span className="font-medium capitalize text-text">
													{method.provider}
												</span>
												<span className="text-[11px] text-text-muted">·</span>
												<span className="text-[11px] text-text-muted">
													{method.lastUsedAt
														? `Last used ${formatRelative(method.lastUsedAt)}`
														: `Added ${formatRelative(method.createdAt)}`}
												</span>
											</div>
											<div className="truncate text-[11px] text-text-muted">
												{method.display ?? method.id}
											</div>
										</div>
										<button
											type="button"
											disabled={busy || methods.length <= 1}
											onClick={() => void handleDeleteMethod(method.id)}
											aria-label={`Delete ${method.provider} login method`}
											className="inline-flex shrink-0 items-center gap-1 rounded border border-border px-2 py-1 text-[11px] text-text-muted hover:border-destructive/50 hover:text-destructive disabled:opacity-40"
										>
											<Trash2 className="h-3 w-3" />
											Remove
										</button>
									</li>
								))}
							</ul>
							{methods.length <= 1 ? (
								<p className="text-[11px] text-text-muted">
									At least one active sign-in method is required.
								</p>
							) : null}
						</section>
					) : null}

					<section aria-label="Active sessions" className="space-y-2.5">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
								<Shield className="h-3.5 w-3.5" />
								<span>Active sessions ({filteredSessions.length})</span>
							</div>
							<div className="flex items-center gap-2">
								<div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
									{(
										[
											{ id: "all", label: "All" },
											{ id: "web", label: "Web" },
											{ id: "cli", label: "CLI" },
										] as const
									).map((pill) => (
										<button
											key={pill.id}
											type="button"
											onClick={() => {
												setSessionFilter(pill.id);
												setShowAllSessions(false);
											}}
											className={cn(
												"rounded-md px-2 py-0.5 text-[11px] font-medium transition",
												sessionFilter === pill.id
													? "bg-accent/15 text-accent"
													: "text-text-muted hover:text-text",
											)}
										>
											{pill.label}
										</button>
									))}
								</div>
								{sessions.some((s) => !s.current) ? (
									<button
										type="button"
										disabled={busy}
										onClick={() => void handleRevokeOthers()}
										className="text-[11px] font-medium text-accent hover:underline disabled:opacity-50"
									>
										Sign out others
									</button>
								) : null}
							</div>
						</div>

						{loadingSecurity ? (
							<p className="text-xs text-text-muted">Loading sessions…</p>
						) : filteredSessions.length === 0 ? (
							<p className="text-xs text-text-muted">
								{sessionFilter === "all"
									? "No active sessions."
									: `No ${sessionFilter === "cli" ? "CLI" : "Web"} sessions.`}
							</p>
						) : (
							<ul className="space-y-1.5">
								{visibleSessions.map((row) => (
									<li
										key={row.id}
										className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg/50 px-3 py-2 text-xs"
									>
										<div className="min-w-0 flex-1">
											<div className="flex items-center gap-2">
												<span
													title={row.userAgent ?? undefined}
													className="truncate font-medium text-text"
												>
													{row.userAgent
														? formatUserAgent(row.userAgent)
														: row.client === "cli"
															? "Cadmus CLI"
															: "Web session"}
												</span>
												{row.current ? (
													<span className="inline-flex shrink-0 items-center rounded-full border border-accent/40 bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">
														This session
													</span>
												) : null}
											</div>
											<div className="mt-0.5 truncate text-[11px] text-text-muted">
												{row.client === "cli" ? "CLI" : "Web"}
												{row.loginMethod ? ` · ${row.loginMethod}` : ""}
												{row.ipCountry ? ` · ${row.ipCountry}` : ""}
												{" · "}Last active {formatRelative(row.lastUsedAt)}
												{" · "}Started {formatRelative(row.createdAt)}
											</div>
										</div>
										{!row.current ? (
											<button
												type="button"
												disabled={busy}
												onClick={() => void handleRevokeSession(row.id)}
												className="shrink-0 rounded border border-border px-2 py-1 text-[11px] text-text-muted hover:border-destructive/50 hover:text-destructive disabled:opacity-50"
											>
												Revoke
											</button>
										) : null}
									</li>
								))}
							</ul>
						)}

						{filteredSessions.length > 5 ? (
							<button
								type="button"
								onClick={() => setShowAllSessions((prev) => !prev)}
								className="text-xs font-medium text-accent hover:underline"
							>
								{showAllSessions
									? "Show 5"
									: `Show all ${filteredSessions.length} sessions`}
							</button>
						) : null}
					</section>
				</>
			) : null}
		</SettingsDialog>
	);
}
