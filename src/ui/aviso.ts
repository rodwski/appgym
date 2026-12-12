/**
 * Sonido y vibración sin internet: el tono se genera con Web Audio (no hay archivos que descargar).
 * El AudioContext se crea al tocar «Descanso» o «Probar aviso» porque Chrome exige un gesto del usuario.
 * APP-13: sonido, vibración, volumen, tono y aviso previo configurables (DatosApp.temporizador).
 */
import type { AjustesTemporizador, TonoAviso, VolumenAviso } from '../domain/types'

export type TipoAviso = 'fin' | 'previo'

export interface Nota {
  frecuencia: number
  /** Segundos desde el inicio del aviso. */
  inicio: number
  duracion: number
  forma: OscillatorType
}

/** Volumen máximo de cada nota. «Medio» = el volumen de APP-5. */
export const GANANCIA: Record<VolumenAviso, number> = { bajo: 0.12, medio: 0.4, alto: 0.9 }

/** Patrones de vibración (ms). El de fin es el de APP-5. */
export const VIBRACION: Record<TipoAviso, number[]> = { fin: [400, 200, 400, 200, 400], previo: [150] }

const nota = (frecuencia: number, inicio: number, duracion: number, forma: OscillatorType = 'sine'): Nota => ({ frecuencia, inicio, duracion, forma })

/** Notas de cada tono. «Pitidos» = los 3 pitidos de 880 Hz de APP-5. El aviso previo es un solo pitido corto. */
export function notasDe(tono: TonoAviso, tipo: TipoAviso): Nota[] {
  if (tipo === 'previo') {
    const f = tono === 'campana' ? 1047 : tono === 'ascendente' ? 660 : 880
    return [nota(f, 0, 0.15, tono === 'ascendente' ? 'square' : tono === 'campana' ? 'triangle' : 'sine')]
  }
  switch (tono) {
    case 'pitidos':
      return [0, 1, 2].map((k) => nota(880, k * 0.35, 0.25))
    case 'campana':
      return [nota(1047, 0, 0.7, 'triangle'), nota(784, 0.5, 0.9, 'triangle')]
    case 'ascendente':
      return [nota(660, 0, 0.18, 'square'), nota(880, 0.22, 0.18, 'square'), nota(1175, 0.44, 0.35, 'square')]
  }
}

/** La onda cuadrada suena más fuerte: se compensa para que «Medio» sea parecido en todos los tonos. */
const FACTOR_FORMA: Partial<Record<OscillatorType, number>> = { square: 0.45, triangle: 1 }

// ───────────────────────── Navegador ─────────────────────────

let audio: AudioContext | null = null

function claseAudio(): typeof AudioContext | undefined {
  if (typeof window === 'undefined') return undefined
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
}

/** Qué permite este navegador. */
export function capacidades(): { sonido: boolean; vibracion: boolean } {
  return {
    sonido: !!claseAudio(),
    vibracion: typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function',
  }
}

/** Crea o reanuda el audio. Llamar dentro de un toque del usuario. */
export function prepararAviso(): Promise<void> {
  try {
    const Ctx = claseAudio()
    if (!Ctx) return Promise.resolve()
    audio ??= new Ctx()
    if (audio.state === 'suspended') return audio.resume().catch(() => {})
  } catch {
    audio = null
  }
  return Promise.resolve()
}

function sonar(notas: Nota[], volumen: VolumenAviso): boolean {
  if (!audio) return false
  try {
    const t = audio.currentTime
    for (const n of notas) {
      const osc = audio.createOscillator()
      const vol = audio.createGain()
      osc.type = n.forma
      osc.frequency.value = n.frecuencia
      const pico = GANANCIA[volumen] * (FACTOR_FORMA[n.forma] ?? 1)
      vol.gain.setValueAtTime(0.0001, t + n.inicio)
      vol.gain.exponentialRampToValueAtTime(pico, t + n.inicio + 0.02)
      vol.gain.exponentialRampToValueAtTime(0.0001, t + n.inicio + n.duracion)
      osc.connect(vol).connect(audio.destination)
      osc.start(t + n.inicio)
      osc.stop(t + n.inicio + n.duracion + 0.05)
    }
    return audio.state === 'running'
  } catch {
    return false
  }
}

function vibrar(patron: number[]): boolean {
  try {
    return typeof navigator.vibrate === 'function' && navigator.vibrate(patron)
  } catch {
    return false
  }
}

export interface ResultadoAviso {
  /** Se pidió sonido y el audio estaba activo. */
  sono: boolean
  /** Se pidió vibración y el navegador la aceptó. */
  vibro: boolean
}

/** Avisa según los ajustes: solo suena / solo vibra / ambos / ninguno. */
export function avisar(ajustes: AjustesTemporizador, tipo: TipoAviso): ResultadoAviso {
  const vibro = ajustes.vibracion ? vibrar(VIBRACION[tipo]) : false
  const sono = ajustes.sonido ? sonar(notasDe(ajustes.tono, tipo), ajustes.volumen) : false
  return { sono, vibro }
}

/** «Probar aviso»: prepara el audio (es un toque del usuario) y da el aviso de fin. */
export async function probarAviso(ajustes: AjustesTemporizador): Promise<ResultadoAviso> {
  if (ajustes.sonido) await prepararAviso()
  return avisar(ajustes, 'fin')
}

/**
 * Notas claras para el piloto en vez de fallar en silencio.
 * Con `prueba` (resultado de «Probar aviso») avisa también si el teléfono no respondió.
 */
export function notasAviso(a: AjustesTemporizador, caps: { sonido: boolean; vibracion: boolean }, prueba?: ResultadoAviso): string[] {
  const out: string[] = []
  const puedeSonar = a.sonido && caps.sonido
  const puedeVibrar = a.vibracion && caps.vibracion
  if (!a.sonido && !a.vibracion) out.push('Sonido y vibración apagados: al terminar el descanso solo cambia la pantalla («¡A la serie!»).')
  if (a.vibracion && !caps.vibracion)
    out.push(
      puedeSonar
        ? 'Este navegador no permite vibrar (pasa en iPhone y en algunos navegadores). El aviso será solo con sonido.'
        : 'Este navegador no permite vibrar (pasa en iPhone y en algunos navegadores). Activa el sonido para tener aviso.',
    )
  if (a.sonido && !caps.sonido)
    out.push(puedeVibrar ? 'Este navegador no puede generar sonido. El aviso será solo con vibración.' : 'Este navegador no puede generar sonido. Activa la vibración para tener aviso.')
  if (prueba) {
    if (puedeVibrar && !prueba.vibro)
      out.push('El teléfono no aceptó vibrar. Revisa que la vibración esté activada en Android y que no estés en «No molestar» o ahorro de batería.')
    if (puedeSonar && !prueba.sono) out.push('El navegador bloqueó el sonido. Toca la pantalla y vuelve a probar.')
  }
  return out
}
