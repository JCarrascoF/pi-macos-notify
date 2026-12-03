/**
 * Pi macOS Notify Extension
 *
 * Sends native macOS notifications when:
 *   1. Pi finishes a full agent run (`agent_settled`), including a
 *      tool error indicator and a short preview of the last assistant response.
 *   2. Pi blocks waiting on a user-facing prompt (`ui_prompt_start`), such as
 *      a confirmation or selection dialog.
 *
 * Commands:
 *   - /notify [on|off|test|settings|uninstall]  Configure, mute, test, or uninstall.
 *
 * Features:
 *   - Uses `terminal-notifier` when installed, or compiles and caches a native
 *     Swift `.app` bundle (`~/.pi/agent/pi-macos-notify.app`) with custom icon
 *     and click-to-focus support, falling back to `osascript`.
 *   - Suppresses notifications when the active terminal/IDE app is focused.
 *
 * Optional environment variables:
 *   - PI_NOTIFY_PROMPT_DELAY_MS:  delay before notifying on UI prompts (default: 1500)
 *   - PI_NOTIFY_SOUND:            macOS sound name, or "none" to mute (default: "Glass")
 *   - PI_NOTIFY_ERROR_SOUND:      sound when tools failed (default: "Basso")
 *   - PI_NOTIFY_SKIP_FOCUS_CHECK: set to "1" to notify even when terminal is focused
 */

import { basename } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import {
	DEFAULT_ERROR_SOUND,
	DEFAULT_PROMPT_DELAY_MS,
	DEFAULT_SOUND,
	getAvailableSounds,
	loadConfig,
	saveConfig,
} from "./config.ts";
import { buildSettledBody, extractMessagePreview, MAX_PREVIEW_CHARS, truncate } from "./format.ts";
import { initTerminalBundleFallback, previewSound, sendMacNotification, stopPreview } from "./macos.ts";
import { uninstallMacArtifacts } from "./native-notifier.ts";

type CommandContext = Parameters<Parameters<ExtensionAPI["registerCommand"]>[1]["handler"]>[1];

const NOTIFY_CHOICES = [
	{ value: "on", label: "on — activar notificaciones" },
	{ value: "off", label: "off — silenciar notificaciones" },
	{ value: "test", label: "test — enviar notificación de prueba ahora" },
	{ value: "settings", label: "settings — elegir el sonido de las notificaciones" },
	{ value: "uninstall", label: "uninstall — borrar archivos locales de macOS" },
] as const;

async function pickSound(title: string, current: string, ctx: CommandContext): Promise<string | undefined> {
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
}

export default function (pi: ExtensionAPI): void {
	const config = loadConfig();
	const promptDelayMs = Number(process.env.PI_NOTIFY_PROMPT_DELAY_MS ?? DEFAULT_PROMPT_DELAY_MS);

	let enabled = config.enabled ?? true;
	let sound = process.env.PI_NOTIFY_SOUND ?? config.sound ?? DEFAULT_SOUND;
	let errorSound = process.env.PI_NOTIFY_ERROR_SOUND ?? config.errorSound ?? DEFAULT_ERROR_SOUND;
	let onboarded = config.onboarded ?? false;

	let lastPreview: string | undefined;
	let toolErrors = 0;
	let promptTimer: ReturnType<typeof setTimeout> | null = null;

	const clearPromptTimer = () => {
		if (promptTimer !== null) {
			clearTimeout(promptTimer);
			promptTimer = null;
		}
	};

	const persist = () => saveConfig({ enabled, sound, errorSound, onboarded });

	pi.registerCommand("notify", {
		description: "Controla las notificaciones de macOS (on | off | test | settings | uninstall)",
		getArgumentCompletions: (prefix: string) => {
			const filtered = NOTIFY_CHOICES.filter((c) => c.value.startsWith(prefix.trim().toLowerCase()));
			return filtered.length > 0 ? filtered : null;
		},
		handler: async (args, ctx) => {
			let action = args.trim().toLowerCase();
			if (!action && ctx.hasUI) {
				const selected = await ctx.ui.select(
					`Notificaciones (${enabled ? "activadas" : "silenciadas"})`,
					NOTIFY_CHOICES.map((c) => c.label),
				);
				if (!selected) return;
				action = NOTIFY_CHOICES.find((c) => c.label === selected)?.value ?? "";
			}

			if (action === "on") {
				enabled = true;
				persist();
				ctx.ui.notify("Notificaciones activadas", "info");
				return;
			}
			if (action === "off") {
				enabled = false;
				clearPromptTimer();
				persist();
				ctx.ui.notify("Notificaciones silenciadas", "info");
				return;
			}
			if (action === "test") {
				const project = basename(ctx.cwd);
				const title = project && project !== "Pi" ? `Pi · ${project}` : "Pi";
				ctx.ui.notify(
					"Notificación de prueba en 3s (cambia de ventana para probar el clic; si macOS pide permiso, apruébalo)...",
					"info",
				);
				setTimeout(() => {
					void sendMacNotification(title, "Notificación de prueba", sound, {
						bypassFocusCheck: true,
					});
				}, 3000);
				return;
			}
			if (action === "settings") {
				if (!ctx.hasUI) {
					ctx.ui.notify("El menú settings requiere UI interactiva.", "info");
					return;
				}
				const targetOptions = [
					{ key: "sound", label: `Sonido de notificaciones (actual: ${sound})` },
					{ key: "errorSound", label: `Sonido de errores (actual: ${errorSound})` },
				] as const;
				const chosenTarget = await ctx.ui.select(
					"Configuración de pi-macos-notify",
					targetOptions.map((o) => o.label),
				);
				if (!chosenTarget) return;

				const target = targetOptions.find((o) => o.label === chosenTarget)?.key;
				if (!target) return;

				if (target === "sound") {
					const nextSound = await pickSound("Elige el sonido de notificaciones", sound, ctx);
					if (!nextSound) return;
					sound = nextSound;
					persist();
					previewSound(sound);
					ctx.ui.notify(`Sonido de notificaciones actualizado a: ${sound}`, "info");
					return;
				}

				const nextErrorSound = await pickSound("Elige el sonido para errores", errorSound, ctx);
				if (!nextErrorSound) return;
				errorSound = nextErrorSound;
				persist();
				previewSound(errorSound);
				ctx.ui.notify(`Sonido de errores actualizado a: ${errorSound}`, "info");
				return;
			}

			if (action === "uninstall") {
				if (ctx.hasUI) {
					const confirm = await ctx.ui.select(
						"¿Borrar la mini app, configuración y caché de macOS?",
						["Sí, borrar archivos locales", "Cancelar"],
					);
					if (confirm !== "Sí, borrar archivos locales") return;
				}
				stopPreview();
				clearPromptTimer();
				enabled = false;
				await uninstallMacArtifacts();
				ctx.ui.notify(
					"Archivos de macOS eliminados. Para quitar la extensión de Pi ejecuta: pi remove npm:pi-macos-notify",
					"info",
				);
				return;
			}

			ctx.ui.notify(
				`Notificaciones: ${enabled ? "activadas" : "silenciadas"}. Uso: /notify on | off | test | settings | uninstall`,
				"info",
			);
		},
	});

	pi.on("session_start", async (_event, ctx) => {
		void initTerminalBundleFallback();
		if (!onboarded && ctx.hasUI) {
			onboarded = true;
			persist();
			ctx.ui.notify(
				"pi-macos-notify activo. Si es la primera vez, ejecuta /notify test y aprueba las notificaciones en macOS.",
				"info",
			);
		}
	});

	pi.on("agent_start", async () => {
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

		const project = basename(ctx.cwd);
		const title = project && project !== "Pi" ? `Pi · ${project}` : "Pi";
		const detail = event.title ? truncate(event.title, MAX_PREVIEW_CHARS) : "Esperando tu confirmación";

		promptTimer = setTimeout(() => {
			promptTimer = null;
			void sendMacNotification(title, `⏸ ${detail}`, sound);
		}, promptDelayMs);
	});

	pi.on("ui_prompt_end", async () => {
		clearPromptTimer();
	});

	pi.on("agent_settled", async (event, ctx) => {
		clearPromptTimer();
		const preview = lastPreview;
		const errors = toolErrors;
		lastPreview = undefined;
		toolErrors = 0;

		if (!enabled || !ctx.hasUI || event.aborted) return;

		const project = basename(ctx.cwd);
		const title = project && project !== "Pi" ? `Pi · ${project}` : "Pi";
		const body = buildSettledBody(errors, preview);
		const activeSound = sound === "none" ? "none" : errors > 0 ? errorSound : sound;
		await sendMacNotification(title, body, activeSound);
	});
}
