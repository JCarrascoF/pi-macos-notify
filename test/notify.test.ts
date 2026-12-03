import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { getAvailableSounds, loadConfig, saveConfig } from "../src/config.ts";
import { buildSettledBody, extractMessagePreview, truncate } from "../src/format.ts";
import { getTerminalBundleId } from "../src/macos.ts";
import { uninstallMacArtifacts } from "../src/native-notifier.ts";

test("truncate collapses whitespace and adds ellipsis when exceeding maxChars", () => {
	assert.equal(truncate("  hello   world  ", 20), "hello world");
	assert.equal(truncate("abcdefghij", 5), "abcd…");
});

test("extractMessagePreview handles string and block assistant messages", () => {
	assert.equal(extractMessagePreview(null), undefined);
	assert.equal(extractMessagePreview({ role: "user", content: "hi" }), undefined);
	assert.equal(
		extractMessagePreview({ role: "assistant", content: "# Heading\n- Done all checks" }),
		"Done all checks",
	);
	assert.equal(
		extractMessagePreview({
			role: "assistant",
			content: [
				{ type: "tool_use", text: "ignored" },
				{ type: "text", text: "First line\n> Final summary" },
			],
		}),
		"Final summary",
	);
});

test("loadConfig and saveConfig round-trip valid config and ignore invalid JSON", () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-macos-notify-test-"));
	try {
		const cfgPath = join(dir, "nested", "pi-macos-notify.json");
		assert.deepEqual(loadConfig(cfgPath), {});

		saveConfig({ enabled: false, sound: "Hero", errorSound: "Sosumi", onboarded: true }, cfgPath);
		assert.deepEqual(loadConfig(cfgPath), {
			enabled: false,
			sound: "Hero",
			errorSound: "Sosumi",
			onboarded: true,
		});

		writeFileSync(cfgPath, "{invalid json", "utf8");
		assert.deepEqual(loadConfig(cfgPath), {});
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("getAvailableSounds reads .aiff files and falls back when directory is missing", () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-macos-notify-sounds-"));
	try {
		writeFileSync(join(dir, "Zebra.aiff"), "", "utf8");
		writeFileSync(join(dir, "Alpha.aiff"), "", "utf8");
		writeFileSync(join(dir, "readme.txt"), "", "utf8");

		assert.deepEqual(getAvailableSounds(dir), ["none", "Alpha", "Zebra"]);
		const fallback = getAvailableSounds(join(dir, "missing"));
		assert.equal(fallback[0], "none");
		assert.ok(fallback.includes("Glass"));
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("getTerminalBundleId resolves known terminals and Kitty", () => {
	assert.equal(getTerminalBundleId({ KITTY_WINDOW_ID: "1" }), "net.kovidgoyal.kitty");
	assert.equal(getTerminalBundleId({ TERM_PROGRAM: "ghostty" }), "com.mitchellh.ghostty");
	assert.equal(getTerminalBundleId({ TERM_PROGRAM: "unknown" }), undefined);
});

test("buildSettledBody builds the notification body for agent_settled", () => {
	assert.equal(buildSettledBody(0, undefined), "Listo");
	assert.equal(buildSettledBody(0, "Final summary"), "Final summary");
	assert.equal(buildSettledBody(1, undefined), "⚠️ 1 error");
	assert.equal(buildSettledBody(2, "Final summary"), "⚠️ 2 errores — Final summary");
	assert.equal(buildSettledBody(2, undefined), "⚠️ 2 errores");
	assert.equal(buildSettledBody(1, "Final summary"), "⚠️ 1 error — Final summary");
});

test("uninstallMacArtifacts removes current and legacy artifacts", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-macos-notify-uninstall-"));
	const agentDir = join(dir, "agent");
	const tmpBase = join(dir, "tmp");
	try {
		const appPath = join(agentDir, "pi-macos-notify.app", "Contents");
		const legacyAppPath = join(agentDir, "pi-ding-notifier.app");
		const cachePath = join(tmpBase, "pi-macos-notify-swift-cache");
		const legacyCachePath = join(tmpBase, "pi-ding-swift-cache");
		mkdirSync(appPath, { recursive: true });
		mkdirSync(legacyAppPath, { recursive: true });
		mkdirSync(cachePath, { recursive: true });
		mkdirSync(legacyCachePath, { recursive: true });
		writeFileSync(join(agentDir, "pi-macos-notify.json"), "{}", "utf8");
		writeFileSync(join(agentDir, "pi-ding.json"), "{}", "utf8");

		await uninstallMacArtifacts({ agentDir, tmpBase });

		assert.equal(existsSync(appPath), false);
		assert.equal(existsSync(legacyAppPath), false);
		assert.equal(existsSync(cachePath), false);
		assert.equal(existsSync(legacyCachePath), false);
		assert.equal(existsSync(join(agentDir, "pi-macos-notify.json")), false);
		assert.equal(existsSync(join(agentDir, "pi-ding.json")), false);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
