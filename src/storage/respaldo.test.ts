import { describe, expect, it } from 'vitest'
import { datosEjemplo } from '../domain/ejemplo'
import { datosVacios, SCHEMA_VERSION } from '../domain/types'
import { ErrorRespaldo, nombreArchivoRespaldo, parsearRespaldo, serializarRespaldo } from './respaldo'

describe('respaldo', () => {
  it('exporta e importa el perfil de ejemplo sin pérdidas', () => {
    const original = datosEjemplo()
    const texto = serializarRespaldo(original, new Date('2026-12-11T10:00:00Z'))
    expect(JSON.parse(texto).exportadoEn).toBe('2026-12-11T10:00:00.000Z')
    expect(parsearRespaldo(texto)).toEqual(original)
  })

  it('exporta e importa datos vacíos', () => {
    expect(parsearRespaldo(serializarRespaldo(datosVacios()))).toEqual(datosVacios())
  })

  it('rechaza JSON inválido', () => {
    expect(() => parsearRespaldo('{no es json')).toThrow(ErrorRespaldo)
  })

  it('rechaza archivos que no son de APPGYM', () => {
    expect(() => parsearRespaldo(JSON.stringify({ hola: 1 }))).toThrow('no es un respaldo de APPGYM')
  })

  it('rechaza respaldos de una versión futura', () => {
    const texto = JSON.stringify({ app: 'appgym', exportadoEn: '', datos: { ...datosVacios(), version: SCHEMA_VERSION + 1 } })
    expect(() => parsearRespaldo(texto)).toThrow('versión más nueva')
  })

  it('rechaza respaldos sin planes o registros', () => {
    const { planes: _p, ...sinPlanes } = datosVacios()
    void _p
    expect(() => parsearRespaldo(JSON.stringify({ app: 'appgym', datos: sinPlanes }))).toThrow(ErrorRespaldo)
  })

  it('nombra el archivo con la fecha', () => {
    expect(nombreArchivoRespaldo(new Date('2026-12-11T10:00:00Z'))).toBe('appgym-respaldo-2026-12-11.json')
  })
})

describe('migración v1 → v2', () => {
  it('convierte un respaldo v1 sin perder lesiones ni disponibilidad', () => {
    const v1 = {
      version: 1,
      perfil: { nombre: 'Ana', disciplina: 'enduro', experiencia: 'experto', pesoKg: 70 },
      salud: {
        lesiones: [
          { id: 'a', zona: 'rodilla', lado: 'derecho', descripcion: 'LCA', estado: 'en_recuperacion', dolor: 3, evitar: [] },
          { id: 'b', zona: 'espalda_baja', lado: 'ambos', descripcion: '', estado: 'cronica', dolor: 1, evitar: [] },
          { id: 'c', zona: 'codo', lado: 'izquierdo', descripcion: 'epicondilitis', estado: 'activa', dolor: 2, evitar: [] },
        ],
      },
      bicicleta: null,
      ambiente: { lugar: 'mixto', equipamiento: [] },
      foco: { temporada: 'pretemporada', objetivos: ['potencia'] },
      disponibilidad: { diasGym: ['lun', 'jue'], minutosPorSesion: 45, diasBici: ['sab'] },
      planes: [],
      registros: [],
    }
    const d = parsearRespaldo(JSON.stringify({ app: 'appgym', datos: v1 }))
    expect(d.version).toBe(SCHEMA_VERSION)
    expect(d.perfil).toMatchObject({ nombre: 'Ana', nivel: 'intermedio', pesoKg: 70 })
    expect(d.salud.lesiones).toEqual([
      { id: 'a', zona: 'rodilla', estado: 'actual', lado: 'derecho', descripcion: 'LCA' },
      { id: 'b', zona: 'lumbar', estado: 'pasada', lado: 'ambos', descripcion: '' },
    ])
    expect(d.salud.notas).toContain('codo')
    expect(d.ambiente).toEqual({ lugar: 'casa' })
    expect(d.foco).toEqual({ focoPrincipal: 'potencia', fechaCarrera: undefined })
    expect(d.disponibilidad).toEqual({ diasGym: ['lun', 'jue'], minutosSesion: 45, diasBici: [{ dia: 'sab', tipo: 'fuerte' }] })
  })
})

describe('migración v2 → v3 (cambios a mano)', () => {
  it('un respaldo v2 entra con los cambios a mano vacíos y sin perder nada', () => {
    const { personalizacion: _x, ...v2 } = { ...datosEjemplo(), version: 2 }
    void _x
    const d = parsearRespaldo(JSON.stringify({ app: 'appgym', datos: v2 }))
    expect(d).toEqual({ ...datosEjemplo(), personalizacion: { fijados: [], quitados: [], agregados: [] } })
    expect(d.version).toBe(3)
  })

  it('los cambios a mano entran en el respaldo y vuelven igual', () => {
    const original = {
      ...datosEjemplo(),
      personalizacion: {
        fijados: [{ sesion: 'lun|F1', espacio: 2, ejercicioId: 'sentadilla-goblet' }],
        quitados: [{ sesion: 'mie|P', espacio: 5, ejercicioId: 'flexiones' }],
        agregados: [{ sesion: 'vie|F2', espacio: 100, ejercicioId: 'plancha-lateral' }],
      },
    }
    expect(parsearRespaldo(serializarRespaldo(original))).toEqual(original)
  })

  it('descarta cambios a mano dañados o con ejercicios que ya no existen', () => {
    const datos = {
      ...datosEjemplo(),
      personalizacion: {
        fijados: [{ sesion: 'lun|F1', espacio: 2, ejercicioId: 'no-existe' }, { sesion: 'lun|F1', espacio: 'x', ejercicioId: 'flexiones' }],
        quitados: 'mal',
        agregados: [{ sesion: 'vie|F2', espacio: 3, ejercicioId: 'flexiones' }],
      },
    }
    expect(parsearRespaldo(JSON.stringify({ app: 'appgym', datos })).personalizacion).toEqual({ fijados: [], quitados: [], agregados: [] })
  })

  it('rechaza cambios a mano que no son un objeto', () => {
    const datos = { ...datosEjemplo(), personalizacion: [1, 2] }
    expect(() => parsearRespaldo(JSON.stringify({ app: 'appgym', datos }))).toThrow('cambios a mano')
  })
})
