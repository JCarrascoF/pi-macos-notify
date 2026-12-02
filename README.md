# pi-ding

Zero-dependency macOS notification extension for [Pi](https://pi.dev).

## Features

- **Agent completion (`agent_settled`)**: notifies with elapsed time, tool error indicator (`⚠️` + `Basso` sound when any tool fails), and a short preview of the last assistant line. Skips aborted runs (`Escape`) and short runs under 5s.
- **Blocking UI prompts (`ui_prompt_start`)**: notifies when Pi is waiting on a confirmation/selection dialog for more than 1.5s.
- **Focus-aware**: suppresses notifications when your terminal/IDE (`Ghostty`, `iTerm2`, `Terminal`, `WezTerm`, `Warp`, `Kitty`, `VS Code`, `Cursor`, `Zed`, `Windsurf`, `Antigravity`) is already in the foreground.
- **Click-to-focus**: uses `terminal-notifier` (`-activate <bundleId>`) when installed, falling back automatically to `osascript`.
- **`/notify` command**: `/notify on`, `/notify off`, `/notify test`.

## Install

```bash
pi install git:github.com/JCarrascoF/pi-ding
```

Or symlink `src/index.ts` into `~/.pi/agent/extensions/notify.ts`.

## Configuration (optional env vars)

| Variable | Default | Description |
| --- | --- | --- |
| `PI_NOTIFY_MIN_MS` | `5000` | Minimum run duration (ms) before notifying |
| `PI_NOTIFY_PROMPT_DELAY_MS` | `1500` | Delay (ms) before notifying on a blocking prompt |
| `PI_NOTIFY_SOUND` | `Glass` | macOS sound name, or `none` to mute |
| `PI_NOTIFY_ERROR_SOUND` | `Basso` | macOS sound name when tool errors occurred |
| `PI_NOTIFY_SKIP_FOCUS_CHECK` | `0` | Set to `1` to notify even when terminal is focused |
