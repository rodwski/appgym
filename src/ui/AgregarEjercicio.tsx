import { useMemo, useState } from 'react'
import type { DatosApp, SesionPlan } from '../domain/types'
import { ETIQUETAS, type BloqueEjercicio } from '../motor/biblioteca'
import { ejerciciosParaAgregar } from '../motor/edicion'

interface Props {
  datos: DatosApp
  sesion: SesionPlan
  onAgregar: (id: string, nombre: string) => void
}

const MAXIMO = 40

/** Buscador de la biblioteca: solo muestra ejercicios aptos para tu lugar, nivel y lesiones actuales. */
export function AgregarEjercicio({ datos, sesion, onAgregar }: Props) {
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const [bloque, setBloque] = useState<BloqueEjercicio | ''>('')

  const aptos = useMemo(() => {
    if (!abierto) return []
    try {
      return ejerciciosParaAgregar(datos, sesion)
    } catch {
      return []
    }
  }, [abierto, datos, sesion])

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)}>
        + Agregar ejercicio
      </button>
    )
  }

  const q = texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
  const lista = aptos.filter(
    (e) =>
      (!bloque || e.bloque === bloque) &&
      (!q ||
        e.nombre
          .toLowerCase()
          .normalize('NFD')
          .replace(/[̀-ͯ]/g, '')
          .includes(q)),
  )

  return (
    <div className="subtarjeta agregar">
      <p className="tenue">Agregar a esta sesión (solo ejercicios aptos para tu lugar, nivel y lesiones actuales):</p>
      <input type="search" placeholder="Buscar por nombre" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Buscar ejercicio" />
      <select value={bloque} onChange={(e) => setBloque(e.target.value as BloqueEjercicio | '')} aria-label="Tipo de ejercicio">
        <option value="">Todos los tipos</option>
        {(Object.entries(ETIQUETAS.bloques) as [BloqueEjercicio, string][]).map(([id, nombre]) => (
          <option key={id} value={id}>
            {nombre}
          </option>
        ))}
      </select>
      {lista.length === 0 ? (
        <p className="tenue">No hay ejercicios aptos con ese filtro.</p>
      ) : (
        <ul className="lista-simple">
          {lista.slice(0, MAXIMO).map((e) => (
            <li key={e.id}>
              <span>
                {e.nombre} <small>({ETIQUETAS.bloques[e.bloque]})</small>
              </span>
              <button type="button" onClick={() => onAgregar(e.id, e.nombre)}>
                Agregar
              </button>
            </li>
          ))}
        </ul>
      )}
      {lista.length > MAXIMO && <p className="tenue">Hay {lista.length - MAXIMO} más: escribe para filtrar.</p>}
      <button type="button" onClick={() => setAbierto(false)}>
        Cerrar
      </button>
    </div>
  )
}
