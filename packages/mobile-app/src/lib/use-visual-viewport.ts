import { useEffect } from "react";

const SELECTABLE_SELECTOR =
	'input, textarea, [contenteditable="true"], .cadmus-md, .select-text';

/**
 * Returns true if the event target lives inside an area where users expect
 * native text selection and copy/paste callouts (message bodies, inputs, IDs).
 */
export function isSelectableTarget(target: EventTarget | null): boolean {
	if (!target || typeof target !== "object") return false;
	const el =
		"closest" in target && typeof target.closest === "function"
			? (target as Element)
			: "parentElement" in target
				? ((target as Node).parentElement ?? null)
				: null;
	if (!el || typeof el.closest !== "function") return false;
	return Boolean(el.closest(SELECTABLE_SELECTOR));
}

/**
 * Keeps `--vvh` synced to `window.visualViewport.height` (so iOS Safari shrinks
 * the app shell cleanly above the soft keyboard instead of pushing headers off
 * screen) and suppresses browser context menus on non-selectable app chrome.
 */
export function useMobileViewportGuards(): void {
	useEffect(() => {
		const root = document.documentElement;
		const vv = window.visualViewport;

		const syncHeight = () => {
			if (!vv) return;
			// Do not shrink or reset scroll while the user is pinch-zooming.
			if (vv.scale > 1.01) return;
			root.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
			if (window.scrollY !== 0 || vv.offsetTop > 0) {
				window.scrollTo(0, 0);
			}
		};

		if (vv) {
			syncHeight();
			vv.addEventListener("resize", syncHeight);
			vv.addEventListener("scroll", syncHeight);
		}

		const onContextMenu = (event: MouseEvent) => {
			if (!isSelectableTarget(event.target)) {
				event.preventDefault();
			}
		};
		document.addEventListener("contextmenu", onContextMenu);

		return () => {
			if (vv) {
				vv.removeEventListener("resize", syncHeight);
				vv.removeEventListener("scroll", syncHeight);
				root.style.removeProperty("--vvh");
			}
			document.removeEventListener("contextmenu", onContextMenu);
		};
	}, []);
}
