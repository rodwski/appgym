import { datosVacios, type DatosApp } from '../domain/types'
import { validarDatos } from './respaldo'

/**
 * Persistencia local en localStorage (un solo usuario, pocos datos).
 * La interfaz es síncrona y aislada aquí para poder cambiar a IndexedDB
 * sin tocar el resto de la app si los registros crecen.
 */
export const CLAVE_ALMACEN = 'appgym:datos'

export function cargarDatos(storage: Storage = localStorage): DatosApp {
  const texto = storage.getItem(CLAVE_ALMACEN)
  if (!texto) return datosVacios()
  try {
    return validarDatos(JSON.parse(texto))
  } catch (e) {
    console.error('Datos locales dañados; se inicia vacío.', e)
    // Se conserva una copia de lo dañado para no perderlo.
    storage.setItem(`${CLAVE_ALMACEN}:danado:${Date.now()}`, texto)
    return datosVacios()
  }
}

export function guardarDatos(datos: DatosApp, storage: Storage = localStorage): void {
  storage.setItem(CLAVE_ALMACEN, JSON.stringify(datos))
}

export function borrarDatos(storage: Storage = localStorage): void {
  storage.removeItem(CLAVE_ALMACEN)
}

/** Pide al navegador que no borre los datos ante falta de espacio. */
export async function pedirAlmacenamientoPersistente(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true
      return await navigator.storage.persist()
    }
  } catch {
    /* sin soporte */
  }
  return false
}
