import { NOMBRE_LUGAR, type Equipo } from '../domain/types'
import { esKitDeAtajo } from '../motor/equipo'

/** Etiqueta del equipo: «Casa con poco equipo» o «Casa con poco equipo (modificado)». */
export function etiquetaEquipo(e: Equipo): string {
  if (!e.atajo) return 'Equipo personalizado'
  return esKitDeAtajo(e) ? NOMBRE_LUGAR[e.atajo] : `${NOMBRE_LUGAR[e.atajo]} (modificado)`
}

/** «4, 6, 8» o «4 6 8» → [4, 6, 8]; acepta coma decimal («2,5»). */
export function leerLista(texto: string): number[] {
  return texto
    .replace(/,\s+/g, ' ')
    .replace(/;/g, ' ')
    .split(/\s+/)
    .map((x) => Number(x.replace(',', '.')))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 300)
}
