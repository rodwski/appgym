import {
  limpiarAjustes,
  limpiarEquipo,
  limpiarExperiencia,
  limpiarLesiones,
  limpiarPersonalizacion,
  limpiarTemporizador,
  limpiarTests,
  migrarV1,
  migrarV2,
  migrarV3,
  migrarV4,
  migrarV5,
  migrarV6,
  migrarV7,
  limpiarRegistros,
  limpiarNotasEjercicio,
} from '../domain/migracion'
import { PIEZAS } from '../motor/equipo'
import { existeEjercicio } from '../motor/biblioteca'
import { SCHEMA_VERSION, type DatosApp } from '../domain/types'

export const APP_ID = 'appgym'

/** Formato del archivo de respaldo exportado. */
export interface ArchivoRespaldo {
  app: typeof APP_ID
  exportadoEn: string
  datos: DatosApp
}

export class ErrorRespaldo extends Error {
  constructor(mensaje: string) {
    super(mensaje)
    this.name = 'ErrorRespaldo'
  }
}

export function crearRespaldo(datos: DatosApp, ahora: Date = new Date()): ArchivoRespaldo {
  return { app: APP_ID, exportadoEn: ahora.toISOString(), datos }
}

export function serializarRespaldo(datos: DatosApp, ahora?: Date): string {
  return JSON.stringify(crearRespaldo(datos, ahora), null, 2)
}

export function nombreArchivoRespaldo(ahora: Date = new Date()): string {
  return `appgym-respaldo-${ahora.toISOString().slice(0, 10)}.json`
}

const esObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const esObjetoONulo = (v: unknown) => v === null || esObjeto(v)

/** Perfil del respaldo; la experiencia previa (v7) se valida y, si no sirve, se descarta (= `nuevo`). */
function perfilLimpio(d: Record<string, unknown>): DatosApp['perfil'] {
  if (d.perfil == null) return null
  const { experiencia, ...resto } = d.perfil as Record<string, unknown>
  const exp = (d.version as number) >= 7 ? limpiarExperiencia(experiencia) : undefined
  return { ...(resto as unknown as NonNullable<DatosApp['perfil']>), ...(exp ? { experiencia: exp } : {}) }
}

/**
 * Valida y convierte el contenido de un respaldo. Lanza ErrorRespaldo con un
 * mensaje en español si el archivo no es válido.
 */
export function parsearRespaldo(texto: string): DatosApp {
  let crudo: unknown
  try {
    crudo = JSON.parse(texto)
  } catch {
    throw new ErrorRespaldo('El archivo no es un JSON válido.')
  }
  if (!esObjeto(crudo) || crudo.app !== APP_ID || !esObjeto(crudo.datos)) {
    throw new ErrorRespaldo('El archivo no es un respaldo de APPGYM.')
  }
  return validarDatos(crudo.datos)
}

export function validarDatos(d: Record<string, unknown>): DatosApp {
  if (typeof d.version !== 'number') {
    throw new ErrorRespaldo('El respaldo no indica versión.')
  }
  if (d.version > SCHEMA_VERSION) {
    throw new ErrorRespaldo('El respaldo es de una versión más nueva de la app. Actualiza la app e inténtalo otra vez.')
  }
  const campos = ['perfil', 'bicicleta', 'ambiente', 'foco', 'disponibilidad'] as const
  for (const c of campos) {
    if (d[c] !== undefined && !esObjetoONulo(d[c])) {
      throw new ErrorRespaldo(`El campo "${c}" del respaldo no es válido.`)
    }
  }
  if (d.perfil != null) {
    const p = d.perfil as Record<string, unknown>
    if (typeof p.nombre !== 'string') throw new ErrorRespaldo('El perfil del respaldo no tiene nombre.')
  }
  if (!esObjeto(d.salud) || !Array.isArray(d.salud.lesiones)) {
    throw new ErrorRespaldo('La sección de salud del respaldo no es válida.')
  }
  if (!Array.isArray(d.planes) || !Array.isArray(d.registros)) {
    throw new ErrorRespaldo('Faltan los planes o registros en el respaldo.')
  }
  // Migraciones versionadas: cada paso lleva a la versión siguiente sin perder datos.
  if (d.version < 2) return migrarV7(migrarV6(migrarV5(migrarV4(migrarV3(migrarV2(migrarV1(d)))))))
  if (d.videos !== undefined && !esObjeto(d.videos)) {
    throw new ErrorRespaldo('Los enlaces de vídeo del respaldo no son válidos.')
  }
  if (d.personalizacion !== undefined && !esObjeto(d.personalizacion)) {
    throw new ErrorRespaldo('Los cambios a mano del respaldo no son válidos.')
  }
  if (d.equipo != null && !esObjeto(d.equipo)) throw new ErrorRespaldo('El equipo del respaldo no es válido.')
  if (d.ajustes !== undefined && !esObjeto(d.ajustes)) throw new ErrorRespaldo('Los ajustes del plan del respaldo no son válidos.')
  if (d.tests !== undefined && !Array.isArray(d.tests)) throw new ErrorRespaldo('El historial de tests del respaldo no es válido.')
  if (d.temporizador !== undefined && !esObjeto(d.temporizador)) throw new ErrorRespaldo('Los ajustes del temporizador del respaldo no son válidos.')
  return {
    version: SCHEMA_VERSION,
    perfil: perfilLimpio(d),
    // v7: lesiones con grado. Las de v2–v6 quedan sin calificar (SC) o en G0, igual que antes (reglas v3 §4.2).
    salud: { ...(d.salud as unknown as DatosApp['salud']), lesiones: limpiarLesiones((d.salud as Record<string, unknown>).lesiones) },
    bicicleta: (d.bicicleta ?? null) as DatosApp['bicicleta'],
    ambiente: (d.ambiente ?? null) as DatosApp['ambiente'],
    foco: (d.foco ?? null) as DatosApp['foco'],
    disponibilidad: (d.disponibilidad ?? null) as DatosApp['disponibilidad'],
    planes: d.planes as DatosApp['planes'],
    // v8: registro por serie. Los registros de v2–v7 pasan a series sin perder datos (reglas v3 §4.3).
    registros: limpiarRegistros(d.registros),
    videos: (d.videos ?? {}) as DatosApp['videos'],
    // v2 no tenía cambios a mano: entran vacíos (mismo plan que antes).
    personalizacion: limpiarPersonalizacion(d.personalizacion, existeEjercicio),
    // v2 y v3 no tenían equipo exacto ni ajustes: equipo del atajo y ajustes por defecto (mismo plan, reglas v2 §0).
    equipo: d.version >= 4 ? limpiarEquipo(d.equipo, PIEZAS) : null,
    ajustes: d.version >= 4 ? limpiarAjustes(d.ajustes) : limpiarAjustes(undefined),
    // v4 y anteriores no tenían test de condición: historial vacío (reglas v2 §0).
    tests: d.version >= 5 ? limpiarTests(d.tests, existeEjercicio) : [],
    // v5 y anteriores no tenían ajustes del aviso: los de antes (vibra y suena, sin aviso previo).
    temporizador: d.version >= 6 ? limpiarTemporizador(d.temporizador) : limpiarTemporizador(undefined),
    // v7 y anteriores no tenían notas fijas por ejercicio.
    notasEjercicio: d.version >= 8 ? limpiarNotasEjercicio(d.notasEjercicio) : {},
  }
}
