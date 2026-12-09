import { ASK_QUESTION_TOOL_NAME } from "@cadmus/contract/tools";
import type { LiveState } from "@earendil-works/pi-durable";

/**
 * True while a model turn is running or an ask_question tool is still open
 * (pending / running / parked). Parked asks otherwise clear `live.run` and
 * would look idle to clients.
 *
 * Admin BotStreamPage / mobile StreamView must NOT treat parked ask_question
 * busy as an in-progress streaming turn (see `resolveAdminLiveChrome` /
 * `shouldShowLiveWorking`). Keep composer gated; render greeting + card as
 * waiting for the user.
 */
export function isChatLiveBusy(live: LiveState | undefined): boolean {
	if (live?.run) return true;
	for (const slot of live?.tools ?? []) {
		if (slot.name !== ASK_QUESTION_TOOL_NAME) continue;
		if (
			slot.status === "pending" ||
			slot.status === "running" ||
			slot.status === "sleeping" ||
			slot.status === "waiting"
		) {
			return true;
		}
	}
	return false;
}
