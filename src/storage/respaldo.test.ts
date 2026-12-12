import { describe, expect, it } from 'vitest'
import { datosEjemplo } from '../domain/ejemplo'
import { ajustesPorDefecto, datosVacios, SCHEMA_VERSION, temporizadorPorDefecto } from '../domain/types'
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
    const { personalizacion: _x, equipo: _e, ajustes: _a, ...v2 } = { ...datosEjemplo(), version: 2 }
    void _x
    void _e
    void _a
    const d = parsearRespaldo(JSON.stringify({ app: 'appgym', datos: v2 }))
    expect(d).toEqual({ ...datosEjemplo(), personalizacion: { fijados: [], quitados: [], agregados: [] } })
    expect(d.version).toBe(SCHEMA_VERSION)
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

describe('migración v3 → v4 (equipo exacto y ajustes del plan)', () => {
  it('un respaldo v3 entra con el equipo del atajo y ajustes que dan el mismo plan', () => {
    const { equipo: _e, ajustes: _a, ...v3 } = { ...datosEjemplo(), version: 3 }
    void _e
    void _a
    const d = parsearRespaldo(JSON.stringify({ app: 'appgym', datos: v3 }))
    expect(d.version).toBe(SCHEMA_VERSION)
    expect(d.equipo).toBeNull()
    expect(d.ajustes).toEqual(ajustesPorDefecto())
    expect(d.ajustes.vueltaCalmaMin).toBe(0)
    expect(d.planes).toEqual(datosEjemplo().planes)
  })

  it('el equipo y los ajustes entran en el respaldo y vuelven igual', () => {
    const original = {
      ...datosEjemplo(),
      equipo: {
        atajo: 'casa' as const,
        piezas: ['kettlebell', 'banco', 'pared', 'trx'],
        pesos: { kettlebell: { pesosKg: [12, 16, 16] } },
      },
      ajustes: {
        ...ajustesPorDefecto(),
        division: 'superior_inferior' as const,
        focoSecundario: 'movilidad' as const,
        enfasis: ['agarre' as const, 'core' as const],
        variedad: 'alta' as const,
        calentamientoMin: 10 as const,
        vueltaCalmaMin: 5 as const,
        minutosPorDia: { lun: 45, sab: 90 },
        ritmo: 'conservador' as const,
        descarga: 5 as const,
      },
    }
    expect(parsearRespaldo(serializarRespaldo(original))).toEqual(original)
  })

  it('descarta piezas desconocidas y valores inválidos', () => {
    const raro = {
      ...datosEjemplo(),
      equipo: { atajo: 'luna', piezas: ['kettlebell', 'nave'], pesos: { kettlebell: { pesosKg: [16, -3, 'x'] } } },
      ajustes: { division: 'rara', enfasis: ['core', 'agarre', 'piernas'], minutosPorDia: { lun: 5, mar: 60 }, descarga: 9 },
    }
    const d = parsearRespaldo(JSON.stringify({ app: 'appgym', datos: raro }))
    expect(d.equipo).toEqual({ atajo: null, piezas: ['kettlebell'], pesos: { kettlebell: { pesosKg: [16] } } })
    expect(d.ajustes.division).toBe('automatica')
    expect(d.ajustes.enfasis).toEqual(['core', 'agarre'])
    expect(d.ajustes.minutosPorDia).toEqual({ mar: 60 })
    expect(d.ajustes.descarga).toBe('automatica')
  })
})

describe('migración v5 → v6 (aviso del temporizador, APP-13)', () => {
  const sinTemporizador = (version: number) => {
    const { temporizador: _t, ...resto } = { ...datosEjemplo(), version }
    void _t
    return resto
  }

  it('un respaldo v5 entra con el aviso de antes (vibra y suena, sin aviso previo) y sin perder nada', () => {
    const v5 = { ...sinTemporizador(5), tests: [], videos: { 'sentadilla-goblet': 'https://youtu.be/x' } }
    const d = parsearRespaldo(JSON.stringify({ app: 'appgym', datos: v5 }))
    expect(d.version).toBe(SCHEMA_VERSION)
    expect(d.temporizador).toEqual(temporizadorPorDefecto())
    expect(d.temporizador).toMatchObject({ sonido: true, vibracion: true, avisoPrevio: false })
    const { version: _v, temporizador: _t, ...resto } = d
    void _v
    void _t
    const { version: _v5, ...esperado } = v5
    void _v5
    expect(resto).toEqual(esperado)
  })

  it('un respaldo v1 también llega con el aviso por defecto', () => {
    const d = parsearRespaldo(JSON.stringify({ app: 'appgym', datos: { version: 1, salud: { lesiones: [] }, planes: [], registros: [] } }))
    expect(d.temporizador).toEqual(temporizadorPorDefecto())
  })

  it.each([
    ['solo sonido', { sonido: true, vibracion: false }],
    ['solo vibración', { sonido: false, vibracion: true }],
    ['ambos', { sonido: true, vibracion: true }],
    ['ninguno', { sonido: false, vibracion: false }],
  ])('los ajustes «%s» entran en el respaldo y vuelven igual', (_n, c) => {
    const original = { ...datosEjemplo(), temporizador: { ...temporizadorPorDefecto(), ...c, volumen: 'alto' as const, tono: 'campana' as const, avisoPrevio: true } }
    expect(parsearRespaldo(serializarRespaldo(original))).toEqual(original)
  })

  it('valores inválidos vuelven al valor por defecto sin tocar los válidos', () => {
    const raro = { ...datosEjemplo(), temporizador: { sonido: 'sí', vibracion: false, volumen: 'máximo', tono: 'sirena', avisoPrevio: true } }
    const d = parsearRespaldo(JSON.stringify({ app: 'appgym', datos: raro }))
    expect(d.temporizador).toEqual({ sonido: true, vibracion: false, volumen: 'medio', tono: 'pitidos', avisoPrevio: true })
  })

  it('un v6 sin el campo usa los valores por defecto; uno que no es objeto se rechaza', () => {
    expect(parsearRespaldo(JSON.stringify({ app: 'appgym', datos: sinTemporizador(6) })).temporizador).toEqual(temporizadorPorDefecto())
    const malo = { ...datosEjemplo(), temporizador: 'fuerte' }
    expect(() => parsearRespaldo(JSON.stringify({ app: 'appgym', datos: malo }))).toThrow('temporizador')
  })
})
