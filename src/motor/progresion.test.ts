import { describe, expect, it } from 'vitest'
import type { DatosApp, EjercicioPlan, PlanSemanal, RegistroSesion } from '../domain/types'
import { ejercicio } from './biblioteca'
import { generarPlan } from './generar'
import { adherencia, guardarRegistro, progresar, siguienteSemana } from './progresion'
import { datosPrueba } from './prueba-utils'

const S = '2026-12-14'
const AHORA = new Date(2026, 11, 14)
const opNormal = { conPrecaucion: false, sinSubirCarga: false }

function ep(p: Partial<EjercicioPlan>): EjercicioPlan {
  return {
    ejercicioId: 'sentadilla-goblet',
    espacio: 2,
    bloque: 'principal',
    series: 3,
    unidad: 'reps',
    rangoMin: 6,
    rangoMax: 8,
    objetivo: 6,
    descanso: '2 min',
    rpeMin: 7,
    rpeMax: 8,
    cargaKg: 20,
    cargable: true,
    semanasFallo: 0,
    semanasSinProgreso: 0,
    semanasRpeBajo: 0,
    avisos: [],
    ...p,
  }
}
const reg = (valores: number[], rpe: number, cargaKg?: number) => ({ ejercicioId: 'x', espacio: 0, valores, rpe, cargaKg })

describe('doble progresión, ejercicios cargables (§8.2)', () => {
  const goblet = ejercicio('sentadilla-goblet')
  it('todas las series al tope y RPE ok → +5 % tren inferior, redondeado al incremento, vuelve a rMin', () => {
    const r = progresar(ep({ objetivo: 8, cargaKg: 20 }), reg([8, 8, 8], 8), goblet, opNormal)
    expect(r.resultado).toBe('sube')
    expect(r.cargaKg).toBe(22) // 21 → redondeo a 2 kg (mancuerna/kettlebell)
    expect(r.objetivo).toBe(6)
  })
  it('tren superior: +2,5 %, barra de 2,5 kg', () => {
    const press = ejercicio('press-landmine')
    const r = progresar(ep({ ejercicioId: press.id, objetivo: 8, cargaKg: 60 }), reg([8, 8, 8], 8), press, opNormal)
    expect(r.cargaKg).toBe(62.5)
  })
  it('si el redondeo supera +10 %, no sube carga y suma 1 rep', () => {
    const r = progresar(ep({ objetivo: 8, cargaKg: 8 }), reg([8, 8, 8], 7), goblet, opNormal)
    expect(r.cargaKg).toBe(8)
    expect(r.objetivo).toBe(9)
  })
  it('dentro del rango → misma carga, +1 rep', () => {
    const r = progresar(ep({ objetivo: 6 }), reg([7, 7, 6], 8), goblet, opNormal)
    expect(r).toMatchObject({ resultado: 'sube', objetivo: 7, cargaKg: 20 })
  })
  it('falla (sin fallo duro) → mantiene; dos semanas seguidas → carga −10 %', () => {
    const r1 = progresar(ep({}), reg([6, 6, 5], 9), goblet, opNormal)
    expect(r1).toMatchObject({ resultado: 'no_progresa', cargaKg: 20, semanasFallo: 1 })
    expect(r1.nota).toMatch(/Mantienes 20 kg porque una serie quedó por debajo de 6/)
    const r2 = progresar(ep({ semanasFallo: 1 }), reg([6, 6, 5], 9), goblet, opNormal)
    expect(r2.cargaKg).toBe(18)
  })
  it('lesión pasada con precaución: incrementos a la mitad', () => {
    const r = progresar(ep({ objetivo: 8, cargaKg: 40 }), reg([8, 8, 8], 7), goblet, { ...opNormal, conPrecaucion: true })
    expect(r.cargaKg).toBe(42) // 40 × 1,025 = 41 → 42
  })
  it('semana previa a carrera: no sube carga', () => {
    const r = progresar(ep({ objetivo: 8, cargaKg: 20 }), reg([8, 8, 8], 7), goblet, { ...opNormal, sinSubirCarga: true })
    expect(r.cargaKg).toBe(20)
  })
})

describe('no cargables (§8.3) y potencia (§8.4)', () => {
  const flex = ejercicio('flexiones')
  it('completa todo → +1 rep; segundos → +5 s', () => {
    const base = ep({ ejercicioId: 'flexiones', cargable: false, cargaKg: undefined, objetivo: 8, rangoMin: 8, rangoMax: 12 })
    expect(progresar(base, reg([8, 8, 8], 7), flex, opNormal).objetivo).toBe(9)
    const pl = ep({ ejercicioId: 'plancha-lateral', cargable: false, unidad: 'segundos_lado', objetivo: 30, rangoMin: 30, rangoMax: 40 })
    expect(progresar(pl, reg([30, 30, 30], 7), ejercicio('plancha-lateral'), opNormal).objetivo).toBe(35)
  })
  it('al llegar a 1,5 × el máximo queda listo para pasar a la versión más difícil', () => {
    const base = ep({ ejercicioId: 'flexiones', cargable: false, objetivo: 17, rangoMin: 8, rangoMax: 12 })
    const r = progresar(base, reg([17, 17, 17], 7), flex, opNormal)
    expect(r.objetivo).toBe(18)
    expect(r.listoParaProgresar).toBe(true)
  })
  it('potencia no sube repeticiones; RPE ≤ 6 dos semanas → subir dificultad', () => {
    const salto = ep({ ejercicioId: 'salto-cajon', cargable: false, calidad: true, objetivo: 4, rangoMin: 4, rangoMax: 5 })
    const r1 = progresar(salto, reg([5, 5, 5], 5), ejercicio('salto-cajon'), opNormal)
    expect(r1).toMatchObject({ objetivo: 4, semanasRpeBajo: 1 })
    const r2 = progresar({ ...salto, semanasRpeBajo: 1 }, reg([5, 5, 5], 5), ejercicio('salto-cajon'), opNormal)
    expect(r2.resultado).toBe('sube')
    expect(r2.objetivo).toBe(4)
    expect(r2.nota).toContain('dificultad')
  })
})

/** Registra todas las sesiones del plan como completas, con el valor que devuelve `valor`. */
function registrarSemana(
  datos: DatosApp,
  plan: PlanSemanal,
  valor: (e: EjercicioPlan) => number,
  rpe: (e: EjercicioPlan) => number,
  completada: RegistroSesion['completada'] = 'si',
  cuantas = plan.sesiones.length,
): DatosApp {
  let d = datos
  plan.sesiones.slice(0, cuantas).forEach((s, i) => {
    d = guardarRegistro(d, {
      id: `r-${plan.id}-${s.id}`,
      planId: plan.id,
      sesionId: s.id,
      fecha: `2026-12-${String(14 + i).padStart(2, '0')}`,
      completada,
      ejercicios: s.ejercicios.map((e) => ({
        ejercicioId: e.ejercicioId,
        espacio: e.espacio,
        valores: Array(e.series).fill(valor(e)),
        cargaKg: e.cargable ? (e.cargaKg ?? 30) : undefined,
        rpe: rpe(e),
      })),
    })
  })
  return d
}

function conPlan(datos: DatosApp, plan: PlanSemanal): DatosApp {
  return { ...datos, planes: [...datos.planes, plan] }
}

const todosLos = (p: PlanSemanal) => p.sesiones.flatMap((s) => s.ejercicios.map((e) => ({ s, e })))

describe('semana siguiente a partir de una semana registrada', () => {
  it('registrar una semana completa produce progresión según las reglas', () => {
    let d = datosPrueba({ nivel: 'intermedio' })
    const p1 = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = conPlan(d, p1)
    // Todas las series al tope del rango con RPE en el objetivo.
    d = registrarSemana(d, p1, (e) => e.rangoMax, (e) => e.rpeMax)
    expect(adherencia(p1, d.registros)).toBe(1)
    const { plan: p2 } = siguienteSemana(d, AHORA)
    expect(p2.tipo).toBe('carga')
    expect(p2.semanaInicio).toBe('2026-12-21')
    expect(p2.mesocicloId).toBe(p1.mesocicloId)

    // Principales y accesorios se mantienen en el mesociclo.
    const fijos1 = todosLos(p1).filter(({ e }) => e.bloque === 'principal' || e.bloque === 'accesorio')
    for (const { s, e } of fijos1) {
      const s2 = p2.sesiones.find((x) => x.id === s.id)!
      expect(s2.ejercicios.find((x) => x.espacio === e.espacio)?.ejercicioId).toBe(e.ejercicioId)
    }
    let subieron = 0
    for (const { s, e } of todosLos(p1)) {
      const e2 = p2.sesiones.find((x) => x.id === s.id)?.ejercicios.find((x) => x.espacio === e.espacio && x.ejercicioId === e.ejercicioId)
      if (!e2) continue
      if (e.cargable && e.unidad !== 'intervalos' && e.unidad !== 'circuito' && !e.calidad) {
        expect(e2.cargaKg!).toBeGreaterThan(30)
        expect(e2.objetivo).toBe(e2.rangoMin)
        subieron++
      }
      if (e.calidad) expect(e2.objetivo).toBe(e.objetivo)
    }
    expect(subieron).toBeGreaterThan(0)
  })

  it('reps intermedias → misma carga y +1 rep', () => {
    let d = datosPrueba({ nivel: 'intermedio' })
    const p1 = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = registrarSemana(conPlan(d, p1), p1, (e) => e.rangoMin, (e) => e.rpeMax)
    const { plan: p2 } = siguienteSemana(d, AHORA)
    const g1 = todosLos(p1).find(({ e }) => e.cargable && e.bloque === 'principal' && !e.calidad && e.rangoMax > e.rangoMin)!
    const g2 = p2.sesiones.find((s) => s.id === g1.s.id)!.ejercicios.find((x) => x.espacio === g1.e.espacio)!
    expect(g2.cargaKg).toBe(30)
    expect(g2.objetivo).toBe(g1.e.objetivo + 1)
  })

  it('adherencia < 50 %: repite la semana sin progresión y sin contarla para la descarga', () => {
    let d = datosPrueba({ nivel: 'intermedio' })
    const p1 = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = registrarSemana(conPlan(d, p1), p1, (e) => e.rangoMax, (e) => e.rpeMax, 'si', 1)
    const { plan: p2 } = siguienteSemana(d, AHORA)
    expect(p2.tipo).toBe('repetida')
    expect(p2.semanasCargaPrevias).toBe(p1.semanasCargaPrevias)
    for (const { s, e } of todosLos(p1)) {
      const e2 = p2.sesiones.find((x) => x.id === s.id)?.ejercicios.find((x) => x.espacio === e.espacio)
      if (e2) {
        expect(e2.ejercicioId).toBe(e.ejercicioId)
        expect(e2.cargaKg).toBe(e.cargaKg)
        expect(e2.objetivo).toBe(e.objetivo)
      }
    }
  })

  it('descarga programada tras 3 semanas de carga (intermedio) y nuevo mesociclo después', () => {
    let d = datosPrueba({ nivel: 'intermedio' })
    let p = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = conPlan(d, p)
    const tipos: string[] = [p.tipo]
    for (let k = 0; k < 4; k++) {
      d = registrarSemana(d, p, (e) => e.objetivo, (e) => e.rpeMax)
      p = siguienteSemana(d, AHORA).plan
      d = conPlan(d, p)
      tipos.push(p.tipo)
    }
    expect(tipos).toEqual(['carga', 'carga', 'carga', 'descarga', 'carga'])
    const desc = d.planes[3]
    const ant = d.planes[2]
    for (const s of desc.sesiones) {
      const s0 = ant.sesiones.find((x) => x.id === s.id)!
      for (const e of s.ejercicios) {
        const e0 = s0.ejercicios.find((x) => x.espacio === e.espacio)!
        expect(e.ejercicioId).toBe(e0.ejercicioId)
        expect(e.rpeMax).toBeLessThanOrEqual(6)
        if (e0.cargaKg) expect(e.cargaKg!).toBeLessThan(e0.cargaKg)
      }
    }
    expect(d.planes[4].mesocicloId).not.toBe(desc.mesocicloId)
  })

  it('descarga anticipada con RPE muy alto en 2 sesiones seguidas', () => {
    let d = datosPrueba({ nivel: 'avanzado' })
    const p1 = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = registrarSemana(conPlan(d, p1), p1, (e) => e.objetivo, (e) => Math.min(10, e.rpeMax + 2))
    expect(siguienteSemana(d, AHORA).plan.tipo).toBe('descarga')
  })

  it('dolor registrado: zona como lesión actual y ejercicio fuera la semana siguiente', () => {
    let d = datosPrueba({ nivel: 'intermedio' })
    const p1 = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = conPlan(d, p1)
    const s = p1.sesiones[0]
    const conDolor = s.ejercicios.find((e) => e.bloque === 'principal')!
    d = guardarRegistro(d, {
      id: 'r1',
      planId: p1.id,
      sesionId: s.id,
      fecha: '2026-12-14',
      completada: 'si',
      ejercicios: [{ ejercicioId: conDolor.ejercicioId, espacio: conDolor.espacio, valores: [5, 5], rpe: 8, dolor: 'lumbar' }],
    })
    expect(d.salud.lesiones.some((l) => l.zona === 'lumbar' && l.estado === 'actual')).toBe(true)
    d = registrarSemana(d, { ...p1, sesiones: p1.sesiones.slice(1) }, (e) => e.objetivo, (e) => e.rpeMax)
    const { plan: p2 } = siguienteSemana(d, AHORA)
    const ids = todosLos(p2).map(({ e }) => e.ejercicioId)
    expect(ids).not.toContain(conDolor.ejercicioId)
    for (const id of ids) expect(ejercicio(id).contraindicaciones).not.toContain('lumbar')
  })
})
