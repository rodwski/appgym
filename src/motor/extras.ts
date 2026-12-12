/** Calentamiento y vuelta a la calma (reglas v2 §7). */
import type { BloqueExtra, CodigoPlantilla } from '../domain/types'
import { ejercicio, existeEjercicio } from './biblioteca'
import { esElegible, kitFiltro, type ContextoFiltro } from './elegibilidad'
import { tienePieza } from './equipo'
import { claseDe, GRUPOS } from './ubicacion'


const PULSO = ['intervalos-bici-estatica', 'remo-ergometro', 'subida-escaleras', 'gateo-oso', 'sentadilla-peso-corporal', 'estiramiento-mundial']
const MOV_DINAMICA = ['estiramiento-mundial', 'cadera-90-90', 'libro-abierto-toracico', 'movilidad-tobillo-pared']
const CALMA_PIERNAS = ['estiramiento-flexores-cadera', 'cadera-90-90', 'movilidad-tobillo-pared', 'sentadilla-profunda-mantenida', 'gato-camello']
const CALMA_SUPERIOR = ['libro-abierto-toracico', 'dislocaciones-hombro', 'gato-camello', 'cadera-90-90']

const RESPIRACION = '1 min de respiración lenta por la nariz.'

function primerosElegibles(ids: string[], filtro: ContextoFiltro, usados: Set<string>, cuantos: number, desde = 0): string[] {
  const out: string[] = []
  for (let k = 0; k < ids.length && out.length < cuantos; k++) {
    const id = ids[(desde + k) % ids.length]
    if (!existeEjercicio(id) || usados.has(id) || !esElegible(ejercicio(id), filtro)) continue
    out.push(id)
    usados.add(id)
  }
  return out
}

/**
 * §7.1: calentamiento de 10 min (el de 5 min son los espacios de activación de la plantilla).
 * Los 2 espacios de activación siguen en la lista de ejercicios de la sesión.
 */
export function calentamiento(minutos: 5 | 10, plantilla: CodigoPlantilla, filtro: ContextoFiltro, usados: Set<string>): BloqueExtra | undefined {
  if (minutos !== 10) return undefined
  const items: BloqueExtra['items'] = []
  const pulso = primerosElegibles(PULSO, filtro, usados, 1)
  items.push(
    pulso.length
      ? { ejercicioId: pulso[0], texto: `3 min de ${ejercicio(pulso[0]).nombre.toLowerCase()} suave y continuo (RPE 3–4).` }
      : { texto: 'Camina rápido 3 minutos.' },
  )
  items.push({ texto: 'Después, los ejercicios de activación de la sesión.' })
  const suave = plantilla === 'M' || plantilla === 'T'
  if (!suave) {
    const mov = primerosElegibles(MOV_DINAMICA, filtro, usados, 1)
    if (mov.length) items.push({ ejercicioId: mov[0], texto: `${ejercicio(mov[0]).nombre}: 1 × 8 por lado, movimiento amplio.` })
  }
  return { minutos: 10, items, aproximacion: !suave || undefined }
}

/** §7.2: vuelta a la calma. `movilidadExtra`: foco secundario de movilidad o prevención (§4). */
export function vueltaCalma(
  minutos: 0 | 5 | 10,
  plantilla: CodigoPlantilla,
  filtro: ContextoFiltro,
  usados: Set<string>,
  numeroSemana: number,
  movilidadExtra: boolean,
): BloqueExtra | undefined {
  if (plantilla === 'M') return undefined
  const min = minutos === 0 && movilidadExtra ? 5 : minutos
  if (min === 0) return undefined
  const g = GRUPOS[plantilla]
  const grupo = g.piernas === 'alta' || g.piernas === 'media' ? CALMA_PIERNAS : CALMA_SUPERIOR
  const items: BloqueExtra['items'] = []
  let cuantos = 2
  if (min === 10) {
    const exigente = claseDe(plantilla) !== 'SUAVE'
    const rodillo = exigente && tienePieza(kitFiltro(filtro), 'rodillo_espuma') && existeEjercicio('rodillo-espuma') && esElegible(ejercicio('rodillo-espuma'), filtro)
    if (rodillo) items.push({ ejercicioId: 'rodillo-espuma', texto: 'Rodillo de espuma: 2 min en piernas y espalda alta, suave.' })
    cuantos = rodillo ? 3 : 4
  }
  if (movilidadExtra) cuantos++
  for (const id of primerosElegibles(grupo, filtro, usados, cuantos, numeroSemana % grupo.length)) {
    const e = ejercicio(id)
    const dosis = e.tipoDosis === 'segundos' || e.tipoDosis === 'segundos_lado' ? '1 × 45 s' : '1 × 8 por lado'
    items.push({ ejercicioId: id, texto: `${e.nombre}: ${dosis}.` })
  }
  items.push({ texto: RESPIRACION })
  return { minutos: min, items }
}

/** §7.1 (d): series de aproximación de texto (no se registran). */
export function textoAproximacion(cargaKg: number, redondeo = 1): string {
  const r = (v: number) => Math.max(0, Math.round(v / redondeo) * redondeo)
  return `Series de aproximación: 8 rep con ${r(cargaKg * 0.5)} kg y 4 rep con ${r(cargaKg * 0.7)} kg.`
}
