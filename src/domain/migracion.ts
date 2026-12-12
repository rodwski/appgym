import {
  ajustesPorDefecto,
  DIAS_SEMANA,
  ESPACIO_AGREGADO,
  personalizacionVacia,
  temporizadorPorDefecto,
  TONOS_AVISO,
  VOLUMENES_AVISO,
  type AjustesPlan,
  type AjustesTemporizador,
  type CambioSesion,
  type DatosApp,
  type DiaSemana,
  type Equipo,
  type Experiencia,
  type TipoLesion,
  TIPOS_LESION,
  type FocoPrincipal,
  type Lesion,
  type LugarEntreno,
  type Personalizacion,
  type PesosEquipo,
  type ResultadoTest,
  type Zona,
  CODIGOS_PRUEBA,
  ZONAS,
} from './types'

type Crudo = Record<string, unknown>
const obj = (v: unknown): Crudo | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Crudo) : null)

const ZONA_V1: Record<string, Zona | undefined> = {
  rodilla: 'rodilla',
  hombro: 'hombro',
  espalda_baja: 'lumbar',
  muneca: 'muneca',
  tobillo: 'tobillo',
  cuello: 'cuello',
}

/**
 * v1 → v2. Criterio conservador: lesiones activas, en recuperación o crónicas pasan a "actual"
 * o "pasada" sin perder la descripción; los días en bici sin tipo se marcan como "fuerte".
 * v1 no tenía generador, así que sus planes y registros (solo de ejemplo) no se migran.
 */
/** Datos con el formato v2 (sin cambios a mano). */
export type DatosV2 = Omit<DatosApp, 'version' | 'personalizacion' | 'equipo' | 'ajustes' | 'tests' | 'temporizador'> & { version: 2 }
/** Datos con el formato v3 (sin equipo exacto ni ajustes del plan). */
export type DatosV3 = Omit<DatosApp, 'version' | 'equipo' | 'ajustes' | 'tests' | 'temporizador'> & { version: 3 }
/** Datos con el formato v4 (sin historial de tests). */
export type DatosV4 = Omit<DatosApp, 'version' | 'tests' | 'temporizador'> & { version: 4 }
/** Datos con el formato v5 (sin ajustes del aviso del temporizador). */
export type DatosV5 = Omit<DatosApp, 'version' | 'temporizador'> & { version: 5 }
/** Datos con el formato v6 (lesiones sin grado ni experiencia previa). */
export type DatosV6 = Omit<DatosApp, 'version'> & { version: 6 }

export function migrarV1(d: Crudo): DatosV2 {
  const notas: string[] = []
  const salud = obj(d.salud) ?? {}
  if (typeof salud.notas === 'string' && salud.notas) notas.push(salud.notas)
  const lesiones: Lesion[] = []
  for (const l of Array.isArray(salud.lesiones) ? salud.lesiones : []) {
    const x = obj(l)
    if (!x) continue
    const zona = ZONA_V1[String(x.zona)]
    const desc = typeof x.descripcion === 'string' ? x.descripcion : ''
    if (!zona) {
      notas.push(`Lesión en ${String(x.zona)}${desc ? `: ${desc}` : ''} (${String(x.estado)})`)
      continue
    }
    lesiones.push({
      id: typeof x.id === 'string' ? x.id : `lesion-${lesiones.length + 1}`,
      zona,
      estado: x.estado === 'activa' || x.estado === 'en_recuperacion' ? 'actual' : 'pasada',
      lado: (['izquierdo', 'derecho', 'ambos', 'no_aplica'].includes(String(x.lado)) ? x.lado : 'no_aplica') as Lesion['lado'],
      descripcion: desc,
    })
  }

  const p = obj(d.perfil)
  const amb = obj(d.ambiente)
  const foco = obj(d.foco)
  const disp = obj(d.disponibilidad)
  const objetivos = Array.isArray(foco?.objetivos) ? (foco!.objetivos as string[]) : []
  const lugar: LugarEntreno = amb?.lugar === 'gimnasio' ? 'gimnasio' : 'casa'

  return {
    version: 2,
    perfil: p
      ? {
          nombre: String(p.nombre ?? ''),
          pesoKg: typeof p.pesoKg === 'number' ? p.pesoKg : undefined,
          alturaCm: typeof p.alturaCm === 'number' ? p.alturaCm : undefined,
          disciplina: (['enduro', 'downhill', 'ambas'].includes(String(p.disciplina)) ? p.disciplina : 'enduro') as 'enduro',
          nivel: 'intermedio',
        }
      : null,
    salud: { lesiones, notas: notas.length ? notas.join('\n') : undefined },
    bicicleta: (obj(d.bicicleta) as DatosApp['bicicleta']) ?? null,
    ambiente: amb ? { lugar } : null,
    foco: foco
      ? {
          focoPrincipal: (objetivos[0] as FocoPrincipal) ?? 'fuerza',
          fechaCarrera: typeof foco.proximaCarrera === 'string' ? foco.proximaCarrera : undefined,
        }
      : null,
    disponibilidad: disp
      ? {
          diasGym: (Array.isArray(disp.diasGym) ? disp.diasGym : []) as DiaSemana[],
          minutosSesion: typeof disp.minutosPorSesion === 'number' ? disp.minutosPorSesion : 60,
          diasBici: ((Array.isArray(disp.diasBici) ? disp.diasBici : []) as DiaSemana[]).map((dia) => ({ dia, tipo: 'fuerte' as const })),
        }
      : null,
    planes: [],
    registros: [],
    videos: {},
  }
}

/** v2 → v3: agrega los cambios a mano vacíos; el plan y el historial quedan igual. */
export function migrarV2(d: DatosV2): DatosV3 {
  return { ...d, version: 3, personalizacion: personalizacionVacia() }
}

/**
 * v3 → v4 (reglas v2 §0, columna «Migración»): el equipo queda como el del atajo de
 * `ambiente.lugar` (equipo null = ese atajo) y los ajustes con los valores que dan el mismo plan.
 */
export function migrarV3(d: DatosV3): DatosV4 {
  return { ...d, version: 4, equipo: null, ajustes: ajustesPorDefecto() }
}

/** v4 → v5: historial de tests vacío (el test es opcional; el plan queda igual). */
export function migrarV4(d: DatosV4): DatosV5 {
  return { ...d, version: 5, tests: [] }
}

/** v5 → v6: aviso del temporizador con los valores de antes (vibra y suena); el resto queda igual. */
export function migrarV5(d: DatosV5): DatosV6 {
  return { ...d, version: 6, temporizador: temporizadorPorDefecto() }
}

/** Limpia los ajustes del aviso de un respaldo: lo que no es válido vuelve al valor por defecto. */
export function limpiarTemporizador(v: unknown): AjustesTemporizador {
  const o = obj(v)
  const def = temporizadorPorDefecto()
  if (!o) return def
  const si = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d)
  return {
    sonido: si(o.sonido, def.sonido),
    vibracion: si(o.vibracion, def.vibracion),
    volumen: VOLUMENES_AVISO.includes(o.volumen as never) ? (o.volumen as AjustesTemporizador['volumen']) : def.volumen,
    tono: TONOS_AVISO.includes(o.tono as never) ? (o.tono as AjustesTemporizador['tono']) : def.tono,
    avisoPrevio: si(o.avisoPrevio, def.avisoPrevio),
  }
}

const NIVELES = ['basico', 'intermedio', 'avanzado'] as const
const esNivel = (v: unknown): v is (typeof NIVELES)[number] => NIVELES.includes(v as never)

/**
 * Limpia el historial de tests de un respaldo: descarta tests sin fecha y valores no numéricos,
 * y los ejercicios que la biblioteca ya no tiene.
 */
export function limpiarTests(v: unknown, existe: (id: string) => boolean): ResultadoTest[] {
  const out: ResultadoTest[] = []
  for (const x of Array.isArray(v) ? v : []) {
    const t = obj(x)
    if (!t || typeof t.fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(t.fecha)) continue
    const pw = obj(t.pruebas) ?? {}
    const pruebas = {} as ResultadoTest['pruebas']
    for (const c of CODIGOS_PRUEBA) {
      const p = obj(pw[c])
      const valor = num(p?.valor, 0, 10000)
      pruebas[c] =
        p && typeof p.ejercicioId === 'string' && existe(p.ejercicioId) && valor !== undefined && [0, 1, 2].includes(p.puntaje as number)
          ? { ejercicioId: p.ejercicioId, valor, puntaje: p.puntaje as 0 | 1 | 2 }
          : null
    }
    const rm: ResultadoTest['rm'] = {}
    for (const [id, r] of Object.entries(obj(t.rm) ?? {})) {
      const o = obj(r)
      const cargaKg = num(o?.cargaKg, 0, 1000)
      const reps = num(o?.reps, 0, 100)
      const rpe = num(o?.rpe, 1, 10)
      const rmEstKg = num(o?.rmEstKg, 0, 2000)
      if (existe(id) && cargaKg !== undefined && reps !== undefined && rpe !== undefined && rmEstKg !== undefined) rm[id] = { cargaKg, reps, rpe, rmEstKg }
    }
    const r: ResultadoTest = { fecha: t.fecha, pruebas, rm, nivelSugerido: esNivel(t.nivelSugerido) ? t.nivelSugerido : null }
    if (esNivel(t.nivelConfirmado)) r.nivelConfirmado = t.nivelConfirmado
    const dolor = (Array.isArray(t.dolor) ? t.dolor : []).filter((z): z is Zona => ZONAS.includes(z as Zona))
    if (dolor.length) r.dolor = [...new Set(dolor)]
    const ap = obj(t.rmAplicado)
    if (ap) {
      const rmAplicado: Record<string, number> = {}
      for (const [id, kg] of Object.entries(ap)) {
        const n = num(kg, 0, 2000)
        if (existe(id) && n !== undefined) rmAplicado[id] = n
      }
      r.rmAplicado = rmAplicado
    }
    if (typeof t.aplicadoEn === 'string') r.aplicadoEn = t.aplicadoEn
    out.push(r)
  }
  return out
}

const LUGARES: readonly LugarEntreno[] = ['gimnasio', 'casa', 'sin_equipo', 'exterior']
const num = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : undefined
const listaKg = (v: unknown): number[] => (Array.isArray(v) ? v.map((x) => num(x, 0.5, 300)).filter((x): x is number => x !== undefined) : [])

/** Limpia el equipo de un respaldo: piezas del catálogo y pesos numéricos válidos. */
export function limpiarEquipo(v: unknown, piezasValidas: readonly string[]): Equipo | null {
  const o = obj(v)
  if (!o) return null
  const piezas = [...new Set((Array.isArray(o.piezas) ? o.piezas : []).filter((p): p is string => typeof p === 'string' && piezasValidas.includes(p)))]
  const pw = obj(o.pesos) ?? {}
  const pesos: PesosEquipo = {}
  const m = obj(pw.mancuernas)
  const mMax = num(m?.pesoMaxKg, 0.5, 300)
  if (m && mMax !== undefined) {
    const fijas = listaKg(m.pesosKg)
    pesos.mancuernas = fijas.length ? { pesoMaxKg: mMax, pesosKg: fijas } : { pesoMaxKg: mMax }
  }
  const kb = listaKg(obj(pw.kettlebell)?.pesosKg)
  if (kb.length) pesos.kettlebell = { pesosKg: kb }
  const discos = num(obj(pw.discos)?.totalKg, 0, 1000)
  if (discos !== undefined) pesos.discos = { totalKg: discos }
  const balon = listaKg(obj(pw.balon_medicinal)?.pesosKg)
  if (balon.length) pesos.balon_medicinal = { pesosKg: balon }
  return { atajo: LUGARES.includes(o.atajo as LugarEntreno) ? (o.atajo as LugarEntreno) : null, piezas, pesos }
}

/** Limpia los ajustes del plan de un respaldo: lo que no es válido vuelve al valor por defecto. */
export function limpiarAjustes(v: unknown): AjustesPlan {
  const o = obj(v)
  const def = ajustesPorDefecto()
  if (!o) return def
  const de = <T>(x: unknown, validos: readonly T[], d: T): T => (validos.includes(x as T) ? (x as T) : d)
  const minutosPorDia: AjustesPlan['minutosPorDia'] = {}
  const mpd = obj(o.minutosPorDia) ?? {}
  for (const dia of DIAS_SEMANA) {
    const n = num(mpd[dia], 20, 120)
    if (n !== undefined) minutosPorDia[dia] = n
  }
  const enfasis = [...new Set((Array.isArray(o.enfasis) ? o.enfasis : []).filter((z) => ['core', 'agarre', 'piernas', 'espalda', 'hombros'].includes(z as string)))].slice(0, 2) as AjustesPlan['enfasis']
  const sec = de(o.focoSecundario, ['fuerza', 'potencia', 'resistencia', 'movilidad', 'tecnica', 'prevencion'] as const, undefined)
  return {
    division: de(o.division, ['automatica', 'cuerpo_completo', 'superior_inferior', 'empuje_traccion_piernas'] as const, def.division),
    ...(sec ? { focoSecundario: sec } : {}),
    enfasis,
    variedad: de(o.variedad, ['baja', 'normal', 'alta'] as const, def.variedad),
    calentamientoMin: de(o.calentamientoMin, [5, 10] as const, def.calentamientoMin),
    vueltaCalmaMin: de(o.vueltaCalmaMin, [0, 5, 10] as const, def.vueltaCalmaMin),
    minutosPorDia,
    ritmo: de(o.ritmo, ['conservador', 'normal', 'agresivo'] as const, def.ritmo),
    descarga: de(o.descarga, ['automatica', 3, 4, 5, 6] as const, def.descarga),
  }
}

/**
 * Limpia la personalización de un respaldo: descarta entradas mal formadas o con
 * ejercicios que la biblioteca ya no tiene, para que el motor no falle.
 */
export function limpiarPersonalizacion(v: unknown, existe: (id: string) => boolean): Personalizacion {
  const o = obj(v)
  if (!o) return personalizacionVacia()
  const lista = (x: unknown, agregados: boolean): CambioSesion[] =>
    (Array.isArray(x) ? x : [])
      .map(obj)
      .filter(
        (c): c is Crudo =>
          !!c &&
          typeof c.sesion === 'string' &&
          typeof c.ejercicioId === 'string' &&
          Number.isInteger(c.espacio) &&
          (c.espacio as number) >= 0 &&
          (agregados ? (c.espacio as number) >= ESPACIO_AGREGADO : true) &&
          existe(c.ejercicioId),
      )
      .map((c) => ({ sesion: c.sesion as string, espacio: c.espacio as number, ejercicioId: c.ejercicioId as string }))
  return { fijados: lista(o.fijados, false), quitados: lista(o.quitados, false), agregados: lista(o.agregados, true) }
}

/**
 * v6 → v7 (reglas v3 §4.2 y §4.4). Las lesiones no cambian: sin tipo ni dolor quedan «sin calificar»
 * (una «actual» se comporta igual que antes y la app pide calificarla) y las «pasadas» quedan en G0.
 * El perfil queda sin experiencia (= `nuevo`, plan idéntico). No se pierde ningún dato.
 */
export function migrarV6(d: DatosV6): DatosApp {
  return { ...d, version: 7 }
}

const TIPOS_VALIDOS: readonly TipoLesion[] = TIPOS_LESION

/**
 * Limpia las lesiones de un respaldo: conserva los campos de v2 tal cual y descarta los campos v7
 * mal formados (dolor fuera de 0–10, tipo desconocido…). Lo descartado vuelve a «sin calificar».
 */
export function limpiarLesiones(v: unknown): Lesion[] {
  const out: Lesion[] = []
  for (const x of Array.isArray(v) ? v : []) {
    const o = obj(x)
    if (!o || !ZONAS.includes(o.zona as Zona)) continue
    const l: Lesion = {
      id: typeof o.id === 'string' ? o.id : `lesion-${out.length + 1}`,
      zona: o.zona as Zona,
      estado: o.estado === 'pasada' ? 'pasada' : 'actual',
      lado: ['izquierdo', 'derecho', 'ambos', 'no_aplica'].includes(o.lado as string) ? (o.lado as Lesion['lado']) : 'no_aplica',
      descripcion: typeof o.descripcion === 'string' ? o.descripcion : '',
    }
    if (o.porDolorRegistrado === true) l.porDolorRegistrado = true
    if (TIPOS_VALIDOS.includes(o.tipo as TipoLesion)) l.tipo = o.tipo as TipoLesion
    const d10 = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 10 ? Math.round(n) : undefined)
    const fecha = (f: unknown) => (typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f) ? f : undefined)
    const rep = d10(o.dolorReposo)
    const mov = d10(o.dolorMovimiento)
    if (rep !== undefined) l.dolorReposo = rep
    if (mov !== undefined) l.dolorMovimiento = mov
    for (const k of ['alarma', 'altaProfesional', 'planKinesiologo'] as const) if (typeof o[k] === 'boolean') l[k] = o[k] as boolean
    const ini = fecha(o.inicio)
    if (ini) l.inicio = ini
    if ([1, 2, 3].includes(o.faseReadaptacion as number)) l.faseReadaptacion = o.faseReadaptacion as 1 | 2 | 3
    for (const k of ['semanasVerdes', 'semanasEnGrado'] as const) {
      const n = o[k]
      if (typeof n === 'number' && Number.isInteger(n) && n >= 0) l[k] = n
    }
    if (o.gradoForzado === 'G2' || o.gradoForzado === 'G3') l.gradoForzado = o.gradoForzado
    if (o.gradoPiso === 'G1' || o.gradoPiso === 'G2') l.gradoPiso = o.gradoPiso
    if (typeof o.cierre === 'string') l.cierre = o.cierre
    if (Array.isArray(o.rojos)) l.rojos = o.rojos.map(fecha).filter((f): f is string => !!f)
    if (Array.isArray(o.evaluaciones)) {
      l.evaluaciones = o.evaluaciones
        .map(obj)
        .filter((e): e is Crudo => !!e && !!fecha(e.fecha) && d10(e.reposo) !== undefined && d10(e.movimiento) !== undefined)
        .map((e) => ({ fecha: e.fecha as string, reposo: d10(e.reposo)!, movimiento: d10(e.movimiento)!, alarma: e.alarma === true }))
    }
    out.push(l)
  }
  return out
}

/** Limpia la experiencia previa de un respaldo (reglas v3 §2.2). Inválida = sin experiencia (`nuevo`). */
export function limpiarExperiencia(v: unknown): Experiencia | undefined {
  const o = obj(v)
  if (!o) return undefined
  if (![0, 1, 3, 6, 12].includes(o.mesesContinuos as number) || ![0, 2, 5].includes(o.semanasSinEntrenar as number)) return undefined
  const cargas: Experiencia['cargas'] = {}
  for (const [id, c] of Object.entries(obj(o.cargas) ?? {})) {
    const x = obj(c)
    if (!x) continue
    const kg = x.cargaKg
    const reps = x.reps
    if (typeof kg !== 'number' || !(kg > 0) || kg > 500 || typeof reps !== 'number' || !Number.isInteger(reps) || reps < 1 || reps > 30) continue
    const rpe = typeof x.rpe === 'number' && x.rpe >= 5 && x.rpe <= 10 ? x.rpe : undefined
    cargas[id] = { cargaKg: kg, reps, ...(rpe !== undefined ? { rpe } : {}), fecha: typeof x.fecha === 'string' ? x.fecha : '' }
  }
  return {
    mesesContinuos: o.mesesContinuos as Experiencia['mesesContinuos'],
    semanasSinEntrenar: o.semanasSinEntrenar as Experiencia['semanasSinEntrenar'],
    cargas,
    declaradaEn: typeof o.declaradaEn === 'string' ? o.declaradaEn : '',
  }
}
