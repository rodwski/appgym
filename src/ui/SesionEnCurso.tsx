import { useEffect, useMemo, useRef, useState } from 'react'
import {
  MAX_NOTA,
  NOMBRE_ZONA,
  ZONAS,
  type DatosApp,
  type EjercicioPlan,
  type EjercicioRegistrado,
  type Equipo,
  type PlanSemanal,
  type RegistroSesion,
  type SerieRegistrada,
  type SesionPlan,
  type Zona,
} from '../domain/types'
import { ejercicio } from '../motor/biblioteca'
import { segundosDescanso } from '../motor/descanso'
import { textoDosis, textoRpe } from '../motor/dosis'
import { fechaDeDia, iso } from '../motor/fechas'
import { entradaMotor } from '../motor/generar'
import { colorDurante, ESCALA_DOLOR, zonaSemaforo } from '../motor/lesiones'
import {
  completadaDe,
  conDerivados,
  contextoSugerencia,
  e1rmSerie,
  mejorMarca,
  seriesDe,
  seriesIniciales,
  sugerenciaSiguiente,
  textoSeries,
  ultimaVez,
  type Sugerencia,
} from '../motor/series'
import { fechaLarga, kgTexto, UNIDAD_CORTA } from './formato'
import { HistorialEjercicio } from './HistorialEjercicio'

interface Props {
  datos: DatosApp
  plan: PlanSemanal
  sesion: SesionPlan
  existente?: RegistroSesion
  /** Guarda la sesión en curso (serie por serie). */
  onBorrador: (r: RegistroSesion) => void
  /** Termina la sesión (las series sin marcar cuentan como no hechas). */
  onTerminar: (r: RegistroSesion) => void
  onCerrar: () => void
  onDescanso: (etiqueta: string, seg: number) => void
  onNotaFija: (ejercicioId: string, texto: string) => void
}

interface EstadoEj {
  series: SerieRegistrada[]
  nota: string
  /** Zona de dolor elegida a mano (ejercicios sin semáforo). */
  dolor: Zona | ''
  dolorValor: string
  paro: boolean
  /** Ya se sugirió subir una vez en esta sesión (§3.2). */
  yaSubio: boolean
  sugerencia: { i: number; s: Sugerencia } | null
}

const RPES = Array.from({ length: 19 }, (_, i) => 1 + i * 0.5)
const coma = (n: number) => String(n).replace('.', ',')

const TEXTO_COLOR = {
  verde: null,
  amarillo: 'Baja la carga o el rango en la próxima serie.',
  rojo: 'Para este ejercicio por hoy.',
} as const

function kitDe(datos: DatosApp): Equipo | null {
  try {
    return entradaMotor(datos).kit
  } catch {
    return null
  }
}

function estadoInicial(datos: DatosApp, plan: PlanSemanal, sesion: SesionPlan, ep: EjercicioPlan, r: EjercicioRegistrado | undefined, kit: Equipo | null): EstadoEj {
  const zs = zonaSemaforo(ep)
  let series = r ? seriesDe(r).map((s) => ({ ...s })) : seriesIniciales(datos, plan, ep, sesion.id, kit)
  // Semáforo del dolor (§1.7): cada serie lleva su dolor, empezando en 0.
  if (zs) series = series.map((s) => ({ ...s, dolor: s.dolor ?? (r?.dolorValor !== undefined && s.hecha ? r.dolorValor : 0) }))
  return {
    series,
    nota: r?.nota ?? '',
    dolor: zs ? '' : (r?.dolorZona ?? r?.dolor ?? ''),
    dolorValor: String(zs ? 0 : (r?.dolorValor ?? 4)),
    paro: r?.paroPorDolor ?? false,
    yaSubio: false,
    sugerencia: null,
  }
}

/** Arma el ejercicio registrado a partir del estado de la pantalla (los campos viejos se derivan, §3.3). */
function registrado(ep: EjercicioPlan, f: EstadoEj): EjercicioRegistrado {
  const zs = zonaSemaforo(ep)
  const base: EjercicioRegistrado = {
    ejercicioId: ep.ejercicioId,
    espacio: ep.espacio,
    series: zs
      ? f.series
      : f.series.map((s) => {
          const x = { ...s }
          delete x.dolor
          return x
        }),
    valores: [],
    dolor: null,
    ...(f.nota.trim() ? { nota: f.nota.trim().slice(0, MAX_NOTA) } : {}),
  }
  const r = conDerivados(base)
  const algo = r.valores.length > 0 || f.paro
  if (zs && algo) {
    r.dolorZona = zs
    r.dolorValor = r.dolorValor ?? 0
  } else if (!zs && f.dolor && algo) {
    r.dolorZona = f.dolor
    r.dolorValor = Math.min(10, Math.max(0, Math.round(Number(f.dolorValor) || 0)))
  } else delete r.dolorValor
  if ((zs || f.dolor) && f.paro) r.paroPorDolor = true
  return r
}

export function SesionEnCurso({ datos, plan, sesion, existente, onBorrador, onTerminar, onCerrar, onDescanso, onNotaFija }: Props) {
  const kit = useMemo(() => kitDe(datos), [datos])
  const regId = existente?.id ?? `reg-${plan.id}-${sesion.id}`
  const [fecha, setFecha] = useState(() => {
    const hoy = iso(new Date())
    const planeada = fechaDeDia(plan.semanaInicio, sesion.dia)
    return existente?.fecha ?? (planeada <= hoy ? planeada : hoy)
  })
  const [notas, setNotas] = useState(existente?.notas ?? '')
  const [ests, setEsts] = useState<EstadoEj[]>(() =>
    sesion.ejercicios.map((ep) =>
      estadoInicial(datos, plan, sesion, ep, existente?.ejercicios.find((x) => x.ejercicioId === ep.ejercicioId && x.espacio === ep.espacio), kit),
    ),
  )
  const [historial, setHistorial] = useState<EjercicioPlan | null>(null)
  // Una sesión ya terminada se edita y se guarda al final; una nueva o en curso se guarda sola.
  const [editandoTerminada] = useState(() => !!existente && !existente.enCurso)
  const tocado = useRef(false)

  const armar = (lista: EstadoEj[], f = fecha, n = notas): RegistroSesion => {
    const ejercicios = sesion.ejercicios.map((ep, i) => registrado(ep, lista[i]))
    return {
      id: regId,
      planId: plan.id,
      sesionId: sesion.id,
      fecha: f,
      completada: completadaDe(sesion.ejercicios, ejercicios),
      ejercicios,
      ...(n.trim() ? { notas: n.trim() } : {}),
      ...(existente?.controlDolor ? { controlDolor: existente.controlDolor } : {}),
    }
  }

  /** Cambia el estado; el efecto de abajo guarda el borrador (así no se pierde nada si se cierra la app). */
  function actualizar(i: number, f: (x: EstadoEj) => EstadoEj) {
    tocado.current = true
    setEsts((prev) => prev.map((x, j) => (j === i ? f(x) : x)))
  }

  const reg = armar(ests)
  const regJson = JSON.stringify(reg)
  const guardarBorrador = useRef(onBorrador)
  useEffect(() => {
    guardarBorrador.current = onBorrador
  })
  useEffect(() => {
    if (tocado.current && !editandoTerminada) guardarBorrador.current(JSON.parse(regJson) as RegistroSesion)
  }, [regJson, editandoTerminada])

  const cambiarSerie = (i: number, k: number, c: Partial<SerieRegistrada>) =>
    actualizar(i, (x) => ({ ...x, series: x.series.map((s, j) => (j === k ? { ...s, ...c } : s)) }))

  function marcar(i: number, k: number) {
    const ep = sesion.ejercicios[i]
    const x = ests[i]
    const s = x.series[k]
    if (s.hecha) {
      cambiarSerie(i, k, { hecha: false, hechaEn: undefined })
      return
    }
    const series = x.series.map((y, j) => (j === k ? { ...y, hecha: true, hechaEn: new Date().toISOString(), motivo: undefined } : y))
    const ctx = contextoSugerencia(plan, ep, x.yaSubio, kit)
    const sug = sugerenciaSiguiente(ep, series, k, ctx)
    const quedan = series.slice(k + 1).some((y) => !y.hecha)
    actualizar(i, (y) => ({ ...y, series, sugerencia: sug && quedan ? { i: k, s: sug } : null }))
    // Al marcar una serie arranca el descanso del ejercicio (APP-5), salvo en la última.
    const seg = segundosDescanso(ep.descanso)
    if (seg && quedan) onDescanso(ejercicio(ep.ejercicioId).nombre, seg)
  }

  function aplicarSugerencia(i: number) {
    actualizar(i, (x) => {
      const sg = x.sugerencia
      if (!sg) return x
      const series = x.series.map((s, j) => {
        if (j <= sg.i || s.hecha) return s
        if (sg.s.cargaKg !== undefined) return { ...s, cargaKg: sg.s.cargaKg }
        if (sg.s.valor !== undefined) return { ...s, valor: sg.s.valor }
        return s
      })
      return { ...x, series, sugerencia: null, yaSubio: x.yaSubio || sg.s.tipo === 'subir' }
    })
  }

  function agregarSerie(i: number) {
    actualizar(i, (x) => {
      const ult = x.series.at(-1)
      const ep = sesion.ejercicios[i]
      const nueva: SerieRegistrada = {
        tipo: 'trabajo',
        valor: ult?.valor ?? ep.objetivo,
        hecha: false,
        ...(ult?.cargaKg !== undefined ? { cargaKg: ult.cargaKg } : {}),
        ...(zonaSemaforo(ep) ? { dolor: 0 } : {}),
      }
      return { ...x, series: [...x.series, nueva] }
    })
  }

  function quitarSerie(i: number) {
    actualizar(i, (x) => (x.series.length > 1 && !x.series.at(-1)!.hecha ? { ...x, series: x.series.slice(0, -1) } : x))
  }

  const planSeries = sesion.ejercicios.reduce((t, e) => t + e.series, 0)
  const hechas = reg.ejercicios.reduce((t, e, i) => t + Math.min(sesion.ejercicios[i].series, e.valores.length), 0)
  const COMPLETADA = { si: 'completa', parcial: 'en parte', no: 'no hecha' }

  return (
    <div className="formulario registro">
      <h3>{editandoTerminada ? 'Editar sesión' : 'Sesión en curso'}</h3>
      <p className="tenue">
        Toca ✓ al terminar cada serie: arranca el descanso. Corrige peso, repeticiones y RPE si hiciste otra cosa. RPE: 10 = máximo esfuerzo, 8 = te
        quedaban 2 repeticiones.{editandoTerminada ? '' : ' Todo se guarda solo.'}
      </p>
      {sesion.ejercicios.map((ep, i) => (
        <EjercicioEnCurso
          key={`${ep.espacio}-${ep.ejercicioId}`}
          datos={datos}
          ep={ep}
          est={ests[i]}
          regId={regId}
          onMarcar={(k) => marcar(i, k)}
          onSerie={(k, c) => cambiarSerie(i, k, c)}
          onEstado={(c) => actualizar(i, (x) => ({ ...x, ...c }))}
          onAplicar={() => aplicarSugerencia(i)}
          onAgregar={() => agregarSerie(i)}
          onQuitar={() => quitarSerie(i)}
          onHistorial={() => setHistorial(ep)}
          onNotaFija={onNotaFija}
        />
      ))}
      <fieldset className="subtarjeta">
        <legend>Cierre</legend>
        <label>
          Fecha
          <input
            type="date"
            value={fecha}
            onChange={(e) => {
              tocado.current = true
              setFecha(e.target.value)
            }}
          />
        </label>
        <label>
          Notas de la sesión
          <textarea
            rows={2}
            value={notas}
            onChange={(e) => {
              tocado.current = true
              setNotas(e.target.value)
            }}
          />
        </label>
        <p className="tenue">
          Series hechas: {hechas} de {planSeries} → sesión {COMPLETADA[reg.completada]}. Las que no marques cuentan como no hechas.
        </p>
      </fieldset>
      <div className="acciones">
        <button type="button" className="primario" onClick={() => onTerminar(reg)}>
          {editandoTerminada ? 'Guardar cambios' : 'Terminar sesión'}
        </button>
        <button type="button" onClick={onCerrar}>
          {editandoTerminada ? 'Cancelar' : 'Seguir después'}
        </button>
      </div>
      {historial && <HistorialEjercicio datos={datos} ejercicioId={historial.ejercicioId} unidad={historial.unidad} onCerrar={() => setHistorial(null)} />}
    </div>
  )
}

interface PropsEj {
  datos: DatosApp
  ep: EjercicioPlan
  est: EstadoEj
  regId: string
  onMarcar: (k: number) => void
  onSerie: (k: number, c: Partial<SerieRegistrada>) => void
  onEstado: (c: Partial<EstadoEj>) => void
  onAplicar: () => void
  onAgregar: () => void
  onQuitar: () => void
  onHistorial: () => void
  onNotaFija: (ejercicioId: string, texto: string) => void
}

function EjercicioEnCurso({ datos, ep, est, regId, onMarcar, onSerie, onEstado, onAplicar, onAgregar, onQuitar, onHistorial, onNotaFija }: PropsEj) {
  const e = ejercicio(ep.ejercicioId)
  const zs = zonaSemaforo(ep)
  const unidad = UNIDAD_CORTA[ep.unidad]
  const ultima = ultimaVez(datos, ep.ejercicioId, regId)
  const mejor = ep.cargable ? mejorMarca(datos, ep.ejercicioId, regId) : undefined
  const hoy = Math.max(0, ...est.series.map((s) => e1rmSerie(s, ep.rpeMax) ?? 0))
  const record = ep.cargable && mejor !== undefined && hoy > mejor + 1e-9
  const fija = datos.notasEjercicio[ep.ejercicioId] ?? ''
  const [editandoFija, setEditandoFija] = useState(false)
  const [textoFija, setTextoFija] = useState(fija)
  const color = !zs && est.dolor ? colorDurante(Number(est.dolorValor) || 0, est.paro) : zs ? colorDurante(Math.max(0, ...est.series.filter((s) => s.hecha).map((s) => s.dolor ?? 0)), est.paro) : null

  return (
    <fieldset className="subtarjeta ejercicio-en-curso">
      <legend>{e.nombre}</legend>
      <p className="tenue">
        Plan: {textoDosis(ep)} · {ep.descanso} · {textoRpe(ep)}
      </p>
      {ep.nota && <p className="nota-plan">{ep.nota}</p>}
      <div className="ultima-vez">
        {ultima ? (
          <>
            <span>
              <strong>La última vez</strong> ({fechaLarga(ultima.fecha)}): {textoSeries(ultima.series, unidad)}
            </span>
            {ultima.nota && <small>📝 {ultima.nota}</small>}
          </>
        ) : (
          <span className="tenue">Primera vez que registras este ejercicio.</span>
        )}
        {mejor !== undefined && <small>Mejor marca (1RM estimado): {kgTexto(mejor)}</small>}
        {record && <strong className="record">🏆 ¡Nueva mejor marca! ({kgTexto(hoy)})</strong>}
      </div>
      {editandoFija ? (
        <div className="fila-nota">
          <input
            aria-label={`Nota fija de ${e.nombre}`}
            maxLength={MAX_NOTA}
            value={textoFija}
            placeholder="Por ejemplo: asiento en 4, polea a la altura del pecho"
            onChange={(x) => setTextoFija(x.target.value)}
          />
          <button
            type="button"
            onClick={() => {
              onNotaFija(ep.ejercicioId, textoFija.trim())
              setEditandoFija(false)
            }}
          >
            Guardar
          </button>
        </div>
      ) : (
        <button type="button" className="enlace" onClick={() => setEditandoFija(true)}>
          {fija ? `📝 ${fija}` : '+ Nota fija (se muestra siempre)'}
        </button>
      )}
      <ol className="series-registro">
        {est.series.map((s, k) => (
          <li key={k} className={s.hecha ? 'hecha' : ''}>
            <span className="num">{ep.unidad === 'circuito' ? 'R' : ''}{k + 1}</span>
            {ep.cargable && (
              <label>
                <span className="sr">Carga de la serie {k + 1}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="0"
                  value={s.cargaKg ?? ''}
                  onChange={(x) => onSerie(k, { cargaKg: x.target.value === '' ? undefined : Number(x.target.value) })}
                />
                <small>kg</small>
              </label>
            )}
            <label>
              <span className="sr">
                {unidad} de la serie {k + 1}
              </span>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={Number.isFinite(s.valor) ? s.valor : ''}
                onChange={(x) => onSerie(k, { valor: Number(x.target.value) || 0 })}
              />
              <small>{unidad}</small>
            </label>
            <label>
              <span className="sr">RPE de la serie {k + 1}</span>
              <select value={s.rpe ?? ''} onChange={(x) => onSerie(k, { rpe: x.target.value === '' ? undefined : Number(x.target.value) })}>
                <option value="">RPE</option>
                {RPES.map((n) => (
                  <option key={n} value={n}>
                    {coma(n)}
                  </option>
                ))}
              </select>
            </label>
            {zs && (
              <label>
                <span className="sr">Dolor de la serie {k + 1} (0 a 10)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="10"
                  className={`dolor-${colorDurante(s.dolor ?? 0)}`}
                  value={s.dolor ?? 0}
                  onChange={(x) => onSerie(k, { dolor: Math.min(10, Math.max(0, Math.round(Number(x.target.value) || 0))) })}
                />
                <small>dolor</small>
              </label>
            )}
            <button
              type="button"
              className={`check ${s.hecha ? 'activo' : ''}`}
              aria-pressed={s.hecha}
              aria-label={s.hecha ? `Desmarcar serie ${k + 1}` : `Marcar serie ${k + 1} como hecha`}
              onClick={() => onMarcar(k)}
            >
              ✓
            </button>
          </li>
        ))}
      </ol>
      {est.sugerencia && (
        <div className="sugerencia" role="status">
          <span>{est.sugerencia.s.texto}</span>
          {est.sugerencia.s.tipo !== 'dolor' && (
            <button type="button" onClick={onAplicar}>
              Aplicar
            </button>
          )}
          <button type="button" className="cerrar" aria-label="Descartar sugerencia" onClick={() => onEstado({ sugerencia: null })}>
            ✕
          </button>
        </div>
      )}
      <div className="barra-ejercicio">
        <button type="button" onClick={onAgregar}>
          + Serie
        </button>
        {est.series.length > 1 && !est.series.at(-1)!.hecha && (
          <button type="button" onClick={onQuitar}>
            − Serie
          </button>
        )}
        <button type="button" onClick={onHistorial}>
          Historial
        </button>
      </div>
      <label>
        Nota de hoy
        <input maxLength={MAX_NOTA} value={est.nota} placeholder="Por ejemplo: me dolió el agarre" onChange={(x) => onEstado({ nota: x.target.value })} />
      </label>
      <div className="fila">
        {!zs && (
          <label>
            Dolor
            <select value={est.dolor} onChange={(x) => onEstado({ dolor: x.target.value as Zona | '' })}>
              <option value="">Sin dolor</option>
              {ZONAS.map((z) => (
                <option key={z} value={z}>
                  Dolor en {NOMBRE_ZONA[z]}
                </option>
              ))}
            </select>
          </label>
        )}
        {!zs && est.dolor && (
          <label>
            Dolor en {NOMBRE_ZONA[est.dolor]} (0–10)
            <input type="number" inputMode="numeric" min="0" max="10" value={est.dolorValor} onChange={(x) => onEstado({ dolorValor: x.target.value })} />
          </label>
        )}
      </div>
      {(zs || est.dolor) && (
        <>
          {zs && <p className="tenue">Anota en cada serie el dolor en {NOMBRE_ZONA[zs]} (0–10).</p>}
          <label className="opcion">
            <input type="checkbox" checked={est.paro} onChange={(x) => onEstado({ paro: x.target.checked })} />
            Tuve que parar por dolor
          </label>
          {color && TEXTO_COLOR[color] && <p className="aviso">{TEXTO_COLOR[color]}</p>}
          {!zs && <p className="tenue">{ESCALA_DOLOR}</p>}
        </>
      )}
    </fieldset>
  )
}
