import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { getAvailableSounds, loadConfig, saveConfig } from "../src/config.ts";
import { buildSettledBody, extractMessagePreview, truncate } from "../src/format.ts";
import { getTerminalBundleId } from "../src/macos.ts";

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
