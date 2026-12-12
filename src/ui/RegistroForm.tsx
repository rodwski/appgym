import { useState, type FormEvent } from 'react'
import {
  NOMBRE_ZONA,
  ZONAS,
  type Completada,
  type EjercicioRegistrado,
  type PlanSemanal,
  type RegistroSesion,
  type SesionPlan,
  type Zona,
} from '../domain/types'
import { ejercicio } from '../motor/biblioteca'
import { textoDosis, textoRpe } from '../motor/dosis'
import { fechaDeDia, iso } from '../motor/fechas'
import { colorDurante, ESCALA_DOLOR, zonaSemaforo } from '../motor/lesiones'

interface Props {
  plan: PlanSemanal
  sesion: SesionPlan
  existente?: RegistroSesion
  onGuardar: (r: RegistroSesion) => void
  onCancelar: () => void
}

interface Fila {
  valores: string[]
  carga: string
  rpe: number
  dolor: Zona | ''
  /** Reglas v3 §1.7: dolor 0–10 (en la zona del semáforo o en la zona marcada). */
  dolorValor: string
  paro: boolean
}

const TEXTO_COLOR = {
  verde: null,
  amarillo: 'Baja la carga o el rango en la próxima serie.',
  rojo: 'Para este ejercicio por hoy.',
} as const

const UNIDAD_CORTA = {
  reps: 'reps',
  reps_lado: 'reps/lado',
  segundos: 's',
  segundos_lado: 's/lado',
  metros: 'm',
  intervalos: 's',
  circuito: 's',
} as const

export function RegistroForm({ plan, sesion, existente, onGuardar, onCancelar }: Props) {
  const [fecha, setFecha] = useState(() => {
    const hoy = iso(new Date())
    const planeada = fechaDeDia(plan.semanaInicio, sesion.dia)
    return existente?.fecha ?? (planeada <= hoy ? planeada : hoy)
  })
  const [completada, setCompletada] = useState<Completada>(existente?.completada ?? 'si')
  const [notas, setNotas] = useState(existente?.notas ?? '')
  const [filas, setFilas] = useState<Fila[]>(() =>
    sesion.ejercicios.map((ep) => {
      const r = existente?.ejercicios.find((x) => x.ejercicioId === ep.ejercicioId && x.espacio === ep.espacio)
      const valorBase = ep.unidad === 'circuito' || ep.unidad === 'intervalos' ? (ep.trabajoSeg ?? ep.objetivo) : ep.objetivo
      return {
        valores: Array.from({ length: ep.series }, (_, i) => String(r ? (r.valores[i] ?? '') : valorBase)),
        carga: String(r?.cargaKg ?? ep.cargaKg ?? ''),
        rpe: r?.rpe ?? ep.rpeMax,
        dolor: r?.dolorZona ?? r?.dolor ?? '',
        dolorValor: String(r?.dolorValor ?? (zonaSemaforo(ep) ? 0 : 4)),
        paro: r?.paroPorDolor ?? false,
      }
    }),
  )

  const cambiar = (i: number, c: Partial<Fila>) => setFilas((f) => f.map((x, j) => (j === i ? { ...x, ...c } : x)))

  function guardar(e: FormEvent) {
    e.preventDefault()
    const ejercicios: EjercicioRegistrado[] = sesion.ejercicios.map((ep, i) => {
      const f = filas[i]
      const valores = f.valores.filter((v) => v.trim() !== '').map(Number)
      const zs = zonaSemaforo(ep)
      const zona = zs ?? (f.dolor || undefined)
      const valor = Math.min(10, Math.max(0, Math.round(Number(f.dolorValor) || 0)))
      return {
        ejercicioId: ep.ejercicioId,
        espacio: ep.espacio,
        valores,
        cargaKg: f.carga.trim() === '' ? undefined : Number(f.carga),
        rpe: valores.length ? f.rpe : undefined,
        dolor: null,
        ...(zona && (valores.length || f.paro) ? { dolorZona: zona, dolorValor: valor } : {}),
        ...(zona && f.paro ? { paroPorDolor: true } : {}),
      }
    })
    onGuardar({
      id: existente?.id ?? `reg-${plan.id}-${sesion.id}`,
      planId: plan.id,
      sesionId: sesion.id,
      fecha,
      completada,
      ejercicios,
      notas: notas.trim() || undefined,
    })
  }

  return (
    <form className="formulario registro" onSubmit={guardar}>
      <h3>Registrar: {sesion.titulo}</h3>
      <label>
        Fecha
        <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </label>
      <p className="tenue">Anota lo que hiciste en cada serie. Deja vacía la serie que no hiciste. RPE: 10 = máximo esfuerzo, 8 = te quedaban 2 repeticiones.</p>
      {sesion.ejercicios.map((ep, i) => {
        const e = ejercicio(ep.ejercicioId)
        const f = filas[i]
        return (
          <fieldset key={`${ep.espacio}-${ep.ejercicioId}`} className="subtarjeta">
            <legend>{e.nombre}</legend>
            <p className="tenue">
              Plan: {textoDosis(ep)} · {textoRpe(ep)}
            </p>
            <div className="series">
              {f.valores.map((v, k) => (
                <label key={k}>
                  {ep.unidad === 'circuito' ? 'Ronda' : 'Serie'} {k + 1} ({UNIDAD_CORTA[ep.unidad]})
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={v}
                    onChange={(x) => cambiar(i, { valores: f.valores.map((y, j) => (j === k ? x.target.value : y)) })}
                  />
                </label>
              ))}
            </div>
            <div className="fila">
              {ep.cargable && (
                <label>
                  Carga (kg)
                  <input type="number" inputMode="decimal" step="0.5" min="0" value={f.carga} onChange={(x) => cambiar(i, { carga: x.target.value })} />
                </label>
              )}
              <label>
                RPE
                <select value={f.rpe} onChange={(x) => cambiar(i, { rpe: Number(x.target.value) })}>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              {!zonaSemaforo(ep) && (
                <label>
                  Dolor
                  <select value={f.dolor} onChange={(x) => cambiar(i, { dolor: x.target.value as Zona | '' })}>
                    <option value="">Sin dolor</option>
                    {ZONAS.map((z) => (
                      <option key={z} value={z}>
                        Dolor en {NOMBRE_ZONA[z]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(zonaSemaforo(ep) || f.dolor) && (
                <label>
                  Dolor en {NOMBRE_ZONA[(zonaSemaforo(ep) ?? f.dolor) as Zona]} (0–10)
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max="10"
                    value={f.dolorValor}
                    onChange={(x) => cambiar(i, { dolorValor: x.target.value })}
                  />
                </label>
              )}
            </div>
            {(zonaSemaforo(ep) || f.dolor) && (
              <>
                <label className="opcion">
                  <input type="checkbox" checked={f.paro} onChange={(x) => cambiar(i, { paro: x.target.checked })} />
                  Tuve que parar por dolor
                </label>
                {(() => {
                  const t = TEXTO_COLOR[colorDurante(Number(f.dolorValor) || 0, f.paro)]
                  return t ? <p className="aviso">{t}</p> : null
                })()}
                {!zonaSemaforo(ep) && <p className="tenue">{ESCALA_DOLOR}</p>}
              </>
            )}
          </fieldset>
        )
      })}
      <fieldset className="subtarjeta">
        <legend>¿Completaste la sesión?</legend>
        <div className="opciones horizontal">
          {(
            [
              ['si', 'Sí'],
              ['parcial', 'En parte'],
              ['no', 'No'],
            ] as const
          ).map(([v, t]) => (
            <label key={v} className="opcion">
              <input type="radio" name="completada" checked={completada === v} onChange={() => setCompletada(v)} />
              {t}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        Notas
        <textarea rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} />
      </label>
      <div className="acciones">
        <button type="submit" className="primario">
          Guardar registro
        </button>
        <button type="button" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
