import type { BloqueEspacio, CodigoPlantilla, EjercicioPlan, Nivel, Unidad } from '../domain/types'
import type { Ejercicio, Espacio } from './biblioteca'

/** Una fila de la tabla §6.1 para un nivel. */
export interface Fila {
  series: number
  /** Rango en repeticiones. */
  r: [number, number]
  /** Rango en segundos, si la tabla lo da. */
  s?: [number, number]
  descanso: string
  rpe: [number, number]
  /** Intervalos/circuito: trabajo y pausa en segundos. */
  trabajo?: number
  pausa?: number
}

type Tabla = Record<Nivel, Fila>

export type ContextoDosis =
  | 'fuerza'
  | 'fuerzaP'
  | 'potencia'
  | 'accesorio'
  | 'core'
  | 'acondicionamiento'
  | 'circuito'
  | 'activacion'
  | 'movilidad'
  | 'tecnica'

/** §6.1 Prescripción base. */
export const TABLA: Record<ContextoDosis, Tabla> = {
  fuerza: {
    basico: { series: 3, r: [8, 10], descanso: '90 s', rpe: [7, 7] },
    intermedio: { series: 4, r: [6, 8], descanso: '2 min', rpe: [7, 8] },
    avanzado: { series: 4, r: [4, 6], descanso: '2–3 min', rpe: [8, 8] },
  },
  fuerzaP: {
    basico: { series: 2, r: [6, 6], descanso: '2 min', rpe: [7, 7] },
    intermedio: { series: 3, r: [5, 5], descanso: '2 min', rpe: [7, 7] },
    avanzado: { series: 3, r: [4, 4], descanso: '2–3 min', rpe: [7, 8] },
  },
  potencia: {
    basico: { series: 3, r: [5, 5], descanso: '90 s', rpe: [6, 7] },
    intermedio: { series: 4, r: [4, 5], descanso: '2 min', rpe: [7, 7] },
    avanzado: { series: 5, r: [3, 5], descanso: '2–3 min', rpe: [7, 7] },
  },
  accesorio: {
    basico: { series: 2, r: [10, 12], descanso: '60 s', rpe: [7, 7] },
    intermedio: { series: 3, r: [8, 12], descanso: '60–90 s', rpe: [7, 8] },
    avanzado: { series: 3, r: [8, 12], descanso: '60–90 s', rpe: [8, 8] },
  },
  core: {
    basico: { series: 2, r: [8, 8], s: [20, 30], descanso: '45 s', rpe: [6, 7] },
    intermedio: { series: 3, r: [10, 10], s: [30, 40], descanso: '45 s', rpe: [7, 7] },
    avanzado: { series: 3, r: [12, 12], s: [40, 45], descanso: '45 s', rpe: [7, 8] },
  },
  acondicionamiento: {
    basico: { series: 6, r: [1, 1], descanso: '40 s suave', rpe: [8, 8], trabajo: 20, pausa: 40 },
    intermedio: { series: 8, r: [1, 1], descanso: '30 s suave', rpe: [8, 8], trabajo: 30, pausa: 30 },
    avanzado: { series: 10, r: [1, 1], descanso: '30 s suave', rpe: [8, 9], trabajo: 30, pausa: 30 },
  },
  circuito: {
    basico: { series: 2, r: [1, 1], descanso: '2 min entre rondas', rpe: [7, 7], trabajo: 30, pausa: 30 },
    intermedio: { series: 3, r: [1, 1], descanso: '90 s entre rondas', rpe: [7, 8], trabajo: 40, pausa: 20 },
    avanzado: { series: 4, r: [1, 1], descanso: '90 s entre rondas', rpe: [8, 8], trabajo: 45, pausa: 15 },
  },
  activacion: {
    basico: { series: 1, r: [8, 10], s: [20, 30], descanso: '20 s', rpe: [4, 5] },
    intermedio: { series: 2, r: [8, 10], s: [20, 30], descanso: '20 s', rpe: [5, 5] },
    avanzado: { series: 2, r: [8, 10], s: [20, 30], descanso: '20 s', rpe: [5, 5] },
  },
  movilidad: {
    basico: { series: 1, r: [6, 8], s: [30, 45], descanso: 'sin pausa', rpe: [3, 4] },
    intermedio: { series: 2, r: [6, 8], s: [45, 45], descanso: 'sin pausa', rpe: [3, 4] },
    avanzado: { series: 2, r: [8, 8], s: [60, 60], descanso: 'sin pausa', rpe: [3, 4] },
  },
  tecnica: {
    basico: { series: 4, r: [5, 5], s: [30, 30], descanso: '90 s', rpe: [5, 6] },
    intermedio: { series: 5, r: [6, 6], s: [45, 45], descanso: '90 s', rpe: [6, 6] },
    avanzado: { series: 6, r: [6, 6], s: [60, 60], descanso: '60–90 s', rpe: [6, 6] },
  },
}

/** Qué fila de la tabla usa un espacio. La dosis la define el bloque del espacio, no el del ejercicio. */
export function contextoDosis(esp: Espacio, i: number, plantilla: CodigoPlantilla, e: Ejercicio): ContextoDosis {
  const b: BloqueEspacio = esp.bloque
  if (b === 'principal') {
    if ((plantilla === 'P' || plantilla === 'P2') && i === 4) return 'fuerzaP'
    if (esp.focoPreferido === 'potencia' || esp.focoPreferido === 'tecnica') return 'potencia'
    return 'fuerza'
  }
  // Saltos en el espacio de acondicionamiento: se dosifican como potencia (calidad y contactos contados).
  if (b === 'acondicionamiento' && e.patron === 'salto') return 'potencia'
  // Reglas v3 §1.6.3: la dosis por fase la pone readaptacion.ts; acá solo la base suave.
  if (b === 'readaptacion') return 'activacion'
  return b
}

export const esPotencia = (ctx: ContextoDosis, e: Ejercicio) =>
  ctx === 'potencia' || e.patron === 'salto' || e.patron === 'tecnica_bici'

export interface Ajustes {
  nivel: Nivel
  edad?: number
  /** Lesión pasada con la zona en precauciones: RPE máx 7. */
  conPrecaucion: boolean
}

type Dosis = Pick<
  EjercicioPlan,
  'series' | 'unidad' | 'rangoMin' | 'rangoMax' | 'objetivo' | 'trabajoSeg' | 'pausaSeg' | 'descanso' | 'rpeMin' | 'rpeMax'
>

/** §6.1–§6.3: prescripción de un ejercicio en un espacio. */
export function prescribir(e: Ejercicio, ctx: ContextoDosis, a: Ajustes): Dosis {
  const f = TABLA[ctx][a.nivel]
  const nivelIdx = a.nivel === 'basico' ? 0 : a.nivel === 'intermedio' ? 1 : 2
  let unidad: Unidad = e.tipoDosis
  let series = f.series
  let [rMin, rMax] = f.r
  let trabajoSeg: number | undefined
  let pausaSeg: number | undefined
  let descanso = f.descanso

  if (ctx === 'circuito') {
    unidad = 'circuito'
    trabajoSeg = f.trabajo
    pausaSeg = f.pausa
    rMin = rMax = f.trabajo!
  } else if (e.id === 'sprint-cuesta') {
    unidad = 'intervalos'
    series = [6, 8, 10][nivelIdx]
    rMin = 8
    rMax = 10
    trabajoSeg = 10
    pausaSeg = 120
    descanso = '90–120 s caminando'
  } else if (ctx === 'acondicionamiento' && e.tipoDosis !== 'metros') {
    unidad = 'intervalos'
    trabajoSeg = f.trabajo
    pausaSeg = f.pausa
    rMin = rMax = f.trabajo!
  } else if (e.tipoDosis === 'metros') {
    const trineo = e.equipo.includes('trineo')
    const m = (trineo ? [15, 20, 25] : [20, 30, 40])[nivelIdx]
    rMin = rMax = m
    if (ctx === 'acondicionamiento') descanso = `${f.pausa} s`
  } else if (e.tipoDosis === 'segundos' || e.tipoDosis === 'segundos_lado' || e.tipoDosis === 'intervalos') {
    if (e.tipoDosis === 'intervalos') unidad = 'segundos'
    const tope = ctx === 'movilidad' ? 90 : 60
    if (f.s) [rMin, rMax] = f.s
    else [rMin, rMax] = [Math.min(tope, f.r[0] * 3), Math.min(tope, f.r[1] * 3)]
  }

  let [rpeMin, rpeMax] = f.rpe
  if (a.conPrecaucion) {
    rpeMax = Math.min(rpeMax, 7)
    rpeMin = Math.min(rpeMin, rpeMax)
  }
  if ((a.edad ?? 0) >= 50 && ctx === 'potencia') series = Math.max(2, series - 1)

  return { series, unidad, rangoMin: rMin, rangoMax: rMax, objetivo: rMin, trabajoSeg, pausaSeg, descanso, rpeMin, rpeMax }
}

/** Contactos de salto de un ejercicio (§6.3). */
export function contactos(ep: EjercicioPlan, e: Ejercicio): number {
  if (e.patron !== 'salto' || (ep.unidad !== 'reps' && ep.unidad !== 'reps_lado')) return 0
  return ep.series * ep.objetivo * (ep.unidad === 'reps_lado' ? 2 : 1)
}

/** Baja series de saltos hasta respetar el máximo de contactos por sesión. */
export function limitarContactos(lista: EjercicioPlan[], buscar: (id: string) => Ejercicio, maximo: number): boolean {
  let cambio = false
  const total = () => lista.reduce((s, ep) => s + contactos(ep, buscar(ep.ejercicioId)), 0)
  while (total() > maximo) {
    const saltos = lista.filter((ep) => contactos(ep, buscar(ep.ejercicioId)) > 0 && ep.series > 1)
    if (!saltos.length) break
    saltos.sort((a, b) => b.series - a.series)
    saltos[0].series--
    cambio = true
  }
  return cambio
}

const ESCALA_TEXTO: Record<Unidad, string> = {
  reps: 'rep',
  reps_lado: 'rep por lado',
  segundos: 's',
  segundos_lado: 's por lado',
  metros: 'm',
  intervalos: '',
  circuito: '',
}

/** Texto corto de la dosis para la vista y el texto para IA. */
export function textoDosis(ep: EjercicioPlan): string {
  if (ep.unidad === 'circuito') return `${ep.series} rondas · ${ep.trabajoSeg} s trabajo / ${ep.pausaSeg} s pausa`
  if (ep.unidad === 'intervalos') {
    const t = ep.rangoMin !== ep.rangoMax ? `${ep.rangoMin}–${ep.rangoMax}` : `${ep.trabajoSeg}`
    return `${ep.series} × ${t} s fuerte / ${ep.pausaSeg} s suave`
  }
  const rango = ep.rangoMin === ep.rangoMax ? '' : ` (rango ${ep.rangoMin}–${ep.rangoMax})`
  const carga = ep.cargaKg ? ` · ${ep.cargaKg} kg` : ''
  const tempo = ep.tempo ? ` · tempo ${ep.tempo}` : ''
  return `${ep.series} × ${ep.objetivo} ${ESCALA_TEXTO[ep.unidad]}${rango}${carga}${tempo}`
}

export function textoRpe(ep: EjercicioPlan): string {
  return ep.rpeMin === ep.rpeMax ? `RPE ${ep.rpeMax}` : `RPE ${ep.rpeMin}–${ep.rpeMax}`
}
