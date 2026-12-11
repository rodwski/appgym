import type { EstadoLesion, LugarEntreno, Nivel, Zona } from '../domain/types'
import type { Ejercicio } from './biblioteca'

/** §1: contexto del filtro de ejercicios elegibles. */
export interface ContextoFiltro {
  ambiente: LugarEntreno
  nivel: Nivel
  lesiones: { zona: Zona; estado: EstadoLesion }[]
  /** Ejercicios con dolor registrado la semana pasada (§1.4). */
  excluidos?: ReadonlySet<string>
}

export const ORDEN_NIVEL: Record<Nivel, number> = { basico: 0, intermedio: 1, avanzado: 2 }

export function esElegible(e: Ejercicio, ctx: ContextoFiltro): boolean {
  if (!e.ambientes.includes(ctx.ambiente)) return false
  if (ORDEN_NIVEL[e.nivel] > ORDEN_NIVEL[ctx.nivel]) return false
  if (ctx.excluidos?.has(e.id)) return false
  for (const l of ctx.lesiones) {
    if (e.contraindicaciones.includes(l.zona)) return false
    if (e.precauciones.includes(l.zona) && l.estado === 'actual') return false
  }
  return true
}

/** Zonas con lesión pasada que el ejercicio tiene en precauciones (se permite con límites, §1.3). */
export function zonasConPrecaucion(e: Ejercicio, ctx: ContextoFiltro): Zona[] {
  return ctx.lesiones.filter((l) => l.estado === 'pasada' && e.precauciones.includes(l.zona)).map((l) => l.zona)
}

/** Une lesiones repetidas quedándose con el estado más restrictivo. */
export function normalizarLesiones(lesiones: { zona: Zona; estado: EstadoLesion }[]) {
  const m = new Map<Zona, EstadoLesion>()
  for (const l of lesiones) if (m.get(l.zona) !== 'actual') m.set(l.zona, l.estado)
  return [...m].map(([zona, estado]) => ({ zona, estado }))
}
