/**
 * Registro por serie (reglas v3 §3.1–§3.3, §3.6 y §4.3, APP-10).
 *
 * Las series son la fuente de verdad del registro. De ellas se derivan los campos viejos
 * (`valores`, `cargaKg`, `rpe`, `dolorValor`) que siguen usando el resto del motor, la vista y el
 * texto para IA, así que la progresión de un registro migrado da lo mismo que antes.
 */
import type {
  Completada,
  DatosApp,
  EjercicioPlan,
  EjercicioRegistrado,
  PlanSemanal,
  RegistroSesion,
  SerieRegistrada,
} from '../domain/types'
import { ejercicio } from './biblioteca'
import { infoCarga, redondearAbajoKit, type InfoCarga } from './equipo'
import { colorDurante } from './lesiones'
import { seriesDesdeValores } from '../domain/migracion'

export { seriesDesdeValores }

const kg = (n: number) => Math.round(n * 100) / 100

/** Series de trabajo marcadas como hechas, en orden. */
export const seriesHechas = (series: readonly SerieRegistrada[] | undefined): SerieRegistrada[] =>
  (series ?? []).filter((s) => s.hecha && s.tipo === 'trabajo')

/** §3.3: la carga más repetida entre las series hechas (si empatan, la menor). */
export function cargaReferencia(hechas: readonly SerieRegistrada[]): number | undefined {
  const cuenta = new Map<number, number>()
  for (const s of hechas) if (s.cargaKg !== undefined && s.cargaKg > 0) cuenta.set(s.cargaKg, (cuenta.get(s.cargaKg) ?? 0) + 1)
  let mejor: number | undefined
  let veces = 0
  for (const [c, n] of cuenta) if (n > veces || (n === veces && c < mejor!)) [mejor, veces] = [c, n]
  return mejor
}

/** §3.3: el mayor RPE informado (undefined si no informó ninguno: el motor usa el objetivo). */
export function rpeEjercicio(hechas: readonly SerieRegistrada[]): number | undefined {
  const rpes = hechas.map((s) => s.rpe).filter((r): r is number => r !== undefined)
  return rpes.length ? Math.max(...rpes) : undefined
}

/** §3.3: e1RM de Epley con repeticiones en reserva: carga × (1 + (valor + RIR) / 30). */
export function e1rm(cargaKg: number, valor: number, rpe: number): number {
  const rir = Math.max(0, 10 - rpe)
  return kg(cargaKg * (1 + (valor + rir) / 30))
}

/** e1RM de una serie hecha con carga (sin RPE se usa el objetivo, §3.3). */
export function e1rmSerie(s: SerieRegistrada, robj: number): number | undefined {
  if (!s.hecha || s.tipo !== 'trabajo' || !s.cargaKg || s.cargaKg <= 0 || s.valor <= 0) return undefined
  return e1rm(s.cargaKg, s.valor, s.rpe ?? robj)
}

/** Mejor e1RM de un ejercicio registrado (undefined si no tiene series con carga). */
export function mejorE1rmDe(r: EjercicioRegistrado, robj: number): number | undefined {
  const xs = seriesDe(r)
    .map((s) => e1rmSerie(s, robj))
    .filter((x): x is number => x !== undefined)
  return xs.length ? Math.max(...xs) : undefined
}

/** Las series de un ejercicio registrado (las de un registro viejo se arman con §4.3). */
export const seriesDe = (r: EjercicioRegistrado): SerieRegistrada[] => r.series ?? seriesDesdeValores(r)

/**
 * §3.3: escribe los campos derivados a partir de las series. El dolor por serie (semáforo, §1.7)
 * pasa a `dolorValor` como el máximo de las series hechas.
 */
export function conDerivados(r: EjercicioRegistrado): EjercicioRegistrado {
  if (!r.series) return r
  const hechas = seriesHechas(r.series)
  const out: EjercicioRegistrado = { ...r, valores: hechas.map((s) => s.valor) }
  const carga = cargaReferencia(hechas)
  if (carga !== undefined) out.cargaKg = carga
  else delete out.cargaKg
  const rpe = rpeEjercicio(hechas)
  if (rpe !== undefined) out.rpe = rpe
  else delete out.rpe
  const dolores = r.series.filter((s) => s.hecha || s.motivo === 'dolor').map((s) => s.dolor).filter((d): d is number => d !== undefined)
  if (dolores.length) out.dolorValor = Math.max(...dolores)
  return out
}

/** §3.2: `completada` con las series de trabajo hechas (≥ 80 % = sí, al menos 1 = en parte). */
export function completadaDe(sesionEjercicios: readonly EjercicioPlan[], ejercicios: readonly EjercicioRegistrado[]): Completada {
  let plan = 0
  let hechas = 0
  for (const ep of sesionEjercicios) {
    plan += ep.series
    const r = ejercicios.find((x) => x.ejercicioId === ep.ejercicioId && x.espacio === ep.espacio)
    if (r) hechas += Math.min(ep.series, r.series ? seriesHechas(r.series).length : r.valores.length)
  }
  if (hechas === 0) return 'no'
  return plan > 0 && hechas / plan >= 0.8 ? 'si' : 'parcial'
}

// ───────────────────────── Historial ─────────────────────────

export interface EntradaHistorial {
  registroId: string
  fecha: string
  planId: string
  series: SerieRegistrada[]
  nota?: string
  cargaKg?: number
  mejorE1rm?: number
  enCurso?: boolean
}

/** Registros de un ejercicio en cualquier sesión, del más nuevo al más viejo. */
export function historialEjercicio(datos: Pick<DatosApp, 'registros' | 'planes'>, ejercicioId: string): EntradaHistorial[] {
  const out: EntradaHistorial[] = []
  for (const r of datos.registros) {
    const robj = rpeObjetivo(datos.planes, r, ejercicioId)
    for (const e of r.ejercicios) {
      if (e.ejercicioId !== ejercicioId) continue
      const series = seriesDe(e)
      if (!seriesHechas(series).length && !e.nota) continue
      out.push({
        registroId: r.id,
        fecha: r.fecha,
        planId: r.planId,
        series,
        ...(e.nota ? { nota: e.nota } : {}),
        ...(e.cargaKg !== undefined ? { cargaKg: e.cargaKg } : {}),
        ...(mejorE1rmDe(e, robj) !== undefined ? { mejorE1rm: mejorE1rmDe(e, robj) } : {}),
        ...(r.enCurso ? { enCurso: true } : {}),
      })
    }
  }
  return out.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.registroId.localeCompare(a.registroId))
}

function rpeObjetivo(planes: readonly PlanSemanal[], r: RegistroSesion, id: string): number {
  const s = planes.find((p) => p.id === r.planId)?.sesiones.find((x) => x.id === r.sesionId)
  return s?.ejercicios.find((x) => x.ejercicioId === id)?.rpeMax ?? 8
}

/** §3.2 «La última vez»: el registro más reciente del ejercicio en cualquier sesión, sin contar el actual. */
export function ultimaVez(datos: Pick<DatosApp, 'registros' | 'planes'>, ejercicioId: string, excluirRegistroId?: string): EntradaHistorial | undefined {
  return historialEjercicio(datos, ejercicioId).find((h) => h.registroId !== excluirRegistroId && seriesHechas(h.series).length > 0)
}

/** Mejor marca (e1RM) histórica del ejercicio, sin contar un registro. */
export function mejorMarca(datos: Pick<DatosApp, 'registros' | 'planes'>, ejercicioId: string, excluirRegistroId?: string): number | undefined {
  const xs = historialEjercicio(datos, ejercicioId)
    .filter((h) => h.registroId !== excluirRegistroId)
    .map((h) => h.mejorE1rm)
    .filter((x): x is number => x !== undefined)
  return xs.length ? Math.max(...xs) : undefined
}

/** Texto corto de unas series: «20 kg × 8 · 8 · 7 (RPE 8)». */
export function textoSeries(series: readonly SerieRegistrada[], unidad: string): string {
  const hechas = seriesHechas(series)
  if (!hechas.length) return 'sin series hechas'
  const grupos: string[] = []
  let i = 0
  while (i < hechas.length) {
    const c = hechas[i].cargaKg
    const vals: string[] = []
    while (i < hechas.length && hechas[i].cargaKg === c) {
      const s = hechas[i]
      vals.push(`${s.valor}${s.rpe !== undefined ? ` @${fmt(s.rpe)}` : ''}`)
      i++
    }
    grupos.push(`${c ? `${fmt(c)} kg × ` : ''}${vals.join(' · ')}${c ? '' : ` ${unidad}`}`)
  }
  return grupos.join(' | ')
}

const fmt = (n: number) => String(n).replace('.', ',')

// ───────────────────────── Durante la sesión (§3.2) ─────────────────────────

export interface ContextoSugerencia {
  /** Con límites por lesión (§1.4), descarga, semana de carrera o la previa, o calibración (§2.7). */
  sinSubir: boolean
  /** Ya se sugirió subir en este ejercicio y sesión. */
  yaSubio: boolean
  info: InfoCarga | null
  incremento: number
}

export interface Sugerencia {
  tipo: 'bajar' | 'subir' | 'objetivo' | 'dolor'
  texto: string
  cargaKg?: number
  valor?: number
}

/** §3.2: sugerencia para la serie siguiente a partir de la recién marcada (índice `i`). */
export function sugerenciaSiguiente(ep: EjercicioPlan, series: readonly SerieRegistrada[], i: number, ctx: ContextoSugerencia): Sugerencia | null {
  const s = series[i]
  if (!s?.hecha || s.tipo !== 'trabajo') return null
  if (s.dolor !== undefined) {
    const c = colorDurante(s.dolor)
    if (c === 'rojo') return { tipo: 'dolor', texto: 'Dolor fuerte: para este ejercicio por hoy.' }
    if (c === 'amarillo') return { tipo: 'dolor', texto: 'Dolor moderado: baja la carga o el rango en la próxima serie.' }
  }
  const robj = ep.rpeMax
  const rMin = ep.rangoMin
  if (s.valor < rMin || (s.rpe !== undefined && s.rpe >= robj + 2)) {
    const fuerte = s.rpe === 10 || s.valor <= rMin - 3
    const pct = fuerte ? 10 : 5
    const porque = s.valor < rMin ? `hiciste ${s.valor} (mínimo ${rMin})` : `RPE ${fmt(s.rpe!)} (objetivo ${fmt(robj)})`
    if (ep.cargable && s.cargaKg) {
      const carga = kg(Math.max(0, redondearAbajoKit(s.cargaKg * (1 - pct / 100), ctx.info, ctx.incremento)))
      if (carga < s.cargaKg) return { tipo: 'bajar', cargaKg: carga, texto: `Baja a ${fmt(carga)} kg (−${pct} %) porque ${porque}.` }
    }
    return { tipo: 'objetivo', valor: s.valor, texto: `Apunta a ${s.valor} en la próxima serie porque ${porque}.` }
  }
  const primera = series.findIndex((x) => x.tipo === 'trabajo') === i
  if (primera && !ctx.sinSubir && !ctx.yaSubio && ep.cargable && s.cargaKg && s.rpe !== undefined && s.rpe <= robj - 3 && s.valor >= ep.objetivo) {
    const lista = ctx.info?.lista
    const carga = lista ? lista.find((w) => w > s.cargaKg!) : kg(s.cargaKg + ctx.incremento)
    const max = ctx.info && Number.isFinite(ctx.info.max) ? ctx.info.max : Infinity
    if (carga !== undefined && carga <= max + 1e-9 && carga > s.cargaKg) {
      return { tipo: 'subir', cargaKg: carga, texto: `Sube a ${fmt(carga)} kg: la primera serie fue muy fácil (RPE ${fmt(s.rpe)}).` }
    }
  }
  return null
}

/** Datos para la sugerencia de un ejercicio del plan. */
export function contextoSugerencia(
  plan: PlanSemanal,
  ep: EjercicioPlan,
  yaSubio: boolean,
  kit: Parameters<typeof infoCarga>[1] | null,
): ContextoSugerencia {
  const e = ejercicio(ep.ejercicioId)
  const info = ep.cargable && kit ? infoCarga(e, kit) : null
  const incremento = info && !info.lista ? info.paso : ep.pieza === 'barra' ? 2.5 : 2
  const sinSubir =
    (ep.limites?.length ?? 0) > 0 ||
    plan.tipo === 'descarga' ||
    plan.tipo === 'carrera' ||
    !!plan.conCarrera ||
    (ep.calibracion ?? 0) > 0 ||
    !!ep.readaptacion
  return { sinSubir, yaSubio, info, incremento }
}

/**
 * §3.4 `falloDuro`: la primera serie por debajo de rMin, alguna serie con RPE 10 o 2 o más series
 * por debajo de rMin.
 */
export function falloDuro(ep: Pick<EjercicioPlan, 'rangoMin'>, hechas: readonly SerieRegistrada[]): boolean {
  if (!hechas.length) return false
  return hechas[0].valor < ep.rangoMin || hechas.some((s) => s.rpe === 10) || hechas.filter((s) => s.valor < ep.rangoMin).length >= 2
}

/**
 * §3.2: series prellenadas para un ejercicio del plan. Si ya salió en otro día de la misma semana
 * con un fallo duro, la carga baja 5 %.
 */
export function seriesIniciales(datos: DatosApp, plan: PlanSemanal, ep: EjercicioPlan, sesionId: string, kit: Parameters<typeof infoCarga>[1] | null): SerieRegistrada[] {
  const valorBase = ep.unidad === 'circuito' || ep.unidad === 'intervalos' ? (ep.trabajoSeg ?? ep.objetivo) : ep.objetivo
  // Sin carga en el plan, se propone la de la última vez (cualquier sesión).
  let carga = ep.cargable ? (ep.cargaKg ?? ultimaVez(datos, ep.ejercicioId)?.cargaKg) : undefined
  if (carga) {
    const antes = datos.registros
      .filter((r) => r.planId === plan.id && r.sesionId !== sesionId)
      .flatMap((r) => r.ejercicios.filter((x) => x.ejercicioId === ep.ejercicioId))
    if (antes.some((x) => falloDuro(ep, seriesHechas(seriesDe(x))))) {
      const ctx = contextoSugerencia(plan, ep, false, kit)
      carga = kg(redondearAbajoKit(carga * 0.95, ctx.info, ctx.incremento))
    }
  }
  return Array.from({ length: ep.series }, () => ({
    tipo: 'trabajo' as const,
    valor: valorBase,
    ...(carga !== undefined ? { cargaKg: carga } : {}),
    hecha: false,
  }))
}
