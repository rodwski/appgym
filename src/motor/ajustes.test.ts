import { describe, expect, it } from 'vitest'
import type { AjustesPlan, CodigoPlantilla, DatosApp, DiaSemana, EjercicioPlan, Equipo, FocoPrincipal, PlanSemanal } from '../domain/types'
import { ejercicio } from './biblioteca'
import { alternativasElegibles } from './seleccion'
import { elegiblePorEquipo, infoCarga, kitDeAtajo, maxDisponible, piezaCarga } from './equipo'
import { generarPlan, minutosParaTabla } from './generar'
import { guardarRegistro, progresar, semanasCarga, siguienteSemana } from './progresion'
import { datosPrueba } from './prueba-utils'
import { reparto } from './ubicacion'

const S = '2026-12-14'
const AHORA = new Date(2026, 11, 14)
const ENTORNO_CASA = kitDeAtajo('sin_equipo').piezas

const KITS: Record<string, Equipo> = {
  minimo: { atajo: null, piezas: ['pared', 'toalla'], pesos: {} },
  kb16: { atajo: null, piezas: [...ENTORNO_CASA, 'kettlebell'], pesos: { kettlebell: { pesosKg: [16] } } },
  kbVarias: { atajo: null, piezas: [...ENTORNO_CASA, 'kettlebell', 'banco'], pesos: { kettlebell: { pesosKg: [8, 12, 16, 16] } } },
  trxBanda: { atajo: null, piezas: [...ENTORNO_CASA, 'trx', 'banda_elastica', 'mini_banda'], pesos: {} },
  mancuernas10: { atajo: null, piezas: [...ENTORNO_CASA, 'mancuernas', 'banco'], pesos: { mancuernas: { pesoMaxKg: 10 } } },
  barraSola: { atajo: null, piezas: ['barra', 'discos', 'rack', 'banco', 'pared'], pesos: { discos: { totalKg: 40 } } },
  gimnasio: kitDeAtajo('gimnasio'),
  casa: kitDeAtajo('casa'),
}

const todos = (p: PlanSemanal) => p.sesiones.flatMap((s) => s.ejercicios.map((ep) => ({ s, ep })))

/** Registra la semana completa al tope con una carga alta para forzar el tope del equipo. */
function registrarAlTope(d: DatosApp, plan: PlanSemanal, cargaKg = 200): DatosApp {
  for (const s of plan.sesiones) {
    d = guardarRegistro(d, {
      id: `${plan.id}-${s.id}`,
      planId: plan.id,
      sesionId: s.id,
      fecha: plan.semanaInicio,
      completada: 'si',
      ejercicios: s.ejercicios.map((ep) => ({
        ejercicioId: ep.ejercicioId,
        espacio: ep.espacio,
        valores: Array(ep.series).fill(Math.max(ep.rangoMax, ep.objetivo)),
        cargaKg: ep.cargable ? (ep.cargaKg ?? cargaKg) : undefined,
        rpe: ep.rpeMin,
      })),
    })
  }
  return d
}

function comprobarKit(plan: PlanSemanal, kit: Equipo) {
  for (const { ep } of todos(plan)) {
    const e = ejercicio(ep.ejercicioId)
    expect(elegiblePorEquipo(e, kit), `${e.id} pide equipo que no está marcado`).toBe(true)
    if (ep.cargaKg !== undefined) {
      const info = infoCarga(e, kit)
      expect(info, `${e.id} sugiere carga sin pesas`).not.toBeNull()
      expect(ep.cargaKg, `${e.id}: ${ep.cargaKg} kg > máximo`).toBeLessThanOrEqual(info!.max)
    }
  }
}

describe('equipo exacto (reglas v2 §1)', () => {
  it('con un equipo marcado nunca aparece un ejercicio que pida algo no marcado ni una carga mayor al máximo', () => {
    const focos: FocoPrincipal[] = ['fuerza', 'potencia', 'resistencia']
    const divisiones: AjustesPlan['division'][] = ['automatica', 'superior_inferior', 'empuje_traccion_piernas']
    for (const [nombre, kit] of Object.entries(KITS)) {
      for (const foco of focos) {
        for (const division of divisiones) {
          let d = datosPrueba({ nivel: 'avanzado', foco, equipo: kit, diasGym: ['lun', 'mar', 'jue', 'vie'], ajustes: { division } })
          let plan = generarPlan(d, { semanaInicio: S, ahora: AHORA })
          d = { ...d, planes: [plan] }
          comprobarKit(plan, kit)
          // Varias semanas registrando cargas por encima de lo que hay: la sugerencia nunca pasa el máximo.
          for (let k = 0; k < 5; k++) {
            d = registrarAlTope(d, plan)
            plan = siguienteSemana(d, AHORA).plan
            d = { ...d, planes: [...d.planes, plan] }
            comprobarKit(plan, kit)
          }
          // Alternativas que ofrece la vista.
          for (const { s, ep } of todos(plan)) {
            for (const alt of alternativasElegibles(ep.ejercicioId, { kit, nivel: 'avanzado', lesiones: [] }, new Set(s.ejercicios.map((x) => x.ejercicioId)))) {
              expect(elegiblePorEquipo(alt, kit), `${nombre}: alternativa ${alt.id}`).toBe(true)
            }
          }
        }
      }
    }
  })

  it('los atajos dan el mismo plan que el equipo marcado a mano igual al atajo', () => {
    for (const lugar of ['gimnasio', 'casa', 'sin_equipo', 'exterior'] as const) {
      const a = generarPlan(datosPrueba({ lugar }), { semanaInicio: S, ahora: AHORA })
      const b = generarPlan(datosPrueba({ lugar, equipo: kitDeAtajo(lugar) }), { semanaInicio: S, ahora: AHORA })
      expect(b).toEqual(a)
    }
  })

  it('máximo disponible por pieza y modo (§1.3)', () => {
    const k: Equipo = { atajo: null, piezas: ['mancuernas', 'kettlebell', 'barra', 'discos'], pesos: { mancuernas: { pesoMaxKg: 24 }, kettlebell: { pesosKg: [12, 16, 16, 24] }, discos: { totalKg: 60 } } }
    expect(maxDisponible('mancuernas', 'par', k)).toBe(24)
    expect(maxDisponible('kettlebell', 'una', k)).toBe(24)
    expect(maxDisponible('kettlebell', 'par', k)).toBe(16)
    expect(maxDisponible('barra', 'barra', k)).toBe(80)
    expect(maxDisponible('barra', 'barra', { ...k, piezas: ['barra'] })).toBe(20)
  })

  it('carga mínima: el paseo del granjero pide 12 kg por mano; con mancuernas de 10 kg no aparece', () => {
    const granjero = ejercicio('paseo-granjero')
    expect(elegiblePorEquipo(granjero, KITS.mancuernas10)).toBe(false)
    expect(elegiblePorEquipo(granjero, { ...KITS.mancuernas10, pesos: { mancuernas: { pesoMaxKg: 12 } } })).toBe(true)
  })

  it('la pieza de carga es la de mayor peso; con empate, mancuernas', () => {
    const goblet = ejercicio('sentadilla-goblet')
    const k = (m: number, kb: number[]): Equipo => ({ atajo: null, piezas: ['mancuernas', 'kettlebell'], pesos: { mancuernas: { pesoMaxKg: m }, kettlebell: { pesosKg: kb } } })
    expect(piezaCarga(goblet, k(20, [24]))).toBe('kettlebell')
    expect(piezaCarga(goblet, k(24, [24]))).toBe('mancuernas')
  })

  it('técnica en bici solo con bici y espacio seguro', () => {
    const conBici = { ...kitDeAtajo('casa'), piezas: [...kitDeAtajo('casa').piezas, 'bici', 'espacio_seguro'] }
    const p1 = generarPlan(datosPrueba({ foco: 'tecnica', equipo: kitDeAtajo('casa') }), { semanaInicio: S, ahora: AHORA })
    const p2 = generarPlan(datosPrueba({ foco: 'tecnica', equipo: conBici }), { semanaInicio: S, ahora: AHORA })
    expect(p1.sesiones.some((s) => s.plantilla === 'T')).toBe(false)
    expect(p2.sesiones.some((s) => s.plantilla === 'T')).toBe(true)
  })
})

describe('tope de carga (§1.4): kettlebell [16] en el swing', () => {
  const swing = ejercicio('swing-kettlebell')
  const info = infoCarga(swing, KITS.kb16)!
  const base: EjercicioPlan = {
    ejercicioId: swing.id, espacio: 3, bloque: 'principal', series: 4, unidad: 'reps', rangoMin: 8, rangoMax: 12, objetivo: 12,
    descanso: '60 s', rpeMin: 7, rpeMax: 8, cargaKg: 16, cargable: true, semanasFallo: 0, semanasSinProgreso: 0, semanasRpeBajo: 0, avisos: [],
  }
  const op = { conPrecaucion: false, sinSubirCarga: false, info }
  const ok = (ep: EjercicioPlan) => ({ ejercicioId: swing.id, espacio: 3, valores: Array(ep.series).fill(ep.objetivo), rpe: 7, cargaKg: ep.cargaKg })
  it('reps hasta rMax + 4, después tempo 3-0-1 y, tras 2 semanas, listo para cambiar', () => {
    let ep = base
    const objetivos: number[] = []
    for (let k = 0; k < 8; k++) {
      const r = progresar(ep, ok(ep), swing, op)
      expect(r.cargaKg).toBe(16)
      ep = { ...ep, ...r }
      objetivos.push(ep.objetivo)
    }
    expect(objetivos.slice(0, 5)).toEqual([13, 14, 15, 16, 8])
    expect(ep.tempo).toBe('3-0-1')
    expect(ep.listoParaProgresar).toBe(true)
    expect(ep.nota).toMatch(/peso máximo de tus kettlebells \(16 kg\)/)
  })
  it('con más kettlebells sube al siguiente peso de la lista', () => {
    const i2 = infoCarga(swing, KITS.kbVarias)!
    const r = progresar(base, ok(base), swing, { ...op, info: i2, ritmo: 'agresivo' })
    expect(r.cargaKg).toBe(16) // 12 → 16 en la lista; el swing usa una sola pesa
    const r2 = progresar({ ...base, cargaKg: 12 }, ok({ ...base, cargaKg: 12 }), swing, { ...op, info: i2, ritmo: 'agresivo' })
    expect(r2.cargaKg).toBeLessThanOrEqual(16)
  })
  it('si se cambia el kit a uno más liviano, la carga sugerida baja al nuevo máximo', () => {
    let d = datosPrueba({ equipo: kitDeAtajo('casa'), nivel: 'avanzado' })
    const p1 = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = registrarAlTope({ ...d, planes: [p1] }, p1, 18)
    d = { ...d, equipo: KITS.mancuernas10 }
    const p2 = siguienteSemana(d, AHORA).plan
    comprobarKit(p2, KITS.mancuernas10)
  })
})

describe('tipo de división (§2)', () => {
  const plantillas = (p: PlanSemanal) => p.sesiones.map((s) => s.plantilla).sort()
  const sinBici = { diasBici: [] as never[] }
  const casos: [AjustesPlan['division'], FocoPrincipal, DiaSemana[], CodigoPlantilla[]][] = [
    ['cuerpo_completo', 'fuerza', ['lun', 'mie', 'vie'], ['F1', 'P', 'F2']],
    ['cuerpo_completo', 'fuerza', ['lun', 'mie', 'vie', 'sab'], ['F1', 'P', 'F2', 'R']],
    ['cuerpo_completo', 'resistencia', ['lun', 'mar', 'jue', 'vie'], ['R', 'F1', 'R', 'F2']],
    ['superior_inferior', 'fuerza', ['lun', 'jue'], ['I1', 'S1']],
    ['superior_inferior', 'fuerza', ['lun', 'mar', 'jue', 'vie'], ['I1', 'S1', 'I2', 'S2']],
    ['superior_inferior', 'potencia', ['lun', 'mar', 'jue', 'vie'], ['I2', 'S1', 'I1', 'S2']],
    ['empuje_traccion_piernas', 'fuerza', ['lun', 'mie', 'vie'], ['I1', 'TIR', 'EMP']],
    ['empuje_traccion_piernas', 'fuerza', ['lun', 'mar', 'jue', 'vie'], ['I1', 'TIR', 'EMP', 'I2']],
    ['empuje_traccion_piernas', 'carrera', ['lun', 'mar', 'jue', 'vie', 'sab'], ['I2', 'TIR', 'EMP', 'I1', 'R']],
  ]
  for (const [division, foco, dias, esperado] of casos) {
    it(`${division}, ${foco}, ${dias.length} días → ${esperado.join(', ')}`, () => {
      expect(reparto(foco, dias.length, division).sort()).toEqual([...esperado].sort())
      const p = generarPlan(datosPrueba({ foco, diasGym: dias, ajustes: { division }, ...sinBici }), { semanaInicio: S, ahora: AHORA })
      expect(plantillas(p)).toEqual([...esperado].sort())
    })
  }
  it('con menos días que el mínimo usa cuerpo completo y avisa', () => {
    const p = generarPlan(datosPrueba({ diasGym: ['lun', 'jue'], ajustes: { division: 'empuje_traccion_piernas' }, ...sinBici }), { semanaInicio: S, ahora: AHORA })
    expect(plantillas(p)).toEqual(['F1', 'F2'])
    expect(p.avisos.join(' ')).toMatch(/al menos 3 días/)
  })
  it('con lesión actual de hombro o muñeca, las divisiones por grupo pasan a cuerpo completo', () => {
    for (const zona of ['hombro', 'muneca'] as const) {
      const p = generarPlan(
        datosPrueba({ diasGym: ['lun', 'mar', 'jue', 'vie'], lesiones: [{ zona, estado: 'actual' }], ajustes: { division: 'superior_inferior' }, ...sinBici }),
        { semanaInicio: S, ahora: AHORA },
      )
      expect(p.sesiones.some((s) => ['S1', 'S2', 'I1', 'I2'].includes(s.plantilla))).toBe(false)
      expect(p.avisos.join(' ')).toMatch(/usamos cuerpo completo/)
    }
  })
  it('las sesiones de tren superior no se llenan con piernas (regionPasoB)', () => {
    const p = generarPlan(datosPrueba({ diasGym: ['lun', 'mar', 'jue', 'vie'], equipo: KITS.minimo, ajustes: { division: 'superior_inferior' }, ...sinBici }), { semanaInicio: S, ahora: AHORA })
    for (const s of p.sesiones.filter((x) => x.plantilla === 'S1' || x.plantilla === 'S2')) {
      for (const ep of s.ejercicios.filter((x) => x.bloque === 'principal')) {
        expect(['sentadilla', 'unilateral_pierna', 'bisagra', 'extension_cadera', 'salto']).not.toContain(ejercicio(ep.ejercicioId).patron)
      }
    }
  })
  it('separación por grupo: dos sesiones de piernas «alta» no van en días seguidos', () => {
    const p = generarPlan(datosPrueba({ diasGym: ['lun', 'mar', 'mie', 'jue'], ajustes: { division: 'superior_inferior' }, ...sinBici }), { semanaInicio: S, ahora: AHORA })
    const piernas = p.sesiones.filter((s) => s.plantilla === 'I1' || s.plantilla === 'I2').map((s) => ['lun', 'mar', 'mie', 'jue'].indexOf(s.dia))
    expect(piernas).toHaveLength(2)
    expect(Math.abs(piernas[0] - piernas[1])).toBeGreaterThanOrEqual(2)
  })
})

describe('foco secundario (§4)', () => {
  it('con 3 o más días, la última sesión pasa a la del secundario', () => {
    expect(reparto('fuerza', 4, 'automatica', 'resistencia')).toEqual(['F1', 'P', 'F2', 'R'])
    expect(reparto('fuerza', 3, 'automatica', 'potencia')).toEqual(['F1', 'P', 'P2'])
    expect(reparto('fuerza', 3, 'automatica', 'fuerza')).toEqual(['F1', 'P', 'F2']) // ya la tiene
    expect(reparto('fuerza', 2, 'automatica', 'potencia')).toEqual(['F1', 'F2'])
    expect(reparto('fuerza', 5, 'superior_inferior', 'potencia')).toEqual(['I1', 'S1', 'I2', 'S2', 'P2'])
  })
  it('movilidad como secundario agrega movilidad en la vuelta a la calma', () => {
    const p = generarPlan(datosPrueba({ ajustes: { focoSecundario: 'movilidad' } }), { semanaInicio: S, ahora: AHORA })
    for (const s of p.sesiones.filter((x) => x.plantilla !== 'M')) expect(s.vueltaCalma?.minutos).toBe(5)
  })
})

describe('énfasis por zona (§5)', () => {
  it('E1 suma una serie (tope 5) y E2 agrega un espacio en máximo 2 sesiones', () => {
    const d0 = datosPrueba({ diasGym: ['lun', 'mie', 'vie'], diasBici: [] })
    const d1 = datosPrueba({ diasGym: ['lun', 'mie', 'vie'], diasBici: [], ajustes: { enfasis: ['agarre'] } })
    const p0 = generarPlan(d0, { semanaInicio: S, ahora: AHORA })
    const p1 = generarPlan(d1, { semanaInicio: S, ahora: AHORA })
    const extra = p1.sesiones.filter((s) => s.ejercicios.some((ep) => ep.espacio >= 90 && ep.espacio < 100))
    expect(extra.length).toBe(2)
    for (const s of p1.sesiones) {
      const s0 = p0.sesiones.find((x) => x.id === s.id)!
      for (const ep of s0.ejercicios) {
        const e = ejercicio(ep.ejercicioId)
        const nuevo = s.ejercicios.find((x) => x.espacio === ep.espacio)
        if (!nuevo || nuevo.ejercicioId !== ep.ejercicioId) continue
        const esZona = ['agarre', 'brazos', 'acarreo'].includes(e.patron) && ['principal', 'accesorio', 'core'].includes(ep.bloque)
        expect(nuevo.series).toBe(esZona ? Math.max(ep.series, Math.min(5, ep.series + 1)) : ep.series)
      }
    }
  })
  it('se pausa con una lesión actual vinculada', () => {
    const p = generarPlan(datosPrueba({ lesiones: [{ zona: 'muneca', estado: 'actual' }], ajustes: { enfasis: ['agarre'] } }), { semanaInicio: S, ahora: AHORA })
    expect(p.avisos.join(' ')).toMatch(/Pausamos el énfasis en agarre/)
    expect(p.sesiones.some((s) => s.ejercicios.some((ep) => ep.espacio >= 90 && ep.espacio < 100))).toBe(false)
  })
  it('en descarga no se agrega el espacio extra', () => {
    const p = generarPlan(datosPrueba({ ajustes: { enfasis: ['core'] } }), { semanaInicio: S, tipo: 'descarga', ahora: AHORA })
    expect(p.sesiones.some((s) => s.ejercicios.some((ep) => ep.espacio >= 90 && ep.espacio < 100))).toBe(false)
  })
})

describe('calentamiento y vuelta a la calma (§7)', () => {
  it('10 + 5 min: bloques en cada sesión y menos minutos para la tabla', () => {
    expect(minutosParaTabla(60, { calentamientoMin: 10, vueltaCalmaMin: 5 })).toBe(50)
    const p = generarPlan(datosPrueba({ minutos: 60, ajustes: { calentamientoMin: 10, vueltaCalmaMin: 5 } }), { semanaInicio: S, ahora: AHORA })
    for (const s of p.sesiones) {
      expect(s.calentamiento?.minutos).toBe(10)
      expect(s.calentamiento!.items[0].texto).toMatch(/3 min|Camina/)
      if (s.plantilla !== 'M') expect(s.vueltaCalma?.items.at(-1)?.texto).toMatch(/respiración/)
    }
  })
  it('sin equipo de cardio el pulso usa un ejercicio sin equipo, y todo respeta el kit', () => {
    const p = generarPlan(datosPrueba({ equipo: KITS.minimo, ajustes: { calentamientoMin: 10, vueltaCalmaMin: 10 } }), { semanaInicio: S, ahora: AHORA })
    for (const s of p.sesiones) {
      for (const it of [...(s.calentamiento?.items ?? []), ...(s.vueltaCalma?.items ?? [])]) {
        if (it.ejercicioId) expect(elegiblePorEquipo(ejercicio(it.ejercicioId), KITS.minimo)).toBe(true)
      }
    }
  })
})

describe('minutos distintos por día (§8)', () => {
  it('un día con menos minutos tiene menos ejercicios; los demás no cambian', () => {
    const dias: DiaSemana[] = ['lun', 'mie', 'vie']
    const p0 = generarPlan(datosPrueba({ diasGym: dias, minutos: 75, diasBici: [] }), { semanaInicio: S, ahora: AHORA })
    const p1 = generarPlan(datosPrueba({ diasGym: dias, minutos: 75, diasBici: [], ajustes: { minutosPorDia: { mie: 30 } } }), { semanaInicio: S, ahora: AHORA })
    const mie0 = p0.sesiones.find((s) => s.dia === 'mie')!
    const mie1 = p1.sesiones.find((s) => s.dia === 'mie')!
    expect(mie1.ejercicios.length).toBeLessThan(mie0.ejercicios.length)
    expect(mie1.minutos).toBe(30)
  })
  it('las sesiones exigentes buscan los días largos', () => {
    const p = generarPlan(
      datosPrueba({ foco: 'movilidad', diasGym: ['lun', 'mie', 'vie'], minutos: 30, diasBici: [], ajustes: { minutosPorDia: { vie: 90 } } }),
      { semanaInicio: S, ahora: AHORA },
    )
    expect(p.sesiones.find((s) => s.dia === 'vie')!.clase).toBe('DURA')
  })
  it('un día con menos de 20 min para la tabla solo admite movilidad y avisa', () => {
    const p = generarPlan(
      datosPrueba({ diasGym: ['lun', 'mie', 'vie'], diasBici: [], ajustes: { minutosPorDia: { lun: 20 }, calentamientoMin: 10 } }),
      { semanaInicio: S, ahora: AHORA },
    )
    expect(p.avisos.join(' ')).toMatch(/Lunes: con 20 min solo entra una sesión de movilidad/)
    const lun = p.sesiones.find((s) => s.dia === 'lun')
    if (lun) expect(lun.clase).toBe('SUAVE')
  })
})

describe('ritmo de progresión (§9) y descarga (§10)', () => {
  const rumano = ejercicio('peso-muerto-rumano-barra')
  const press = ejercicio('press-landmine')
  const gym = KITS.gimnasio
  const ep = (p: Partial<EjercicioPlan>): EjercicioPlan => ({
    ejercicioId: rumano.id, espacio: 2, bloque: 'principal', series: 3, unidad: 'reps', rangoMin: 6, rangoMax: 8, objetivo: 8,
    descanso: '2 min', rpeMin: 7, rpeMax: 8, cargaKg: 100, cargable: true, semanasFallo: 0, semanasSinProgreso: 0, semanasRpeBajo: 0, avisos: [], ...p,
  })
  const reg = (rpe: number) => ({ ejercicioId: 'x', espacio: 0, valores: [8, 8, 8], rpe })
  const op = (ritmo: AjustesPlan['ritmo'], e = rumano) => ({ conPrecaucion: false, sinSubirCarga: false, ritmo, info: infoCarga(e, gym) })

  it('normal: +5 % tren inferior, +2,5 % resto (v1)', () => {
    expect(progresar(ep({}), reg(8), rumano, op('normal')).cargaKg).toBe(105)
    expect(progresar(ep({ ejercicioId: press.id, cargaKg: 60 }), reg(8), press, op('normal', press)).cargaKg).toBe(62.5) // 61,5 → 62,5
  })
  it('conservador: pide 2 semanas seguidas y sube +2,5 % (resto +1,25 %)', () => {
    const r1 = progresar(ep({}), reg(8), rumano, op('conservador'))
    expect(r1.cargaKg).toBe(100)
    expect(r1.semanasListo).toBe(1)
    expect(progresar(ep({ semanasListo: 1 }), reg(8), rumano, op('conservador')).cargaKg).toBe(102.5)
    expect(progresar(ep({ ejercicioId: press.id, cargaKg: 80, semanasListo: 1 }), reg(8), press, op('conservador', press)).cargaKg).toBe(82.5) // 81 → 82,5
  })
  it('agresivo: +7,5 % tren inferior (+5 % resto) y salto extra +10 % si el RPE es bajo', () => {
    expect(progresar(ep({}), reg(8), rumano, op('agresivo')).cargaKg).toBe(107.5)
    expect(progresar(ep({}), reg(6), rumano, op('agresivo')).cargaKg).toBe(110)
    expect(progresar(ep({ ejercicioId: press.id, cargaKg: 50 }), reg(8), press, op('agresivo', press)).cargaKg).toBe(52.5)
  })
  it('la barra con discos no pasa del total disponible', () => {
    const r = progresar(ep({ cargaKg: 60 }), reg(8), rumano, { ...op('normal'), info: infoCarga(rumano, KITS.barraSola) })
    expect(r.cargaKg).toBe(60)
    expect(r.tope?.fase).toBe('reps')
  })
  it('no cargables: conservador +1 rep cada 2 semanas; agresivo +2', () => {
    const flex = ejercicio('flexiones')
    const b = ep({ ejercicioId: flex.id, cargable: false, cargaKg: undefined, objetivo: 10, rangoMin: 8, rangoMax: 12 })
    const r = { ejercicioId: 'x', espacio: 0, valores: [10, 10, 10], rpe: 7 }
    expect(progresar(b, r, flex, op('conservador', flex)).objetivo).toBe(10)
    expect(progresar({ ...b, semanasListo: 1 }, r, flex, op('conservador', flex)).objetivo).toBe(11)
    expect(progresar(b, r, flex, op('agresivo', flex)).objetivo).toBe(12)
  })
  it('agresivo con 50 años o lesión actual se usa como normal', () => {
    let d = datosPrueba({ edad: 55, ajustes: { ritmo: 'agresivo' } })
    const p1 = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = registrarAlTope({ ...d, planes: [p1] }, p1, 30)
    const p2 = siguienteSemana(d, AHORA).plan
    const goblets = p2.sesiones.flatMap((s) => s.ejercicios).filter((x) => x.cargable && x.cargaKg && x.nota?.startsWith('Sube a'))
    for (const g of goblets) expect(g.cargaKg!).toBeLessThanOrEqual(Math.ceil(30 * 1.05 / 2) * 2 + 0.5)
  })
  it('frecuencia de descarga y topes', () => {
    expect(semanasCarga('intermedio', 'automatica', 30, 'normal')).toBe(3)
    expect(semanasCarga('basico', 'automatica', 30, 'normal')).toBe(4)
    expect(semanasCarga('intermedio', 6, 30, 'normal')).toBe(6)
    expect(semanasCarga('avanzado', 6, 30, 'normal')).toBe(5)
    expect(semanasCarga('intermedio', 6, 55, 'normal')).toBe(4)
    expect(semanasCarga('intermedio', 6, 30, 'agresivo')).toBe(4)
  })
  it('con descarga cada 5 semanas, la descarga llega en la semana 6', () => {
    let d = datosPrueba({ nivel: 'intermedio', ajustes: { descarga: 5 } })
    let plan = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = { ...d, planes: [plan] }
    const tipos = [plan.tipo]
    for (let k = 0; k < 5; k++) {
      d = registrarAlTope(d, plan, 20)
      plan = siguienteSemana(d, AHORA).plan
      d = { ...d, planes: [...d.planes, plan] }
      tipos.push(plan.tipo)
    }
    expect(tipos).toEqual(['carga', 'carga', 'carga', 'carga', 'carga', 'descarga'])
  })
})

describe('variedad (§6)', () => {
  const principales = (p: PlanSemanal) => p.sesiones.flatMap((s) => s.ejercicios.filter((e) => e.bloque === 'principal').map((e) => e.ejercicioId))
  it('baja: los principales se mantienen dos mesociclos; las activaciones no cambian en el mesociclo', () => {
    const d = datosPrueba({ ajustes: { variedad: 'baja' } })
    const m1 = generarPlan(d, { semanaInicio: S, mesocicloId: 'm1', indiceMesociclo: 1, numeroSemana: 1, ahora: AHORA })
    const m2 = generarPlan(d, { semanaInicio: S, mesocicloId: 'm5', indiceMesociclo: 2, numeroSemana: 5, ahora: AHORA })
    expect(principales(m2)).toEqual(principales(m1))
    const s2 = generarPlan(d, { semanaInicio: S, mesocicloId: 'm1', indiceMesociclo: 1, numeroSemana: 2, ahora: AHORA })
    expect(s2.sesiones.map((s) => s.ejercicios.map((e) => e.ejercicioId))).toEqual(m1.sesiones.map((s) => s.ejercicios.map((e) => e.ejercicioId)))
  })
  it('alta: los accesorios cambian cada 2 semanas de carga', () => {
    let d = datosPrueba({ nivel: 'avanzado', ajustes: { variedad: 'alta', descarga: 5 } })
    let plan = generarPlan(d, { semanaInicio: S, ahora: AHORA })
    d = { ...d, planes: [plan] }
    const acc = (p: PlanSemanal) => p.sesiones.flatMap((s) => s.ejercicios.filter((e) => e.bloque === 'accesorio').map((e) => e.ejercicioId)).join()
    const historia = [acc(plan)]
    for (let k = 0; k < 3; k++) {
      d = registrarAlTope(d, plan, 20)
      plan = siguienteSemana(d, AHORA).plan
      d = { ...d, planes: [...d.planes, plan] }
      historia.push(acc(plan))
    }
    expect(historia[1]).toBe(historia[0])
    expect(historia[2]).not.toBe(historia[1])
    expect(historia[3]).toBe(historia[2])
  })
})
