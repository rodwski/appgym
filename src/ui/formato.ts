import type { Unidad } from '../domain/types'
import { desdeIso } from '../motor/fechas'

export const UNIDAD_CORTA: Record<Unidad, string> = {
  reps: 'reps',
  reps_lado: 'reps/lado',
  segundos: 's',
  segundos_lado: 's/lado',
  metros: 'm',
  intervalos: 's',
  circuito: 's',
}

export const fechaLarga = (s: string) => desdeIso(s).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' })
export const kgTexto = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')} kg`

