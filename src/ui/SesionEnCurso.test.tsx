import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DatosApp, RegistroSesion } from '../domain/types'
import { generarPlan } from '../motor/generar'
import { guardarRegistro } from '../motor/progresion'
import { datosPrueba } from '../motor/prueba-utils'
import { SesionEnCurso } from './SesionEnCurso'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('Sesión en curso: registro por serie (APP-10)', () => {
  let div: HTMLDivElement
  let root: Root
  beforeEach(() => {
    div = document.createElement('div')
    document.body.appendChild(div)
    root = createRoot(div)
  })
  afterEach(() => {
    act(() => root.unmount())
    div.remove()
  })

  function preparar() {
    let d: DatosApp = datosPrueba({ nivel: 'intermedio' })
    const plan = generarPlan(d, { semanaInicio: '2026-12-14', ahora: new Date(2026, 11, 14) })
    d = { ...d, planes: [plan] }
    const sesion = plan.sesiones[0]
    const ep = sesion.ejercicios.find((e) => e.cargable && e.unidad === 'reps')!
    ep.cargaKg ??= 20
    return { d, plan, sesion, ep }
  }

  function montar(d: DatosApp, existente?: RegistroSesion) {
    const plan = d.planes[0]
    const sesion = plan.sesiones[0]
    const fns = { onBorrador: vi.fn(), onTerminar: vi.fn(), onCerrar: vi.fn(), onDescanso: vi.fn(), onNotaFija: vi.fn() }
    act(() => root.render(<SesionEnCurso datos={d} plan={plan} sesion={sesion} existente={existente} {...fns} />))
    return fns
  }

  it('marcar una serie la guarda como hecha, arranca el descanso y la sesión se termina con completada automática', () => {
    const { d, sesion } = preparar()
    const fns = montar(d)
    expect(fns.onBorrador).not.toHaveBeenCalled()
    const check = div.querySelector<HTMLButtonElement>('button[aria-label="Marcar serie 1 como hecha"]')!
    act(() => check.click())
    expect(fns.onDescanso).toHaveBeenCalledTimes(1)
    const borrador = fns.onBorrador.mock.calls.at(-1)![0] as RegistroSesion
    expect(borrador.ejercicios[0].series![0].hecha).toBe(true)
    expect(borrador.ejercicios[0].valores).toHaveLength(1)
    expect(borrador.completada).toBe('parcial')
    const terminar = [...div.querySelectorAll('button')].find((b) => b.textContent === 'Terminar sesión')!
    act(() => terminar.click())
    const final = fns.onTerminar.mock.calls[0][0] as RegistroSesion
    expect(final.sesionId).toBe(sesion.id)
    expect(final.ejercicios[0].series![0].hecha).toBe(true)
  })

  it('muestra «la última vez» con lo registrado en otra sesión y la nota de ese día', () => {
    const { d: d0, plan, ep } = preparar()
    const otra = plan.sesiones.find((s) => s.id !== plan.sesiones[0].id)!
    const d = guardarRegistro(
      { ...d0, notasEjercicio: { [ep.ejercicioId]: 'asiento en 4' } },
      {
        id: 'viejo',
        planId: 'plan-anterior',
        sesionId: otra.id,
        fecha: '2026-12-07',
        completada: 'si',
        ejercicios: [
          {
            ejercicioId: ep.ejercicioId,
            espacio: ep.espacio,
            valores: [],
            nota: 'me dolió el agarre',
            series: [{ tipo: 'trabajo', valor: 7, cargaKg: 17.5, rpe: 8, hecha: true }],
          },
        ],
      },
    )
    montar(d)
    const texto = div.textContent!
    expect(texto).toContain('La última vez')
    expect(texto).toContain('17,5 kg × 7 @8')
    expect(texto).toContain('me dolió el agarre')
    expect(texto).toContain('asiento en 4')
  })

  it('una serie muy por debajo del rango sugiere bajar la carga y «Aplicar» la pone en las series que faltan', () => {
    const { d, ep, sesion } = preparar()
    const fns = montar(d)
    const i = sesion.ejercicios.indexOf(ep)
    const fieldset = div.querySelectorAll('fieldset.ejercicio-en-curso')[i]
    const filas = fieldset.querySelectorAll('.series-registro li')
    const reps = filas[0].querySelectorAll('input')[1] as HTMLInputElement
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      set.call(reps, String(ep.rangoMin - 3))
      reps.dispatchEvent(new Event('input', { bubbles: true }))
    })
    act(() => fieldset.querySelector<HTMLButtonElement>('button[aria-label="Marcar serie 1 como hecha"]')!.click())
    expect(fieldset.querySelector('.sugerencia')!.textContent).toMatch(/Baja a .* kg \(−10 %\)/)
    act(() => [...fieldset.querySelectorAll('button')].find((b) => b.textContent === 'Aplicar')!.click())
    const reg = fns.onBorrador.mock.calls.at(-1)![0] as RegistroSesion
    const series = reg.ejercicios[i].series!
    expect(series[1].cargaKg).toBeLessThan(ep.cargaKg!)
    expect(series[0].cargaKg).toBe(ep.cargaKg)
  })
})
