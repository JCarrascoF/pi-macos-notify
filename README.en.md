<p align="center">
  <img src="assets/pi-macos-notify-icon.png" alt="pi-macos-notify icon" width="128" />
</p>

<h1 align="center">pi-macos-notify</h1>

<p align="center">
  Zero-dependency macOS notification extension for <a href="https://pi.dev">Pi</a>.
  <br />
  <sub><a href="README.md">Español</a> · English</sub>
</p>

<p align="center">
  <a href="https://github.com/JCarrascoF/pi-macos-notify/actions/workflows/ci.yml"><img src="https://github.com/JCarrascoF/pi-macos-notify/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/JCarrascoF/pi-macos-notify/releases"><img src="https://img.shields.io/github/v/release/JCarrascoF/pi-macos-notify" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
</p>

<p align="center">
  <img src="assets/pi-macos-notify-example.png" alt="Example of pi-macos-notify native macOS notification" width="380" />
</p>

---

## Features

- **Agent completion (`agent_settled`)**: notifies with a tool error indicator (`⚠️` + error sound if any tool failed), and a short preview of the last assistant line. Skips aborted runs (`Escape`).
- **Blocking UI prompts (`ui_prompt_start`)**: notifies when Pi is waiting on a confirmation or selection dialog for more than 1.5s.
- **Focus-aware**: suppresses notifications when your terminal or IDE (`Ghostty`, `iTerm2`, `Terminal`, `WezTerm`, `Warp`, `Kitty`, `VS Code`, `Cursor`, `Zed`, `Windsurf`, `Antigravity`) is already in the foreground.
- **Native icon & click-to-focus**: automatically builds and caches a lightweight Swift `.app` notifier (`~/.pi/agent/pi-macos-notify.app`) with the custom `pi-macos-notify` icon and click-to-focus back to your terminal. Uses `terminal-notifier` if installed, or falls back to `osascript`.
- **Interactive `/notify` command**: toggle notifications, send a test notification, or pick and live-preview system sounds right inside Pi.
- **First-run onboarding**: on first session start, shows a hint to run `/notify test` and approve notifications in macOS.
- **Delayed test**: `/notify test` sends the test notification after ~3s, so you can switch windows before it appears.

## Install

```bash
pi install npm:pi-macos-notify
# or from GitHub:
pi install git:github.com/JCarrascoF/pi-macos-notify
```

Or symlink `src/index.ts` into `~/.pi/agent/extensions/notify.ts`.

## Usage

Run `/notify` with no arguments to open the interactive menu, or pass a subcommand directly:

| Command | Action |
| --- | --- |
| `/notify` | Open interactive action selector |
| `/notify on` | Enable notifications (persisted) |
| `/notify off` | Mute notifications (persisted) |
| `/notify test` | Send a test notification after ~3s (ignores focus check) |
| `/notify settings` | Choose and live-preview notification & error sounds |
| `/notify uninstall` | Remove the helper app, saved settings, and local macOS cache |

Settings chosen via `/notify` are saved to `~/.pi/agent/pi-macos-notify.json`.

## macOS Notes

- **Why `pi-macos-notify.app` is created**: on first run, `pi-macos-notify` compiles a tiny local Swift helper app (`~/.pi/agent/pi-macos-notify.app`) using `swiftc` and `sips` (built into macOS / Xcode Command Line Tools). Its only purpose is to display the `pi-macos-notify` icon and focus your terminal when you click a notification. You can optionally install `terminal-notifier` (`brew install terminal-notifier`) if you prefer it.
- **One-time permissions**:
  - **Notifications**: run `/notify test` the first time and click **Allow** when macOS prompts you.
  - **Automation (`System Events`)**: used solely to check the frontmost window so notifications are suppressed while you are already looking at your terminal or IDE. If denied, `pi-macos-notify` fails open and still delivers notifications.
- **Recommended settings (`System Settings → Notifications`)**: find **`Pi Notify`** (or **`terminal-notifier`** if installed) in the app list:
  - **Allow Notifications**: make sure it is turned on (useful if you dismissed or denied the initial prompt).
  - **Alert style**: macOS defaults to **Banners**, which auto-dismiss after a few seconds. Switch to **Alerts** if you want notifications to stay on screen until you click or dismiss them.
  - **Focus / Do Not Disturb**: if you use macOS Focus modes, add `Pi Notify` to allowed apps so alerts are not silenced.
- **Click-to-focus**: clicking a notification brings your terminal or IDE back to the foreground when using `pi-macos-notify.app` or `terminal-notifier` (the `osascript` fallback displays notifications without click-to-focus).

## Configuration (optional env vars)

Environment variables override values saved in `~/.pi/agent/pi-macos-notify.json`:

| Variable | Default | Description |
| --- | --- | --- |
| `PI_NOTIFY_PROMPT_DELAY_MS` | `1500` | Delay (ms) before notifying on a blocking prompt |
| `PI_NOTIFY_SOUND` | `Glass` | macOS sound name, or `none` to mute |
| `PI_NOTIFY_ERROR_SOUND` | `Basso` | macOS sound name when tool errors occurred |
| `PI_NOTIFY_SKIP_FOCUS_CHECK` | `0` | Set to `1` to notify even when terminal is focused |

## Development

```bash
npm run check   # Syntax check (Node >= 22.6 / 24)
npm test        # Run unit tests
```

## Uninstall

1. Run `/notify uninstall` inside Pi to remove the compiled helper app (`~/.pi/agent/pi-macos-notify.app`), its LaunchServices registration, saved settings, and Swift build cache.
2. Remove the extension from Pi:

```bash
pi remove npm:pi-macos-notify
# or if installed from GitHub:
pi remove git:github.com/JCarrascoF/pi-macos-notify
```

If you already removed the package before cleaning up macOS, you can run:

```bash
curl -fsSL https://raw.githubusercontent.com/JCarrascoF/pi-macos-notify/main/scripts/uninstall.sh | bash
```

## License

[MIT](LICENSE)
