import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { temporizadorPorDefecto, type AjustesTemporizador } from '../domain/types'
import { iniciar } from '../motor/descanso'

vi.mock('./aviso', async (orig) => ({ ...(await orig<typeof import('./aviso')>()), avisar: vi.fn(() => ({ sono: true, vibro: true })) }))
const { avisar } = await import('./aviso')
const { Temporizador } = await import('./Temporizador')

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('Temporizador con aviso configurable (APP-13)', () => {
  let div: HTMLDivElement
  let root: Root

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
    vi.mocked(avisar).mockClear()
    div = document.createElement('div')
    document.body.appendChild(div)
    root = createRoot(div)
  })
  afterEach(() => {
    act(() => root.unmount())
    div.remove()
    vi.useRealTimers()
  })

  function montar(ajustes: AjustesTemporizador, onAjustes = vi.fn()) {
    act(() => root.render(<Temporizador estado={iniciar('Sentadilla', 30, 0)} onCambio={() => {}} onCerrar={() => {}} ajustes={ajustes} onAjustes={onAjustes} />))
    return onAjustes
  }
  const pasar = (ms: number) => act(() => vi.advanceTimersByTime(ms))

  it('con aviso previo: un aviso corto a los 10 s y el de fin a los 0 s, una vez cada uno', () => {
    const a = { ...temporizadorPorDefecto(), avisoPrevio: true }
    montar(a)
    pasar(19_000)
    expect(avisar).not.toHaveBeenCalled()
    pasar(1_500)
    expect(vi.mocked(avisar).mock.calls).toEqual([[a, 'previo']])
    pasar(15_000)
    expect(vi.mocked(avisar).mock.calls).toEqual([
      [a, 'previo'],
      [a, 'fin'],
    ])
  })

  it('sin aviso previo (por defecto) solo avisa al terminar', () => {
    montar(temporizadorPorDefecto())
    pasar(31_000)
    expect(vi.mocked(avisar).mock.calls).toEqual([[temporizadorPorDefecto(), 'fin']])
  })

  it('el atajo 🔔 abre los ajustes del aviso dentro del temporizador y guarda los cambios', () => {
    const onAjustes = montar(temporizadorPorDefecto())
    const atajo = div.querySelector<HTMLButtonElement>('button[aria-label="Ajustes del aviso"]')!
    act(() => atajo.click())
    const vibracion = [...div.querySelectorAll('label')].find((l) => l.textContent === 'Vibración')!.querySelector('input')!
    act(() => vibracion.click())
    expect(onAjustes).toHaveBeenCalledWith({ ...temporizadorPorDefecto(), vibracion: false })
  })
})
