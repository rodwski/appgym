/**
 * Modelo de datos de APPGYM.
 * Todo se guarda solo en el teléfono. Fechas en formato ISO (YYYY-MM-DD o ISO completo).
 *
 * v2: el perfil usa los mismos valores que el motor de reglas (APP-1):
 * nivel de gimnasio, 6 zonas de lesión con estado actual/pasada, 4 ambientes,
 * foco principal y días en bici marcados como suaves o fuertes.
 *
 * v3: cambios a mano en las sesiones (ejercicios fijados, quitados y agregados), APP-5.
 *
 * v4: equipo exacto (piezas y pesos) y ajustes del plan (reglas v2, APP-6).
 *
 * v5: historial del test de condición (reglas v2 §11, APP-7).
 *
 * v6: ajustes del aviso del temporizador de descanso (sonido, vibración, aviso previo), APP-13.
 *
 * v7: lesiones por grado (tipo, dolor 0–10, alarma, readaptación, semáforo del dolor) y experiencia
 * previa del piloto (reglas v3 §1, §2 y §4, APP-9). Las reglas v3 lo llaman «esquema v6»: acá es v7
 * porque APP-13 ya usó el 6. Todos los campos nuevos son opcionales: sin ellos el plan es igual al de v6.
 *
 * v8: registro por serie (peso, valor, RPE y dolor de cada serie, marcada al terminarla), notas por
 * ejercicio y estancamiento (reglas v3 §3 y §4.3, APP-10). Los registros viejos pasan a series sin
 * perder `valores`, `cargaKg`, `rpe` ni `dolor`.
 */

export const SCHEMA_VERSION = 8 as const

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
  /** Experiencia previa (reglas v3 §2). Sin valor = `nuevo` (plan igual al de v6). */
  experiencia?: Experiencia
}

// ───────────────────────── Experiencia previa (reglas v3 §2) ─────────────────────────

export type MesesContinuos = 0 | 1 | 3 | 6 | 12
export type SemanasSinEntrenar = 0 | 2 | 5
export type CategoriaExperiencia = 'nuevo' | 'retoma' | 'entrenado'

export interface CargaDeclarada {
  cargaKg: number
  reps: number
  rpe?: number
  /** YYYY-MM-DD */
  fecha: string
}

export interface Experiencia {
  mesesContinuos: MesesContinuos
  semanasSinEntrenar: SemanasSinEntrenar
  /** Lo que levanta hoy, por id de ejercicio (§2.5). */
  cargas: Record<string, CargaDeclarada>
  /** ISO completo. */
  declaradaEn: string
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

/** Reglas v3 §1.1: lo elige el piloto (lo que le dijo un profesional); la app no diagnostica. */
export type TipoLesion =
  | 'tendinopatia'
  | 'esguince'
  | 'desgarro'
  | 'contusion'
  | 'postoperatorio'
  | 'fractura'
  | 'luxacion'
  | 'dolor_inespecifico'
  | 'otro'

export const TIPOS_LESION: readonly TipoLesion[] = [
  'tendinopatia',
  'esguince',
  'desgarro',
  'contusion',
  'postoperatorio',
  'fractura',
  'luxacion',
  'dolor_inespecifico',
  'otro',
]

export const NOMBRE_TIPO_LESION: Record<TipoLesion, string> = {
  tendinopatia: 'Tendinopatía o tendinitis',
  esguince: 'Esguince',
  desgarro: 'Desgarro muscular',
  contusion: 'Contusión o golpe',
  postoperatorio: 'Operación (cirugía)',
  fractura: 'Fractura',
  luxacion: 'Luxación (se salió la articulación)',
  dolor_inespecifico: 'No sé / nadie me lo dijo',
  otro: 'Otro',
}

/** Grado de la lesión (reglas v3 §1.2). SC = sin calificar (igual que una lesión «actual» de v2). */
export type Grado = 'G0' | 'G1' | 'G2' | 'G3' | 'SC'
export type ColorDolor = 'verde' | 'amarillo' | 'rojo'

/** Reevaluación semanal de una lesión (reglas v3 §1.8). */
export interface EvaluacionLesion {
  /** YYYY-MM-DD */
  fecha: string
  reposo: number
  movimiento: number
  alarma: boolean
}

export interface Lesion {
  id: string
  zona: Zona
  estado: EstadoLesion
  lado: Lado
  descripcion: string
  /** true si la agregó la app porque se registró dolor en una sesión. */
  porDolorRegistrado?: boolean
  // v7 (reglas v3 §1): todos opcionales. Sin tipo o sin dolor = SC.
  tipo?: TipoLesion
  /** Dolor quieto, 0–10. */
  dolorReposo?: number
  /** Dolor al usar la zona, 0–10. */
  dolorMovimiento?: number
  /** Alguna señal de alarma (§1.1). */
  alarma?: boolean
  /** Desde cuándo (o fecha de la cirugía), YYYY-MM-DD. */
  inicio?: string
  /** Cirugía, fractura o luxación: un profesional autorizó entrenar la zona. */
  altaProfesional?: boolean
  /** Sigue ejercicios de su kinesiólogo: la app no agrega readaptación. */
  planKinesiologo?: boolean
  faseReadaptacion?: 1 | 2 | 3
  /** Semanas verdes seguidas en la fase actual (§1.6.5). */
  semanasVerdes?: number
  /** Reevaluaciones seguidas en el mismo grado (para «sin mejoría», §1.8). */
  semanasEnGrado?: number
  /** Grado mínimo por semáforo rojo (§1.7), hasta una semana entera verde. */
  gradoForzado?: 'G2' | 'G3'
  /** Grado mínimo por mejoría: baja como máximo un nivel por semana (§1.8). */
  gradoPiso?: 'G1' | 'G2'
  /** Fechas de sesiones rojas (para «2 rojos en 14 días»). */
  rojos?: string[]
  evaluaciones?: EvaluacionLesion[]
  /** Último plan cuya semana ya se cerró para esta lesión (cierre idempotente, §1.6.5). */
  cierre?: string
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

// ───────────────────────── Equipo exacto (reglas v2 §1) ─────────────────────────

/** Pesos de las piezas que los piden (reglas v2 §1.1). */
export interface PesosEquipo {
  /** Peso máximo de una mancuerna (se asume un par y saltos de 2 kg); pesosKg solo si son fijas. */
  mancuernas?: { pesoMaxKg: number; pesosKg?: number[] }
  /** Repetir el peso si hay dos iguales. */
  kettlebell?: { pesosKg: number[] }
  /** Kg totales de discos (la barra suma 20 kg aparte). */
  discos?: { totalKg: number }
  balon_medicinal?: { pesosKg: number[] }
}

export interface Equipo {
  /** Atajo con el que se pre-marcó (solo etiqueta). */
  atajo: LugarEntreno | null
  piezas: string[]
  pesos: PesosEquipo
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

// ───────────────────────── Ajustes del plan (reglas v2 §2–§10) ─────────────────────────

export type Division = 'automatica' | 'cuerpo_completo' | 'superior_inferior' | 'empuje_traccion_piernas'
export const NOMBRE_DIVISION: Record<Division, string> = {
  automatica: 'Automática (recomendada)',
  cuerpo_completo: 'Cuerpo completo',
  superior_inferior: 'Superior / inferior',
  empuje_traccion_piernas: 'Empuje / tracción / piernas',
}
export type FocoSecundario = Exclude<FocoPrincipal, 'carrera'>
export type ZonaEnfasis = 'core' | 'agarre' | 'piernas' | 'espalda' | 'hombros'
export const NOMBRE_ENFASIS: Record<ZonaEnfasis, string> = {
  core: 'Core',
  agarre: 'Agarre y antebrazo',
  piernas: 'Piernas',
  espalda: 'Espalda',
  hombros: 'Hombros',
}
export type Variedad = 'baja' | 'normal' | 'alta'
export type Ritmo = 'conservador' | 'normal' | 'agresivo'
export type FrecuenciaDescarga = 'automatica' | 3 | 4 | 5 | 6

export interface AjustesPlan {
  division: Division
  focoSecundario?: FocoSecundario
  /** Máximo 2 zonas. */
  enfasis: ZonaEnfasis[]
  variedad: Variedad
  calentamientoMin: 5 | 10
  vueltaCalmaMin: 0 | 5 | 10
  /** Minutos de un día concreto (20–120); sin valor usa minutosSesion. */
  minutosPorDia: Partial<Record<DiaSemana, number>>
  ritmo: Ritmo
  descarga: FrecuenciaDescarga
}

/** Valores por defecto: reproducen el plan de antes de los ajustes (reglas v2 §0, columna «Migración»). */
export const ajustesPorDefecto = (): AjustesPlan => ({
  division: 'automatica',
  enfasis: [],
  variedad: 'normal',
  calentamientoMin: 5,
  vueltaCalmaMin: 0,
  minutosPorDia: {},
  ritmo: 'normal',
  descarga: 'automatica',
})

// ───────────────────────── Plan ─────────────────────────

export type CodigoPlantilla = 'F1' | 'F2' | 'P' | 'P2' | 'R' | 'M' | 'T' | 'I1' | 'I2' | 'S1' | 'S2' | 'EMP' | 'TIR'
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
  | 'readaptacion'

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
  /** Pieza con la que se carga el ejercicio (reglas v2 §1.4), por ejemplo "kettlebell". */
  pieza?: string
  /** Ritmo conservador: semanas seguidas cumpliendo la condición de subir (reglas v2 §9). */
  semanasListo?: number
  /** Llegó al peso máximo del equipo: progresa por repeticiones y luego por tempo (reglas v2 §1.4). */
  tope?: { fase: 'reps' | 'tempo'; semanas: number }
  /** Tempo indicado, por ejemplo "3-0-1" (bajada lenta). */
  tempo?: string
  /** Reglas v3 §1.4: zonas por las que va con límites (G1) o con precaución (G0). */
  limites?: { zona: Zona; grado: 'G0' | 'G1' }[]
  /** Reglas v3 §1.6: ejercicio del bloque de readaptación. */
  readaptacion?: { zona: Zona; fase: 1 | 2 | 3 }
  /** Reglas v3 §1.7: semanas seguidas con dolor amarillo en el ejercicio. */
  semanasAmarillo?: number
  /** Reglas v3 §2.7: semanas de calibración que quedan (un fallo baja 10 % enseguida). */
  calibracion?: number
  /** Reglas v3 §3.6: semanas de carga seguidas sin mejor marca (cargables) o sin subir el objetivo (resto). */
  semanasSinMejora?: number
  /** Reglas v3 §3.6: reinicios por estancamiento en este mesociclo. */
  reinicios?: number
  /** Reglas v3 §3.6: estancado después del reinicio, se cambia al empezar el próximo mesociclo. */
  cambiarEnProximoMeso?: boolean
}

/** Calentamiento o vuelta a la calma de una sesión (reglas v2 §7). No se registra ni progresa. */
export interface BloqueExtra {
  minutos: number
  items: { ejercicioId?: string; texto: string }[]
  /** Calentamiento de 10 min: mostrar series de aproximación del primer principal con carga. */
  aproximacion?: boolean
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
  /** Minutos disponibles ese día. */
  minutos?: number
  calentamiento?: BloqueExtra
  vueltaCalma?: BloqueExtra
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

/** Una serie registrada (reglas v3 §3.1). */
export interface SerieRegistrada {
  /** La aproximación del calentamiento no cuenta para la progresión. */
  tipo: 'trabajo' | 'aproximacion'
  /** Repeticiones, segundos o metros según la unidad del ejercicio. */
  valor: number
  cargaKg?: number
  /** 1–10 en pasos de 0,5; opcional. */
  rpe?: number
  /** 0–10; solo en ejercicios con semáforo del dolor (§1.7). */
  dolor?: number
  hecha: boolean
  /** ISO completo: cuándo se marcó. */
  hechaEn?: string
  /** No hecha por dolor rojo. */
  motivo?: 'dolor'
}

export interface EjercicioRegistrado {
  ejercicioId: string
  espacio: number
  /** v8: fuente de verdad del registro. Los campos de abajo se derivan de acá (reglas v3 §3.3). */
  series?: SerieRegistrada[]
  /** v8: nota del día para este ejercicio (hasta 200 caracteres). El motor no la lee. */
  nota?: string
  /** Reps, segundos o metros logrados en cada serie hecha. */
  valores: number[]
  cargaKg?: number
  /** Esfuerzo percibido 1–10 del ejercicio. */
  rpe?: number
  /**
   * Zona donde hubo dolor que cuenta para sacar el ejercicio (v1 §1.4). En v7 solo se marca con
   * dolor ≥ 4 en una zona sin lesión o con dolor rojo (≥ 6) en una zona con lesión.
   */
  dolor?: Zona | null
  /** v7: dolor máximo 0–10 durante el ejercicio, en `dolorZona` (semáforo, reglas v3 §1.7). */
  dolorValor?: number
  dolorZona?: Zona
  /** v7: tuvo que parar el ejercicio por dolor (cuenta como rojo). */
  paroPorDolor?: boolean
}

/** Control del día siguiente (reglas v3 §1.7). */
export interface ControlDolor {
  zona: Zona
  valor: number
  /** YYYY-MM-DD */
  fecha: string
  color: ColorDolor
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
  /** v7: respuestas del día siguiente a esta sesión. */
  controlDolor?: ControlDolor[]
  /** v8: sesión empezada y todavía sin terminar (se registra serie por serie). */
  enCurso?: boolean
}

/** Largo máximo de las notas por ejercicio (reglas v3 §3.1). */
export const MAX_NOTA = 200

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
/** Primer índice de espacio del bloque de readaptación (reglas v3 §1.6.4). */
export const ESPACIO_READAPTACION = 200

// ───────────────────────── Test de condición (reglas v2 §11) ─────────────────────────

export type CodigoPrueba = 'T1' | 'T2' | 'T3' | 'T4' | 'T5'
export const CODIGOS_PRUEBA: readonly CodigoPrueba[] = ['T1', 'T2', 'T3', 'T4', 'T5']

export interface ResultadoPrueba {
  ejercicioId: string
  /** Repeticiones (por pierna en T3) o segundos. */
  valor: number
  puntaje: 0 | 1 | 2
}

export interface ResultadoRM {
  cargaKg: number
  reps: number
  rpe: number
  rmEstKg: number
}

export interface ResultadoTest {
  /** YYYY-MM-DD */
  fecha: string
  /** null = la prueba no se hizo (sin opción segura, sin equipo, dolor u omitida). */
  pruebas: Record<CodigoPrueba, ResultadoPrueba | null>
  /** RM estimado por ejercicio probado (§11.3). */
  rm: Record<string, ResultadoRM>
  /** null = menos de 3 pruebas: se mantiene el nivel declarado. */
  nivelSugerido: Nivel | null
  nivelConfirmado?: Nivel
  /** Zonas donde apareció dolor durante el test. */
  dolor?: Zona[]
  /**
   * RM (probados y transferidos, §11.5) que el piloto aceptó para fijar cargas iniciales.
   * Sin valor = no se aplicaron cargas.
   */
  rmAplicado?: Record<string, number>
  /** ISO completo: cuándo se confirmaron nivel y cargas. */
  aplicadoEn?: string
}

// ───────────────────────── Aviso del temporizador de descanso (APP-13) ─────────────────────────

export type VolumenAviso = 'bajo' | 'medio' | 'alto'
export type TonoAviso = 'pitidos' | 'campana' | 'ascendente'

export const VOLUMENES_AVISO: readonly VolumenAviso[] = ['bajo', 'medio', 'alto']
export const TONOS_AVISO: readonly TonoAviso[] = ['pitidos', 'campana', 'ascendente']

export const NOMBRE_VOLUMEN: Record<VolumenAviso, string> = { bajo: 'Bajo', medio: 'Medio', alto: 'Alto' }
export const NOMBRE_TONO: Record<TonoAviso, string> = {
  pitidos: 'Pitidos (3 pitidos iguales)',
  campana: 'Campana (ding-dong suave)',
  ascendente: 'Ascendente (agudo, se oye más en el gym)',
}

export interface AjustesTemporizador {
  /** Sonar al terminar el descanso. */
  sonido: boolean
  /** Vibrar al terminar el descanso. */
  vibracion: boolean
  volumen: VolumenAviso
  tono: TonoAviso
  /** Pitido o vibración corta cuando quedan 10 s. */
  avisoPrevio: boolean
}

/** Valores por defecto = aviso de APP-5 (vibra y suena 3 pitidos), sin aviso previo. */
export const temporizadorPorDefecto = (): AjustesTemporizador => ({
  sonido: true,
  vibracion: true,
  volumen: 'medio',
  tono: 'pitidos',
  avisoPrevio: false,
})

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
  /** Equipo exacto (v4). null = el del atajo de `ambiente.lugar`. */
  equipo: Equipo | null
  /** Ajustes del plan (v4). */
  ajustes: AjustesPlan
  /** Historial del test de condición (v5), del más viejo al más nuevo. */
  tests: ResultadoTest[]
  /** Aviso del temporizador de descanso (v6). */
  temporizador: AjustesTemporizador
  /** v8: nota fija de cada ejercicio, por id (por ejemplo, «asiento en 4»). */
  notasEjercicio: Record<string, string>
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
    equipo: null,
    ajustes: ajustesPorDefecto(),
    tests: [],
    temporizador: temporizadorPorDefecto(),
    notasEjercicio: {},
  }
}
