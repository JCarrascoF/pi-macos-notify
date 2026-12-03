<p align="center">
  <img src="assets/pi-ding-icon.png" alt="icono de pi-ding" width="128" />
</p>

<h1 align="center">pi-ding</h1>

<p align="center">
  Extensión de notificaciones nativas en macOS para <a href="https://pi.dev">Pi</a>, sin dependencias externas.
  <br />
  <sub>Español · <a href="README.en.md">English</a></sub>
</p>

---

## Características

- **Fin de ejecución (`agent_settled`)**: notifica con indicador de errores en herramientas (`⚠️` + sonido de error si alguna falló) y un breve extracto de la última línea del asistente. Omite ejecuciones abortadas (`Escape`).
- **Prompts bloqueantes (`ui_prompt_start`)**: avisa cuando Pi lleva más de 1.5s esperando una confirmación o selección.
- **Detección de foco**: silencia las notificaciones cuando tu terminal o IDE (`Ghostty`, `iTerm2`, `Terminal`, `WezTerm`, `Warp`, `Kitty`, `VS Code`, `Cursor`, `Zed`, `Windsurf`, `Antigravity`) ya está en primer plano.
- **Icono nativo y clic para enfocar**: compila y cachea automáticamente una mini `.app` en Swift (`~/.pi/agent/pi-ding-notifier.app`) con el icono de `pi-ding` y retorno a tu terminal al hacer clic. Usa `terminal-notifier` si está instalado, o `osascript` como último respaldo.
- **Comando `/ding` interactivo**: activa o silencia avisos, envía una prueba o elige y previsualiza sonidos del sistema desde Pi.
- **Onboarding en primer arranque**: al iniciar la sesión por primera vez, muestra un aviso indicando que ejecuta `/ding test` y aprueba las notificaciones en macOS.
- **Prueba diferida**: `/ding test` envía la notificación de prueba tras ~3s, para que puedas cambiar de ventana antes de verla.

## Instalación

```bash
pi install git:github.com/JCarrascoF/pi-ding
```

También puedes enlazar `src/index.ts` en `~/.pi/agent/extensions/ding.ts`.

## Uso

Ejecuta `/ding` sin argumentos para abrir el selector interactivo, o pasa un subcomando directamente:

| Comando | Acción |
| --- | --- |
| `/ding` | Abre el menú interactivo |
| `/ding on` | Activa las notificaciones (persistido) |
| `/ding off` | Silencia las notificaciones (persistido) |
| `/ding test` | Envía una notificación de prueba en ~3s (ignora el foco) |
| `/ding settings` | Elige y previsualiza los sonidos de aviso y de error |

La configuración elegida con `/ding` se guarda en `~/.pi/agent/pi-ding.json`.

## Notas sobre macOS

- **Sin herramientas extra:** `pi-ding` usa `swiftc` y `sips` incluidos en macOS la primera vez para compilar `~/.pi/agent/pi-ding-notifier.app`. Opcionalmente puedes instalar `terminal-notifier` (`brew install terminal-notifier`) si lo prefieres.
- **Permisos:** macOS puede pedir permiso una vez para **Notificaciones** y otra para **Automatización** (`System Events`, para comprobar la ventana activa). Si se deniega Automatización, `pi-ding` sigue enviando notificaciones con normalidad.

## Configuración (variables de entorno opcionales)

Las variables de entorno tienen prioridad sobre lo guardado en `~/.pi/agent/pi-ding.json`:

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
