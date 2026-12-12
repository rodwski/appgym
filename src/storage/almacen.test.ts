import { beforeEach, describe, expect, it } from 'vitest'
import { datosEjemplo } from '../domain/ejemplo'
import { datosVacios, temporizadorPorDefecto } from '../domain/types'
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

  it('recuerda los ajustes del aviso tras cerrar y abrir la app', () => {
    const d = { ...datosEjemplo(), temporizador: { sonido: false, vibracion: true, volumen: 'bajo' as const, tono: 'ascendente' as const, avisoPrevio: true } }
    guardarDatos(d)
    // "Cerrar la app" = volver a leer desde localStorage sin estado en memoria.
    expect(cargarDatos().temporizador).toEqual(d.temporizador)
  })

  it('datos guardados por la versión anterior (v5) se migran sin perder nada', () => {
    const { temporizador: _t, ...v5 } = { ...datosEjemplo(), version: 5 }
    void _t
    localStorage.setItem(CLAVE_ALMACEN, JSON.stringify(v5))
    const d = cargarDatos()
    expect(d.temporizador).toEqual(temporizadorPorDefecto())
    expect({ ...d, temporizador: undefined, version: 5 }).toEqual({ ...v5, temporizador: undefined })
  })
})
