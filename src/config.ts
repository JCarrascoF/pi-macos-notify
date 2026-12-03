import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export const DEFAULT_PROMPT_DELAY_MS = 1500;
export const DEFAULT_SOUND = "Glass";
export const DEFAULT_ERROR_SOUND = "Basso";

export const CONFIG_PATH = join(homedir(), ".pi", "agent", "pi-macos-notify.json");

const FALLBACK_SOUNDS = [
	"Basso",
	"Blow",
	"Bottle",
	"Frog",
	"Funk",
	"Glass",
	"Hero",
	"Morse",
	"Ping",
	"Pop",
	"Purr",
	"Sosumi",
	"Submarine",
	"Tink",
];

export interface NotifyConfig {
	enabled?: boolean;
	sound?: string;
	errorSound?: string;
	onboarded?: boolean;
}

/** Load persisted pi-macos-notify settings, returning an empty object on missing or invalid JSON. */
export function loadConfig(configPath = CONFIG_PATH): NotifyConfig {
	try {
		const raw = readFileSync(configPath, "utf8");
		const parsed = JSON.parse(raw) as unknown;
		if (!parsed || typeof parsed !== "object") return {};
		const cfg = parsed as Record<string, unknown>;
		return {
			enabled: typeof cfg.enabled === "boolean" ? cfg.enabled : undefined,
			sound: typeof cfg.sound === "string" ? cfg.sound : undefined,
			errorSound: typeof cfg.errorSound === "string" ? cfg.errorSound : undefined,
			onboarded: typeof cfg.onboarded === "boolean" ? cfg.onboarded : undefined,
		};
	} catch {
		return {};
	}
}

/** Persist pi-macos-notify settings to disk, ignoring filesystem errors so the session is never disrupted. */
export function saveConfig(config: NotifyConfig, configPath = CONFIG_PATH): void {
	try {
		mkdirSync(dirname(configPath), { recursive: true });
		writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
	} catch {
		// Ignore config persistence errors so they never disrupt the session.
	}
}

/** List available macOS system sounds (with "none" first), falling back to a static list. */
export function getAvailableSounds(soundsDir = "/System/Library/Sounds"): string[] {
	try {
		const files = readdirSync(soundsDir)
			.filter((name) => name.endsWith(".aiff"))
			.map((name) => name.slice(0, -5))
			.sort((a, b) => a.localeCompare(b));
		return files.length > 0 ? ["none", ...files] : ["none", ...FALLBACK_SOUNDS];
	} catch {
		return ["none", ...FALLBACK_SOUNDS];
	}
}
