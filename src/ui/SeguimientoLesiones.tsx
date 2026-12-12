import { useState } from 'react'
import { NOMBRE_ZONA, type DatosApp, type Lesion } from '../domain/types'
import { iso } from '../motor/fechas'
import { alarmasDe, darAlta, ESCALA_DOLOR, NOMBRE_GRADO, gradoDe, ofreceAlta, pideReevaluacion, reevaluar, TEXTO_MEJORIA } from '../motor/lesiones'
import { controlesPendientes, registrarControlDolor } from '../motor/progresion'

interface Props {
  datos: DatosApp
  onCambio: (d: DatosApp) => void
}

const TEXTO_CONTROL = {
  verde: 'Bien: seguimos igual.',
  amarillo: 'Anotado: esta semana no subimos la carga de esa zona.',
  rojo: 'Anotado: subimos el cuidado de esa zona. Si sigue así, consulta a un kinesiólogo.',
} as const

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

/** Reglas v3 §1.7 y §1.8: control del día siguiente, reevaluación semanal y alta asistida. */
export function SeguimientoLesiones({ datos, onCambio }: Props) {
  const [hoy] = useState(() => iso(new Date()))
  const [mensaje, setMensaje] = useState<string | null>(null)
  const controles = controlesPendientes(datos, hoy)
  const reevaluar_ = datos.salud.lesiones.filter((l) => pideReevaluacion(l, hoy))
  const altas = datos.salud.lesiones.filter((l) => ofreceAlta(l))
  if (!controles.length && !reevaluar_.length && !altas.length && !mensaje) return null

  function cambiarLesion(id: string, f: (l: Lesion) => Lesion) {
    onCambio({ ...datos, salud: { ...datos.salud, lesiones: datos.salud.lesiones.map((l) => (l.id === id ? f(l) : l)) } })
  }

  return (
    <section className="tarjeta" aria-label="Seguimiento de lesiones">
      <h2>Tus lesiones</h2>
      {controles.map((c) => (
        <ControlDia
          key={`${c.registroId}-${c.zona}`}
          titulo={`¿Cómo amaneció tu ${NOMBRE_ZONA[c.zona]} después de la sesión del ${c.fecha}?`}
          onGuardar={(valor, reposo) => {
            const r = registrarControlDolor(datos, c.registroId, c.zona, valor, reposo, hoy)
            onCambio(r.datos)
            setMensaje(TEXTO_CONTROL[r.color])
          }}
        />
      ))}
      {reevaluar_.map((l) => (
        <Reevaluacion
          key={l.id}
          lesion={l}
          hoy={hoy}
          onGuardar={(reposo, movimiento, alarma) => {
            const antes = gradoDe(l, hoy)
            const n = reevaluar(l, { reposo, movimiento, alarma }, hoy)
            const ahora = gradoDe(n, hoy)
            cambiarLesion(l.id, () => n)
            setMensaje(
              ahora === antes
                ? `Tu ${NOMBRE_ZONA[l.zona]} sigue en grado «${NOMBRE_GRADO[ahora]}».`
                : `Tu ${NOMBRE_ZONA[l.zona]} pasa a grado «${NOMBRE_GRADO[ahora]}». ${ahora < antes ? TEXTO_MEJORIA : ''} Rehaz la semana o espera a la siguiente para verlo en el plan.`,
            )
          }}
        />
      ))}
      {altas.map((l) => (
        <div key={l.id} className="subtarjeta">
          <p>
            <strong>¿Marcamos tu {NOMBRE_ZONA[l.zona]} como recuperada?</strong> Llevas dos semanas sin dolor.
          </p>
          <div className="acciones">
            <button
              type="button"
              className="primario"
              onClick={() => {
                cambiarLesion(l.id, darAlta)
                setMensaje(`Tu ${NOMBRE_ZONA[l.zona]} queda como zona a proteger.`)
              }}
            >
              Sí, está recuperada
            </button>
          </div>
        </div>
      ))}
      {mensaje && (
        <p role="status" className="mensaje ok">
          {mensaje}
        </p>
      )}
    </section>
  )
}

function ControlDia({ titulo, onGuardar }: { titulo: string; onGuardar: (valor: number, reposo: number) => void }) {
  const [valor, setValor] = useState('0')
  const [reposo, setReposo] = useState('0')
  return (
    <div className="subtarjeta">
      <p>
        <strong>{titulo}</strong>
      </p>
      <p className="tenue">{ESCALA_DOLOR}</p>
      <div className="fila">
        <label>
          Al moverla (0–10)
          <input type="number" inputMode="numeric" min="0" max="10" value={valor} onChange={(e) => setValor(e.target.value)} />
        </label>
        <label>
          Quieta (0–10)
          <input type="number" inputMode="numeric" min="0" max="10" value={reposo} onChange={(e) => setReposo(e.target.value)} />
        </label>
      </div>
      <button type="button" className="primario" onClick={() => onGuardar(d10(valor), d10(reposo))}>
        Guardar
      </button>
    </div>
  )
}

const d10 = (s: string) => Math.min(10, Math.max(0, Math.round(Number(s) || 0)))

function Reevaluacion({
  lesion,
  hoy,
  onGuardar,
}: {
  lesion: Lesion
  hoy: string
  onGuardar: (reposo: number, movimiento: number, alarma: boolean) => void
}) {
  const [reposo, setReposo] = useState(String(lesion.dolorReposo ?? 0))
  const [mov, setMov] = useState(String(lesion.dolorMovimiento ?? 0))
  const [alarma, setAlarma] = useState(false)
  return (
    <div className="subtarjeta">
      <p>
        <strong>¿Cómo está tu {NOMBRE_ZONA[lesion.zona]} esta semana?</strong>{' '}
        <span className="tenue">Grado actual: {NOMBRE_GRADO[gradoDe(lesion, hoy)]}</span>
      </p>
      <p className="tenue">{ESCALA_DOLOR}</p>
      <div className="fila">
        <label>
          Dolor quieto (0–10)
          <input type="number" inputMode="numeric" min="0" max="10" value={reposo} onChange={(e) => setReposo(e.target.value)} />
        </label>
        <label>
          Dolor al usarla (0–10)
          <input type="number" inputMode="numeric" min="0" max="10" value={mov} onChange={(e) => setMov(e.target.value)} />
        </label>
      </div>
      <label className="opcion">
        <input type="checkbox" checked={alarma} onChange={(e) => setAlarma(e.target.checked)} />
        Tengo alguno de estos: {alarmasDe(lesion.zona).map((a) => a.toLowerCase()).join(' · ')}
      </label>
      <button type="button" className="primario" onClick={() => onGuardar(d10(reposo), d10(mov), alarma)}>
        Guardar {cap(NOMBRE_ZONA[lesion.zona])}
      </button>
    </div>
  )
}
