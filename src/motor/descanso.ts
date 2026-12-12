/**
 * Temporizador de descanso entre series (APP-5). Lógica pura: el estado guarda la hora
 * de término, así sigue siendo exacto aunque el navegador frene los intervalos en segundo plano.
 */

/** Segundos de descanso a partir del texto de la dosis ("90 s", "2–3 min", "60–90 s"…). Usa el mínimo del rango. */
export function segundosDescanso(texto: string): number | null {
  const m = texto.match(/(\d+(?:[.,]\d+)?)\s*(?:[–-]\s*\d+(?:[.,]\d+)?\s*)?(min|s)\b/)
  if (!m) return null
  const n = Number(m[1].replace(',', '.'))
  const seg = Math.round(m[2] === 'min' ? n * 60 : n)
  return seg > 0 ? seg : null
}

export const PASO_AJUSTE = 15
const MAXIMO = 15 * 60

export interface EstadoTemporizador {
  /** Nombre del ejercicio, para mostrarlo. */
  etiqueta: string
  /** Descanso indicado, para "Repetir". */
  inicial: number
  /** Corriendo: momento de término (ms). */
  terminaEn: number | null
  /** En pausa: segundos que faltaban. */
  restantePausa: number | null
}

export function iniciar(etiqueta: string, segundos: number, ahora: number): EstadoTemporizador {
  const s = Math.min(MAXIMO, Math.max(1, segundos))
  return { etiqueta, inicial: s, terminaEn: ahora + s * 1000, restantePausa: null }
}

/** Segundos que faltan (redondeado hacia arriba; 0 = terminó). */
export function restante(t: EstadoTemporizador, ahora: number): number {
  if (t.restantePausa !== null) return t.restantePausa
  return Math.max(0, Math.ceil(((t.terminaEn ?? ahora) - ahora) / 1000))
}

export const terminado = (t: EstadoTemporizador, ahora: number) => restante(t, ahora) === 0

/** Suma o resta segundos (±15). Nunca baja de 0 ni pasa de 15 minutos. */
export function ajustar(t: EstadoTemporizador, delta: number, ahora: number): EstadoTemporizador {
  const r = Math.min(MAXIMO, Math.max(0, restante(t, ahora) + delta))
  if (t.restantePausa !== null) return { ...t, restantePausa: r }
  return { ...t, terminaEn: ahora + r * 1000 }
}

export function pausar(t: EstadoTemporizador, ahora: number): EstadoTemporizador {
  if (t.restantePausa !== null) return t
  return { ...t, terminaEn: null, restantePausa: restante(t, ahora) }
}

export function reanudar(t: EstadoTemporizador, ahora: number): EstadoTemporizador {
  if (t.restantePausa === null) return t
  return { ...t, terminaEn: ahora + t.restantePausa * 1000, restantePausa: null }
}

/** Aviso previo opcional (APP-13): segundos antes del final. */
export const AVISO_PREVIO_SEG = 10

/**
 * El aviso previo toca una sola vez al bajar a 10 s o menos. `armado` = ya se vio más de 10 s
 * en este descanso (si arranca con 10 s o menos, o se vuelve con el descanso ya terminado, no toca).
 */
export const tocaAvisoPrevio = (armado: boolean, seg: number) => armado && seg > 0 && seg <= AVISO_PREVIO_SEG

export const reiniciar = (t: EstadoTemporizador, ahora: number) => iniciar(t.etiqueta, t.inicial, ahora)

/** "1:05" */
export function formatoReloj(seg: number): string {
  const m = Math.floor(seg / 60)
  const s = seg % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
