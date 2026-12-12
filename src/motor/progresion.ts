import { aplicarCargasTest, ultimoAplicado } from './testCondicion'
import { completadaDe, conDerivados, falloDuro, mejorE1rmDe, seriesDe, seriesHechas } from './series'
import {
  NOMBRE_ZONA,
  type AjustesPlan,
  type ColorDolor,
  type Equipo,
  type Completada,
  type Nivel,
  type Ritmo,
  type DatosApp,
  type EjercicioPlan,
  type EjercicioRegistrado,
  type Lesion,
  type PlanSemanal,
  type RegistroSesion,
  type SerieRegistrada,
  type SesionPlan,
  type TipoSemana,
  type Zona,
} from '../domain/types'
import { ejercicio, type Ejercicio } from './biblioteca'
import { esElegible, ORDEN_NIVEL, zonasConLimites, zonasConPrecaucion } from './elegibilidad'
import { categoriaExperiencia } from './experiencia'
import { colorDiaSiguiente, colorEjercicio, colorSemana, registrarRojo, zonaSemaforo } from './lesiones'
import { cargaPrimeraSemanaG1, cerrarSemanaLesiones, objetivoReadaptacion, tieneLimitesG1 } from './readaptacion'
import { infoCarga, redondearAbajoKit, redondearArribaKit, topeCarga, tuPieza, type InfoCarga } from './equipo'
import { diasEntre, iso, lunesDe, sumarDias } from './fechas'
import { cambiosDeSesion, claveEspacio, claveSesion, entradaMotor, generarPlan } from './generar'

// ───────────────────────── §8.2 / §8.3 / §8.4 por ejercicio ─────────────────────────

export type Resultado = 'sube' | 'mantiene' | 'no_progresa' | 'sin_registro'

export interface EstadoProgresion {
  objetivo: number
  cargaKg?: number
  semanasFallo: number
  semanasSinProgreso: number
  semanasRpeBajo: number
  listoParaProgresar?: boolean
  nota?: string
  semanasListo?: number
  tope?: EjercicioPlan['tope']
  tempo?: string
  resultado: Resultado
  /** Reglas v3 §1.7. */
  semanasAmarillo?: number
  /** Reglas v3 §3.6. */
  semanasSinMejora?: number
  reinicios?: number
  cambiarEnProximoMeso?: boolean
  /** Llegó a 3 semanas sin mejorar esta semana (para la descarga anticipada). */
  estancado?: boolean
}

/** Reglas v2 §9: números de cada ritmo de progresión (normal = v1). */
export const RITMOS: Record<
  Ritmo,
  {
    semanasSubir: number
    pctInferior: number
    pctResto: number
    salto: { inferior: number; resto: number } | null
    topeRedondeo: number
    noCargable: { reps: number; segundos: number; metros: number; cadaSemanas: number }
    semanasCalidad: number
  }
> = {
  conservador: {
    semanasSubir: 2,
    pctInferior: 2.5,
    pctResto: 1.25,
    salto: null,
    topeRedondeo: 1.1,
    noCargable: { reps: 1, segundos: 5, metros: 5, cadaSemanas: 2 },
    semanasCalidad: 3,
  },
  normal: {
    semanasSubir: 1,
    pctInferior: 5,
    pctResto: 2.5,
    salto: null,
    topeRedondeo: 1.1,
    noCargable: { reps: 1, segundos: 5, metros: 5, cadaSemanas: 1 },
    semanasCalidad: 2,
  },
  agresivo: {
    semanasSubir: 1,
    pctInferior: 7.5,
    pctResto: 5,
    salto: { inferior: 10, resto: 7.5 },
    topeRedondeo: 1.125,
    noCargable: { reps: 2, segundos: 10, metros: 10, cadaSemanas: 1 },
    semanasCalidad: 2,
  },
}

/** Reglas v2 §9: con 50 años o más, o con una lesión actual, como máximo ritmo normal. */
export function ritmoEfectivo(ritmo: Ritmo, edad: number | undefined, conLesionActual: boolean): Ritmo {
  return ritmo === 'agresivo' && ((edad ?? 0) >= 50 || conLesionActual) ? 'normal' : ritmo
}

/** Reglas v2 §10: semanas de carga antes de descargar, con los topes de seguridad. */
export function semanasCarga(nivel: Nivel, opcion: AjustesPlan['descarga'], edad: number | undefined, ritmo: Ritmo): number {
  let n: number = opcion === 'automatica' ? SEMANAS_CARGA[nivel] : opcion
  if ((edad ?? 0) >= 50) n = Math.min(n, 4)
  if (ritmo === 'agresivo') n = Math.min(n, 4)
  if (nivel === 'avanzado') n = Math.min(n, 5)
  return Math.min(n, 6)
}

const TREN_INFERIOR = new Set(['sentadilla', 'unilateral_pierna', 'bisagra', 'extension_cadera', 'acarreo', 'locomocion'])

/** Incremento disponible según el equipo (barra 2,5 kg; mancuerna/kettlebell 2 kg). */
export function incrementoCarga(e: Ejercicio): number {
  if (e.equipo.some((q) => q.startsWith('barra') && !q.startsWith('barra_dominadas') && !q.startsWith('barra_baja'))) return 2.5
  if (e.equipo.some((q) => q.includes('mancuerna') || q.includes('kettlebell'))) return 2
  return 2.5
}

const kg = (n: number) => Math.round(n * 100) / 100

export interface OpcionesProgresion {
  /** Lesión pasada con la zona en precauciones: incrementos a la mitad. */
  conPrecaucion: boolean
  /** Semana previa a una carrera: no se suben cargas (§7). */
  sinSubirCarga: boolean
  /** Reglas v2 §9 (por defecto normal = v1). */
  ritmo?: Ritmo
  /** Pieza y pesos del kit para el incremento y el tope (reglas v2 §1.4). Sin dato: incrementos v1 y sin tope. */
  info?: InfoCarga | null
  /** Reglas v3 §2.7: semana de calibración, un fallo baja 10 % enseguida. */
  calibracion?: boolean
  /** Reglas v3 §3.4: sin incremento doble (edad ≥ 50). */
  sinDoble?: boolean
}

const fmtN = (n: number) => String(n).replace('.', ',')

const UNIDAD_NOTA: Record<EjercicioPlan['unidad'], string> = {
  reps: 'repeticiones',
  reps_lado: 'repeticiones por lado',
  segundos: 'segundos',
  segundos_lado: 'segundos por lado',
  metros: 'metros',
  intervalos: 'segundos',
  circuito: 'segundos',
}

/** Por qué no se completó (para la nota, reglas v3 §3.4). */
function motivoFallo(ep: EjercicioPlan, series: SerieRegistrada[], hechas: number[], completas: boolean, rpe: number): string {
  if (series[0] && series[0].valor < ep.rangoMin) return `la primera serie quedó en ${series[0].valor} (mínimo ${ep.rangoMin})`
  if (series.some((x) => x.rpe === 10)) return 'llegaste al fallo (RPE 10)'
  const bajas = hechas.filter((v) => v < ep.rangoMin).length
  if (bajas >= 2) return `${bajas} series quedaron por debajo de ${ep.rangoMin}`
  if (!completas) return `hiciste ${hechas.length} de ${ep.series} series`
  if (bajas) return `una serie quedó por debajo de ${ep.rangoMin}`
  return `el esfuerzo fue alto (RPE ${fmtN(rpe)}, objetivo ${fmtN(ep.rpeMax)})`
}

/** Aplica §8.2–§8.4 a un ejercicio a partir de lo registrado. */
export function progresar(
  ep: EjercicioPlan,
  reg: EjercicioRegistrado | undefined,
  e: Ejercicio,
  op: OpcionesProgresion,
): EstadoProgresion {
  const base: EstadoProgresion = {
    objetivo: ep.objetivo,
    cargaKg: reg?.cargaKg ?? ep.cargaKg,
    semanasFallo: ep.semanasFallo,
    semanasSinProgreso: ep.semanasSinProgreso,
    semanasRpeBajo: ep.semanasRpeBajo,
    listoParaProgresar: ep.listoParaProgresar,
    semanasListo: ep.semanasListo,
    tope: ep.tope,
    tempo: ep.tempo,
    resultado: 'sin_registro',
  }
  if (!reg || reg.valores.length === 0) return base

  const robj = ep.rpeMax
  const rpe = reg.rpe ?? robj
  const S = ep.series
  const hechas = reg.valores.slice(0, S)
  const completas = reg.valores.length >= S
  // Reglas v3 §3.3: series de trabajo hechas (las de un registro viejo se arman con §4.3).
  const seriesTrabajo = seriesHechas(seriesDe(reg)).slice(0, Math.max(S, 1))

  // Reglas v2 §9: ritmo de progresión. Con precaución y ritmo distinto de normal se usa conservador.
  const ritmo: Ritmo = op.conPrecaucion && (op.ritmo ?? 'normal') !== 'normal' ? 'conservador' : (op.ritmo ?? 'normal')
  const R = RITMOS[ritmo]
  const info = op.info ?? null
  const inc = info && !info.lista ? info.paso : incrementoCarga(e)

  // §8.4 potencia y técnica: no suben repeticiones; si RPE ≤ 6 dos semanas, subir dificultad.
  if (ep.calidad) {
    const bajo = completas && rpe <= 6 ? base.semanasRpeBajo + 1 : 0
    if (bajo >= R.semanasCalidad && !op.sinSubirCarga) {
      const r: EstadoProgresion = { ...base, semanasRpeBajo: 0, resultado: 'sube' }
      if (ep.cargable && base.cargaKg) {
        const pedida = info?.lista ? (info.lista.find((w) => w > base.cargaKg!) ?? base.cargaKg + 2) : base.cargaKg + 2
        const t = topeCarga(kg(pedida), info, inc)
        r.cargaKg = t.cargaKg
        if (t.enTope && r.cargaKg <= base.cargaKg) {
          if (e.progresaA) r.listoParaProgresar = true
          r.nota = `Llegaste al peso máximo de ${tuPieza(info!.pieza!)} (${info!.max} kg): sube la dificultad con una variante más difícil.`
        } else r.nota = `Sube a ${r.cargaKg} kg: la semana pasada fue fácil.`
      } else {
        if (e.progresaA) r.listoParaProgresar = true
        r.nota = 'Sube la dificultad: cajón más alto, balón más pesado o una variante más difícil.'
      }
      return r
    }
    return { ...base, semanasRpeBajo: bajo, resultado: 'mantiene' }
  }

  const rMin = ep.rangoMin
  const rMax = ep.rangoMax

  if (ep.cargable && ep.unidad !== 'intervalos' && ep.unidad !== 'circuito') {
    const fallo = !completas || hechas.some((v) => v < rMin) || rpe >= robj + 1.5
    // Reglas v2 §1.4 paso 2–3: en el tope con tempo, progresa dentro del rango base; 2 semanas cumplidas → listo.
    if (base.tope?.fase === 'tempo' && !fallo && completas && hechas.every((v) => v >= ep.objetivo) && rpe <= robj + 0.5) {
      const semanas = base.tope.semanas + 1
      const listo = semanas >= 2
      return {
        ...base,
        objetivo: Math.min(rMax, ep.objetivo + 1),
        semanasFallo: 0,
        semanasSinProgreso: 0,
        tope: { fase: 'tempo', semanas },
        tempo: '3-0-1',
        listoParaProgresar: listo || base.listoParaProgresar,
        resultado: 'sube',
        nota: listo && info
          ? `Llegaste al peso máximo de ${tuPieza(info.pieza!)} (${info.max} kg): al empezar el próximo bloque cambia a una variante más difícil.`
          : 'Sigue con la bajada lenta (tempo 3-0-1).',
      }
    }
    // Por encima del rango (salto de carga grande o tope del equipo) la meta es el objetivo de la semana.
    const meta = Math.max(rMax, ep.objetivo)
    const topeReps = Math.min(rMax + 4, Math.floor(rMax * 1.5))
    const cumpleTodo = completas && hechas.every((v) => v >= meta) && rpe <= robj
    if (cumpleTodo) {
      const ok = { ...base, semanasFallo: 0, semanasSinProgreso: 0, semanasListo: 0, resultado: 'sube' as const }
      if (op.sinSubirCarga) return { ...ok, resultado: 'mantiene', nota: 'Semana previa a la carrera: mantienes la carga.' }
      const carga = base.cargaKg
      if (!carga) return { ...ok, objetivo: rMin, nota: 'Llegaste al tope del rango: sube un poco la carga y anótala.' }
      // Reglas v2 §1.4: progresión en el tope del equipo (repeticiones → tempo → variante más difícil).
      if (base.tope && info && carga >= info.max - 1e-9) return progresarEnTope(ok, ep, info, rMin, topeReps)
      // Reglas v2 §9: el ritmo conservador pide 2 semanas seguidas cumpliendo.
      const listo = (base.semanasListo ?? 0) + 1
      if (listo < R.semanasSubir) {
        return { ...ok, resultado: 'mantiene', semanasListo: listo, nota: 'Bien: si lo repites la semana que viene, sube la carga.' }
      }
      const inferior = TREN_INFERIOR.has(e.patron)
      let pct = inferior ? R.pctInferior : R.pctResto
      if (R.salto && rpe <= robj - 1.5) pct = inferior ? R.salto.inferior : R.salto.resto
      if (op.conPrecaucion && ritmo === 'normal') pct /= 2
      const motivo = `completaste las ${S} series con ${meta} o más a RPE ${fmtN(rpe)} o menos`
      // Reglas v3 §3.4: con ritmo normal y todas las series a RPE ≤ objetivo − 2, incremento doble (tope +10 %).
      const doble =
        ritmo === 'normal' && !op.conPrecaucion && !op.sinDoble &&
        seriesTrabajo.length >= S && seriesTrabajo.every((x) => x.rpe !== undefined && x.rpe <= robj - 2)
      if (doble) {
        const nuevaDoble = redondearArribaKit(carga * (1 + Math.min(pct * 2, 10) / 100), info, inc)
        const t = topeCarga(nuevaDoble, info, inc)
        if (!t.enTope && t.cargaKg <= carga * 1.1 + 1e-9 && t.cargaKg > carga) {
          return { ...ok, tope: undefined, tempo: undefined, objetivo: rMin, cargaKg: kg(t.cargaKg), nota: `Subes a ${fmtN(kg(t.cargaKg))} kg (+${fmtN(kg(t.cargaKg - carga))} kg, doble salto) porque todas las series te costaron RPE ${fmtN(robj - 2)} o menos. Vuelve a ${rMin} repeticiones.` }
        }
      }
      const nueva = redondearArribaKit(carga * (1 + pct / 100), info, inc)
      const t = topeCarga(nueva, info, inc)
      if (t.enTope || (info && t.cargaKg <= carga && carga >= info.max - 1e-9)) {
        return progresarEnTope({ ...ok, cargaKg: t.cargaKg }, { ...ep, objetivo: Math.max(ep.objetivo, rMax) }, info!, rMin, topeReps, true)
      }
      if (nueva > carga * R.topeRedondeo && ep.objetivo < topeReps) {
        const objetivo = Math.max(ep.objetivo, rMax) + 1
        return { ...ok, objetivo, nota: `Con este peso el salto de carga es grande: sumas 1 repetición (${objetivo}) porque ${motivo}.` }
      }
      return { ...ok, tope: undefined, tempo: undefined, objetivo: rMin, cargaKg: kg(t.cargaKg), nota: `Subes a ${fmtN(kg(t.cargaKg))} kg (+${fmtN(kg(t.cargaKg - carga))} kg) porque ${motivo}. Vuelve a ${rMin} repeticiones.` }
    }
    // Reglas v3 §3.4 subeReps: si hiciste más que el objetivo, el nuevo objetivo salta al menor valor hecho.
    if (completas && hechas.every((v) => v >= ep.objetivo) && rpe <= robj + 0.5) {
      if (ep.objetivo >= rMax) return { ...base, semanasFallo: 0, semanasSinProgreso: 0, semanasListo: 0, resultado: 'mantiene' }
      const objetivo = Math.min(rMax, Math.max(ep.objetivo + 1, Math.min(...hechas)))
      return {
        ...base,
        objetivo,
        semanasFallo: 0,
        semanasSinProgreso: 0,
        resultado: 'sube',
        nota: `Misma carga, ${objetivo} repeticiones por serie: la semana pasada hiciste ${hechas.join(', ')}.`,
      }
    }
    // Reglas v3 §3.4 falloDuro: −5 % la próxima vez; con 2 semanas seguidas de fallo, −10 %.
    const duro = falloDuro(ep, seriesTrabajo)
    if (!duro && completas && hechas.every((v) => v >= rMin) && rpe <= robj + 1) {
      return { ...base, semanasFallo: 0, semanasSinProgreso: 0, semanasListo: 0, resultado: 'mantiene', nota: base.cargaKg ? `Mantienes ${fmtN(base.cargaKg)} kg porque ${hechas.some((v) => v < ep.objetivo) ? `no llegaste a ${ep.objetivo} en todas las series` : `el esfuerzo fue alto (RPE ${fmtN(rpe)}, objetivo ${fmtN(robj)})`}.` : undefined }
    }
    if (duro || fallo) {
      const semanasFallo = base.semanasFallo + 1
      const r: EstadoProgresion = {
        ...base,
        semanasFallo,
        semanasSinProgreso: base.semanasSinProgreso + 1,
        resultado: 'no_progresa',
        semanasListo: 0,
      }
      const porque = motivoFallo(ep, seriesTrabajo, hechas, completas, rpe)
      const bajar = (pct: number) => kg(Math.max(0, redondearAbajoKit(base.cargaKg! * (1 - pct / 100), info, inc)))
      if (op.calibracion && base.cargaKg) {
        r.cargaKg = bajar(10)
        r.semanasFallo = 0
        r.nota = `Parece que empezamos alto: bajas a ${fmtN(r.cargaKg)} kg (−10 %) porque ${porque}.`
      } else if (semanasFallo >= 2 && base.cargaKg) {
        r.cargaKg = bajar(10)
        r.semanasFallo = 0
        r.tope = undefined
        r.tempo = undefined
        r.nota = `Bajas a ${fmtN(r.cargaKg)} kg (−10 %) porque es la segunda semana seguida sin completar (${porque}).`
      } else if (duro && base.cargaKg) {
        r.cargaKg = bajar(5)
        r.nota = `Bajas a ${fmtN(r.cargaKg)} kg (−5 %) porque ${porque}.`
      } else if (base.cargaKg) {
        r.nota = `Mantienes ${fmtN(base.cargaKg)} kg porque ${porque}. Si se repite, bajamos 10 %.`
      } else {
        r.nota = `Repites ${ep.objetivo} repeticiones por serie porque ${porque}.`
      }
      return r
    }
    return { ...base, semanasListo: 0, resultado: 'mantiene' }
  }

  // §8.3 no cargables
  if (ep.unidad === 'intervalos' || ep.unidad === 'circuito') {
    return { ...base, resultado: 'mantiene' }
  }
  if (completas && hechas.every((v) => v >= ep.objetivo) && rpe <= robj) {
    const nc = R.noCargable
    const semanas = (base.semanasListo ?? 0) + 1
    if (semanas < nc.cadaSemanas) return { ...base, semanasListo: semanas, semanasSinProgreso: 0, resultado: 'mantiene' }
    const paso = ep.unidad === 'reps' || ep.unidad === 'reps_lado' ? nc.reps : ep.unidad === 'metros' ? nc.metros : nc.segundos
    const tope = Math.floor(rMax * 1.5)
    // Reglas v3 §3.5: subeReps permite saltar al menor valor hecho (tope 1,5 × rMax).
    const objetivo = Math.min(tope, Math.max(ep.objetivo + paso, Math.min(...hechas)))
    const listo = objetivo >= tope && !!e.progresaA
    return {
      ...base,
      objetivo,
      semanasListo: 0,
      semanasSinProgreso: 0,
      listoParaProgresar: listo || base.listoParaProgresar,
      resultado: objetivo > ep.objetivo ? 'sube' : 'mantiene',
      nota: listo
        ? 'Al empezar el próximo bloque pasa a la versión más difícil.'
        : objetivo > ep.objetivo
          ? `Subes a ${objetivo} ${UNIDAD_NOTA[ep.unidad]} en cada serie porque completaste todas las series con ${ep.objetivo} o más a RPE ${fmtN(robj)} o menos.`
          : undefined,
    }
  }
  const fallo = hechas.some((v) => v < rMin) || !completas
  return {
    ...base,
    semanasSinProgreso: fallo ? base.semanasSinProgreso + 1 : 0,
    resultado: fallo ? 'no_progresa' : 'mantiene',
    nota: fallo
      ? `Repites ${ep.objetivo} ${UNIDAD_NOTA[ep.unidad]} en cada serie porque ${!completas ? `hiciste ${hechas.length} de ${S} series` : `una serie quedó por debajo de ${rMin}`}.`
      : !hechas.every((v) => v >= ep.objetivo)
        ? `Repites ${ep.objetivo} ${UNIDAD_NOTA[ep.unidad]} en cada serie porque no llegaste en todas las series.`
        : `Repites ${ep.objetivo} ${UNIDAD_NOTA[ep.unidad]} en cada serie porque el esfuerzo fue alto (RPE ${fmtN(rpe)}, objetivo ${fmtN(robj)}).`,
  }
}

/**
 * Reglas v2 §1.4: en el peso máximo del equipo, +1 rep por serie hasta rMax + 4 (máx. 1,5 × rMax);
 * después bajada lenta (tempo 3-0-1) con el rango base; tras 2 semanas con tempo, listo para la
 * variante más difícil al empezar el próximo bloque.
 */
function progresarEnTope(
  ok: EstadoProgresion,
  ep: EjercicioPlan,
  info: InfoCarga,
  rMin: number,
  topeReps: number,
  recienLlega = false,
): EstadoProgresion {
  const llegaste = `Llegaste al peso máximo de ${tuPieza(info.pieza!)} (${info.max} kg)`
  const t = ok.tope ?? { fase: 'reps' as const, semanas: 0 }
  if (t.fase === 'reps') {
    if (ep.objetivo < topeReps) {
      return { ...ok, tope: { fase: 'reps', semanas: t.semanas + 1 }, objetivo: ep.objetivo + 1, nota: `${llegaste}: suma 1 repetición por serie.` }
    }
    return {
      ...ok,
      tope: { fase: 'tempo', semanas: 0 },
      objetivo: rMin,
      tempo: '3-0-1',
      nota: `${llegaste}: ahora baja en 3 segundos (tempo 3-0-1) y vuelve a ${rMin} repeticiones.`,
    }
  }
  const semanas = recienLlega ? t.semanas : t.semanas + 1
  const listo = semanas >= 2
  return {
    ...ok,
    objetivo: ep.objetivo,
    tope: { fase: 'tempo', semanas },
    tempo: '3-0-1',
    listoParaProgresar: listo || ok.listoParaProgresar,
    nota: listo
      ? `${llegaste}: al empezar el próximo bloque cambia a una variante más difícil.`
      : `${llegaste}: sigue con la bajada lenta (tempo 3-0-1).`,
  }
}

// ───────────────────────── Semana ─────────────────────────

const VALOR_COMPLETADA: Record<Completada, number> = { si: 1, parcial: 0.5, no: 0 }

export function registrosDePlan(datos: DatosApp, plan: PlanSemanal): RegistroSesion[] {
  return datos.registros.filter((r) => r.planId === plan.id)
}

/** §8.5: proporción de sesiones completadas (parcial cuenta media). */
export function adherencia(plan: PlanSemanal, registros: RegistroSesion[]): number {
  if (plan.sesiones.length === 0) return 0
  let suma = 0
  for (const s of plan.sesiones) {
    const r = registros.find((x) => x.sesionId === s.id)
    if (r) suma += VALOR_COMPLETADA[r.completada]
  }
  return suma / plan.sesiones.length
}

/** Motivos de descarga anticipada (§9.2) que dependen de lo registrado. */
export function motivosDescargaAnticipada(plan: PlanSemanal, registros: RegistroSesion[]): string[] {
  const motivos: string[] = []
  const ordenados = [...registros].sort((a, b) => a.fecha.localeCompare(b.fecha))
  let seguidas = 0
  let max = 0
  for (const r of ordenados) {
    const s = plan.sesiones.find((x) => x.id === r.sesionId)
    // Reglas v3 §3.7: RPE medio de los principales y accesorios con RPE.
    const bloque = (e: EjercicioRegistrado) => s?.ejercicios.find((x) => x.ejercicioId === e.ejercicioId && x.espacio === e.espacio)?.bloque
    const conRpe = r.ejercicios.filter((e) => e.rpe !== undefined && (bloque(e) === 'principal' || bloque(e) === 'accesorio'))
    if (!s || conRpe.length === 0) continue
    const media = conRpe.reduce((t, e) => t + e.rpe!, 0) / conRpe.length
    const objetivos = conRpe.map((e) => s.ejercicios.find((x) => x.ejercicioId === e.ejercicioId)?.rpeMax ?? 7)
    const obj = objetivos.reduce((t, x) => t + x, 0) / objetivos.length
    seguidas = media >= obj + 1 ? seguidas + 1 : 0
    max = Math.max(max, seguidas)
  }
  if (max >= 2) motivos.push('Dos sesiones seguidas con esfuerzo muy por encima del objetivo.')
  const conDolor = new Set(registros.filter((r) => r.ejercicios.some((e) => e.dolor)).map((r) => r.sesionId))
  if (conDolor.size >= 2) motivos.push('Registraste dolor en dos sesiones distintas.')
  if (plan.tipo === 'carrera') motivos.push('La semana pasada tuviste carrera.')
  return motivos
}

/** Busca el mismo ejercicio en el plan anterior: primero en el mismo espacio, luego en cualquiera. */
function buscarAnterior(prev: PlanSemanal, dia: string, plantilla: string, ep: EjercicioPlan) {
  for (const s of prev.sesiones) {
    if (s.dia !== dia || s.plantilla !== plantilla) continue
    const x = s.ejercicios.find((e) => e.espacio === ep.espacio && e.ejercicioId === ep.ejercicioId)
    if (x) return { ep: x, sesionId: s.id }
  }
  for (const s of prev.sesiones) {
    const x = s.ejercicios.find((e) => e.ejercicioId === ep.ejercicioId && e.unidad === ep.unidad)
    if (x) return { ep: x, sesionId: s.id }
  }
  return null
}

const SEMANAS_CARGA = { basico: 4, intermedio: 3, avanzado: 3 } as const

export interface ResumenSemana {
  plan: PlanSemanal
  adherencia: number
  motivos: string[]
  /** Reglas v3 §1.6.5 y §1.7: lesiones con la semana cerrada (fases, semanas verdes, grado forzado). */
  lesiones: Lesion[]
}

/**
 * Genera la semana siguiente al último plan aplicando §8 (progresión), §8.5 (adherencia),
 * §9 (descarga) y §7 (carrera).
 */
export function siguienteSemana(
  datos: DatosApp,
  ahora: Date = new Date(),
  /** Reiniciar semana: regenera la semana en curso con su misma fecha de inicio. */
  semanaForzada?: string,
): ResumenSemana {
  const prev = datos.planes.at(-1)
  if (!prev) throw new Error('No hay un plan anterior.')
  const regs = registrosDePlan(datos, prev)
  // Reglas v3 §1.6.5 y §1.7: cerrar la semana para las lesiones antes de armar la siguiente.
  const lesionesCerradas = cerrarSemanaLesiones(datos.salud.lesiones, prev, regs, iso(ahora))
  datos = { ...datos, salud: { ...datos.salud, lesiones: lesionesCerradas } }
  const adh = adherencia(prev, regs)
  const motivos: string[] = []

  let semanaInicio = sumarDias(prev.semanaInicio, 7)
  const hoy = lunesDe(ahora)
  if (hoy > semanaInicio) semanaInicio = hoy
  if (semanaForzada) semanaInicio = semanaForzada
  const { perfil, foco, kit, ajustes, lesiones } = entradaMotor(datos, semanaInicio)

  // §1.4 ejercicios con dolor la semana pasada
  const excluidos = new Set(regs.flatMap((r) => r.ejercicios.filter((e) => e.dolor).map((e) => e.ejercicioId)))

  // Semana previa a la carrera (§7): no se suben cargas.
  const difCarrera = foco.fechaCarrera ? diasEntre(semanaInicio, foco.fechaCarrera) : -1
  const sinSubirCarga = difCarrera >= 0 && difCarrera < 14

  const filtro = { kit, nivel: perfil.nivel, lesiones }
  let ritmo = ritmoEfectivo(ajustes.ritmo, perfil.edad, lesiones.some((l) => l.estado === 'actual'))
  // Reglas v3 §2.4: quien retoma sube como máximo con ritmo normal en las semanas 1–2.
  if (ritmo === 'agresivo' && prev.numeroSemana <= 2 && categoriaExperiencia(perfil.experiencia, perfil.edad) === 'retoma') ritmo = 'normal'
  // Reglas v3 §1.4: los ejercicios con límites solo progresan con las 2 últimas semanas verdes.
  const antePrev = datos.planes.at(-2)
  const dosVerdes = (z: Zona) =>
    colorSemana(prev, regs, z) === 'verde' && !!antePrev && colorSemana(antePrev, registrosDePlan(datos, antePrev), z) === 'verde'

  // Evaluar la progresión de cada ejercicio de la semana pasada.
  const estados = new Map<EjercicioPlan, EstadoProgresion>()
  for (const s of prev.sesiones) {
    const reg = regs.find((r) => r.sesionId === s.id)
    for (const ep of s.ejercicios) {
      const e = ejercicio(ep.ejercicioId)
      const r = reg?.ejercicios.find((x) => x.ejercicioId === ep.ejercicioId && x.espacio === ep.espacio)
      const conPrecaucion = zonasConPrecaucion(e, filtro).length > 0
      const g1 = tieneLimitesG1(ep) && zonasConLimites(e, filtro).length > 0
      const op: OpcionesProgresion = {
        conPrecaucion,
        sinSubirCarga,
        ritmo: g1 ? 'conservador' : ritmo,
        info: ep.cargable ? infoCarga(e, kit) : null,
        calibracion: (ep.calibracion ?? 0) > 0,
        sinDoble: (perfil.edad ?? 0) >= 50,
      }
      const regEj = prev.tipo === 'descarga' ? undefined : r
      let est = progresar(ep, regEj, e, op)
      // Reglas v3 §1.7: con dolor amarillo no sube; dos amarillos seguidos → −20 %.
      const color = r ? colorEjercicio(r) : null
      const sinSubir = (color === 'amarillo' || color === 'rojo') || (g1 && !ep.limites!.every((l) => l.grado !== 'G1' || dosVerdes(l.zona)))
      if (sinSubir && est.resultado === 'sube') est = { ...est, objetivo: ep.objetivo, cargaKg: regEj?.cargaKg ?? ep.cargaKg, resultado: 'mantiene', nota: undefined }
      if (zonaSemaforo(ep)) {
        const amarillos = color === 'amarillo' ? (ep.semanasAmarillo ?? 0) + 1 : 0
        est = { ...est, semanasAmarillo: amarillos }
        if (amarillos >= 2 && est.cargaKg) {
          est = { ...est, cargaKg: kg(redondearAbajoKit(est.cargaKg * 0.8, op.info ?? null, op.info && !op.info.lista ? op.info.paso : incrementoCarga(e))), semanasAmarillo: 0, nota: 'Dolor amarillo dos veces seguidas: bajamos 20 % la carga.' }
        }
      }
      est = estancamiento(datos, prev, s, ep, e, regEj, est, op)
      estados.set(ep, est)
    }
  }

  // Decidir el tipo de semana.
  let tipo: TipoSemana = 'carga'
  let mesocicloId = prev.mesocicloId
  let semanasCargaPrevias = prev.semanasCargaPrevias
  let nuevoMeso = false
  const fijos = new Map<string, string>()
  let fijarTodo = false

  if (prev.tipo === 'descarga') {
    nuevoMeso = true
  } else if (adh < 0.5) {
    tipo = 'repetida'
    fijarTodo = true
    motivos.push('Completaste menos de la mitad de las sesiones: repetimos la semana sin subir cargas.')
  } else {
    if (prev.tipo === 'carga' || prev.tipo === 'carrera') semanasCargaPrevias++
    const principales = prev.sesiones.flatMap((s) => s.ejercicios.filter((e) => e.bloque === 'principal'))
    const estancados = principales.filter((e) => (estados.get(e)?.semanasSinProgreso ?? 0) >= 2)
    const anticipada = motivosDescargaAnticipada(prev, regs)
    if (principales.length && estancados.length / principales.length >= 0.5) {
      anticipada.push('La mitad de los ejercicios principales no progresó dos semanas seguidas.')
    }
    // Reglas v3 §3.6: la mitad o más de los principales estancados a la vez.
    const sinMejora = principales.filter((e) => estados.get(e)?.estancado)
    if (principales.length && sinMejora.length / principales.length >= 0.5) {
      anticipada.push('La mitad de los ejercicios principales lleva 3 semanas sin mejorar.')
    }
    if (semanasCargaPrevias >= semanasCarga(perfil.nivel, ajustes.descarga, perfil.edad, ritmo)) {
      tipo = 'descarga'
      motivos.push(`Terminaste ${semanasCargaPrevias} semanas de carga: toca semana de descarga.`)
    } else if (anticipada.length) {
      tipo = 'descarga'
      motivos.push('Descarga anticipada.', ...anticipada)
    }
    if (tipo === 'descarga') fijarTodo = true
    if (adh < 0.8) motivos.push('Completaste entre la mitad y el 80 % de las sesiones: solo progresan los ejercicios registrados.')
  }

  if (nuevoMeso) {
    mesocicloId = `m${prev.numeroSemana + 1}`
    semanasCargaPrevias = 0
    motivos.push('Empieza un nuevo bloque: se eligen de nuevo los ejercicios principales.')
  } else {
    for (const s of prev.sesiones) for (const ep of s.ejercicios) fijos.set(claveEspacio(s.dia, s.plantilla, ep.espacio), ep.ejercicioId)
  }

  // Última semana con carga (para arrancar el nuevo bloque sin subir cargas, §9.3).
  const ultimaCarga = [...datos.planes].reverse().find((p) => p.tipo !== 'descarga')
  const progresiones = new Map<string, string>()
  if (nuevoMeso && ultimaCarga) {
    for (const s of ultimaCarga.sesiones)
      for (const ep of s.ejercicios) {
        if (!ep.listoParaProgresar) continue
        const actual = ejercicio(ep.ejercicioId)
        const destino = actual.progresaA
        if (destino && esElegible(ejercicio(destino), filtro)) progresiones.set(ep.ejercicioId, destino)
        else if (ep.tope) {
          // Reglas v2 §1.4: en el tope del equipo y sin progresaA apto, una alternativa más difícil del mismo patrón.
          const alt = actual.alternativas
            .map((a) => ejercicio(a.id))
            .find((x) => x.patron === actual.patron && ORDEN_NIVEL[x.nivel] > ORDEN_NIVEL[actual.nivel] && esElegible(x, filtro))
          if (alt) progresiones.set(ep.ejercicioId, alt.id)
        }
      }
  }

  // Reglas v2 §6: variedad.
  const mesos = new Set(datos.planes.map((p) => p.mesocicloId))
  const indiceMesociclo = mesos.size + (nuevoMeso ? 1 : 0)
  const rotarAccesorios =
    ajustes.variedad === 'alta' && tipo === 'carga' && !nuevoMeso && semanasCargaPrevias > 0 && semanasCargaPrevias % 2 === 0
  const evitar = new Map<string, string>()
  if (ajustes.variedad === 'alta' && nuevoMeso && ultimaCarga) {
    for (const s of ultimaCarga.sesiones)
      for (const ep of s.ejercicios)
        if (ep.bloque === 'principal' || ep.bloque === 'accesorio') evitar.set(claveEspacio(s.dia, s.plantilla, ep.espacio), ep.ejercicioId)
  }
  // Reglas v3 §3.6: estancado después del reinicio → otro ejercicio en ese espacio en el nuevo bloque.
  const cambiados: string[] = []
  if (nuevoMeso && ultimaCarga) {
    for (const s of ultimaCarga.sesiones)
      for (const ep of s.ejercicios)
        if (ep.cambiarEnProximoMeso && !espacioFijado(datos, s, ep)) {
          evitar.set(claveEspacio(s.dia, s.plantilla, ep.espacio), ep.ejercicioId)
          cambiados.push(ep.ejercicioId)
        }
  }

  const plan = generarPlan(datos, {
    semanaInicio,
    numeroSemana: prev.numeroSemana + 1,
    mesocicloId,
    semanasCargaPrevias,
    tipo,
    fijos,
    fijarTodo,
    excluidos,
    progresiones,
    indiceMesociclo,
    rotarAccesorios,
    evitar,
    ahora,
    primerPlan: false,
    cargasPrevias: cargasPreviasDe(datos),
  })

  // Trasladar el estado de cada ejercicio.
  for (const s of plan.sesiones) {
    for (const ep of s.ejercicios) {
      if (nuevoMeso) {
        const ant = ultimaCarga && buscarAnterior(ultimaCarga, s.dia, s.plantilla, ep)
        const c = cambiosDeSesion(datos.personalizacion, claveSesion(s))
        const aMano = [...c.fijados, ...c.agregados].some((x) => x.espacio === ep.espacio && x.ejercicioId === ep.ejercicioId)
        if (aMano && ant && ant.ep.unidad === ep.unidad) {
          // Fijado o agregado a mano: sigue desde donde iba en la última semana de carga (§9.3, sin subir).
          Object.assign(ep, {
            objetivo: ant.ep.objetivo,
            cargaKg: ant.ep.cargaKg,
            semanasFallo: ant.ep.semanasFallo,
            semanasSinProgreso: ant.ep.semanasSinProgreso,
            semanasRpeBajo: ant.ep.semanasRpeBajo,
            listoParaProgresar: ant.ep.listoParaProgresar,
          })
        } else if (ant?.ep.cargaKg) ep.cargaKg = ant.ep.cargaKg
        else if (ajustes.variedad !== 'normal' && ep.cargable) ep.cargaKg = ultimaCargaDe(datos, ep.ejercicioId) ?? ep.cargaKg
        continue
      }
      const ant = buscarAnterior(prev, s.dia, s.plantilla, ep)
      if (!ant) {
        // Reglas v2 §6: al rotar se usa la última carga registrada de ese ejercicio.
        if (rotarAccesorios && ep.cargable) ep.cargaKg = ultimaCargaDe(datos, ep.ejercicioId) ?? ep.cargaKg
        continue
      }
      const est = estados.get(ant.ep)!
      if (plan.tipo === 'repetida') {
        Object.assign(ep, {
          objetivo: ant.ep.objetivo,
          cargaKg: ant.ep.cargaKg ?? ep.cargaKg,
          semanasFallo: ant.ep.semanasFallo,
          semanasSinProgreso: ant.ep.semanasSinProgreso,
          semanasRpeBajo: ant.ep.semanasRpeBajo,
          listoParaProgresar: ant.ep.listoParaProgresar,
        })
        copiarEstancamiento(ep, ant.ep)
        continue
      }
      if (plan.tipo === 'descarga') {
        ep.objetivo = ant.ep.objetivo
        if (ant.ep.cargaKg) {
          const info = infoCarga(ejercicio(ep.ejercicioId), kit)
          const inc = info && !info.lista ? info.paso : incrementoCarga(ejercicio(ep.ejercicioId))
          ep.cargaKg = kg(redondearAbajoKit(ant.ep.cargaKg * 0.9, info, inc))
        }
        ep.listoParaProgresar = ant.ep.listoParaProgresar
        copiarEstancamiento(ep, ant.ep)
        ep.nota = ep.cargaKg ? `Descarga: ${ep.cargaKg} kg, sin llegar al fallo.` : 'Descarga: movimiento cómodo, sin llegar al fallo.'
        continue
      }
      ep.objetivo = est.objetivo
      // Sin carga conocida, quedan la carga y la nota del test de condición si se aplicó (reglas v2 §11.4).
      const usaTest = !est.cargaKg && ep.cargaKg !== undefined
      if (!usaTest) {
        ep.cargaKg = est.cargaKg
        ep.nota = est.nota
      }
      ep.semanasFallo = est.semanasFallo
      ep.semanasSinProgreso = est.semanasSinProgreso
      ep.semanasRpeBajo = est.semanasRpeBajo
      ep.listoParaProgresar = est.listoParaProgresar
      if (est.semanasListo) ep.semanasListo = est.semanasListo
      if (est.tope) ep.tope = est.tope
      if (est.tempo) ep.tempo = est.tempo
      if (est.semanasAmarillo) ep.semanasAmarillo = est.semanasAmarillo
      copiarEstancamiento(ep, est)
      if ((ant.ep.calibracion ?? 0) > 1) ep.calibracion = ant.ep.calibracion! - 1
      else delete ep.calibracion
      // Reglas v3 §1.4: primera semana con límites de G1 → 80 % de la carga que traía.
      if (tieneLimitesG1(ep) && !tieneLimitesG1(ant.ep)) cargaPrimeraSemanaG1(ep, ejercicio(ep.ejercicioId), est.cargaKg, kit)
      else if (tieneLimitesG1(ep)) ep.tempo = '3-0-1'
      // Reglas v3 §1.6.3: la readaptación sube solo con semana verde en su zona (y si sigue en la misma fase).
      if (ep.readaptacion && ant.ep.readaptacion?.fase === ep.readaptacion.fase) {
        ep.objetivo = objetivoReadaptacion(ant.ep, colorSemana(prev, regs, ep.readaptacion.zona) === 'verde')
        ep.nota = undefined
      } else if (ep.readaptacion) {
        ep.nota = undefined
      }
    }
  }

  // Reglas v3 §1.7: un ejercicio que salió por dolor rojo vuelve con −20 %.
  for (const s of plan.sesiones)
    for (const ep of s.ejercicios) {
      if (!ep.cargable || buscarAnterior(prev, s.dia, s.plantilla, ep)) continue
      const ultimo = ultimoRegistroDe(datos, ep.ejercicioId)
      if (ultimo && ultimo.cargaKg && colorEjercicio(ultimo) === 'rojo') {
        const e = ejercicio(ep.ejercicioId)
        const info = infoCarga(e, kit)
        ep.cargaKg = kg(redondearAbajoKit(ultimo.cargaKg * 0.8, info, info && !info.lista ? info.paso : incrementoCarga(e)))
        ep.nota = `Vuelve después del dolor: ${ep.cargaKg} kg (20 % menos).`
      }
    }

  // Reglas v3 §2.7: si fallan la mitad o más de los principales en la semana 1 de calibración.
  const calibrados = prev.sesiones.flatMap((s) => s.ejercicios.filter((e) => e.bloque === 'principal' && e.calibracion === 2))
  if (calibrados.length && calibrados.filter((e) => estados.get(e)?.nota?.startsWith('Parece que empezamos alto')).length / calibrados.length >= 0.5) {
    motivos.push('Parece que empezamos alto: bajamos 10 % las cargas.')
  }

  // Reglas v2 §11: un test aplicado después de la semana pasada recalibra las cargas que mide.
  const test = ultimoAplicado(datos.tests)
  if (test && plan.tipo !== 'descarga' && plan.tipo !== 'repetida' && test.aplicadoEn! > prev.creadoEn) {
    for (const s of plan.sesiones) aplicarCargasTest(s.ejercicios, test.rmAplicado!, kit, true)
  }

  // Reglas v2 §1.4: la carga sugerida nunca supera el peso máximo del equipo (también si cambió el kit).
  for (const s of plan.sesiones) for (const ep of s.ejercicios) aplicarTopeEquipo(ep, kit)

  if (excluidos.size) {
    plan.avisos.push(
      `Sacamos esta semana ${[...excluidos].map((id) => ejercicio(id).nombre).join(', ')} porque registraste dolor.`,
    )
  }
  for (const id of new Set(cambiados)) {
    if (!plan.sesiones.some((s) => s.ejercicios.some((x) => x.ejercicioId === id)))
      plan.avisos.push(`Cambiamos ${ejercicio(id).nombre} por otro ejercicio: llevaba semanas sin mejorar.`)
  }
  plan.avisos.unshift(...motivos)
  return { plan, adherencia: adh, motivos, lesiones: lesionesCerradas }
}

function copiarEstancamiento(ep: EjercicioPlan, de: Pick<EjercicioPlan, 'semanasSinMejora' | 'reinicios' | 'cambiarEnProximoMeso'>) {
  if (de.semanasSinMejora) ep.semanasSinMejora = de.semanasSinMejora
  if (de.reinicios) ep.reinicios = de.reinicios
  if (de.cambiarEnProximoMeso) ep.cambiarEnProximoMeso = true
}

function espacioFijado(datos: DatosApp, s: SesionPlan, ep: EjercicioPlan): boolean {
  const c = cambiosDeSesion(datos.personalizacion, claveSesion(s))
  return [...c.fijados, ...c.agregados].some((x) => x.espacio === ep.espacio && x.ejercicioId === ep.ejercicioId)
}

/** Mejor e1RM de un ejercicio en unos registros (reglas v3 §3.3). */
function mejorEn(regs: RegistroSesion[], id: string, robj: number): number | undefined {
  let mejor: number | undefined
  for (const r of regs)
    for (const e of r.ejercicios) {
      if (e.ejercicioId !== id) continue
      const x = mejorE1rmDe(e, robj)
      if (x !== undefined && (mejor === undefined || x > mejor)) mejor = x
    }
  return mejor
}

/**
 * Reglas v3 §3.6: estancamiento. Solo cuentan las semanas de carga registradas. Un cargable suma una
 * semana si su mejor e1RM no supera el del mesociclo y no subió; con 3, la primera vez se reinicia
 * (−10 %, objetivo rMin) y la segunda se marca para cambiarlo en el próximo bloque. Un no cargable
 * que no sube el objetivo en 4 semanas recibe la nota de probar la variante más difícil.
 */
function estancamiento(
  datos: DatosApp,
  prev: PlanSemanal,
  s: SesionPlan,
  ep: EjercicioPlan,
  e: Ejercicio,
  reg: EjercicioRegistrado | undefined,
  est: EstadoProgresion,
  op: OpcionesProgresion,
): EstadoProgresion {
  const out: EstadoProgresion = {
    ...est,
    semanasSinMejora: ep.semanasSinMejora,
    reinicios: ep.reinicios,
    cambiarEnProximoMeso: ep.cambiarEnProximoMeso,
  }
  if (prev.tipo !== 'carga' || !reg || reg.valores.length === 0 || ep.readaptacion || ep.calidad) return out
  if (ep.unidad === 'intervalos' || ep.unidad === 'circuito') return out
  const n = ep.semanasSinMejora ?? 0
  if (!ep.cargable) {
    const sinSubir = est.objetivo <= ep.objetivo ? n + 1 : 0
    out.semanasSinMejora = sinSubir
    if (sinSubir >= 4) {
      out.nota = 'Llevas 4 semanas sin subir: prueba la variante más difícil.'
      if (e.progresaA) out.listoParaProgresar = true
    }
    return out
  }
  if (!reg.cargaKg) return out
  const regsPrev = registrosDePlan(datos, prev)
  const semana = mejorEn(regsPrev, ep.ejercicioId, ep.rpeMax)
  if (semana === undefined) return out
  const planesMeso = new Set(datos.planes.filter((p) => p.mesocicloId === prev.mesocicloId && p.id !== prev.id).map((p) => p.id))
  const meso = mejorEn(datos.registros.filter((r) => planesMeso.has(r.planId)), ep.ejercicioId, ep.rpeMax)
  const subioCarga = est.resultado === 'sube' && (est.cargaKg ?? 0) > (reg.cargaKg ?? ep.cargaKg ?? 0)
  let sin = n
  if (subioCarga || meso === undefined || semana > meso) sin = 0
  else if (est.resultado !== 'sube') sin = n + 1
  out.semanasSinMejora = sin
  if (sin < 3) return out
  out.estancado = true
  if (!(ep.reinicios ?? 0)) {
    const info = op.info ?? null
    const inc = info && !info.lista ? info.paso : incrementoCarga(e)
    const base = est.cargaKg ?? reg.cargaKg
    return {
      ...out,
      cargaKg: kg(Math.max(0, redondearAbajoKit(base * 0.9, info, inc))),
      objetivo: ep.rangoMin,
      semanasSinMejora: 0,
      reinicios: 1,
      tope: undefined,
      tempo: undefined,
      nota: 'Llevas 3 semanas sin mejorar: bajamos 10 % para volver a subir con mejor técnica.',
    }
  }
  out.cambiarEnProximoMeso = true
  out.nota = espacioFijado(datos, s, ep)
    ? `${est.nota ? `${est.nota} ` : ''}Sigues sin mejorar después del reinicio. Como lo fijaste, lo mantenemos: considera cambiarlo.`
    : `${est.nota ? `${est.nota} ` : ''}Sigues sin mejorar después del reinicio: en el próximo bloque lo cambiamos por otro ejercicio.`
  return out
}

/** Último registro de un ejercicio en el historial. */
function ultimoRegistroDe(datos: DatosApp, id: string): EjercicioRegistrado | undefined {
  const regs = [...datos.registros].sort((a, b) => a.fecha.localeCompare(b.fecha))
  for (let k = regs.length - 1; k >= 0; k--) {
    const x = regs[k].ejercicios.find((e) => e.ejercicioId === id && e.valores.length)
    if (x) return x
  }
  return undefined
}

/** Última carga conocida de cada ejercicio (para el 80 % de la primera semana con límites, §1.4). */
export function cargasPreviasDe(datos: DatosApp): Map<string, number> {
  const out = new Map<string, number>()
  for (const p of datos.planes) for (const s of p.sesiones) for (const e of s.ejercicios) if (e.cargaKg) out.set(e.ejercicioId, e.cargaKg)
  const regs = [...datos.registros].sort((a, b) => a.fecha.localeCompare(b.fecha))
  for (const r of regs) for (const e of r.ejercicios) if (e.cargaKg) out.set(e.ejercicioId, e.cargaKg)
  return out
}

// ───────────────────────── Registro ─────────────────────────

export const textoDolor = (zona: Zona) =>
  `Registramos molestia en ${NOMBRE_ZONA[zona]}. La semana que viene sacamos los ejercicios que la cargan. Si el dolor sigue, consulta a un profesional de la salud.`

/**
 * Guarda el registro de una sesión (reemplaza uno anterior de la misma sesión) y aplica el dolor (v1 §1.4 y reglas v3 §1.5, §1.7):
 * - Zona con lesión actual: manda el semáforo. Rojo (≥ 6 o paró) → el ejercicio sale la semana siguiente y el grado sube.
 * - Zona sin lesión: dolor ≥ 4 → se crea una lesión sin calificar y el ejercicio sale la semana siguiente; 1–3 solo se anota.
 * - Registro viejo (zona sin valor): como antes, la zona pasa a lesión actual.
 */
export function guardarRegistro(datos: DatosApp, reg: RegistroSesion): DatosApp {
  const registros = datos.registros.filter((r) => !(r.planId === reg.planId && r.sesionId === reg.sesionId))
  const lesiones = [...datos.salud.lesiones]
  const rojas = new Set<Zona>()
  const { enCurso: _enCurso, ...terminado } = reg
  void _enCurso
  reg = terminado
  // Reglas v3 §3.3: los campos viejos se derivan de las series.
  const ejercicios = reg.ejercicios.map(conDerivados).map((e) => {
    const zona = e.dolorZona ?? (e.dolorValor !== undefined ? undefined : e.dolor ?? undefined)
    if (!zona) return { ...e, dolor: null }
    const idx = lesiones.findIndex((l) => l.zona === zona && l.estado === 'actual')
    const conLesion = idx >= 0 || lesiones.some((l) => l.zona === zona && l.tipo)
    if (e.dolorValor === undefined && !e.paroPorDolor) {
      marcarActual(lesiones, zona, reg.fecha)
      return { ...e, dolor: zona }
    }
    const color = colorEjercicio(e)
    if (conLesion) {
      if (color !== 'rojo') return { ...e, dolor: null }
      rojas.add(zona)
      return { ...e, dolor: zona }
    }
    if ((e.dolorValor ?? 0) >= 4 || e.paroPorDolor) {
      marcarActual(lesiones, zona, reg.fecha)
      return { ...e, dolor: zona }
    }
    return { ...e, dolor: null }
  })
  for (const z of rojas) aplicarRojo(lesiones, z, reg.fecha)
  const nuevo = { ...reg, ejercicios }
  registros.push(nuevo)
  return { ...datos, registros, salud: { ...datos.salud, lesiones } }
}

/**
 * Reglas v3 §3.2: guarda la sesión en curso (serie por serie) sin aplicar todavía el dolor ni cerrarla.
 * Los campos derivados quedan al día para que «la última vez» y el historial ya la muestren.
 */
export function guardarBorrador(datos: DatosApp, reg: RegistroSesion): DatosApp {
  const registros = datos.registros.filter((r) => !(r.planId === reg.planId && r.sesionId === reg.sesionId))
  registros.push({ ...reg, ejercicios: reg.ejercicios.map(conDerivados), enCurso: true })
  return { ...datos, registros }
}

/** Reglas v3 §3.2: termina la sesión. Las series sin marcar cuentan como no hechas y `completada` se calcula. */
export function terminarSesion(datos: DatosApp, plan: PlanSemanal, reg: RegistroSesion): DatosApp {
  const s = plan.sesiones.find((x) => x.id === reg.sesionId)
  const ejercicios = reg.ejercicios.map(conDerivados)
  return guardarRegistro(datos, { ...reg, ejercicios, completada: s ? completadaDe(s.ejercicios, ejercicios) : reg.completada })
}

/** Termina las sesiones que quedaron en curso en un plan (al cerrar la semana). */
export function terminarPendientes(datos: DatosApp, plan: PlanSemanal): DatosApp {
  let d = datos
  for (const r of datos.registros) if (r.planId === plan.id && r.enCurso) d = terminarSesion(d, plan, r)
  return d
}

/** La zona pasa a lesión actual (o se crea sin calificar, `porDolorRegistrado`). */
function marcarActual(lesiones: Lesion[], zona: Zona, fecha: string) {
  const existente = lesiones.findIndex((l) => l.zona === zona)
  if (existente >= 0) {
    if (lesiones[existente].estado !== 'actual') lesiones[existente] = { ...lesiones[existente], estado: 'actual' }
  } else {
    lesiones.push({
      id: `dolor-${zona}-${fecha}`,
      zona,
      estado: 'actual',
      lado: 'no_aplica',
      descripcion: `Dolor registrado el ${fecha}`,
      porDolorRegistrado: true,
    })
  }
}

/** Sesión roja en la zona (§1.7): sube el grado; una lesión «pasada» calificada vuelve a «actual». */
function aplicarRojo(lesiones: Lesion[], zona: Zona, fecha: string) {
  const i = lesiones.findIndex((l) => l.zona === zona && l.estado === 'actual')
  const j = i >= 0 ? i : lesiones.findIndex((l) => l.zona === zona)
  if (j < 0) return
  const l = lesiones[j]
  lesiones[j] = l.tipo ? registrarRojo({ ...l, estado: 'actual' }, fecha) : { ...l, estado: 'actual' }
}

/**
 * Reglas v3 §1.7: control del día siguiente. Guarda la respuesta en el registro de la sesión y,
 * si es rojo, sube el grado de la lesión.
 */
export function registrarControlDolor(
  datos: DatosApp,
  registroId: string,
  zona: Zona,
  valor: number,
  reposo: number,
  fecha: string,
): { datos: DatosApp; color: ColorDolor } {
  const lesion = datos.salud.lesiones.find((l) => l.zona === zona && l.estado === 'actual') ?? datos.salud.lesiones.find((l) => l.zona === zona)
  const base = lesion?.evaluaciones?.at(-1)?.movimiento ?? lesion?.dolorMovimiento ?? 0
  const color = colorDiaSiguiente(valor, base, reposo)
  const registros = datos.registros.map((r) =>
    r.id !== registroId
      ? r
      : { ...r, controlDolor: [...(r.controlDolor ?? []).filter((c) => c.zona !== zona), { zona, valor, fecha, color }] },
  )
  const lesiones = [...datos.salud.lesiones]
  const reg = datos.registros.find((r) => r.id === registroId)
  if (color === 'rojo' && reg) aplicarRojo(lesiones, zona, reg.fecha)
  return { datos: { ...datos, registros, salud: { ...datos.salud, lesiones } }, color }
}

/** Controles del día siguiente pendientes: sesiones registradas antes de hoy con ejercicios de una zona con semáforo. */
export function controlesPendientes(datos: DatosApp, hoy: string): { registroId: string; zona: Zona; fecha: string }[] {
  const plan = datos.planes.at(-1)
  if (!plan) return []
  const out: { registroId: string; zona: Zona; fecha: string }[] = []
  for (const r of registrosDePlan(datos, plan)) {
    if (r.fecha >= hoy) continue
    const s = plan.sesiones.find((x) => x.id === r.sesionId)
    const zonas = new Set<Zona>()
    for (const e of r.ejercicios) {
      const ep = s?.ejercicios.find((x) => x.espacio === e.espacio && x.ejercicioId === e.ejercicioId)
      const z = ep && zonaSemaforo(ep)
      if (z && e.valores.length && datos.salud.lesiones.some((l) => l.zona === z && l.tipo)) zonas.add(z)
    }
    for (const z of zonas) if (!r.controlDolor?.some((c) => c.zona === z)) out.push({ registroId: r.id, zona: z, fecha: r.fecha })
  }
  return out
}

/** Última carga registrada o sugerida de un ejercicio en el historial. */
function ultimaCargaDe(datos: DatosApp, id: string): number | undefined {
  for (let k = datos.registros.length - 1; k >= 0; k--) {
    const x = datos.registros[k].ejercicios.find((e) => e.ejercicioId === id && e.cargaKg)
    if (x) return x.cargaKg
  }
  for (let k = datos.planes.length - 1; k >= 0; k--) {
    for (const s of datos.planes[k].sesiones) {
      const x = s.ejercicios.find((e) => e.ejercicioId === id && e.cargaKg)
      if (x) return x.cargaKg
    }
  }
  return undefined
}

/**
 * Reglas v2 §1.4: baja la carga sugerida al máximo del equipo. Si la carga quedaba por encima,
 * el ejercicio pasa a progresar en el tope (repeticiones y luego tempo).
 */
export function aplicarTopeEquipo(ep: EjercicioPlan, kit: Equipo): void {
  if (!ep.cargaKg || !ep.cargable) return
  const info = infoCarga(ejercicio(ep.ejercicioId), kit)
  if (!info || !Number.isFinite(info.max)) return
  if (ep.cargaKg > info.max + 1e-9) {
    const t = topeCarga(ep.cargaKg, info, info.paso)
    ep.cargaKg = t.cargaKg
    ep.tope ??= { fase: 'reps', semanas: 0 }
    ep.nota = `Llegaste al peso máximo de ${tuPieza(info.pieza!)} (${info.max} kg): progresa con más repeticiones.`
  }
}
