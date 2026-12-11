# APPGYM

PWA personal que genera planes semanales de gimnasio para un piloto de enduro / downhill MTB.

- **Costo $0**: sin servidor, sin APIs de IA. Hosting en GitHub Pages.
- **Datos solo en el teléfono** (localStorage) con respaldo exportable/importable en JSON.
- **Funciona sin conexión** después de la primera visita (service worker con Workbox).
- Interfaz en español, pensada para Chrome en Android.

App publicada: https://rodwski.github.io/appgym/

## Instalar en Android

1. Abre la URL en Chrome.
2. Menú ⋮ → **Agregar a la pantalla de inicio** (o **Instalar app**).

## Desarrollo

```bash
npm install
npm run dev        # servidor local (http://localhost:5173/appgym/)
npm test           # pruebas (Vitest)
npm run lint       # oxlint
npm run build      # typecheck + build de producción en dist/
npm run preview    # sirve dist/ para probar el service worker
```

## Estructura

- `src/domain/types.ts` — modelo de datos tipado (perfil, salud/lesiones, bici, ambiente, foco, disponibilidad, plan semanal, registro de sesiones).
- `src/storage/almacen.ts` — persistencia local.
- `src/storage/respaldo.ts` — exportar/importar respaldo con validación.
- `src/ui/` — pantallas.

## Publicación

GitHub Actions (`.github/workflows/deploy.yml`) corre lint, pruebas y build en cada push y publica `dist/` en GitHub Pages cuando el push es a `main`.
