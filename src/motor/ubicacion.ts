import type { ClaseSesion, CodigoPlantilla, DiaBici, FocoPrincipal } from '../domain/types'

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

export function claseDe(p: CodigoPlantilla): ClaseSesion {
  if (p === 'R') return 'MEDIA'
  if (p === 'M' || p === 'T') return 'SUAVE'
  return 'DURA'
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
    if (fuerte(d + 1) && clase !== 'SUAVE') return false
    if (fuerte(d) && clase !== 'SUAVE') return false
    if (fuerte(d - 1) && (p === 'P' || p === 'P2')) return false
    if (clase === 'DURA') {
      for (const u of ubicadas) if (claseDe(u.plantilla) === 'DURA' && distancia(u.dia, d) < sepDuras) return false
    }
    if (e.diaCarrera !== undefined) {
      // §7: sin DURAS en los 3 días previos a la carrera; después de la carrera, solo M.
      if (clase === 'DURA' && d < e.diaCarrera && e.diaCarrera - d <= 3) return false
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
    return s
  }

  const degradar = (p: CodigoPlantilla): CodigoPlantilla | null =>
    p === 'R' ? 'M' : claseDe(p) === 'DURA' ? 'R' : null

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

export function reparto(foco: FocoPrincipal, n: number): CodigoPlantilla[] {
  const k = Math.max(2, Math.min(5, n)) as 2 | 3 | 4 | 5
  return [...REPARTO[foco][k]]
}
