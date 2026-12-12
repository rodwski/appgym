import { describe, expect, it } from 'vitest'
import type { CodigoPrueba, Equipo, ResultadoPrueba, ResultadoTest } from '../domain/types'
import { kitDeAtajo } from './equipo'
import { generarPlan } from './generar'
import { guardarRegistro, siguienteSemana } from './progresion'
import { datosPrueba } from './prueba-utils'
import {
  avisosCalendario,
  cargaInicial,
  guardarTest,
  mejorIntento,
  nivelSugerido,
  pruebasPropuestas,
  pruebasRM,
  puntaje,
  resultadoPrueba,
  rmConTransferencia,
  rmEstimado,
} from './testCondicion'
import { parsearRespaldo, serializarRespaldo } from '../storage/respaldo'

const S = '2026-12-14'
const AHORA = new Date(2026, 11, 14, 10)
const GYM = kitDeAtajo('gimnasio')
const SIN = kitDeAtajo('sin_equipo')
const MANC: Equipo = { atajo: null, piezas: ['mancuernas', 'banco', 'pared'], pesos: { mancuernas: { pesoMaxKg: 30 } } }

const porCodigo = (kit: Equipo, les: { zona: 'rodilla' | 'hombro' | 'lumbar' | 'muneca' | 'tobillo' | 'cuello'; estado: 'actual' | 'pasada' }[] = []) =>
  Object.fromEntries(pruebasPropuestas(kit, les).map((p) => [p.codigo, p]))

const pr = (puntaje: 0 | 1 | 2): ResultadoPrueba => ({ ejercicioId: 'x', valor: 0, puntaje })

describe('test de condición: pruebas según equipo y lesiones (§11.2)', () => {
  it('gimnasio sin lesiones: las 5 pruebas con su opción 1', () => {
    const p = porCodigo(GYM)
    expect(p.T1.opcion?.ejercicioId).toBe('flexiones')
    expect(p.T2.opcion?.ejercicioId).toBe('dominadas')
    expect(p.T3.opcion?.ejercicioId).toBe('sentadilla-bulgara-peso-corporal')
    expect(p.T4.opcion?.ejercicioId).toBe('plancha-frontal')
    expect(p.T5.opcion?.ejercicioId).toBe('colgarse-barra')
  })

  it('hombro actual omite empuje, tirón, core y agarre', () => {
    const p = porCodigo(GYM, [{ zona: 'hombro', estado: 'actual' }])
    for (const c of ['T1', 'T2', 'T4', 'T5'] as CodigoPrueba[]) {
      expect(p[c].opcion).toBeNull()
      expect(p[c].motivo).toContain('hombro')
    }
    expect(p.T3.opcion).not.toBeNull()
  })

  it('muñeca actual omite flexiones y colgarse; muñeca pasada también omite flexiones (contraindicada)', () => {
    const a = porCodigo(GYM, [{ zona: 'muneca', estado: 'actual' }])
    expect(a.T1.opcion).toBeNull()
    expect(a.T5.opcion).toBeNull()
    const p = porCodigo(GYM, [{ zona: 'muneca', estado: 'pasada' }])
    expect(p.T1.opcion).toBeNull()
    // colgarse tiene muñeca en precauciones: con lesión pasada se hace con cuidado
    expect(p.T5.opcion?.ejercicioId).toBe('colgarse-barra')
    expect(p.T5.precaucion).toEqual(['muneca'])
  })

  it('hombro pasado: flexiones con tope 20 y tirón con remo invertido (dominadas contraindicadas)', () => {
    const p = porCodigo(GYM, [{ zona: 'hombro', estado: 'pasada' }])
    expect(p.T1.opcion?.ejercicioId).toBe('flexiones')
    expect(p.T1.tope).toBe(20)
    expect(p.T2.opcion?.ejercicioId).toBe('remo-invertido')
    expect(resultadoPrueba(p.T1, 'flexiones', 35).valor).toBe(20)
  })

  it('rodilla o tobillo (actual o pasada) cambia la búlgara por puente unilateral', () => {
    for (const les of [{ zona: 'rodilla', estado: 'pasada' }, { zona: 'tobillo', estado: 'actual' }] as const) {
      expect(porCodigo(GYM, [les]).T3.opcion?.ejercicioId).toBe('puente-gluteo-unilateral')
    }
  })

  it('lumbar actual cambia la plancha frontal por lateral', () => {
    expect(porCodigo(GYM, [{ zona: 'lumbar', estado: 'actual' }]).T4.opcion?.ejercicioId).toBe('plancha-lateral')
  })

  it('sin barra de dominadas: tirón con remo invertido si hay mesa o TRX; agarre se omite', () => {
    const p = porCodigo(SIN)
    expect(p.T5.opcion).toBeNull()
    expect(p.T5.motivo).toContain('equipo')
    const conMesa = SIN.piezas.includes('mesa_firme') || SIN.piezas.includes('trx') || SIN.piezas.includes('barra_baja')
    expect(p.T2.opcion?.ejercicioId ?? null).toBe(conMesa ? 'remo-invertido' : null)
  })

  it('kit mínimo sin apoyo ni barra: búlgara pasa a puente, tirón y agarre se omiten', () => {
    const p = porCodigo({ atajo: null, piezas: [], pesos: {} })
    expect(p.T1.opcion?.ejercicioId).toBe('flexiones')
    expect(p.T1.alternativaInclinada).toBeNull()
    expect(p.T2.opcion).toBeNull()
    expect(p.T3.opcion?.ejercicioId).toBe('puente-gluteo-unilateral')
    expect(p.T5.opcion).toBeNull()
  })
})

describe('test de condición: puntajes y nivel (§11.2)', () => {
  it('umbrales de cada prueba', () => {
    expect([9, 10, 24, 25].map((v) => puntaje('T1', 'flexiones', v))).toEqual([0, 1, 1, 2])
    expect([2, 3, 9, 10].map((v) => puntaje('T2', 'dominadas', v))).toEqual([0, 1, 1, 2])
    expect([7, 8, 15, 16].map((v) => puntaje('T2', 'remo-invertido', v))).toEqual([0, 1, 1, 2])
    expect([9, 10, 19, 20].map((v) => puntaje('T3', 'sentadilla-bulgara-peso-corporal', v))).toEqual([0, 1, 1, 2])
    expect([14, 15, 29, 30].map((v) => puntaje('T3', 'puente-gluteo-unilateral', v))).toEqual([0, 1, 1, 2])
    expect([44, 45, 89, 90].map((v) => puntaje('T4', 'plancha-frontal', v))).toEqual([0, 1, 1, 2])
    expect([29, 30, 59, 60].map((v) => puntaje('T4', 'plancha-lateral', v))).toEqual([0, 1, 1, 2])
    expect([29, 30, 59, 60].map((v) => puntaje('T5', 'colgarse-barra', v))).toEqual([0, 1, 1, 2])
  })

  it('flexiones inclinadas puntúan 0', () => {
    expect(puntaje('T1', 'flexiones-inclinadas', 40)).toBe(0)
  })

  it('promedio → nivel: < 0,8 básico, 0,8–1,59 intermedio, ≥ 1,6 avanzado', () => {
    expect(nivelSugerido({ T1: pr(0), T2: pr(1), T3: pr(1) }, 'avanzado')).toBe('basico') // 0,67
    expect(nivelSugerido({ T1: pr(1), T2: pr(1), T3: pr(0), T4: pr(1), T5: pr(1) }, 'avanzado')).toBe('intermedio') // 0,8
    expect(nivelSugerido({ T1: pr(2), T2: pr(1), T3: pr(2), T4: pr(1), T5: pr(2) }, 'avanzado')).toBe('avanzado') // 1,6
    expect(nivelSugerido({ T1: pr(2), T2: pr(2), T3: pr(1), T4: pr(1), T5: pr(2) }, 'intermedio')).toBe('avanzado')
  })

  it('con menos de 3 pruebas se mantiene el declarado (null)', () => {
    expect(nivelSugerido({ T1: pr(2), T2: pr(2), T3: null }, 'basico')).toBeNull()
  })

  it('no sube más de un escalón sobre el declarado', () => {
    expect(nivelSugerido({ T1: pr(2), T2: pr(2), T3: pr(2) }, 'basico')).toBe('intermedio')
  })
})

describe('test de condición: RM y cargas (§11.3–§11.5)', () => {
  it('Epley con repeticiones en reserva', () => {
    expect(rmEstimado(20, 8, 8)).toBe(26.7) // 20 × (1 + 10/30)
    expect(rmEstimado(30, 5, 7)).toBe(38) // 30 × (1 + 8/30)
  })

  it('se queda el intento válido (3–10 rep) con más carga', () => {
    const m = mejorIntento([
      { cargaKg: 16, reps: 12, rpe: 7 },
      { cargaKg: 20, reps: 8, rpe: 8 },
      { cargaKg: 24, reps: 2, rpe: 9 },
    ])
    expect(m).toEqual({ cargaKg: 20, reps: 8, rpe: 8, rmEstKg: 26.7 })
    expect(mejorIntento([{ cargaKg: 30, reps: 14, rpe: 8 }])?.cargaKg).toBe(30) // equipo no alcanza: se registra igual
    expect(mejorIntento([])).toBeNull()
  })

  it('pruebas de RM según kit, nivel, lesiones y edad', () => {
    const ids = (k: Equipo, nivel: 'basico' | 'intermedio', les = [] as { zona: 'rodilla'; estado: 'actual' }[], edad?: number) =>
      pruebasRM(k, les, nivel, edad)
    expect(ids(GYM, 'intermedio').map((p) => p.ejercicioId)).toEqual(['sentadilla-trasera-barra', 'press-banca-mancuernas', 'remo-mancuerna-un-brazo'])
    // básico: sin sentadilla con barra
    expect(ids(GYM, 'basico')[0].ejercicioId).toBe('sentadilla-goblet')
    // rodilla actual: sin pruebas de piernas (todas tienen rodilla contraindicada)
    expect(ids(GYM, 'intermedio', [{ zona: 'rodilla', estado: 'actual' }]).map((p) => p.grupo)).toEqual(['empuje', 'tiron'])
    // sin pesas: ninguna
    expect(ids(SIN, 'intermedio')).toEqual([])
    expect(ids(GYM, 'intermedio', [], 55)[0].maxIntentos).toBe(2)
    expect(ids(GYM, 'intermedio')[0].maxIntentos).toBe(3)
  })

  it('lesión pasada en precaución: RPE 7 en la prueba de RM', () => {
    const p = pruebasRM(GYM, [{ zona: 'lumbar', estado: 'pasada' }], 'basico')
    expect(p.find((x) => x.ejercicioId === 'sentadilla-goblet')?.rpeObjetivo).toBe(7)
    expect(p.find((x) => x.ejercicioId === 'press-banca-mancuernas')?.rpeObjetivo).toBe(8)
  })

  it('transferencia: lo medido gana y con dos fuentes se usa el menor', () => {
    const t = rmConTransferencia({
      'sentadilla-trasera-barra': { rmEstKg: 100 },
      'sentadilla-goblet': { rmEstKg: 40 },
      'remo-mancuerna-un-brazo': { rmEstKg: 30 },
    })
    expect(t['sentadilla-goblet']).toBe(40) // medido, no 0,4 × 100
    expect(t['sentadilla-bulgara-mancuernas']).toBe(16) // min(0,18 × 100, 0,4 × 40)
    expect(t['peso-muerto-rumano-mancuernas']).toBe(24) // min(30, 24)
    expect(t['hip-thrust-barra']).toBe(100)
    expect(t['curl-martillo']).toBe(10.5)
  })

  it('ejemplo del documento: goblet RM 40, intermedio 6–8 RPE 7–8 → 28 kg', () => {
    const ep = { ejercicioId: 'sentadilla-goblet', unidad: 'reps' as const, rangoMax: 8, rpeMax: 8, cargable: true }
    expect(cargaInicial(40, ep, MANC)).toBe(28)
  })

  it('la carga inicial respeta el tope y los pesos del equipo', () => {
    const ep = { ejercicioId: 'sentadilla-goblet', unidad: 'reps' as const, rangoMax: 8, rpeMax: 8, cargable: true }
    const kb: Equipo = { atajo: null, piezas: ['kettlebell'], pesos: { kettlebell: { pesosKg: [12, 16, 24] } } }
    expect(cargaInicial(40, ep, kb)).toBe(24) // 28,5 → baja a 24
    expect(cargaInicial(100, ep, kb)).toBe(24) // tope del equipo
    expect(cargaInicial(10, ep, kb)).toBeNull() // 7 kg: menos que la pesa más liviana y que el mínimo
    // paseos (metros): sin fórmula, carga exploratoria
    expect(cargaInicial(30, { ejercicioId: 'paseo-granjero', unidad: 'metros', rangoMax: 40, rpeMax: 7, cargable: true }, MANC)).toBeNull()
  })
})

function testBase(over: Partial<ResultadoTest> = {}): ResultadoTest {
  return {
    fecha: '2026-12-10',
    pruebas: { T1: { ejercicioId: 'flexiones', valor: 30, puntaje: 2 }, T2: null, T3: null, T4: null, T5: null },
    rm: { 'sentadilla-goblet': { cargaKg: 30, reps: 8, rpe: 8, rmEstKg: 40 } },
    nivelSugerido: null,
    ...over,
  }
}

describe('test de condición: guardar, aplicar y efecto en el plan', () => {
  it('sin test aplicado el plan no tiene cargas (igual que antes)', () => {
    const d = datosPrueba({ nivel: 'intermedio', lugar: 'casa' })
    const plan = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    expect(plan.sesiones.flatMap((s) => s.ejercicios).some((e) => e.cargaKg)).toBe(false)
    // guardar sin aplicar tampoco cambia el plan
    const d2 = guardarTest(d, testBase(), { aplicarCargas: false }, AHORA)
    expect(generarPlan(d2, { semanaInicio: S, ahora: AHORA })).toEqual(plan)
  })

  it('al aplicar, guarda nivel y RM (con transferencia) y el plan siguiente usa las cargas', () => {
    const d = datosPrueba({ nivel: 'intermedio', lugar: 'casa', equipo: { ...MANC, piezas: [...kitDeAtajo('casa').piezas, ...MANC.piezas] } })
    const d2 = guardarTest(d, testBase(), { nivel: 'basico', aplicarCargas: true }, AHORA)
    expect(d2.perfil?.nivel).toBe('basico')
    const t = d2.tests.at(-1)!
    expect(t.nivelConfirmado).toBe('basico')
    expect(t.rmAplicado?.['sentadilla-goblet']).toBe(40)
    expect(t.rmAplicado?.['sentadilla-bulgara-mancuernas']).toBe(16)
    const plan = generarPlan(d2, { semanaInicio: S, ahora: AHORA })
    const goblet = plan.sesiones.flatMap((s) => s.ejercicios).find((e) => e.ejercicioId === 'sentadilla-goblet')
    if (goblet) {
      const esperado = cargaInicial(40, goblet, d2.equipo!)
      expect(goblet.cargaKg).toBe(esperado)
      expect(goblet.nota).toContain('test de condición')
    }
    expect(plan.sesiones.flatMap((s) => s.ejercicios).some((e) => e.cargaKg)).toBe(true)
  })

  it('el dolor marcado en el test queda como lesión actual', () => {
    const d = datosPrueba()
    const d2 = guardarTest(d, testBase({ dolor: ['hombro'] }), { aplicarCargas: false }, AHORA)
    expect(d2.salud.lesiones).toContainEqual(expect.objectContaining({ zona: 'hombro', estado: 'actual', porDolorRegistrado: true }))
  })

  it('un test aplicado después del plan recalibra las cargas de la semana siguiente; lo registrado manda si no hay test nuevo', () => {
    const kit: Equipo = { atajo: null, piezas: [...kitDeAtajo('casa').piezas, 'mancuernas', 'banco'], pesos: { mancuernas: { pesoMaxKg: 40 } } }
    let d = datosPrueba({ nivel: 'basico', equipo: kit, diasGym: ['lun', 'mie', 'vie'] })
    d = { ...d, planes: [generarPlan(d, { semanaInicio: S, ahora: AHORA })] }
    const plan = d.planes[0]
    const conGoblet = plan.sesiones.find((s) => s.ejercicios.some((e) => e.ejercicioId === 'sentadilla-goblet'))
    expect(conGoblet).toBeDefined()
    // registra todo con 10 kg en goblet
    for (const s of plan.sesiones)
      d = guardarRegistro(d, {
        id: `r-${s.id}`,
        planId: plan.id,
        sesionId: s.id,
        fecha: S,
        completada: 'si',
        ejercicios: s.ejercicios.map((ep) => ({
          ejercicioId: ep.ejercicioId,
          espacio: ep.espacio,
          valores: Array(ep.series).fill(ep.objetivo),
          cargaKg: ep.ejercicioId === 'sentadilla-goblet' ? 10 : undefined,
          rpe: ep.rpeMax,
        })),
      })
    const sinTest = siguienteSemana(d, new Date(2026, 11, 21, 10)).plan
    const g1 = sinTest.sesiones.flatMap((s) => s.ejercicios).find((e) => e.ejercicioId === 'sentadilla-goblet')!
    expect(g1.cargaKg).toBeLessThan(15)

    const conTest = guardarTest(d, testBase(), { aplicarCargas: true }, new Date(2026, 11, 20, 10))
    const g2 = siguienteSemana(conTest, new Date(2026, 11, 21, 10)).plan.sesiones.flatMap((s) => s.ejercicios).find((e) => e.ejercicioId === 'sentadilla-goblet')!
    expect(g2.cargaKg).toBe(cargaInicial(40, g2, kit))
    expect(g2.cargaKg).toBeGreaterThan(g1.cargaKg!)
  })

  it('el historial de tests entra en el respaldo y vuelve igual', () => {
    const d = guardarTest(datosPrueba(), testBase({ nivelSugerido: 'intermedio', dolor: ['rodilla'] }), { nivel: 'intermedio', aplicarCargas: true }, AHORA)
    expect(parsearRespaldo(serializarRespaldo(d))).toEqual(d)
  })

  it('un respaldo v4 entra con historial vacío', () => {
    const { tests: _t, ...v4 } = { ...datosPrueba(), version: 4 }
    void _t
    expect(parsearRespaldo(JSON.stringify({ app: 'appgym', datos: v4 })).tests).toEqual([])
  })

  it('descarta tests dañados del respaldo', () => {
    const d = { ...datosPrueba(), tests: [{ fecha: 'mal' }, { ...testBase(), rm: { 'no-existe': { cargaKg: 1, reps: 1, rpe: 8, rmEstKg: 1 } } }] }
    const t = parsearRespaldo(JSON.stringify({ app: 'appgym', datos: d })).tests
    expect(t).toHaveLength(1)
    expect(t[0].rm).toEqual({})
  })
})

describe('test de condición: cuándo (§11.1)', () => {
  it('avisa bici fuerte hoy o mañana, semana de carrera y menos de 4 semanas del último', () => {
    const d = datosPrueba({ diasBici: [{ dia: 'sab', tipo: 'fuerte' }], fechaCarrera: '2026-12-19' })
    // 2026-12-18 es viernes
    const a = avisosCalendario({ ...d, tests: [testBase({ fecha: '2026-12-01' })] }, '2026-12-18')
    expect(a.some((x) => x.includes('Mañana'))).toBe(true)
    expect(a.some((x) => x.includes('carrera'))).toBe(true)
    expect(a.some((x) => x.includes('17 días'))).toBe(true)
    expect(avisosCalendario({ ...datosPrueba({ diasBici: [] }) }, '2026-12-16')).toEqual([])
  })
})
