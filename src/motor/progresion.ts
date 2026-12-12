import { aplicarCargasTest, ultimoAplicado } from './testCondicion'
import {
  NOMBRE_ZONA,
  type AjustesPlan,
  type Equipo,
  type Completada,
  type Nivel,
  type Ritmo,
  type DatosApp,
  type EjercicioPlan,
  type EjercicioRegistrado,
  type PlanSemanal,
  type RegistroSesion,
  type TipoSemana,
  type Zona,
} from '../domain/types'
import { ejercicio, type Ejercicio } from './biblioteca'
import { esElegible, normalizarLesiones, ORDEN_NIVEL, zonasConPrecaucion } from './elegibilidad'
import { infoCarga, redondearAbajoKit, redondearArribaKit, topeCarga, tuPieza, type InfoCarga } from './equipo'
import { diasEntre, lunesDe, sumarDias } from './fechas'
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
    if (completas && hechas.every((v) => v >= meta) && rpe <= robj) {
      const ok = { ...base, semanasFallo: 0, semanasSinProgreso: 0, semanasListo: 0, resultado: 'sube' as const }
      if (op.sinSubirCarga) return { ...ok, resultado: 'mantiene', nota: 'Semana previa a la carrera: mantén la carga.' }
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
      const nueva = redondearArribaKit(carga * (1 + pct / 100), info, inc)
      const t = topeCarga(nueva, info, inc)
      if (t.enTope || (info && t.cargaKg <= carga && carga >= info.max - 1e-9)) {
        return progresarEnTope({ ...ok, cargaKg: t.cargaKg }, { ...ep, objetivo: Math.max(ep.objetivo, rMax) }, info!, rMin, topeReps, true)
      }
      if (nueva > carga * R.topeRedondeo && ep.objetivo < topeReps) {
        const objetivo = Math.max(ep.objetivo, rMax) + 1
        return { ...ok, objetivo, nota: 'Con este peso el salto de carga es grande: suma 1 repetición.' }
      }
      return { ...ok, tope: undefined, tempo: undefined, objetivo: rMin, cargaKg: kg(t.cargaKg), nota: `Sube a ${kg(t.cargaKg)} kg y vuelve a ${rMin} repeticiones.` }
    }
    if (completas && hechas.every((v) => v >= rMin) && rpe <= robj + 0.5) {
      if (ep.objetivo >= rMax) return { ...base, semanasFallo: 0, semanasSinProgreso: 0, semanasListo: 0, resultado: 'mantiene' }
      const objetivo = Math.min(rMax, ep.objetivo + 1)
      return {
        ...base,
        objetivo,
        semanasFallo: 0,
        semanasSinProgreso: 0,
        resultado: objetivo > ep.objetivo ? 'sube' : 'mantiene',
        nota: objetivo > ep.objetivo ? `Misma carga, ${objetivo} repeticiones por serie.` : undefined,
      }
    }
    if (fallo) {
      const semanasFallo = base.semanasFallo + 1
      const r: EstadoProgresion = {
        ...base,
        semanasFallo,
        semanasSinProgreso: base.semanasSinProgreso + 1,
        resultado: 'no_progresa',
      }
      r.semanasListo = 0
      if (semanasFallo >= 2 && base.cargaKg) {
        r.cargaKg = kg(Math.max(0, redondearAbajoKit(base.cargaKg * 0.9, info, inc)))
        r.semanasFallo = 0
        r.tope = undefined
        r.tempo = undefined
        r.nota = `Dos semanas sin completar: baja a ${r.cargaKg} kg.`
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
    const objetivo = Math.min(tope, ep.objetivo + paso)
    const listo = objetivo >= tope && !!e.progresaA
    return {
      ...base,
      objetivo,
      semanasListo: 0,
      semanasSinProgreso: 0,
      listoParaProgresar: listo || base.listoParaProgresar,
      resultado: objetivo > ep.objetivo ? 'sube' : 'mantiene',
      nota: listo ? 'Al empezar el próximo bloque pasa a la versión más difícil.' : undefined,
    }
  }
  const fallo = hechas.some((v) => v < rMin) || !completas
  return { ...base, semanasSinProgreso: fallo ? base.semanasSinProgreso + 1 : 0, resultado: fallo ? 'no_progresa' : 'mantiene' }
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
    const conRpe = r.ejercicios.filter((e) => e.rpe !== undefined)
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
  const { perfil, foco, kit, ajustes } = entradaMotor(datos)
  const regs = registrosDePlan(datos, prev)
  const adh = adherencia(prev, regs)
  const motivos: string[] = []

  let semanaInicio = sumarDias(prev.semanaInicio, 7)
  const hoy = lunesDe(ahora)
  if (hoy > semanaInicio) semanaInicio = hoy
  if (semanaForzada) semanaInicio = semanaForzada

  // §1.4 ejercicios con dolor la semana pasada
  const excluidos = new Set(regs.flatMap((r) => r.ejercicios.filter((e) => e.dolor).map((e) => e.ejercicioId)))

  // Semana previa a la carrera (§7): no se suben cargas.
  const difCarrera = foco.fechaCarrera ? diasEntre(semanaInicio, foco.fechaCarrera) : -1
  const sinSubirCarga = difCarrera >= 0 && difCarrera < 14

  const lesiones = normalizarLesiones(datos.salud.lesiones)
  const filtro = { kit, nivel: perfil.nivel, lesiones }
  const ritmo = ritmoEfectivo(ajustes.ritmo, perfil.edad, lesiones.some((l) => l.estado === 'actual'))

  // Evaluar la progresión de cada ejercicio de la semana pasada.
  const estados = new Map<EjercicioPlan, EstadoProgresion>()
  for (const s of prev.sesiones) {
    const reg = regs.find((r) => r.sesionId === s.id)
    for (const ep of s.ejercicios) {
      const e = ejercicio(ep.ejercicioId)
      const r = reg?.ejercicios.find((x) => x.ejercicioId === ep.ejercicioId && x.espacio === ep.espacio)
      const conPrecaucion = zonasConPrecaucion(e, filtro).length > 0
      const op = { conPrecaucion, sinSubirCarga, ritmo, info: ep.cargable ? infoCarga(e, kit) : null }
      estados.set(ep, progresar(ep, prev.tipo === 'descarga' ? undefined : r, e, op))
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
    }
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
  plan.avisos.unshift(...motivos)
  return { plan, adherencia: adh, motivos }
}

// ───────────────────────── Registro ─────────────────────────

export const textoDolor = (zona: Zona) =>
  `Registramos molestia en ${NOMBRE_ZONA[zona]}. La semana que viene sacamos los ejercicios que la cargan. Si el dolor sigue, consulta a un profesional de la salud.`

/**
 * Guarda el registro de una sesión (reemplaza uno anterior de la misma sesión) y, si hubo dolor,
 * marca la zona como lesión actual hasta que el piloto la quite en su perfil (§1.4).
 */
export function guardarRegistro(datos: DatosApp, reg: RegistroSesion): DatosApp {
  const registros = datos.registros.filter((r) => !(r.planId === reg.planId && r.sesionId === reg.sesionId))
  registros.push(reg)
  const lesiones = [...datos.salud.lesiones]
  for (const e of reg.ejercicios) {
    if (!e.dolor) continue
    const existente = lesiones.findIndex((l) => l.zona === e.dolor)
    if (existente >= 0) {
      if (lesiones[existente].estado !== 'actual') lesiones[existente] = { ...lesiones[existente], estado: 'actual' }
    } else {
      lesiones.push({
        id: `dolor-${e.dolor}-${reg.fecha}`,
        zona: e.dolor,
        estado: 'actual',
        lado: 'no_aplica',
        descripcion: `Dolor registrado el ${reg.fecha}`,
        porDolorRegistrado: true,
      })
    }
  }
  return { ...datos, registros, salud: { ...datos.salud, lesiones } }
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
