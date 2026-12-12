import {
  NOMBRE_ZONA,
  type Completada,
  type DatosApp,
  type EjercicioPlan,
  type EjercicioRegistrado,
  type PlanSemanal,
  type RegistroSesion,
  type TipoSemana,
  type Zona,
} from '../domain/types'
import { ejercicio, type Ejercicio } from './biblioteca'
import { esElegible, normalizarLesiones, zonasConPrecaucion } from './elegibilidad'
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
  resultado: Resultado
}

const TREN_INFERIOR = new Set(['sentadilla', 'unilateral_pierna', 'bisagra', 'extension_cadera', 'acarreo', 'locomocion'])

/** Incremento disponible según el equipo (barra 2,5 kg; mancuerna/kettlebell 2 kg). */
export function incrementoCarga(e: Ejercicio): number {
  if (e.equipo.some((q) => q.startsWith('barra') && !q.startsWith('barra_dominadas') && !q.startsWith('barra_baja'))) return 2.5
  if (e.equipo.some((q) => q.includes('mancuerna') || q.includes('kettlebell'))) return 2
  return 2.5
}

const redondearArriba = (v: number, inc: number) => Math.ceil(v / inc - 1e-9) * inc
const redondearAbajo = (v: number, inc: number) => Math.floor(v / inc + 1e-9) * inc
const kg = (n: number) => Math.round(n * 100) / 100

export interface OpcionesProgresion {
  /** Lesión pasada con la zona en precauciones: incrementos a la mitad. */
  conPrecaucion: boolean
  /** Semana previa a una carrera: no se suben cargas (§7). */
  sinSubirCarga: boolean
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
    resultado: 'sin_registro',
  }
  if (!reg || reg.valores.length === 0) return base

  const robj = ep.rpeMax
  const rpe = reg.rpe ?? robj
  const S = ep.series
  const hechas = reg.valores.slice(0, S)
  const completas = reg.valores.length >= S

  // §8.4 potencia y técnica: no suben repeticiones; si RPE ≤ 6 dos semanas, subir dificultad.
  if (ep.calidad) {
    const bajo = completas && rpe <= 6 ? base.semanasRpeBajo + 1 : 0
    if (bajo >= 2 && !op.sinSubirCarga) {
      const r: EstadoProgresion = { ...base, semanasRpeBajo: 0, resultado: 'sube' }
      if (ep.cargable && base.cargaKg) {
        r.cargaKg = kg(base.cargaKg + 2)
        r.nota = 'Sube 2 kg: la semana pasada fue fácil.'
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
    if (completas && hechas.every((v) => v >= rMax) && rpe <= robj) {
      const ok = { ...base, semanasFallo: 0, semanasSinProgreso: 0, resultado: 'sube' as const }
      if (op.sinSubirCarga) return { ...ok, resultado: 'mantiene', nota: 'Semana previa a la carrera: mantén la carga.' }
      const carga = base.cargaKg
      if (!carga) return { ...ok, objetivo: rMin, nota: 'Llegaste al tope del rango: sube un poco la carga y anótala.' }
      let pct = TREN_INFERIOR.has(e.patron) ? 5 : 2.5
      if (op.conPrecaucion) pct /= 2
      const inc = incrementoCarga(e)
      const nueva = redondearArriba(carga * (1 + pct / 100), inc)
      if (nueva > carga * 1.1) {
        return { ...ok, objetivo: rMax + 1, nota: 'Con este peso el salto de carga es grande: suma 1 repetición.' }
      }
      return { ...ok, objetivo: rMin, cargaKg: kg(nueva), nota: `Sube a ${kg(nueva)} kg y vuelve a ${rMin} repeticiones.` }
    }
    if (completas && hechas.every((v) => v >= rMin) && rpe <= robj + 0.5) {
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
      if (semanasFallo >= 2 && base.cargaKg) {
        r.cargaKg = kg(Math.max(0, redondearAbajo(base.cargaKg * 0.9, incrementoCarga(e))))
        r.semanasFallo = 0
        r.nota = `Dos semanas sin completar: baja a ${r.cargaKg} kg.`
      }
      return r
    }
    return { ...base, resultado: 'mantiene' }
  }

  // §8.3 no cargables
  if (ep.unidad === 'intervalos' || ep.unidad === 'circuito') {
    return { ...base, resultado: 'mantiene' }
  }
  if (completas && hechas.every((v) => v >= ep.objetivo) && rpe <= robj) {
    const paso = ep.unidad === 'reps' || ep.unidad === 'reps_lado' ? 1 : 5
    const tope = Math.floor(rMax * 1.5)
    const objetivo = Math.min(tope, ep.objetivo + paso)
    const listo = objetivo >= tope && !!e.progresaA
    return {
      ...base,
      objetivo,
      semanasSinProgreso: 0,
      listoParaProgresar: listo || base.listoParaProgresar,
      resultado: objetivo > ep.objetivo ? 'sube' : 'mantiene',
      nota: listo ? 'Al empezar el próximo bloque pasa a la versión más difícil.' : undefined,
    }
  }
  const fallo = hechas.some((v) => v < rMin) || !completas
  return { ...base, semanasSinProgreso: fallo ? base.semanasSinProgreso + 1 : 0, resultado: fallo ? 'no_progresa' : 'mantiene' }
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
  const { perfil, foco, ambiente } = entradaMotor(datos)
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
  const filtro = { ambiente, nivel: perfil.nivel, lesiones }

  // Evaluar la progresión de cada ejercicio de la semana pasada.
  const estados = new Map<EjercicioPlan, EstadoProgresion>()
  for (const s of prev.sesiones) {
    const reg = regs.find((r) => r.sesionId === s.id)
    for (const ep of s.ejercicios) {
      const e = ejercicio(ep.ejercicioId)
      const r = reg?.ejercicios.find((x) => x.ejercicioId === ep.ejercicioId && x.espacio === ep.espacio)
      const conPrecaucion = zonasConPrecaucion(e, filtro).length > 0
      estados.set(ep, progresar(ep, prev.tipo === 'descarga' ? undefined : r, e, { conPrecaucion, sinSubirCarga }))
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
    if (semanasCargaPrevias >= SEMANAS_CARGA[perfil.nivel]) {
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
        const destino = ejercicio(ep.ejercicioId).progresaA
        if (ep.listoParaProgresar && destino && esElegible(ejercicio(destino), filtro)) progresiones.set(ep.ejercicioId, destino)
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
        continue
      }
      const ant = buscarAnterior(prev, s.dia, s.plantilla, ep)
      if (!ant) continue
      const est = estados.get(ant.ep)!
      if (plan.tipo === 'repetida') {
        Object.assign(ep, {
          objetivo: ant.ep.objetivo,
          cargaKg: ant.ep.cargaKg,
          semanasFallo: ant.ep.semanasFallo,
          semanasSinProgreso: ant.ep.semanasSinProgreso,
          semanasRpeBajo: ant.ep.semanasRpeBajo,
          listoParaProgresar: ant.ep.listoParaProgresar,
        })
        continue
      }
      if (plan.tipo === 'descarga') {
        ep.objetivo = ant.ep.objetivo
        if (ant.ep.cargaKg) ep.cargaKg = kg(redondearAbajo(ant.ep.cargaKg * 0.9, incrementoCarga(ejercicio(ep.ejercicioId))))
        ep.listoParaProgresar = ant.ep.listoParaProgresar
        ep.nota = ep.cargaKg ? `Descarga: ${ep.cargaKg} kg, sin llegar al fallo.` : 'Descarga: movimiento cómodo, sin llegar al fallo.'
        continue
      }
      ep.objetivo = est.objetivo
      ep.cargaKg = est.cargaKg
      ep.semanasFallo = est.semanasFallo
      ep.semanasSinProgreso = est.semanasSinProgreso
      ep.semanasRpeBajo = est.semanasRpeBajo
      ep.listoParaProgresar = est.listoParaProgresar
      ep.nota = est.nota
    }
  }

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
