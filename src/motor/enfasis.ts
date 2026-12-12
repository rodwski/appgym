/** Énfasis por zona (reglas v2 §5). */
import type { DiaBici, Lesion, ZonaEnfasis } from '../domain/types'
import { NOMBRE_ENFASIS, NOMBRE_ZONA } from '../domain/types'
import type { Espacio } from './biblioteca'

export const ZONAS_ENFASIS: readonly ZonaEnfasis[] = ['core', 'agarre', 'piernas', 'espalda', 'hombros']

/** Regla E1: patrones de cada zona. */
export const PATRONES_ENFASIS: Record<ZonaEnfasis, readonly string[]> = {
  core: ['core_antiextension', 'core_lateral', 'core_antirrotacion', 'acarreo'],
  agarre: ['agarre', 'brazos', 'acarreo'],
  piernas: ['sentadilla', 'unilateral_pierna', 'bisagra', 'extension_cadera', 'flexion_rodilla', 'tobillo', 'aductores'],
  espalda: ['tiron_horizontal', 'tiron_vertical'],
  hombros: ['hombro', 'empuje_vertical'],
}

/** Regla E2: espacio extra de la zona. */
export const ESPACIO_E2: Record<ZonaEnfasis, Espacio> = {
  core: { bloque: 'accesorio', patrones: ['core_antiextension', 'core_lateral', 'core_antirrotacion'], focoPreferido: null, regionPasoB: 'core' },
  agarre: { bloque: 'accesorio', patrones: ['agarre', 'brazos', 'acarreo'], focoPreferido: null, regionPasoB: 'superior' },
  piernas: {
    bloque: 'accesorio',
    patrones: ['unilateral_pierna', 'flexion_rodilla', 'extension_cadera', 'tobillo'],
    focoPreferido: 'fuerza',
    regionPasoB: 'inferior',
  },
  espalda: { bloque: 'accesorio', patrones: ['tiron_horizontal', 'tiron_vertical'], focoPreferido: 'fuerza', regionPasoB: 'superior' },
  hombros: { bloque: 'accesorio', patrones: ['hombro', 'empuje_vertical'], focoPreferido: 'prevencion', regionPasoB: 'superior' },
}

/** Índice de espacio del espacio extra de énfasis (90 + zona); no choca con plantillas ni agregados (100+). */
export const ESPACIO_ENFASIS = 90
export const indiceE2 = (z: ZonaEnfasis) => ESPACIO_ENFASIS + ZONAS_ENFASIS.indexOf(z)
export const esIndiceE2 = (i: number) => i >= ESPACIO_ENFASIS && i < ESPACIO_ENFASIS + ZONAS_ENFASIS.length
export const espacioE2DeIndice = (i: number): Espacio | undefined =>
  esIndiceE2(i) ? ESPACIO_E2[ZONAS_ENFASIS[i - ESPACIO_ENFASIS]] : undefined

/** Lesión actual que pausa cada zona de énfasis. */
const PAUSA: Record<string, ZonaEnfasis[]> = {
  rodilla: ['piernas'],
  tobillo: ['piernas'],
  hombro: ['hombros', 'espalda'],
  muneca: ['agarre'],
  lumbar: ['core', 'espalda'],
  cuello: ['hombros'],
}

/** Zonas de énfasis activas y avisos de las pausadas por lesión actual. */
export function enfasisActivo(zonas: readonly ZonaEnfasis[], lesiones: Pick<Lesion, 'zona' | 'estado'>[]) {
  const activas: ZonaEnfasis[] = []
  const avisos: string[] = []
  for (const z of zonas.slice(0, 2)) {
    const l = lesiones.find((x) => x.estado === 'actual' && PAUSA[x.zona]?.includes(z))
    if (l) avisos.push(`Pausamos el énfasis en ${NOMBRE_ENFASIS[z].toLowerCase()} para cuidar tu ${NOMBRE_ZONA[l.zona]}.`)
    else activas.push(z)
  }
  return { activas, avisos }
}

/** Zonas que suman espacio extra (E2): piernas solo E1 si hay 2 o más días de bici fuerte. */
export function zonasE2(activas: readonly ZonaEnfasis[], diasBici: DiaBici[]): ZonaEnfasis[] {
  const fuertes = diasBici.filter((b) => b.tipo === 'fuerte').length
  return activas.filter((z) => !(z === 'piernas' && fuertes >= 2))
}

/** E1: series extra (+1, tope 5) si el patrón es de una zona activa. */
export function seriesConEnfasis(series: number, bloque: string, patron: string, activas: readonly ZonaEnfasis[]): number {
  if (bloque !== 'principal' && bloque !== 'accesorio' && bloque !== 'core') return series
  if (!activas.some((z) => PATRONES_ENFASIS[z].includes(patron))) return series
  return Math.max(series, Math.min(5, series + 1))
}
