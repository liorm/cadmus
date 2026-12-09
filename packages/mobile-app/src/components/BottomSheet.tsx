import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";

const DISMISS_THRESHOLD_PX = 88;
const FOCUSABLE_SELECTOR =
	'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const pendingBackTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function BottomSheet({
	open,
	onClose,
	titleId,
	ariaLabel,
	header,
	children,
	mobileOnly = false,
	zIndexClass = "z-40",
}: {
	open: boolean;
	onClose: () => void;
	titleId?: string;
	ariaLabel?: string;
	header?: ReactNode;
	children: ReactNode;
	mobileOnly?: boolean;
	zIndexClass?: string;
}) {
	const sheetId = useId();
	const onCloseRef = useRef(onClose);
	onCloseRef.current = onClose;

	const dialogRef = useRef<HTMLElement | null>(null);
	const [dragOffset, setDragOffset] = useState(0);
	const dragOffsetRef = useRef(0);
	const dragStartYRef = useRef<number | null>(null);
	const pushedHistoryRef = useRef(false);
	const closedByPopRef = useRef(false);

	useEffect(() => {
		if (!open) {
			dragOffsetRef.current = 0;
			setDragOffset(0);
			return;
		}

		const previousFocus =
			document.activeElement instanceof HTMLElement
				? document.activeElement
				: null;
		const focusTimer = requestAnimationFrame(() => {
			const dialog = dialogRef.current;
			if (!dialog) return;
			if (!dialog.contains(document.activeElement)) {
				dialog.focus();
			}
		});

		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				e.preventDefault();
				onCloseRef.current();
				return;
			}
			if (e.key === "Tab") {
				const dialog = dialogRef.current;
				if (!dialog) return;
				const focusables = Array.from(
					dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
				);
				if (focusables.length === 0) {
					e.preventDefault();
					dialog.focus();
					return;
				}
				const first = focusables[0];
				const last = focusables[focusables.length - 1];
				if (!first || !last) return;
				if (e.shiftKey) {
					if (
						document.activeElement === first ||
						document.activeElement === dialog
					) {
						e.preventDefault();
						last.focus();
					}
				} else if (document.activeElement === last) {
					e.preventDefault();
					first.focus();
				}
			}
		};
		window.addEventListener("keydown", onKeyDown);

		const pendingTimer = pendingBackTimers.get(sheetId);
		if (pendingTimer) {
			clearTimeout(pendingTimer);
			pendingBackTimers.delete(sheetId);
		}

		closedByPopRef.current = false;
		try {
			if (window.history.state?.__cadmusSheet !== sheetId) {
				const prev =
					window.history.state && typeof window.history.state === "object"
						? window.history.state
						: {};
				window.history.pushState({ ...prev, __cadmusSheet: sheetId }, "");
			}
			pushedHistoryRef.current = true;
		} catch {
			pushedHistoryRef.current = false;
		}

		const onPopState = () => {
			if (!pushedHistoryRef.current) return;
			if (window.history.state?.__cadmusSheet === sheetId) return;
			pushedHistoryRef.current = false;
			closedByPopRef.current = true;
			onCloseRef.current();
		};
		window.addEventListener("popstate", onPopState);

		return () => {
			cancelAnimationFrame(focusTimer);
			window.removeEventListener("keydown", onKeyDown);
			window.removeEventListener("popstate", onPopState);
			if (pushedHistoryRef.current && !closedByPopRef.current) {
				pushedHistoryRef.current = false;
				const timer = setTimeout(() => {
					pendingBackTimers.delete(sheetId);
					if (window.history.state?.__cadmusSheet === sheetId) {
						window.history.back();
					}
				}, 0);
				pendingBackTimers.set(sheetId, timer);
			}
			previousFocus?.focus?.();
		};
	}, [open, sheetId]);

	if (!open) return null;

	const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
		if (e.pointerType === "mouse" && e.button !== 0) return;
		dragStartYRef.current = e.clientY;
		dragOffsetRef.current = 0;
		e.currentTarget.setPointerCapture(e.pointerId);
	};

	const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
		if (dragStartYRef.current === null) return;
		const delta = Math.max(0, e.clientY - dragStartYRef.current);
		dragOffsetRef.current = delta;
		setDragOffset(delta);
	};

	const handlePointerEnd = () => {
		if (dragStartYRef.current === null) return;
		const shouldDismiss = dragOffsetRef.current >= DISMISS_THRESHOLD_PX;
		dragStartYRef.current = null;
		dragOffsetRef.current = 0;
		setDragOffset(0);
		if (shouldDismiss) onClose();
	};

	const closeButton = (
		<button
			type="button"
			onClick={onClose}
			className="flex size-11 shrink-0 items-center justify-center rounded-full bg-ink-wash text-muted transition hover:text-text active:scale-95"
			aria-label="Close"
		>
			<X className="size-5" />
		</button>
	);

	return (
		<div
			className={cn(
				"fixed inset-0 flex items-end justify-center md:items-center md:p-6",
				zIndexClass,
				mobileOnly && "md:hidden",
			)}
		>
			<button
				type="button"
				tabIndex={-1}
				aria-label={ariaLabel ? `Close ${ariaLabel}` : "Close sheet"}
				className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
				onClick={onClose}
			/>
			<section
				ref={dialogRef}
				tabIndex={-1}
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				aria-label={!titleId ? ariaLabel : undefined}
				style={
					dragOffset > 0
						? { transform: `translateY(${dragOffset}px)`, transition: "none" }
						: undefined
				}
				className="anim-slide-up relative flex max-h-[min(92dvh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-border bg-surface shadow-2xl outline-none transition-transform duration-200 md:rounded-3xl"
			>
				<div
					className="flex touch-none justify-center pt-2.5 pb-1 md:hidden"
					onPointerDown={handlePointerDown}
					onPointerMove={handlePointerMove}
					onPointerUp={handlePointerEnd}
					onPointerCancel={handlePointerEnd}
				>
					<span className="h-1.5 w-10 rounded-full bg-border/90" aria-hidden />
				</div>

				{header ? (
					<header className="flex items-start justify-between gap-3 border-b border-border px-5 pt-2 pb-4 md:pt-5">
						<div className="min-w-0 flex-1">{header}</div>
						{closeButton}
					</header>
				) : (
					<div className="flex justify-end px-3 pt-1">{closeButton}</div>
				)}

				<div className="scroll-pane min-h-0 flex-1 overflow-y-auto pb-[max(1.25rem,env(safe-area-inset-bottom))]">
					{children}
				</div>
			</section>
		</div>
	);
}
