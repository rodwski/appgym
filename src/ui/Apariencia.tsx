import { Moon, Sun } from 'lucide-react'
import type { Tema } from './tema'

interface Props {
  tema: Tema
  onCambio: (t: Tema) => void
}

/** Selector de tema (APP-12). Se guarda en el teléfono; no toca el plan ni el respaldo. */
export function Apariencia({ tema, onCambio }: Props) {
  return (
    <section className="tarjeta">
      <h2>Apariencia</h2>
      <p className="tenue">El oscuro cansa menos la vista en el gimnasio. El claro se lee mejor al sol.</p>
      <div className="segmentado" role="group" aria-label="Tema" style={{ marginTop: 12 }}>
        <button type="button" aria-pressed={tema === 'oscuro'} onClick={() => onCambio('oscuro')}>
          <Moon className="icono" aria-hidden="true" /> Oscuro
        </button>
        <button type="button" aria-pressed={tema === 'claro'} onClick={() => onCambio('claro')}>
          <Sun className="icono" aria-hidden="true" /> Claro
        </button>
      </div>
    </section>
  )
}
