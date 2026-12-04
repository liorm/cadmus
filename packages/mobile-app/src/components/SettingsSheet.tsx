import {
	Bell,
	ChevronRight,
	KeyRound,
	Lock,
	LogOut,
	Palette,
	ScrollText,
	Shield,
	UserRound,
	Users,
	X,
} from "lucide-react";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import { useSession } from "@/context/SessionContext";
import { cn } from "@/lib/cn";
import { usePrototypeUi } from "@/lib/prototype-state";
import { currentAccessToken, signOut } from "@/lib/session";
import { useDisplayRole } from "@/lib/use-display-role";

function Row({
	icon: Icon,
	label,
	hint,
	danger,
}: {
	icon: typeof Users;
	label: string;
	hint?: string;
	danger?: boolean;
}) {
	return (
		<button
			type="button"
			className={cn(
				"tap-row flex w-full items-center gap-3 px-4 text-left transition hover:bg-ink-wash",
				danger && "text-danger",
			)}
		>
			<span
				className={cn(
					"flex size-10 items-center justify-center rounded-xl",
					danger ? "bg-danger/15 text-danger" : "bg-ink-wash text-muted",
				)}
			>
				<Icon className="size-5" aria-hidden />
			</span>
			<span className="min-w-0 flex-1">
				<span className="block text-[15px] font-medium text-text">{label}</span>
				{hint ? <span className="block text-sm text-muted">{hint}</span> : null}
			</span>
			<ChevronRight className="size-4 text-muted" aria-hidden />
		</button>
	);
}

export function SettingsSheet() {
	const { settingsOpen, closeSettings } = usePrototypeUi();
	const { principal } = useSession();
	const role = useDisplayRole();
	const { connectionStatus } = useMemberWorkspace();

	if (!settingsOpen) return null;

	const isAdmin = role === "account-admin";
	const accountName =
		principal?.name?.trim() ||
		principal?.email?.trim() ||
		principal?.accountId ||
		"Cadmus";

	const handleSignOut = () => {
		closeSettings();
		const token = currentAccessToken()?.accessToken;
		void signOut(token).finally(() => {
			window.location.replace("/login?next=/app");
		});
	};

	return (
		<div className="fixed inset-0 z-40 flex items-end justify-center md:items-center md:p-6">
			<button
				type="button"
				aria-label="Close settings"
				className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
				onClick={closeSettings}
			/>
			<section
				role="dialog"
				aria-modal="true"
				aria-labelledby="settings-title"
				className="anim-slide-up relative flex max-h-[min(92dvh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-border bg-surface shadow-2xl md:rounded-3xl"
			>
				<header className="flex items-start justify-between gap-3 border-b border-border px-5 pt-5 pb-4">
					<div>
						<p className="text-xs font-medium tracking-wide text-accent uppercase">
							{isAdmin ? "Account admin settings" : "Member settings"}
						</p>
						<h2
							id="settings-title"
							className="font-display mt-1 text-xl font-semibold tracking-tight"
						>
							{accountName}
						</h2>
					</div>
					<button
						type="button"
						onClick={closeSettings}
						className="flex size-10 items-center justify-center rounded-full bg-ink-wash text-muted hover:text-text"
						aria-label="Close"
					>
						<X className="size-5" />
					</button>
				</header>

				<div className="overflow-y-auto pb-6">
					{isAdmin ? (
						<>
							<p className="px-5 pt-4 pb-2 text-xs font-medium tracking-wide text-muted uppercase">
								Account governance
							</p>
							<div className="divide-y divide-border/70">
								<Row
									icon={Users}
									label="Members & invites"
									hint="Grant, revoke, remove"
								/>
								<Row
									icon={KeyRound}
									label="AI providers"
									hint="BYOK / OAuth credentials"
								/>
								<Row
									icon={ScrollText}
									label="Account audit"
									hint="Recent governance events"
								/>
								<Row
									icon={Lock}
									label="Elevation"
									hint="Read-only · Arm for mutations"
								/>
								<Row
									icon={Shield}
									label="Account profile"
									hint="Name, timezone"
								/>
							</div>
						</>
					) : (
						<>
							<p className="px-5 pt-4 pb-2 text-xs font-medium tracking-wide text-muted uppercase">
								Preferences
							</p>
							<div className="divide-y divide-border/70">
								<Row
									icon={Bell}
									label="Notifications"
									hint="Mentions & schedule alerts"
								/>
								<Row
									icon={Palette}
									label="Theme"
									hint="Dark (prototype default)"
								/>
								<Row
									icon={UserRound}
									label="Display name"
									hint="How bots address you"
								/>
							</div>
						</>
					)}

					<p className="px-5 pt-5 pb-2 text-xs font-medium tracking-wide text-muted uppercase">
						Session
					</p>
					<div className="divide-y divide-border/70">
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

					<p className="px-5 pt-6 pb-4 text-center text-xs text-muted">
						Live workspace · {connectionStatus}
					</p>
				</div>
			</section>
		</div>
	);
}
