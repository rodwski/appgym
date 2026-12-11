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
