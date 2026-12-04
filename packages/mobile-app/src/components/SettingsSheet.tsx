import type {
	AccountAuditEvent,
	AccountMember,
	AccountRecord,
	CredentialSummary,
} from "@cadmus/contract/types";
import {
	ChevronLeft,
	ChevronRight,
	LogOut,
	type LucideIcon,
	X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SettingsTabContent } from "@/components/settings/SettingsPanels";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import { useSession } from "@/context/SessionContext";
import { cn } from "@/lib/cn";
import { usePrototypeUi } from "@/lib/prototype-state";
import { currentAccessToken, signOut } from "@/lib/session";
import {
	applyThemePreference,
	cloneDraft,
	defaultTabForRole,
	draftsEqual,
	isAdminOnlyTab,
	isTabForRole,
	isUserPrefTab,
	loadMemberPrefs,
	type SettingsDraftBundle,
	type SettingsTabId,
	saveMemberPrefs,
	settingsTabsForRole,
} from "@/lib/settings-model";
import { useDisplayRole } from "@/lib/use-display-role";

function MobileTabRow({
	icon: Icon,
	label,
	hint,
	onClick,
}: {
	icon: LucideIcon;
	label: string;
	hint: string;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			className="tap-row flex w-full items-center gap-3 px-4 text-left transition hover:bg-ink-wash"
		>
			<span className="flex size-10 items-center justify-center rounded-xl bg-ink-wash text-muted">
				<Icon className="size-5" aria-hidden />
			</span>
			<span className="min-w-0 flex-1">
				<span className="block text-[15px] font-medium text-text">{label}</span>
				<span className="block text-sm text-muted">{hint}</span>
			</span>
			<ChevronRight className="size-4 text-muted" aria-hidden />
		</button>
	);
}

function buildInitialDraft(
	displayName: string,
	account: AccountRecord | null,
): SettingsDraftBundle {
	return {
		member: loadMemberPrefs(displayName),
		profile: {
			name: account?.name?.trim() || displayName,
			timezone: account?.timezone?.trim() || "UTC",
		},
		elevation: { armed: false },
		inviteEmail: "",
	};
}

export function SettingsSheet() {
	const { settingsOpen, closeSettings } = usePrototypeUi();
	const { principal } = useSession();
	const role = useDisplayRole();
	const { client, connectionStatus } = useMemberWorkspace();

	const tabs = useMemo(() => settingsTabsForRole(role), [role]);
	const isAdmin = role === "account-admin";
	const prefTabs = useMemo(
		() => tabs.filter((tab) => isUserPrefTab(tab.id)),
		[tabs],
	);
	const governanceTabs = useMemo(
		() => (isAdmin ? tabs.filter((tab) => isAdminOnlyTab(tab.id)) : []),
		[tabs, isAdmin],
	);

	const accountName =
		principal?.name?.trim() ||
		principal?.email?.trim() ||
		principal?.accountId ||
		"Cadmus";

	const [activeTab, setActiveTab] = useState<SettingsTabId>(() =>
		defaultTabForRole(role),
	);
	/** Phone keeps list chrome until a row is opened. */
	const [mobileDetail, setMobileDetail] = useState(false);
	const [account, setAccount] = useState<AccountRecord | null>(null);
	const [baseline, setBaseline] = useState<SettingsDraftBundle>(() =>
		buildInitialDraft(accountName, null),
	);
	const [draft, setDraft] = useState<SettingsDraftBundle>(() =>
		buildInitialDraft(accountName, null),
	);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [members, setMembers] = useState<AccountMember[]>([]);
	const [credentials, setCredentials] = useState<CredentialSummary[]>([]);
	const [auditEvents, setAuditEvents] = useState<AccountAuditEvent[]>([]);
	const [loadState, setLoadState] = useState<
		"idle" | "loading" | "ready" | "error"
	>("idle");
	const [loadError, setLoadError] = useState<string | null>(null);

	const dirty = !draftsEqual(draft, baseline);

	useEffect(() => {
		if (!settingsOpen) return;
		setActiveTab((prev) =>
			isTabForRole(role, prev) ? prev : defaultTabForRole(role),
		);
		setMobileDetail(false);
		setError(null);
		const initial = buildInitialDraft(accountName, null);
		setBaseline(initial);
		setDraft(cloneDraft(initial));
		applyThemePreference(initial.member.theme);
	}, [settingsOpen, role, accountName]);

	const loadAccountSurface = useCallback(async () => {
		if (!isAdmin) {
			setLoadState("ready");
			setLoadError(null);
			return;
		}
		setLoadState("loading");
		setLoadError(null);
		try {
			const accRes = await client.callRpc<{
				account: AccountRecord;
				members: AccountMember[];
				credentials: CredentialSummary[];
			}>("account.get");
			if (!accRes.ok || !accRes.result?.account) {
				throw new Error(
					accRes.error?.message ?? "Could not load account settings.",
				);
			}
			const result = accRes.result;
			setAccount(result.account);
			setMembers(result.members ?? []);
			setCredentials(result.credentials ?? []);
			setBaseline((prev) => {
				const next: SettingsDraftBundle = {
					...prev,
					profile: {
						name: result.account.name,
						timezone: result.account.timezone || "UTC",
					},
				};
				setDraft((d) => {
					if (draftsEqual(d, prev)) return cloneDraft(next);
					return {
						...d,
						profile: {
							name: d.profile.name || result.account.name,
							timezone: d.profile.timezone || result.account.timezone || "UTC",
						},
					};
				});
				return next;
			});
			try {
				const audit = await client.callRpc<{ events: AccountAuditEvent[] }>(
					"account.audit.list",
					{ limit: 25 },
				);
				setAuditEvents(audit.ok ? (audit.result?.events ?? []) : []);
			} catch {
				setAuditEvents([]);
			}
			setLoadState("ready");
		} catch (err) {
			setLoadState("error");
			setLoadError(
				err instanceof Error ? err.message : "Could not load account settings.",
			);
		}
	}, [client, isAdmin]);

	useEffect(() => {
		if (!settingsOpen) return;
		void loadAccountSurface();
	}, [settingsOpen, loadAccountSurface]);

	const handleSignOut = () => {
		closeSettings();
		const token = currentAccessToken()?.accessToken;
		void signOut(token).finally(() => {
			window.location.replace("/login?next=/app");
		});
	};

	const handleCancel = () => {
		setDraft(cloneDraft(baseline));
		applyThemePreference(baseline.member.theme);
		setError(null);
		setMobileDetail(false);
		closeSettings();
	};

	const handleApply = async () => {
		setBusy(true);
		setError(null);
		try {
			saveMemberPrefs(draft.member);
			applyThemePreference(draft.member.theme);

			const nextDisplayName = draft.member.displayName.trim();
			if (
				nextDisplayName &&
				nextDisplayName !== baseline.member.displayName.trim()
			) {
				const res = await client.callRpc("user.update", {
					name: nextDisplayName,
				});
				if (!res.ok) {
					throw new Error(res.error?.message ?? "Profile update failed.");
				}
			}

			if (isAdmin) {
				const profileChanged =
					draft.profile.name !== baseline.profile.name ||
					draft.profile.timezone !== baseline.profile.timezone;
				if (profileChanged) {
					const res = await client.callRpc("account.update", {
						name: draft.profile.name.trim() || undefined,
						timezone: draft.profile.timezone.trim() || undefined,
					});
					if (!res.ok) {
						throw new Error(res.error?.message ?? "Account update failed.");
					}
				}
				if (draft.elevation.armed !== baseline.elevation.armed) {
					const res = draft.elevation.armed
						? await client.callRpc("auth.elevate")
						: await client.callRpc("auth.elevation.end");
					if (!res.ok) {
						throw new Error(res.error?.message ?? "Elevation change failed.");
					}
				}
				const invite = draft.inviteEmail.trim();
				if (invite) {
					const res = await client.callRpc("account.members.invite", {
						email: invite,
						roles: ["user"],
					});
					if (!res.ok) {
						throw new Error(res.error?.message ?? "Invite failed.");
					}
				}
			}

			const nextBaseline = cloneDraft({
				...draft,
				inviteEmail: "",
			});
			setBaseline(nextBaseline);
			setDraft(nextBaseline);
			setMobileDetail(false);
			closeSettings();
		} catch (err) {
			setError(
				err instanceof Error ? err.message : "Could not apply settings.",
			);
		} finally {
			setBusy(false);
		}
	};

	if (!settingsOpen) return null;

	const activeDef = tabs.find((t) => t.id === activeTab) ?? tabs[0];
	const showMobileList = !mobileDetail;

	const content = activeDef ? (
		<SettingsTabContent
			tab={activeDef.id}
			draft={draft}
			onDraftChange={setDraft}
			members={members}
			credentials={credentials}
			auditEvents={auditEvents}
			loadState={loadState}
			loadError={loadError}
		/>
	) : null;

	const footer = (
		<div className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-4 py-3">
			<button
				type="button"
				disabled={busy}
				onClick={handleCancel}
				className="tap-row rounded-xl px-4 text-sm font-medium text-muted transition hover:bg-ink-wash hover:text-text disabled:opacity-50"
			>
				Cancel
			</button>
			<button
				type="button"
				disabled={busy || !dirty}
				onClick={() => void handleApply()}
				className="tap-row rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent transition hover:brightness-105 disabled:opacity-40"
			>
				{busy ? "Applying…" : "Apply"}
			</button>
		</div>
	);

	return (
		<div className="fixed inset-0 z-40 flex items-end justify-center md:items-center md:p-6">
			<button
				type="button"
				aria-label="Close settings"
				className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
				onClick={handleCancel}
			/>
			<section
				role="dialog"
				aria-modal="true"
				aria-labelledby="settings-title"
				className="anim-slide-up relative flex max-h-[min(92dvh,760px)] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-border bg-surface shadow-2xl md:max-w-3xl md:rounded-3xl"
			>
				<header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 pt-5 pb-4">
					<div className="min-w-0">
						<p className="text-xs font-medium tracking-wide text-accent uppercase">
							{isAdmin ? "Account admin settings" : "Member settings"}
						</p>
						<h2
							id="settings-title"
							className="font-display mt-1 text-xl font-semibold tracking-tight"
						>
							{account?.name?.trim() || accountName}
						</h2>
						<p className="mt-1 text-sm text-muted">
							Active hat: {role} · {connectionStatus}
						</p>
					</div>
					<button
						type="button"
						onClick={handleCancel}
						className="flex size-10 items-center justify-center rounded-full bg-ink-wash text-muted hover:text-text"
						aria-label="Close"
					>
						<X className="size-5" />
					</button>
				</header>

				{error ? (
					<div
						role="alert"
						className="shrink-0 border-b border-danger/30 bg-danger/10 px-5 py-2 text-sm text-danger"
					>
						{error}
					</div>
				) : null}

				{/* Mobile: keep current list chrome; drill into tab content */}
				<div className="flex min-h-0 flex-1 flex-col md:hidden">
					{showMobileList ? (
						<div className="min-h-0 flex-1 overflow-y-auto pb-2">
							<p className="px-5 pt-4 pb-2 text-xs font-medium tracking-wide text-muted uppercase">
								Preferences
							</p>
							<div className="divide-y divide-border/70">
								{prefTabs.map((tab) => (
									<MobileTabRow
										key={tab.id}
										icon={tab.icon}
										label={tab.label}
										hint={tab.hint}
										onClick={() => {
											setActiveTab(tab.id);
											setMobileDetail(true);
										}}
									/>
								))}
							</div>
							{governanceTabs.length > 0 ? (
								<>
									<p className="px-5 pt-5 pb-2 text-xs font-medium tracking-wide text-muted uppercase">
										Account governance
									</p>
									<div className="divide-y divide-border/70">
										{governanceTabs.map((tab) => (
											<MobileTabRow
												key={tab.id}
												icon={tab.icon}
												label={tab.label}
												hint={tab.hint}
												onClick={() => {
													setActiveTab(tab.id);
													setMobileDetail(true);
												}}
											/>
										))}
									</div>
								</>
							) : null}
							<p className="px-5 pt-5 pb-2 text-xs font-medium tracking-wide text-muted uppercase">
								Session
							</p>
							<button
								type="button"
								className="tap-row flex w-full items-center gap-3 px-4 text-left text-danger transition hover:bg-ink-wash"
								onClick={handleSignOut}
							>
								<span className="flex size-10 items-center justify-center rounded-xl bg-danger/15">
									<LogOut className="size-5" aria-hidden />
								</span>
								<span className="text-[15px] font-medium">Sign out</span>
							</button>
						</div>
					) : (
						<div className="flex min-h-0 flex-1 flex-col">
							<button
								type="button"
								onClick={() => setMobileDetail(false)}
								className="flex shrink-0 items-center gap-1 border-b border-border px-4 py-2.5 text-sm font-medium text-muted hover:text-text"
							>
								<ChevronLeft className="size-4" aria-hidden />
								{activeDef?.label ?? "Back"}
							</button>
							<div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
								{content}
							</div>
						</div>
					)}
					{footer}
				</div>

				{/* Tablet / wide: tabs on the left */}
				<div className="hidden min-h-0 flex-1 md:flex md:flex-row">
					<div className="flex w-52 shrink-0 flex-col border-r border-border">
						<div
							role="tablist"
							aria-label="Settings sections"
							className="min-h-0 flex-1 overflow-y-auto"
						>
							<p className="px-4 pt-4 pb-2 text-xs font-medium tracking-wide text-muted uppercase">
								Preferences
							</p>
							{prefTabs.map((tab) => {
								const Icon = tab.icon;
								const selected = activeTab === tab.id;
								return (
									<button
										key={tab.id}
										type="button"
										role="tab"
										aria-selected={selected}
										onClick={() => setActiveTab(tab.id)}
										className={cn(
											"flex w-full items-center gap-3 px-3 py-2.5 text-left transition",
											selected
												? "bg-accent/15 text-accent"
												: "text-muted hover:bg-ink-wash hover:text-text",
										)}
									>
										<Icon className="size-4 shrink-0" aria-hidden />
										<span className="truncate text-sm font-medium">
											{tab.label}
										</span>
									</button>
								);
							})}
							{governanceTabs.length > 0 ? (
								<>
									<p className="px-4 pt-4 pb-2 text-xs font-medium tracking-wide text-muted uppercase">
										Account governance
									</p>
									{governanceTabs.map((tab) => {
										const Icon = tab.icon;
										const selected = activeTab === tab.id;
										return (
											<button
												key={tab.id}
												type="button"
												role="tab"
												aria-selected={selected}
												onClick={() => setActiveTab(tab.id)}
												className={cn(
													"flex w-full items-center gap-3 px-3 py-2.5 text-left transition",
													selected
														? "bg-accent/15 text-accent"
														: "text-muted hover:bg-ink-wash hover:text-text",
												)}
											>
												<Icon className="size-4 shrink-0" aria-hidden />
												<span className="truncate text-sm font-medium">
													{tab.label}
												</span>
											</button>
										);
									})}
								</>
							) : null}
						</div>
						<div className="border-t border-border p-2.5">
							<button
								type="button"
								onClick={handleSignOut}
								className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-muted transition hover:bg-danger/10 hover:text-danger"
							>
								<LogOut className="size-3.5 shrink-0" aria-hidden />
								Sign out
							</button>
						</div>
					</div>
					<div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
						{content}
					</div>
				</div>
				<div className="hidden md:block">{footer}</div>
			</section>
		</div>
	);
}
