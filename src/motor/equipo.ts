/**
 * Equipo exacto (reglas v2 §1): catálogo, atajos, elegibilidad por kit y tope de la carga sugerida.
 */
import datosEjercicios from '../data/ejercicios.json'
import type { DatosApp, Equipo, LugarEntreno, PesosEquipo } from '../domain/types'
import type { Ejercicio } from './biblioteca'

export type TipoPieza = 'equipo' | 'entorno'
export type DatoPeso = 'max_por_unidad' | 'lista' | 'total' | null

export interface Pieza {
  nombre: string
  tipo: TipoPieza
  peso: DatoPeso
  pesoBarraKg?: number
  incrementoKg?: number
}

export const CATALOGO = datosEjercicios.equipo as Record<string, Pieza>
export const PIEZAS: readonly string[] = Object.keys(CATALOGO)

export const ATAJOS = datosEjercicios.atajos as Record<LugarEntreno, { piezas: string[]; pesos: PesosEquipo }>

const PESO_BARRA = CATALOGO.barra?.pesoBarraKg ?? 20

/** Kit que pre-marca un atajo (copia editable). */
export function kitDeAtajo(lugar: LugarEntreno): Equipo {
  const a = ATAJOS[lugar]
  return { atajo: lugar, piezas: [...a.piezas], pesos: structuredClone(a.pesos) }
}

const CACHE_ATAJOS = new Map<LugarEntreno, Equipo>()
/** Kit del atajo sin copiar (solo lectura, para el motor). */
export function kitAtajo(lugar: LugarEntreno): Equipo {
  let k = CACHE_ATAJOS.get(lugar)
  if (!k) CACHE_ATAJOS.set(lugar, (k = kitDeAtajo(lugar)))
  return k
}

/** Kit con el que se arma el plan: el marcado, o el del atajo si nunca se tocó. */
export function kitDe(d: Pick<DatosApp, 'equipo' | 'ambiente'>): Equipo {
  if (d.equipo) return d.equipo
  return kitAtajo(d.ambiente?.lugar ?? 'gimnasio')
}

/** true si el kit es exactamente el de su atajo (para mostrar «Casa» o «Casa (modificado)»). */
export function esKitDeAtajo(k: Equipo): boolean {
  if (!k.atajo) return false
  const a = ATAJOS[k.atajo]
  const mismas = a.piezas.length === k.piezas.length && a.piezas.every((p) => k.piezas.includes(p))
  return mismas && JSON.stringify(normPesos(a.pesos, a.piezas)) === JSON.stringify(normPesos(k.pesos, k.piezas))
}

function normPesos(p: PesosEquipo, piezas: string[]) {
  const o: Record<string, unknown> = {}
  for (const k of Object.keys(p).sort()) if (piezas.includes(k)) o[k] = p[k as keyof PesosEquipo]
  return o
}

const SETS = new WeakMap<Equipo, Set<string>>()
function piezasDe(k: Equipo): Set<string> {
  let s = SETS.get(k)
  if (!s) SETS.set(k, (s = new Set(k.piezas)))
  return s
}

export const tienePieza = (k: Equipo, p: string) => piezasDe(k).has(p)

export type ModoCarga = 'par' | 'una' | 'barra' | 'maquina'

/** Pesos sueltos que da una pieza para un modo (null = sin lista: pasos regulares hasta el máximo). */
export function pesosDisponibles(pieza: string, modo: ModoCarga, k: Equipo): number[] | null {
  if (modo === 'maquina') return null
  if (pieza === 'mancuernas') {
    const l = k.pesos.mancuernas?.pesosKg
    return l && l.length ? [...new Set(l)].sort((a, b) => a - b) : null
  }
  if (pieza === 'kettlebell') {
    const l = k.pesos.kettlebell?.pesosKg ?? []
    const v = modo === 'par' ? l.filter((w) => l.filter((x) => x === w).length >= 2) : l
    return [...new Set(v)].sort((a, b) => a - b)
  }
  return null
}

/** §1.3: peso máximo que da una pieza para un modo de carga. */
export function maxDisponible(pieza: string, modo: ModoCarga, k: Equipo): number {
  if (modo === 'maquina') return Infinity
  if (pieza === 'mancuernas') {
    const l = pesosDisponibles(pieza, modo, k)
    return l ? Math.max(...l) : (k.pesos.mancuernas?.pesoMaxKg ?? 0)
  }
  if (pieza === 'kettlebell') return Math.max(0, ...(pesosDisponibles(pieza, modo, k) ?? []))
  if (pieza === 'barra') return PESO_BARRA + (tienePieza(k, 'discos') ? (k.pesos.discos?.totalKg ?? 0) : 0)
  return Infinity
}

export function satisface(req: string[][], k: Equipo): boolean {
  return req.every((g) => g.some((p) => tienePieza(k, p)))
}

/**
 * §1.4: pieza que se usa para la carga. La de mayor peso máximo que alcance la carga mínima;
 * con empate, mancuernas antes que kettlebell. null si el kit no tiene ninguna.
 */
export function piezaCarga(e: Ejercicio, k: Equipo): string | null {
  const c = e.carga
  if (!c) return null
  let mejor: string | null = null
  let max = -1
  for (const p of c.piezas) {
    if (!tienePieza(k, p)) continue
    const m = maxDisponible(p, c.modo, k)
    if (m < c.minKg || m <= 0) continue
    if (m > max) {
      mejor = p
      max = m
    }
  }
  return mejor
}

/** §1.3: el kit cumple el equipo requerido y la carga mínima del ejercicio. */
export function elegiblePorEquipo(e: Ejercicio, k: Equipo): boolean {
  if (!satisface(e.equipoReq, k)) return false
  if (e.carga && !e.carga.opcional && !piezaCarga(e, k)) return false
  return true
}

/** El ejercicio se progresa con carga con este kit (carga opcional sin pesas → por repeticiones). */
export function cargableCon(e: Ejercicio, k: Equipo): boolean {
  if (!e.cargable) return false
  if (!e.carga) return true
  return piezaCarga(e, k) !== null
}

/** Plantilla T (técnica en bici): hace falta la bici y un lugar seguro (§1.3). */
export const permiteTecnica = (k: Equipo) => tienePieza(k, 'bici') && tienePieza(k, 'espacio_seguro')

/** Paso de carga regular de una pieza (§1.4). */
function paso(pieza: string | null): number {
  if (pieza === 'mancuernas') return 2
  return 2.5
}

const eps = 1e-9
const kg = (n: number) => Math.round(n * 100) / 100

export interface InfoCarga {
  pieza: string | null
  modo: ModoCarga
  max: number
  lista: number[] | null
  paso: number
}

/** Datos de carga de un ejercicio con un kit (null si no se carga con pesas del kit). */
export function infoCarga(e: Ejercicio, k: Equipo): InfoCarga | null {
  const c = e.carga
  if (!c) return null
  const pieza = c.modo === 'maquina' ? (c.piezas.find((p) => tienePieza(k, p)) ?? null) : piezaCarga(e, k)
  if (!pieza) return null
  return { pieza, modo: c.modo, max: maxDisponible(pieza, c.modo, k), lista: pesosDisponibles(pieza, c.modo, k), paso: paso(pieza) }
}

/** Redondea hacia arriba al peso disponible siguiente (sin pasar el máximo). */
export function redondearArribaKit(v: number, info: InfoCarga | null, inc: number): number {
  if (info?.lista) return info.lista.find((w) => w >= v - eps) ?? info.lista.at(-1) ?? v
  return kg(Math.ceil(v / inc - eps) * inc)
}

/** Redondea hacia abajo al peso disponible (nunca más que el máximo). */
export function redondearAbajoKit(v: number, info: InfoCarga | null, inc: number): number {
  if (info?.lista) {
    const menores = info.lista.filter((w) => w <= v + eps)
    return menores.at(-1) ?? info.lista[0] ?? 0
  }
  const r = kg(Math.floor(v / inc + eps) * inc)
  return info && Number.isFinite(info.max) ? Math.min(r, info.max) : r
}

/** §1.4: carga sugerida con el tope del equipo. `enTope` = la carga pedida superaba el máximo. */
export function topeCarga(v: number, info: InfoCarga | null, inc: number): { cargaKg: number; enTope: boolean } {
  if (!info || !Number.isFinite(info.max)) return { cargaKg: v, enTope: false }
  if (v > info.max + eps) return { cargaKg: redondearAbajoKit(info.max, info, inc), enTope: true }
  return { cargaKg: info.lista ? redondearAbajoKit(v, info, inc) : v, enTope: false }
}

const TU_PIEZA: Record<string, string> = {
  mancuernas: 'tus mancuernas',
  kettlebell: 'tus kettlebells',
  barra: 'tu barra con discos',
}
/** «tus mancuernas», «tus kettlebells», «tu barra con discos». */
export const tuPieza = (p: string) => TU_PIEZA[p] ?? `tu ${CATALOGO[p]?.nombre.toLowerCase() ?? p}`

/** «con mancuernas», «con kettlebell»… para la vista. */
export const conPieza = (p: string) => `con ${p === 'mancuernas' ? 'mancuernas' : (CATALOGO[p]?.nombre.toLowerCase() ?? p)}`
