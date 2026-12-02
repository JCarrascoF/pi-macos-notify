export const MAX_PREVIEW_CHARS = 90;

/** Format a millisecond duration into a compact human-readable string (e.g. "12s", "2m 5s"). */
export function formatDuration(ms: number): string {
	const totalSeconds = Math.max(0, Math.round(ms / 1000));
	if (totalSeconds < 60) {
		return `${totalSeconds}s`;
	}
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = totalSeconds % 60;
	return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

/** Collapse whitespace and truncate text to maxChars with an ellipsis if needed. */
export function truncate(text: string, maxChars = MAX_PREVIEW_CHARS): string {
	const normalized = text.replace(/\s+/g, " ").trim();
	if (normalized.length <= maxChars) return normalized;
	return `${normalized.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
}

/** Extract a clean single-line preview from the last non-empty line of an assistant message. */
export function extractMessagePreview(message: unknown): string | undefined {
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
