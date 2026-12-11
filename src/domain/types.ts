/**
 * Modelo de datos de APPGYM.
 * Todo se guarda solo en el teléfono. Fechas en formato ISO (YYYY-MM-DD o ISO completo).
 */

export const SCHEMA_VERSION = 1 as const

export type Disciplina = 'enduro' | 'downhill' | 'ambas'
export type NivelExperiencia = 'intermedio' | 'avanzado' | 'experto'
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

export interface Perfil {
  nombre: string
  fechaNacimiento?: string
  pesoKg?: number
  alturaCm?: number
  disciplina: Disciplina
  experiencia: NivelExperiencia
  aniosEntrenandoGym?: number
}

export type ZonaCorporal =
  | 'cuello'
  | 'hombro'
  | 'codo'
  | 'muneca'
  | 'espalda_alta'
  | 'espalda_baja'
  | 'cadera'
  | 'rodilla'
  | 'tobillo'
  | 'otra'

export type Lado = 'izquierdo' | 'derecho' | 'ambos' | 'no_aplica'
export type EstadoLesion = 'activa' | 'en_recuperacion' | 'cronica' | 'resuelta'

export interface Lesion {
  id: string
  zona: ZonaCorporal
  lado: Lado
  descripcion: string
  estado: EstadoLesion
  /** 0 = sin dolor, 10 = máximo */
  dolor: number
  fechaInicio?: string
  /** Movimientos a evitar (texto libre por ahora; el motor de reglas los usará después). */
  evitar: string[]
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

export type Equipamiento =
  | 'barra'
  | 'mancuernas'
  | 'kettlebell'
  | 'banda_elastica'
  | 'barra_dominadas'
  | 'banco'
  | 'rack'
  | 'polea'
  | 'trx'
  | 'peso_corporal'

export interface Ambiente {
  lugar: 'gimnasio' | 'casa' | 'mixto'
  equipamiento: Equipamiento[]
}

export type Temporada = 'pretemporada' | 'temporada' | 'transicion' | 'fuera_temporada'
export type ObjetivoFoco = 'fuerza' | 'potencia' | 'resistencia' | 'movilidad' | 'prevencion'

export interface Foco {
  temporada: Temporada
  objetivos: ObjetivoFoco[]
  proximaCarrera?: string
}

export interface Disponibilidad {
  diasGym: DiaSemana[]
  minutosPorSesion: number
  diasBici: DiaSemana[]
}

export type TipoBloque = 'calentamiento' | 'principal' | 'accesorio' | 'core' | 'movilidad' | 'vuelta_calma'

export interface EjercicioPlan {
  id: string
  nombre: string
  bloque: TipoBloque
  series: number
  repeticiones: string
  descansoSeg?: number
  notas?: string
}

export interface SesionPlan {
  dia: DiaSemana
  titulo: string
  ejercicios: EjercicioPlan[]
}

export interface PlanSemanal {
  id: string
  /** Lunes de la semana, YYYY-MM-DD */
  semanaInicio: string
  creadoEn: string
  sesiones: SesionPlan[]
}

export interface SerieRegistrada {
  repeticiones: number
  cargaKg?: number
}

export interface EjercicioRegistrado {
  ejercicioId: string
  nombre: string
  series: SerieRegistrada[]
}

export interface RegistroSesion {
  id: string
  fecha: string
  planId?: string
  dia?: DiaSemana
  /** Esfuerzo percibido 1–10 */
  rpe?: number
  duracionMin?: number
  ejercicios: EjercicioRegistrado[]
  notas?: string
}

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
  }
}
