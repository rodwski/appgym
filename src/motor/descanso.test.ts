import { describe, expect, it } from 'vitest'
import { TABLA } from './dosis'
import { ajustar, formatoReloj, iniciar, pausar, reanudar, reiniciar, restante, segundosDescanso, terminado, tocaAvisoPrevio } from './descanso'

describe('segundos de descanso desde la dosis', () => {
  it.each([
    ['90 s', 90],
    ['2 min', 120],
    ['2–3 min', 120],
    ['60–90 s', 60],
    ['40 s suave', 40],
    ['2 min entre rondas', 120],
    ['90–120 s caminando', 90],
    ['20 s', 20],
    ['sin pausa', null],
  ])('%s → %s', (texto, seg) => expect(segundosDescanso(texto)).toBe(seg))

  it('entiende todos los descansos de la tabla §6.1', () => {
    for (const tabla of Object.values(TABLA))
      for (const f of Object.values(tabla)) {
        if (f.descanso !== 'sin pausa') expect(segundosDescanso(f.descanso), f.descanso).toBeGreaterThan(0)
      }
  })
})

describe('temporizador de descanso', () => {
  const T0 = 1_000_000
  it('cuenta hacia atrás con la hora real y termina en 0', () => {
    const t = iniciar('Sentadilla', 90, T0)
    expect(restante(t, T0)).toBe(90)
    expect(restante(t, T0 + 30_500)).toBe(60)
    expect(terminado(t, T0 + 89_999)).toBe(false)
    expect(terminado(t, T0 + 90_000)).toBe(true)
    expect(restante(t, T0 + 200_000)).toBe(0)
  })
  it('se ajusta de a 15 s sin bajar de 0', () => {
    let t = iniciar('x', 30, T0)
    t = ajustar(t, 15, T0)
    expect(restante(t, T0)).toBe(45)
    t = ajustar(ajustar(ajustar(t, -15, T0), -15, T0), -15, T0)
    expect(restante(t, T0)).toBe(0)
    expect(terminado(t, T0)).toBe(true)
  })
  it('se pausa, se ajusta en pausa y se reanuda', () => {
    let t = pausar(iniciar('x', 60, T0), T0 + 20_000)
    expect(restante(t, T0 + 999_999)).toBe(40)
    t = ajustar(t, 15, T0 + 999_999)
    t = reanudar(t, T0 + 1_000_000)
    expect(restante(t, T0 + 1_010_000)).toBe(45)
  })
  it('repetir vuelve al descanso indicado', () => {
    const t = reiniciar(ajustar(iniciar('x', 60, T0), 15, T0), T0 + 5_000)
    expect(restante(t, T0 + 5_000)).toBe(60)
  })
  it('formato de reloj', () => {
    expect(formatoReloj(125)).toBe('2:05')
    expect(formatoReloj(0)).toBe('0:00')
  })
})

describe('aviso previo a los 10 s (APP-13)', () => {
  it('toca una vez al bajar a 10 s si antes había más', () => {
    expect(tocaAvisoPrevio(true, 11)).toBe(false)
    expect(tocaAvisoPrevio(true, 10)).toBe(true)
    expect(tocaAvisoPrevio(true, 3)).toBe(true)
    expect(tocaAvisoPrevio(false, 10)).toBe(false)
  })
  it('no toca al terminar (ahí va el aviso de fin)', () => {
    expect(tocaAvisoPrevio(true, 0)).toBe(false)
  })
})
