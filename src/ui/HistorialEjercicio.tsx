import { useEffect, useRef } from 'react'
import type { DatosApp, Unidad } from '../domain/types'
import { fechaLarga, kgTexto, UNIDAD_CORTA } from './formato'
import { ejercicio } from '../motor/biblioteca'
import { historialEjercicio, mejorMarca, textoSeries } from '../motor/series'

interface Props {
  datos: DatosApp
  ejercicioId: string
  unidad: Unidad
  onCerrar: () => void
}

/** Historial de un ejercicio (reglas v3 §3.2): todas las series anteriores, de la más nueva a la más vieja. */
export function HistorialEjercicio({ datos, ejercicioId, unidad, onCerrar }: Props) {
  const e = ejercicio(ejercicioId)
  const lista = historialEjercicio(datos, ejercicioId)
  const mejor = mejorMarca(datos, ejercicioId)
  const fija = datos.notasEjercicio[ejercicioId]
  const ref = useRef<HTMLDivElement>(null)
  const cerrar = useRef(onCerrar)
  useEffect(() => {
    cerrar.current = onCerrar
  })
  useEffect(() => {
    ref.current?.focus()
    const esc = (ev: KeyboardEvent) => ev.key === 'Escape' && cerrar.current()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])
  return (
    <div className="fondo-modal" onClick={onCerrar}>
      <div
        className="modal tarjeta"
        role="dialog"
        aria-modal="true"
        aria-label={`Historial de ${e.nombre}`}
        tabIndex={-1}
        ref={ref}
        onClick={(ev) => ev.stopPropagation()}
      >
        <header className="cabecera-sesion">
          <h2>Historial: {e.nombre}</h2>
          <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar historial">
            ✕
          </button>
        </header>
        {fija && <p className="nota-fija">📝 {fija}</p>}
        {mejor !== undefined && <p className="tenue">Mejor marca (1RM estimado): {kgTexto(mejor)}</p>}
        {lista.length === 0 ? (
          <p className="tenue">Todavía no registraste este ejercicio.</p>
        ) : (
          <ol className="historial">
            {lista.map((h) => (
              <li key={h.registroId}>
                <strong>{fechaLarga(h.fecha)}</strong>
                {h.enCurso && <span className="marca"> · en curso</span>}
                <span>{textoSeries(h.series, UNIDAD_CORTA[unidad])}</span>
                {h.mejorE1rm !== undefined && <small>1RM estimado {kgTexto(h.mejorE1rm)}</small>}
                {h.nota && <small>📝 {h.nota}</small>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}
