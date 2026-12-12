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

- `src/domain/types.ts` — modelo de datos tipado (esquema v4; `migracion.ts` convierte respaldos v1 → v2 → v3 → v4; v4 suma el equipo exacto y los ajustes del plan).
- `src/data/ejercicios.json`, `src/data/plantillas.json` — biblioteca v2 (93 ejercicios, catálogo de 35 piezas de equipo y atajos por ambiente) y 13 plantillas de sesión del Especialista MTB.
- `docs/reglas-v2.md` — reglas v2 (equipo exacto, divisiones, foco secundario, énfasis, variedad, calentamiento, minutos por día, ritmo de progresión, descarga y test inicial).
- `src/motor/` — motor de reglas sin IA:
  - `equipo.ts` (reglas v2 §1: catálogo, atajos, elegibilidad por kit, carga mínima y tope de la carga sugerida), `elegibilidad.ts` (§1 filtros por equipo, nivel, lesiones y dolor), `seleccion.ts` (§2 sustitución, §4.3 elección determinista),
  - `ubicacion.ts` (§4.2 reparto y §5 ubicación respecto de los días en bici), `dosis.ts` (§6 volumen),
  - `generar.ts` (arma la semana, §4.4 recorte por duración, §7 carrera), `progresion.ts` (§8 progresión, §8.5 adherencia, §9 descarga),
  - `textoIA.ts` (texto del botón «Copiar para revisar con IA»; no se envía a ningún servicio).
  - `enfasis.ts` (reglas v2 §5), `extras.ts` (calentamiento y vuelta a la calma, §7); divisiones, foco secundario, variedad y minutos por día en `ubicacion.ts` y `generar.ts`; ritmo de progresión y frecuencia de descarga en `progresion.ts`,
  - `edicion.ts` (cambios a mano: agregar, quitar/restaurar, fijar y reiniciar la semana; se guardan en `personalizacion` y el motor los respeta las semanas siguientes),
  - `descanso.ts` (temporizador de descanso: lee el descanso de la dosis, ±15 s, pausa, aviso previo a los 10 s). El aviso (`ui/aviso.ts`) se genera con Web Audio, sin internet, y es configurable en Perfil o con 🔔 en el temporizador: sonido, vibración, volumen, 3 tonos y aviso previo (`DatosApp.temporizador`, v6, APP-13).
- `tools/` — `validar_biblioteca.py` (corre en CI), `simular.py` (referencia en Python) y `fixture_simular.py`, que genera el fixture con el que las pruebas comprueban que el motor TS elige igual que la referencia.
- `src/storage/almacen.ts` — persistencia local.
- `src/storage/respaldo.ts` — exportar/importar respaldo con validación.
- `src/ui/` — pantallas.

## Publicación

GitHub Actions (`.github/workflows/deploy.yml`) valida la biblioteca, corre lint, pruebas y build en cada push y publica `dist/` en GitHub Pages cuando el push es a `main`.
