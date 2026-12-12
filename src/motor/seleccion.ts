import type { BloqueEspacio, CodigoPlantilla, FocoPrincipal, FocoSecundario } from '../domain/types'
import { EJERCICIOS, ejercicio, REGION_PATRON, type Ejercicio, type Espacio } from './biblioteca'
import { esElegible, ORDEN_NIVEL, type ContextoFiltro } from './elegibilidad'
import { sha1 } from './sha1'

/** §4.3: bloques de ejercicio aceptados para cada bloque de espacio. */
export const COMPAT: Record<BloqueEspacio, ReadonlySet<string>> = {
  principal: new Set(['principal', 'accesorio']),
  accesorio: new Set(['accesorio', 'principal', 'core']),
  core: new Set(['core', 'accesorio']),
  activacion: new Set(['activacion', 'movilidad']),
  movilidad: new Set(['movilidad', 'activacion']),
  tecnica: new Set(['tecnica', 'activacion']),
  acondicionamiento: new Set(['acondicionamiento', 'principal']),
  circuito: new Set(['principal', 'accesorio', 'core', 'acondicionamiento']),
  readaptacion: new Set(['activacion']),
}

export const esBloqueFijo = (b: BloqueEspacio) => b === 'principal' || b === 'accesorio'

export interface ContextoSeleccion extends ContextoFiltro {
  focoPrincipal: FocoPrincipal
  /** Reglas v2 §4: solo desempata (criterio 4b). */
  focoSecundario?: FocoSecundario
  plantilla: CodigoPlantilla
  /** Clave de rotación para el desempate (mesocicloId o mesocicloId + semana). */
  claveRotacion: (espacio: Espacio) => string
  /** Ids ya usados en esta sesión. */
  usadosSesion: ReadonlySet<string>
  /** Veces que se usó cada id en la semana. */
  usosSemana?: ReadonlyMap<string, number>
  /** Ids usados en espacios principales en días vecinos. */
  principalesVecinos?: ReadonlySet<string>
}

const bool = (b: boolean) => (b ? 1 : 0)

function claveOrden(e: Ejercicio, esp: Espacio, i: number, ctx: ContextoSeleccion): (number | string)[] {
  const bl = esp.bloque
  const fijo = esBloqueFijo(bl)
  const focoUsuario = ctx.focoPrincipal === 'carrera' ? 'potencia' : ctx.focoPrincipal
  return [
    esp.focoPreferido ? bool(!e.focos.includes(esp.focoPreferido)) : 0,
    bool(!COMPAT[bl].has(e.bloque)),
    bl === 'circuito' ? 0 : bool(e.bloque !== bl),
    fijo ? bool(!(e.focos as string[]).includes(focoUsuario)) : 0,
    fijo && ctx.focoSecundario ? bool(!(e.focos as string[]).includes(ctx.focoSecundario)) : 0,
    fijo ? (ctx.nivel === 'basico' ? ORDEN_NIVEL[e.nivel] : -ORDEN_NIVEL[e.nivel]) : 0,
    sha1(e.id + ctx.claveRotacion(esp) + ctx.plantilla + String(i)),
  ]
}

function comparar(a: (number | string)[], b: (number | string)[]): number {
  for (let k = 0; k < a.length; k++) {
    if (a[k] < b[k]) return -1
    if (a[k] > b[k]) return 1
  }
  return 0
}

/**
 * Ejercicios elegibles (§1) que además respetan los límites de sesión y semana (§3).
 * Los de readaptación (reglas v3 §1.6) nunca llenan espacios de plantilla.
 */
export function base(ctx: ContextoSeleccion, esp: Espacio): Ejercicio[] {
  return EJERCICIOS.filter(
    (e) =>
      !e.readaptacion &&
      esElegible(e, ctx) &&
      !ctx.usadosSesion.has(e.id) &&
      (ctx.usosSemana?.get(e.id) ?? 0) < 2 &&
      !(esp.bloque === 'principal' && ctx.principalesVecinos?.has(e.id)),
  )
}

/** Candidatos ordenados para un espacio (pasos A y B de §4.3). */
export function candidatos(esp: Espacio, i: number, ctx: ContextoSeleccion): Ejercicio[] {
  const b = base(ctx, esp)
  const foco = esp.focoPreferido
  let c = b.filter(
    (e) =>
      esp.patrones.includes(e.patron) &&
      (!foco || (esp.bloque !== 'principal' && esp.bloque !== 'circuito') || e.focos.includes(foco)),
  )
  if (c.length === 0 && foco) {
    const region = esp.regionPasoB
    c = b.filter(
      (e) =>
        e.focos.includes(foco) &&
        COMPAT[esp.bloque].has(e.bloque) &&
        e.bloque !== 'tecnica' &&
        (!region || REGION_PATRON[e.patron] === region || REGION_PATRON[e.patron] === 'core'),
    )
  }
  const claves = new Map(c.map((e) => [e.id, claveOrden(e, esp, i, ctx)]))
  return c.sort((x, y) => comparar(claves.get(x.id)!, claves.get(y.id)!))
}

export function llenarEspacio(esp: Espacio, i: number, ctx: ContextoSeleccion): Ejercicio | null {
  return candidatos(esp, i, ctx)[0] ?? null
}

/**
 * Reglas v2 §6: al rotar, si sale el mismo ejercicio del período anterior y hay otro candidato
 * igual en los criterios 1–5, se toma el siguiente.
 */
export function llenarEvitando(esp: Espacio, i: number, ctx: ContextoSeleccion, evitar: string): Ejercicio | null {
  const c = candidatos(esp, i, ctx)
  if (c.length < 2 || c[0].id !== evitar) return c[0] ?? null
  const k0 = claveOrden(c[0], esp, i, ctx).slice(0, -1)
  const k1 = claveOrden(c[1], esp, i, ctx).slice(0, -1)
  return comparar(k0, k1) === 0 ? c[1] : c[0]
}

/**
 * §2: sustituto para un ejercicio que dejó de ser elegible.
 * 1) alternativas declaradas; 2) mismo patrón y foco en común; 3) llenado normal del espacio.
 */
export function sustituir(id: string, esp: Espacio, i: number, ctx: ContextoSeleccion): Ejercicio | null {
  const original = ejercicio(id)
  const b = base(ctx, esp)
  const ids = new Set(b.map((e) => e.id))
  for (const alt of original.alternativas) if (ids.has(alt.id)) return ejercicio(alt.id)
  const mismoPatron = b.filter((e) => e.patron === original.patron && e.focos.some((f) => original.focos.includes(f)))
  if (mismoPatron.length) {
    const claves = new Map(mismoPatron.map((e) => [e.id, claveOrden(e, esp, i, ctx)]))
    return mismoPatron.sort((x, y) => comparar(claves.get(x.id)!, claves.get(y.id)!))[0]
  }
  return llenarEspacio(esp, i, ctx)
}

/** Alternativas elegibles de un ejercicio para mostrar en la vista del plan. */
export function alternativasElegibles(id: string, ctx: ContextoFiltro, usados: ReadonlySet<string>): Ejercicio[] {
  return ejercicio(id)
    .alternativas.map((a) => ejercicio(a.id))
    .filter((e) => esElegible(e, ctx) && !usados.has(e.id))
}
