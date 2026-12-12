import { aplicarCargasTest, rmVigentes } from './testCondicion'
import {
  NOMBRE_DIA,
  NOMBRE_DIVISION,
  NOMBRE_ZONA,
  personalizacionVacia,
  type AjustesPlan,
  type DiaSemana,
  type Division,
  type Equipo,
  type ZonaEnfasis,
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
  ESPACIO_READAPTACION,
} from '../domain/types'
import { ejercicio, NOMBRE_PLANTILLA, PLANTILLAS, type Ejercicio, type Espacio } from './biblioteca'
import { contextoDosis, esPotencia, limitarContactos, prescribir } from './dosis'
import { esElegible, gradoFiltro, kitFiltro, permiteLesion, zonasConLimites, zonasConPrecaucion, type ContextoFiltro, type LesionFiltro } from './elegibilidad'
import { aplicarExperiencia, avisoNivelExperiencia } from './experiencia'
import { avisosLesion, lesionesMotor, TEXTO_BLOQUE_READAPTACION, type LesionMotor } from './lesiones'
import { aplicarLimitesG1, avisosReadaptacion, tieneLimitesG1, bloqueReadaptacion, cargaPrimeraSemanaG1, dosisReadaptacion } from './readaptacion'
import { enfasisActivo, esIndiceE2, espacioE2DeIndice, indiceE2, seriesConEnfasis, zonasE2 } from './enfasis'
import { cargableCon, infoCarga, kitDe, permiteTecnica } from './equipo'
import { calentamiento, vueltaCalma } from './extras'
import { diaDeIndice, diasEntre, indiceDia, iso } from './fechas'
import { esBloqueFijo, llenarEspacio, llenarEvitando, sustituir, type ContextoSeleccion } from './seleccion'
import { claseDe, MIN_DIAS_DIVISION, reparto, ubicar } from './ubicacion'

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
  /** Reglas v3 §2.4: aplica la experiencia previa (por defecto, si no hay planes anteriores). */
  primerPlan?: boolean
  /** Reglas v3 §1.4: última carga conocida por ejercicio (para el 80 % de la primera semana con límites). */
  cargasPrevias?: ReadonlyMap<string, number>
  /** Número de mesociclo (1, 2, 3…) para la variedad baja (reglas v2 §6). */
  indiceMesociclo?: number
  /** Variedad alta: esta semana cambian los accesorios (reglas v2 §6). */
  rotarAccesorios?: boolean
  /** Ejercicio del período anterior por espacio, para no repetirlo al rotar (reglas v2 §6). */
  evitar?: ReadonlyMap<string, string>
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

/** Espacio de la plantilla, el extra de énfasis, o el sintético si el ejercicio fue agregado a mano. */
export function espacioDe(plantilla: CodigoPlantilla, espacio: number, e: Ejercicio): Espacio {
  return PLANTILLAS[plantilla][espacio] ?? espacioE2DeIndice(espacio) ?? espacioAgregado(e)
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
  enfasis: readonly ZonaEnfasis[] = [],
): EjercicioPlan {
  const zonas = zonasConPrecaucion(e, filtro)
  const zonasG1 = zonasConLimites(e, filtro)
  const ctxDosis = contextoDosis(esp, espacio, plantilla, e)
  const d = prescribir(e, ctxDosis, { nivel: perfil.nivel, edad: perfil.edad, conPrecaucion: zonas.length > 0 })
  // Reglas v2 §5 E1: antes de los multiplicadores de carrera y descarga.
  d.series = seriesConEnfasis(d.series, esp.bloque, e.patron, enfasis)
  const kit = kitFiltro(filtro)
  const cargable = cargableCon(e, kit)
  const pieza = cargable ? (infoCarga(e, kit)?.pieza ?? undefined) : undefined
  if (tipo === 'descarga') {
    d.series = Math.max(1, Math.floor(d.series * 0.6))
    d.rpeMax = Math.min(d.rpeMax, 6)
    d.rpeMin = Math.min(d.rpeMin, d.rpeMax)
  } else if (tipo === 'carrera') d.series = Math.max(1, Math.ceil(d.series * 0.5))
  const ep: EjercicioPlan = {
    ejercicioId: e.id,
    espacio,
    bloque: esp.bloque,
    ...d,
    cargable,
    ...(pieza ? { pieza } : {}),
    calidad: esPotencia(ctxDosis, e) || undefined,
    semanasFallo: 0,
    semanasSinProgreso: 0,
    semanasRpeBajo: 0,
    avisos: zonas.map((z) => `Cuida tu ${NOMBRE_ZONA[z]}: detente si aparece dolor.`),
  }
  // Reglas v3 §1.7: con una lesión calificada en G0, el ejercicio con precaución lleva semáforo del dolor.
  const g0 = zonas.filter((z) => filtro.lesiones.some((l) => l.zona === z && l.tipo))
  if (g0.length) ep.limites = g0.map((zona) => ({ zona, grado: 'G0' as const }))
  // Reglas v3 §1.4: con límites por una lesión G1.
  aplicarLimitesG1(ep, zonasG1)
  return ep
}

/** Datos mínimos del perfil que necesita el motor; lanza ErrorPlan si falta algo. */
export function entradaMotor(d: DatosApp, hoy: string = iso(new Date())) {
  const faltan: string[] = []
  if (!d.perfil) faltan.push('perfil')
  if (!d.ambiente && !d.equipo) faltan.push('lugar de entrenamiento')
  if (!d.foco) faltan.push('foco')
  if (!d.disponibilidad || d.disponibilidad.diasGym.length === 0) faltan.push('días de gimnasio')
  if (faltan.length) throw new ErrorPlan(`Para generar el plan falta completar: ${faltan.join(', ')}.`)
  return {
    perfil: d.perfil!,
    kit: kitDe(d),
    ajustes: d.ajustes,
    foco: d.foco!,
    disp: d.disponibilidad!,
    lesiones: lesionesMotor(d.salud.lesiones, hoy),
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

/** Reglas v2 §7.3: minutos que cuentan para la tabla de recorte. */
export function minutosParaTabla(minutosDia: number, ajustes: Pick<AjustesPlan, 'calentamientoMin' | 'vueltaCalmaMin'>): number {
  return minutosDia - (ajustes.calentamientoMin - 5) - ajustes.vueltaCalmaMin
}

/** §4.4: recorta espacios según la duración de la sesión. */
export function recortar(lista: Elegido[], plantilla: CodigoPlantilla, minutos: number, sinLimiteActivacion = false): Elegido[] {
  const { maxEspacios, maxActivacion: maxAct } = limitesDuracion(minutos)
  const maxActivacion = sinLimiteActivacion ? Infinity : maxAct
  let act = 0
  let res = lista.filter((x) => x.esp.bloque !== 'activacion' || ++act <= maxActivacion)
  const noAct = () => res.filter((x) => x.esp.bloque !== 'activacion').length
  // Reglas v2 §5: el espacio extra de énfasis es el primero que se quita.
  for (let k = res.length - 1; k >= 0 && noAct() > maxEspacios; k--) {
    if (esIndiceE2(res[k].espacio) && !res[k].fijado) res = res.filter((_, j) => j !== k)
  }
  // Reglas v3 §1.6.4: la readaptación se quita después de accesorios y core, antes que los principales.
  const orden = ['accesorio', 'acondicionamiento', 'core', 'movilidad', 'readaptacion'] as const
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
  const zona = ctx.lesiones.find((l) => !permiteLesion(sinLesion, l))?.zona
  return zona ? `Se quitó ${sinLesion.nombre} para cuidar tu ${NOMBRE_ZONA[zona]}.` : null
}

/** Genera el plan semanal (§1–§7). Determinista: mismas entradas → mismo plan. */
export function generarPlan(datos: DatosApp, op: OpcionesPlan): PlanSemanal {
  const { perfil, kit, ajustes, foco, disp, lesiones } = entradaMotor(datos, op.semanaInicio)
  const nivel = perfil.nivel
  const numeroSemana = op.numeroSemana ?? 1
  const mesocicloId = op.mesocicloId ?? `m${numeroSemana}`
  const semanasCargaPrevias = op.semanasCargaPrevias ?? 0
  const indiceMeso = op.indiceMesociclo ?? 1
  let tipo: TipoSemana = op.tipo ?? 'carga'
  const avisos: string[] = []
  const rmTest = rmVigentes(datos.tests)

  // §4.1 cantidad de sesiones
  const n = Math.min(disp.diasGym.length, 5)
  const division = divisionEfectiva(ajustes.division, n, lesiones, avisos)
  let pedidas: CodigoPlantilla[]
  const reducida = n < 2
  if (reducida) {
    pedidas = ['F1']
    avisos.push('Con menos de 2 días el progreso es lento.')
  } else {
    pedidas = reparto(foco.focoPrincipal, n, division, ajustes.focoSecundario)
    if (n === 2) avisos.push('El plan está pensado para 3–5 sesiones.')
  }
  if (!permiteTecnica(kit)) pedidas = pedidas.map((p) => (p === 'T' ? 'M' : p))

  // Reglas v2 §8: minutos de cada día.
  const minutosDia = (d: number) => ajustes.minutosPorDia[diaDeIndice(d) as DiaSemana] ?? disp.minutosSesion
  const minutosTabla = (d: number) => minutosParaTabla(minutosDia(d), ajustes)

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
    limitarSeguidos: division === 'superior_inferior' || division === 'empuje_traccion_piernas',
    minutos: minutosDia,
    minutosTabla,
  })
  avisos.push(...avisosUbic)
  for (const d of diasGym) {
    if (minutosTabla(d) < 20) {
      avisos.push(`${NOMBRE_DIA[diaDeIndice(d) as DiaSemana]}: con ${minutosDia(d)} min solo entra una sesión de movilidad.`)
    }
  }

  // Reglas v2 §5: énfasis por zona.
  const enf = enfasisActivo(ajustes.enfasis, lesiones)
  avisos.push(...enf.avisos)
  const e2PorDia = new Map<number, ZonaEnfasis>()
  if (tipo !== 'descarga') {
    const zonas = zonasE2(enf.activas, disp.diasBici)
    const cand = ubicadas
      .filter((u) => claseDe(u.plantilla) !== 'SUAVE')
      .sort((a, b) => minutosDia(b.dia) - minutosDia(a.dia) || a.dia - b.dia)
    const asignar: ZonaEnfasis[] = zonas.length === 1 ? [zonas[0], zonas[0]] : zonas.slice(0, 2)
    asignar.forEach((z, k) => {
      if (cand[k]) e2PorDia.set(cand[k].dia, z)
    })
  }

  // Reglas v2 §6: clave de rotación según la variedad.
  const claveRotacion = (esp: Espacio): string => {
    if (esBloqueFijo(esp.bloque)) {
      if (esp.bloque === 'principal' && ajustes.variedad === 'baja') return `mm${Math.floor((indiceMeso - 1) / 2)}`
      if (esp.bloque === 'accesorio' && ajustes.variedad === 'alta') return `${mesocicloId}-b${Math.floor(semanasCargaPrevias / 2)}`
      return mesocicloId
    }
    return ajustes.variedad === 'baja' ? mesocicloId : `${mesocicloId}-s${numeroSemana}`
  }

  const filtro: ContextoFiltro = { kit, nivel, lesiones, excluidos: op.excluidos }
  let avisoEquipoSuperior = false
  let sesionesConReadaptacion = 0
  const infoReadaptacion = new Map<string, { zona: Zona; fase: 1 | 2 | 3 }>()
  const primerPlan = op.primerPlan ?? datos.planes.length === 0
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

    const zonaE2 = e2PorDia.get(u.dia)
    const llenarSesion = (plantilla: CodigoPlantilla) => {
      const espacios = PLANTILLAS[plantilla]
      const indices = reducida ? [0, 2, 3, 6] : espacios.map((_, i) => i)
      if (zonaE2 && claseDe(plantilla) !== 'SUAVE') indices.push(indiceE2(zonaE2))
      const cambios = cambiosDeSesion(datos.personalizacion, claveSesion({ dia, plantilla }))
      // Los quitados a mano no vuelven a esta sesión: su espacio queda vacío y no se eligen en otro.
      const espaciosQuitados = new Set(cambios.quitados.map((c) => c.espacio))
      // Los agregados a mano también se reservan para que ningún espacio los tome.
      const usados = new Set<string>([...cambios.quitados, ...cambios.agregados].map((c) => c.ejercicioId))
      const elegidos: Elegido[] = []
      const quitados: string[] = []
      for (const i of indices) {
        if (espaciosQuitados.has(i)) continue
        const esp = espacios[i] ?? espacioE2DeIndice(i)!
        const ctx: ContextoSeleccion = {
          ...filtro,
          focoPrincipal: foco.focoPrincipal,
          focoSecundario: ajustes.focoSecundario,
          plantilla,
          claveRotacion,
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
          const rota = op.rotarAccesorios && esp.bloque === 'accesorio' && !op.fijarTodo
          if (fijo && (op.fijarTodo || (esBloqueFijo(esp.bloque) && !rota))) {
            const f = ejercicio(fijo)
            ej = esElegible(f, filtro) && !usados.has(f.id) ? f : sustituir(fijo, esp, i, ctx)
          } else {
            const evitar = op.evitar?.get(claveEspacio(dia, plantilla, i)) ?? (rota ? fijo : undefined)
            ej = evitar ? llenarEvitando(esp, i, ctx, evitar) : llenarEspacio(esp, i, ctx)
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
      // Reglas v3 §1.6: bloque de readaptación después de la activación y antes del primer principal.
      const readapt: Elegido[] = []
      if (plantilla !== 'T' && sesionesConReadaptacion < 4) {
        const manana = diaDeIndice(u.dia + 1)
        const sinImpacto = disp.diasBici.some((b) => b.dia === manana && b.tipo === 'fuerte')
        let k = 0
        for (const z of bloqueReadaptacion(lesiones, { filtro, mesocicloId, usados, sinImpacto })) {
          for (const ej of z.ejercicios) {
            usados.add(ej.id)
            readapt.push({ espacio: ESPACIO_READAPTACION + k++, esp: { bloque: 'readaptacion', patrones: [ej.patron], focoPreferido: null }, ej })
            infoReadaptacion.set(ej.id, { zona: z.zona, fase: z.fase })
          }
        }
      }
      if (readapt.length) {
        const pos = elegidos.findIndex((x) => x.esp.bloque !== 'activacion' && x.esp.bloque !== 'movilidad')
        elegidos.splice(pos < 0 ? elegidos.length : pos, 0, ...readapt)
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
    if (plantilla === 'I2' && !r.elegidos.some((x) => x.espacio === 2)) {
      avisosSesion.push('No hay saltos seguros con tu equipo y lesiones: se quitó el bloque de potencia.')
    }
    if (['S1', 'S2', 'EMP', 'TIR'].includes(plantilla) && r.elegidos.filter((x) => x.esp.bloque === 'principal').length < 2) {
      avisoEquipoSuperior = true
    }
    if (u.plantilla !== u.original && plantilla === u.plantilla) {
      avisosSesion.push(`Se cambió ${NOMBRE_PLANTILLA[u.original]} por ${NOMBRE_PLANTILLA[plantilla]} para cuidar tus días en bici.`)
    }
    avisosSesion.push(...r.quitados)
    const minSesion = minutosTabla(u.dia)
    const finales = recortar(r.elegidos, plantilla, minSesion, ajustes.calentamientoMin === 10)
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
    const ejercicios: EjercicioPlan[] = finales.map(({ espacio, esp, ej }) => {
      const ep = prescribirEn(ej, esp, espacio, plantilla, filtro, { nivel, edad: perfil.edad }, undefined, enf.activas)
      const ra = esp.bloque === 'readaptacion' ? infoReadaptacion.get(ej.id) : undefined
      if (ra) dosisReadaptacion(ep, ej, ra.fase, ra.zona)
      return ep
    })
    if (ejercicios.some((x) => x.readaptacion)) {
      sesionesConReadaptacion++
      avisosSesion.push(TEXTO_BLOQUE_READAPTACION)
    }

    // Reglas v2 §11.4: cargas iniciales del test de condición (solo si el piloto las aplicó).
    if (tipo !== 'descarga' && Object.keys(rmTest).length) aplicarCargasTest(ejercicios, rmTest, kit)
    // Reglas v3 §2.4: el primer plan de quien ya entrena parte en su nivel de trabajo (no en semana de carrera).
    if (primerPlan && tipo === 'carga') aplicarExperiencia(ejercicios, { datos: { ...datos, perfil }, kit, lesiones, rmTest, hoy: op.semanaInicio })
    // Reglas v3 §1.4: la primera vez con límites, 80 % de la última carga conocida.
    for (const ep of ejercicios) {
      if (!ep.limites?.some((l) => l.grado === 'G1') || !ep.cargable) continue
      const previa = ep.cargaKg ?? op.cargasPrevias?.get(ep.ejercicioId)
      cargaPrimeraSemanaG1(ep, ejercicio(ep.ejercicioId), previa, kit)
    }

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

    // Reglas v2 §7: calentamiento y vuelta a la calma.
    const usadosExtra = new Set(ejercicios.map((x) => x.ejercicioId))
    const cal = calentamiento(ajustes.calentamientoMin, plantilla, filtro, usadosExtra)
    const sec = ajustes.focoSecundario
    const calma = vueltaCalma(ajustes.vueltaCalmaMin, plantilla, filtro, usadosExtra, numeroSemana, sec === 'movilidad' || sec === 'prevencion')

    sesiones.push({
      id: `${dia}-${plantilla}`,
      dia,
      plantilla,
      titulo: NOMBRE_PLANTILLA[plantilla],
      clase: claseDe(plantilla),
      nota: u.despuesDeAndar ? 'Hazla después de andar en bici.' : undefined,
      ejercicios,
      avisos: avisosSesion,
      ...(minutosDia(u.dia) !== disp.minutosSesion ? { minutos: minutosDia(u.dia) } : {}),
      ...(cal ? { calentamiento: cal } : {}),
      ...(calma ? { vueltaCalma: calma } : {}),
    })
  }
  if (avisoEquipoSuperior) {
    avisos.push('Con tu equipo, las sesiones de tren superior quedan cortas. Te conviene cuerpo completo o sumar una banda elástica o una barra de dominadas.')
  }

  avisos.unshift(...avisosReadaptacion(lesiones, diasGym.length))
  const nivelExp = avisoNivelExperiencia(perfil)
  if (nivelExp && primerPlan) avisos.push(nivelExp)
  avisos.unshift(...avisosLesiones(datos, lesiones, op.semanaInicio))

  return {
    id: `plan-${op.semanaInicio}-${numeroSemana}`,
    semanaInicio: op.semanaInicio,
    creadoEn: (op.ahora ?? new Date()).toISOString(),
    numeroSemana,
    mesocicloId,
    semanasCargaPrevias,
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
  const { perfil, kit, ajustes, lesiones } = entradaMotor(datos)
  const filtro: ContextoFiltro = { kit, nivel: perfil.nivel, lesiones }
  const enf = enfasisActivo(ajustes.enfasis, lesiones).activas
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
          return { ...prescribirEn(nuevo, esp, espacio, s.plantilla, filtro, perfil, plan.tipo, enf), bloque: ep.bloque }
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
        // Reglas v3 §1.4: si recién entra con límites de G1, parte con el 80 % de la carga que tenía.
        const recienG1 = tieneLimitesG1(ep) && !tieneLimitesG1(v)
        if (recienG1) cargaPrimeraSemanaG1(ep, ejercicio(ep.ejercicioId), v.cargaKg, kitDe(datos))
        Object.assign(ep, {
          objetivo: v.objetivo,
          cargaKg: recienG1 ? ep.cargaKg : v.cargaKg,
          semanasFallo: v.semanasFallo,
          semanasSinProgreso: v.semanasSinProgreso,
          semanasRpeBajo: v.semanasRpeBajo,
          listoParaProgresar: v.listoParaProgresar,
          nota: recienG1 ? ep.nota : v.nota,
          ...(v.calibracion ? { calibracion: v.calibracion } : {}),
        })
      }
    }
  }
  return { ...nuevo, id: plan.id }
}

/**
 * Reglas v2 §2: división que se usa esta semana. Con lesión actual de hombro o muñeca, o con
 * menos días que el mínimo, las divisiones por grupo pasan a cuerpo completo (con aviso).
 */
export function divisionEfectiva(pedida: Division, dias: number, lesiones: LesionFiltro[], avisos: string[]): Division {
  if (pedida !== 'superior_inferior' && pedida !== 'empuje_traccion_piernas') return pedida
  // Reglas v3 §1.5: SC, G2 y G3 de hombro o muñeca, y G1 de muñeca → cuerpo completo; G1 de hombro → superior/inferior.
  const l = lesiones.find((x) => {
    if (x.zona !== 'hombro' && x.zona !== 'muneca') return false
    const g = gradoFiltro(x)
    return g === 'SC' || g === 'G2' || g === 'G3' || (g === 'G1' && x.zona === 'muneca')
  })
  if (l) {
    avisos.push(`Mientras cuidas tu ${NOMBRE_ZONA[l.zona]}, usamos cuerpo completo: una sesión solo de tren superior quedaría casi vacía.`)
    return 'cuerpo_completo'
  }
  if (pedida === 'empuje_traccion_piernas' && lesiones.some((x) => x.zona === 'hombro' && gradoFiltro(x) === 'G1')) {
    avisos.push('Mientras cuidas tu hombro, usamos superior/inferior: una sesión solo de empuje quedaría casi vacía.')
    pedida = 'superior_inferior'
  }
  const min = MIN_DIAS_DIVISION[pedida]
  if (dias < min) {
    avisos.push(`${NOMBRE_DIVISION[pedida]} necesita al menos ${min} días de gimnasio: esta semana usamos cuerpo completo.`)
    return 'cuerpo_completo'
  }
  if (pedida === 'superior_inferior' && dias === 2) {
    avisos.push('Con 2 días, las piernas se entrenan una sola vez por semana. Para MTB recomendamos cuerpo completo.')
  }
  return pedida
}

/** Kit del plan (para la vista). */
export const kitDelPlan = (d: DatosApp): Equipo => kitDe(d)

/** Zonas de énfasis activas (sin las pausadas por lesión). */
export const enfasisDe = (d: DatosApp): ZonaEnfasis[] => enfasisActivo(d.ajustes.enfasis, lesionesMotor(d.salud.lesiones, iso(new Date()))).activas

/** Lesiones del perfil vistas por el motor hoy (reglas v3 §1.2). */
export const lesionesDe = (d: DatosApp, hoy: string = iso(new Date())): LesionMotor[] => lesionesMotor(d.salud.lesiones, hoy)

/**
 * Avisos de lesiones del plan. Sin calificar (v2): el texto de siempre más el pedido de calificar.
 * Calificadas: los textos de v3 §1.9 según el grado.
 */
function avisosLesiones(datos: DatosApp, lesiones: readonly LesionMotor[], hoy: string): string[] {
  const out: string[] = []
  for (const l of lesiones) {
    if (l.grado === 'G0') continue
    const crudas = datos.salud.lesiones.filter((x) => x.zona === l.zona)
    const cruda = crudas.find((x) => x.tipo === l.tipo && x.estado === 'actual') ?? crudas[0]
    if (l.grado === 'SC') out.push(textoSeguridad(l.zona))
    for (const t of cruda ? avisosLesion(cruda, hoy) : []) if (!out.includes(t)) out.push(t)
  }
  return out
}
