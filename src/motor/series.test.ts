import { describe, expect, it } from 'vitest'
import type { DatosApp, EjercicioPlan, EjercicioRegistrado, PlanSemanal, SerieRegistrada } from '../domain/types'
import { migrarV7, type DatosV7 } from '../domain/migracion'
import { validarDatos } from '../storage/respaldo'
import { ejercicio } from './biblioteca'
import { generarPlan } from './generar'
import { guardarBorrador, guardarRegistro, progresar, siguienteSemana, terminarPendientes, terminarSesion } from './progresion'
import { datosPrueba } from './prueba-utils'
import {
  cargaReferencia,
  completadaDe,
  conDerivados,
  e1rm,
  historialEjercicio,
  mejorMarca,
  rpeEjercicio,
  seriesIniciales,
  sugerenciaSiguiente,
  textoSeries,
  ultimaVez,
} from './series'

const S = '2026-12-14'
const AHORA = new Date(2026, 11, 14)
const op = { conPrecaucion: false, sinSubirCarga: false }
const goblet = ejercicio('sentadilla-goblet')

function ep(p: Partial<EjercicioPlan> = {}): EjercicioPlan {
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

const serie = (valor: number, rpe?: number, cargaKg = 20, hecha = true): SerieRegistrada => ({
  tipo: 'trabajo',
  valor,
  cargaKg,
  hecha,
  ...(rpe !== undefined ? { rpe } : {}),
})

/** Ejercicio registrado por serie, con los campos viejos derivados (§3.3). */
const porSerie = (series: SerieRegistrada[]): EjercicioRegistrado =>
  conDerivados({ ejercicioId: 'sentadilla-goblet', espacio: 2, series, valores: [] })

describe('valores derivados de las series (reglas v3 §3.3)', () => {
  it('carga de referencia = la más repetida; si empatan, la menor', () => {
    expect(cargaReferencia([serie(8, 8, 20), serie(8, 8, 22), serie(8, 8, 22)])).toBe(22)
    expect(cargaReferencia([serie(8, 8, 20), serie(8, 8, 22)])).toBe(20)
  })
  it('RPE del ejercicio = el mayor informado; sin ninguno, undefined (el motor usa el objetivo)', () => {
    expect(rpeEjercicio([serie(8, 7), serie(8, 8.5), serie(8)])).toBe(8.5)
    expect(rpeEjercicio([serie(8), serie(8)])).toBeUndefined()
  })
  it('e1RM de Epley con RIR', () => {
    expect(e1rm(100, 5, 8)).toBe(123.33) // 100 × (1 + 7/30)
  })
  it('sigue escribiendo los campos viejos; las series sin marcar no cuentan', () => {
    const r = porSerie([serie(8, 7), serie(7, 9, 22), serie(8, undefined, 20, false)])
    expect(r.valores).toEqual([8, 7])
    expect(r.rpe).toBe(9)
    expect(r.cargaKg).toBe(20)
  })
  it('el dolor de las series pasa a dolorValor como el máximo', () => {
    const r = conDerivados({ ejercicioId: 'x', espacio: 0, valores: [], series: [{ ...serie(8), dolor: 2 }, { ...serie(8), dolor: 5 }] })
    expect(r.dolorValor).toBe(5)
  })
  it('completada: ≥ 80 % de las series de trabajo = sí, al menos 1 = en parte, 0 = no', () => {
    const plan = [ep({ series: 3 }), ep({ espacio: 3, ejercicioId: 'flexiones', series: 2 })]
    const r = (n: number, espacio = 2, id = 'sentadilla-goblet') => ({ ...porSerie(Array.from({ length: 3 }, (_, i) => serie(8, 8, 20, i < n))), espacio, ejercicioId: id })
    expect(completadaDe(plan, [r(3), r(1, 3, 'flexiones')])).toBe('si') // 4/5
    expect(completadaDe(plan, [r(2), r(1, 3, 'flexiones')])).toBe('parcial') // 3/5
    expect(completadaDe(plan, [r(0)])).toBe('no')
  })
  it('texto corto de las series', () => {
    expect(textoSeries([serie(8, 8), serie(8), serie(7, 9, 22)], 'reps')).toBe('20 kg × 8 @8 · 8 | 22 kg × 7 @9')
  })
})

describe('progresión por serie de cargables (reglas v3 §3.4)', () => {
  it('cumpleTodo → sube según el ritmo y vuelve a rMin, diciendo por qué', () => {
    const r = progresar(ep({ objetivo: 8 }), porSerie([serie(8, 7), serie(8, 7.5), serie(8, 8)]), goblet, op)
    expect(r).toMatchObject({ resultado: 'sube', cargaKg: 22, objetivo: 6 })
    expect(r.nota).toMatch(/^Subes a 22 kg \(\+2 kg\) porque completaste las 3 series con 8 o más a RPE 8 o menos/)
  })
  it('todas las series a RPE ≤ objetivo − 2 → incremento doble (tope +10 %)', () => {
    const r = progresar(ep({ objetivo: 8, cargaKg: 40 }), porSerie([serie(8, 6, 40), serie(8, 6, 40), serie(8, 5, 40)]), goblet, op)
    expect(r.cargaKg).toBe(44) // +10 % (2 × 5 %)
    expect(r.nota).toContain('doble salto')
  })
  it('sin incremento doble con edad ≥ 50, con precaución por lesión o si falta el RPE de alguna serie', () => {
    const regFacil = porSerie([serie(8, 6, 40), serie(8, 6, 40), serie(8, 6, 40)])
    expect(progresar(ep({ objetivo: 8, cargaKg: 40 }), regFacil, goblet, { ...op, sinDoble: true }).cargaKg).toBe(42)
    expect(progresar(ep({ objetivo: 8, cargaKg: 40 }), regFacil, goblet, { ...op, conPrecaucion: true }).cargaKg).toBe(42)
    const sinRpe = porSerie([serie(8, 6, 40), serie(8, undefined, 40), serie(8, 6, 40)])
    expect(progresar(ep({ objetivo: 8, cargaKg: 40 }), sinRpe, goblet, op).cargaKg).toBe(42)
  })
  it('subeReps con salto: 8, 8, 9 con objetivo 6 → objetivo 8', () => {
    const r = progresar(ep({ objetivo: 6, rangoMax: 10 }), porSerie([serie(8, 8), serie(8, 8), serie(9, 8)]), goblet, op)
    expect(r).toMatchObject({ resultado: 'sube', objetivo: 8, cargaKg: 20 })
    expect(r.nota).toContain('hiciste 8, 8, 9')
  })
  it('subeReps sin salto: al menos objetivo + 1', () => {
    expect(progresar(ep({ objetivo: 6 }), porSerie([serie(6, 8), serie(6, 8), serie(6, 8)]), goblet, op).objetivo).toBe(7)
  })
  it('mantener: completas en el rango pero bajo el objetivo, RPE ≤ objetivo + 1', () => {
    const r = progresar(ep({ objetivo: 7 }), porSerie([serie(7, 8), serie(6, 9), serie(6, 9)]), goblet, op)
    expect(r).toMatchObject({ resultado: 'mantiene', cargaKg: 20, objetivo: 7, semanasFallo: 0 })
    expect(r.nota).toMatch(/^Mantienes 20 kg/)
  })
  it('fallo (no completas) → mantiene y cuenta; 2 seguidas → −10 %', () => {
    const r = progresar(ep(), porSerie([serie(6, 8), serie(6, 8)]), goblet, op)
    expect(r).toMatchObject({ resultado: 'no_progresa', cargaKg: 20, semanasFallo: 1 })
    expect(r.nota).toContain('hiciste 2 de 3 series')
    expect(progresar(ep({ semanasFallo: 1, cargaKg: 40 }), porSerie([serie(6, 8, 40), serie(6, 8, 40)]), goblet, op).cargaKg).toBe(36)
  })
  it('falloDuro → −5 % la próxima vez (primera serie < rMin, RPE 10 o 2 series < rMin)', () => {
    const casos = [
      [serie(5, 8, 40), serie(6, 8, 40), serie(6, 8, 40)],
      [serie(6, 8, 40), serie(6, 10, 40), serie(6, 9, 40)],
      [serie(6, 8, 40), serie(5, 9, 40), serie(4, 9, 40)],
    ]
    for (const c of casos) {
      const r = progresar(ep({ cargaKg: 40 }), porSerie(c), goblet, op)
      expect(r).toMatchObject({ resultado: 'no_progresa', cargaKg: 38, semanasFallo: 1 })
      expect(r.nota).toMatch(/^Bajas a 38 kg \(−5 %\) porque/)
    }
  })
  it('falloDuro en la segunda semana de fallo → −10 % (no se suman)', () => {
    const r = progresar(ep({ cargaKg: 40, semanasFallo: 1 }), porSerie([serie(5, 9, 40), serie(5, 9, 40), serie(5, 9, 40)]), goblet, op)
    expect(r.cargaKg).toBe(36)
    expect(r.semanasFallo).toBe(0)
  })
  it('calibración: cualquier fallo → −10 % enseguida', () => {
    const r = progresar(ep({ cargaKg: 40 }), porSerie([serie(6, 8, 40), serie(6, 8, 40)]), goblet, { ...op, calibracion: true })
    expect(r.cargaKg).toBe(36)
  })
  it('nunca pasa el peso máximo del equipo', () => {
    const info = { pieza: 'kettlebell', modo: 'una' as const, max: 16, lista: [8, 12, 16], paso: 4 }
    const r = progresar(ep({ objetivo: 8, cargaKg: 16 }), porSerie([serie(8, 5, 16), serie(8, 5, 16), serie(8, 5, 16)]), goblet, { ...op, info })
    expect(r.cargaKg).toBe(16)
    expect(r.nota).toContain('peso máximo')
  })
  it('no cargables: subeReps salta al menor valor hecho (tope 1,5 × rMax)', () => {
    const flex = ejercicio('flexiones')
    const base = ep({ ejercicioId: 'flexiones', cargable: false, cargaKg: undefined, objetivo: 8, rangoMin: 8, rangoMax: 12 })
    const r = (vals: number[]) => conDerivados({ ejercicioId: 'flexiones', espacio: 2, valores: [], series: vals.map((v) => ({ tipo: 'trabajo', valor: v, hecha: true, rpe: 7 })) })
    expect(progresar(base, r([11, 12, 11]), flex, op).objetivo).toBe(11)
    expect(progresar(base, r([30, 30, 30]), flex, op).objetivo).toBe(18)
  })
})

describe('sugerencia para la serie siguiente (reglas v3 §3.2)', () => {
  const ctx = { sinSubir: false, yaSubio: false, info: null, incremento: 2 }
  it('menos de rMin o RPE ≥ objetivo + 2 → −5 % (−10 % con RPE 10 o 3 por debajo)', () => {
    expect(sugerenciaSiguiente(ep({ cargaKg: 40 }), [serie(5, 8, 40)], 0, ctx)).toMatchObject({ tipo: 'bajar', cargaKg: 38 })
    expect(sugerenciaSiguiente(ep({ cargaKg: 40 }), [serie(6, 10, 40)], 0, ctx)).toMatchObject({ tipo: 'bajar', cargaKg: 36 })
    expect(sugerenciaSiguiente(ep({ cargaKg: 40 }), [serie(3, 8, 40)], 0, ctx)).toMatchObject({ tipo: 'bajar', cargaKg: 36 })
  })
  it('sin carga → el objetivo pasa a ser el valor logrado', () => {
    const flex = ep({ ejercicioId: 'flexiones', cargable: false, cargaKg: undefined, rangoMin: 8, objetivo: 10 })
    expect(sugerenciaSiguiente(flex, [{ tipo: 'trabajo', valor: 6, hecha: true }], 0, ctx)).toMatchObject({ tipo: 'objetivo', valor: 6 })
  })
  it('primera serie muy fácil → +1 incremento, una vez y no con límites, descarga o calibración', () => {
    const facil = [serie(6, 5, 40)]
    expect(sugerenciaSiguiente(ep({ cargaKg: 40 }), facil, 0, ctx)).toMatchObject({ tipo: 'subir', cargaKg: 42 })
    expect(sugerenciaSiguiente(ep({ cargaKg: 40 }), facil, 0, { ...ctx, yaSubio: true })).toBeNull()
    expect(sugerenciaSiguiente(ep({ cargaKg: 40 }), facil, 0, { ...ctx, sinSubir: true })).toBeNull()
    expect(sugerenciaSiguiente(ep({ cargaKg: 40 }), [serie(6, 8, 40), serie(6, 5, 40)], 1, ctx)).toBeNull()
  })
  it('nunca sugiere más que el peso máximo del equipo', () => {
    const info = { pieza: 'kettlebell', modo: 'una' as const, max: 16, lista: [8, 12, 16], paso: 4 }
    expect(sugerenciaSiguiente(ep({ cargaKg: 16 }), [serie(6, 5, 16)], 0, { ...ctx, info })).toBeNull()
    expect(sugerenciaSiguiente(ep({ cargaKg: 12 }), [serie(6, 5, 12)], 0, { ...ctx, info })).toMatchObject({ cargaKg: 16 })
  })
  it('dolor amarillo o rojo → aviso del semáforo', () => {
    expect(sugerenciaSiguiente(ep(), [{ ...serie(8, 8), dolor: 4 }], 0, ctx)?.tipo).toBe('dolor')
    expect(sugerenciaSiguiente(ep(), [{ ...serie(8, 8), dolor: 7 }], 0, ctx)?.texto).toMatch(/para este ejercicio/)
  })
})

// ───────────────────────── Semana: sesión en curso, historial, estancamiento ─────────────────────────

function conPlan(d: DatosApp, p: PlanSemanal): DatosApp {
  return { ...d, planes: [...d.planes, p] }
}

/** Registra la semana por serie: `fn` da las series de cada ejercicio. */
function registrarPorSerie(d: DatosApp, plan: PlanSemanal, fn: (e: EjercicioPlan) => SerieRegistrada[], dia0 = 14): DatosApp {
  plan.sesiones.forEach((s, i) => {
    d = terminarSesion(d, plan, {
      id: `r-${plan.id}-${s.id}`,
      planId: plan.id,
      sesionId: s.id,
      fecha: `2026-12-${String(dia0 + i).padStart(2, '0')}`,
      completada: 'no',
      ejercicios: s.ejercicios.map((e) => ({ ejercicioId: e.ejercicioId, espacio: e.espacio, valores: [], series: fn(e) })),
    })
  })
  return d
}

const series = (e: EjercicioPlan, valor: number, rpe: number, carga = e.cargaKg ?? 30) =>
  Array.from({ length: e.series }, () => ({ tipo: 'trabajo' as const, valor, rpe, hecha: true, ...(e.cargable ? { cargaKg: carga } : {}) }))

describe('sesión en curso, «la última vez» e historial', () => {
  it('el borrador guarda las series sin cerrar la sesión; terminar calcula completada', () => {
    let d = datosPrueba({ nivel: 'intermedio' })
    const p = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = conPlan(d, p)
    const s = p.sesiones[0]
    const ejercicios = s.ejercicios.map((e, i) => ({
      ejercicioId: e.ejercicioId,
      espacio: e.espacio,
      valores: [],
      series: seriesIniciales(d, p, e, s.id, null).map((x) => (i === 0 ? { ...x, hecha: true, rpe: 8 } : x)),
    }))
    const reg = { id: 'r1', planId: p.id, sesionId: s.id, fecha: '2026-12-14', completada: 'no' as const, ejercicios }
    d = guardarBorrador(d, reg)
    expect(d.registros[0].enCurso).toBe(true)
    expect(d.registros[0].ejercicios[0].valores).toHaveLength(s.ejercicios[0].series)
    d = terminarPendientes(d, p)
    expect(d.registros[0].enCurso).toBeUndefined()
    expect(d.registros[0].completada).toBe('parcial')
  })
  it('«la última vez» viene de cualquier sesión, sin contar el registro actual; mejor marca', () => {
    const d = {
      planes: [],
      registros: [
        { id: 'a', planId: 'p1', sesionId: 's1', fecha: '2026-12-01', completada: 'si' as const, ejercicios: [{ ...porSerie([serie(8, 8, 20)]), nota: 'agarre' }] },
        { id: 'b', planId: 'p2', sesionId: 's9', fecha: '2026-12-08', completada: 'si' as const, ejercicios: [porSerie([serie(6, 9, 24)])] },
        { id: 'c', planId: 'p3', sesionId: 's1', fecha: '2026-12-15', completada: 'si' as const, ejercicios: [porSerie([serie(8, 8, 22)])], enCurso: true },
      ],
    }
    expect(ultimaVez(d, 'sentadilla-goblet', 'c')?.registroId).toBe('b')
    expect(historialEjercicio(d, 'sentadilla-goblet').map((h) => h.registroId)).toEqual(['c', 'b', 'a'])
    expect(historialEjercicio(d, 'sentadilla-goblet')[2].nota).toBe('agarre')
    expect(mejorMarca(d, 'sentadilla-goblet', 'c')).toBe(e1rm(24, 6, 9))
  })
  it('mismo ejercicio otra vez en la semana tras un fallo duro → −5 % al prellenar', () => {
    let d = datosPrueba({ nivel: 'intermedio' })
    const p = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = conPlan(d, p)
    const ids = p.sesiones.map((s) => new Set(s.ejercicios.filter((e) => e.cargable && e.cargaKg).map((e) => e.ejercicioId)))
    const rep = [...ids[0]].find((id) => ids.slice(1).some((x) => x.has(id)))
    if (!rep) return // el plan no repite cargables: nada que comprobar
    const e0 = p.sesiones[0].ejercicios.find((e) => e.ejercicioId === rep)!
    d = guardarRegistro(d, {
      id: 'r0', planId: p.id, sesionId: p.sesiones[0].id, fecha: '2026-12-14', completada: 'si',
      ejercicios: [{ ejercicioId: rep, espacio: e0.espacio, valores: [], series: series(e0, e0.rangoMin - 1, 9) }],
    })
    const otra = p.sesiones.find((s, i) => i > 0 && s.ejercicios.some((e) => e.ejercicioId === rep))!
    const e1 = otra.ejercicios.find((e) => e.ejercicioId === rep)!
    expect(seriesIniciales(d, p, e1, otra.id, null)[0].cargaKg).toBeLessThan(e1.cargaKg!)
  })
})

describe('estancamiento (reglas v3 §3.6)', () => {
  it('3 semanas sin mejor marca → reinicio −10 % y objetivo rMin; otra vez → cambiar en el próximo bloque', () => {
    let d = datosPrueba({ nivel: 'intermedio', ajustes: { descarga: 6 } })
    let p = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = conPlan(d, p)
    const objetivoEj = p.sesiones[0].ejercicios.find((e) => e.bloque === 'principal' && e.cargable)!
    // El estancamiento es por ejercicio (en todas sus sesiones de la semana).
    const clave = (e: EjercicioPlan) => e.ejercicioId === objetivoEj.ejercicioId
    // El elegido: siempre en el mínimo con RPE objetivo + 1 (mantiene, sin mejor marca). El resto, cumple todo.
    const fn = (e: EjercicioPlan) => (clave(e) ? series(e, e.rangoMin, e.rpeMax + 1) : series(e, Math.max(e.rangoMax, e.objetivo), e.rpeMax))
    const buscar = (pl: PlanSemanal) => pl.sesiones[0].ejercicios.find((e) => clave(e) && e.espacio === objetivoEj.espacio)!
    const historial: { carga?: number; sin?: number; nota?: string }[] = []
    for (let k = 0; k < 4; k++) {
      d = registrarPorSerie(d, p, fn)
      const r = siguienteSemana(d, new Date(2026, 11, 14 + 7 * (k + 1)))
      d = conPlan({ ...d, planes: d.planes.map((x) => (x.id === p.id ? { ...x, cerrada: true } : x)) }, r.plan)
      p = r.plan
      const e = buscar(p)
      historial.push({ carga: e.cargaKg, sin: e.semanasSinMejora, nota: e.nota })
    }
    expect(p.tipo).toBe('carga')
    // La 1.ª semana fija la mejor marca del mesociclo; después, 1, 2 y a la 3.ª se reinicia.
    expect(historial.map((h) => h.sin ?? 0)).toEqual([0, 1, 2, 0])
    expect(historial[3].nota).toBe('Llevas 3 semanas sin mejorar: bajamos 10 % para volver a subir con mejor técnica.')
    expect(historial[3].carga!).toBeLessThan(historial[2].carga!)
    expect(buscar(p).objetivo).toBe(buscar(p).rangoMin)
    expect(buscar(p).reinicios).toBe(1)
    // Estancado otra vez después del reinicio (se adelantan 2 semanas sin mejora).
    for (const s of p.sesiones) for (const e of s.ejercicios) if (clave(e)) e.semanasSinMejora = 2
    d = registrarPorSerie(d, p, fn)
    p = siguienteSemana(d, new Date(2027, 0, 18)).plan
    expect(buscar(p).cambiarEnProximoMeso).toBe(true)
    expect(buscar(p).nota).toMatch(/próximo bloque lo cambiamos/)
  })
})

describe('migración de registros v7 → v8 (reglas v3 §4.3)', () => {
  function datosV7(): DatosV7 {
    let d = datosPrueba({ nivel: 'intermedio' })
    const p = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = conPlan(d, p)
    p.sesiones.forEach((s, i) => {
      d = guardarRegistro(d, {
        id: `r${i}`, planId: p.id, sesionId: s.id, fecha: `2026-12-${14 + i}`, completada: 'si',
        ejercicios: s.ejercicios.map((e, j) => ({
          ejercicioId: e.ejercicioId,
          espacio: e.espacio,
          valores: Array(e.series).fill(j % 2 ? e.rangoMax : e.rangoMin),
          cargaKg: e.cargable ? (e.cargaKg ?? 30) : undefined,
          rpe: j % 3 ? e.rpeMax : e.rpeMax + 1,
        })),
      })
    })
    // Registros con el formato v7: sin series ni notas.
    const registros = d.registros.map((r) => ({
      ...r,
      ejercicios: r.ejercicios.map((x) => {
        const y = { ...x }
        delete y.series
        return y
      }),
    }))
    const resto: Partial<DatosApp> = { ...d }
    delete resto.notasEjercicio
    return { ...(resto as Omit<DatosApp, 'version' | 'notasEjercicio'>), registros, version: 7 }
  }
  it('cada registro pasa a series sin perder valores, carga, RPE ni dolor', () => {
    const v7 = datosV7()
    const m = migrarV7(v7)
    expect(m.version).toBe(8)
    expect(m.notasEjercicio).toEqual({})
    const viejo = v7.registros[0].ejercicios[0]
    const nuevo = m.registros[0].ejercicios[0]
    expect(nuevo.valores).toEqual(viejo.valores)
    expect(nuevo.cargaKg).toEqual(viejo.cargaKg)
    expect(nuevo.rpe).toEqual(viejo.rpe)
    expect(nuevo.series).toHaveLength(viejo.valores.length)
    expect(nuevo.series!.at(-1)!.rpe).toBe(viejo.rpe)
    expect(nuevo.series!.slice(0, -1).every((s) => s.rpe === undefined && s.hecha)).toBe(true)
  })
  it('un respaldo v7 importado da la misma semana siguiente que antes de migrar', () => {
    const v7 = datosV7()
    const m = validarDatos(JSON.parse(JSON.stringify(v7)))
    expect(m.version).toBe(8)
    const antes = siguienteSemana({ ...(v7 as unknown as DatosApp), notasEjercicio: {} }, AHORA).plan
    const despues = siguienteSemana(m, AHORA).plan
    const resumen = (p: PlanSemanal) => p.sesiones.flatMap((s) => s.ejercicios.map((e) => [e.ejercicioId, e.cargaKg, e.objetivo, e.semanasFallo]))
    expect(resumen(despues)).toEqual(resumen(antes))
  })
  it('las notas fijas y por día viajan en el respaldo (recortadas a 200 caracteres)', () => {
    const v7 = datosV7()
    const m = migrarV7(v7)
    const conNotas = {
      ...m,
      notasEjercicio: { 'sentadilla-goblet': 'asiento en 4', malo: 3 as unknown as string },
      registros: m.registros.map((r, i) => (i ? r : { ...r, ejercicios: r.ejercicios.map((e, j) => (j ? e : { ...e, nota: 'x'.repeat(300) })) })),
    }
    const back = validarDatos(JSON.parse(JSON.stringify(conNotas)))
    expect(back.notasEjercicio).toEqual({ 'sentadilla-goblet': 'asiento en 4' })
    expect(back.registros[0].ejercicios[0].nota).toHaveLength(200)
  })
})
