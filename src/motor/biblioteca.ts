import datosEjercicios from '../data/ejercicios.json'
import datosPlantillas from '../data/plantillas.json'
import type { BloqueEspacio, CodigoPlantilla, Nivel, Zona } from '../domain/types'

export type FocoEjercicio = 'fuerza' | 'potencia' | 'resistencia' | 'movilidad' | 'tecnica' | 'prevencion'
export type BloqueEjercicio = Exclude<BloqueEspacio, 'circuito'>
export type TipoDosis = 'reps' | 'reps_lado' | 'segundos' | 'segundos_lado' | 'metros' | 'intervalos'

export type TipoLesion =
  | 'tendinopatia'
  | 'esguince'
  | 'desgarro'
  | 'contusion'
  | 'postoperatorio'
  | 'fractura'
  | 'luxacion'
  | 'dolor_inespecifico'
  | 'otro'

/** Reglas v3 §1.6: ejercicio de readaptación (solo bloque de readaptación o agregado a mano). */
export interface Readaptacion {
  zonas: Zona[]
  tipos: TipoLesion[]
  /** Grados de lesión en que se usa (fase 1–2: G1 y G2; fase 3: G0 y G1). */
  grados: number[]
  fase: 1 | 2 | 3
}

export interface Alternativa {
  id: string
  motivo: 'equipo' | 'lesion' | 'nivel' | 'variedad'
  zona?: Zona
}

export interface Ejercicio {
  id: string
  nombre: string
  descripcion: string
  equipo: string[]
  /** Grupos de piezas: hace falta al menos una de cada grupo (reglas v2 §1.3). */
  equipoReq: string[][]
  /** Carga con pesas (reglas v2 §1.4); null = sin pesas. */
  carga: { piezas: string[]; modo: 'par' | 'una' | 'barra' | 'maquina'; minKg: number; opcional: boolean } | null
  /** Derivado de los atajos (solo informativo en v2). */
  ambientes: string[]
  patron: string
  focos: FocoEjercicio[]
  nivel: Nivel
  bloque: BloqueEjercicio
  tipoDosis: TipoDosis
  cargable: boolean
  contraindicaciones: Zona[]
  precauciones: Zona[]
  alternativas: Alternativa[]
  progresaA: string | null
  /** null = ejercicio normal. Con valor, el motor no lo elige para los espacios de las plantillas. */
  readaptacion: Readaptacion | null
  utilidadMtb: string
  video: string | null
  busquedaVideo: string
}

export interface Espacio {
  bloque: BloqueEspacio
  patrones: string[]
  focoPreferido: FocoEjercicio | null
  /** Paso B solo con patrones de esta región o de core (reglas v2 §3bis). */
  regionPasoB?: 'superior' | 'inferior' | 'core'
}

export type Region = 'superior' | 'inferior' | 'core' | 'general'

export const EJERCICIOS: readonly Ejercicio[] = datosEjercicios.ejercicios as unknown as Ejercicio[]
export const PLANTILLAS: Record<CodigoPlantilla, Espacio[]> = datosPlantillas as Record<CodigoPlantilla, Espacio[]>
export const ETIQUETAS = datosEjercicios.enums
export const REGION_PATRON: Record<string, Region> = Object.fromEntries(
  Object.entries(datosEjercicios.regionPatron as Record<Region, string[]>).flatMap(([r, ps]) => ps.map((p) => [p, r as Region])),
)

const POR_ID = new Map(EJERCICIOS.map((e) => [e.id, e]))

export function ejercicio(id: string): Ejercicio {
  const e = POR_ID.get(id)
  if (!e) throw new Error(`Ejercicio desconocido: ${id}`)
  return e
}

export function existeEjercicio(id: string): boolean {
  return POR_ID.has(id)
}

export const NOMBRE_PLANTILLA: Record<CodigoPlantilla, string> = {
  F1: 'Fuerza A (sentadilla + tirón)',
  F2: 'Fuerza B (bisagra + empuje)',
  P: 'Potencia',
  P2: 'Potencia lateral y unilateral',
  R: 'Resistencia (circuito)',
  M: 'Movilidad y prevención',
  T: 'Técnica en bici',
  I1: 'Piernas A (sentadilla + bisagra)',
  I2: 'Piernas B (potencia + unilateral)',
  S1: 'Tren superior A (tirón vertical + empuje)',
  S2: 'Tren superior B (tirón horizontal + empuje vertical)',
  EMP: 'Empuje',
  TIR: 'Tracción y agarre',
}
