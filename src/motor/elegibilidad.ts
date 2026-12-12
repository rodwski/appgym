import type { Equipo, EstadoLesion, Grado, LugarEntreno, Nivel, TipoLesion, Zona } from '../domain/types'
import type { Ejercicio } from './biblioteca'
import { elegiblePorEquipo, kitAtajo } from './equipo'

/** Lesión vista por el filtro. Sin `grado` (datos de v2–v6): `actual` = SC y `pasada` = G0. */
export interface LesionFiltro {
  zona: Zona
  estado: EstadoLesion
  grado?: Grado
  /** Con tipo (datos v7), los ejercicios con precaución G0 llevan semáforo del dolor (reglas v3 §1.7). */
  tipo?: TipoLesion
}

/** §1: contexto del filtro de ejercicios elegibles. */
export interface ContextoFiltro {
  /** Equipo exacto (reglas v2 §1.3). Si falta, se usa el del atajo `ambiente`. */
  kit?: Equipo
  ambiente?: LugarEntreno
  nivel: Nivel
  lesiones: LesionFiltro[]
  /** Ejercicios con dolor registrado la semana pasada (§1.4). */
  excluidos?: ReadonlySet<string>
}

export const ORDEN_NIVEL: Record<Nivel, number> = { basico: 0, intermedio: 1, avanzado: 2 }

/** Kit del contexto: el marcado o el del atajo. */
export const kitFiltro = (ctx: ContextoFiltro): Equipo => ctx.kit ?? kitAtajo(ctx.ambiente ?? 'gimnasio')

/** Grado de una lesión del filtro (reglas v3 §1.2; sin dato, el equivalente de v2). */
export const gradoFiltro = (l: LesionFiltro): Grado => l.grado ?? (l.estado === 'pasada' ? 'G0' : 'SC')

/** Reglas v3 §1.3 ¹: potencia = salto, o foco potencia sin fuerza en bloque principal o acondicionamiento. */
export const esPotenciaV3 = (e: Ejercicio) =>
  e.patron === 'salto' || (e.focos.includes('potencia') && !e.focos.includes('fuerza') && (e.bloque === 'principal' || e.bloque === 'acondicionamiento'))

/** Reglas v3 §1.3 ²: patrones que G1 saca además de la potencia. */
export const PATRON_EXCLUIDO_G1: Partial<Record<Zona, readonly string[]>> = {
  hombro: ['empuje_vertical'],
  rodilla: ['salto'],
  tobillo: ['salto'],
}

/** Reglas v3 §1.3: la lesión deja el ejercicio dentro del plan. */
export function permiteLesion(e: Ejercicio, l: LesionFiltro): boolean {
  if (e.contraindicaciones.includes(l.zona)) return false
  if (!e.precauciones.includes(l.zona)) return true
  const g = gradoFiltro(l)
  if (g === 'SC' || g === 'G2' || g === 'G3') return false
  if (g === 'G1' && (esPotenciaV3(e) || PATRON_EXCLUIDO_G1[l.zona]?.includes(e.patron))) return false
  return true
}

export function esElegible(e: Ejercicio, ctx: ContextoFiltro): boolean {
  if (!elegiblePorEquipo(e, kitFiltro(ctx))) return false
  if (ORDEN_NIVEL[e.nivel] > ORDEN_NIVEL[ctx.nivel]) return false
  if (ctx.excluidos?.has(e.id)) return false
  return ctx.lesiones.every((l) => permiteLesion(e, l))
}

/** Zonas con lesión G0 que el ejercicio tiene en precauciones (se permite con precaución, v1 §1.3). */
export function zonasConPrecaucion(e: Ejercicio, ctx: ContextoFiltro): Zona[] {
  return ctx.lesiones.filter((l) => gradoFiltro(l) === 'G0' && e.precauciones.includes(l.zona)).map((l) => l.zona)
}

/** Reglas v3 §1.4: zonas G1 por las que el ejercicio va «con límites». */
export function zonasConLimites(e: Ejercicio, ctx: ContextoFiltro): Zona[] {
  return ctx.lesiones.filter((l) => gradoFiltro(l) === 'G1' && e.precauciones.includes(l.zona)).map((l) => l.zona)
}

/** Une lesiones repetidas quedándose con el estado más restrictivo (lesiones sin grado, v2). */
export function normalizarLesiones(lesiones: { zona: Zona; estado: EstadoLesion }[]): LesionFiltro[] {
  const m = new Map<Zona, EstadoLesion>()
  for (const l of lesiones) if (m.get(l.zona) !== 'actual') m.set(l.zona, l.estado)
  return [...m].map(([zona, estado]) => ({ zona, estado }))
}
