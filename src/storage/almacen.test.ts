import { beforeEach, describe, expect, it } from 'vitest'
import { datosEjemplo } from '../domain/ejemplo'
import { datosVacios } from '../domain/types'
import { borrarDatos, CLAVE_ALMACEN, cargarDatos, guardarDatos } from './almacen'

describe('almacén local', () => {
  beforeEach(() => localStorage.clear())

  it('devuelve datos vacíos si no hay nada guardado', () => {
    expect(cargarDatos()).toEqual(datosVacios())
  })

  it('guarda y carga los datos', () => {
    guardarDatos(datosEjemplo())
    expect(cargarDatos()).toEqual(datosEjemplo())
  })

  it('borra los datos', () => {
    guardarDatos(datosEjemplo())
    borrarDatos()
    expect(cargarDatos()).toEqual(datosVacios())
  })

  it('conserva una copia si los datos están dañados', () => {
    localStorage.setItem(CLAVE_ALMACEN, '{dañado')
    expect(cargarDatos()).toEqual(datosVacios())
    const copias = Object.keys(localStorage).filter((k) => k.startsWith(`${CLAVE_ALMACEN}:danado:`))
    expect(copias).toHaveLength(1)
  })
})
