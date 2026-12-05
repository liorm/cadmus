import type {
	AccountAuditEvent,
	AccountMember,
	CredentialSummary,
} from "@cadmus/contract/types";
import type { ReactNode } from "react";
import { UsagePanel } from "@/components/settings/UsagePanel";
import { cn } from "@/lib/cn";
import {
	COMMON_TIMEZONES,
	type SettingsDraftBundle,
	type SettingsTabId,
	type ThemePreference,
} from "@/lib/settings-model";

function FieldLabel({
	htmlFor,
	children,
}: {
	htmlFor?: string;
	children: ReactNode;
}) {
	return (
		<label
			htmlFor={htmlFor}
			className="mb-1.5 block text-xs font-medium tracking-wide text-muted uppercase"
		>
			{children}
		</label>
	);
}

function ToggleRow({
	label,
	hint,
	checked,
	onChange,
}: {
	label: string;
	hint: string;
	checked: boolean;
	onChange: (next: boolean) => void;
}) {
	return (
		<div className="tap-row flex items-center gap-3 px-1 py-2">
			<span className="min-w-0 flex-1">
				<span className="block text-[15px] font-medium text-text">{label}</span>
				<span className="block text-sm text-muted">{hint}</span>
			</span>
			<button
				type="button"
				role="switch"
				aria-checked={checked}
				aria-label={label}
				onClick={() => onChange(!checked)}
				className={cn(
					"relative h-7 w-12 shrink-0 rounded-full transition",
					checked ? "bg-accent" : "bg-ink-wash ring-1 ring-border",
				)}
			>
				<span
					className={cn(
						"absolute top-0.5 left-0.5 size-6 rounded-full bg-white transition",
						checked && "translate-x-5",
					)}
				/>
			</button>
		</div>
	);
}

function EmptyHint({ children }: { children: ReactNode }) {
	return (
		<p className="rounded-2xl border border-dashed border-border/80 bg-ink-wash/40 px-4 py-6 text-center text-sm text-muted">
			{children}
		</p>
	);
}

function LoadingHint() {
	return <p className="px-1 py-4 text-sm text-muted">Loading…</p>;
}

function ErrorHint({ message }: { message: string }) {
	return (
		<p
			role="alert"
			className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
		>
			{message}
		</p>
	);
}

const THEME_OPTIONS: ReadonlyArray<{
	id: ThemePreference;
	label: string;
	subtitle: string;
}> = [
	{ id: "dark", label: "Dark", subtitle: "Obsidian & amber" },
	{ id: "light", label: "Light", subtitle: "Paper & gold" },
	{ id: "sepia", label: "Sepia", subtitle: "Warm parchment" },
];

export function SettingsTabContent({
	tab,
	draft,
	onDraftChange,
	members,
	credentials,
	auditEvents,
	loadState,
	loadError,
}: {
	tab: SettingsTabId;
	draft: SettingsDraftBundle;
	onDraftChange: (next: SettingsDraftBundle) => void;
	members: AccountMember[];
	credentials: CredentialSummary[];
	auditEvents: AccountAuditEvent[];
	loadState: "idle" | "loading" | "ready" | "error";
	loadError: string | null;
}) {
	const patchMember = (patch: Partial<SettingsDraftBundle["member"]>) =>
		onDraftChange({ ...draft, member: { ...draft.member, ...patch } });
	const patchProfile = (patch: Partial<SettingsDraftBundle["profile"]>) =>
		onDraftChange({ ...draft, profile: { ...draft.profile, ...patch } });

	if (tab === "notifications") {
		return (
			<div className="space-y-1">
				<p className="mb-3 text-sm text-muted">
					Choose which alerts reach this device.
				</p>
				<ToggleRow
					label="Mentions"
					hint="When a bot or teammate mentions you"
					checked={draft.member.mentions}
					onChange={(mentions) => patchMember({ mentions })}
				/>
				<ToggleRow
					label="Schedule alerts"
					hint="Upcoming bot schedules and reminders"
					checked={draft.member.scheduleAlerts}
					onChange={(scheduleAlerts) => patchMember({ scheduleAlerts })}
				/>
			</div>
		);
	}

	if (tab === "theme") {
		return (
			<div className="space-y-3">
				<p className="text-sm text-muted">
					Appearance for this install. Apply to save.
				</p>
				<div className="grid gap-2">
					{THEME_OPTIONS.map((option) => {
						const active = draft.member.theme === option.id;
						return (
							<button
								key={option.id}
								type="button"
								onClick={() => patchMember({ theme: option.id })}
								className={cn(
									"flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition",
									active
										? "border-accent/60 bg-accent/10"
										: "border-border bg-ink-wash/50 hover:bg-ink-wash",
								)}
							>
								<span>
									<span className="block text-[15px] font-medium text-text">
										{option.label}
									</span>
									<span className="block text-sm text-muted">
										{option.subtitle}
									</span>
								</span>
								<span
									className={cn(
										"size-3 rounded-full",
										active ? "bg-accent" : "bg-border",
									)}
									aria-hidden
								/>
							</button>
						);
					})}
				</div>
			</div>
		);
	}

	if (tab === "display-name") {
		return (
			<div className="space-y-3">
				<p className="text-sm text-muted">How bots should address you.</p>
				<div>
					<FieldLabel htmlFor="settings-display-name">Display name</FieldLabel>
					<input
						id="settings-display-name"
						value={draft.member.displayName}
						onChange={(e) => patchMember({ displayName: e.target.value })}
						className="w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-[15px] text-text outline-none focus:border-accent/60"
						placeholder="Your name"
						autoComplete="nickname"
					/>
				</div>
			</div>
		);
	}

	if (tab === "members") {
		return (
			<div className="space-y-4">
				<div>
					<FieldLabel htmlFor="settings-invite-email">
						Invite by email
					</FieldLabel>
					<input
						id="settings-invite-email"
						type="email"
						value={draft.inviteEmail}
						onChange={(e) =>
							onDraftChange({ ...draft, inviteEmail: e.target.value })
						}
						className="w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-[15px] text-text outline-none focus:border-accent/60"
						placeholder="teammate@example.com"
						autoComplete="email"
					/>
					<p className="mt-1.5 text-xs text-muted">
						Apply queues the invite for this account (requires elevation when
						armed).
					</p>
				</div>
				<div>
					<p className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">
						Members
					</p>
					{loadState === "loading" ? <LoadingHint /> : null}
					{loadError ? <ErrorHint message={loadError} /> : null}
					{loadState === "ready" && members.length === 0 ? (
						<EmptyHint>No members returned for this account.</EmptyHint>
					) : null}
					{members.length > 0 ? (
						<ul className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/80">
							{members.map((m) => (
								<li key={m.userId} className="px-3 py-3">
									<p className="text-[15px] font-medium text-text">
										{m.name?.trim() || m.email?.trim() || m.userId}
									</p>
									<p className="mt-0.5 text-sm text-muted">
										{(m.roles ?? []).join(", ") || "user"}
										{m.email ? ` · ${m.email}` : ""}
									</p>
								</li>
							))}
						</ul>
					) : null}
				</div>
			</div>
		);
	}

	if (tab === "providers") {
		return (
			<div className="space-y-3">
				<p className="text-sm text-muted">
					Configured AI provider credentials (secrets never shown).
				</p>
				{loadState === "loading" ? <LoadingHint /> : null}
				{loadError ? <ErrorHint message={loadError} /> : null}
				{loadState === "ready" && credentials.length === 0 ? (
					<EmptyHint>
						No providers configured yet. Add BYOK or OAuth from a follow-up
						flow.
					</EmptyHint>
				) : null}
				{credentials.length > 0 ? (
					<ul className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/80">
						{credentials.map((c) => (
							<li
								key={`${c.providerId}-${c.type}`}
								className="flex items-center justify-between gap-3 px-3 py-3"
							>
								<span>
									<span className="block text-[15px] font-medium text-text">
										{c.providerId}
									</span>
									<span className="block text-sm text-muted">{c.type}</span>
								</span>
								<span className="text-xs text-muted">
									{new Date(c.updatedAt).toLocaleDateString()}
								</span>
							</li>
						))}
					</ul>
				) : null}
			</div>
		);
	}

	if (tab === "audit") {
		return (
			<div className="space-y-3">
				<p className="text-sm text-muted">Recent account governance events.</p>
				{loadState === "loading" ? <LoadingHint /> : null}
				{loadError ? <ErrorHint message={loadError} /> : null}
				{loadState === "ready" && auditEvents.length === 0 ? (
					<EmptyHint>No audit events yet.</EmptyHint>
				) : null}
				{auditEvents.length > 0 ? (
					<ul className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/80">
						{auditEvents.map((ev) => (
							<li key={ev.id} className="px-3 py-3">
								<p className="text-[15px] font-medium text-text">{ev.action}</p>
								<p className="mt-0.5 text-sm text-muted">
									{ev.actorKind}
									{ev.actorUserId ? ` · ${ev.actorUserId}` : ""} ·{" "}
									{new Date(ev.at).toLocaleString()}
								</p>
							</li>
						))}
					</ul>
				) : null}
			</div>
		);
	}

	if (tab === "usage") {
		return <UsagePanel />;
	}

	if (tab === "elevation") {
		return (
			<div className="space-y-4">
				<p className="text-sm text-muted">
					Account-admin mutations stay read-only until elevation is armed for
					this session.
				</p>
				<div className="rounded-2xl border border-border bg-ink-wash/50 px-4 py-4">
					<p className="text-xs font-medium tracking-wide text-muted uppercase">
						Admin mode
					</p>
					<p className="mt-2 text-[15px] font-medium text-text">
						{draft.elevation.armed ? "Armed for mutations" : "Read-only"}
					</p>
					<button
						type="button"
						className={cn(
							"tap-row mt-4 w-full rounded-xl px-4 font-semibold transition",
							draft.elevation.armed
								? "bg-ink-wash text-text ring-1 ring-border hover:bg-surface-raised"
								: "bg-accent text-on-accent hover:brightness-105",
						)}
						onClick={() =>
							onDraftChange({
								...draft,
								elevation: { armed: !draft.elevation.armed },
							})
						}
					>
						{draft.elevation.armed ? "Disarm" : "Arm elevation"}
					</button>
				</div>
			</div>
		);
	}

	// profile
	return (
		<div className="space-y-4">
			<p className="text-sm text-muted">
				Account display name and default timezone.
			</p>
			<div>
				<FieldLabel htmlFor="settings-account-name">Account name</FieldLabel>
				<input
					id="settings-account-name"
					value={draft.profile.name}
					onChange={(e) => patchProfile({ name: e.target.value })}
					className="w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-[15px] text-text outline-none focus:border-accent/60"
					placeholder="Account name"
				/>
			</div>
			<div>
				<FieldLabel htmlFor="settings-timezone">Timezone</FieldLabel>
				<select
					id="settings-timezone"
					value={draft.profile.timezone}
					onChange={(e) => patchProfile({ timezone: e.target.value })}
					className="w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-[15px] text-text outline-none focus:border-accent/60"
				>
					{!COMMON_TIMEZONES.includes(
						draft.profile.timezone as (typeof COMMON_TIMEZONES)[number],
					) && draft.profile.timezone ? (
						<option value={draft.profile.timezone}>
							{draft.profile.timezone}
						</option>
					) : null}
					{COMMON_TIMEZONES.map((tz) => (
						<option key={tz} value={tz}>
							{tz}
						</option>
					))}
				</select>
			</div>
		</div>
	);
}
