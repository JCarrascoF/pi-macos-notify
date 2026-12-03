import { type ChildProcess, execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { ensureNativeNotifierApp, execFileAsync, ICON_PATH, NATIVE_APP_PATH } from "./native-notifier.ts";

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

let activePreview: ChildProcess | null = null;

/** Stop any currently playing sound preview. */
export function stopPreview(): void {
	if (activePreview) {
		activePreview.kill();
		activePreview = null;
	}
}

/** Play a macOS system sound preview via afplay, stopping any previous preview first. */
export function previewSound(soundName: string): void {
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

let fallbackBundleId: string | undefined;

/** Resolve the macOS bundle identifier for the active terminal or IDE. */
export function getTerminalBundleId(env: NodeJS.ProcessEnv = process.env): string | undefined {
	if (env.KITTY_WINDOW_ID) {
		return "net.kovidgoyal.kitty";
	}
	const termProgram = env.TERM_PROGRAM;
	return (termProgram ? TERMINAL_BUNDLE_IDS[termProgram] : undefined) ?? fallbackBundleId;
}

/** Capture the frontmost app bundle ID once as a fallback for unmapped terminals (e.g. tmux). */
export async function initTerminalBundleFallback(): Promise<void> {
	if (getTerminalBundleId() || process.platform !== "darwin") return;
	try {
		const frontmost = await execFileAsync("osascript", [
			"-e",
			'tell application "System Events" to get bundle identifier of first application process whose frontmost is true',
		]);
		if (frontmost) {
			fallbackBundleId = frontmost;
		}
	} catch {
		// Ignore if System Events permission is not granted.
	}
}

/** Return true if the terminal/IDE window is currently frontmost on macOS. */
export async function isTerminalFocused(terminalBundleId: string | undefined): Promise<boolean> {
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

/**
 * Deliver a macOS notification via terminal-notifier, the native Swift .app bundle,
 * or osascript as a last-resort fallback.
 */
export async function sendMacNotification(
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
		// Fall back to the native Swift .app bundle (preserves custom icon) or osascript.
	}

	const nativeBin = await ensureNativeNotifierApp();
	if (nativeBin) {
		const envVars = {
			PI_MACOS_NOTIFY_TITLE: title,
			PI_MACOS_NOTIFY_BODY: body,
			PI_MACOS_NOTIFY_SOUND: useSound ? sound : "",
			PI_MACOS_NOTIFY_ACTIVATE_BUNDLE_ID: terminalBundleId ?? "",
		};
		try {
			await execFileAsync("open", [
				"-n",
				"-g",
				"-a",
				NATIVE_APP_PATH,
				"--env",
				`PI_MACOS_NOTIFY_TITLE=${envVars.PI_MACOS_NOTIFY_TITLE}`,
				"--env",
				`PI_MACOS_NOTIFY_BODY=${envVars.PI_MACOS_NOTIFY_BODY}`,
				"--env",
				`PI_MACOS_NOTIFY_SOUND=${envVars.PI_MACOS_NOTIFY_SOUND}`,
				"--env",
				`PI_MACOS_NOTIFY_ACTIVATE_BUNDLE_ID=${envVars.PI_MACOS_NOTIFY_ACTIVATE_BUNDLE_ID}`,
			]);
			return;
		} catch {
			try {
				const child = spawn(nativeBin, [], {
					detached: true,
					stdio: "ignore",
					env: { ...process.env, ...envVars },
				});
				child.unref();
				return;
			} catch {
				// Fall back to plain osascript if the .app bundle fails.
			}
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
