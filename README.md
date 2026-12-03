<p align="center">
  <img src="assets/pi-macos-notify-icon.png" alt="icono de pi-macos-notify" width="128" />
</p>

<h1 align="center">pi-macos-notify</h1>

<p align="center">
  Extensión de notificaciones nativas en macOS para <a href="https://pi.dev">Pi</a>, sin dependencias externas.
  <br />
  <sub>Español · <a href="README.en.md">English</a></sub>
</p>

<p align="center">
  <a href="https://github.com/JCarrascoF/pi-macos-notify/actions/workflows/ci.yml"><img src="https://github.com/JCarrascoF/pi-macos-notify/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/JCarrascoF/pi-macos-notify/releases"><img src="https://img.shields.io/github/v/release/JCarrascoF/pi-macos-notify" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
</p>

<p align="center">
  <img src="assets/pi-macos-notify-example.png" alt="Ejemplo de notificación nativa de pi-macos-notify en macOS" width="380" />
</p>

---

## Características

- **Fin de ejecución (`agent_settled`)**: notifica con indicador de errores en herramientas (`⚠️` + sonido de error si alguna falló) y un breve extracto de la última línea del asistente. Omite ejecuciones abortadas (`Escape`).
- **Prompts bloqueantes (`ui_prompt_start`)**: avisa cuando Pi lleva más de 1.5s esperando una confirmación o selección.
- **Detección de foco**: silencia las notificaciones cuando tu terminal o IDE (`Ghostty`, `iTerm2`, `Terminal`, `WezTerm`, `Warp`, `Kitty`, `VS Code`, `Cursor`, `Zed`, `Windsurf`, `Antigravity`) ya está en primer plano.
- **Icono nativo y clic para enfocar**: compila y cachea automáticamente una mini `.app` en Swift (`~/.pi/agent/pi-macos-notify.app`) con el icono de `pi-macos-notify` y retorno a tu terminal al hacer clic. Usa `terminal-notifier` si está instalado, o `osascript` como último respaldo.
- **Comando `/notify` interactivo**: activa o silencia avisos, envía una prueba o elige y previsualiza sonidos del sistema desde Pi.
- **Onboarding en primer arranque**: al iniciar la sesión por primera vez, muestra un aviso indicando que ejecutes `/notify test` y apruebes las notificaciones en macOS.
- **Prueba diferida**: `/notify test` envía la notificación de prueba tras ~3s, para que puedas cambiar de ventana antes de verla.

## Instalación

```bash
pi install npm:pi-macos-notify
# o desde GitHub:
pi install git:github.com/JCarrascoF/pi-macos-notify
```

También puedes enlazar `src/index.ts` en `~/.pi/agent/extensions/notify.ts`.

## Uso

Ejecuta `/notify` sin argumentos para abrir el selector interactivo, o pasa un subcomando directamente:

| Comando | Acción |
| --- | --- |
| `/notify` | Abre el menú interactivo |
| `/notify on` | Activa las notificaciones (persistido) |
| `/notify off` | Silencia las notificaciones (persistido) |
| `/notify test` | Envía una notificación de prueba en ~3s (ignora el foco) |
| `/notify settings` | Elige y previsualiza los sonidos de aviso y de error |
| `/notify uninstall` | Elimina la mini app, configuración y caché local de macOS |

La configuración elegida con `/notify` se guarda en `~/.pi/agent/pi-macos-notify.json`.

## Notas sobre macOS

- **Por qué se crea `pi-macos-notify.app`:** en el primer arranque, `pi-macos-notify` compila una mini app local en Swift (`~/.pi/agent/pi-macos-notify.app`) usando `swiftc` y `sips` (incluidos en macOS / Xcode Command Line Tools). Sirve únicamente para mostrar el icono de `pi-macos-notify` y poder devolver el foco a tu terminal al hacer clic. Opcionalmente puedes instalar `terminal-notifier` (`brew install terminal-notifier`) si lo prefieres.
- **Permisos (una sola vez):**
  - **Notificaciones:** ejecuta `/notify test` la primera vez y pulsa **Permitir** cuando macOS lo solicite.
  - **Automatización (`System Events`):** se usa solo para comprobar qué ventana está en primer plano y silenciar avisos cuando ya estás mirando tu terminal o IDE. Si prefieres denegarlo, `pi-macos-notify` seguirá enviando notificaciones con normalidad.
- **Ajustes recomendados (`Ajustes del Sistema → Notificaciones`):** busca **`Pi Notify`** (o **`terminal-notifier`** si lo usas) en la lista de aplicaciones:
  - **Permitir notificaciones:** asegúrate de que esté activado (útil si cerraste o denegaste el aviso inicial).
  - **Estilo de alerta:** por defecto macOS usa **Tiras** (*Banners*), que desaparecen solas a los pocos segundos. Cámbialo a **Alertas** (*Alerts*) si quieres que permanezcan en pantalla hasta que hagas clic o las cierres.
  - **Modos de concentración / No molestar:** si usas *Focus*, añade `Pi Notify` a las aplicaciones permitidas para no perder avisos.
- **Clic para enfocar la terminal:** hacer clic sobre la notificación devuelve el foco a tu terminal o IDE con `pi-macos-notify.app` o `terminal-notifier` (el respaldo con `osascript` muestra la notificación, pero no soporta clic para enfocar).

## Configuración (variables de entorno opcionales)

Las variables de entorno tienen prioridad sobre lo guardado en `~/.pi/agent/pi-macos-notify.json`:

| Variable | Por defecto | Descripción |
| --- | --- | --- |
| `PI_NOTIFY_PROMPT_DELAY_MS` | `1500` | Retardo (ms) antes de notificar en un prompt bloqueante |
| `PI_NOTIFY_SOUND` | `Glass` | Nombre del sonido de macOS, o `none` para silenciar |
| `PI_NOTIFY_ERROR_SOUND` | `Basso` | Sonido de macOS cuando hubo errores en herramientas |
| `PI_NOTIFY_SKIP_FOCUS_CHECK` | `0` | Ponlo a `1` para notificar aunque la terminal tenga el foco |

## Desarrollo

```bash
npm run check   # Comprobación de sintaxis (Node >= 22.6 / 24)
npm test        # Ejecutar tests unitarios
```

## Desinstalación

1. Ejecuta `/notify uninstall` dentro de Pi para eliminar la mini app compilada (`~/.pi/agent/pi-macos-notify.app`), su registro en LaunchServices, la configuración guardada y la caché temporal de Swift.
2. Desinstala la extensión en Pi:

```bash
pi remove npm:pi-macos-notify
# o si la instalaste desde GitHub:
pi remove git:github.com/JCarrascoF/pi-macos-notify
```

Si ya quitaste el paquete antes de limpiar macOS, puedes ejecutar directamente:

```bash
curl -fsSL https://raw.githubusercontent.com/JCarrascoF/pi-macos-notify/main/scripts/uninstall.sh | bash
```

## Licencia

[MIT](LICENSE)
