import datosEjercicios from '../data/ejercicios.json'
import datosPlantillas from '../data/plantillas.json'
import type { BloqueEspacio, CodigoPlantilla, Nivel, Zona } from '../domain/types'

export type FocoEjercicio = 'fuerza' | 'potencia' | 'resistencia' | 'movilidad' | 'tecnica' | 'prevencion'
export type BloqueEjercicio = Exclude<BloqueEspacio, 'circuito'>
export type TipoDosis = 'reps' | 'reps_lado' | 'segundos' | 'segundos_lado' | 'metros' | 'intervalos'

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
  utilidadMtb: string
  video: string | null
  busquedaVideo: string
}

export interface Espacio {
  bloque: BloqueEspacio
  patrones: string[]
  focoPreferido: FocoEjercicio | null
}

export const EJERCICIOS: readonly Ejercicio[] = datosEjercicios.ejercicios as Ejercicio[]
export const PLANTILLAS: Record<CodigoPlantilla, Espacio[]> = datosPlantillas as Record<CodigoPlantilla, Espacio[]>
export const ETIQUETAS = datosEjercicios.enums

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
}
