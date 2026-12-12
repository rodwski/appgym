import { Bell, BellOff, Pause, Play, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { AjustesTemporizador } from '../domain/types'
import {
  AVISO_PREVIO_SEG,
  ajustar,
  formatoReloj,
  pausar,
  PASO_AJUSTE,
  reanudar,
  reiniciar,
  restante,
  tocaAvisoPrevio,
  type EstadoTemporizador,
} from '../motor/descanso'
import { AjustesAviso } from './AjustesAviso'
import { avisar } from './aviso'

type Bloqueo = { release: () => Promise<void> }

/** Mantiene la pantalla encendida mientras corre el descanso (si el navegador lo permite). */
function usePantallaEncendida(activo: boolean) {
  useEffect(() => {
    if (!activo) return
    const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<Bloqueo> } }).wakeLock
    if (!wl) return
    let bloqueo: Bloqueo | null = null
    let vivo = true
    const pedir = () =>
      wl
        .request('screen')
        .then((b) => {
          if (vivo) bloqueo = b
          else void b.release()
        })
        .catch(() => {})
    void pedir()
    const alVolver = () => document.visibilityState === 'visible' && void pedir()
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      vivo = false
      document.removeEventListener('visibilitychange', alVolver)
      void bloqueo?.release().catch(() => {})
    }
  }, [activo])
}

interface Props {
  estado: EstadoTemporizador
  onCambio: (t: EstadoTemporizador) => void
  onCerrar: () => void
  /** Ajustes del aviso (APP-13). */
  ajustes: AjustesTemporizador
  onAjustes: (a: AjustesTemporizador) => void
  /** Flota sobre la navegación (fuera de la sesión en curso). En la sesión va fijo abajo, en la zona del pulgar. */
  flotante?: boolean
}

const RADIO = 32
const CIRCULO = 2 * Math.PI * RADIO

export function Temporizador({ estado, onCambio, onCerrar, ajustes, onAjustes, flotante = false }: Props) {
  const [ahora, setAhora] = useState(() => Date.now())
  const [verAjustes, setVerAjustes] = useState(false)
  const avisado = useRef(false)
  const armadoPrevio = useRef(false)
  const seg = restante(estado, ahora)
  const enPausa = estado.restantePausa !== null
  const fin = seg === 0

  useEffect(() => {
    if (enPausa || fin) return
    const id = setInterval(() => setAhora(Date.now()), 250)
    const alVolver = () => setAhora(Date.now())
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [enPausa, fin, estado])

  useEffect(() => {
    if (fin && !avisado.current) {
      avisado.current = true
      avisar(ajustes, 'fin')
    }
    if (!fin) avisado.current = false
    // El ref evita repetir el aviso si cambian los ajustes con el descanso ya terminado.
  }, [fin, ajustes])

  useEffect(() => {
    if (seg > AVISO_PREVIO_SEG) {
      armadoPrevio.current = true
    } else if (tocaAvisoPrevio(armadoPrevio.current, seg)) {
      armadoPrevio.current = false
      if (ajustes.avisoPrevio) avisar(ajustes, 'previo')
    }
    // El ref evita repetir el aviso previo si cambian los ajustes en los últimos 10 s.
  }, [seg, ajustes])

  usePantallaEncendida(!fin && !enPausa)

  const cambiar = (f: (t: EstadoTemporizador, n: number) => EstadoTemporizador) => {
    const n = Date.now()
    setAhora(n)
    onCambio(f(estado, n))
  }

  const fraccion = estado.inicial > 0 ? Math.min(1, seg / estado.inicial) : 0

  return (
    <div className={`temporizador${flotante ? ' flotante' : ''}${fin ? ' fin' : ''}`} role="timer" aria-label={`Descanso: ${estado.etiqueta}`}>
      <div className="anillo">
        <svg viewBox="0 0 76 76" aria-hidden="true">
          <circle className="pista" cx="38" cy="38" r={RADIO} />
          <circle className="avance" cx="38" cy="38" r={RADIO} strokeDasharray={CIRCULO} strokeDashoffset={CIRCULO * (1 - fraccion)} />
        </svg>
        <p className="reloj" aria-live={fin ? 'assertive' : 'off'}>
          {fin ? '¡A la serie!' : formatoReloj(seg)}
        </p>
      </div>
      <div className="temporizador-cabecera" style={{ gridColumn: '2 / -1' }}>
        <span className="tenue">
          {enPausa ? 'En pausa' : 'Descanso'} · {estado.etiqueta}
        </span>
        <span className="temporizador-acciones">
          <button
            type="button"
            className="cerrar"
            onClick={() => setVerAjustes((v) => !v)}
            aria-label="Ajustes del aviso"
            aria-expanded={verAjustes}
            title="Ajustes del aviso"
          >
            {ajustes.sonido || ajustes.vibracion ? <Bell aria-hidden="true" /> : <BellOff aria-hidden="true" />}
          </button>
          <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar temporizador">
            <X aria-hidden="true" />
          </button>
        </span>
      </div>
      <div className="temporizador-botones" style={{ gridColumn: '2 / -1' }}>
        <button type="button" onClick={() => cambiar((t, n) => ajustar(t, -PASO_AJUSTE, n))} disabled={fin} aria-label="Restar 15 segundos">
          −15 s
        </button>
        {fin ? (
          <button type="button" className="primario" onClick={() => cambiar(reiniciar)} aria-label={`Repetir ${formatoReloj(estado.inicial)}`}>
            <RotateCcw className="icono" aria-hidden="true" /> {formatoReloj(estado.inicial)}
          </button>
        ) : (
          <button type="button" onClick={() => cambiar(enPausa ? reanudar : pausar)}>
            {enPausa ? <Play className="icono" aria-hidden="true" /> : <Pause className="icono" aria-hidden="true" />}
            {enPausa ? 'Seguir' : 'Pausa'}
          </button>
        )}
        <button type="button" onClick={() => cambiar((t, n) => ajustar(t, PASO_AJUSTE, n))} aria-label="Sumar 15 segundos">
          +15 s
        </button>
      </div>
      {verAjustes && <AjustesAviso valor={ajustes} onCambio={onAjustes} compacto />}
    </div>
  )
}
