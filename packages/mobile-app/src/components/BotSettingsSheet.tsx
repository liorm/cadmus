import { BotSettingsPanel } from "@/components/BotSettingsPanel";
import { BottomSheet } from "@/components/BottomSheet";

/** Phone bottom sheet hosting the same bot settings panel as the desktop rail. */
export function BotSettingsSheet({
	botId,
	onClose,
}: {
	botId: string;
	onClose: () => void;
}) {
	return (
		<BottomSheet
			open
			onClose={onClose}
			ariaLabel="Bot settings"
			mobileOnly
			zIndexClass="z-30"
		>
			<BotSettingsPanel botId={botId} inSheet />
		</BottomSheet>
	);
}
