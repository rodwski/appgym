import { describe, expect, it } from 'vitest'
import { kitDeAtajo } from '../motor/equipo'
import { etiquetaEquipo, leerLista } from './equipoTexto'

describe('textos del equipo', () => {
  it('lee listas de pesos con comas, espacios y coma decimal', () => {
    expect(leerLista('4, 6, 8')).toEqual([4, 6, 8])
    expect(leerLista('2,5 5 7,5')).toEqual([2.5, 5, 7.5])
    expect(leerLista('x, -2, 10')).toEqual([10])
  })
  it('marca el atajo como modificado si se toca una casilla', () => {
    const k = kitDeAtajo('casa')
    expect(etiquetaEquipo(k)).toBe('Casa con poco equipo')
    expect(etiquetaEquipo({ ...k, piezas: [...k.piezas, 'trx'] })).toBe('Casa con poco equipo (modificado)')
    expect(etiquetaEquipo({ ...k, pesos: { ...k.pesos, mancuernas: { pesoMaxKg: 24 } } })).toBe('Casa con poco equipo (modificado)')
  })
})
