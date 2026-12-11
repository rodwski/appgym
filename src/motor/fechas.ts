import { DIAS_SEMANA, type DiaSemana } from '../domain/types'

/** YYYY-MM-DD en hora local. */
export function iso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function desdeIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Lunes de la semana de la fecha dada. */
export function lunesDe(d: Date): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return iso(x)
}

export function sumarDias(s: string, n: number): string {
  const d = desdeIso(s)
  d.setDate(d.getDate() + n)
  return iso(d)
}

/** Diferencia en días (b − a). */
export function diasEntre(a: string, b: string): number {
  return Math.round((desdeIso(b).getTime() - desdeIso(a).getTime()) / 86400000)
}

export const indiceDia = (d: DiaSemana) => DIAS_SEMANA.indexOf(d)
export const diaDeIndice = (i: number): DiaSemana => DIAS_SEMANA[((i % 7) + 7) % 7]

export function fechaDeDia(semanaInicio: string, dia: DiaSemana): string {
  return sumarDias(semanaInicio, indiceDia(dia))
}
