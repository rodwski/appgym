import { describe, expect, it } from 'vitest'
import type { DiaSemana } from '../domain/types'
import { ejercicio } from './biblioteca'
import { contactos, prescribir, TABLA } from './dosis'
import { generarPlan, limitesDuracion } from './generar'
import { datosPrueba } from './prueba-utils'
import { reparto, ubicar } from './ubicacion'

const S = '2026-12-14' // lunes

describe('cantidad y reparto de sesiones (§4)', () => {
  it('3 días con foco fuerza → F1, P, F2', () => {
    expect(reparto('fuerza', 3)).toEqual(['F1', 'P', 'F2'])
  })
  it('máximo 5 sesiones aunque haya más días', () => {
    const plan = generarPlan(datosPrueba({ diasGym: ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'], diasBici: [] }), { semanaInicio: S })
    expect(plan.sesiones.length).toBeLessThanOrEqual(5)
  })
  it('1 día → F1 reducida con aviso', () => {
    const plan = generarPlan(datosPrueba({ diasGym: ['mar'] }), { semanaInicio: S })
    expect(plan.sesiones).toHaveLength(1)
    expect(plan.sesiones[0].ejercicios.map((e) => e.espacio).every((i) => [0, 2, 3, 6].includes(i))).toBe(true)
    expect(plan.avisos).toContain('Con menos de 2 días el progreso es lento.')
  })
  it('2 días → aviso de 3–5 sesiones', () => {
    const plan = generarPlan(datosPrueba({ diasGym: ['lun', 'jue'] }), { semanaInicio: S })
    expect(plan.avisos).toContain('El plan está pensado para 3–5 sesiones.')
  })
  it('es determinista', () => {
    const a = generarPlan(datosPrueba(), { semanaInicio: S, ahora: new Date(0) })
    const b = generarPlan(datosPrueba(), { semanaInicio: S, ahora: new Date(0) })
    expect(a).toEqual(b)
  })
})

describe('ubicación respecto de la bici (§5)', () => {
  const todos = [0, 1, 2, 3, 4, 5, 6]
  it('nada DURO el día antes ni el mismo día de bici fuerte; sin potencia el día después', () => {
    for (const diaFuerte of todos) {
      const { ubicadas } = ubicar({ sesiones: ['F1', 'P', 'F2', 'R', 'M'], diasGym: todos, diasBici: [{ dia: diaFuerte, tipo: 'fuerte' }] })
      for (const u of ubicadas) {
        const clase = ['F1', 'F2', 'P', 'P2'].includes(u.plantilla) ? 'DURA' : u.plantilla === 'R' ? 'MEDIA' : 'SUAVE'
        if (u.dia === (diaFuerte + 6) % 7 || u.dia === diaFuerte) expect(clase).toBe('SUAVE')
        if (u.dia === (diaFuerte + 1) % 7) expect(['P', 'P2']).not.toContain(u.plantilla)
      }
    }
  })
  it('sesiones duras separadas 48 h (72 h con 50 años o más) y un día libre', () => {
    for (const edad of [30, 55]) {
      const { ubicadas } = ubicar({ sesiones: ['F1', 'P', 'F2', 'P2', 'M'], diasGym: todos, diasBici: [], edad })
      const duras = ubicadas.filter((u) => ['F1', 'F2', 'P', 'P2'].includes(u.plantilla)).map((u) => u.dia)
      for (const a of duras)
        for (const b of duras) {
          if (a === b) continue
          const d = Math.min(Math.abs(a - b), 7 - Math.abs(a - b))
          expect(d).toBeGreaterThanOrEqual(edad >= 50 ? 3 : 2)
        }
      expect(ubicadas.length).toBeLessThan(7)
    }
  })
  it('degrada una sesión dura que no entra y avisa en la sesión', () => {
    const plan = generarPlan(datosPrueba({ diasGym: ['vie'] as DiaSemana[], diasBici: [{ dia: 'sab', tipo: 'fuerte' }] }), { semanaInicio: S })
    expect(plan.sesiones[0].clase).toBe('SUAVE')
  })
  it('sesión el mismo día de bici fuerte: solo suave y "después de andar"', () => {
    const plan = generarPlan(datosPrueba({ diasGym: ['sab'], diasBici: [{ dia: 'sab', tipo: 'fuerte' }] }), { semanaInicio: S })
    expect(plan.sesiones[0].clase).toBe('SUAVE')
    expect(plan.sesiones[0].nota).toContain('después de andar')
  })
})

describe('volumen por nivel y bloque (§6)', () => {
  it('principal de fuerza según nivel', () => {
    for (const nivel of ['basico', 'intermedio', 'avanzado'] as const) {
      const plan = generarPlan(datosPrueba({ nivel }), { semanaInicio: S })
      const f1 = plan.sesiones.find((s) => s.plantilla === 'F1')!
      const p = f1.ejercicios.find((e) => e.espacio === 2)!
      const fila = TABLA.fuerza[nivel]
      expect(p.series).toBe(fila.series)
      expect([p.rangoMin, p.rangoMax]).toEqual(fila.r)
      expect(p.rpeMax).toBe(fila.rpe[1])
      expect(p.descanso).toBe(fila.descanso)
    }
  })
  it('espacio 5 de la sesión P usa "fuerza en sesión P"', () => {
    const plan = generarPlan(datosPrueba({ nivel: 'intermedio' }), { semanaInicio: S })
    const p = plan.sesiones.find((s) => s.plantilla === 'P')!
    const e = p.ejercicios.find((x) => x.espacio === 4)!
    expect(e.series).toBe(3)
    expect(e.rangoMax).toBe(5)
  })
  it('isométricos usan segundos y metros según nivel', () => {
    const plancha = ejercicio('plancha-lateral')
    expect(prescribir(plancha, 'core', { nivel: 'avanzado', conPrecaucion: false })).toMatchObject({ unidad: 'segundos_lado', rangoMin: 40, rangoMax: 45 })
    const granjero = ejercicio('paseo-granjero')
    expect(prescribir(granjero, 'accesorio', { nivel: 'basico', conPrecaucion: false }).rangoMin).toBe(20)
    expect(prescribir(ejercicio('empuje-trineo'), 'acondicionamiento', { nivel: 'avanzado', conPrecaucion: false }).rangoMin).toBe(25)
  })
  it('edad ≥ 50: potencia con una serie menos (mín. 2)', () => {
    const e = ejercicio('salto-cajon')
    expect(prescribir(e, 'potencia', { nivel: 'avanzado', edad: 55, conPrecaucion: false }).series).toBe(4)
    expect(prescribir(e, 'potencia', { nivel: 'basico', edad: 55, conPrecaucion: false }).series).toBe(2)
  })
  it('recorte por duración: nunca quita principales', () => {
    for (const minutos of [20, 35, 50, 65, 90]) {
      const { maxEspacios, maxActivacion } = limitesDuracion(minutos)
      const plan = generarPlan(datosPrueba({ minutos }), { semanaInicio: S })
      for (const s of plan.sesiones) {
        const act = s.ejercicios.filter((e) => e.bloque === 'activacion').length
        const resto = s.ejercicios.filter((e) => e.bloque !== 'activacion')
        expect(act).toBeLessThanOrEqual(maxActivacion)
        const principales = resto.filter((e) => e.bloque === 'principal' || e.bloque === 'tecnica').length
        expect(resto.length).toBeLessThanOrEqual(Math.max(maxEspacios, principales))
        if (s.plantilla === 'F1') expect(s.ejercicios.filter((e) => e.bloque === 'principal')).toHaveLength(2)
      }
    }
  })
  it('contactos de salto: máx. 40 por sesión (25 en básico)', () => {
    for (const nivel of ['basico', 'avanzado'] as const) {
      const plan = generarPlan(datosPrueba({ nivel, foco: 'potencia', diasGym: ['lun', 'mie', 'vie', 'dom'], diasBici: [] }), { semanaInicio: S })
      for (const s of plan.sesiones) {
        const total = s.ejercicios.reduce((t, e) => t + contactos(e, ejercicio(e.ejercicioId)), 0)
        expect(total).toBeLessThanOrEqual(nivel === 'basico' ? 25 : 40)
      }
    }
  })
  it('un ejercicio aparece como máximo 2 veces por semana', () => {
    const plan = generarPlan(datosPrueba({ lugar: 'sin_equipo', foco: 'resistencia', diasGym: ['lun', 'mar', 'mie', 'jue', 'vie'], diasBici: [] }), { semanaInicio: S })
    const cuenta = new Map<string, number>()
    for (const s of plan.sesiones) for (const e of s.ejercicios) cuenta.set(e.ejercicioId, (cuenta.get(e.ejercicioId) ?? 0) + 1)
    for (const n of cuenta.values()) expect(n).toBeLessThanOrEqual(2)
  })
})

describe('carrera (§7)', () => {
  it('semana de carrera: series a la mitad y sin duras en los 3 días previos', () => {
    const normal = generarPlan(datosPrueba({ diasGym: ['lun', 'mie', 'vie'], diasBici: [] }), { semanaInicio: S })
    const plan = generarPlan(datosPrueba({ diasGym: ['lun', 'mie', 'vie'], diasBici: [], fechaCarrera: '2026-12-19' }), { semanaInicio: S })
    expect(plan.tipo).toBe('carrera')
    for (const s of plan.sesiones) {
      if (['mie', 'jue', 'vie'].includes(s.dia)) expect(s.clase).not.toBe('DURA')
    }
    const lunN = normal.sesiones.find((s) => s.dia === 'lun')!.ejercicios[0]
    const lunC = plan.sesiones.find((s) => s.dia === 'lun')!.ejercicios[0]
    expect(lunC.series).toBe(Math.max(1, Math.ceil(lunN.series / 2)))
  })
})
