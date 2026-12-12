/**
 * Reglas v3 §1 (APP-8): lesiones por grado, semáforo del dolor, reevaluación semanal y alta asistida.
 * La app no diagnostica: el piloto elige el tipo y marca su dolor; con eso el motor solo decide
 * cuánto cargar la zona. Referencia en Python: tools/simular.py (`grado`, `eleg_v3`, `limites_v3`).
 */
import {
  NOMBRE_ZONA,
  type ColorDolor,
  type EjercicioPlan,
  type EjercicioRegistrado,
  type EstadoLesion,
  type EvaluacionLesion,
  type Grado,
  type Lesion,
  type PlanSemanal,
  type RegistroSesion,
  type TipoLesion,
  type Zona,
} from '../domain/types'
import { diasEntre } from './fechas'

export const CIRUGIA: ReadonlySet<TipoLesion> = new Set(['postoperatorio', 'fractura', 'luxacion'])
export const AGUDAS: ReadonlySet<TipoLesion> = new Set(['esguince', 'desgarro', 'contusion'])

/** Lo mínimo que necesita el cálculo del grado (las lesiones de v2 traen solo zona y estado). */
export type LesionEntrada = Pick<Lesion, 'zona' | 'estado'> & Partial<Lesion>

/** Lesión lista para el motor: una por zona, con el grado de la semana. */
export interface LesionMotor {
  zona: Zona
  /** `actual` para cualquier grado distinto de G0 (así las reglas de v2 que miran «actual» siguen igual). */
  estado: EstadoLesion
  grado: Grado
  tipo?: TipoLesion
  dolorMovimiento?: number
  planKinesiologo?: boolean
  faseReadaptacion?: 1 | 2 | 3
  semanasVerdes?: number
  /** Cirugía, fractura o luxación con alta de hace menos de 6 meses (§2.6). */
  cirugiaReciente?: boolean
}

/** Orden de restricción para unir lesiones de la misma zona (gana la más restrictiva). */
const RESTRICCION: Record<Grado, number> = { G0: 0, G1: 1, G2: 2, SC: 3, G3: 4 }
/** Nivel numérico de los grados calificados. */
const NIVEL: Record<Exclude<Grado, 'SC'>, number> = { G0: 0, G1: 1, G2: 2, G3: 3 }
const DE_NIVEL: Exclude<Grado, 'SC'>[] = ['G0', 'G1', 'G2', 'G3']

/** SC, G2 y G3 sacan los ejercicios con la zona en precauciones (§1.3). */
export const excluyePrecaucion = (g: Grado) => g === 'SC' || g === 'G2' || g === 'G3'

export const NOMBRE_GRADO: Record<Grado, string> = {
  G0: 'Zona a proteger',
  G1: 'Leve',
  G2: 'Moderada',
  G3: 'Alta o aguda',
  SC: 'Sin calificar',
}

export const ESCALA_DOLOR =
  '0 = nada · 1–3 = molestia que no cambia cómo te mueves · 4–5 = dolor que te hace cuidar el movimiento · 6–10 = dolor fuerte.'

/** Señales de alarma (§1.1), con las propias de lumbar y cuello. */
export function alarmasDe(zona: Zona): string[] {
  const base = [
    'Hinchazón grande o que aumenta',
    'La articulación se sale, falla o se traba',
    'Hormigueo, adormecimiento o pérdida de fuerza',
    'No puedes apoyar o usar la zona',
    'Dolor que te despierta de noche',
  ]
  if (zona === 'lumbar') base.push('Dolor que baja por la pierna más abajo de la rodilla')
  if (zona === 'cuello') base.push('Mareo o dolor que baja por el brazo')
  return base
}

const diasDesde = (l: LesionEntrada, hoy: string) => (l.inicio ? Math.max(0, diasEntre(l.inicio, hoy)) : 0)

/** §1.2: grado calculado con los datos de la lesión (sin semáforo ni piso). */
export function gradoCalculado(l: LesionEntrada, hoy: string): Grado {
  if (l.estado === 'pasada') return 'G0'
  if (!l.tipo || l.dolorReposo === undefined || l.dolorMovimiento === undefined) return 'SC'
  const rep = l.dolorReposo
  const mov = l.dolorMovimiento
  const dias = diasDesde(l, hoy)
  if (rep >= 3 || mov >= 6 || l.alarma || (CIRUGIA.has(l.tipo) && !l.altaProfesional) || (AGUDAS.has(l.tipo) && dias < 14)) return 'G3'
  if (rep >= 1 || mov >= 4 || l.tipo === 'otro' || (AGUDAS.has(l.tipo) && dias < 42) || (CIRUGIA.has(l.tipo) && dias < 84)) return 'G2'
  return 'G1'
}

/** Grado efectivo de la semana: el mayor entre el calculado, el forzado por el semáforo y el piso de mejoría. */
export function gradoDe(l: LesionEntrada, hoy: string): Grado {
  const calc = gradoCalculado(l, hoy)
  let g = calc
  if (l.gradoPiso && calc !== 'SC' && l.estado !== 'pasada' && NIVEL[l.gradoPiso] > NIVEL[calc as Exclude<Grado, 'SC'>]) g = l.gradoPiso
  if (l.gradoForzado) {
    if (l.gradoForzado === 'G3') g = 'G3'
    else if (g !== 'SC' && g !== 'G3' && NIVEL[g] < 2) g = 'G2'
  }
  return g
}

export const faseInicial = (g: Grado): 1 | 2 | undefined => (g === 'G2' ? 1 : g === 'G1' ? 2 : undefined)

/** Une lesiones repetidas quedándose con la más restrictiva y calcula el grado de la semana. */
export function lesionesMotor(lesiones: readonly LesionEntrada[], hoy: string): LesionMotor[] {
  const m = new Map<Zona, LesionMotor>()
  for (const l of lesiones) {
    const grado = gradoDe(l, hoy)
    const lm: LesionMotor = {
      zona: l.zona,
      estado: grado === 'G0' ? 'pasada' : 'actual',
      grado,
      ...(l.tipo ? { tipo: l.tipo } : {}),
      ...(l.dolorMovimiento !== undefined ? { dolorMovimiento: l.dolorMovimiento } : {}),
      ...(l.planKinesiologo ? { planKinesiologo: true } : {}),
      ...(l.faseReadaptacion ? { faseReadaptacion: l.faseReadaptacion } : {}),
      ...(l.semanasVerdes ? { semanasVerdes: l.semanasVerdes } : {}),
      ...(l.tipo && CIRUGIA.has(l.tipo) && l.altaProfesional && l.inicio && diasEntre(l.inicio, hoy) < 183 ? { cirugiaReciente: true } : {}),
    }
    const prev = m.get(l.zona)
    if (!prev || RESTRICCION[grado] > RESTRICCION[prev.grado]) m.set(l.zona, lm)
  }
  return [...m.values()]
}

// ───────────────────────── Textos fijos (§1.9) ─────────────────────────

const z = (zona: Zona) => NOMBRE_ZONA[zona]

export const TEXTO_GRADO: Record<Grado, (zona: Zona) => string | null> = {
  G0: () => null,
  G1: (zona) =>
    `Entrenas tu ${z(zona)} con límites y sumamos ejercicios de readaptación. Detente si el dolor pasa de 3/10. Esto no reemplaza la evaluación de un profesional de la salud.`,
  G2: (zona) =>
    `Sacamos los ejercicios que cargan tu ${z(zona)} y sumamos readaptación suave. Si en 2 semanas no mejora, o empeora, consulta a un kinesiólogo.`,
  G3: (zona) =>
    `Por lo que marcaste, sacamos del plan todo lo que carga tu ${z(zona)}. Te recomendamos consultar a un kinesiólogo o médico antes de volver a entrenarla. El resto del cuerpo sigue entrenando.`,
  SC: (zona) =>
    `Califica tu lesión de ${z(zona)} (tipo y dolor) para que ajustemos el plan. Mientras tanto la cuidamos sacando los ejercicios que la cargan.`,
}
export const TEXTO_ALARMA = 'Con estos síntomas, consulta pronto a un médico o kinesiólogo.'
export const TEXTO_SIN_ALTA = 'Esta zona vuelve al plan cuando un profesional te dé el alta para entrenarla.'
export const textoSinMejoria = (zona: Zona) => `Tu ${z(zona)} no mejora como esperábamos. Te recomendamos consultar a un kinesiólogo.`
export const TEXTO_BLOQUE_READAPTACION =
  'Ejercicios generales de readaptación. Si tienes un plan de tu kinesiólogo, sigue el suyo y desactiva estos en la lesión.'
export const TEXTO_RANGO = 'Usa solo el rango de movimiento sin dolor. Detente si pasa de 3/10.'
export const TEXTO_MEJORIA = 'Si un profesional te autorizó, puedes volver a entrenar esta zona de a poco.'

/** Sin mejoría (§1.8): G2 tres semanas seguidas o G1 ocho semanas sin llegar al alta. */
export function sinMejoria(l: LesionEntrada, hoy: string): boolean {
  const g = gradoDe(l, hoy)
  const n = l.semanasEnGrado ?? 0
  return (g === 'G2' && n >= 3) || (g === 'G1' && n >= 8)
}

/** Avisos de una lesión para el plan (§1.9), en orden. */
export function avisosLesion(l: LesionEntrada, hoy: string): string[] {
  const g = gradoDe(l, hoy)
  const out: string[] = []
  const t = TEXTO_GRADO[g](l.zona)
  if (t) out.push(t)
  if (g === 'G3' && l.alarma) out.push(TEXTO_ALARMA)
  if (l.tipo && CIRUGIA.has(l.tipo) && !l.altaProfesional && l.estado === 'actual') out.push(TEXTO_SIN_ALTA)
  if (sinMejoria(l, hoy)) out.push(textoSinMejoria(l.zona))
  return out
}

// ───────────────────────── Semáforo del dolor (§1.7) ─────────────────────────

const PESO: Record<ColorDolor, number> = { verde: 0, amarillo: 1, rojo: 2 }

export function peorColor(colores: readonly (ColorDolor | null | undefined)[]): ColorDolor | null {
  let peor: ColorDolor | null = null
  for (const c of colores) if (c && (!peor || PESO[c] > PESO[peor])) peor = c
  return peor
}

/** Color durante el ejercicio. */
export function colorDurante(valor: number, paro = false): ColorDolor {
  if (paro || valor >= 6) return 'rojo'
  if (valor >= 4) return 'amarillo'
  return 'verde'
}

/** Color del control del día siguiente, comparado con la base (= dolor al moverse de la última evaluación). */
export function colorDiaSiguiente(valor: number, base: number, reposo?: number): ColorDolor {
  if (valor >= base + 3 || (reposo ?? 0) >= 3) return 'rojo'
  if (valor >= base + 2 || (reposo ?? 0) >= 1) return 'amarillo'
  return 'verde'
}

/** Zona por la que el semáforo sigue un ejercicio del plan (readaptación, con límites o con precaución). */
export function zonaSemaforo(ep: Pick<EjercicioPlan, 'readaptacion' | 'limites'>): Zona | undefined {
  return ep.readaptacion?.zona ?? ep.limites?.[0]?.zona
}

/** Color de un ejercicio registrado (null si no hay dato de dolor). */
export function colorEjercicio(r: EjercicioRegistrado): ColorDolor | null {
  if (r.paroPorDolor) return 'rojo'
  if (r.dolorValor === undefined) return null
  return colorDurante(r.dolorValor)
}

/** Color de una sesión para una zona: el peor de sus ejercicios de esa zona y del control del día siguiente. */
export function colorSesion(plan: PlanSemanal, reg: RegistroSesion, zona: Zona): ColorDolor | null {
  const s = plan.sesiones.find((x) => x.id === reg.sesionId)
  const colores: (ColorDolor | null)[] = []
  for (const r of reg.ejercicios) {
    const ep = s?.ejercicios.find((x) => x.ejercicioId === r.ejercicioId && x.espacio === r.espacio)
    const zr = r.dolorZona ?? (ep ? zonaSemaforo(ep) : undefined)
    if (zr === zona) colores.push(colorEjercicio(r))
    // Un dolor de zona viejo (v6) cuenta como rojo de esa sesión (reglas v3 §4.3).
    else if (r.dolor === zona && r.dolorValor === undefined) colores.push('rojo')
  }
  for (const c of reg.controlDolor ?? []) if (c.zona === zona) colores.push(c.color)
  return peorColor(colores)
}

/** Color de la semana para una zona: el peor de sus sesiones (null si no hubo datos). */
export function colorSemana(plan: PlanSemanal, regs: readonly RegistroSesion[], zona: Zona): ColorDolor | null {
  return peorColor(regs.map((r) => colorSesion(plan, r, zona)))
}

/** Sesiones de la semana con readaptación registrada de esa zona (para contar una semana verde, §1.6.5). */
export function sesionesConReadaptacion(plan: PlanSemanal, regs: readonly RegistroSesion[], zona: Zona): number {
  return regs.filter((r) => {
    const s = plan.sesiones.find((x) => x.id === r.sesionId)
    return r.ejercicios.some(
      (e) => e.valores.length > 0 && s?.ejercicios.some((ep) => ep.espacio === e.espacio && ep.readaptacion?.zona === zona),
    )
  }).length
}

/**
 * Sesión roja en una zona con lesión: `gradoForzado` = grado + 1 (mínimo G2) hasta una semana entera
 * verde; 2 rojos en 14 días → G3 (§1.7).
 */
export function registrarRojo(l: Lesion, fecha: string, hoy: string = fecha): Lesion {
  const rojos = [...new Set([...(l.rojos ?? []), fecha])].sort()
  const recientes = rojos.filter((f) => Math.abs(diasEntre(f, fecha)) < 14)
  if (recientes.length >= 2) return { ...l, rojos, gradoForzado: 'G3' }
  const g = gradoDe({ ...l, gradoForzado: undefined }, hoy)
  const forzado: 'G2' | 'G3' = g === 'G2' || g === 'G3' ? 'G3' : 'G2'
  return { ...l, rojos, gradoForzado: l.gradoForzado === 'G3' ? 'G3' : forzado }
}

// ───────────────────────── Reevaluación, mejoría y alta (§1.8) ─────────────────────────

/** Días desde la última evaluación (o desde que se cargó la lesión). */
export function ultimaEvaluacion(l: Lesion): EvaluacionLesion | undefined {
  return l.evaluaciones?.at(-1)
}

/** La lesión actual calificada pide su reevaluación semanal. */
export function pideReevaluacion(l: Lesion, hoy: string): boolean {
  if (l.estado !== 'actual' || !l.tipo || l.dolorMovimiento === undefined) return false
  const u = ultimaEvaluacion(l)
  return !u || diasEntre(u.fecha, hoy) >= 7
}

/**
 * Guarda una evaluación (al calificar o en la reevaluación semanal) y recalcula el grado.
 * Mejoría: baja como máximo un nivel por semana. Empeora: se aplica enseguida.
 */
export function reevaluar(l: Lesion, ev: Omit<EvaluacionLesion, 'fecha'>, hoy: string): Lesion {
  const antes = l.tipo && l.dolorMovimiento !== undefined ? gradoDe(l, hoy) : 'SC'
  const n: Lesion = { ...l, dolorReposo: ev.reposo, dolorMovimiento: ev.movimiento, alarma: ev.alarma, gradoPiso: undefined }
  const evals = (l.evaluaciones ?? []).filter((x) => x.fecha !== hoy)
  n.evaluaciones = [...evals, { fecha: hoy, ...ev }]
  const calc = gradoCalculado(n, hoy)
  if (antes !== 'SC' && calc !== 'SC' && NIVEL[calc] < NIVEL[antes] - 1) n.gradoPiso = DE_NIVEL[NIVEL[antes] - 1] as 'G1' | 'G2'
  const ahora = gradoDe(n, hoy)
  n.semanasEnGrado = ahora === antes && evals.length ? (l.semanasEnGrado ?? 1) + 1 : 1
  const inicial = faseInicial(ahora)
  if (!n.faseReadaptacion && inicial) n.faseReadaptacion = inicial
  if (ahora === 'G2' && (n.faseReadaptacion ?? 1) > 2) n.faseReadaptacion = 2
  return n
}

/** Se ofrece el alta: 0/0 en 2 reevaluaciones seguidas y fase 3 terminada (o plan del kinesiólogo). */
export function ofreceAlta(l: Lesion): boolean {
  if (l.estado !== 'actual') return false
  const ult = (l.evaluaciones ?? []).slice(-2)
  if (ult.length < 2 || ult.some((e) => e.reposo !== 0 || e.movimiento !== 0 || e.alarma)) return false
  return !!l.planKinesiologo || (l.faseReadaptacion === 3 && (l.semanasVerdes ?? 0) >= 2)
}

/** El piloto acepta el alta: la lesión pasa a «pasada» (G0). Nunca se cambia sola. */
export function darAlta(l: Lesion): Lesion {
  return { ...l, estado: 'pasada', gradoForzado: undefined, gradoPiso: undefined, porDolorRegistrado: false }
}
