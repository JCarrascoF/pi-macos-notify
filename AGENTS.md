# AGENTS.md

## Versionado en PRs

- `package.json` (`version`) es la única fuente de verdad del versionado del paquete.
- Aplica el bump de versión (SemVer) **siempre como último commit dedicado de la rama**, una vez terminados todos los cambios y antes de abrir/mergear la PR:
  - `minor`: nueva funcionalidad retrocompatible.
  - `patch`: bugfixes o ajustes menores.
  - `major`: cambios incompatibles (comando `/notify` o variables de entorno `PI_NOTIFY_*`).
  - Sin bump si la PR solo toca docs, tests o CI. (Si hay duda entre niveles, pregunta antes.)
- Para aplicar el bump: ejecuta `npm version <patch|minor|major> --no-git-tag-version` (actualiza `package.json` sin crear tag local) y valida con `node --check src/index.ts`.
- **No crees tags (`v*`) ni GitHub Releases manualmente**: al mergear a `main` con `version` actualizada en `package.json`, `.github/workflows/release.yml` crea el tag y publica el Release automáticamente.
- El mismo workflow **stagea** la publicación en npm (`npm stage publish`): el paquete NO se publica automáticamente al mergear. Requiere aprobación manual posterior con `npm stage approve <stage-id>` (ver `npm stage list`).
