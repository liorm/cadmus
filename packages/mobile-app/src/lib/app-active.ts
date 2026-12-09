import { useSyncExternalStore } from "react";
import { isDocumentActive } from "@/lib/offline-bar-status";

const listeners = new Set<() => void>();
let detachGlobal: (() => void) | null = null;
let pageHidden = false;

function notify() {
	for (const listener of listeners) listener();
}

function onVisibilityChange() {
	if (isDocumentActive()) pageHidden = false;
	notify();
}

function onPageHide() {
	pageHidden = true;
	notify();
}

function onPageShow() {
	pageHidden = false;
	notify();
}

function attachGlobal() {
	if (typeof document === "undefined" || typeof window === "undefined") {
		return () => {};
	}
	document.addEventListener("visibilitychange", onVisibilityChange);
	window.addEventListener("pagehide", onPageHide);
	window.addEventListener("pageshow", onPageShow);
	window.addEventListener("focus", notify);
	return () => {
		document.removeEventListener("visibilitychange", onVisibilityChange);
		window.removeEventListener("pagehide", onPageHide);
		window.removeEventListener("pageshow", onPageShow);
		window.removeEventListener("focus", notify);
	};
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	if (!detachGlobal) {
		detachGlobal = attachGlobal();
	}
	return () => {
		listeners.delete(listener);
		if (listeners.size === 0 && detachGlobal) {
			detachGlobal();
			detachGlobal = null;
		}
	};
}

function getSnapshot(): boolean {
	if (typeof document === "undefined") return true;
	return !pageHidden && isDocumentActive();
}

function getServerSnapshot(): boolean {
	return true;
}

/**
 * Foreground / background for the PWA — visibility + pageshow/pagehide/focus
 * via a single shared subscription.
 */
export function useAppActive(): boolean {
	return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
