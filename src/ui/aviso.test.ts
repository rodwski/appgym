import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { temporizadorPorDefecto, TONOS_AVISO, type AjustesTemporizador } from '../domain/types'
import { avisar, capacidades, GANANCIA, notasAviso, notasDe, prepararAviso, probarAviso, VIBRACION } from './aviso'

/** AudioContext falso: registra cada nota que se programa. */
class AudioFalso {
  static notas: { frecuencia: number; pico: number }[] = []
  state: AudioContextState = 'suspended'
  currentTime = 0
  destination = {}
  resume() {
    this.state = 'running'
    return Promise.resolve()
  }
  createOscillator() {
    const o = { type: 'sine', frequency: { value: 0 }, connect: (g: unknown) => g, start: () => {}, stop: () => {} }
    return o
  }
  createGain() {
    let pico = 0
    const g = {
      gain: {
        setValueAtTime: () => {},
        exponentialRampToValueAtTime: (v: number) => {
          if (v > 0.001) pico = v
        },
      },
      connect: () => {
        AudioFalso.notas.push({ frecuencia: NaN, pico })
      },
    }
    return g
  }
}

const aj = (c: Partial<AjustesTemporizador>): AjustesTemporizador => ({ ...temporizadorPorDefecto(), ...c })

describe('aviso del temporizador (APP-13)', () => {
  let vibrate: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    AudioFalso.notas = []
    vibrate = vi.fn(() => true)
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true })
    vi.stubGlobal('AudioContext', AudioFalso)
    await prepararAviso()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('por defecto se comporta como APP-5: vibra [400,200,400,200,400] y suena 3 pitidos de 880 Hz al volumen de antes', () => {
    expect(avisar(temporizadorPorDefecto(), 'fin')).toEqual({ sono: true, vibro: true })
    expect(vibrate).toHaveBeenCalledWith([400, 200, 400, 200, 400])
    expect(notasDe('pitidos', 'fin').map((n) => n.frecuencia)).toEqual([880, 880, 880])
    expect(AudioFalso.notas).toHaveLength(3)
    expect(AudioFalso.notas.every((n) => n.pico === 0.4)).toBe(true)
  })

  it.each([
    ['solo sonido', true, false],
    ['solo vibración', false, true],
    ['ambos', true, true],
    ['ninguno', false, false],
  ])('%s: usa exactamente lo elegido', (_n, sonido, vibracion) => {
    const r = avisar(aj({ sonido, vibracion }), 'fin')
    expect(r).toEqual({ sono: sonido, vibro: vibracion })
    expect(vibrate).toHaveBeenCalledTimes(vibracion ? 1 : 0)
    expect(AudioFalso.notas.length > 0).toBe(sonido)
  })

  it('el volumen cambia la fuerza del sonido', () => {
    avisar(aj({ volumen: 'bajo', vibracion: false }), 'fin')
    expect(AudioFalso.notas[0].pico).toBe(GANANCIA.bajo)
    AudioFalso.notas = []
    avisar(aj({ volumen: 'alto', vibracion: false }), 'fin')
    expect(AudioFalso.notas[0].pico).toBe(GANANCIA.alto)
    expect(GANANCIA.bajo).toBeLessThan(GANANCIA.medio)
    expect(GANANCIA.medio).toBeLessThan(GANANCIA.alto)
  })

  it('hay 3 tonos distintos y el aviso previo es un solo pitido o vibración corta', () => {
    const firmas = TONOS_AVISO.map((t) => JSON.stringify(notasDe(t, 'fin')))
    expect(new Set(firmas).size).toBe(3)
    for (const t of TONOS_AVISO) expect(notasDe(t, 'previo')).toHaveLength(1)
    avisar(temporizadorPorDefecto(), 'previo')
    expect(vibrate).toHaveBeenCalledWith(VIBRACION.previo)
    expect(AudioFalso.notas).toHaveLength(1)
  })

  it('«Probar aviso» da el aviso de fin con la combinación elegida', async () => {
    expect(await probarAviso(aj({ sonido: false }))).toEqual({ sono: false, vibro: true })
    expect(vibrate).toHaveBeenCalledWith(VIBRACION.fin)
  })

  it('si el navegador rechaza vibrar, lo informa en vez de fallar en silencio', () => {
    vibrate.mockReturnValue(false)
    const r = avisar(aj({ sonido: false }), 'fin')
    expect(r.vibro).toBe(false)
    expect(notasAviso(aj({ sonido: false }), capacidades(), r).join(' ')).toMatch(/no aceptó vibrar/)
  })
})

describe('notas para el piloto', () => {
  const todo = { sonido: true, vibracion: true }
  it('sin notas cuando todo funciona', () => {
    expect(notasAviso(temporizadorPorDefecto(), todo, { sono: true, vibro: true })).toEqual([])
  })
  it('navegador sin vibración', () => {
    expect(notasAviso(temporizadorPorDefecto(), { sonido: true, vibracion: false })[0]).toMatch(/no permite vibrar.*solo con sonido/)
    expect(notasAviso(aj({ sonido: false }), { sonido: true, vibracion: false })[0]).toMatch(/Activa el sonido/)
  })
  it('sonido y vibración apagados', () => {
    expect(notasAviso(aj({ sonido: false, vibracion: false }), todo)[0]).toMatch(/solo cambia la pantalla/)
  })
  it('sonido bloqueado al probar', () => {
    expect(notasAviso(temporizadorPorDefecto(), todo, { sono: false, vibro: true })[0]).toMatch(/bloqueó el sonido/)
  })
})
