import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC_DIR = dirname(fileURLToPath(import.meta.url));
export const ICON_PATH = join(SRC_DIR, "..", "assets", "pi-macos-notify-icon.png");
const SWIFT_TEMPLATE_PATH = join(SRC_DIR, "native", "notifier.swift");
const PLIST_TEMPLATE_PATH = join(SRC_DIR, "native", "Info.plist.tpl");

export const NATIVE_APP_PATH = join(homedir(), ".pi", "agent", "pi-macos-notify.app");
const NATIVE_APP_VERSION = "11";
const LSREGISTER_PATH =
	"/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister";

let nativeAppBuildPromise: Promise<string | null> | null = null;

/** Run an executable and resolve with trimmed stdout. */
export function execFileAsync(command: string, args: string[], env?: NodeJS.ProcessEnv): Promise<string> {
	return new Promise((resolve, reject) => {
		execFile(command, args, env ? { env } : undefined, (error, stdout) => {
			if (error) reject(error);
			else resolve(stdout.trim());
		});
	});
}

/**
 * Compile and cache a lightweight native macOS .app bundle using swiftc + sips
 * so notifications display the custom pi-macos-notify icon and support click-to-focus.
 */
export async function ensureNativeNotifierApp(): Promise<string | null> {
	const binPath = join(NATIVE_APP_PATH, "Contents", "MacOS", "pi-macos-notify");
	const stampPath = join(NATIVE_APP_PATH, ".pi-macos-notify-stamp");
	const iconMtime = existsSync(ICON_PATH) ? String(statSync(ICON_PATH).mtimeMs) : "no-icon";
	const swiftMtime = existsSync(SWIFT_TEMPLATE_PATH) ? String(statSync(SWIFT_TEMPLATE_PATH).mtimeMs) : "no-swift";
	const expectedStamp = `${NATIVE_APP_VERSION}:${iconMtime}:${swiftMtime}`;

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
		const moduleCacheDir = join(tmpdir(), "pi-macos-notify-swift-cache");
		const tmpApp = join(tmpdir(), `pi-macos-notify-app-${process.pid}`);
		const tmpBin = join(tmpApp, "Contents", "MacOS", "pi-macos-notify");
		try {
			const plistTemplate = readFileSync(PLIST_TEMPLATE_PATH, "utf8");
			const plistContent = plistTemplate.replace(
				"__BUNDLE_ID__",
				`com.jcarrascof.pi-macos-notify.v${NATIVE_APP_VERSION}`,
			);

			const macosDir = join(tmpApp, "Contents", "MacOS");
			const resourcesDir = join(tmpApp, "Contents", "Resources");
			mkdirSync(macosDir, { recursive: true });
			mkdirSync(resourcesDir, { recursive: true });

			writeFileSync(join(tmpApp, "Contents", "Info.plist"), plistContent, "utf8");

			await execFileAsync("swiftc", [
				"-module-cache-path",
				moduleCacheDir,
				SWIFT_TEMPLATE_PATH,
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

			await execFileAsync(LSREGISTER_PATH, ["-f", NATIVE_APP_PATH]).catch(() => undefined);
			writeFileSync(stampPath, `${expectedStamp}\n`, "utf8");
			return existsSync(binPath) ? binPath : null;
		} catch {
			return null;
		} finally {
			rmSync(tmpApp, { recursive: true, force: true });
			nativeAppBuildPromise = null;
		}
	})();

	return nativeAppBuildPromise;
}

export interface UninstallOptions {
	/** Override the agent directory (defaults to ~/.pi/agent). */
	agentDir?: string;
	/** Override the tmp base directory (defaults to os.tmpdir()). */
	tmpBase?: string;
}

/** Unregister the helper .app from LaunchServices and remove all local macOS artifacts. */
export async function uninstallMacArtifacts(options: UninstallOptions = {}): Promise<void> {
	const agentDir = options.agentDir ?? join(homedir(), ".pi", "agent");
	const tmpBase = options.tmpBase ?? tmpdir();
	const nativeAppPath = join(agentDir, "pi-macos-notify.app");
	const legacyAppPath = join(agentDir, "pi-ding-notifier.app");
	const targets = [
		nativeAppPath,
		join(agentDir, "pi-macos-notify.json"),
		legacyAppPath,
		join(agentDir, "pi-ding.json"),
		join(tmpBase, "pi-macos-notify-swift-cache"),
		join(tmpBase, "pi-ding-swift-cache"),
	];

	if (process.platform === "darwin") {
		for (const appPath of [nativeAppPath, legacyAppPath]) {
			if (existsSync(appPath)) {
				await execFileAsync(LSREGISTER_PATH, ["-u", appPath]).catch(() => undefined);
			}
		}
	}

	for (const target of targets) {
		rmSync(target, { recursive: true, force: true });
	}
}
