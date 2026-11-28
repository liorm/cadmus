import { useEffect, useState } from "react";

export type TimestampPreference = "relative" | "clock";
export type SubmitKeyPreference = "enter" | "mod-enter";

const TIMESTAMPS_KEY = "cadmus.pref.timestamps";
const SUBMIT_KEY = "cadmus.pref.submitKey";
const PREF_EVENT = "cadmus:pref";

function readPref(key: string, fallback: string): string {
	try {
		return localStorage.getItem(key) ?? fallback;
	} catch {
		return fallback;
	}
}

export function getTimestampsPreference(): TimestampPreference {
	return readPref(TIMESTAMPS_KEY, "relative") === "clock"
		? "clock"
		: "relative";
}

export function setTimestampsPreference(value: TimestampPreference): void {
	try {
		localStorage.setItem(TIMESTAMPS_KEY, value);
		window.dispatchEvent(new CustomEvent(PREF_EVENT));
	} catch {
		/* private mode */
	}
}

export function getSubmitKeyPreference(): SubmitKeyPreference {
	return readPref(SUBMIT_KEY, "enter") === "mod-enter" ? "mod-enter" : "enter";
}

export function setSubmitKeyPreference(value: SubmitKeyPreference): void {
	try {
		localStorage.setItem(SUBMIT_KEY, value);
		window.dispatchEvent(new CustomEvent(PREF_EVENT));
	} catch {
		/* private mode */
	}
}

export function useWorkspacePreferences(): {
	timestamps: TimestampPreference;
	submitKey: SubmitKeyPreference;
} {
	const [prefs, setPrefs] = useState(() => ({
		timestamps: getTimestampsPreference(),
		submitKey: getSubmitKeyPreference(),
	}));

	useEffect(() => {
		const sync = () => {
			setPrefs({
				timestamps: getTimestampsPreference(),
				submitKey: getSubmitKeyPreference(),
			});
		};
		window.addEventListener(PREF_EVENT, sync);
		window.addEventListener("storage", sync);
		return () => {
			window.removeEventListener(PREF_EVENT, sync);
			window.removeEventListener("storage", sync);
		};
	}, []);

	return prefs;
}
