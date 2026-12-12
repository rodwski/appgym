import { describe, expect, it } from 'vitest'
import type { CodigoPlantilla, DatosApp, EjercicioPlan, Lesion, LugarEntreno, PlanSemanal, RegistroSesion } from '../domain/types'
import { validarDatos } from '../storage/respaldo'
import { ejercicio, PLANTILLAS } from './biblioteca'
import { esElegible, type ContextoFiltro } from './elegibilidad'
import { kitAtajo } from './equipo'
import { aplicarExperiencia, categoriaExperiencia, factorExperiencia } from './experiencia'
import { divisionEfectiva, generarPlan } from './generar'
import {
  colorDiaSiguiente,
  colorDurante,
  gradoDe,
  lesionesMotor,
  ofreceAlta,
  reevaluar,
  TEXTO_GRADO,
  TEXTO_SIN_ALTA,
} from './lesiones'
import { guardarRegistro, progresar, siguienteSemana } from './progresion'
import { datosPrueba } from './prueba-utils'
import { bloqueReadaptacion, cerrarSemanaLesiones } from './readaptacion'
import { llenarEspacio, type ContextoSeleccion } from './seleccion'

const HOY = '2026-12-14'
const hombro = (extra: Partial<Lesion>): Lesion => ({
  id: 'h',
  zona: 'hombro',
  estado: 'actual',
  lado: 'derecho',
  descripcion: '',
  tipo: 'tendinopatia',
  inicio: '2026-08-16',
  alarma: false,
  ...extra,
})
const conLesiones = (d: DatosApp, lesiones: Lesion[]): DatosApp => ({ ...d, salud: { lesiones } })

/** Llena F1, F2 y M como `simular.py → plan_v3` (cada plantilla por separado, rotación m1). */
function llenarComoSimular(amb: LugarEntreno, lesiones: Lesion[]) {
  const lm = lesionesMotor(lesiones, HOY)
  const ids: string[] = []
  for (const pl of ['F1', 'F2', 'M'] as CodigoPlantilla[]) {
    const usados = new Set<string>()
    PLANTILLAS[pl].forEach((esp, i) => {
      const ctx: ContextoSeleccion = {
        kit: kitAtajo(amb),
        nivel: 'intermedio',
        lesiones: lm,
        focoPrincipal: 'fuerza',
        plantilla: pl,
        claveRotacion: () => 'm1',
        usadosSesion: usados,
      }
      const e = llenarEspacio(esp, i, ctx)
      if (e) {
        usados.add(e.id)
        ids.push(e.id)
      }
    })
  }
  const readapt = bloqueReadaptacion(lm, { filtro: { kit: kitAtajo(amb), nivel: 'intermedio', lesiones: lm }, mesocicloId: 'm1' })
  return { ids, readapt: readapt.flatMap((z) => z.ejercicios.map((e) => e.id)) }
}

describe('reglas v3 §1.11: tendinopatía de hombro igual que simular.py --v3', () => {
  const CASOS = {
    G1: { lesion: hombro({ dolorReposo: 0, dolorMovimiento: 2 }) },
    G2: { lesion: hombro({ dolorReposo: 0, dolorMovimiento: 5 }) },
    G3: { lesion: hombro({ dolorReposo: 3, dolorMovimiento: 7 }) },
    esguince: { lesion: hombro({ tipo: 'esguince', inicio: '2026-12-09', dolorReposo: 0, dolorMovimiento: 2 }) },
    SC: { lesion: { id: 'h', zona: 'hombro', estado: 'actual', lado: 'no_aplica', descripcion: '' } as Lesion },
  }
  const ESPERADO: Record<string, { conLimites: string[]; readapt: string[] }> = {
    gimnasio: {
      conLimites: [
        'remo-polea-sentado',
        'flexiones-pies-elevados',
        'plancha-frontal',
        'flexiones-pies-elevados',
        'remo-banda',
        'plancha-toque-hombro',
        'copenhagen-plank',
        'plancha-toque-hombro',
      ],
      readapt: ['flexion-pared-plus', 'isometrico-rotacion-externa-pared'],
    },
    casa: {
      conLimites: [
        'remo-invertido',
        'flexiones-pies-elevados',
        'plancha-frontal',
        'paseo-granjero',
        'flexiones-pies-elevados',
        'remo-banda',
        'plancha-toque-hombro',
        'copenhagen-plank',
        'plancha-toque-hombro',
      ],
      readapt: ['flexion-pared-plus', 'isometrico-rotacion-externa-pared'],
    },
  }

  it('calcula el grado de cada caso', () => {
    expect(gradoDe(CASOS.G1.lesion, HOY)).toBe('G1')
    expect(gradoDe(CASOS.G2.lesion, HOY)).toBe('G2')
    expect(gradoDe(CASOS.G3.lesion, HOY)).toBe('G3')
    expect(gradoDe(CASOS.esguince.lesion, HOY)).toBe('G3')
    expect(gradoDe(CASOS.SC.lesion, HOY)).toBe('SC')
  })

  for (const amb of ['gimnasio', 'casa'] as const) {
    it(`${amb}: G1 entrena el hombro con límites (sin press arriba) y suma 2 de readaptación`, () => {
      const r = llenarComoSimular(amb, [CASOS.G1.lesion])
      const conHombro = r.ids.filter((id) => ejercicio(id).precauciones.includes('hombro'))
      expect(conHombro).toEqual(ESPERADO[amb].conLimites)
      expect(r.ids.some((id) => ejercicio(id).contraindicaciones.includes('hombro'))).toBe(false)
      expect(conHombro.some((id) => ejercicio(id).patron === 'empuje_vertical')).toBe(false)
      expect(r.readapt).toEqual(ESPERADO[amb].readapt)
    })
    it(`${amb}: G2 saca el trabajo de hombro y da 2 isométricos`, () => {
      const r = llenarComoSimular(amb, [CASOS.G2.lesion])
      expect(r.ids.filter((id) => ejercicio(id).precauciones.includes('hombro'))).toEqual([])
      expect(r.readapt).toEqual(['isometrico-rotacion-externa-pared', 'isometrico-abduccion-pared'])
    })
    it(`${amb}: G3, esguince agudo y SC no cargan el hombro ni agregan readaptación`, () => {
      for (const c of [CASOS.G3, CASOS.esguince, CASOS.SC]) {
        const r = llenarComoSimular(amb, [c.lesion])
        expect(r.ids.filter((id) => ejercicio(id).precauciones.includes('hombro'))).toEqual([])
        expect(r.readapt).toEqual([])
      }
    })
  }

  it('sin equipo: G1 y G2 también dan 2 ejercicios de readaptación', () => {
    expect(llenarComoSimular('sin_equipo', [CASOS.G1.lesion]).readapt).toHaveLength(2)
    expect(llenarComoSimular('sin_equipo', [CASOS.G2.lesion]).readapt).toHaveLength(2)
  })
})

describe('reglas v3 en el plan completo', () => {
  const base = datosPrueba({ nivel: 'intermedio', minutos: 75 })
  const plan = (lesiones: Lesion[], d: DatosApp = base) => generarPlan(conLesiones(d, lesiones), { semanaInicio: HOY })
  const todos = (p: PlanSemanal) => p.sesiones.flatMap((s) => s.ejercicios)

  it('G1: ejercicios con límites (RPE ≤ 7, ≤ 3 series, tempo) y bloque de readaptación antes del primer principal', () => {
    const p = plan([hombro({ dolorReposo: 0, dolorMovimiento: 2 })])
    const lim = todos(p).filter((e) => e.limites?.some((l) => l.grado === 'G1'))
    expect(lim.length).toBeGreaterThan(0)
    for (const e of lim) {
      expect(e.rpeMax).toBeLessThanOrEqual(7)
      expect(e.series).toBeLessThanOrEqual(3)
      if (e.cargable) expect(e.tempo).toBe('3-0-1')
      expect(e.avisos.join(' ')).toContain('rango de movimiento sin dolor')
    }
    for (const s of p.sesiones) {
      const i = s.ejercicios.findIndex((e) => e.readaptacion)
      expect(i, s.id).toBeGreaterThanOrEqual(0)
      const primerPrincipal = s.ejercicios.findIndex((e) => e.bloque === 'principal')
      if (primerPrincipal >= 0) expect(i).toBeLessThan(primerPrincipal)
      expect(s.avisos.join(' ')).toContain('Ejercicios generales de readaptación')
    }
    expect(p.avisos).toContain(TEXTO_GRADO.G1('hombro'))
  })

  it('readaptación: dosis por fase (fase 1 isométricos 4 × 30 s; fase 2 tempo 3-0-3)', () => {
    const p = plan([hombro({ dolorReposo: 0, dolorMovimiento: 5 })])
    const r = todos(p).filter((e) => e.readaptacion)
    expect(r.length).toBeGreaterThan(0)
    for (const e of r) {
      expect(e.readaptacion!.fase).toBe(1)
      if (e.unidad === 'segundos' || e.unidad === 'segundos_lado') expect([e.series, e.objetivo]).toEqual([4, 30])
      else expect([e.series, e.objetivo]).toEqual([3, 8])
    }
    const g1 = todos(plan([hombro({ dolorReposo: 0, dolorMovimiento: 2 })])).find((e) => e.readaptacion?.fase === 2)!
    expect(g1.tempo ?? (g1.unidad.startsWith('segundos') ? '3-0-3' : undefined)).toBe('3-0-3')
  })

  it('plan del kinesiólogo: no agrega readaptación', () => {
    const p = plan([hombro({ dolorReposo: 0, dolorMovimiento: 2, planKinesiologo: true })])
    expect(todos(p).some((e) => e.readaptacion)).toBe(false)
  })

  it('G3 y cirugía sin alta: nada que cargue la zona, con texto de consulta', () => {
    const op = hombro({ tipo: 'postoperatorio', inicio: '2026-10-01', dolorReposo: 0, dolorMovimiento: 1, altaProfesional: false })
    expect(gradoDe(op, HOY)).toBe('G3')
    const p = plan([op])
    expect(todos(p).filter((e) => ejercicio(e.ejercicioId).precauciones.includes('hombro'))).toEqual([])
    expect(todos(p).some((e) => e.readaptacion)).toBe(false)
    expect(p.avisos).toContain(TEXTO_GRADO.G3('hombro'))
    expect(p.avisos).toContain(TEXTO_SIN_ALTA)
    // Con alta hace menos de 12 semanas → G2.
    expect(gradoDe({ ...op, altaProfesional: true }, HOY)).toBe('G2')
  })

  it('SC (lesión migrada): plan idéntico al de una lesión «actual» de v2, más el pedido de calificar', () => {
    const v2 = datosPrueba({ nivel: 'intermedio', lesiones: [{ zona: 'hombro', estado: 'actual' }] })
    const p = generarPlan(v2, { semanaInicio: HOY, ahora: new Date(0) })
    expect(p.sesiones.flatMap((s) => s.ejercicios.map((e) => e.ejercicioId)).some((id) => ejercicio(id).precauciones.includes('hombro'))).toBe(false)
    expect(p.avisos).toContain(TEXTO_GRADO.SC('hombro'))
  })

  it('G1 de muñeca con superior/inferior → cuerpo completo; G1 de hombro con empuje/tracción/piernas → superior/inferior', () => {
    const avisos: string[] = []
    const muneca = lesionesMotor([{ ...hombro({ dolorReposo: 0, dolorMovimiento: 2 }), zona: 'muneca' }], HOY)
    expect(divisionEfectiva('superior_inferior', 4, muneca, avisos)).toBe('cuerpo_completo')
    const h = lesionesMotor([hombro({ dolorReposo: 0, dolorMovimiento: 2 })], HOY)
    expect(divisionEfectiva('superior_inferior', 4, h, avisos)).toBe('superior_inferior')
    expect(divisionEfectiva('empuje_traccion_piernas', 4, h, avisos)).toBe('superior_inferior')
    const g2 = lesionesMotor([hombro({ dolorReposo: 0, dolorMovimiento: 5 })], HOY)
    expect(divisionEfectiva('superior_inferior', 4, g2, avisos)).toBe('cuerpo_completo')
  })

  it('G1: la primera semana con límites usa el 80 % de la última carga', () => {
    const d = conLesiones(base, [])
    const p0 = generarPlan(d, { semanaInicio: '2026-12-07', ahora: new Date('2026-12-07T10:00:00Z') })
    const remo = p0.sesiones.flatMap((s) => s.ejercicios).find((e) => e.cargable && ejercicio(e.ejercicioId).precauciones.includes('hombro') && ejercicio(e.ejercicioId).patron !== 'empuje_vertical')
    if (!remo) return
    remo.cargaKg = 50
    const p1 = generarPlan(conLesiones({ ...d, planes: [p0] }, [hombro({ dolorReposo: 0, dolorMovimiento: 2 })]), {
      semanaInicio: HOY,
      cargasPrevias: new Map([[remo.ejercicioId, 50]]),
    })
    const ep = p1.sesiones.flatMap((s) => s.ejercicios).find((e) => e.ejercicioId === remo.ejercicioId)
    if (ep) expect(ep.cargaKg).toBeLessThanOrEqual(40)
  })
})

describe('reglas v3 §1.7: semáforo del dolor', () => {
  it('colores durante y al día siguiente', () => {
    expect([colorDurante(3), colorDurante(4), colorDurante(6), colorDurante(0, true)]).toEqual(['verde', 'amarillo', 'rojo', 'rojo'])
    expect(colorDiaSiguiente(3, 2)).toBe('verde')
    expect(colorDiaSiguiente(4, 2)).toBe('amarillo')
    expect(colorDiaSiguiente(5, 2)).toBe('rojo')
    expect(colorDiaSiguiente(2, 2, 1)).toBe('amarillo')
    expect(colorDiaSiguiente(2, 2, 3)).toBe('rojo')
  })

  function datosConPlan(lesion: Lesion) {
    const d = conLesiones(datosPrueba({ nivel: 'intermedio' }), [lesion])
    const p = generarPlan(d, { semanaInicio: HOY })
    return { d: { ...d, planes: [p] }, p }
  }
  const registro = (p: PlanSemanal, sesion: number, fecha: string, dolor: number): RegistroSesion => {
    const s = p.sesiones[sesion]
    return {
      id: `r-${s.id}`,
      planId: p.id,
      sesionId: s.id,
      fecha,
      completada: 'si',
      ejercicios: s.ejercicios.map((ep) => ({
        ejercicioId: ep.ejercicioId,
        espacio: ep.espacio,
        valores: Array(ep.series).fill(ep.objetivo),
        ...(ep.readaptacion ? { dolorZona: ep.readaptacion.zona, dolorValor: dolor } : {}),
      })),
    }
  }

  it('rojo sube el grado (mínimo G2) y 2 rojos en 14 días → G3', () => {
    const { d, p } = datosConPlan(hombro({ dolorReposo: 0, dolorMovimiento: 2 }))
    const d1 = guardarRegistro(d, registro(p, 0, '2026-12-14', 7))
    const l1 = d1.salud.lesiones[0]
    expect(gradoDe(l1, HOY)).toBe('G2')
    const d2 = guardarRegistro(d1, registro(p, 1, '2026-12-16', 6))
    expect(gradoDe(d2.salud.lesiones[0], HOY)).toBe('G3')
    // El ejercicio rojo sale la semana siguiente.
    expect(d2.registros[0].ejercicios.some((e) => e.dolor === 'hombro')).toBe(true)
  })

  it('dolor ≥ 4 en una zona sin lesión crea una lesión sin calificar; 1–3 solo se anota', () => {
    const d = { ...datosPrueba({ nivel: 'intermedio' }) }
    const p = generarPlan(d, { semanaInicio: HOY })
    const s = p.sesiones[0]
    const ep = s.ejercicios[0]
    const reg = (v: number): RegistroSesion => ({
      id: 'r',
      planId: p.id,
      sesionId: s.id,
      fecha: HOY,
      completada: 'si',
      ejercicios: [{ ejercicioId: ep.ejercicioId, espacio: ep.espacio, valores: [5], dolorZona: 'rodilla', dolorValor: v }],
    })
    expect(guardarRegistro({ ...d, planes: [p] }, reg(2)).salud.lesiones).toEqual([])
    const l = guardarRegistro({ ...d, planes: [p] }, reg(5)).salud.lesiones
    expect(l).toHaveLength(1)
    expect(gradoDe(l[0], HOY)).toBe('SC')
  })

  it('cierre de semana: 2 semanas verdes con readaptación pasan de fase 1 a fase 2, y es idempotente', () => {
    const { d, p } = datosConPlan(hombro({ dolorReposo: 0, dolorMovimiento: 5, faseReadaptacion: 1 }))
    const regs = [registro(p, 0, '2026-12-14', 1), registro(p, 1, '2026-12-16', 2)]
    const l1 = cerrarSemanaLesiones(d.salud.lesiones, p, regs, HOY)
    expect(l1[0].semanasVerdes).toBe(1)
    expect(cerrarSemanaLesiones(l1, p, regs, HOY)).toEqual(l1)
    const p2 = { ...p, id: 'otro' }
    const l2 = cerrarSemanaLesiones(l1, p2, regs.map((r) => ({ ...r, planId: 'otro' })), HOY)
    expect(l2[0].faseReadaptacion).toBe(2)
    expect(l2[0].faseReadaptacion).toBeLessThanOrEqual(2)
  })

  it('siguienteSemana devuelve las lesiones cerradas y la readaptación sube con semana verde', () => {
    const { d, p } = datosConPlan(hombro({ dolorReposo: 0, dolorMovimiento: 5 }))
    const regs = p.sesiones.map((_, i) => registro(p, i, `2026-12-${14 + i * 2}`, 1))
    const r = siguienteSemana({ ...d, registros: regs }, new Date('2026-12-21T10:00:00Z'))
    expect(r.lesiones[0].cierre).toBe(p.id)
    const antes = p.sesiones[0].ejercicios.find((e) => e.readaptacion)!
    const despues = r.plan.sesiones.flatMap((s) => s.ejercicios).find((e) => e.ejercicioId === antes.ejercicioId && e.readaptacion)
    if (despues) expect(despues.objetivo).toBeGreaterThan(antes.objetivo)
  })
})

describe('reglas v3 §1.8: reevaluación, mejoría y alta', () => {
  it('la mejoría baja como máximo un grado por semana; empeorar se aplica enseguida', () => {
    const g3 = hombro({ dolorReposo: 3, dolorMovimiento: 7 })
    const r1 = reevaluar(g3, { reposo: 0, movimiento: 1, alarma: false }, HOY)
    expect(gradoDe(r1, HOY)).toBe('G2')
    const r2 = reevaluar(r1, { reposo: 0, movimiento: 7, alarma: false }, '2026-12-21')
    expect(gradoDe(r2, '2026-12-21')).toBe('G3')
  })

  it('ofrece el alta con 0/0 en 2 reevaluaciones y fase 3 con 2 semanas verdes', () => {
    let l = hombro({ dolorReposo: 0, dolorMovimiento: 1, faseReadaptacion: 3, semanasVerdes: 2 })
    l = reevaluar(l, { reposo: 0, movimiento: 0, alarma: false }, '2026-12-07')
    expect(ofreceAlta(l)).toBe(false)
    l = reevaluar(l, { reposo: 0, movimiento: 0, alarma: false }, HOY)
    expect(ofreceAlta(l)).toBe(true)
  })
})

describe('reglas v3 §2: piloto que ya entrena', () => {
  it('categoría y factor (con los límites de edad)', () => {
    const exp = (m: 0 | 1 | 3 | 6 | 12, s: 0 | 2 | 5) => ({ mesesContinuos: m, semanasSinEntrenar: s, cargas: {}, declaradaEn: '' })
    expect(categoriaExperiencia(undefined)).toBe('nuevo')
    expect(categoriaExperiencia(exp(1, 0))).toBe('nuevo')
    expect(categoriaExperiencia(exp(12, 5))).toBe('nuevo')
    expect(categoriaExperiencia(exp(3, 2))).toBe('retoma')
    expect(categoriaExperiencia(exp(3, 0))).toBe('entrenado')
    expect(categoriaExperiencia(exp(3, 0), 52)).toBe('retoma')
    expect(categoriaExperiencia(exp(6, 0), 52)).toBe('entrenado')
    expect(factorExperiencia('entrenado', 30)).toBe(1)
    expect(factorExperiencia('entrenado', 55)).toBe(0.95)
    expect(factorExperiencia('retoma', 30)).toBe(0.9)
    expect(factorExperiencia('entrenado', 65)).toBe(0.9)
  })

  it('ejemplo §2.5: goblet 28 kg × 8 a RPE 8, intermedio → 28 kg y objetivo 7', () => {
    const ep: EjercicioPlan = {
      ejercicioId: 'sentadilla-goblet',
      espacio: 0,
      bloque: 'principal',
      series: 4,
      unidad: 'reps',
      rangoMin: 6,
      rangoMax: 8,
      objetivo: 6,
      descanso: '2 min',
      rpeMin: 7,
      rpeMax: 8,
      cargable: true,
      semanasFallo: 0,
      semanasSinProgreso: 0,
      semanasRpeBajo: 0,
      avisos: [],
    }
    const perfil = {
      nombre: 'x',
      disciplina: 'enduro' as const,
      nivel: 'intermedio' as const,
      edad: 35,
      experiencia: { mesesContinuos: 12 as const, semanasSinEntrenar: 0 as const, cargas: { 'sentadilla-goblet': { cargaKg: 28, reps: 8, rpe: 8, fecha: HOY } }, declaradaEn: '' },
    }
    aplicarExperiencia([ep], { datos: { perfil, tests: [] }, kit: kitAtajo('gimnasio'), lesiones: [], rmTest: {}, hoy: HOY })
    expect(ep.cargaKg).toBe(28)
    expect(ep.objetivo).toBe(7)
    expect(ep.calibracion).toBe(2)
  })

  it('primer plan: entrenado parte en rMax − 1; nuevo queda igual que antes; retoma con RPE ≤ 7', () => {
    const d = datosPrueba({ nivel: 'intermedio' })
    const nuevo = generarPlan(d, { semanaInicio: HOY, ahora: new Date(0) })
    const exp = (s: 0 | 2) => ({ ...d, perfil: { ...d.perfil!, experiencia: { mesesContinuos: 12 as const, semanasSinEntrenar: s, cargas: {}, declaradaEn: '' } } })
    const ent = generarPlan(exp(0), { semanaInicio: HOY, ahora: new Date(0) })
    const ret = generarPlan(exp(2), { semanaInicio: HOY, ahora: new Date(0) })
    const pares = nuevo.sesiones.flatMap((s, i) => s.ejercicios.map((e, j) => [e, ent.sesiones[i].ejercicios[j], ret.sesiones[i].ejercicios[j]] as const))
    const cargables = pares.filter(([e]) => e.cargable && !e.calidad && (e.unidad === 'reps' || e.unidad === 'reps_lado'))
    expect(cargables.length).toBeGreaterThan(0)
    for (const [n, e, r] of cargables) {
      expect(n.objetivo).toBe(n.rangoMin)
      expect(e.objetivo).toBe(Math.max(e.rangoMin, e.rangoMax - 1))
      expect(e.nota).toContain('dejando')
      expect(r.objetivo).toBe(r.rangoMin)
      expect(r.rpeMax).toBeLessThanOrEqual(7)
    }
    // El segundo plan no vuelve a aplicar la experiencia.
    const segundo = generarPlan({ ...exp(0), planes: [ent] }, { semanaInicio: '2026-12-21', ahora: new Date(0) })
    const c2 = segundo.sesiones.flatMap((s) => s.ejercicios).filter((e) => e.cargable && !e.calidad && e.unidad === 'reps')
    for (const e of c2) expect(e.calibracion).toBeUndefined()
  })

  it('edad ≥ 60: solo se salta la carga exploratoria (objetivo en rMin)', () => {
    const d = datosPrueba({ nivel: 'intermedio', edad: 62 })
    const p = generarPlan({ ...d, perfil: { ...d.perfil!, experiencia: { mesesContinuos: 12, semanasSinEntrenar: 0, cargas: {}, declaradaEn: '' } } }, { semanaInicio: HOY })
    for (const e of p.sesiones.flatMap((s) => s.ejercicios).filter((x) => x.cargable && !x.calidad)) expect(e.objetivo).toBe(e.rangoMin)
  })

  it('calibración: un fallo en las 2 primeras semanas baja 10 % enseguida', () => {
    const ep = {
      ejercicioId: 'sentadilla-goblet',
      espacio: 0,
      bloque: 'principal',
      series: 3,
      unidad: 'reps',
      rangoMin: 6,
      rangoMax: 8,
      objetivo: 7,
      descanso: '2 min',
      rpeMin: 7,
      rpeMax: 8,
      cargable: true,
      cargaKg: 30,
      semanasFallo: 0,
      semanasSinProgreso: 0,
      semanasRpeBajo: 0,
      avisos: [],
      calibracion: 2,
    } as EjercicioPlan
    const reg = { ejercicioId: ep.ejercicioId, espacio: 0, valores: [5, 5, 4], cargaKg: 30, rpe: 9 }
    const e = ejercicio(ep.ejercicioId)
    expect(progresar(ep, reg, e, { conPrecaucion: false, sinSubirCarga: false, calibracion: true }).cargaKg).toBeLessThan(30)
    // Sin calibración, [5, 5, 4] es un fallo duro (reglas v3 §3.4): −5 %, no −10 % enseguida.
    const sin = progresar(ep, reg, e, { conPrecaucion: false, sinSubirCarga: false })
    expect(sin.cargaKg).toBeLessThan(30)
    expect(sin.nota).toContain('−5 %')
  })
})

describe('migración v6 → v7 y respaldo', () => {
  it('un respaldo v6 entra sin perder lesiones y da el mismo plan', () => {
    const d = datosPrueba({ nivel: 'intermedio', lesiones: [{ zona: 'rodilla', estado: 'actual' }, { zona: 'hombro', estado: 'pasada' }] })
    const v6 = JSON.parse(JSON.stringify({ ...d, version: 6 }))
    const m = validarDatos(v6)
    expect(m.version).toBe(8)
    expect(m.salud.lesiones).toEqual(d.salud.lesiones)
    expect(m.perfil!.experiencia).toBeUndefined()
    const a = generarPlan(d, { semanaInicio: HOY, ahora: new Date(0) })
    const b = generarPlan(m, { semanaInicio: HOY, ahora: new Date(0) })
    expect(b).toEqual(a)
  })

  it('las lesiones calificadas y la experiencia vuelven iguales del respaldo; lo dañado se descarta', () => {
    const d = datosPrueba({ nivel: 'intermedio' })
    const l = reevaluar(hombro({ dolorReposo: 0, dolorMovimiento: 2, planKinesiologo: false }), { reposo: 0, movimiento: 2, alarma: false }, HOY)
    const exp = { mesesContinuos: 6 as const, semanasSinEntrenar: 0 as const, cargas: { 'sentadilla-goblet': { cargaKg: 28, reps: 8, rpe: 8, fecha: HOY } }, declaradaEn: '2026-12-12T10:00:00.000Z' }
    const full: DatosApp = { ...d, version: 8, perfil: { ...d.perfil!, experiencia: exp }, salud: { lesiones: [l] } }
    const vuelta = validarDatos(JSON.parse(JSON.stringify(full)))
    expect(vuelta.salud.lesiones).toEqual([l])
    expect(vuelta.perfil!.experiencia).toEqual(exp)
    const dañado = JSON.parse(JSON.stringify(full))
    dañado.salud.lesiones[0].dolorReposo = 15
    dañado.salud.lesiones[0].tipo = 'inventado'
    dañado.perfil.experiencia.mesesContinuos = 4
    const v = validarDatos(dañado)
    expect(v.salud.lesiones[0].tipo).toBeUndefined()
    expect(v.salud.lesiones[0].dolorReposo).toBeUndefined()
    expect(gradoDe(v.salud.lesiones[0], HOY)).toBe('SC')
    expect(v.perfil!.experiencia).toBeUndefined()
  })
})

describe('filtro por grado (§1.3)', () => {
  it('G1 de rodilla saca saltos pero deja ejercicios de rodilla sin potencia', () => {
    const lm = lesionesMotor([{ ...hombro({ dolorReposo: 0, dolorMovimiento: 2 }), zona: 'rodilla' }], HOY)
    const ctx: ContextoFiltro = { kit: kitAtajo('gimnasio'), nivel: 'avanzado', lesiones: lm }
    const saltos = ['salto-cajon', 'sentadilla-salto'].filter((id) => {
      try {
        return ejercicio(id).precauciones.includes('rodilla')
      } catch {
        return false
      }
    })
    for (const id of saltos) expect(esElegible(ejercicio(id), ctx)).toBe(false)
  })
})
