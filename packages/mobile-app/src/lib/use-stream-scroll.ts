import { useEffect, useLayoutEffect, useRef } from "react";

export const SCROLL_BOTTOM_THRESHOLD = 80;

export function isNearBottom(
	scrollHeight: number,
	scrollTop: number,
	clientHeight: number,
	threshold = SCROLL_BOTTOM_THRESHOLD,
): boolean {
	return scrollHeight - scrollTop - clientHeight <= threshold;
}

/**
 * Stick-to-bottom scroll for the bot stream.
 * - Resets stick on `chatKey` change (open bot) and when `stickToken` changes (send).
 * - Does **not** force-scroll when streaming starts while the user has scrolled up.
 * - Keeps sticking while `isAtBottomRef` is true (incl. streaming / resize).
 */
export function useStreamScroll<T extends HTMLElement = HTMLDivElement>(
	options: {
		threshold?: number;
		chatKey?: string;
		/** Change this (e.g. send nonce) to force stick-to-bottom. */
		stickToken?: string | number;
	} = {},
) {
	const scrollRef = useRef<T | null>(null);
	const isAtBottomRef = useRef(true);
	const prevChatKeyRef = useRef(options.chatKey);
	const prevStickTokenRef = useRef(options.stickToken);
	const threshold = options.threshold ?? SCROLL_BOTTOM_THRESHOLD;

	if (options.chatKey !== prevChatKeyRef.current) {
		prevChatKeyRef.current = options.chatKey;
		isAtBottomRef.current = true;
	}
	if (options.stickToken !== prevStickTokenRef.current) {
		prevStickTokenRef.current = options.stickToken;
		isAtBottomRef.current = true;
	}

	const handleScroll = (event?: { currentTarget: T }) => {
		const el = event ? event.currentTarget : scrollRef.current;
		if (!el) return;
		isAtBottomRef.current = isNearBottom(
			el.scrollHeight,
			el.scrollTop,
			el.clientHeight,
			threshold,
		);
	};

	const scrollToBottom = () => {
		const el = scrollRef.current;
		if (!el) return;
		el.scrollTop = el.scrollHeight;
		isAtBottomRef.current = true;
	};

	useLayoutEffect(() => {
		const el = scrollRef.current;
		if (!el) return;
		if (isAtBottomRef.current) el.scrollTop = el.scrollHeight;
	});

	useEffect(() => {
		const el = scrollRef.current;
		if (!el || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(() => {
			if (isAtBottomRef.current && scrollRef.current) {
				scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
			}
		});
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

	return { scrollRef, isAtBottomRef, handleScroll, scrollToBottom };
}
