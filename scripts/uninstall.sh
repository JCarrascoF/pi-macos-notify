#!/usr/bin/env bash
set -euo pipefail

# Keep in sync with uninstallMacArtifacts() in src/native-notifier.ts (same target list).

LSREGISTER="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
AGENT_DIR="${HOME}/.pi/agent"
TMP_BASE="${TMPDIR:-/tmp}"

unregister_app() {
	local app_path="$1"
	if [[ -d "${app_path}" && -x "${LSREGISTER}" ]]; then
		"${LSREGISTER}" -u "${app_path}" >/dev/null 2>&1 || true
	fi
}

unregister_app "${AGENT_DIR}/pi-macos-notify.app"
unregister_app "${AGENT_DIR}/pi-ding-notifier.app"

rm -rf \
	"${AGENT_DIR}/pi-macos-notify.app" \
	"${AGENT_DIR}/pi-macos-notify.json" \
	"${AGENT_DIR}/pi-ding-notifier.app" \
	"${AGENT_DIR}/pi-ding.json" \
	"${TMP_BASE}/pi-macos-notify-swift-cache" \
	"${TMP_BASE}/pi-ding-swift-cache"

echo "Limpiados los archivos y cachés de pi-macos-notify en macOS."
echo "Para desinstalar la extensión de Pi, ejecuta:"
echo "  pi remove npm:pi-macos-notify"
echo "  # o: pi remove git:github.com/JCarrascoF/pi-macos-notify"
