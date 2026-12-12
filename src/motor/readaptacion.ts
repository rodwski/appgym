/**
 * Reglas v3 §1.4 y §1.6 (APP-9): ejercicios «con límites» de G1 y bloque de readaptación.
 * Referencia en Python: tools/simular.py (`limites_v3`, `bloque_readaptacion`).
 */
import { NOMBRE_ZONA, type Equipo, type EjercicioPlan, type Grado, type Lesion, type PlanSemanal, type RegistroSesion, type Zona } from '../domain/types'
import { EJERCICIOS, type Ejercicio } from './biblioteca'
import { esElegible, type ContextoFiltro } from './elegibilidad'
import { infoCarga, redondearAbajoKit } from './equipo'
import { colorSemana, faseInicial, gradoDe, sesionesConReadaptacion, TEXTO_RANGO, type LesionMotor } from './lesiones'
import { sha1 } from './sha1'

// ───────────────────────── §1.4 Con límites (G1) ─────────────────────────

export const TEMPO_LIMITES = '3-0-1'

/** Aplica los límites de G1 a la dosis: RPE ≤ 7, máx. 3 series, tempo 3-0-1 en cargables y aviso de rango. */
export function aplicarLimitesG1(ep: EjercicioPlan, zonas: readonly Zona[]): void {
  if (!zonas.length) return
  ep.rpeMax = Math.min(ep.rpeMax, 7)
  ep.rpeMin = Math.min(ep.rpeMin, ep.rpeMax)
  ep.series = Math.min(ep.series, 3)
  if (ep.cargable) ep.tempo = TEMPO_LIMITES
  ep.limites = [...(ep.limites ?? []).filter((l) => !zonas.includes(l.zona)), ...zonas.map((zona) => ({ zona, grado: 'G1' as const }))]
  for (const z of zonas) {
    const t = `Con límites por tu ${NOMBRE_ZONA[z]}. ${TEXTO_RANGO}`
    if (!ep.avisos.includes(t)) ep.avisos.push(t)
  }
}

export const tieneLimitesG1 = (ep: Pick<EjercicioPlan, 'limites'>) => !!ep.limites?.some((l) => l.grado === 'G1')

/** §1.4: carga de la primera semana en G1 = 80 % de la última, hacia abajo al peso disponible. */
export function cargaPrimeraSemanaG1(ep: EjercicioPlan, e: Ejercicio, cargaPrevia: number | undefined, kit: Equipo): void {
  if (!ep.cargable) return
  if (cargaPrevia && cargaPrevia > 0) {
    const info = infoCarga(e, kit)
    const c = Math.max(0, redondearAbajoKit(cargaPrevia * 0.8, info, info?.paso ?? 2.5))
    if (c > 0) {
      ep.cargaKg = Math.round(c * 100) / 100
      ep.nota = `Primera semana con límites: ${ep.cargaKg} kg (80 % de tu última carga).`
      return
    }
  }
  ep.cargaKg = undefined
  ep.nota = `Elige una carga con la que podrías hacer ${ep.rangoMax + 4} repeticiones (RPE ~6).`
}

// ───────────────────────── §1.6 Bloque de readaptación ─────────────────────────

export interface ReadaptacionZona {
  zona: Zona
  grado: Grado
  fase: 1 | 2 | 3
  ejercicios: Ejercicio[]
}

export interface OpcionesBloque {
  filtro: ContextoFiltro
  mesocicloId: string
  /** Ids que no se pueden usar (ya están en la sesión o se quitaron a mano). */
  usados?: ReadonlySet<string>
  /** Día antes de bici fuerte: sin aterrizajes (fase 3 con impacto, §1.6.1). */
  sinImpacto?: boolean
}

const NUM_GRADO: Partial<Record<Grado, number>> = { G0: 0, G1: 1, G2: 2 }
const CON_IMPACTO = new Set(['aterrizaje-escalon-bajo'])

/** Zonas que llevan bloque de readaptación (G1/G2 sin plan del kinesiólogo), ordenadas por prioridad. */
export function zonasReadaptacion(lesiones: readonly LesionMotor[]): LesionMotor[] {
  return lesiones
    .filter((l) => (l.grado === 'G1' || l.grado === 'G2') && !l.planKinesiologo && l.tipo)
    .sort((a, b) => Number(a.grado !== 'G2') - Number(b.grado !== 'G2') || (b.dolorMovimiento ?? 0) - (a.dolorMovimiento ?? 0))
}

/** §1.6.2: hasta 2 ejercicios por zona, máximo 2 zonas. */
export function bloqueReadaptacion(lesiones: readonly LesionMotor[], op: OpcionesBloque): ReadaptacionZona[] {
  const out: ReadaptacionZona[] = []
  const usados = new Set(op.usados ?? [])
  for (const L of zonasReadaptacion(lesiones).slice(0, 2)) {
    let fase = (L.faseReadaptacion ?? faseInicial(L.grado) ?? 1) as 1 | 2 | 3
    if (L.grado === 'G2') fase = Math.min(fase, 2) as 1 | 2
    const g = NUM_GRADO[L.grado]!
    const otras = { ...op.filtro, nivel: 'avanzado' as const, lesiones: op.filtro.lesiones.filter((x) => x.zona !== L.zona), excluidos: undefined }
    const pool = EJERCICIOS.filter((e) => {
      const r = e.readaptacion
      return (
        !!r &&
        r.zonas.includes(L.zona) &&
        r.tipos.includes(L.tipo!) &&
        r.grados.includes(g) &&
        r.fase <= fase &&
        !usados.has(e.id) &&
        !(op.sinImpacto && CON_IMPACTO.has(e.id)) &&
        esElegible(e, otras)
      )
    })
    const clave = new Map(pool.map((e) => [e.id, sha1(e.id + op.mesocicloId + L.zona)]))
    pool.sort((a, b) => fase - a.readaptacion!.fase - (fase - b.readaptacion!.fase) || (clave.get(a.id)! < clave.get(b.id)! ? -1 : 1))
    const elegidos: Ejercicio[] = []
    for (const f of [fase, fase - 1, fase - 2]) {
      const c = pool.find((e) => e.readaptacion!.fase === f && !elegidos.includes(e))
      if (c) elegidos.push(c)
      if (elegidos.length === 2) break
    }
    for (const e of pool) {
      if (elegidos.length >= 2) break
      if (!elegidos.includes(e)) elegidos.push(e)
    }
    for (const e of elegidos) usados.add(e.id)
    out.push({ zona: L.zona, grado: L.grado, fase, ejercicios: elegidos })
  }
  return out
}

/** Avisos del bloque para el plan (§1.6.1). */
export function avisosReadaptacion(lesiones: readonly LesionMotor[], diasGym: number): string[] {
  const zonas = zonasReadaptacion(lesiones)
  const out: string[] = []
  if (zonas.length > 2) {
    out.push(
      `Tienes más zonas para readaptar de las que entran en una sesión; priorizamos ${NOMBRE_ZONA[zonas[0].zona]} y ${NOMBRE_ZONA[zonas[1].zona]}.`,
    )
  }
  if (zonas.length && diasGym < 3) out.push('Puedes repetir los ejercicios de readaptación en casa otro día (unos 10 minutos).')
  return out
}

/** §1.6.3: dosis por fase. Reemplaza la de activación que puso `prescribir`. */
export function dosisReadaptacion(ep: EjercicioPlan, e: Ejercicio, fase: 1 | 2 | 3, zona: Zona): void {
  const porTiempo = ep.unidad === 'segundos' || ep.unidad === 'segundos_lado'
  const set = (series: number, rMin: number, rMax: number, descanso: string, rpe: [number, number], tempo?: string) => {
    Object.assign(ep, { series, rangoMin: rMin, rangoMax: rMax, objetivo: rMin, descanso, rpeMin: rpe[0], rpeMax: rpe[1] })
    if (tempo) ep.tempo = tempo
    else delete ep.tempo
  }
  if (fase === 1) {
    if (porTiempo) set(4, 30, 45, '45–60 s', [4, 6])
    else set(3, 8, 10, '45–60 s', [4, 6])
  } else if (fase === 2) {
    if (porTiempo) set(3, 30, 45, '60 s', [6, 7])
    else set(3, 10, 15, '60 s', [6, 7], '3-0-3')
  } else if (CON_IMPACTO.has(e.id)) set(3, 5, 8, '60–90 s', [6, 7])
  else if (porTiempo) set(3, 30, 45, '60–90 s', [6, 7])
  else set(3, 8, 12, '60–90 s', [6, 7])
  ep.readaptacion = { zona, fase }
  ep.calidad = undefined
  ep.avisos = [`Readaptación de tu ${NOMBRE_ZONA[zona]} (fase ${fase}). Mantén el dolor en 3/10 o menos.`]
}

/** §1.6.3: progresión del bloque, solo con semana verde. Devuelve el objetivo nuevo. */
export function objetivoReadaptacion(ep: EjercicioPlan, verde: boolean): number {
  if (!verde) return ep.objetivo
  const paso = ep.unidad === 'segundos' || ep.unidad === 'segundos_lado' ? 5 : 1
  return Math.min(ep.rangoMax, ep.objetivo + paso)
}

// ───────────────────────── Cierre de semana (§1.6.5 y §1.7) ─────────────────────────

/**
 * Actualiza las lesiones al cerrar una semana: semanas verdes, cambio de fase y fin del grado forzado.
 * Es idempotente: cada lesión guarda el plan que ya cerró (`cierre`).
 */
export function cerrarSemanaLesiones(lesiones: readonly Lesion[], plan: PlanSemanal, regs: readonly RegistroSesion[], hoy: string): Lesion[] {
  return lesiones.map((l) => {
    if (l.cierre === plan.id || !l.tipo) return l
    const color = colorSemana(plan, regs, l.zona)
    const n: Lesion = { ...l, cierre: plan.id }
    if (!color) return n
    const conBloque = sesionesConReadaptacion(plan, regs, l.zona) >= 2
    if (color === 'verde') {
      n.gradoForzado = undefined
      if (n.faseReadaptacion && conBloque) n.semanasVerdes = (n.semanasVerdes ?? 0) + 1
    } else if (color === 'amarillo') {
      n.semanasVerdes = 0
    } else {
      n.semanasVerdes = 0
      if (n.faseReadaptacion) n.faseReadaptacion = Math.max(1, n.faseReadaptacion - 1) as 1 | 2
    }
    const g = gradoDe(n, hoy)
    if (n.faseReadaptacion === 1 && (n.semanasVerdes ?? 0) >= 2) {
      n.faseReadaptacion = 2
      n.semanasVerdes = 0
    } else if (n.faseReadaptacion === 2 && (n.semanasVerdes ?? 0) >= 3 && g === 'G1' && (n.dolorMovimiento ?? 10) <= 2) {
      n.faseReadaptacion = 3
      n.semanasVerdes = 0
    }
    if (g === 'G2' && (n.faseReadaptacion ?? 1) > 2) n.faseReadaptacion = 2
    return n
  })
}
