import type { TranscriptMessageView } from "@cadmus/contract/types";
import { safeImageSrc } from "@/lib/markdown";

export type MessageImage = {
	src: string;
	alt?: string;
};

function resolveImageData(mimeType: string, data: string): string | undefined {
	const direct = safeImageSrc(data);
	if (direct) return direct;
	// Don't wrap scheme-bearing strings (javascript:, etc.) as base64 payloads.
	if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(data)) return undefined;
	return safeImageSrc(`data:${mimeType};base64,${data}`);
}

/** Resolve transcript image blocks into safe `<img>` sources. */
export function imagesFromMessage(
	message: Pick<TranscriptMessageView, "blocks">,
): MessageImage[] {
	const blocks = message.blocks;
	if (!blocks?.length) return [];
	const out: MessageImage[] = [];
	for (const block of blocks) {
		if (block.type !== "image") continue;
		const src = resolveImageData(block.mimeType, block.data);
		if (!src) continue;
		out.push({ src });
	}
	return out;
}
