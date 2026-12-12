/** Tema visual (APP-12): oscuro «Cabina» por defecto, claro con la paleta «Placa». Solo cambia colores. */
export type Tema = 'oscuro' | 'claro'

export const CLAVE_TEMA = 'appgym:tema'
const COLOR_BARRA: Record<Tema, string> = { oscuro: '#0b0c0e', claro: '#f4f1ea' }

export function temaGuardado(storage: Storage | undefined = globalThis.localStorage): Tema {
  try {
    return storage?.getItem(CLAVE_TEMA) === 'claro' ? 'claro' : 'oscuro'
  } catch {
    return 'oscuro'
  }
}

/** Aplica el tema al documento y lo guarda en el teléfono (no forma parte de los datos del plan ni del respaldo). */
export function aplicarTema(t: Tema, storage: Storage | undefined = globalThis.localStorage): void {
  document.documentElement.dataset.tema = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR_BARRA[t])
  try {
    storage?.setItem(CLAVE_TEMA, t)
  } catch {
    /* sin almacenamiento: el tema dura hasta cerrar la app */
  }
}
