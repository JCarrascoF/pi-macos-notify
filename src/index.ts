/**
 * Pi Ding Extension (macOS)
 *
 * Sends native macOS notifications when:
 *   1. Pi finishes a full agent run (`agent_settled`), including elapsed time,
 *      tool error indicator, and a short preview of the last assistant response.
 *   2. Pi blocks waiting on a user-facing prompt (`ui_prompt_start`), such as
 *      a confirmation or selection dialog.
 *
 * Commands:
 *   - /ding [on|off|test|settings]  Configure, mute, or test notifications in session.
 *
 * Features:
 *   - Uses `terminal-notifier` when installed (enabling click-to-focus back
 *     to the terminal), falling back automatically to a native `.app`
 *     notifier (preserving the custom icon) and then to `osascript`.
 *   - Suppresses notifications when the active terminal/IDE app is focused.
 *   - Persists chosen notification sounds in `~/.pi/agent/pi-ding.json`.
 *
 * Optional environment variables:
 *   - PI_NOTIFY_MIN_MS:           minimum run duration in ms (default: 5000)
 *   - PI_NOTIFY_PROMPT_DELAY_MS:  delay before notifying on UI prompts (default: 1500)
 *   - PI_NOTIFY_SOUND:            macOS sound name, or "none" to mute (default: "Glass")
 *   - PI_NOTIFY_ERROR_SOUND:      sound when tools failed (default: "Basso")
 *   - PI_NOTIFY_SKIP_FOCUS_CHECK: set to "1" to notify even when terminal is focused
 */

import { type ChildProcess, execFile } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const DEFAULT_MIN_DURATION_MS = 5000;
const DEFAULT_PROMPT_DELAY_MS = 1500;
const DEFAULT_SOUND = "Glass";
const DEFAULT_ERROR_SOUND = "Basso";
const MAX_PREVIEW_CHARS = 90;
const ICON_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "pi-ding-icon.png");
const CONFIG_PATH = join(homedir(), ".pi", "agent", "pi-ding.json");
const NATIVE_APP_PATH = join(homedir(), ".pi", "agent", "pi-ding-notifier.app");
const NATIVE_APP_VERSION = "3";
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

interface DingConfig {
	sound?: string;
	errorSound?: string;
}

function loadConfig(): DingConfig {
	try {
		const raw = readFileSync(CONFIG_PATH, "utf8");
		const parsed = JSON.parse(raw) as unknown;
		if (!parsed || typeof parsed !== "object") return {};
		const cfg = parsed as Record<string, unknown>;
		return {
			sound: typeof cfg.sound === "string" ? cfg.sound : undefined,
			errorSound: typeof cfg.errorSound === "string" ? cfg.errorSound : undefined,
		};
	} catch {
		return {};
	}
}

function saveConfig(config: DingConfig): void {
	try {
		mkdirSync(dirname(CONFIG_PATH), { recursive: true });
		writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, "utf8");
	} catch {
		// Ignore config persistence errors so they never disrupt the session.
	}
}

function getAvailableSounds(): string[] {
	try {
		const files = readdirSync("/System/Library/Sounds")
			.filter((name) => name.endsWith(".aiff"))
			.map((name) => name.slice(0, -5))
			.sort((a, b) => a.localeCompare(b));
		return files.length > 0 ? ["none", ...files] : ["none", ...FALLBACK_SOUNDS];
	} catch {
		return ["none", ...FALLBACK_SOUNDS];
	}
}

let activePreview: ChildProcess | null = null;

function stopPreview(): void {
	if (activePreview) {
		activePreview.kill();
		activePreview = null;
	}
}

function previewSound(soundName: string): void {
	stopPreview();
	if (process.platform !== "darwin" || !soundName || soundName === "none") return;
	const soundFile = `/System/Library/Sounds/${soundName}.aiff`;
	if (!existsSync(soundFile)) return;
	const child = execFile("afplay", [soundFile], () => {
		if (activePreview === child) {
			activePreview = null;
		}
	});
	activePreview = child;
}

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

function execFileAsync(command: string, args: string[], env?: NodeJS.ProcessEnv): Promise<string> {
	return new Promise((resolve, reject) => {
		execFile(command, args, env ? { env } : undefined, (error, stdout) => {
			if (error) reject(error);
			else resolve(stdout.trim());
		});
	});
}

const NATIVE_SWIFT_SOURCE = `import AppKit
import Foundation

let env = ProcessInfo.processInfo.environment
let title = env["PI_DING_TITLE"] ?? "Pi"
let body = env["PI_DING_BODY"] ?? ""
let sound = env["PI_DING_SOUND"] ?? ""

final class AppDelegate: NSObject, NSApplicationDelegate, NSUserNotificationCenterDelegate {
	func userNotificationCenter(_ center: NSUserNotificationCenter, shouldPresent notification: NSUserNotification) -> Bool {
		return true
	}

	func applicationDidFinishLaunching(_ notification: Notification) {
		let center = NSUserNotificationCenter.default
		center.delegate = self

		let note = NSUserNotification()
		note.title = title
		note.informativeText = body
		if !sound.isEmpty && sound != "none" {
			note.soundName = sound
		}
		center.deliver(note)

		DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
			NSApp.terminate(nil)
		}
	}
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
`;

const NATIVE_INFO_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleExecutable</key>
	<string>pi-ding-notifier</string>
	<key>CFBundleIdentifier</key>
	<string>com.jcarrascof.pi-ding.v${NATIVE_APP_VERSION}</string>
	<key>CFBundleName</key>
	<string>Pi Ding</string>
	<key>CFBundleIconFile</key>
	<string>AppIcon</string>
	<key>CFBundlePackageType</key>
	<string>APPL</string>
	<key>CFBundleShortVersionString</key>
	<string>1.0</string>
	<key>LSUIElement</key>
	<true/>
</dict>
</plist>
`;

let nativeAppBuildPromise: Promise<string | null> | null = null;

async function ensureNativeNotifierApp(): Promise<string | null> {
	const binPath = join(NATIVE_APP_PATH, "Contents", "MacOS", "pi-ding-notifier");
	const stampPath = join(NATIVE_APP_PATH, ".pi-ding-stamp");
	const iconMtime = existsSync(ICON_PATH) ? String(statSync(ICON_PATH).mtimeMs) : "no-icon";
	const expectedStamp = `${NATIVE_APP_VERSION}:${iconMtime}`;

	if (existsSync(binPath) && existsSync(stampPath)) {
		try {
			if (readFileSync(stampPath, "utf8").trim() === expectedStamp) {
				return binPath;
			}
		} catch {
			// Rebuild if stamp is unreadable.
		}
	}

	if (nativeAppBuildPromise) {
		return nativeAppBuildPromise;
	}

	nativeAppBuildPromise = (async () => {
		const tmpSource = join(tmpdir(), `pi-ding-${process.pid}.swift`);
		const moduleCacheDir = join(tmpdir(), "pi-ding-swift-cache");
		const tmpApp = join(tmpdir(), `pi-ding-app-${process.pid}`);
		const tmpBin = join(tmpApp, "Contents", "MacOS", "pi-ding-notifier");
		try {
			const macosDir = join(tmpApp, "Contents", "MacOS");
			const resourcesDir = join(tmpApp, "Contents", "Resources");
			mkdirSync(macosDir, { recursive: true });
			mkdirSync(resourcesDir, { recursive: true });

			writeFileSync(tmpSource, NATIVE_SWIFT_SOURCE, "utf8");
			writeFileSync(join(tmpApp, "Contents", "Info.plist"), NATIVE_INFO_PLIST, "utf8");

			await execFileAsync("swiftc", [
				"-module-cache-path",
				moduleCacheDir,
				tmpSource,
				"-o",
				tmpBin,
				"-framework",
				"AppKit",
			]);

			if (existsSync(ICON_PATH)) {
				const icnsPath = join(resourcesDir, "AppIcon.icns");
				await execFileAsync("sips", ["-s", "format", "icns", "-z", "512", "512", ICON_PATH, "--out", icnsPath]);
			}

			await execFileAsync("codesign", ["--force", "--deep", "--sign", "-", tmpApp]).catch(() => undefined);

			rmSync(NATIVE_APP_PATH, { recursive: true, force: true });
			renameSync(tmpApp, NATIVE_APP_PATH);

			await execFileAsync(
				"/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister",
				["-f", NATIVE_APP_PATH],
			).catch(() => undefined);
			writeFileSync(stampPath, `${expectedStamp}\n`, "utf8");
			return existsSync(binPath) ? binPath : null;
		} catch {
			return null;
		} finally {
			rmSync(tmpSource, { force: true });
			rmSync(tmpApp, { recursive: true, force: true });
			nativeAppBuildPromise = null;
		}
	})();

	return nativeAppBuildPromise;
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
	if (existsSync(ICON_PATH)) {
		tnArgs.push("-appIcon", ICON_PATH, "-contentImage", ICON_PATH);
	}

	try {
		await execFileAsync("terminal-notifier", tnArgs);
		return;
	} catch {
		// Fall back to the native .app bundle (preserves custom icon) or osascript.
	}

	const nativeApplet = await ensureNativeNotifierApp();
	if (nativeApplet) {
		try {
			await execFileAsync(nativeApplet, [], {
				...process.env,
				PI_DING_TITLE: title,
				PI_DING_BODY: body,
				PI_DING_SOUND: useSound ? sound : "",
			});
			return;
		} catch {
			// Fall back to plain osascript if the .app bundle fails.
		}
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
	const config = loadConfig();
	const minDurationMs = Number(process.env.PI_NOTIFY_MIN_MS ?? DEFAULT_MIN_DURATION_MS);
	const promptDelayMs = Number(process.env.PI_NOTIFY_PROMPT_DELAY_MS ?? DEFAULT_PROMPT_DELAY_MS);
	let sound = process.env.PI_NOTIFY_SOUND ?? config.sound ?? DEFAULT_SOUND;
	let errorSound = process.env.PI_NOTIFY_ERROR_SOUND ?? config.errorSound ?? DEFAULT_ERROR_SOUND;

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

	const dingChoices = [
		{ value: "on", label: "on — activar notificaciones en esta sesión" },
		{ value: "off", label: "off — silenciar notificaciones en esta sesión" },
		{ value: "test", label: "test — enviar notificación de prueba ahora" },
		{ value: "settings", label: "settings — elegir el sonido de las notificaciones" },
	] as const;

	const pickSound = async (
		title: string,
		current: string,
		ctx: Parameters<Parameters<ExtensionAPI["registerCommand"]>[1]["handler"]>[1],
	): Promise<string | undefined> => {
		const sounds = getAvailableSounds();
		const options = sounds.map((s) => ({
			value: s,
			label: `${s === "none" ? "none (silenciado)" : s}${s === current ? " (actual)" : ""}`,
		}));

		try {
			const tuiMod = await import("@earendil-works/pi-tui");
			const selected = await ctx.ui.custom<string | null>((tui, theme, _kb, done) => {
				const container = new tuiMod.Container();
				container.addChild(new tuiMod.Text(theme.fg("accent", title), 1, 0));

				const selectList = new tuiMod.SelectList(options, Math.min(options.length, 10), {
					selectedPrefix: (t: string) => theme.fg("accent", t),
					selectedText: (t: string) => theme.fg("accent", t),
					description: (t: string) => theme.fg("dim", t),
					scrollInfo: (t: string) => theme.fg("muted", t),
					noMatch: (t: string) => theme.fg("error", t),
				});

				const currentIndex = sounds.indexOf(current);
				if (currentIndex >= 0 && typeof selectList.setSelectedIndex === "function") {
					selectList.setSelectedIndex(currentIndex);
				}

				selectList.onSelectionChange = (item: { value: string }) => {
					previewSound(item.value);
					tui.requestRender();
				};
				selectList.onSelect = (item: { value: string }) => {
					stopPreview();
					done(item.value);
				};
				selectList.onCancel = () => {
					stopPreview();
					done(null);
				};

				container.addChild(selectList);
				return {
					render: (width: number) => container.render(width),
					invalidate: () => container.invalidate(),
					handleInput: (data: string) => selectList.handleInput(data),
				};
			});
			return selected ?? undefined;
		} catch {
			const selected = await ctx.ui.select(
				title,
				options.map((o) => o.label),
			);
			if (!selected) return undefined;
			return options.find((o) => o.label === selected)?.value;
		}
	};

	pi.registerCommand("ding", {
		description: "Controla las notificaciones de macOS (on | off | test | settings)",
		getArgumentCompletions: (prefix: string) => {
			const filtered = dingChoices.filter((c) => c.value.startsWith(prefix.trim().toLowerCase()));
			return filtered.length > 0 ? filtered : null;
		},
		handler: async (args, ctx) => {
			let action = args.trim().toLowerCase();
			if (!action && ctx.hasUI) {
				const selected = await ctx.ui.select(
					`Notificaciones (${enabled ? "activadas" : "silenciadas"})`,
					dingChoices.map((c) => c.label),
				);
				if (!selected) return;
				action = dingChoices.find((c) => c.label === selected)?.value ?? "";
			}

			if (action === "on") {
				enabled = true;
				ctx.ui.notify("Notificaciones activadas para esta sesión", "info");
				return;
			}
			if (action === "off") {
				enabled = false;
				clearPromptTimer();
				ctx.ui.notify("Notificaciones silenciadas para esta sesión", "info");
				return;
			}
			if (action === "test") {
				const project = basename(ctx.cwd) || "Pi";
				await sendMacNotification(`Pi · ${project}`, "Notificación de prueba", sound, {
					bypassFocusCheck: true,
				});
				ctx.ui.notify("Notificación de prueba enviada", "info");
				return;
			}
			if (action === "settings") {
				if (!ctx.hasUI) {
					ctx.ui.notify("El menú settings requiere UI interactiva.", "info");
					return;
				}
				const targetOptions = [
					{ key: "sound", label: `Sonido de notificaciones (actual: ${sound})` },
					...(sound === "none"
						? []
						: [{ key: "errorSound", label: `Sonido de errores (actual: ${errorSound})` }]),
				];
				const chosenTarget = await ctx.ui.select(
					"Configuración de pi-ding",
					targetOptions.map((o) => o.label),
				);
				if (!chosenTarget) return;

				const target = targetOptions.find((o) => o.label === chosenTarget)?.key;
				if (!target) return;

				if (target === "sound") {
					const nextSound = await pickSound("Elige el sonido de notificaciones", sound, ctx);
					if (!nextSound) return;
					sound = nextSound;
					saveConfig({ sound, errorSound });
					previewSound(sound);
					ctx.ui.notify(`Sonido de notificaciones actualizado a: ${sound}`, "info");
					return;
				}

				const nextErrorSound = await pickSound("Elige el sonido para errores", errorSound, ctx);
				if (!nextErrorSound) return;
				errorSound = nextErrorSound;
				saveConfig({ sound, errorSound });
				previewSound(errorSound);
				ctx.ui.notify(`Sonido de errores actualizado a: ${errorSound}`, "info");
				return;
			}
			ctx.ui.notify(
				`Notificaciones: ${enabled ? "activadas" : "silenciadas"}. Uso: /ding on | off | test | settings`,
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
		const activeSound = sound === "none" ? "none" : (errors > 0 ? errorSound : sound);
		await sendMacNotification(`Pi · ${project}`, body, activeSound);
	});
}
