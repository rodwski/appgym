/**
 * Modelo de datos de APPGYM.
 * Todo se guarda solo en el teléfono. Fechas en formato ISO (YYYY-MM-DD o ISO completo).
 *
 * v2: el perfil usa los mismos valores que el motor de reglas (APP-1):
 * nivel de gimnasio, 6 zonas de lesión con estado actual/pasada, 4 ambientes,
 * foco principal y días en bici marcados como suaves o fuertes.
 *
 * v3: cambios a mano en las sesiones (ejercicios fijados, quitados y agregados), APP-5.
 */

export const SCHEMA_VERSION = 3 as const

export type Disciplina = 'enduro' | 'downhill' | 'ambas'
export type Nivel = 'basico' | 'intermedio' | 'avanzado'
export type DiaSemana = 'lun' | 'mar' | 'mie' | 'jue' | 'vie' | 'sab' | 'dom'

export const DIAS_SEMANA: readonly DiaSemana[] = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom']

export const NOMBRE_DIA: Record<DiaSemana, string> = {
  lun: 'Lunes',
  mar: 'Martes',
  mie: 'Miércoles',
  jue: 'Jueves',
  vie: 'Viernes',
  sab: 'Sábado',
  dom: 'Domingo',
}

export const NOMBRE_NIVEL: Record<Nivel, string> = {
  basico: 'Básico',
  intermedio: 'Intermedio',
  avanzado: 'Avanzado',
}

export interface Perfil {
  nombre: string
  /** Edad en años (la usa el motor: ≥ 50 separa más las sesiones duras). */
  edad?: number
  pesoKg?: number
  alturaCm?: number
  disciplina: Disciplina
  /** Nivel de entrenamiento en gimnasio (no de manejo). */
  nivel: Nivel
}

export type Zona = 'rodilla' | 'hombro' | 'lumbar' | 'muneca' | 'tobillo' | 'cuello'
export const ZONAS: readonly Zona[] = ['rodilla', 'hombro', 'lumbar', 'muneca', 'tobillo', 'cuello']
export const NOMBRE_ZONA: Record<Zona, string> = {
  rodilla: 'rodilla',
  hombro: 'hombro',
  lumbar: 'zona lumbar',
  muneca: 'muñeca',
  tobillo: 'tobillo',
  cuello: 'cuello',
}

/** actual = duele o está en recuperación; pasada = zona a proteger. */
export type EstadoLesion = 'actual' | 'pasada'
export type Lado = 'izquierdo' | 'derecho' | 'ambos' | 'no_aplica'

export interface Lesion {
  id: string
  zona: Zona
  estado: EstadoLesion
  lado: Lado
  descripcion: string
  /** true si la agregó la app porque se registró dolor en una sesión. */
  porDolorRegistrado?: boolean
}

export interface Salud {
  lesiones: Lesion[]
  notas?: string
}

export type TipoBici = 'enduro' | 'downhill' | 'trail' | 'ebike'

export interface Bicicleta {
  tipo: TipoBici
  recorridoDelanteroMm?: number
  recorridoTraseroMm?: number
  rodado?: '27.5' | '29' | 'mullet'
}

export type LugarEntreno = 'gimnasio' | 'casa' | 'sin_equipo' | 'exterior'
export const NOMBRE_LUGAR: Record<LugarEntreno, string> = {
  gimnasio: 'Gimnasio completo',
  casa: 'Casa con poco equipo',
  sin_equipo: 'Sin equipo',
  exterior: 'Exterior',
}

export interface Ambiente {
  lugar: LugarEntreno
}

export type FocoPrincipal = 'fuerza' | 'potencia' | 'resistencia' | 'movilidad' | 'tecnica' | 'prevencion' | 'carrera'
export const NOMBRE_FOCO: Record<FocoPrincipal, string> = {
  fuerza: 'Fuerza',
  potencia: 'Potencia',
  resistencia: 'Resistencia',
  movilidad: 'Movilidad',
  tecnica: 'Técnica',
  prevencion: 'Prevención de lesiones',
  carrera: 'Preparar una carrera',
}

export interface Foco {
  focoPrincipal: FocoPrincipal
  /** YYYY-MM-DD */
  fechaCarrera?: string
}

/** suave: rodaje < 90 min sin descenso exigente. fuerte: enduro/DH, bike park, salida larga o carrera. */
export type TipoDiaBici = 'suave' | 'fuerte'

export interface DiaBici {
  dia: DiaSemana
  tipo: TipoDiaBici
}

export interface Disponibilidad {
  diasGym: DiaSemana[]
  minutosSesion: number
  diasBici: DiaBici[]
}

// ───────────────────────── Plan ─────────────────────────

export type CodigoPlantilla = 'F1' | 'F2' | 'P' | 'P2' | 'R' | 'M' | 'T'
export type ClaseSesion = 'DURA' | 'MEDIA' | 'SUAVE'
export type BloqueEspacio =
  | 'activacion'
  | 'principal'
  | 'accesorio'
  | 'core'
  | 'acondicionamiento'
  | 'movilidad'
  | 'tecnica'
  | 'circuito'

/** Cómo se cuenta cada serie en la vista y en el registro. */
export type Unidad = 'reps' | 'reps_lado' | 'segundos' | 'segundos_lado' | 'metros' | 'intervalos' | 'circuito'

export interface EjercicioPlan {
  ejercicioId: string
  /** Índice del espacio en la plantilla (0 = espacio 1). */
  espacio: number
  bloque: BloqueEspacio
  series: number
  unidad: Unidad
  /** Rango base de la tabla §6 (reps, segundos o metros por serie). */
  rangoMin: number
  rangoMax: number
  /** Objetivo de esta semana por serie (reps, segundos o metros). */
  objetivo: number
  /** Intervalos y circuito: segundos de trabajo / pausa. */
  trabajoSeg?: number
  pausaSeg?: number
  descanso: string
  rpeMin: number
  rpeMax: number
  cargaKg?: number
  cargable: boolean
  /** Potencia o técnica: la progresión no sube repeticiones (§8.4). */
  calidad?: boolean
  /** Contadores de progresión (§8, §9.2). */
  semanasFallo: number
  semanasSinProgreso: number
  semanasRpeBajo: number
  /** Llegó a 1,5 × el rango: cambia a la versión más difícil en el próximo mesociclo. */
  listoParaProgresar?: boolean
  avisos: string[]
  /** Indicación de progresión para esta semana (por ejemplo, "Sube 2,5 kg"). */
  nota?: string
}

export interface SesionPlan {
  id: string
  dia: DiaSemana
  plantilla: CodigoPlantilla
  titulo: string
  clase: ClaseSesion
  nota?: string
  ejercicios: EjercicioPlan[]
  avisos: string[]
}

export type TipoSemana = 'carga' | 'descarga' | 'carrera' | 'repetida'

export interface PlanSemanal {
  id: string
  /** Lunes de la semana, YYYY-MM-DD */
  semanaInicio: string
  creadoEn: string
  /** Contador global de semanas generadas (1, 2, 3…). */
  numeroSemana: number
  mesocicloId: string
  /** Semanas de carga ya hechas en este mesociclo antes de esta (0 = primera). */
  semanasCargaPrevias: number
  tipo: TipoSemana
  sesiones: SesionPlan[]
  avisos: string[]
  /** La semana tiene o precede a una carrera (para §7 y §9.2.4). */
  conCarrera?: boolean
  cerrada?: boolean
}

// ───────────────────────── Registro ─────────────────────────

export interface EjercicioRegistrado {
  ejercicioId: string
  espacio: number
  /** Reps, segundos o metros logrados en cada serie hecha. */
  valores: number[]
  cargaKg?: number
  /** Esfuerzo percibido 1–10 del ejercicio. */
  rpe?: number
  /** Zona donde hubo dolor, si hubo. */
  dolor?: Zona | null
}

export type Completada = 'si' | 'parcial' | 'no'

export interface RegistroSesion {
  id: string
  planId: string
  sesionId: string
  fecha: string
  completada: Completada
  ejercicios: EjercicioRegistrado[]
  notas?: string
}

// ───────────────────────── Cambios a mano (APP-5) ─────────────────────────

/**
 * Un cambio hecho a mano en una sesión. La sesión se identifica por día y plantilla
 * (`${dia}|${plantilla}`), que es lo que se mantiene de una semana a la otra.
 */
export interface CambioSesion {
  sesion: string
  /** Índice del espacio de la plantilla; los agregados usan 100, 101… */
  espacio: number
  ejercicioId: string
}

export interface Personalizacion {
  /** Se mantienen en su espacio en las semanas y bloques siguientes. */
  fijados: CambioSesion[]
  /** No vuelven a esa sesión (el espacio queda vacío) hasta que se restauren. */
  quitados: CambioSesion[]
  /** Ejercicios de la biblioteca sumados a la sesión; progresan con las reglas de su tipo. */
  agregados: CambioSesion[]
}

export const personalizacionVacia = (): Personalizacion => ({ fijados: [], quitados: [], agregados: [] })

/** Primer índice de espacio para ejercicios agregados a mano. */
export const ESPACIO_AGREGADO = 100

export interface DatosApp {
  version: typeof SCHEMA_VERSION
  perfil: Perfil | null
  salud: Salud
  bicicleta: Bicicleta | null
  ambiente: Ambiente | null
  foco: Foco | null
  disponibilidad: Disponibilidad | null
  planes: PlanSemanal[]
  registros: RegistroSesion[]
  /** Enlaces de vídeo elegidos por el piloto, por id de ejercicio. */
  videos: Record<string, string>
  /** Cambios a mano en las sesiones (v3). Vacío = plan como lo arma el motor. */
  personalizacion: Personalizacion
}

export function datosVacios(): DatosApp {
  return {
    version: SCHEMA_VERSION,
    perfil: null,
    salud: { lesiones: [] },
    bicicleta: null,
    ambiente: null,
    foco: null,
    disponibilidad: null,
    planes: [],
    registros: [],
    videos: {},
    personalizacion: personalizacionVacia(),
  }
}
