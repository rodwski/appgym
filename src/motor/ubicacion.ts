import type { ClaseSesion, CodigoPlantilla, DiaBici, Division, FocoPrincipal, FocoSecundario } from '../domain/types'

/** §4.2: sesiones según foco principal y cantidad de días (en orden de prioridad). */
export const REPARTO: Record<FocoPrincipal, Record<2 | 3 | 4 | 5, CodigoPlantilla[]>> = {
  fuerza: { 2: ['F1', 'F2'], 3: ['F1', 'P', 'F2'], 4: ['F1', 'P', 'F2', 'M'], 5: ['F1', 'P', 'F2', 'R', 'M'] },
  potencia: { 2: ['P', 'F1'], 3: ['P', 'F1', 'P2'], 4: ['P', 'F1', 'P2', 'M'], 5: ['P', 'F1', 'P2', 'F2', 'M'] },
  resistencia: { 2: ['F1', 'R'], 3: ['R', 'F1', 'R'], 4: ['R', 'F1', 'R', 'M'], 5: ['R', 'F1', 'R', 'P', 'M'] },
  movilidad: { 2: ['F1', 'M'], 3: ['M', 'F1', 'M'], 4: ['M', 'F1', 'M', 'R'], 5: ['M', 'F1', 'M', 'F2', 'M'] },
  tecnica: { 2: ['F1', 'T'], 3: ['T', 'F1', 'T'], 4: ['T', 'F1', 'T', 'P'], 5: ['T', 'F1', 'T', 'P', 'M'] },
  prevencion: { 2: ['F1', 'M'], 3: ['M', 'F1', 'M'], 4: ['M', 'F1', 'M', 'F2'], 5: ['M', 'F1', 'M', 'F2', 'R'] },
  carrera: { 2: ['P', 'R'], 3: ['P', 'F1', 'R'], 4: ['P', 'F1', 'R', 'M'], 5: ['P', 'F1', 'R', 'P2', 'M'] },
}

/** Reglas v2 §2.1: reparto con cuerpo completo. */
export const REPARTO_CC: Record<FocoPrincipal, Record<2 | 3 | 4 | 5, CodigoPlantilla[]>> = {
  fuerza: { 2: ['F1', 'F2'], 3: ['F1', 'P', 'F2'], 4: ['F1', 'P', 'F2', 'R'], 5: ['F1', 'P', 'F2', 'P2', 'R'] },
  potencia: { 2: ['P', 'F1'], 3: ['P', 'F1', 'P2'], 4: ['P', 'F1', 'P2', 'F2'], 5: ['P', 'F1', 'P2', 'F2', 'R'] },
  resistencia: { 2: ['F1', 'R'], 3: ['R', 'F1', 'R'], 4: ['R', 'F1', 'R', 'F2'], 5: ['R', 'F1', 'R', 'F2', 'P'] },
  movilidad: { 2: ['F1', 'F2'], 3: ['F1', 'R', 'F2'], 4: ['F1', 'R', 'F2', 'R'], 5: ['F1', 'R', 'F2', 'R', 'P'] },
  prevencion: { 2: ['F1', 'F2'], 3: ['F1', 'R', 'F2'], 4: ['F1', 'R', 'F2', 'R'], 5: ['F1', 'R', 'F2', 'R', 'P'] },
  tecnica: { 2: ['F1', 'P2'], 3: ['P2', 'F1', 'P'], 4: ['P2', 'F1', 'P', 'F2'], 5: ['P2', 'F1', 'P', 'F2', 'R'] },
  carrera: { 2: ['P', 'R'], 3: ['P', 'F1', 'R'], 4: ['P', 'F1', 'R', 'P2'], 5: ['P', 'F1', 'R', 'P2', 'F2'] },
}

/** Reglas v2 §2.1: sesión `X` del foco en las divisiones por grupo. */
const SESION_X: Record<FocoPrincipal, CodigoPlantilla> = {
  fuerza: 'M',
  potencia: 'P2',
  resistencia: 'R',
  movilidad: 'M',
  prevencion: 'M',
  tecnica: 'T',
  carrera: 'R',
}

/** Reglas v2 §4: sesión del foco secundario. */
export const SESION_SECUNDARIO: Record<FocoSecundario, CodigoPlantilla> = {
  fuerza: 'F2',
  potencia: 'P2',
  resistencia: 'R',
  movilidad: 'M',
  prevencion: 'M',
  tecnica: 'T',
}

/** Mínimo de días de cada división (reglas v2 §2). */
export const MIN_DIAS_DIVISION: Record<Division, number> = {
  automatica: 1,
  cuerpo_completo: 1,
  superior_inferior: 2,
  empuje_traccion_piernas: 3,
}

type Nivel3 = 'alta' | 'media' | 'baja'
export interface CargaGrupos {
  piernas: Nivel3
  empuje: Nivel3
  tiron: Nivel3
  saltos: boolean
}

/** Reglas v2 §3.1: carga por grupo de cada plantilla. */
export const GRUPOS: Record<CodigoPlantilla, CargaGrupos> = {
  F1: { piernas: 'alta', empuje: 'media', tiron: 'alta', saltos: false },
  F2: { piernas: 'alta', empuje: 'alta', tiron: 'media', saltos: false },
  P: { piernas: 'alta', empuje: 'media', tiron: 'baja', saltos: true },
  P2: { piernas: 'alta', empuje: 'media', tiron: 'baja', saltos: true },
  R: { piernas: 'media', empuje: 'media', tiron: 'media', saltos: false },
  M: { piernas: 'baja', empuje: 'baja', tiron: 'baja', saltos: false },
  T: { piernas: 'baja', empuje: 'baja', tiron: 'baja', saltos: false },
  I1: { piernas: 'alta', empuje: 'baja', tiron: 'baja', saltos: false },
  I2: { piernas: 'alta', empuje: 'baja', tiron: 'baja', saltos: true },
  S1: { piernas: 'baja', empuje: 'alta', tiron: 'alta', saltos: false },
  S2: { piernas: 'baja', empuje: 'alta', tiron: 'alta', saltos: false },
  EMP: { piernas: 'baja', empuje: 'alta', tiron: 'baja', saltos: false },
  TIR: { piernas: 'baja', empuje: 'baja', tiron: 'alta', saltos: false },
}

const GRUPOS_FUERZA = ['piernas', 'empuje', 'tiron'] as const

export function claseDe(p: CodigoPlantilla): ClaseSesion {
  const g = GRUPOS[p]
  if (GRUPOS_FUERZA.some((k) => g[k] === 'alta')) return 'DURA'
  if (GRUPOS_FUERZA.some((k) => g[k] === 'media')) return 'MEDIA'
  return 'SUAVE'
}

/** Reglas v2 §3.4: degradación cuando una sesión no entra. */
export function degradar(p: CodigoPlantilla): CodigoPlantilla | null {
  if (p === 'R') return 'M'
  if (p === 'S1' || p === 'S2' || p === 'EMP' || p === 'TIR') return 'M'
  return claseDe(p) === 'DURA' ? 'R' : null
}

export interface SesionUbicada {
  /** 0 = lunes … 6 = domingo */
  dia: number
  plantilla: CodigoPlantilla
  /** Plantilla pedida por el reparto antes de una degradación. */
  original: CodigoPlantilla
  despuesDeAndar: boolean
}

export interface EntradaUbicacion {
  sesiones: CodigoPlantilla[]
  diasGym: number[]
  diasBici: { dia: number; tipo: DiaBici['tipo'] }[]
  edad?: number
  /** Día de carrera dentro de la semana (0–6), si hay. */
  diaCarrera?: number
  /** Reglas v2 §3.2.4: máximo 3 días seguidos exigentes (solo divisiones por grupo). */
  limitarSeguidos?: boolean
  /** Minutos del día (reglas v2 §8). */
  minutos?: (dia: number) => number
  /** Minutos para la tabla de recorte (reglas v2 §7.3); < 20 solo admite sesiones suaves. */
  minutosTabla?: (dia: number) => number
}

const mod7 = (n: number) => ((n % 7) + 7) % 7
const distancia = (a: number, b: number) => {
  const d = Math.abs(a - b) % 7
  return Math.min(d, 7 - d)
}

/** §5: ubica las sesiones en la semana respetando los días en bici. */
export function ubicar(e: EntradaUbicacion): { ubicadas: SesionUbicada[]; avisos: string[] } {
  const bici = new Map(e.diasBici.map((b) => [b.dia, b.tipo]))
  if (e.diaCarrera !== undefined) bici.set(e.diaCarrera, 'fuerte')
  const fuerte = (d: number) => bici.get(mod7(d)) === 'fuerte'
  const suave = (d: number) => bici.get(mod7(d)) === 'suave'
  const sepDuras = (e.edad ?? 0) >= 50 ? 3 : 2
  const ubicadas: SesionUbicada[] = []
  const avisos: string[] = []
  const libres = new Set(e.diasGym)

  const cumple = (d: number, p: CodigoPlantilla): boolean => {
    const clase = claseDe(p)
    const g = GRUPOS[p]
    if (fuerte(d + 1) && clase !== 'SUAVE') return false
    if (fuerte(d) && clase !== 'SUAVE') return false
    if (fuerte(d - 1) && g.saltos) return false
    if (e.minutosTabla && e.minutosTabla(d) < 20 && clase !== 'SUAVE') return false
    // v2 §3.2.3: dos sesiones con «alta» en el mismo grupo separadas 48 h (72 h con 50 años o más).
    for (const u of ubicadas) {
      const gu = GRUPOS[u.plantilla]
      if (GRUPOS_FUERZA.some((k) => g[k] === 'alta' && gu[k] === 'alta') && distancia(u.dia, d) < sepDuras) return false
    }
    if (e.limitarSeguidos && clase !== 'SUAVE') {
      const exigentes = new Set([...ubicadas.filter((u) => claseDe(u.plantilla) !== 'SUAVE').map((u) => u.dia), d])
      let seguidos = 1
      for (let x = d + 1; exigentes.has(mod7(x)) && seguidos < 7; x++) seguidos++
      for (let x = d - 1; exigentes.has(mod7(x)) && seguidos < 7; x--) seguidos++
      if (seguidos > 3) return false
    }
    if (e.diaCarrera !== undefined) {
      // §7: sin piernas «alta» en los 3 días previos a la carrera; después de la carrera, solo M.
      if (g.piernas === 'alta' && d < e.diaCarrera && e.diaCarrera - d <= 3) return false
      if (d > e.diaCarrera && p !== 'M') return false
    }
    // §5.2.7: debe quedar al menos un día sin gimnasio ni bici fuerte.
    const ocupados = new Set([...ubicadas.map((u) => u.dia), d])
    let libresCompletos = 0
    for (let x = 0; x < 7; x++) if (!ocupados.has(x) && !fuerte(x)) libresCompletos++
    return libresCompletos >= 1
  }

  const puntaje = (d: number, p: CodigoPlantilla): number => {
    const clase = claseDe(p)
    let s = 0
    if (suave(d + 1) && clase === 'DURA') s -= 2
    if (suave(d)) s -= 1
    if (fuerte(d - 1) && (p === 'F1' || p === 'F2')) s += 1
    if (clase === 'DURA' && !bici.has(d) && !bici.has(mod7(d - 1)) && !bici.has(mod7(d + 1))) s += 2
    if (clase === 'SUAVE' && fuerte(d + 1)) s += 2
    // Reglas v2 §3.3
    const g = GRUPOS[p]
    const algunaAlta = GRUPOS_FUERZA.some((k) => g[k] === 'alta')
    if (fuerte(d - 1) && g.piernas === 'baja' && (g.empuje === 'alta' || g.tiron === 'alta')) s += 2
    if (e.minutos) {
      const m = e.minutos(d)
      if (m >= 60 && algunaAlta) s += 1
      if (m < 30 && algunaAlta) s -= 2
      if (m < 45 && clase === 'SUAVE') s += 1
    }
    return s
  }

  for (const pedida of e.sesiones) {
    let p: CodigoPlantilla | null = pedida
    let opciones: number[] = []
    while (p) {
      const actual: CodigoPlantilla = p
      opciones = [...libres].filter((d) => cumple(d, actual))
      if (opciones.length) break
      p = degradar(actual)
    }
    if (!p || opciones.length === 0) {
      avisos.push(`No entró la sesión ${pedida} sin chocar con tus días en bici.`)
      continue
    }
    const elegido: CodigoPlantilla = p
    opciones.sort((a, b) => puntaje(b, elegido) - puntaje(a, elegido) || a - b)
    const d = opciones[0]
    libres.delete(d)
    ubicadas.push({ dia: d, plantilla: elegido, original: pedida, despuesDeAndar: fuerte(d) })
  }
  ubicadas.sort((a, b) => a.dia - b.dia)
  return { ubicadas, avisos }
}

export function reparto(foco: FocoPrincipal, n: number, division: Division = 'automatica', secundario?: FocoSecundario): CodigoPlantilla[] {
  const k = Math.max(2, Math.min(5, n)) as 2 | 3 | 4 | 5
  const potente = foco === 'potencia' || foco === 'carrera'
  if (division === 'superior_inferior' || division === 'empuje_traccion_piernas') {
    const piernas: CodigoPlantilla[] = potente ? ['I2', 'I1'] : ['I1', 'I2']
    const fila: CodigoPlantilla[] =
      division === 'superior_inferior' ? [piernas[0], 'S1', piernas[1], 'S2'] : [piernas[0], 'TIR', 'EMP', piernas[1]]
    const x = secundario ? SESION_SECUNDARIO[secundario] : SESION_X[foco]
    return [...fila, x].slice(0, k)
  }
  const fila = [...(division === 'cuerpo_completo' ? REPARTO_CC : REPARTO)[foco][k]]
  // Reglas v2 §4: con 3 o más días, la última sesión pasa a la del foco secundario (si no está ya).
  if (secundario && k >= 3) {
    const s = SESION_SECUNDARIO[secundario]
    if (!fila.includes(s)) fila[fila.length - 1] = s
  }
  return fila
}
