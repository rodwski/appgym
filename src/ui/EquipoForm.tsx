import { useState } from 'react'
import { NOMBRE_LUGAR, type Equipo, type LugarEntreno, type PesosEquipo } from '../domain/types'
import { CATALOGO, esKitDeAtajo, kitDeAtajo, PIEZAS } from '../motor/equipo'
import { etiquetaEquipo, leerLista } from './equipoTexto'

interface Props {
  equipo: Equipo
  onCambio: (e: Equipo) => void
}

const LUGARES = Object.keys(NOMBRE_LUGAR) as LugarEntreno[]
const PESOS_KB = [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48]
const PESOS_BALON = [1, 2, 3, 4, 5, 6, 8, 10, 12]

export function EquipoForm({ equipo, onCambio }: Props) {
  const [abierto, setAbierto] = useState(false)
  const [fijasTexto, setFijasTexto] = useState((equipo.pesos.mancuernas?.pesosKg ?? []).join(', '))
  const tiene = (p: string) => equipo.piezas.includes(p)

  function pesos(cambio: Partial<PesosEquipo>) {
    onCambio({ ...equipo, pesos: { ...equipo.pesos, ...cambio } })
  }

  function alternar(p: string) {
    const piezas = tiene(p) ? equipo.piezas.filter((x) => x !== p) : PIEZAS.filter((x) => x === p || equipo.piezas.includes(x))
    const nuevo: Equipo = { ...equipo, piezas }
    // Al marcar una pieza con peso, se proponen pesos razonables para no quedar en 0.
    if (!tiene(p)) {
      if (p === 'mancuernas' && !equipo.pesos.mancuernas) nuevo.pesos = { ...equipo.pesos, mancuernas: { pesoMaxKg: 20 } }
      if (p === 'kettlebell' && !equipo.pesos.kettlebell?.pesosKg.length) nuevo.pesos = { ...equipo.pesos, kettlebell: { pesosKg: [16] } }
      if (p === 'discos' && !equipo.pesos.discos) nuevo.pesos = { ...equipo.pesos, discos: { totalKg: 60 } }
      if (p === 'balon_medicinal' && !equipo.pesos.balon_medicinal?.pesosKg.length)
        nuevo.pesos = { ...equipo.pesos, balon_medicinal: { pesosKg: [4] } }
    }
    onCambio(nuevo)
  }

  /** Kettlebells: cada toque suma una unidad de ese peso (0 → 1 → 2 → 0). */
  function tocarKb(w: number) {
    const lista = equipo.pesos.kettlebell?.pesosKg ?? []
    const n = lista.filter((x) => x === w).length
    const sin = lista.filter((x) => x !== w)
    const nueva = [...sin, ...Array((n + 1) % 3).fill(w)].sort((a, b) => a - b)
    pesos({ kettlebell: { pesosKg: nueva } })
  }

  function tocarBalon(w: number) {
    const lista = equipo.pesos.balon_medicinal?.pesosKg ?? []
    const nueva = lista.includes(w) ? lista.filter((x) => x !== w) : [...lista, w].sort((a, b) => a - b)
    pesos({ balon_medicinal: { pesosKg: nueva } })
  }

  const lista = (tipo: 'equipo' | 'entorno') => PIEZAS.filter((p) => CATALOGO[p].tipo === tipo)
  const resumen = `${equipo.piezas.filter((p) => CATALOGO[p]?.tipo === 'equipo').length} piezas de equipo · ${equipo.piezas.filter((p) => CATALOGO[p]?.tipo === 'entorno').length} del lugar`

  return (
    <fieldset className="tarjeta">
      <legend>Equipo</legend>
      <p className="tenue">Elige un atajo para pre-marcar el equipo y después ajusta lo que tienes de verdad.</p>
      <div className="opciones">
        {LUGARES.map((l) => (
          <label key={l} className="opcion">
            <input
              type="radio"
              name="atajo"
              checked={equipo.atajo === l}
              onChange={() => {
                const k = kitDeAtajo(l)
                setFijasTexto('')
                onCambio(k)
              }}
            />
            {NOMBRE_LUGAR[l]}
            {equipo.atajo === l && !esKitDeAtajo(equipo) && <small className="tenue"> (modificado)</small>}
          </label>
        ))}
      </div>
      <p className="tenue">
        <strong>{etiquetaEquipo(equipo)}</strong> · {resumen}
      </p>
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        {abierto ? 'Ocultar mi equipo' : 'Elegir mi equipo exacto'}
      </button>
      {abierto && (
        <div className="equipo">
          <h3>Equipo</h3>
          <ul className="lista-piezas">
            {lista('equipo').map((p) => (
              <li key={p}>
                <label className="opcion">
                  <input type="checkbox" checked={tiene(p)} onChange={() => alternar(p)} />
                  {CATALOGO[p].nombre}
                </label>
                {tiene(p) && p === 'mancuernas' && (
                  <div className="pesos">
                    <label>
                      Peso máximo por mancuerna (kg)
                      <input
                        type="number"
                        inputMode="decimal"
                        min="1"
                        max="100"
                        step="0.5"
                        value={equipo.pesos.mancuernas?.pesoMaxKg ?? ''}
                        onChange={(e) =>
                          pesos({ mancuernas: { ...equipo.pesos.mancuernas, pesoMaxKg: Math.max(0, Number(e.target.value)) } })
                        }
                      />
                    </label>
                    <label>
                      Si son de peso fijo, los pesos que tienes (opcional)
                      <input
                        inputMode="decimal"
                        placeholder="Ej.: 4, 6, 8, 10, 12"
                        value={fijasTexto}
                        onChange={(e) => {
                          setFijasTexto(e.target.value)
                          const fijas = leerLista(e.target.value)
                          const max = fijas.length ? Math.max(...fijas) : (equipo.pesos.mancuernas?.pesoMaxKg ?? 20)
                          pesos({ mancuernas: fijas.length ? { pesoMaxKg: max, pesosKg: fijas } : { pesoMaxKg: max } })
                        }}
                      />
                      <small>Se asume que tienes un par de cada peso. Sin lista: saltos de 2 kg hasta el máximo.</small>
                    </label>
                  </div>
                )}
                {tiene(p) && p === 'kettlebell' && (
                  <div className="pesos">
                    <p className="tenue">Toca cada peso que tienes (dos toques si tienes un par):</p>
                    <div className="chips-pesos">
                      {PESOS_KB.map((w) => {
                        const n = (equipo.pesos.kettlebell?.pesosKg ?? []).filter((x) => x === w).length
                        return (
                          <button key={w} type="button" className={n ? 'chip activo' : 'chip'} aria-pressed={n > 0} onClick={() => tocarKb(w)}>
                            {w}
                            {n === 2 ? ' ×2' : ''}
                          </button>
                        )
                      })}
                    </div>
                    {!(equipo.pesos.kettlebell?.pesosKg.length) && <p className="aviso">Marca al menos un peso de kettlebell.</p>}
                  </div>
                )}
                {tiene(p) && p === 'discos' && (
                  <div className="pesos">
                    <label>
                      Kg totales de discos (la barra suma 20 kg aparte)
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max="500"
                        step="2.5"
                        value={equipo.pesos.discos?.totalKg ?? ''}
                        onChange={(e) => pesos({ discos: { totalKg: Math.max(0, Number(e.target.value)) } })}
                      />
                    </label>
                  </div>
                )}
                {tiene(p) && p === 'balon_medicinal' && (
                  <div className="pesos">
                    <p className="tenue">Pesos de balón (kg):</p>
                    <div className="chips-pesos">
                      {PESOS_BALON.map((w) => {
                        const on = (equipo.pesos.balon_medicinal?.pesosKg ?? []).includes(w)
                        return (
                          <button key={w} type="button" className={on ? 'chip activo' : 'chip'} aria-pressed={on} onClick={() => tocarBalon(w)}>
                            {w}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <h3>Lo que da el lugar</h3>
          <ul className="lista-piezas">
            {lista('entorno').map((p) => (
              <li key={p}>
                <label className="opcion">
                  <input type="checkbox" checked={tiene(p)} onChange={() => alternar(p)} />
                  {CATALOGO[p].nombre}
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </fieldset>
  )
}
