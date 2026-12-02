/**
 * Pi Notify Extension (macOS)
 *
 * Sends native macOS notifications when:
 *   1. Pi finishes a full agent run (`agent_settled`), including elapsed time,
 *      tool error indicator, and a short preview of the last assistant response.
 *   2. Pi blocks waiting on a user-facing prompt (`ui_prompt_start`), such as
 *      a confirmation or selection dialog.
 *
 * Commands:
 *   - /notify [on|off|test]  Enable, disable, or test notifications in session.
 *
 * Features:
 *   - Uses `terminal-notifier` when installed (enabling click-to-focus back
 *     to the terminal), and falls back automatically to `osascript`.
 *   - Suppresses notifications when the active terminal/IDE app is focused.
 *
 * Optional environment variables:
 *   - PI_NOTIFY_MIN_MS:           minimum run duration in ms (default: 5000)
 *   - PI_NOTIFY_PROMPT_DELAY_MS:  delay before notifying on UI prompts (default: 1500)
 *   - PI_NOTIFY_SOUND:            macOS sound name, or "none" to mute (default: "Glass")
 *   - PI_NOTIFY_ERROR_SOUND:      sound when tools failed (default: "Basso")
 *   - PI_NOTIFY_SKIP_FOCUS_CHECK: set to "1" to notify even when terminal is focused
 */

import { execFile } from "node:child_process";
import { basename } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const DEFAULT_MIN_DURATION_MS = 5000;
const DEFAULT_PROMPT_DELAY_MS = 1500;
const DEFAULT_SOUND = "Glass";
const DEFAULT_ERROR_SOUND = "Basso";
const MAX_PREVIEW_CHARS = 90;

const TERMINAL_BUNDLE_IDS: Record<string, string> = {
	ghostty: "com.mitchellh.ghostty",
	"iTerm.app": "com.googlecode.iterm2",
	Apple_Terminal: "com.apple.Terminal",
	WezTerm: "com.github.wez.wezterm",
	WarpTerminal: "dev.warp.Warp-Stable",
	vscode: "com.microsoft.VSCode",
	Cursor: "com.todesktop.230313mzl4w4u92",
	Zed: "dev.zed.Zed",
	Windsurf: "com.exafunction.windsurf",
	Antigravity: "com.google.antigravity",
};

function getTerminalBundleId(): string | undefined {
	if (process.env.KITTY_WINDOW_ID) {
		return "net.kovidgoyal.kitty";
	}
	const termProgram = process.env.TERM_PROGRAM;
	return termProgram ? TERMINAL_BUNDLE_IDS[termProgram] : undefined;
}

function formatDuration(ms: number): string {
	const totalSeconds = Math.round(ms / 1000);
	if (totalSeconds < 60) {
		return `${totalSeconds}s`;
	}
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = totalSeconds % 60;
	return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

function truncate(text: string, maxChars: number): string {
	const normalized = text.replace(/\s+/g, " ").trim();
	if (normalized.length <= maxChars) return normalized;
	return `${normalized.slice(0, maxChars - 1).trimEnd()}…`;
}

function extractMessagePreview(message: unknown): string | undefined {
	if (!message || typeof message !== "object") return undefined;
	const msg = message as { role?: unknown; content?: unknown };
	if (msg.role !== "assistant") return undefined;

	let rawText = "";
	if (typeof msg.content === "string") {
		rawText = msg.content;
	} else if (Array.isArray(msg.content)) {
		rawText = msg.content
			.filter(
				(part): part is { type: string; text: string } =>
					Boolean(part) &&
					typeof part === "object" &&
					(part as { type?: unknown }).type === "text" &&
					typeof (part as { text?: unknown }).text === "string",
			)
			.map((part) => part.text)
			.join(" ");
	}

	const lines = rawText
		.split("\n")
		.map((line) => line.replace(/^[#>*`-\s]+/, "").trim())
		.filter(Boolean);

	const lastLine = lines.at(-1);
	return lastLine ? truncate(lastLine, MAX_PREVIEW_CHARS) : undefined;
}

function execFileAsync(command: string, args: string[]): Promise<string> {
	return new Promise((resolve, reject) => {
		execFile(command, args, (error, stdout) => {
			if (error) reject(error);
			else resolve(stdout.trim());
		});
	});
}

async function isTerminalFocused(terminalBundleId: string | undefined): Promise<boolean> {
	if (!terminalBundleId || process.env.PI_NOTIFY_SKIP_FOCUS_CHECK === "1") {
		return false;
	}
	try {
		const frontmostBundleId = await execFileAsync("osascript", [
			"-e",
			'tell application "System Events" to get bundle identifier of first application process whose frontmost is true',
		]);
		return frontmostBundleId === terminalBundleId;
	} catch {
		// Fail open if System Events permission is not granted.
		return false;
	}
}

async function sendMacNotification(
	title: string,
	body: string,
	sound: string,
	options?: { bypassFocusCheck?: boolean },
): Promise<void> {
	if (process.platform !== "darwin") return;

	const terminalBundleId = getTerminalBundleId();
	if (!options?.bypassFocusCheck && (await isTerminalFocused(terminalBundleId))) {
		return;
	}

	const useSound = Boolean(sound && sound !== "none");
	const tnArgs = ["-title", title, "-message", body];
	if (useSound) tnArgs.push("-sound", sound);
	if (terminalBundleId) tnArgs.push("-activate", terminalBundleId);

	try {
		await execFileAsync("terminal-notifier", tnArgs);
		return;
	} catch {
		// Fall back to osascript when terminal-notifier is not installed.
	}

	const script = useSound
		? "on run argv\ndisplay notification (item 2 of argv) with title (item 1 of argv) sound name (item 3 of argv)\nend run"
		: "on run argv\ndisplay notification (item 2 of argv) with title (item 1 of argv)\nend run";

	const osaArgs = useSound ? ["-e", script, title, body, sound] : ["-e", script, title, body];
	try {
		await execFileAsync("osascript", osaArgs);
	} catch {
		// Ignore notification errors so they never disrupt the agent session.
	}
}

export default function (pi: ExtensionAPI): void {
	const minDurationMs = Number(process.env.PI_NOTIFY_MIN_MS ?? DEFAULT_MIN_DURATION_MS);
	const promptDelayMs = Number(process.env.PI_NOTIFY_PROMPT_DELAY_MS ?? DEFAULT_PROMPT_DELAY_MS);
	const sound = process.env.PI_NOTIFY_SOUND ?? DEFAULT_SOUND;
	const errorSound = sound === "none" ? "none" : (process.env.PI_NOTIFY_ERROR_SOUND ?? DEFAULT_ERROR_SOUND);

	let enabled = true;
	let startedAt: number | null = null;
	let lastPreview: string | undefined;
	let toolErrors = 0;
	let promptTimer: ReturnType<typeof setTimeout> | null = null;

	const clearPromptTimer = () => {
		if (promptTimer !== null) {
			clearTimeout(promptTimer);
			promptTimer = null;
		}
	};

	pi.registerCommand("notify", {
		description: "Controla las notificaciones de macOS (on | off | test)",
		getArgumentCompletions: (prefix: string) => {
			const choices = [
				{ value: "on", label: "on — activar notificaciones en esta sesión" },
				{ value: "off", label: "off — silenciar notificaciones en esta sesión" },
				{ value: "test", label: "test — enviar notificación de prueba ahora" },
			];
			const filtered = choices.filter((c) => c.value.startsWith(prefix.trim().toLowerCase()));
			return filtered.length > 0 ? filtered : null;
		},
		handler: async (args, ctx) => {
			const sub = args.trim().toLowerCase();
			if (sub === "on") {
				enabled = true;
				ctx.ui.notify("Notificaciones activadas para esta sesión", "info");
				return;
			}
			if (sub === "off") {
				enabled = false;
				clearPromptTimer();
				ctx.ui.notify("Notificaciones silenciadas para esta sesión", "info");
				return;
			}
			if (sub === "test") {
				const project = basename(ctx.cwd) || "Pi";
				await sendMacNotification(`Pi · ${project}`, "Notificación de prueba", sound, {
					bypassFocusCheck: true,
				});
				ctx.ui.notify("Notificación de prueba enviada", "info");
				return;
			}
			ctx.ui.notify(
				`Notificaciones: ${enabled ? "activadas" : "silenciadas"}. Uso: /notify on | off | test`,
				"info",
			);
		},
	});

	pi.on("agent_start", async () => {
		startedAt = Date.now();
		lastPreview = undefined;
		toolErrors = 0;
	});

	pi.on("tool_execution_end", async (event) => {
		if (event.isError) {
			toolErrors += 1;
		}
	});

	pi.on("message_end", async (event) => {
		const preview = extractMessagePreview(event.message);
		if (preview) {
			lastPreview = preview;
		}
	});

	pi.on("ui_prompt_start", async (event, ctx) => {
		if (!enabled || !ctx.hasUI) return;
		clearPromptTimer();

		const project = basename(ctx.cwd) || "Pi";
		const detail = event.title ? truncate(event.title, MAX_PREVIEW_CHARS) : "Esperando tu confirmación";

		promptTimer = setTimeout(() => {
			promptTimer = null;
			void sendMacNotification(`Pi · ${project}`, `⏸ ${detail}`, sound);
		}, promptDelayMs);
	});

	pi.on("ui_prompt_end", async () => {
		clearPromptTimer();
	});

	pi.on("agent_settled", async (event, ctx) => {
		clearPromptTimer();
		const elapsedMs = startedAt !== null ? Date.now() - startedAt : 0;
		const preview = lastPreview;
		const errors = toolErrors;
		startedAt = null;
		lastPreview = undefined;
		toolErrors = 0;

		if (!enabled || !ctx.hasUI || event.aborted) return;
		if (elapsedMs < minDurationMs) return;

		const project = basename(ctx.cwd) || "Pi";
		const duration = formatDuration(elapsedMs);
		const statusPrefix =
			errors > 0 ? `⚠️ ${duration} (${errors} ${errors === 1 ? "error" : "errores"})` : `Listo en ${duration}`;
		const body = preview ? `${statusPrefix} — ${preview}` : statusPrefix;
		await sendMacNotification(`Pi · ${project}`, body, errors > 0 ? errorSound : sound);
	});
}
