/**
 * Test inicial de condición (reglas v2 §11): qué pruebas se proponen según equipo y lesiones,
 * puntajes, nivel sugerido, RM estimado, transferencia y cargas de la primera semana.
 * Todo es cálculo puro: la app sugiere y el piloto confirma.
 */
import {
  CODIGOS_PRUEBA,
  DIAS_SEMANA,
  NOMBRE_ZONA,
  type CodigoPrueba,
  type DatosApp,
  type EjercicioPlan,
  type Equipo,
  type EstadoLesion,
  type Lesion,
  type Nivel,
  type ResultadoPrueba,
  type ResultadoRM,
  type ResultadoTest,
  type Zona,
} from '../domain/types'
import { ejercicio, existeEjercicio, type Ejercicio } from './biblioteca'
import { esElegible, normalizarLesiones, ORDEN_NIVEL } from './elegibilidad'
import { infoCarga, redondearAbajoKit, satisface, topeCarga } from './equipo'
import { desdeIso, diasEntre, lunesDe, sumarDias } from './fechas'

export const TEXTO_SEGURIDAD =
  'Esto no es un test máximo. Para cada prueba, detente 1–2 repeticiones antes de que la técnica se rompa. Si aparece dolor, para y márcalo: esa prueba se omite. Esto no reemplaza la evaluación de un profesional de la salud.'

/** Días mínimos entre dos tests (§11.1). */
export const DIAS_ENTRE_TESTS = 28

type LesionTest = { zona: Zona; estado: EstadoLesion }

// ───────────────────────── Pruebas de peso corporal (§11.2) ─────────────────────────

interface OpcionPrueba {
  ejercicioId: string
  /** Tope de la medición (reps o segundos). */
  tope: number
  /** Tope si hay lesión pasada en una zona de precaución del ejercicio. */
  topePrecaucion?: number
  /** Umbrales [para 1, para 2]. */
  umbrales: [number, number]
  unidad: 'reps' | 'reps_pierna' | 'segundos'
  como: string
}

interface DefPrueba {
  codigo: CodigoPrueba
  nombre: string
  /** Zonas con lesión actual que omiten la prueba (columna «Se omite si»). */
  omiteSiActual: Zona[]
  opciones: OpcionPrueba[]
}

const FLEXIONES: OpcionPrueba = {
  ejercicioId: 'flexiones',
  tope: 50,
  topePrecaucion: 20,
  umbrales: [10, 25],
  unidad: 'reps',
  como: 'Repeticiones seguidas con técnica completa, sin pausas de más de 2 s.',
}
/** Si hace menos de 5 flexiones, cambia a inclinadas: se registra pero puntúa 0. */
export const MIN_FLEXIONES = 5
const FLEXIONES_INCLINADAS: OpcionPrueba = {
  ejercicioId: 'flexiones-inclinadas',
  tope: 50,
  topePrecaucion: 20,
  umbrales: [Infinity, Infinity],
  unidad: 'reps',
  como: 'Manos en un apoyo firme a la altura de la cadera. Repeticiones seguidas con técnica completa.',
}

export const PRUEBAS: readonly DefPrueba[] = [
  { codigo: 'T1', nombre: 'Empuje', omiteSiActual: ['hombro', 'muneca'], opciones: [FLEXIONES] },
  {
    codigo: 'T2',
    nombre: 'Tirón',
    omiteSiActual: ['hombro'],
    opciones: [
      { ejercicioId: 'dominadas', tope: 25, umbrales: [3, 10], unidad: 'reps', como: 'Repeticiones seguidas, desde brazos estirados hasta el mentón sobre la barra.' },
      {
        ejercicioId: 'remo-invertido',
        tope: 25,
        umbrales: [8, 16],
        unidad: 'reps',
        como: 'Barra a la altura de la cadera, pies en el suelo y cuerpo recto. Repeticiones seguidas.',
      },
    ],
  },
  {
    codigo: 'T3',
    nombre: 'Piernas',
    omiteSiActual: [],
    opciones: [
      {
        ejercicioId: 'sentadilla-bulgara-peso-corporal',
        tope: 30,
        umbrales: [10, 20],
        unidad: 'reps_pierna',
        como: 'Bajada en 2 s. Haz las dos piernas y anota la más débil.',
      },
      {
        ejercicioId: 'puente-gluteo-unilateral',
        tope: 40,
        umbrales: [15, 30],
        unidad: 'reps_pierna',
        como: 'Sin peso. Haz las dos piernas y anota la más débil.',
      },
    ],
  },
  {
    codigo: 'T4',
    nombre: 'Core',
    omiteSiActual: ['hombro'],
    opciones: [
      { ejercicioId: 'plancha-frontal', tope: 120, umbrales: [45, 90], unidad: 'segundos', como: 'Segundos hasta que la cadera cae o sube.' },
      { ejercicioId: 'plancha-lateral', tope: 90, umbrales: [30, 60], unidad: 'segundos', como: 'Haz los dos lados y anota el peor. Segundos hasta que la cadera cae.' },
    ],
  },
  {
    codigo: 'T5',
    nombre: 'Agarre',
    omiteSiActual: ['hombro', 'muneca'],
    opciones: [{ ejercicioId: 'colgarse-barra', tope: 120, umbrales: [30, 60], unidad: 'segundos', como: 'Segundos colgado con los hombros activos (sin hundirse).' }],
  },
]

export interface PruebaPropuesta {
  codigo: CodigoPrueba
  nombre: string
  /** null = se omite. */
  opcion: OpcionPrueba | null
  /** Por qué se omite o por qué se eligió la opción 2. */
  motivo?: string
  /** Tope efectivo de la medición. */
  tope: number
  /** Flexiones: opción inclinada si hace menos de 5 (null si no hay apoyo o no es segura). */
  alternativaInclinada: OpcionPrueba | null
  /** Zonas con lesión pasada que piden cuidado en esta prueba. */
  precaucion: Zona[]
}

/** Lesión que impide el ejercicio: contraindicada (cualquier estado) o en precaución y actual (v1 §1.3). */
function bloqueaLesion(e: Ejercicio, lesiones: LesionTest[]): Zona | null {
  for (const l of lesiones) {
    if (e.contraindicaciones.includes(l.zona)) return l.zona
    if (e.precauciones.includes(l.zona) && l.estado === 'actual') return l.zona
  }
  return null
}

const precaucionesDe = (e: Ejercicio, lesiones: LesionTest[]) =>
  lesiones.filter((l) => l.estado === 'pasada' && e.precauciones.includes(l.zona)).map((l) => l.zona)

/** La opción es posible con este kit y estas lesiones (el nivel no limita una prueba). */
function opcionPosible(o: OpcionPrueba, kit: Equipo, lesiones: LesionTest[]): boolean {
  if (!existeEjercicio(o.ejercicioId)) return false
  const e = ejercicio(o.ejercicioId)
  return satisface(e.equipoReq, kit) && !bloqueaLesion(e, lesiones)
}

/**
 * §11.2: prueba de cada grupo según kit y lesiones. Sin opción segura, la prueba se omite.
 * Lesión pasada en precaución → se hace con tope.
 */
export function pruebasPropuestas(kit: Equipo, lesionesPerfil: Pick<Lesion, 'zona' | 'estado'>[]): PruebaPropuesta[] {
  const lesiones = normalizarLesiones(lesionesPerfil)
  const actual = (z: Zona) => lesiones.some((l) => l.zona === z && l.estado === 'actual')
  const algunaRodillaTobillo = lesiones.some((l) => l.zona === 'rodilla' || l.zona === 'tobillo')
  return PRUEBAS.map((p): PruebaPropuesta => {
    const vacia = (motivo: string): PruebaPropuesta => ({ codigo: p.codigo, nombre: p.nombre, opcion: null, motivo, tope: 0, alternativaInclinada: null, precaucion: [] })
    const zonaOmite = p.omiteSiActual.find(actual)
    if (zonaOmite) return vacia(`Se omite por tu lesión actual de ${NOMBRE_ZONA[zonaOmite]}.`)

    let opciones = p.opciones
    let motivo: string | undefined
    // Reglas específicas de la tabla: qué opción va primero.
    if (p.codigo === 'T3' && algunaRodillaTobillo) {
      opciones = p.opciones.slice(1)
      motivo = 'Por tu lesión de rodilla o tobillo, se mide con puente de glúteo a una pierna.'
    }
    if (p.codigo === 'T4' && actual('lumbar')) {
      opciones = p.opciones.slice(1)
      motivo = 'Por tu lesión lumbar actual, se mide con plancha lateral.'
    }
    const elegida = opciones.find((o) => opcionPosible(o, kit, lesiones)) ?? null
    if (!elegida) {
      const sinEquipo = opciones.some((o) => existeEjercicio(o.ejercicioId) && !satisface(ejercicio(o.ejercicioId).equipoReq, kit))
      return vacia(sinEquipo ? 'Se omite: tu equipo no tiene lo necesario para esta prueba.' : 'Se omite: no hay una opción segura con tus lesiones.')
    }
    if (!motivo && elegida !== opciones[0]) motivo = `Con tu equipo y lesiones se mide con ${ejercicio(elegida.ejercicioId).nombre.toLowerCase()}.`
    const e = ejercicio(elegida.ejercicioId)
    const precaucion = precaucionesDe(e, lesiones)
    const tope = precaucion.length && elegida.topePrecaucion ? elegida.topePrecaucion : elegida.tope
    const inclinada = p.codigo === 'T1' && opcionPosible(FLEXIONES_INCLINADAS, kit, lesiones) ? FLEXIONES_INCLINADAS : null
    return { codigo: p.codigo, nombre: p.nombre, opcion: elegida, ...(motivo ? { motivo } : {}), tope, alternativaInclinada: inclinada, precaucion }
  })
}

/** Busca la definición de una opción por id de ejercicio. */
export function opcionDe(codigo: CodigoPrueba, ejercicioId: string): OpcionPrueba | null {
  if (codigo === 'T1' && ejercicioId === FLEXIONES_INCLINADAS.ejercicioId) return FLEXIONES_INCLINADAS
  return PRUEBAS.find((p) => p.codigo === codigo)?.opciones.find((o) => o.ejercicioId === ejercicioId) ?? null
}

/** Puntaje 0 / 1 / 2 de una prueba (§11.2). El valor se limita al tope de la opción. */
export function puntaje(codigo: CodigoPrueba, ejercicioId: string, valor: number): 0 | 1 | 2 {
  const o = opcionDe(codigo, ejercicioId)
  if (!o) return 0
  const v = Math.min(Math.max(0, valor), o.tope)
  if (v >= o.umbrales[1]) return 2
  if (v >= o.umbrales[0]) return 1
  return 0
}

/** Resultado de una prueba hecha (valor limitado al tope). */
export function resultadoPrueba(p: PruebaPropuesta, ejercicioId: string, valor: number): ResultadoPrueba {
  const o = opcionDe(p.codigo, ejercicioId)
  const v = Math.min(Math.max(0, Math.round(valor)), p.tope || o?.tope || valor)
  return { ejercicioId, valor: v, puntaje: puntaje(p.codigo, ejercicioId, v) }
}

const NIVELES: readonly Nivel[] = ['basico', 'intermedio', 'avanzado']

/**
 * §11.2: nivel sugerido = promedio de puntajes (< 0,8 básico · < 1,6 intermedio · si no avanzado).
 * Hacen falta al menos 3 pruebas (si no, null: se mantiene el declarado) y no sube más de un escalón.
 */
export function nivelSugerido(pruebas: Partial<Record<CodigoPrueba, ResultadoPrueba | null>>, declarado: Nivel): Nivel | null {
  const hechas = CODIGOS_PRUEBA.map((c) => pruebas[c]).filter((x): x is ResultadoPrueba => !!x)
  if (hechas.length < 3) return null
  const prom = hechas.reduce((a, x) => a + x.puntaje, 0) / hechas.length
  const nivel: Nivel = prom < 0.8 ? 'basico' : prom < 1.6 ? 'intermedio' : 'avanzado'
  const max = Math.min(ORDEN_NIVEL[declarado] + 1, 2)
  return NIVELES[Math.min(ORDEN_NIVEL[nivel], max)]
}

// ───────────────────────── RM estimado (§11.3) ─────────────────────────

export type GrupoRM = 'piernas' | 'empuje' | 'tiron'
export const NOMBRE_GRUPO_RM: Record<GrupoRM, string> = { piernas: 'Piernas', empuje: 'Empuje', tiron: 'Tirón' }

const LISTAS_RM: Record<GrupoRM, string[]> = {
  piernas: ['sentadilla-trasera-barra', 'sentadilla-goblet', 'prensa-piernas'],
  empuje: ['press-banca-mancuernas', 'press-militar-mancuernas'],
  tiron: ['remo-mancuerna-un-brazo', 'jalon-polea', 'remo-polea-sentado'],
}

export interface PruebaRM {
  grupo: GrupoRM
  ejercicioId: string
  /** RPE objetivo: 8, o 7 con lesión pasada en una zona de precaución. */
  rpeObjetivo: number
  maxIntentos: number
  precaucion: Zona[]
  /** Peso máximo de tu equipo para este ejercicio (Infinity en máquinas). */
  maxKg: number
  pieza: string | null
}

/**
 * §11.3: hasta 3 ejercicios, uno por grupo, el primero elegible (kit, nivel declarado y lesiones).
 * La sentadilla con barra queda solo para intermedio/avanzado con rack (lo dice su nivel y su equipo).
 */
export function pruebasRM(kit: Equipo, lesionesPerfil: Pick<Lesion, 'zona' | 'estado'>[], nivel: Nivel, edad?: number): PruebaRM[] {
  const lesiones = normalizarLesiones(lesionesPerfil)
  const out: PruebaRM[] = []
  for (const grupo of Object.keys(LISTAS_RM) as GrupoRM[]) {
    const id = LISTAS_RM[grupo].find((x) => existeEjercicio(x) && esElegible(ejercicio(x), { kit, nivel, lesiones }) && infoCarga(ejercicio(x), kit))
    if (!id) continue
    const e = ejercicio(id)
    const precaucion = precaucionesDe(e, lesiones)
    const info = infoCarga(e, kit)
    out.push({
      grupo,
      ejercicioId: id,
      rpeObjetivo: precaucion.length ? 7 : 8,
      maxIntentos: (edad ?? 0) >= 50 ? 2 : 3,
      precaucion,
      maxKg: info?.max ?? Infinity,
      pieza: info?.pieza ?? null,
    })
  }
  return out
}

const r1 = (n: number) => Math.round(n * 10) / 10

/** Epley con repeticiones en reserva: RM_est = carga × (1 + (reps + RIR) / 30), RIR = 10 − RPE. */
export function rmEstimado(cargaKg: number, reps: number, rpe: number): number {
  const rir = Math.max(0, 10 - rpe)
  return r1(cargaKg * (1 + (reps + rir) / 30))
}

export interface Intento {
  cargaKg: number
  reps: number
  rpe: number
}

/**
 * §11.3 punto 3: se queda el intento válido con más carga. Válido = entre 3 y 10 repeticiones;
 * si ninguno lo es (el equipo no alcanza o la carga fue muy alta), el de más carga con al menos 1 rep.
 */
export function mejorIntento(intentos: Intento[]): ResultadoRM | null {
  const hechos = intentos.filter((i) => i.cargaKg >= 0 && i.reps >= 1 && Number.isFinite(i.cargaKg) && Number.isFinite(i.reps))
  if (!hechos.length) return null
  const enRango = hechos.filter((i) => i.reps >= 3 && i.reps <= 10)
  const lista = enRango.length ? enRango : hechos
  const mejor = lista.reduce((a, b) => (b.cargaKg > a.cargaKg || (b.cargaKg === a.cargaKg && b.reps > a.reps) ? b : a))
  return { ...mejor, rmEstKg: rmEstimado(mejor.cargaKg, mejor.reps, mejor.rpe) }
}

/** Qué hacer después de un intento (§11.3 punto 3). */
export function consejoIntento(i: Intento, maxKg: number): string {
  if (i.reps > 10) return i.cargaKg >= maxKg ? 'Ya estás en el peso máximo de tu equipo: se registra así.' : 'Hiciste más de 10: sube la carga y repite tras 3 min.'
  if (i.reps < 3) return 'Hiciste menos de 3: baja la carga y repite tras 3 min.'
  return 'Intento válido. Puedes probar una carga un poco mayor o terminar esta prueba.'
}

// ───────────────────────── Transferencia y cargas (§11.4–§11.5) ─────────────────────────

const TRANSFERENCIA: [string, string, number][] = [
  ['sentadilla-trasera-barra', 'peso-muerto-rumano-barra', 0.8],
  ['sentadilla-trasera-barra', 'hip-thrust-barra', 1.0],
  ['sentadilla-trasera-barra', 'sentadilla-goblet', 0.4],
  ['sentadilla-trasera-barra', 'sentadilla-bulgara-mancuernas', 0.18],
  ['sentadilla-trasera-barra', 'peso-muerto-rumano-mancuernas', 0.3],
  ['sentadilla-goblet', 'sentadilla-bulgara-mancuernas', 0.4],
  ['sentadilla-goblet', 'peso-muerto-rumano-mancuernas', 0.6],
  ['sentadilla-goblet', 'step-up-cajon', 0.3],
  ['sentadilla-goblet', 'peso-muerto-unilateral-kb', 0.5],
  ['press-banca-mancuernas', 'press-militar-mancuernas', 0.6],
  ['remo-mancuerna-un-brazo', 'curl-martillo', 0.35],
  ['remo-mancuerna-un-brazo', 'paseo-maleta', 1.0],
  ['remo-mancuerna-un-brazo', 'paseo-granjero', 1.0],
  ['jalon-polea', 'remo-polea-sentado', 0.9],
]

/**
 * §11.5: RM de los ejercicios probados más los transferidos. Lo medido gana sobre lo transferido;
 * si un ejercicio hereda de dos pruebas, se usa el menor.
 */
export function rmConTransferencia(rm: Record<string, { rmEstKg: number }>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [desde, hacia, f] of TRANSFERENCIA) {
    const base = rm[desde]?.rmEstKg
    if (base === undefined || rm[hacia] || !existeEjercicio(hacia)) continue
    const v = r1(base * f)
    out[hacia] = out[hacia] === undefined ? v : Math.min(out[hacia], v)
  }
  for (const [id, r] of Object.entries(rm)) out[id] = r.rmEstKg
  return out
}

/** Unidades donde la fórmula por repeticiones tiene sentido (paseos en metros → carga exploratoria). */
const UNIDADES_CON_RM = new Set(['reps', 'reps_lado'])

/**
 * §11.4: carga de la primera semana = RM / (1 + (rMax + RIRobj) / 30) × 0,95, con RIRobj = 10 − rpeMax,
 * redondeada hacia abajo al peso disponible y con el tope del equipo (§1.4). null si no aplica.
 */
export function cargaInicial(
  rmKg: number,
  ep: Pick<EjercicioPlan, 'ejercicioId' | 'unidad' | 'rangoMax' | 'rpeMax' | 'cargable'>,
  kit: Equipo,
  /** Reglas v3 §2.4: 0,90 (retoma) o 1,00 (entrenado) con cargas declaradas. */
  factor = 0.95,
): number | null {
  if (!ep.cargable || !UNIDADES_CON_RM.has(ep.unidad) || !(rmKg > 0)) return null
  const e = ejercicio(ep.ejercicioId)
  const info = infoCarga(e, kit)
  if (!info) return null
  const rir = Math.max(0, 10 - ep.rpeMax)
  const bruta = (rmKg / (1 + (ep.rangoMax + rir) / 30)) * factor
  // 1e-6: que 28 × (4/3) / (4/3) no quede en 27,999… por el redondeo binario.
  const abajo = redondearAbajoKit(bruta + 1e-6, info, info.paso)
  // Con lista de pesos, si ni la más liviana alcanza a quedar por debajo, no se sugiere (nunca redondear hacia arriba).
  if (abajo > bruta + 1e-6) return null
  const { cargaKg } = topeCarga(abajo, info, info.paso)
  const min = e.carga?.minKg ?? 0
  if (cargaKg <= 0 || cargaKg < min) return null
  return cargaKg
}

/** RM vigentes por ejercicio: los aplicados en los tests, el más nuevo gana. */
export function rmVigentes(tests: readonly ResultadoTest[] | undefined): Record<string, number> {
  const out: Record<string, number> = {}
  for (const t of tests ?? []) if (t.rmAplicado) Object.assign(out, t.rmAplicado)
  return out
}

/** Último test con cargas aplicadas. */
export function ultimoAplicado(tests: readonly ResultadoTest[] | undefined): ResultadoTest | undefined {
  return [...(tests ?? [])].reverse().find((t) => t.rmAplicado && t.aplicadoEn)
}

/** Pone la carga del test a los ejercicios cargables sin carga (o a todos con `forzar`). Devuelve cuántos cambió. */
export function aplicarCargasTest(ejercicios: EjercicioPlan[], rm: Record<string, number>, kit: Equipo, forzar = false): number {
  let n = 0
  for (const ep of ejercicios) {
    if (!forzar && ep.cargaKg) continue
    const r = rm[ep.ejercicioId]
    if (r === undefined) continue
    const c = cargaInicial(r, ep, kit)
    if (c === null) continue
    ep.cargaKg = c
    ep.nota = `Carga calculada con tu test de condición (${c} kg).`
    if (forzar) {
      ep.tope = undefined
      ep.tempo = undefined
      ep.semanasFallo = 0
      ep.semanasSinProgreso = 0
      ep.semanasRpeBajo = 0
    }
    n++
  }
  return n
}

// ───────────────────────── Cuándo hacerlo (§11.1) ─────────────────────────

/** Avisos de calendario para hacer el test hoy: bici fuerte hoy o mañana, semana de carrera, < 4 semanas del último. */
export function avisosCalendario(d: Pick<DatosApp, 'disponibilidad' | 'foco' | 'tests'>, hoyIso: string): string[] {
  const out: string[] = []
  const lunes = lunesDe(desdeIso(hoyIso))
  const idx = diasEntre(lunes, hoyIso)
  const hoy = DIAS_SEMANA[idx]
  const manana = DIAS_SEMANA[(idx + 1) % 7]
  const fuertes = (d.disponibilidad?.diasBici ?? []).filter((b) => b.tipo === 'fuerte').map((b) => b.dia)
  if (fuertes.includes(hoy)) out.push('Hoy tienes bici fuerte: mejor haz el test otro día.')
  else if (fuertes.includes(manana)) out.push('Mañana tienes bici fuerte: mejor no hagas el test hoy.')
  const carrera = d.foco?.fechaCarrera
  if (carrera && carrera >= lunes && carrera < sumarDias(lunes, 7)) out.push('Es semana de carrera: deja el test para después.')
  const ultimo = d.tests?.at(-1)
  if (ultimo) {
    const dias = diasEntre(ultimo.fecha.slice(0, 10), hoyIso)
    if (dias >= 0 && dias < DIAS_ENTRE_TESTS)
      out.push(`Tu último test fue hace ${dias} día${dias === 1 ? '' : 's'}: conviene dejar al menos 4 semanas entre tests.`)
  }
  return out
}

/** true si conviene ofrecer el test en Inicio: nunca hecho, o pasaron 4 semanas o más desde el último. */
export function convieneTest(tests: readonly ResultadoTest[] | undefined, hoyIso: string): boolean {
  const u = tests?.at(-1)
  if (!u) return true
  return diasEntre(u.fecha.slice(0, 10), hoyIso) >= DIAS_ENTRE_TESTS
}

// ───────────────────────── Guardar ─────────────────────────

export interface Confirmacion {
  /** Nivel que el piloto eligió usar (undefined = no cambia). */
  nivel?: Nivel
  /** Aplicar cargas iniciales con los RM del test. */
  aplicarCargas: boolean
}

/**
 * Guarda el test en el historial y aplica lo que el piloto confirmó: nivel del perfil
 * (desde el plan siguiente) y RM para las cargas. El dolor marcado queda como lesión actual,
 * igual que en el registro de una sesión.
 */
export function guardarTest(datos: DatosApp, t: ResultadoTest, c: Confirmacion, ahora: Date = new Date()): DatosApp {
  const r: ResultadoTest = { ...t }
  delete r.rmAplicado
  delete r.aplicadoEn
  delete r.nivelConfirmado
  const rmT = rmConTransferencia(t.rm)
  if (c.nivel) r.nivelConfirmado = c.nivel
  if (c.aplicarCargas && Object.keys(rmT).length) r.rmAplicado = rmT
  if (r.nivelConfirmado || r.rmAplicado) r.aplicadoEn = ahora.toISOString()

  const lesiones = [...datos.salud.lesiones]
  for (const z of t.dolor ?? []) {
    const k = lesiones.findIndex((l) => l.zona === z)
    if (k >= 0) {
      if (lesiones[k].estado !== 'actual') lesiones[k] = { ...lesiones[k], estado: 'actual' }
    } else {
      lesiones.push({ id: `dolor-${z}-${t.fecha}`, zona: z, estado: 'actual', lado: 'no_aplica', descripcion: `Dolor en el test del ${t.fecha}`, porDolorRegistrado: true })
    }
  }
  const perfil = datos.perfil && c.nivel ? { ...datos.perfil, nivel: c.nivel } : datos.perfil
  return { ...datos, perfil, salud: { ...datos.salud, lesiones }, tests: [...(datos.tests ?? []), r] }
}

