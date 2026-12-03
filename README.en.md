<p align="center">
  <img src="assets/pi-ding-icon.png" alt="pi-ding icon" width="128" />
</p>

<h1 align="center">pi-ding</h1>

<p align="center">
  Zero-dependency macOS notification extension for <a href="https://pi.dev">Pi</a>.
  <br />
  <sub><a href="README.md">Español</a> · English</sub>
</p>

---

## Features

- **Agent completion (`agent_settled`)**: notifies with a tool error indicator (`⚠️` + error sound if any tool failed), and a short preview of the last assistant line. Skips aborted runs (`Escape`).
- **Blocking UI prompts (`ui_prompt_start`)**: notifies when Pi is waiting on a confirmation or selection dialog for more than 1.5s.
- **Focus-aware**: suppresses notifications when your terminal or IDE (`Ghostty`, `iTerm2`, `Terminal`, `WezTerm`, `Warp`, `Kitty`, `VS Code`, `Cursor`, `Zed`, `Windsurf`, `Antigravity`) is already in the foreground.
- **Native icon & click-to-focus**: automatically builds and caches a lightweight Swift `.app` notifier (`~/.pi/agent/pi-ding-notifier.app`) with the custom `pi-ding` icon and click-to-focus back to your terminal. Uses `terminal-notifier` if installed, or falls back to `osascript`.
- **Interactive `/ding` command**: toggle notifications, send a test ding, or pick and live-preview system sounds right inside Pi.
- **First-run onboarding**: on first session start, shows a hint to run `/ding test` and approve notifications in macOS.
- **Delayed test**: `/ding test` sends the test notification after ~3s, so you can switch windows before it appears.

## Install

```bash
pi install git:github.com/JCarrascoF/pi-ding
```

Or symlink `src/index.ts` into `~/.pi/agent/extensions/ding.ts`.

## Usage

Run `/ding` with no arguments to open the interactive menu, or pass a subcommand directly:

| Command | Action |
| --- | --- |
| `/ding` | Open interactive action selector |
| `/ding on` | Enable notifications (persisted) |
| `/ding off` | Mute notifications (persisted) |
| `/ding test` | Send a test notification after ~3s (ignores focus check) |
| `/ding settings` | Choose and live-preview notification & error sounds |

Settings chosen via `/ding` are saved to `~/.pi/agent/pi-ding.json`.

## macOS Notes

- **No extra tools required**: `pi-ding` uses built-in `swiftc` and `sips` on first run to compile `~/.pi/agent/pi-ding-notifier.app`. You can optionally install `terminal-notifier` (`brew install terminal-notifier`) if you prefer it.
- **Permissions**: macOS may prompt once for **Notifications** and once for **Automation** (`System Events`, used to check the frontmost window). If Automation is denied, `pi-ding` fails open and still delivers notifications.

## Configuration (optional env vars)

Environment variables override values saved in `~/.pi/agent/pi-ding.json`:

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
