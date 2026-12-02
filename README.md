<p align="center">
  <img src="assets/pi-ding-icon.png" alt="pi-ding icon" width="128" />
</p>

# pi-ding

Zero-dependency macOS notification extension for [Pi](https://pi.dev).

## Features

- **Agent completion (`agent_settled`)**: notifies with elapsed time, tool error indicator (`⚠️` + error sound when any tool fails; `Basso` by default), and a short preview of the last assistant line. Skips aborted runs (`Escape`) and short runs under 5s.
- **Blocking UI prompts (`ui_prompt_start`)**: notifies when Pi is waiting on a confirmation/selection dialog for more than 1.5s.
- **Focus-aware**: suppresses notifications when your terminal/IDE (`Ghostty`, `iTerm2`, `Terminal`, `WezTerm`, `Warp`, `Kitty`, `VS Code`, `Cursor`, `Zed`, `Windsurf`, `Antigravity`) is already in the foreground.
- **Click-to-focus**: uses `terminal-notifier` (`-activate <bundleId>`) when installed, falling back automatically to a native `.app` notifier (preserving the custom icon) and then to `osascript`.
- **`/ding` command**: run `/ding` to pick an action interactively, or pass `/ding on`, `/ding off`, `/ding test`, `/ding settings` (choose and preview notification sounds, saved to `~/.pi/agent/pi-ding.json`).

## Install

```bash
pi install git:github.com/JCarrascoF/pi-ding
```

Or symlink `src/index.ts` into `~/.pi/agent/extensions/notify.ts`.

### Optional: Click-to-focus

Install `terminal-notifier` if you want clicking a notification to bring your terminal back to the foreground:

```bash
brew install terminal-notifier
```

Without it, `pi-ding` automatically builds and caches a lightweight native macOS `.app` notifier in `~/.pi/agent/pi-ding-notifier.app` (using built-in `swiftc` and `sips`) so notifications still show the custom `pi-ding` icon.

### macOS Permissions

- **Notifications**: macOS may prompt you to allow notifications from your terminal or `terminal-notifier` on first run.
- **Focus detection**: checking the active foreground window uses `System Events` via `osascript`, which may trigger a one-time Automation permission prompt. If denied, `pi-ding` fails open and still delivers notifications normally (you can also disable the check with `PI_NOTIFY_SKIP_FOCUS_CHECK=1`).

## Configuration (optional env vars)

| Variable | Default | Description |
| --- | --- | --- |
| `PI_NOTIFY_MIN_MS` | `5000` | Minimum run duration (ms) before notifying |
| `PI_NOTIFY_PROMPT_DELAY_MS` | `1500` | Delay (ms) before notifying on a blocking prompt |
| `PI_NOTIFY_SOUND` | `Glass` | macOS sound name, or `none` to mute |
| `PI_NOTIFY_ERROR_SOUND` | `Basso` | macOS sound name when tool errors occurred |
| `PI_NOTIFY_SKIP_FOCUS_CHECK` | `0` | Set to `1` to notify even when terminal is focused |
