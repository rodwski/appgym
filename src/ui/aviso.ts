/**
 * Sonido y vibración sin internet: el tono se genera con Web Audio (no hay archivos que descargar).
 * El AudioContext se crea al tocar «Descanso» porque Chrome exige un gesto del usuario.
 */
let audio: AudioContext | null = null

export function prepararAviso() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    audio ??= new Ctx()
    if (audio.state === 'suspended') void audio.resume()
  } catch {
    audio = null
  }
}

function pitido() {
  if (!audio) return
  try {
    const t = audio.currentTime
    for (let k = 0; k < 3; k++) {
      const osc = audio.createOscillator()
      const vol = audio.createGain()
      osc.frequency.value = 880
      vol.gain.setValueAtTime(0.0001, t + k * 0.35)
      vol.gain.exponentialRampToValueAtTime(0.4, t + k * 0.35 + 0.02)
      vol.gain.exponentialRampToValueAtTime(0.0001, t + k * 0.35 + 0.25)
      osc.connect(vol).connect(audio.destination)
      osc.start(t + k * 0.35)
      osc.stop(t + k * 0.35 + 0.3)
    }
  } catch {
    /* sin audio */
  }
}

/** Avisa que terminó el descanso: vibra y suena si el teléfono lo permite. Devuelve qué se pudo usar. */
export function avisarFin(): { vibro: boolean } {
  let vibro = false
  try {
    vibro = typeof navigator.vibrate === 'function' && navigator.vibrate([400, 200, 400, 200, 400])
  } catch {
    vibro = false
  }
  pitido()
  return { vibro }
}
