import { describe, expect, it } from 'vitest'
import { ESPACIO_AGREGADO, type DatosApp, type EjercicioPlan, type PlanSemanal } from '../domain/types'
import { ejercicio } from './biblioteca'
import {
  agregarEjercicio,
  alternarFijado,
  cambiarEnSemana,
  ejerciciosParaAgregar,
  quitadosDeSesion,
  quitarEjercicio,
  reiniciarSemana,
  restaurarEjercicio,
} from './edicion'
import { generarPlan } from './generar'
import { guardarRegistro, siguienteSemana } from './progresion'
import { datosPrueba, type PerfilPrueba } from './prueba-utils'

const S = '2026-12-14'
const AHORA = new Date(2026, 11, 14)

function inicio(p: PerfilPrueba = {}): DatosApp {
  const d = datosPrueba(p)
  return { ...d, planes: [generarPlan(d, { semanaInicio: S, ahora: AHORA })] }
}

const plan = (d: DatosApp) => d.planes.at(-1)!

/** Registra toda la semana en curso como completa y cómoda (cada serie al objetivo, RPE mínimo). */
function registrarTodo(d: DatosApp, valor: (e: EjercicioPlan) => number = (e) => e.objetivo): DatosApp {
  const p = plan(d)
  for (const s of p.sesiones) {
    d = guardarRegistro(d, {
      id: `r-${p.id}-${s.id}`,
      planId: p.id,
      sesionId: s.id,
      fecha: p.semanaInicio,
      completada: 'si',
      ejercicios: s.ejercicios.map((e) => ({
        ejercicioId: e.ejercicioId,
        espacio: e.espacio,
        valores: Array(e.series).fill(valor(e)),
        cargaKg: e.cargable ? (e.cargaKg ?? 20) : undefined,
        rpe: e.rpeMin,
      })),
    })
  }
  return d
}

/** Cierra la semana en curso y genera la siguiente, como el botón de la app. */
function cerrar(d: DatosApp, registrar = true): DatosApp {
  if (registrar) d = registrarTodo(d)
  const { plan: nuevo } = siguienteSemana(d, AHORA)
  return { ...d, planes: [...d.planes.slice(0, -1), { ...plan(d), cerrada: true }, nuevo] }
}

const buscar = (p: PlanSemanal, sesionId: string, espacio: number) =>
  p.sesiones.find((s) => s.id === sesionId)?.ejercicios.find((e) => e.espacio === espacio)
const ids = (p: PlanSemanal, sesionId: string) => p.sesiones.find((s) => s.id === sesionId)!.ejercicios.map((e) => e.ejercicioId)

/** Primer ejercicio que cumpla la condición, con su sesión. */
function primero(p: PlanSemanal, f: (e: EjercicioPlan) => boolean) {
  for (const s of p.sesiones) for (const e of s.ejercicios) if (f(e)) return { s, e }
  throw new Error('No hay un ejercicio así en el plan')
}

describe('fijar (APP-5)', () => {
  it('un ejercicio fijado aparece la semana siguiente en su espacio y progresa', () => {
    let d = inicio()
    // Activación rota cada semana; al fijarla debe quedarse.
    const { s, e } = primero(plan(d), (x) => x.bloque === 'activacion' && !x.calidad && x.unidad !== 'circuito')
    d = alternarFijado(d, s.id, e.espacio)
    expect(d.personalizacion.fijados).toEqual([{ sesion: `${s.dia}|${s.plantilla}`, espacio: e.espacio, ejercicioId: e.ejercicioId }])

    d = cerrar(d)
    const sig = buscar(plan(d), s.id, e.espacio)
    expect(sig?.ejercicioId).toBe(e.ejercicioId)
    expect(sig!.objetivo).toBeGreaterThan(e.objetivo)
  })

  it('sin fijar, la activación rota; fijada, se mantiene durante todo el bloque y en el siguiente', () => {
    let libre = inicio()
    let fija = inicio()
    const { s, e } = primero(plan(fija), (x) => x.bloque === 'activacion')
    fija = alternarFijado(fija, s.id, e.espacio)
    let rotó = false
    let nuevoBloque = false
    for (let k = 0; k < 6; k++) {
      libre = cerrar(libre)
      fija = cerrar(fija)
      if (buscar(plan(libre), s.id, e.espacio)?.ejercicioId !== e.ejercicioId) rotó = true
      if (plan(fija).mesocicloId !== fija.planes[0].mesocicloId) nuevoBloque = true
      expect(buscar(plan(fija), s.id, e.espacio)?.ejercicioId).toBe(e.ejercicioId)
    }
    expect(rotó).toBe(true)
    expect(nuevoBloque).toBe(true)
  })

  it('un principal fijado sigue en el bloque nuevo con la carga de la última semana de carga', () => {
    let d = inicio()
    const { s, e } = primero(plan(d), (x) => x.bloque === 'principal' && x.cargable && !x.calidad)
    d = alternarFijado(d, s.id, e.espacio)
    while (plan(d).tipo !== 'descarga') d = cerrar(d)
    const ultimaCarga = d.planes.at(-2)!
    const antes = buscar(ultimaCarga, s.id, e.espacio)!
    d = cerrar(d, false)
    expect(plan(d).mesocicloId).not.toBe(ultimaCarga.mesocicloId)
    const ahora = buscar(plan(d), s.id, e.espacio)!
    expect(ahora.ejercicioId).toBe(e.ejercicioId)
    expect(ahora.cargaKg).toBe(antes.cargaKg)
    expect(ahora.objetivo).toBe(antes.objetivo)
  })

  it('soltar el fijado lo devuelve a la rotación normal', () => {
    let d = inicio()
    const { s, e } = primero(plan(d), (x) => x.bloque === 'activacion')
    d = alternarFijado(alternarFijado(d, s.id, e.espacio), s.id, e.espacio)
    expect(d.personalizacion.fijados).toEqual([])
  })

  it('si el fijado deja de ser apto por una lesión, se reemplaza con aviso y vuelve al sanar', () => {
    let d = inicio()
    const { s, e } = primero(plan(d), (x) => ejercicio(x.ejercicioId).contraindicaciones.includes('rodilla'))
    d = alternarFijado(d, s.id, e.espacio)
    const lesion = { id: 'x', zona: 'rodilla' as const, estado: 'actual' as const, lado: 'no_aplica' as const, descripcion: '' }
    d = { ...d, salud: { lesiones: [lesion] } }
    d = cerrar(d)
    const ses = plan(d).sesiones.find((x) => x.id === s.id)!
    expect(ses.ejercicios.some((x) => x.ejercicioId === e.ejercicioId)).toBe(false)
    expect(ses.avisos.join(' ')).toContain('fijado')
    d = { ...d, salud: { lesiones: [] } }
    d = cerrar(d)
    expect(buscar(plan(d), s.id, e.espacio)?.ejercicioId).toBe(e.ejercicioId)
  })
})

describe('quitar y restaurar (APP-5)', () => {
  it('un ejercicio quitado no vuelve la semana siguiente ni en el bloque nuevo', () => {
    let d = inicio()
    const { s, e } = primero(plan(d), (x) => x.bloque === 'principal')
    d = quitarEjercicio(d, s.id, e.espacio)
    expect(ids(plan(d), s.id)).not.toContain(e.ejercicioId)
    for (let k = 0; k < 6; k++) {
      d = cerrar(d)
      expect(ids(plan(d), s.id)).not.toContain(e.ejercicioId)
      expect(buscar(plan(d), s.id, e.espacio)).toBeUndefined()
    }
  })

  it('restaurar lo vuelve a poner desde esta semana y sigue las semanas siguientes', () => {
    let d = inicio()
    const { s, e } = primero(plan(d), (x) => x.bloque === 'principal')
    d = cerrar(quitarEjercicio(d, s.id, e.espacio))
    expect(quitadosDeSesion(d, plan(d).sesiones.find((x) => x.id === s.id)!)).toHaveLength(1)
    d = restaurarEjercicio(d, s.id, e.espacio)
    expect(buscar(plan(d), s.id, e.espacio)?.ejercicioId).toBe(e.ejercicioId)
    expect(d.personalizacion.quitados).toEqual([])
    d = cerrar(d)
    expect(buscar(plan(d), s.id, e.espacio)?.ejercicioId).toBe(e.ejercicioId)
  })

  it('quitar un ejercicio agregado lo olvida sin dejar un quitado', () => {
    let d = inicio()
    const s = plan(d).sesiones[0]
    const nuevo = ejerciciosParaAgregar(d, s)[0]
    d = agregarEjercicio(d, s.id, nuevo.id)
    d = quitarEjercicio(d, s.id, ESPACIO_AGREGADO)
    expect(d.personalizacion).toEqual({ fijados: [], quitados: [], agregados: [] })
    d = cerrar(d)
    expect(ids(plan(d), s.id)).not.toContain(nuevo.id)
  })
})

describe('agregar (APP-5)', () => {
  it('la lista para agregar respeta el lugar y las lesiones actuales', () => {
    const d = inicio({ lugar: 'casa', lesiones: [{ zona: 'rodilla', estado: 'actual' }] })
    const s = plan(d).sesiones[0]
    const lista = ejerciciosParaAgregar(d, s)
    expect(lista.length).toBeGreaterThan(5)
    for (const e of lista) {
      expect(e.ambientes).toContain('casa')
      expect(e.contraindicaciones).not.toContain('rodilla')
      expect(e.precauciones).not.toContain('rodilla')
      expect(s.ejercicios.some((x) => x.ejercicioId === e.id)).toBe(false)
    }
  })

  it('no deja agregar un ejercicio contraindicado por una lesión actual', () => {
    const d = inicio({ lesiones: [{ zona: 'rodilla', estado: 'actual' }] })
    const s = plan(d).sesiones[0]
    expect(() => agregarEjercicio(d, s.id, 'sentadilla-bulgara-mancuernas')).toThrow('no es apto')
  })

  it('un agregado queda en la sesión, progresa con las reglas de su tipo y sale si aparece una lesión', () => {
    let d = inicio()
    const s = plan(d).sesiones[0]
    const nuevo = ejerciciosParaAgregar(d, s).find((e) => !e.cargable && e.tipoDosis === 'reps' && e.bloque === 'accesorio')!
    d = agregarEjercicio(d, s.id, nuevo.id)
    const ep = buscar(plan(d), s.id, ESPACIO_AGREGADO)!
    expect(ep).toMatchObject({ ejercicioId: nuevo.id, bloque: 'accesorio' })

    d = cerrar(d)
    const sig = buscar(plan(d), s.id, ESPACIO_AGREGADO)!
    expect(sig.ejercicioId).toBe(nuevo.id)
    expect(sig.objetivo).toBe(ep.objetivo + 1) // §8.3 no cargable: +1 rep

    const zona = [...nuevo.contraindicaciones, ...nuevo.precauciones][0]
    if (zona) {
      d = { ...d, salud: { lesiones: [{ id: 'l', zona, estado: 'actual', lado: 'no_aplica', descripcion: '' }] } }
      d = cerrar(d)
      expect(ids(plan(d), s.id)).not.toContain(nuevo.id)
      expect(plan(d).sesiones.find((x) => x.id === s.id)!.avisos.join(' ')).toContain('agregado')
    }
  })

  it('un agregado cargable sube la carga como cualquier ejercicio cargable', () => {
    let d = inicio()
    const s = plan(d).sesiones[0]
    const nuevo = ejerciciosParaAgregar(d, s).find((e) => e.cargable && e.bloque === 'accesorio' && e.tipoDosis === 'reps')!
    d = agregarEjercicio(d, s.id, nuevo.id)
    // El agregado se registra al tope del rango con 20 kg.
    d = registrarTodo(d, (e) => (e.espacio >= ESPACIO_AGREGADO ? e.rangoMax : e.objetivo))
    d = cerrar(d, false)
    const sig = buscar(plan(d), s.id, ESPACIO_AGREGADO)!
    expect(sig.cargaKg).toBeGreaterThan(20)
  })

  it('no deja agregar dos veces ni agregar un quitado (se restaura)', () => {
    let d = inicio()
    const s = plan(d).sesiones[0]
    const e = s.ejercicios[0]
    expect(() => agregarEjercicio(d, s.id, e.ejercicioId)).toThrow('ya está')
    d = quitarEjercicio(d, s.id, e.espacio)
    expect(() => agregarEjercicio(d, s.id, e.ejercicioId)).toThrow('Restaurar')
    expect(ejerciciosParaAgregar(d, plan(d).sesiones[0]).some((x) => x.id === e.ejercicioId)).toBe(false)
  })

  it('cambiar por una alternativa un ejercicio fijado mantiene fijada la alternativa', () => {
    let d = inicio()
    const { s, e } = primero(plan(d), (x) => ejercicio(x.ejercicioId).alternativas.length > 0 && x.bloque === 'principal')
    d = alternarFijado(d, s.id, e.espacio)
    const usados = new Set(ids(plan(d), s.id))
    const alt = ejercicio(e.ejercicioId).alternativas.map((a) => ejercicio(a.id)).find((a) => a.ambientes.includes('gimnasio') && !usados.has(a.id))!
    d = cambiarEnSemana(d, s.id, e.espacio, alt.id)
    expect(d.personalizacion.fijados[0].ejercicioId).toBe(alt.id)
    d = cerrar(d)
    expect(buscar(plan(d), s.id, e.espacio)?.ejercicioId).toBe(alt.id)
  })
})

describe('reiniciar la semana (APP-5)', () => {
  it('regenera la semana en curso sin tocar las semanas cerradas ni sus registros', () => {
    let d = cerrar(cerrar(inicio()))
    const historial = structuredClone(d.planes.slice(0, -1))
    const regsHistorial = structuredClone(d.registros)
    const esperado = plan(d)

    // Cambios en la semana en curso: un registro y ejercicios quitados.
    const s = plan(d).sesiones[0]
    d = quitarEjercicio(d, s.id, s.ejercicios[0].espacio)
    d = guardarRegistro(d, { id: 'hoy', planId: plan(d).id, sesionId: s.id, fecha: plan(d).semanaInicio, completada: 'si', ejercicios: [] })

    const r = reiniciarSemana(d, { borrarCambios: true, ahora: AHORA })
    expect(r.planes.slice(0, -1)).toEqual(historial)
    expect(r.registros).toEqual(regsHistorial)
    expect(plan(r)).toEqual({ ...esperado, creadoEn: AHORA.toISOString() })
    expect(r.personalizacion).toEqual({ fijados: [], quitados: [], agregados: [] })
  })

  it('sin borrar cambios, conserva los fijados, quitados y agregados', () => {
    let d = cerrar(inicio())
    const s = plan(d).sesiones[0]
    const quitado = s.ejercicios[0]
    d = quitarEjercicio(d, s.id, quitado.espacio)
    const r = reiniciarSemana(d, { ahora: AHORA })
    expect(ids(plan(r), s.id)).not.toContain(quitado.ejercicioId)
    expect(r.personalizacion).toEqual(d.personalizacion)
    expect(plan(r).numeroSemana).toBe(2)
    expect(plan(r).semanaInicio).toBe(plan(d).semanaInicio)
  })

  it('en la primera semana vuelve a generar el plan inicial', () => {
    let d = inicio()
    const original = plan(d)
    d = quitarEjercicio(d, original.sesiones[0].id, original.sesiones[0].ejercicios[0].espacio)
    const r = reiniciarSemana(d, { borrarCambios: true, ahora: AHORA })
    expect(r.planes).toEqual([original])
  })

  it('no reinicia si no hay semana en curso', () => {
    expect(() => reiniciarSemana(datosPrueba())).toThrow('semana en curso')
  })
})

describe('valores por defecto (APP-5)', () => {
  it('sin cambios a mano, el plan es igual al de antes', () => {
    const d = datosPrueba()
    const sinCampo = { ...d, personalizacion: undefined } as unknown as DatosApp
    expect(generarPlan(d, { semanaInicio: S, ahora: AHORA })).toEqual(generarPlan(sinCampo, { semanaInicio: S, ahora: AHORA }))
  })
})
