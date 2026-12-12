/**
 * Cambios a mano en la semana en curso (APP-5): agregar, quitar, restaurar y fijar ejercicios,
 * y reiniciar la semana. Cada cambio se aplica al plan actual y se guarda en `personalizacion`
 * para que el motor lo respete en las semanas siguientes.
 */
import {
  ESPACIO_AGREGADO,
  personalizacionVacia,
  type CambioSesion,
  type DatosApp,
  type Personalizacion,
  type PlanSemanal,
  type SesionPlan,
} from '../domain/types'
import { EJERCICIOS, ejercicio, PLANTILLAS, type Ejercicio } from './biblioteca'
import { esElegible, type ContextoFiltro } from './elegibilidad'
import {
  cambiarEjercicio,
  cambiosDeSesion,
  claveSesion,
  entradaMotor,
  ErrorPlan,
  espacioAgregado,
  generarPlan,
  prescribirEn,
  enfasisDe,
} from './generar'
import { siguienteSemana } from './progresion'

function filtroDe(datos: DatosApp): ContextoFiltro {
  const { perfil, kit, lesiones } = entradaMotor(datos)
  return { kit, nivel: perfil.nivel, lesiones }
}

/** Plan editable: el último, si no está cerrado. */
function planActual(datos: DatosApp): PlanSemanal {
  const plan = datos.planes.at(-1)
  if (!plan || plan.cerrada) throw new ErrorPlan('No hay una semana en curso para editar.')
  return plan
}

function sesionDe(plan: PlanSemanal, sesionId: string): SesionPlan {
  const s = plan.sesiones.find((x) => x.id === sesionId)
  if (!s) throw new ErrorPlan('No se encontró la sesión.')
  return s
}

const mismo = (a: CambioSesion, b: Pick<CambioSesion, 'sesion' | 'espacio'>) => a.sesion === b.sesion && a.espacio === b.espacio
const sin = (l: CambioSesion[], c: Pick<CambioSesion, 'sesion' | 'espacio'>) => l.filter((x) => !mismo(x, c))
const pers = (d: DatosApp): Personalizacion => d.personalizacion ?? personalizacionVacia()

function conSesion(datos: DatosApp, plan: PlanSemanal, sesion: SesionPlan, p: Personalizacion): DatosApp {
  const nuevoPlan = { ...plan, sesiones: plan.sesiones.map((s) => (s.id === sesion.id ? sesion : s)) }
  return { ...datos, planes: [...datos.planes.slice(0, -1), nuevoPlan], personalizacion: p }
}

/** Orden de los ejercicios: espacios de la plantilla primero, luego los agregados. */
const ordenar = (l: SesionPlan['ejercicios']) => [...l].sort((a, b) => a.espacio - b.espacio)

/**
 * Ejercicios de la biblioteca que se pueden agregar a una sesión: aptos para el lugar,
 * el nivel y las lesiones actuales, y que no estén ya en la sesión ni quitados de ella.
 */
export function ejerciciosParaAgregar(datos: DatosApp, sesion: SesionPlan): Ejercicio[] {
  const filtro = filtroDe(datos)
  const enSesion = new Set(sesion.ejercicios.map((e) => e.ejercicioId))
  const quitados = new Set(cambiosDeSesion(pers(datos), claveSesion(sesion)).quitados.map((c) => c.ejercicioId))
  return EJERCICIOS.filter((e) => esElegible(e, filtro) && !enSesion.has(e.id) && !quitados.has(e.id)).sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es'),
  )
}

/** Agrega un ejercicio a la sesión; se mantiene en las semanas siguientes y progresa según su tipo. */
export function agregarEjercicio(datos: DatosApp, sesionId: string, ejercicioId: string): DatosApp {
  const plan = planActual(datos)
  const s = sesionDe(plan, sesionId)
  const e = ejercicio(ejercicioId)
  if (!esElegible(e, filtroDe(datos))) throw new ErrorPlan(`${e.nombre} no es apto para tu lugar, nivel o lesiones actuales.`)
  if (s.ejercicios.some((x) => x.ejercicioId === e.id)) throw new ErrorPlan(`${e.nombre} ya está en esta sesión.`)
  const clave = claveSesion(s)
  const p = pers(datos)
  if (p.quitados.some((c) => c.sesion === clave && c.ejercicioId === e.id)) {
    throw new ErrorPlan(`Quitaste ${e.nombre} de esta sesión: usa «Restaurar» para volver a ponerlo.`)
  }
  const usados = [...p.agregados.filter((c) => c.sesion === clave).map((c) => c.espacio), ...s.ejercicios.map((x) => x.espacio)]
  const espacio = Math.max(ESPACIO_AGREGADO - 1, ...usados) + 1
  const { perfil } = entradaMotor(datos)
  const ep = prescribirEn(e, espacioAgregado(e), espacio, s.plantilla, filtroDe(datos), perfil, plan.tipo, enfasisDe(datos))
  return conSesion(datos, plan, { ...s, ejercicios: [...s.ejercicios, ep] }, {
    ...p,
    agregados: [...p.agregados, { sesion: clave, espacio, ejercicioId: e.id }],
  })
}

/**
 * Quita un ejercicio de la sesión. Si era agregado a mano, se olvida; si venía del plan,
 * su espacio queda vacío en las semanas siguientes hasta que se restaure.
 */
export function quitarEjercicio(datos: DatosApp, sesionId: string, espacio: number): DatosApp {
  const plan = planActual(datos)
  const s = sesionDe(plan, sesionId)
  const ep = s.ejercicios.find((x) => x.espacio === espacio)
  if (!ep) throw new ErrorPlan('Ese ejercicio ya no está en la sesión.')
  const c = { sesion: claveSesion(s), espacio, ejercicioId: ep.ejercicioId }
  const p = pers(datos)
  const esAgregado = p.agregados.some((x) => mismo(x, c))
  const nueva: Personalizacion = {
    fijados: sin(p.fijados, c),
    agregados: sin(p.agregados, c),
    quitados: esAgregado ? p.quitados : [...sin(p.quitados, c), c],
  }
  return conSesion(datos, plan, { ...s, ejercicios: s.ejercicios.filter((x) => x.espacio !== espacio) }, nueva)
}

/** Ejercicios quitados a mano de una sesión (para ofrecer «Restaurar»). */
export function quitadosDeSesion(datos: DatosApp, sesion: SesionPlan): CambioSesion[] {
  return cambiosDeSesion(pers(datos), claveSesion(sesion)).quitados
}

/** Vuelve a poner un ejercicio quitado en su espacio (desde esta semana). */
export function restaurarEjercicio(datos: DatosApp, sesionId: string, espacio: number): DatosApp {
  const plan = planActual(datos)
  const s = sesionDe(plan, sesionId)
  const clave = claveSesion(s)
  const p = pers(datos)
  const q = p.quitados.find((x) => mismo(x, { sesion: clave, espacio }))
  if (!q) throw new ErrorPlan('No hay nada que restaurar en ese espacio.')
  const nueva = { ...p, quitados: sin(p.quitados, q) }
  const filtro = filtroDe(datos)
  const e = ejercicio(q.ejercicioId)
  const esp = PLANTILLAS[s.plantilla][espacio]
  const ocupado = s.ejercicios.some((x) => x.ejercicioId === e.id || x.espacio === espacio)
  if (!esp || ocupado || !esElegible(e, filtro)) {
    // Ya no entra esta semana (lesión nueva o el ejercicio se agregó en otro lado): solo se olvida el quitado.
    return { ...datos, personalizacion: nueva }
  }
  const { perfil } = entradaMotor(datos)
  const ep = prescribirEn(e, esp, espacio, s.plantilla, filtro, perfil, plan.tipo, enfasisDe(datos))
  return conSesion(datos, plan, { ...s, ejercicios: ordenar([...s.ejercicios, ep]) }, nueva)
}

export function estaFijado(datos: DatosApp, sesion: SesionPlan, espacio: number): boolean {
  return pers(datos).fijados.some((c) => mismo(c, { sesion: claveSesion(sesion), espacio }))
}

export function esAgregado(datos: DatosApp, sesion: SesionPlan, espacio: number): boolean {
  return espacio >= ESPACIO_AGREGADO && pers(datos).agregados.some((c) => mismo(c, { sesion: claveSesion(sesion), espacio }))
}

/** Fija o suelta un ejercicio: fijado, se mantiene en su espacio en las semanas y bloques siguientes. */
export function alternarFijado(datos: DatosApp, sesionId: string, espacio: number): DatosApp {
  const plan = planActual(datos)
  const s = sesionDe(plan, sesionId)
  const ep = s.ejercicios.find((x) => x.espacio === espacio)
  if (!ep) throw new ErrorPlan('Ese ejercicio ya no está en la sesión.')
  const c = { sesion: claveSesion(s), espacio, ejercicioId: ep.ejercicioId }
  const p = pers(datos)
  // Los agregados ya se mantienen siempre: fijarlos no cambia nada.
  if (esAgregado(datos, s, espacio)) return datos
  const fijados = p.fijados.some((x) => mismo(x, c)) ? sin(p.fijados, c) : [...p.fijados, c]
  return { ...datos, personalizacion: { ...p, fijados } }
}

/** Cambia un ejercicio por una alternativa; si el espacio estaba fijado o agregado, el cambio también. */
export function cambiarEnSemana(datos: DatosApp, sesionId: string, espacio: number, nuevoId: string): DatosApp {
  const plan = planActual(datos)
  const s = sesionDe(plan, sesionId)
  const nuevoPlan = cambiarEjercicio(datos, plan, sesionId, espacio, nuevoId)
  const clave = claveSesion(s)
  const p = pers(datos)
  const actualizar = (l: CambioSesion[]) => l.map((x) => (mismo(x, { sesion: clave, espacio }) ? { ...x, ejercicioId: nuevoId } : x))
  // Si el nuevo estaba quitado de la sesión, elegirlo lo restaura.
  const quitados = p.quitados.filter((x) => !(x.sesion === clave && x.ejercicioId === nuevoId))
  return {
    ...datos,
    planes: [...datos.planes.slice(0, -1), nuevoPlan],
    personalizacion: { fijados: actualizar(p.fijados), agregados: actualizar(p.agregados), quitados },
  }
}

/** Cambios a mano guardados (para avisar cuántos hay al reiniciar). */
export function totalCambios(datos: DatosApp): number {
  const p = pers(datos)
  return p.fijados.length + p.quitados.length + p.agregados.length
}

export interface OpcionesReinicio {
  /** También olvida los ejercicios fijados, quitados y agregados. */
  borrarCambios?: boolean
  ahora?: Date
}

/**
 * Reiniciar la semana en curso: la vuelve a generar desde cero, como si recién se cerrara
 * la semana anterior. Borra los registros de esta semana; las semanas cerradas y sus
 * registros quedan intactos.
 */
export function reiniciarSemana(datos: DatosApp, op: OpcionesReinicio = {}): DatosApp {
  const plan = planActual(datos)
  const historial = datos.planes.slice(0, -1)
  const base: DatosApp = {
    ...datos,
    planes: historial,
    registros: datos.registros.filter((r) => r.planId !== plan.id),
    personalizacion: op.borrarCambios ? personalizacionVacia() : pers(datos),
  }
  if (!historial.length) return { ...base, planes: [generarPlan(base, { semanaInicio: plan.semanaInicio, ahora: op.ahora })] }
  const r = siguienteSemana(base, op.ahora, plan.semanaInicio)
  return { ...base, salud: { ...base.salud, lesiones: r.lesiones }, planes: [...historial, r.plan] }
}
