import { useId, useState } from 'react'
import { NOMBRE_TONO, NOMBRE_VOLUMEN, TONOS_AVISO, VOLUMENES_AVISO, type AjustesTemporizador, type TonoAviso } from '../domain/types'
import { capacidades, notasAviso, probarAviso, type ResultadoAviso } from './aviso'

interface Props {
  valor: AjustesTemporizador
  onCambio: (a: AjustesTemporizador) => void
  /** Dentro del temporizador: sin título grande. */
  compacto?: boolean
}

/** Ajustes del aviso del temporizador de descanso (APP-13). Se guardan al instante. */
export function AjustesAviso({ valor: a, onCambio, compacto = false }: Props) {
  const id = useId()
  const [prueba, setPrueba] = useState<{ ajustes: AjustesTemporizador; r: ResultadoAviso } | null>(null)
  const set = (c: Partial<AjustesTemporizador>) => onCambio({ ...a, ...c })
  // El resultado de la prueba solo vale para la combinación que se probó.
  const r = prueba && JSON.stringify(prueba.ajustes) === JSON.stringify(a) ? prueba.r : undefined
  const notas = notasAviso(a, capacidades(), r)

  async function probar() {
    const res = await probarAviso(a)
    setPrueba({ ajustes: a, r: res })
  }

  return (
    <fieldset className={compacto ? 'subtarjeta ajustes-aviso' : 'tarjeta ajustes-aviso'}>
      <legend>{compacto ? 'Aviso' : 'Aviso del temporizador de descanso'}</legend>
      {!compacto && <p className="tenue">Cómo te avisa la app cuando termina el descanso. Se guarda al instante en este teléfono.</p>}

      <label className="opcion">
        <input type="checkbox" checked={a.sonido} onChange={(e) => set({ sonido: e.target.checked })} />
        Sonido
      </label>
      <label className="opcion">
        <input type="checkbox" checked={a.vibracion} onChange={(e) => set({ vibracion: e.target.checked })} />
        Vibración
      </label>

      <div role="radiogroup" aria-label="Volumen del sonido">
        <p className="etiqueta tenue">Volumen del sonido</p>
        <div className="opciones horizontal">
          {VOLUMENES_AVISO.map((v) => (
            <label key={v} className="opcion">
              <input type="radio" name={`${id}-volumen`} checked={a.volumen === v} disabled={!a.sonido} onChange={() => set({ volumen: v })} />
              {NOMBRE_VOLUMEN[v]}
            </label>
          ))}
        </div>
      </div>

      <label className="campo-tono">
        Tono
        <select value={a.tono} disabled={!a.sonido} onChange={(e) => set({ tono: e.target.value as TonoAviso })}>
          {TONOS_AVISO.map((t) => (
            <option key={t} value={t}>
              {NOMBRE_TONO[t]}
            </option>
          ))}
        </select>
      </label>

      <label className="opcion">
        <input type="checkbox" checked={a.avisoPrevio} onChange={(e) => set({ avisoPrevio: e.target.checked })} />
        Aviso previo cuando quedan 10 s
      </label>
      {a.avisoPrevio && <small>Un pitido corto y/o una vibración corta, según lo que tengas activado.</small>}

      <button type="button" onClick={() => void probar()}>
        Probar aviso
      </button>

      {notas.length > 0 && (
        <ul className="avisos" role="status">
          {notas.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {a.sonido && (
        <small>
          El sonido usa el volumen multimedia del teléfono (el de música y videos), no el del timbre. Si al probar no oyes nada, sube el volumen
          multimedia.
        </small>
      )}
    </fieldset>
  )
}
