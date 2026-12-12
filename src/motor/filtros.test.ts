import { describe, expect, it } from 'vitest'
import type { DiaSemana, Equipo, FocoPrincipal, FocoSecundario, LugarEntreno, Nivel } from '../domain/types'
import { EJERCICIOS, ejercicio, PLANTILLAS } from './biblioteca'
import { esElegible } from './elegibilidad'
import { generarPlan } from './generar'
import { datosPrueba } from './prueba-utils'
import { llenarEspacio, sustituir, type ContextoSeleccion } from './seleccion'
import { sha1 } from './sha1'
import fixture from './__fixtures__/simular.json'

const FOCOS: FocoPrincipal[] = ['fuerza', 'potencia', 'resistencia', 'movilidad', 'tecnica', 'prevencion', 'carrera']
const DIAS: DiaSemana[][] = [['lun'], ['lun', 'jue'], ['lun', 'mie', 'vie'], ['lun', 'mar', 'jue', 'vie'], ['lun', 'mar', 'mie', 'jue', 'vie', 'sab']]
const idsPlan = (p: ReturnType<typeof generarPlan>) => p.sesiones.flatMap((s) => s.ejercicios.map((e) => e.ejercicioId))

describe('sha1', () => {
  it('coincide con vectores conocidos', () => {
    expect(sha1('abc')).toBe('a9993e364706816aba3e25717850c26c9cd0d89d')
    expect(sha1('')).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709')
    expect(sha1('ñandú-m1F10')).toMatch(/^[0-9a-f]{40}$/)
  })
})

describe('criterio: lesión de rodilla + equipo de casa', () => {
  for (const foco of FOCOS) {
    for (const diasGym of DIAS) {
      for (const estado of ['actual', 'pasada'] as const) {
        it(`${foco}, ${diasGym.length} días, rodilla ${estado}: sin contraindicados ni equipo ausente`, () => {
          const plan = generarPlan(datosPrueba({ lugar: 'casa', foco, diasGym, lesiones: [{ zona: 'rodilla', estado }] }), {
            semanaInicio: '2026-12-14',
          })
          const ids = idsPlan(plan)
          expect(ids.length).toBeGreaterThan(0)
          for (const id of ids) {
            const e = ejercicio(id)
            expect(e.ambientes, id).toContain('casa')
            expect(e.contraindicaciones, id).not.toContain('rodilla')
            if (estado === 'actual') expect(e.precauciones, id).not.toContain('rodilla')
          }
        })
      }
    }
  }

  it('lesión pasada en precauciones: RPE máx 7 y aviso', () => {
    const plan = generarPlan(datosPrueba({ lugar: 'casa', lesiones: [{ zona: 'rodilla', estado: 'pasada' }] }), {
      semanaInicio: '2026-12-14',
    })
    const conPrec = plan.sesiones.flatMap((s) => s.ejercicios).filter((e) => ejercicio(e.ejercicioId).precauciones.includes('rodilla'))
    expect(conPrec.length).toBeGreaterThan(0)
    for (const e of conPrec) {
      expect(e.rpeMax).toBeLessThanOrEqual(7)
      expect(e.avisos.join(' ')).toContain('Cuida tu rodilla')
    }
  })

  it('lesión actual muestra el texto de seguridad', () => {
    const plan = generarPlan(datosPrueba({ lesiones: [{ zona: 'rodilla', estado: 'actual' }] }), { semanaInicio: '2026-12-14' })
    expect(plan.avisos[0]).toContain('consulta a un kinesiólogo o médico')
  })
})

describe('filtro por ambiente y nivel', () => {
  const lugares: LugarEntreno[] = ['gimnasio', 'casa', 'sin_equipo', 'exterior']
  const niveles: Nivel[] = ['basico', 'intermedio', 'avanzado']
  for (const lugar of lugares)
    for (const nivel of niveles)
      it(`${lugar} / ${nivel}`, () => {
        const plan = generarPlan(datosPrueba({ lugar, nivel, foco: 'tecnica', diasGym: ['lun', 'mar', 'jue', 'vie'] }), {
          semanaInicio: '2026-12-14',
        })
        for (const id of idsPlan(plan)) {
          const e = ejercicio(id)
          expect(e.ambientes).toContain(lugar)
          expect(['basico', 'intermedio', 'avanzado'].indexOf(e.nivel)).toBeLessThanOrEqual(niveles.indexOf(nivel))
        }
        // T solo existe en exterior
        if (lugar !== 'exterior') expect(plan.sesiones.some((s) => s.plantilla === 'T')).toBe(false)
      })

  it('sin hombro con lesión actual: ningún ejercicio con hombro contraindicado o en precaución', () => {
    const plan = generarPlan(datosPrueba({ lesiones: [{ zona: 'hombro', estado: 'actual' }], diasGym: ['lun', 'mar', 'jue', 'vie', 'sab'], diasBici: [] }), {
      semanaInicio: '2026-12-14',
    })
    for (const id of idsPlan(plan)) {
      expect(ejercicio(id).contraindicaciones).not.toContain('hombro')
      expect(ejercicio(id).precauciones).not.toContain('hombro')
    }
  })

  it('excluye ejercicios con dolor registrado', () => {
    const plan1 = generarPlan(datosPrueba(), { semanaInicio: '2026-12-14' })
    const primero = plan1.sesiones[0].ejercicios.find((e) => e.bloque === 'principal')!.ejercicioId
    const plan2 = generarPlan(datosPrueba(), { semanaInicio: '2026-12-14', excluidos: new Set([primero]) })
    expect(idsPlan(plan2)).not.toContain(primero)
  })
})

describe('selección igual a la referencia simular.py (reglas v2: 13 plantillas, kits y foco secundario)', () => {
  const kits = Object.fromEntries(Object.entries(fixture.kits).map(([k, v]) => [k, { atajo: null, ...v } as Equipo]))
  it(`${fixture.casos.length} plantillas llenadas igual`, () => {
    let distintos = 0
    for (const c of fixture.casos) {
      const usados = new Set<string>()
      const ids = PLANTILLAS[c.plantilla as keyof typeof PLANTILLAS].map((esp, i) => {
        const ctx: ContextoSeleccion = {
          kit: kits[c.kit],
          nivel: c.nivel as Nivel,
          lesiones: c.lesiones as ContextoSeleccion['lesiones'],
          focoPrincipal: c.focoPrincipal as FocoPrincipal,
          focoSecundario: (c as { focoSecundario?: FocoSecundario }).focoSecundario,
          plantilla: c.plantilla as ContextoSeleccion['plantilla'],
          claveRotacion: () => 'm1',
          usadosSesion: usados,
        }
        const e = llenarEspacio(esp, i, ctx)
        if (e) usados.add(e.id)
        return e?.id ?? null
      })
      if (JSON.stringify(ids) !== JSON.stringify(c.ids)) distintos++
    }
    expect(distintos).toBe(0)
  })
})

describe('sustitución (§2)', () => {
  it('usa la alternativa declarada si es elegible', () => {
    const ctx: ContextoSeleccion = {
      ambiente: 'casa',
      nivel: 'avanzado',
      lesiones: [],
      focoPrincipal: 'fuerza',
      plantilla: 'F1',
      claveRotacion: () => 'm1',
      usadosSesion: new Set(),
    }
    const original = ejercicio('sentadilla-trasera-barra')
    expect(esElegible(original, ctx)).toBe(false)
    const s = sustituir(original.id, PLANTILLAS.F1[2], 2, ctx)!
    expect(s.id).toBe(original.alternativas.find((a) => esElegible(ejercicio(a.id), ctx))!.id)
  })

  it('nunca sustituye por un ejercicio contraindicado', () => {
    for (const e of EJERCICIOS) {
      for (const zona of e.contraindicaciones) {
        const ctx: ContextoSeleccion = {
          ambiente: 'gimnasio',
          nivel: 'avanzado',
          lesiones: [{ zona, estado: 'actual' }],
          focoPrincipal: 'fuerza',
          plantilla: 'F1',
          claveRotacion: () => 'm1',
          usadosSesion: new Set(),
        }
        const s = sustituir(e.id, PLANTILLAS.F1[2], 2, ctx)
        if (s) expect(s.contraindicaciones).not.toContain(zona)
      }
    }
  })
})

describe('reglas v3 §1.6: ejercicios de readaptación', () => {
  const readapt = EJERCICIOS.filter((e) => e.readaptacion)
  it('la biblioteca trae readaptación para hombro, rodilla, lumbar, muñeca y tobillo', () => {
    for (const z of ['hombro', 'rodilla', 'lumbar', 'muneca', 'tobillo'] as const) {
      for (const fase of [1, 2, 3]) {
        expect(readapt.some((e) => e.readaptacion!.zonas.includes(z) && e.readaptacion!.fase === fase), `${z} fase ${fase}`).toBe(true)
      }
    }
  })
  for (const lugar of ['gimnasio', 'casa', 'sin_equipo', 'exterior'] as const) {
    for (const zona of [null, 'hombro', 'rodilla', 'muneca'] as const) {
      it(`${lugar}, ${zona ?? 'sin lesión'}: el motor v2 no los pone en los espacios de las plantillas`, () => {
        for (const division of ['automatica', 'superior_inferior', 'empuje_traccion_piernas'] as const) {
          const plan = generarPlan(
            datosPrueba({ lugar, diasGym: ['lun', 'mar', 'mie', 'jue', 'vie'], lesiones: zona ? [{ zona, estado: 'actual' }] : [], ajustes: { division } }),
            { semanaInicio: '2026-12-14' },
          )
          for (const id of idsPlan(plan)) expect(ejercicio(id).readaptacion, id).toBeNull()
        }
      })
    }
  }
})
