import { BookOpen, Check, ChevronLeft, ChevronRight, History, Minus, Plus, StickyNote, Trophy, Video, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
  /** Temporizador de descanso, fijo abajo en la zona del pulgar (APP-12). */
  temporizador?: ReactNode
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

const RPES = [5, 6, 7, 8, 9, 10]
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

export function SesionEnCurso({ datos, plan, sesion, existente, onBorrador, onTerminar, onCerrar, onDescanso, onNotaFija, temporizador }: Props) {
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
  /** Ejercicio a la vista (el último paso es el cierre). Empieza en el primero con series pendientes. */
  const [paso, setPaso] = useState(() => {
    const i = ests.findIndex((x) => x.series.some((y) => !y.hecha))
    return i < 0 ? sesion.ejercicios.length : i
  })
  /** Serie abierta para editar en cada ejercicio (si no, la primera pendiente). */
  const [abiertas, setAbiertas] = useState<Record<number, number | undefined>>({})
  const cuerpo = useRef<HTMLDivElement>(null)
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
    setAbiertas((a) => ({ ...a, [i]: undefined }))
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

  const n = sesion.ejercicios.length
  const pendiente = (i: number) => ests[i].series.findIndex((x) => !x.hecha)
  const serieActual = (i: number) => abiertas[i] ?? pendiente(i)
  const ejHecho = (i: number) => ests[i].series.length > 0 && ests[i].series.every((x) => x.hecha)

  function ir(p: number) {
    setPaso(Math.max(0, Math.min(n, p)))
    cuerpo.current?.closest('.pantalla-sesion')?.scrollTo({ top: 0 })
  }

  /** Botón grande de la zona del pulgar: marca la serie abierta o pasa al siguiente ejercicio. */
  const kActual = paso < n ? serieActual(paso) : -1
  const serieAbierta = kActual >= 0 ? ests[paso].series[kActual] : undefined
  const principal =
    paso >= n ? null : serieAbierta && !serieAbierta.hecha ? `Serie ${kActual + 1} hecha` : serieAbierta ? 'Listo' : paso < n - 1 ? 'Siguiente ejercicio' : 'Ir al cierre'

  function accionPrincipal() {
    if (serieAbierta && !serieAbierta.hecha) marcar(paso, kActual)
    else if (serieAbierta) setAbiertas((a) => ({ ...a, [paso]: undefined }))
    else ir(paso + 1)
  }

  return (
    <div className="registro">
      <div className="sesion-barra">
        <div className="fila-barra">
          <button type="button" className="icono-boton fantasma" aria-label={editandoTerminada ? 'Cancelar' : 'Salir (lo hecho queda guardado)'} onClick={onCerrar}>
            <X aria-hidden="true" />
          </button>
          <div className="titulos">
            <h3>{editandoTerminada ? `Editar · ${sesion.titulo}` : sesion.titulo}</h3>
            <span className="tenue">
              {paso < n ? `Ejercicio ${paso + 1} de ${n}` : 'Cierre'} · {hechas}/{planSeries} series
            </span>
          </div>
        </div>
        <ol className="segmentos" aria-label="Ejercicios de la sesión">
          {sesion.ejercicios.map((ep, i) => (
            <li key={`${ep.espacio}-${ep.ejercicioId}`} className={i === paso ? 'actual' : ejHecho(i) ? 'hecho' : ''}>
              <button
                type="button"
                aria-label={`Ir a ${ejercicio(ep.ejercicioId).nombre}${ejHecho(i) ? ' (hecho)' : ''}`}
                aria-current={i === paso ? 'step' : undefined}
                onClick={() => ir(i)}
              />
            </li>
          ))}
          <li className={paso === n ? 'actual' : ''}>
            <button type="button" aria-label="Ir al cierre" aria-current={paso === n ? 'step' : undefined} onClick={() => ir(n)} />
          </li>
        </ol>
      </div>
      <div className="cuerpo-sesion" ref={cuerpo}>
        {paso === 0 && hechas === 0 && (
          <p className="tenue">
            Toca «Serie hecha» al terminar: arranca el descanso. Corrige carga, repeticiones y RPE si hiciste otra cosa (RPE 10 = al máximo, 8 = te
            quedaban 2).{editandoTerminada ? '' : ' Todo se guarda solo.'}
          </p>
        )}
        {sesion.ejercicios.map((ep, i) => (
          <EjercicioEnCurso
            key={`${ep.espacio}-${ep.ejercicioId}`}
            hidden={i !== paso}
            datos={datos}
            ep={ep}
            est={ests[i]}
            regId={regId}
            abierta={serieActual(i)}
            onAbrir={(k) => setAbiertas((a) => ({ ...a, [i]: k }))}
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
        <section className="cierre" hidden={paso !== n} aria-label="Cierre de la sesión">
          <h3 className="ej-nombre">Cierre</h3>
          <p className="resumen-cierre">
            {hechas} de {planSeries} series · sesión {COMPLETADA[reg.completada]}
          </p>
          <p className="tenue">Las series que no marques cuentan como no hechas.</p>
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
              rows={3}
              value={notas}
              onChange={(e) => {
                tocado.current = true
                setNotas(e.target.value)
              }}
            />
          </label>
          <div className="acciones columna">
            <button type="button" className="primario boton-grande" onClick={() => onTerminar(reg)}>
              {editandoTerminada ? 'Guardar cambios' : 'Terminar sesión'}
            </button>
            <button type="button" onClick={onCerrar}>
              {editandoTerminada ? 'Cancelar' : 'Seguir después'}
            </button>
          </div>
        </section>
      </div>
      <div className="pie-sesion">
        {temporizador}
        {principal && (
          <div className="navegar">
            <button type="button" aria-label="Ejercicio anterior" disabled={paso === 0} onClick={() => ir(paso - 1)}>
              <ChevronLeft aria-hidden="true" />
            </button>
            <button type="button" className="primario boton-serie" onClick={accionPrincipal}>
              {principal.startsWith('Serie') && <Check className="icono" aria-hidden="true" />}
              {principal}
            </button>
            <button type="button" aria-label="Ejercicio siguiente" onClick={() => ir(paso + 1)}>
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      {historial && <HistorialEjercicio datos={datos} ejercicioId={historial.ejercicioId} unidad={historial.unidad} onCerrar={() => setHistorial(null)} />}
    </div>
  )
}

/** Número con botones − / + grandes (APP-12): se usa sin abrir el teclado, pero el número también se puede escribir. */
function Paso({
  rotulo,
  etiqueta,
  valor,
  paso,
  min = 0,
  max,
  decimal,
  chico,
  className,
  onCambio,
}: {
  rotulo: string
  etiqueta: string
  valor: number | undefined
  paso: number
  min?: number
  max?: number
  decimal?: boolean
  chico?: boolean
  className?: string
  onCambio: (v: number | undefined, desdeTexto?: string) => void
}) {
  const limitar = (v: number) => Math.min(max ?? Infinity, Math.max(min, Math.round(v * 100) / 100))
  return (
    <div className="paso">
      <span className="rotulo" aria-hidden="true">
        {rotulo}
      </span>
      <span className={`control${chico ? ' chico' : ''}`}>
        <button type="button" aria-label={`Restar ${String(paso).replace('.', ',')} a ${etiqueta}`} onClick={() => onCambio(limitar((valor ?? 0) - paso))}>
          <Minus aria-hidden="true" />
        </button>
        <input
          aria-label={etiqueta}
          type="number"
          inputMode={decimal ? 'decimal' : 'numeric'}
          step={decimal ? '0.5' : '1'}
          min={min}
          max={max}
          className={className}
          value={valor ?? ''}
          onChange={(x) => onCambio(x.target.value === '' ? undefined : Number(x.target.value), x.target.value)}
        />
        <button type="button" aria-label={`Sumar ${String(paso).replace('.', ',')} a ${etiqueta}`} onClick={() => onCambio(limitar((valor ?? 0) + paso))}>
          <Plus aria-hidden="true" />
        </button>
      </span>
    </div>
  )
}

interface PropsEj {
  hidden: boolean
  datos: DatosApp
  ep: EjercicioPlan
  est: EstadoEj
  regId: string
  /** Serie abierta para editar (−1: ninguna). */
  abierta: number
  onAbrir: (k: number) => void
  onMarcar: (k: number) => void
  onSerie: (k: number, c: Partial<SerieRegistrada>) => void
  onEstado: (c: Partial<EstadoEj>) => void
  onAplicar: () => void
  onAgregar: () => void
  onQuitar: () => void
  onHistorial: () => void
  onNotaFija: (ejercicioId: string, texto: string) => void
}

function EjercicioEnCurso(props: PropsEj) {
  const { hidden, datos, ep, est, regId, abierta, onAbrir, onMarcar, onSerie, onEstado, onAplicar, onAgregar, onQuitar, onHistorial, onNotaFija } = props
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
  const [tecnica, setTecnica] = useState(false)
  const color = !zs && est.dolor ? colorDurante(Number(est.dolorValor) || 0, est.paro) : zs ? colorDurante(Math.max(0, ...est.series.filter((s) => s.hecha).map((s) => s.dolor ?? 0)), est.paro) : null
  const video = datos.videos[e.id] ?? e.video
  const pasoCarga = ep.pieza === 'barra' ? 2.5 : 1
  const pasoValor = ep.unidad === 'metros' ? 10 : ep.unidad.startsWith('segundos') || ep.unidad === 'intervalos' || ep.unidad === 'circuito' ? 5 : 1
  const prefijo = ep.unidad === 'circuito' ? 'R' : ''

  const resumen = (s: SerieRegistrada) =>
    `${s.cargaKg !== undefined && ep.cargable ? `${coma(s.cargaKg)} kg × ` : ''}${Number.isFinite(s.valor) ? s.valor : '—'} ${unidad}`

  return (
    <fieldset className="subtarjeta ejercicio-en-curso" hidden={hidden}>
      <legend className="ej-nombre">{e.nombre}</legend>
      <p className="objetivo">
        {textoDosis(ep)} · descanso {ep.descanso} · {textoRpe(ep)}
      </p>
      {ep.nota && <p className="nota-plan">{ep.nota}</p>}
      <div className="accesos">
        <a className="boton" href={video ?? e.busquedaVideo} target="_blank" rel="noreferrer" aria-label={video ? 'Ver vídeo' : 'Buscar vídeo'}>
          <Video className="icono" aria-hidden="true" /> Vídeo
        </a>
        <button type="button" aria-expanded={tecnica} onClick={() => setTecnica(!tecnica)}>
          <BookOpen className="icono" aria-hidden="true" /> Técnica
        </button>
        <button type="button" onClick={onHistorial}>
          <History className="icono" aria-hidden="true" /> Historial
        </button>
      </div>
      {tecnica && (
        <div className="tecnica">
          <p>{e.descripcion}</p>
          <p className="tenue">
            <strong>Para la bici:</strong> {e.utilidadMtb}
          </p>
        </div>
      )}
      <div className="ultima-vez">
        {ultima ? (
          <>
            <span>
              <strong>La última vez</strong> ({fechaLarga(ultima.fecha)}): {textoSeries(ultima.series, unidad)}
            </span>
            {ultima.nota && <small>Nota: {ultima.nota}</small>}
          </>
        ) : (
          <span className="tenue">Primera vez que registras este ejercicio.</span>
        )}
        {mejor !== undefined && <small>Mejor marca (1RM estimado): {kgTexto(mejor)}</small>}
        {record && (
          <strong className="record">
            <Trophy className="icono" aria-hidden="true" /> ¡Nueva mejor marca! ({kgTexto(hoy)})
          </strong>
        )}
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
          <StickyNote className="icono" aria-hidden="true" />
          {fija ? fija : 'Nota fija (se muestra siempre)'}
        </button>
      )}
      <ol className="series-registro">
        {est.series.map((s, k) => {
          const abiertaAqui = k === abierta
          return (
            <li key={k} className={[s.hecha ? 'hecha' : '', abiertaAqui ? 'actual' : ''].filter(Boolean).join(' ')}>
              <span className="num">
                {prefijo}
                {k + 1}
              </span>
              {abiertaAqui ? (
                <div className="editor-serie">
                  {ep.cargable && (
                    <Paso
                      rotulo="Carga (kg)"
                      etiqueta={`Carga de la serie ${k + 1}`}
                      valor={s.cargaKg}
                      paso={pasoCarga}
                      decimal
                      onCambio={(v) => onSerie(k, { cargaKg: v })}
                    />
                  )}
                  <Paso
                    rotulo={unidad}
                    etiqueta={`${unidad} de la serie ${k + 1}`}
                    valor={Number.isFinite(s.valor) ? s.valor : undefined}
                    paso={pasoValor}
                    onCambio={(v) => onSerie(k, { valor: Number(v) || 0 })}
                  />
                  <div className="paso">
                    <span className="rotulo" id={`rpe-${regId}-${ep.espacio}-${k}`}>
                      RPE{s.rpe !== undefined && !Number.isInteger(s.rpe) ? ` ${coma(s.rpe)}` : ''}
                    </span>
                    <div className="rpe-chips" role="group" aria-labelledby={`rpe-${regId}-${ep.espacio}-${k}`}>
                      {RPES.map((r) => {
                        const on = s.rpe !== undefined && Math.floor(s.rpe) === r
                        return (
                          <button
                            key={r}
                            type="button"
                            className={on ? 'chip activo' : 'chip'}
                            aria-pressed={on}
                            aria-label={`RPE ${r} en la serie ${k + 1}`}
                            onClick={() => onSerie(k, { rpe: on ? undefined : r })}
                          >
                            {r}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  {zs && (
                    <Paso
                      rotulo={`Dolor en ${NOMBRE_ZONA[zs]} (0–10)`}
                      etiqueta={`Dolor de la serie ${k + 1} (0 a 10)`}
                      valor={s.dolor ?? 0}
                      paso={1}
                      max={10}
                      chico
                      className={`dolor-${colorDurante(s.dolor ?? 0)}`}
                      onCambio={(v) => onSerie(k, { dolor: Math.min(10, Math.max(0, Math.round(Number(v) || 0))) })}
                    />
                  )}
                </div>
              ) : (
                <button type="button" className="resumen-serie" aria-label={`Editar serie ${k + 1}: ${resumen(s)}`} onClick={() => onAbrir(k)}>
                  {resumen(s)}
                  {s.rpe !== undefined && <span className="rpe-mini">RPE {coma(s.rpe)}</span>}
                  {zs && s.hecha && <span className="rpe-mini">dolor {s.dolor ?? 0}</span>}
                </button>
              )}
              <button
                type="button"
                className={`check ${s.hecha ? 'activo' : ''}`}
                aria-pressed={s.hecha}
                aria-label={s.hecha ? `Desmarcar serie ${k + 1}` : `Marcar serie ${k + 1} como hecha`}
                onClick={() => onMarcar(k)}
              >
                <Check aria-hidden="true" strokeWidth={3} />
              </button>
            </li>
          )
        })}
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
            <X aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="barra-ejercicio">
        <button type="button" onClick={onAgregar}>
          <Plus className="icono" aria-hidden="true" /> Serie
        </button>
        {est.series.length > 1 && !est.series.at(-1)!.hecha && (
          <button type="button" onClick={onQuitar}>
            <Minus className="icono" aria-hidden="true" /> Serie
          </button>
        )}
      </div>
      {color && TEXTO_COLOR[color] && <p className="aviso">{TEXTO_COLOR[color]}</p>}
      <details className="otros-ejercicio" open={!!(est.dolor || est.nota || est.paro) || undefined}>
        <summary>{zs ? 'Dolor y nota de hoy' : est.dolor ? `Dolor en ${NOMBRE_ZONA[est.dolor]} · nota de hoy` : '¿Dolor? · Nota de hoy'}</summary>
        <div>
          <label>
            Nota de hoy
            <input maxLength={MAX_NOTA} value={est.nota} placeholder="Por ejemplo: me dolió el agarre" onChange={(x) => onEstado({ nota: x.target.value })} />
          </label>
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
          {(zs || est.dolor) && (
            <>
              {zs && <p className="tenue">Anota en cada serie el dolor en {NOMBRE_ZONA[zs]} (0–10).</p>}
              <label className="opcion">
                <input type="checkbox" checked={est.paro} onChange={(x) => onEstado({ paro: x.target.checked })} />
                Tuve que parar por dolor
              </label>
              {!zs && <p className="tenue">{ESCALA_DOLOR}</p>}
            </>
          )}
        </div>
      </details>
    </fieldset>
  )
}
