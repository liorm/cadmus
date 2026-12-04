import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { BotList } from "@/components/BotList";
import { BotSettingsPanel } from "@/components/BotSettingsPanel";
import { BotSettingsSheet } from "@/components/BotSettingsSheet";
import { InstallHint } from "@/components/InstallHint";
import { OfflineBar } from "@/components/OfflineBar";
import { SettingsSheet } from "@/components/SettingsSheet";
import { StreamView } from "@/components/StreamView";
import { useSession } from "@/context/SessionContext";
import { cn } from "@/lib/cn";
import { usePrototypeUi } from "@/lib/prototype-state";
import { useDisplayRole } from "@/lib/use-display-role";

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
			className="tap-row flex max-w-[11rem] items-center gap-2 rounded-full border border-border bg-surface-raised/90 py-1 pr-3 pl-1 text-left transition hover:border-accent/40"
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

function isWideLayout(): boolean {
	return (
		typeof window !== "undefined" &&
		window.matchMedia("(min-width: 768px)").matches
	);
}

export function AppShell() {
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const navigate = useNavigate();
	const activeBotId = activeBotFromPath(pathname);
	const onBot = Boolean(activeBotId);
	const [hiddenBotPanelId, setHiddenBotPanelId] = useState<string | null>(null);
	const [listSettingsBotId, setListSettingsBotId] = useState<string | null>(
		null,
	);
	const botPanelOpen = Boolean(activeBotId) && hiddenBotPanelId !== activeBotId;

	function onEditBot(botId: string) {
		if (isWideLayout()) {
			setHiddenBotPanelId(null);
			setListSettingsBotId(null);
			if (activeBotId !== botId) {
				void navigate({ to: "/bots/$botId", params: { botId } });
			}
			return;
		}
		setListSettingsBotId(botId);
	}

	return (
		<div className="flex h-dvh flex-col">
			<OfflineBar />

			<div className="flex min-h-0 w-full flex-1">
				<aside
					className={cn(
						"flex min-h-0 w-full flex-col border-border md:w-[20rem] md:shrink-0 md:border-r lg:w-[22rem]",
						onBot ? "hidden md:flex" : "flex",
					)}
				>
					<header className="flex items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
						<div>
							<p className="font-display text-xs font-semibold tracking-[0.16em] text-accent uppercase">
								Cadmus
							</p>
							<h1 className="font-display text-2xl font-semibold tracking-tight">
								Bots
							</h1>
						</div>
						<div className="flex items-center gap-2">
							<button
								type="button"
								className="flex size-11 items-center justify-center rounded-full border border-border bg-surface-raised text-muted hover:text-text"
								aria-label="Add bot (stub)"
								title="Add bot — not yet available"
							>
								<Plus className="size-5" />
							</button>
							<IdentityChip />
						</div>
					</header>
					<BotList activeBotId={activeBotId} onEditBot={onEditBot} />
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

			{listSettingsBotId ? (
				<BotSettingsSheet
					botId={listSettingsBotId}
					onClose={() => setListSettingsBotId(null)}
				/>
			) : null}

			<SettingsSheet />
			<InstallHint />
		</div>
	);
}
