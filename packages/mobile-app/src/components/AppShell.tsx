import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { BotEditSheet } from "@/components/BotEditSheet";
import { BotList } from "@/components/BotList";
import { BotSettingsPanel } from "@/components/BotSettingsPanel";
import { InstallHint } from "@/components/InstallHint";
import { OfflineBar } from "@/components/OfflineBar";
import { SettingsSheet } from "@/components/SettingsSheet";
import { StreamView } from "@/components/StreamView";
import { UpdateBanner } from "@/components/UpdateBanner";
import { useAppUpdate } from "@/context/AppUpdateContext";
import { useConnectionStatus } from "@/context/ConnectionStatusContext";
import { useSession } from "@/context/SessionContext";
import { cn } from "@/lib/cn";
import { usePrototypeUi } from "@/lib/prototype-state";
import { useDisplayRole } from "@/lib/use-display-role";
import { useMobileViewportGuards } from "@/lib/use-visual-viewport";

function IdentityChip() {
	const { principal } = useSession();
	const role = useDisplayRole();
	const { openSettings } = usePrototypeUi();
	const label =
		principal?.name?.trim() ||
		principal?.email?.trim() ||
		principal?.accountId ||
		"Member";
	const initial = label.slice(0, 1).toUpperCase();
	return (
		<button
			type="button"
			onClick={openSettings}
			className="tap-row flex max-w-[9.5rem] items-center gap-2 rounded-full border border-border bg-surface-raised/90 py-1 pr-2.5 pl-1 text-left transition hover:border-accent/40 active:scale-[0.98] active:bg-surface-raised min-[375px]:max-w-[11rem] min-[375px]:pr-3"
			aria-label="Open settings"
		>
			<span className="flex size-8 items-center justify-center rounded-full bg-accent font-display text-sm font-semibold text-on-accent">
				{initial}
			</span>
			<span className="min-w-0">
				<span className="block truncate text-xs font-semibold text-text">
					{label}
				</span>
				<span className="block truncate text-[11px] text-muted">
					{role === "account-admin" ? "Account admin" : "User"}
				</span>
			</span>
		</button>
	);
}

function activeBotFromPath(pathname: string): string | undefined {
	const match = pathname.match(/(?:^|\/)bots\/([^/]+)\/?$/);
	return match?.[1];
}

export function AppShell() {
	useMobileViewportGuards();
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const navigate = useNavigate();
	const { updateAvailable } = useAppUpdate();
	const { showLost, showBackOnline } = useConnectionStatus();
	const hasTopBar = updateAvailable || showLost || showBackOnline;
	const activeBotId = activeBotFromPath(pathname);
	const onBot = Boolean(activeBotId);
	const [hiddenBotPanelId, setHiddenBotPanelId] = useState<string | null>(null);
	const [createOpen, setCreateOpen] = useState(false);
	const botPanelOpen = Boolean(activeBotId) && hiddenBotPanelId !== activeBotId;

	return (
		<div className="flex h-[var(--vvh,100dvh)] flex-col pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
			<UpdateBanner />
			<OfflineBar />

			<div className="flex min-h-0 w-full flex-1">
				<aside
					className={cn(
						"flex min-h-0 w-full flex-col border-border md:w-[20rem] md:shrink-0 md:border-r lg:w-[22rem]",
						onBot ? "hidden md:flex" : "flex",
					)}
				>
					<header
						className={cn(
							"flex items-center justify-between gap-2 px-4 pb-2",
							hasTopBar ? "pt-3" : "pt-[max(0.75rem,env(safe-area-inset-top))]",
						)}
					>
						<div className="min-w-0">
							<p className="font-display text-xs font-semibold tracking-[0.16em] text-accent uppercase">
								Cadmus
							</p>
							<h1 className="font-display text-2xl font-semibold tracking-tight">
								Bots
							</h1>
						</div>
						<div className="flex shrink-0 items-center gap-2">
							<button
								type="button"
								onClick={() => setCreateOpen(true)}
								className="flex size-11 items-center justify-center rounded-full border border-border bg-surface-raised text-muted transition hover:text-text active:scale-95 active:bg-ink-wash"
								aria-label="Create bot"
								title="Create bot"
							>
								<Plus className="size-5" />
							</button>
							<IdentityChip />
						</div>
					</header>
					<BotList activeBotId={activeBotId} />
				</aside>

				<main
					className={cn(
						"flex min-h-0 min-w-0 flex-1 flex-col",
						onBot ? "flex" : "hidden md:flex",
					)}
				>
					{activeBotId ? (
						<StreamView
							botId={activeBotId}
							showBack
							hasTopBar={hasTopBar}
							botPanelOpen={botPanelOpen}
							onToggleBotPanel={() =>
								setHiddenBotPanelId((prev) =>
									prev === activeBotId ? null : activeBotId,
								)
							}
						/>
					) : (
						<div className="hidden w-full flex-1 flex-col items-center justify-center gap-2 p-8 text-center md:flex">
							<p className="font-display text-lg font-semibold text-text">
								Pick a bot
							</p>
							<p className="max-w-sm text-sm text-muted">
								Tablet / wide: bots list, stream, then bot settings on the
								right.
							</p>
						</div>
					)}
				</main>

				{activeBotId && botPanelOpen ? (
					<aside className="hidden min-h-0 w-[18rem] shrink-0 border-l border-border md:flex lg:w-[20rem]">
						<BotSettingsPanel botId={activeBotId} />
					</aside>
				) : null}
			</div>

			<SettingsSheet />
			<InstallHint />
			{createOpen ? (
				<BotEditSheet
					mode="create"
					onClose={() => setCreateOpen(false)}
					onCreated={(botId) => {
						setCreateOpen(false);
						void navigate({ to: "/bots/$botId", params: { botId } });
					}}
				/>
			) : null}
		</div>
	);
}
