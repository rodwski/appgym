import {
  NOMBRE_ZONA,
  personalizacionVacia,
  type CambioSesion,
  type CodigoPlantilla,
  type DatosApp,
  type EjercicioPlan,
  type Nivel,
  type Personalizacion,
  type PlanSemanal,
  type SesionPlan,
  type TipoSemana,
  type Zona,
} from '../domain/types'
import { ejercicio, NOMBRE_PLANTILLA, PLANTILLAS, type Ejercicio, type Espacio } from './biblioteca'
import { contextoDosis, esPotencia, limitarContactos, prescribir } from './dosis'
import { esElegible, normalizarLesiones, zonasConPrecaucion, type ContextoFiltro } from './elegibilidad'
import { diaDeIndice, diasEntre, indiceDia } from './fechas'
import { esBloqueFijo, llenarEspacio, sustituir, type ContextoSeleccion } from './seleccion'
import { claseDe, reparto, ubicar } from './ubicacion'

export class ErrorPlan extends Error {
  constructor(mensaje: string) {
    super(mensaje)
    this.name = 'ErrorPlan'
  }
}

export const textoSeguridad = (zona: Zona) =>
  `Ajustamos el plan para cuidar tu ${NOMBRE_ZONA[zona]}. Esto no reemplaza la evaluación de un profesional de la salud: si el dolor persiste, aumenta o aparece en reposo, consulta a un kinesiólogo o médico.`

export interface OpcionesPlan {
  semanaInicio: string
  numeroSemana?: number
  mesocicloId?: string
  semanasCargaPrevias?: number
  tipo?: TipoSemana
  /** Ejercicio fijado por espacio: clave `${dia}|${plantilla}|${espacio}` → id. */
  fijos?: ReadonlyMap<string, string>
  /** Si true, todos los espacios usan el fijo (descarga): no rota activación/core. */
  fijarTodo?: boolean
  /** Ejercicios excluidos por dolor registrado (§1.4). */
  excluidos?: ReadonlySet<string>
  /** Reemplazos a progresaA al iniciar mesociclo (§8.3): id viejo → id nuevo. */
  progresiones?: ReadonlyMap<string, string>
  ahora?: Date
}

export const claveEspacio = (dia: string, plantilla: CodigoPlantilla, espacio: number) => `${dia}|${plantilla}|${espacio}`

/** Clave de una sesión que se mantiene entre semanas (para los cambios a mano). */
export const claveSesion = (s: { dia: string; plantilla: CodigoPlantilla }) => `${s.dia}|${s.plantilla}`

/** Cambios a mano de una sesión. */
export function cambiosDeSesion(p: Personalizacion | undefined, clave: string) {
  const de = (l: CambioSesion[]) => l.filter((c) => c.sesion === clave)
  const x = p ?? personalizacionVacia()
  return { fijados: de(x.fijados), quitados: de(x.quitados), agregados: de(x.agregados).sort((a, b) => a.espacio - b.espacio) }
}

/** Espacio sintético de un ejercicio agregado a mano: se dosifica según su propio bloque. */
export function espacioAgregado(e: Ejercicio): Espacio {
  const potencia = e.bloque === 'principal' && e.focos.includes('potencia') && !e.focos.includes('fuerza')
  return { bloque: e.bloque, patrones: [e.patron], focoPreferido: potencia ? 'potencia' : null }
}

/** Espacio de la plantilla, o el sintético si el ejercicio fue agregado a mano. */
export function espacioDe(plantilla: CodigoPlantilla, espacio: number, e: Ejercicio): Espacio {
  return PLANTILLAS[plantilla][espacio] ?? espacioAgregado(e)
}

/** Prescripción de un ejercicio en un espacio, con los ajustes del tipo de semana (§6, §7, §9.3). */
export function prescribirEn(
  e: Ejercicio,
  esp: Espacio,
  espacio: number,
  plantilla: CodigoPlantilla,
  filtro: ContextoFiltro,
  perfil: { nivel: Nivel; edad?: number },
  tipo?: TipoSemana,
): EjercicioPlan {
  const zonas = zonasConPrecaucion(e, filtro)
  const ctxDosis = contextoDosis(esp, espacio, plantilla, e)
  const d = prescribir(e, ctxDosis, { nivel: perfil.nivel, edad: perfil.edad, conPrecaucion: zonas.length > 0 })
  if (tipo === 'descarga') {
    d.series = Math.max(1, Math.floor(d.series * 0.6))
    d.rpeMax = Math.min(d.rpeMax, 6)
    d.rpeMin = Math.min(d.rpeMin, d.rpeMax)
  } else if (tipo === 'carrera') d.series = Math.max(1, Math.ceil(d.series * 0.5))
  return {
    ejercicioId: e.id,
    espacio,
    bloque: esp.bloque,
    ...d,
    cargable: e.cargable,
    calidad: esPotencia(ctxDosis, e) || undefined,
    semanasFallo: 0,
    semanasSinProgreso: 0,
    semanasRpeBajo: 0,
    avisos: zonas.map((z) => `Cuida tu ${NOMBRE_ZONA[z]}: detente si aparece dolor.`),
  }
}

/** Datos mínimos del perfil que necesita el motor; lanza ErrorPlan si falta algo. */
export function entradaMotor(d: DatosApp) {
  const faltan: string[] = []
  if (!d.perfil) faltan.push('perfil')
  if (!d.ambiente) faltan.push('lugar de entrenamiento')
  if (!d.foco) faltan.push('foco')
  if (!d.disponibilidad || d.disponibilidad.diasGym.length === 0) faltan.push('días de gimnasio')
  if (faltan.length) throw new ErrorPlan(`Para generar el plan falta completar: ${faltan.join(', ')}.`)
  return {
    perfil: d.perfil!,
    ambiente: d.ambiente!.lugar,
    foco: d.foco!,
    disp: d.disponibilidad!,
    lesiones: normalizarLesiones(d.salud.lesiones),
  }
}

/** Límite de espacios según la duración (§4.4). */
export function limitesDuracion(min: number): { maxEspacios: number; maxActivacion: number } {
  if (min < 30) return { maxEspacios: 3, maxActivacion: 1 }
  if (min < 45) return { maxEspacios: 4, maxActivacion: 1 }
  if (min < 60) return { maxEspacios: 5, maxActivacion: 2 }
  if (min < 75) return { maxEspacios: 6, maxActivacion: 2 }
  return { maxEspacios: Infinity, maxActivacion: Infinity }
}

interface Elegido {
  espacio: number
  esp: Espacio
  ej: Ejercicio
  /** Fijado a mano: no se recorta por duración. */
  fijado?: boolean
}

/** §4.4: recorta espacios según la duración de la sesión. */
export function recortar(lista: Elegido[], plantilla: CodigoPlantilla, minutos: number): Elegido[] {
  const { maxEspacios, maxActivacion } = limitesDuracion(minutos)
  let act = 0
  let res = lista.filter((x) => x.esp.bloque !== 'activacion' || ++act <= maxActivacion)
  const noAct = () => res.filter((x) => x.esp.bloque !== 'activacion').length
  const orden = ['accesorio', 'acondicionamiento', 'core', 'movilidad'] as const
  for (const bloque of orden) {
    for (let k = res.length - 1; k >= 0 && noAct() > maxEspacios; k--) {
      if (res[k].esp.bloque === bloque && !res[k].fijado) res = res.filter((_, j) => j !== k)
    }
  }
  if (plantilla === 'R') {
    for (let k = res.length - 1; k >= 0 && noAct() > maxEspacios; k--) {
      if (res[k].esp.bloque === 'circuito' && !res[k].fijado && res.filter((x) => x.esp.bloque === 'circuito').length > 3) {
        res = res.filter((_, j) => j !== k)
      }
    }
  }
  return res
}

/** Motivo para avisar cuando un espacio queda vacío. */
function motivoVacio(esp: Espacio, i: number, ctx: ContextoSeleccion): string | null {
  if (!ctx.lesiones.length) return null
  const sinLesion = llenarEspacio(esp, i, { ...ctx, lesiones: [] })
  if (!sinLesion) return null
  const zona = ctx.lesiones.find(
    (l) => sinLesion.contraindicaciones.includes(l.zona) || (l.estado === 'actual' && sinLesion.precauciones.includes(l.zona)),
  )?.zona
  return zona ? `Se quitó ${sinLesion.nombre} para cuidar tu ${NOMBRE_ZONA[zona]}.` : null
}

/** Genera el plan semanal (§1–§7). Determinista: mismas entradas → mismo plan. */
export function generarPlan(datos: DatosApp, op: OpcionesPlan): PlanSemanal {
  const { perfil, ambiente, foco, disp, lesiones } = entradaMotor(datos)
  const nivel = perfil.nivel
  const numeroSemana = op.numeroSemana ?? 1
  const mesocicloId = op.mesocicloId ?? `m${numeroSemana}`
  let tipo: TipoSemana = op.tipo ?? 'carga'
  const avisos: string[] = []

  // §4.1 cantidad de sesiones
  const n = Math.min(disp.diasGym.length, 5)
  let pedidas: CodigoPlantilla[]
  const reducida = n < 2
  if (reducida) {
    pedidas = ['F1']
    avisos.push('Con menos de 2 días el progreso es lento.')
  } else {
    pedidas = reparto(foco.focoPrincipal, n)
    if (n === 2) avisos.push('El plan está pensado para 3–5 sesiones.')
  }
  if (ambiente !== 'exterior') pedidas = pedidas.map((p) => (p === 'T' ? 'M' : p))

  // §7 carrera
  let diaCarrera: number | undefined
  let conCarrera = false
  if (foco.fechaCarrera) {
    const dif = diasEntre(op.semanaInicio, foco.fechaCarrera)
    if (dif >= 0 && dif < 7) {
      diaCarrera = dif
      conCarrera = true
      if (tipo === 'carga') tipo = 'carrera'
      avisos.push('Semana de carrera: volumen a la mitad y sin sesiones duras en los 3 días previos.')
    } else if (dif >= 7 && dif < 14) {
      avisos.push('La semana que viene tienes carrera: volumen normal, sin subir cargas.')
    }
  }

  // §5 ubicación
  const diasGym = [...new Set(disp.diasGym.map(indiceDia))]
  const { ubicadas, avisos: avisosUbic } = ubicar({
    sesiones: pedidas,
    diasGym,
    diasBici: disp.diasBici.map((b) => ({ dia: indiceDia(b.dia), tipo: b.tipo })),
    edad: perfil.edad,
    diaCarrera,
  })
  avisos.push(...avisosUbic)

  const filtro: ContextoFiltro = { ambiente, nivel, lesiones, excluidos: op.excluidos }
  const usosSemana = new Map<string, number>()
  const principalesPorDia = new Map<number, Set<string>>()
  const sesiones: SesionPlan[] = []

  for (const u of ubicadas) {
    const dia = diaDeIndice(u.dia)
    const vecinos = new Set([
      ...(principalesPorDia.get((u.dia + 6) % 7) ?? []),
      ...(principalesPorDia.get((u.dia + 1) % 7) ?? []),
    ])
    const avisosSesion: string[] = []

    const llenarSesion = (plantilla: CodigoPlantilla) => {
      const espacios = PLANTILLAS[plantilla]
      const indices = reducida ? [0, 2, 3, 6] : espacios.map((_, i) => i)
      const cambios = cambiosDeSesion(datos.personalizacion, claveSesion({ dia, plantilla }))
      // Los quitados a mano no vuelven a esta sesión: su espacio queda vacío y no se eligen en otro.
      const espaciosQuitados = new Set(cambios.quitados.map((c) => c.espacio))
      // Los agregados a mano también se reservan para que ningún espacio los tome.
      const usados = new Set<string>([...cambios.quitados, ...cambios.agregados].map((c) => c.ejercicioId))
      const elegidos: Elegido[] = []
      const quitados: string[] = []
      for (const i of indices) {
        if (espaciosQuitados.has(i)) continue
        const esp = espacios[i]
        const ctx: ContextoSeleccion = {
          ...filtro,
          focoPrincipal: foco.focoPrincipal,
          plantilla,
          claveRotacion: (e) => (esBloqueFijo(e.bloque) ? mesocicloId : `${mesocicloId}-s${numeroSemana}`),
          usadosSesion: usados,
          usosSemana,
          principalesVecinos: vecinos,
        }
        const pin = cambios.fijados.find((c) => c.espacio === i)
        let ej: Ejercicio | null = null
        if (pin) {
          // Fijado a mano: se mantiene en todas las semanas y bloques mientras sea apto.
          const f = ejercicio(pin.ejercicioId)
          if (esElegible(f, filtro) && !usados.has(f.id)) ej = f
          else {
            ej = sustituir(f.id, esp, i, ctx)
            avisosSesion.push(
              `Tu ejercicio fijado ${f.nombre} no es apto esta semana${ej ? `: lo reemplaza ${ej.nombre}` : ''}. Vuelve cuando sea apto.`,
            )
          }
        } else {
          let fijo = op.fijos?.get(claveEspacio(dia, plantilla, i))
          if (fijo && op.progresiones?.has(fijo)) fijo = op.progresiones.get(fijo)
          if (fijo && (op.fijarTodo || esBloqueFijo(esp.bloque))) {
            const f = ejercicio(fijo)
            ej = esElegible(f, filtro) && !usados.has(f.id) ? f : sustituir(fijo, esp, i, ctx)
          } else {
            ej = llenarEspacio(esp, i, ctx)
          }
          // §8.3: al iniciar mesociclo, el ejercicio que llegó al tope pasa a su versión más difícil.
          const nuevo = ej && op.progresiones?.get(ej.id)
          if (nuevo && esElegible(ejercicio(nuevo), filtro) && !usados.has(nuevo)) ej = ejercicio(nuevo)
        }
        if (ej) {
          usados.add(ej.id)
          elegidos.push({ espacio: i, esp, ej, fijado: !!pin && ej.id === pin.ejercicioId })
        } else {
          const m = motivoVacio(esp, i, ctx)
          if (m) quitados.push(m)
        }
      }
      return { elegidos, quitados, cambios }
    }

    let plantilla = u.plantilla
    let r = llenarSesion(plantilla)
    if ((plantilla === 'P' || plantilla === 'P2') && !r.elegidos.some((x) => x.espacio === 2 || x.espacio === 3)) {
      avisosSesion.push('No hay ejercicios de potencia seguros con tu equipo y lesiones: la sesión pasa a resistencia.')
      plantilla = 'R'
      r = llenarSesion(plantilla)
    }
    if (u.plantilla !== u.original && plantilla === u.plantilla) {
      avisosSesion.push(`Se cambió ${NOMBRE_PLANTILLA[u.original]} por ${NOMBRE_PLANTILLA[plantilla]} para cuidar tus días en bici.`)
    }
    avisosSesion.push(...r.quitados)
    const finales = recortar(r.elegidos, plantilla, disp.minutosSesion)
    // Agregados a mano: van al final de la sesión, no se recortan y se dosifican según su bloque.
    for (const a of r.cambios.agregados) {
      const ej = ejercicio(a.ejercicioId)
      if (!esElegible(ej, filtro)) {
        avisosSesion.push(`Tu ejercicio agregado ${ej.nombre} no es apto esta semana: vuelve cuando sea apto.`)
      } else if (!finales.some((x) => x.ej.id === ej.id)) {
        finales.push({ espacio: a.espacio, esp: espacioAgregado(ej), ej })
      }
    }

    // La dosis de la semana (descarga, carrera) se ajusta abajo para toda la sesión.
    const ejercicios: EjercicioPlan[] = finales.map(({ espacio, esp, ej }) =>
      prescribirEn(ej, esp, espacio, plantilla, filtro, { nivel, edad: perfil.edad }),
    )

    // §6.3 contactos de salto
    const maxContactos = tipo === 'descarga' ? 20 : nivel === 'basico' ? 25 : 40
    limitarContactos(ejercicios, ejercicio, maxContactos)

    // §7 semana de carrera: series × 0,5
    if (tipo === 'carrera') for (const ep of ejercicios) ep.series = Math.max(1, Math.ceil(ep.series * 0.5))
    // §9.3 descarga
    if (tipo === 'descarga') {
      for (const ep of ejercicios) {
        ep.series = Math.max(1, Math.floor(ep.series * 0.6))
        ep.rpeMax = Math.min(ep.rpeMax, 6)
        ep.rpeMin = Math.min(ep.rpeMin, ep.rpeMax)
      }
    }

    for (const ep of ejercicios) {
      usosSemana.set(ep.ejercicioId, (usosSemana.get(ep.ejercicioId) ?? 0) + 1)
      if (ep.bloque === 'principal') {
        if (!principalesPorDia.has(u.dia)) principalesPorDia.set(u.dia, new Set())
        principalesPorDia.get(u.dia)!.add(ep.ejercicioId)
      }
    }

    sesiones.push({
      id: `${dia}-${plantilla}`,
      dia,
      plantilla,
      titulo: NOMBRE_PLANTILLA[plantilla],
      clase: claseDe(plantilla),
      nota: u.despuesDeAndar ? 'Hazla después de andar en bici.' : undefined,
      ejercicios,
      avisos: avisosSesion,
    })
  }

  const actuales = lesiones.filter((l) => l.estado === 'actual')
  for (const l of actuales) avisos.unshift(textoSeguridad(l.zona))

  return {
    id: `plan-${op.semanaInicio}-${numeroSemana}`,
    semanaInicio: op.semanaInicio,
    creadoEn: (op.ahora ?? new Date()).toISOString(),
    numeroSemana,
    mesocicloId,
    semanasCargaPrevias: op.semanasCargaPrevias ?? 0,
    tipo,
    sesiones,
    avisos,
    conCarrera,
  }
}

/** Ids usados en el plan (para que la vista ofrezca alternativas que no repitan). */
export function idsDeSesion(s: SesionPlan): Set<string> {
  return new Set(s.ejercicios.map((e) => e.ejercicioId))
}

/**
 * Cambia el ejercicio de un espacio por una alternativa elegida por el piloto.
 * Recalcula la dosis con las reglas del espacio; el cambio se mantiene en el mesociclo.
 */
export function cambiarEjercicio(datos: DatosApp, plan: PlanSemanal, sesionId: string, espacio: number, nuevoId: string): PlanSemanal {
  const { perfil, ambiente, lesiones } = entradaMotor(datos)
  const filtro: ContextoFiltro = { ambiente, nivel: perfil.nivel, lesiones }
  const nuevo = ejercicio(nuevoId)
  if (!esElegible(nuevo, filtro)) throw new ErrorPlan(`${nuevo.nombre} no es apto para tu perfil.`)
  return {
    ...plan,
    sesiones: plan.sesiones.map((s) => {
      if (s.id !== sesionId) return s
      return {
        ...s,
        ejercicios: s.ejercicios.map((ep) => {
          if (ep.espacio !== espacio) return ep
          const esp = espacioDe(s.plantilla, espacio, nuevo)
          return { ...prescribirEn(nuevo, esp, espacio, s.plantilla, filtro, perfil, plan.tipo), bloque: ep.bloque }
        }),
      }
    }),
  }
}

/** Regenera la semana actual tras cambiar el perfil, manteniendo el mesociclo y los ejercicios fijos que sigan siendo aptos. */
export function regenerarPlan(datos: DatosApp, plan: PlanSemanal, ahora?: Date): PlanSemanal {
  const fijos = new Map<string, string>()
  for (const s of plan.sesiones) for (const ep of s.ejercicios) fijos.set(claveEspacio(s.dia, s.plantilla, ep.espacio), ep.ejercicioId)
  const nuevo = generarPlan(datos, {
    semanaInicio: plan.semanaInicio,
    numeroSemana: plan.numeroSemana,
    mesocicloId: plan.mesocicloId,
    semanasCargaPrevias: plan.semanasCargaPrevias,
    tipo: plan.tipo === 'carrera' ? 'carga' : plan.tipo,
    fijos,
    fijarTodo: plan.tipo === 'descarga' || plan.tipo === 'repetida',
    ahora,
  })
  // Conservar cargas y objetivos de los ejercicios que siguen en el mismo espacio.
  for (const s of nuevo.sesiones) {
    const viejo = plan.sesiones.find((x) => x.id === s.id)
    for (const ep of s.ejercicios) {
      const v = viejo?.ejercicios.find((x) => x.espacio === ep.espacio && x.ejercicioId === ep.ejercicioId)
      if (v && v.unidad === ep.unidad) {
        Object.assign(ep, {
          objetivo: v.objetivo,
          cargaKg: v.cargaKg,
          semanasFallo: v.semanasFallo,
          semanasSinProgreso: v.semanasSinProgreso,
          semanasRpeBajo: v.semanasRpeBajo,
          listoParaProgresar: v.listoParaProgresar,
          nota: v.nota,
        })
      }
    }
  }
  return { ...nuevo, id: plan.id }
}
