import { useState } from 'react'
import { NOMBRE_DIA, NOMBRE_ZONA, type BloqueExtra, type DatosApp, type EjercicioPlan, type PlanSemanal, type RegistroSesion, type SesionPlan } from '../domain/types'
import { ejercicio, ETIQUETAS } from '../motor/biblioteca'
import { textoDosis, textoRpe } from '../motor/dosis'
import { CATALOGO, conPieza } from '../motor/equipo'
import { textoAproximacion } from '../motor/extras'
import { desdeIso, fechaDeDia, lunesDe } from '../motor/fechas'
import { iniciar, segundosDescanso, formatoReloj, type EstadoTemporizador } from '../motor/descanso'
import {
  agregarEjercicio,
  alternarFijado,
  cambiarEnSemana,
  esAgregado,
  estaFijado,
  quitadosDeSesion,
  quitarEjercicio,
  reiniciarSemana,
  restaurarEjercicio,
  totalCambios,
} from '../motor/edicion'
import { entradaMotor, ErrorPlan, generarPlan, lesionesDe, regenerarPlan } from '../motor/generar'
import { adherencia, guardarBorrador, registrosDePlan, siguienteSemana, terminarPendientes, terminarSesion, textoDolor } from '../motor/progresion'
import { alternativasElegibles } from '../motor/seleccion'
import { textoParaIA } from '../motor/textoIA'
import { AgregarEjercicio } from './AgregarEjercicio'
import { prepararAviso } from './aviso'
import { HistorialEjercicio } from './HistorialEjercicio'
import { SesionEnCurso } from './SesionEnCurso'
import { SeguimientoLesiones } from './SeguimientoLesiones'
import { Temporizador } from './Temporizador'

interface Props {
  datos: DatosApp
  onCambio: (d: DatosApp) => void
  irAPerfil: () => void
}

const TIPO: Record<PlanSemanal['tipo'], string> = {
  carga: 'Semana de carga',
  descarga: 'Semana de descarga',
  carrera: 'Semana de carrera',
  repetida: 'Semana repetida',
}

const fechaCorta = (s: string) => desdeIso(s).toLocaleDateString('es', { day: 'numeric', month: 'short' })

async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    return false
  }
}

export function PlanVista({ datos, onCambio, irAPerfil }: Props) {
  const plan = datos.planes.at(-1)
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [registrando, setRegistrando] = useState<string | null>(null)
  const [textoIA, setTextoIA] = useState<string | null>(null)
  const [temporizador, setTemporizador] = useState<EstadoTemporizador | null>(null)
  const [reiniciando, setReiniciando] = useState(false)
  const [borrarCambios, setBorrarCambios] = useState(false)

  function intentar(f: () => void) {
    try {
      f()
    } catch (e) {
      setMensaje({ tipo: 'error', texto: e instanceof ErrorPlan || e instanceof Error ? e.message : 'No se pudo generar el plan.' })
    }
  }

  function reemplazarPlan(p: PlanSemanal) {
    onCambio({ ...datos, planes: [...datos.planes.slice(0, -1), p] })
  }

  /** Aplica un cambio a mano y muestra el mensaje. */
  function editar(f: () => DatosApp, texto: string) {
    intentar(() => {
      onCambio(f())
      setMensaje({ tipo: 'ok', texto })
    })
  }

  if (!plan) {
    let falta: string | null = null
    try {
      entradaMotor(datos)
    } catch (e) {
      falta = (e as Error).message
    }
    return (
      <section className="tarjeta">
        <h2>Tu plan semanal</h2>
        {falta ? (
          <>
            <p>{falta}</p>
            <button type="button" className="primario" onClick={irAPerfil}>
              Completar perfil
            </button>
          </>
        ) : (
          <>
            <p>Arma el plan de esta semana con tu perfil, tus días en bici y tus lesiones.</p>
            <button
              type="button"
              className="primario"
              onClick={() =>
                intentar(() => onCambio({ ...datos, planes: [generarPlan(datos, { semanaInicio: lunesDe(new Date()) })] }))
              }
            >
              Generar mi plan
            </button>
          </>
        )}
        {mensaje && <p className={`mensaje ${mensaje.tipo}`}>{mensaje.texto}</p>}
      </section>
    )
  }

  const regs = registrosDePlan(datos, plan)
  const adh = adherencia(plan, regs)

  function guardar(r: RegistroSesion) {
    const nuevos = terminarSesion(datos, plan!, r)
    onCambio(nuevos)
    setRegistrando(null)
    const guardado = nuevos.registros.at(-1)!
    const zonas = [...new Set(guardado.ejercicios.map((e) => e.dolor).filter(Boolean))]
    setMensaje({ tipo: 'ok', texto: zonas.length ? zonas.map((z) => textoDolor(z!)).join(' ') : 'Sesión registrada.' })
  }

  function siguiente() {
    const pct = Math.round(adh * 100)
    const enCurso = regs.filter((r) => r.enCurso).length
    const extra = enCurso ? ` ${enCurso === 1 ? 'Hay 1 sesión en curso: se termina' : `Hay ${enCurso} sesiones en curso: se terminan`} con las series marcadas.` : ''
    if (!confirm(`Registraste el ${pct} % de las sesiones.${extra} ¿Cerrar la semana y generar la siguiente?`)) return
    intentar(() => {
      // Reglas v3 §3.2: las sesiones en curso se terminan (las series sin marcar cuentan como no hechas).
      const base = terminarPendientes(datos, plan!)
      const { plan: nuevo, lesiones } = siguienteSemana(base)
      onCambio({ ...base, salud: { ...base.salud, lesiones }, planes: [...base.planes.slice(0, -1), { ...plan!, cerrada: true }, nuevo] })
      setRegistrando(null)
      setMensaje({ tipo: 'ok', texto: `Semana ${nuevo.numeroSemana} generada.` })
      window.scrollTo({ top: 0 })
    })
  }

  function reiniciar() {
    intentar(() => {
      onCambio(reiniciarSemana(datos, { borrarCambios }))
      setReiniciando(false)
      setBorrarCambios(false)
      setRegistrando(null)
      setMensaje({ tipo: 'ok', texto: 'Semana reiniciada desde cero.' })
      window.scrollTo({ top: 0 })
    })
  }

  function descanso(etiqueta: string, seg: number) {
    void prepararAviso()
    setTemporizador(iniciar(etiqueta, seg, Date.now()))
  }

  function regenerar() {
    if (!confirm('¿Rehacer el plan de esta semana con tu perfil actual? Se mantienen los ejercicios principales que sigan siendo aptos.')) return
    intentar(() => {
      reemplazarPlan(regenerarPlan(datos, plan!))
      setMensaje({ tipo: 'ok', texto: 'Plan actualizado.' })
    })
  }

  async function copiarIA() {
    const t = textoParaIA(datos, plan!)
    if (await copiar(t)) {
      setTextoIA(null)
      setMensaje({ tipo: 'ok', texto: 'Texto copiado. Pégalo en el chat de IA que prefieras.' })
    } else {
      setTextoIA(t)
    }
  }

  return (
    <>
      <SeguimientoLesiones datos={datos} onCambio={onCambio} />
      <section className="tarjeta">
        <h2>
          Semana {plan.numeroSemana} · {fechaCorta(plan.semanaInicio)}
        </h2>
        <p className="tenue">
          {TIPO[plan.tipo]} · {regs.length}/{plan.sesiones.length} sesiones registradas
        </p>
        {plan.avisos.length > 0 && (
          <ul className="avisos">
            {plan.avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        )}
        <div className="acciones columna">
          <button type="button" className="primario" onClick={siguiente} disabled={regs.length === 0}>
            Cerrar semana y generar la siguiente
          </button>
          <button type="button" onClick={copiarIA}>
            Copiar para revisar con IA
          </button>
          <button type="button" onClick={regenerar}>
            Rehacer esta semana con mi perfil actual
          </button>
          {!reiniciando && (
            <button type="button" className="peligro" onClick={() => setReiniciando(true)}>
              Reiniciar esta semana desde cero
            </button>
          )}
        </div>
        {reiniciando && (
          <div className="confirmar" role="alertdialog" aria-label="Confirmar reinicio">
            <p>
              <strong>¿Reiniciar la semana {plan.numeroSemana}?</strong> Se vuelve a generar desde cero
              {regs.length > 0 ? ` y se borran los ${regs.length} registros de esta semana` : ''}. Las semanas cerradas y su
              historial no se tocan.
            </p>
            {totalCambios(datos) > 0 && (
              <label className="opcion">
                <input type="checkbox" checked={borrarCambios} onChange={(e) => setBorrarCambios(e.target.checked)} />
                También olvidar mis cambios a mano ({totalCambios(datos)}: fijados, quitados y agregados)
              </label>
            )}
            <div className="acciones">
              <button type="button" className="peligro" onClick={reiniciar}>
                Sí, reiniciar
              </button>
              <button type="button" onClick={() => setReiniciando(false)}>
                Cancelar
              </button>
            </div>
          </div>
        )}
        {regs.length === 0 && <p className="tenue">Registra al menos una sesión para poder pasar a la semana siguiente.</p>}
        {textoIA && (
          <label className="formulario">
            No se pudo copiar automáticamente. Mantén presionado el texto y elige «Copiar».
            <textarea readOnly rows={10} value={textoIA} onFocus={(e) => e.target.select()} />
          </label>
        )}
        {mensaje && (
          <p role={mensaje.tipo === 'error' ? 'alert' : 'status'} className={`mensaje ${mensaje.tipo}`}>
            {mensaje.texto}
          </p>
        )}
      </section>

      {plan.sesiones.map((s) => (
        <Sesion
          key={s.id}
          datos={datos}
          plan={plan}
          sesion={s}
          registro={regs.find((r) => r.sesionId === s.id)}
          registrando={registrando === s.id}
          onRegistrar={() => setRegistrando(s.id)}
          onCancelar={() => setRegistrando(null)}
          onGuardar={guardar}
          onBorrador={(r) => onCambio(guardarBorrador(datos, r))}
          onNotaFija={(id, texto) => {
            const notas = { ...datos.notasEjercicio }
            if (texto) notas[id] = texto
            else delete notas[id]
            onCambio({ ...datos, notasEjercicio: notas })
          }}
          onCambiarEjercicio={(espacio, id) => intentar(() => onCambio(cambiarEnSemana(datos, s.id, espacio, id)))}
          onVideo={(id, url) => onCambio({ ...datos, videos: { ...datos.videos, [id]: url } })}
          onDescanso={descanso}
          onFijar={(espacio, nombre) =>
            editar(
              () => alternarFijado(datos, s.id, espacio),
              estaFijado(datos, s, espacio) ? `${nombre} vuelve a rotar normalmente.` : `${nombre} queda fijado en las próximas semanas.`,
            )
          }
          onQuitar={(espacio, nombre) =>
            confirm(`¿Quitar ${nombre} de esta sesión? No volverá las semanas siguientes hasta que lo restaures.`) &&
            editar(() => quitarEjercicio(datos, s.id, espacio), `Quitaste ${nombre}.`)
          }
          onRestaurar={(espacio, nombre) => editar(() => restaurarEjercicio(datos, s.id, espacio), `${nombre} vuelve a la sesión.`)}
          onAgregar={(id, nombre) => editar(() => agregarEjercicio(datos, s.id, id), `Agregaste ${nombre}. Se mantiene y progresa las próximas semanas.`)}
        />
      ))}

      {temporizador && (
        <Temporizador
          estado={temporizador}
          onCambio={setTemporizador}
          onCerrar={() => setTemporizador(null)}
          ajustes={datos.temporizador}
          onAjustes={(t) => onCambio({ ...datos, temporizador: t })}
        />
      )}
    </>
  )
}

interface PropsSesion {
  datos: DatosApp
  plan: PlanSemanal
  sesion: SesionPlan
  registro?: RegistroSesion
  registrando: boolean
  onRegistrar: () => void
  onCancelar: () => void
  onGuardar: (r: RegistroSesion) => void
  onBorrador: (r: RegistroSesion) => void
  onNotaFija: (id: string, texto: string) => void
  onCambiarEjercicio: (espacio: number, id: string) => void
  onVideo: (id: string, url: string) => void
  onDescanso: (etiqueta: string, seg: number) => void
  onFijar: (espacio: number, nombre: string) => void
  onQuitar: (espacio: number, nombre: string) => void
  onRestaurar: (espacio: number, nombre: string) => void
  onAgregar: (id: string, nombre: string) => void
}

const COMPLETADA = { si: 'completa', parcial: 'en parte', no: 'no hecha' }

function Sesion(props: PropsSesion) {
  const { datos, plan, sesion, registro, registrando, onRegistrar, onCancelar, onGuardar, onCambiarEjercicio, onVideo } = props
  const [editando, setEditando] = useState(false)
  const quitados = quitadosDeSesion(datos, sesion)
  return (
    <section className={`tarjeta sesion clase-${sesion.clase.toLowerCase()}`}>
      <header className="cabecera-sesion">
        <div>
          <h2>
            {NOMBRE_DIA[sesion.dia]} <span className="tenue">{fechaCorta(fechaDeDia(plan.semanaInicio, sesion.dia))}</span>
          </h2>
          <p className="titulo-sesion">
            {sesion.titulo}
            {sesion.minutos && <span className="tenue"> · {sesion.minutos} min</span>}
          </p>
        </div>
        <span className="insignia">{sesion.clase === 'DURA' ? 'Exigente' : sesion.clase === 'MEDIA' ? 'Media' : 'Suave'}</span>
      </header>
      {sesion.nota && <p className="aviso">{sesion.nota}</p>}
      {sesion.avisos.map((a) => (
        <p key={a} className="aviso">
          {a}
        </p>
      ))}
      {registrando ? (
        <SesionEnCurso
          datos={datos}
          plan={plan}
          sesion={sesion}
          existente={registro}
          onBorrador={props.onBorrador}
          onTerminar={onGuardar}
          onCerrar={onCancelar}
          onDescanso={props.onDescanso}
          onNotaFija={props.onNotaFija}
        />
      ) : (
        <>
          {sesion.calentamiento && <Extra titulo="Calentamiento" bloque={sesion.calentamiento} sesion={sesion} />}
          <ol className="ejercicios">
            {sesion.ejercicios.map((ep) => (
              <Ejercicio
                key={`${ep.espacio}-${ep.ejercicioId}`}
                datos={datos}
                sesion={sesion}
                ep={ep}
                editando={editando}
                onCambiar={onCambiarEjercicio}
                onVideo={onVideo}
                onDescanso={props.onDescanso}
                onFijar={props.onFijar}
                onQuitar={props.onQuitar}
              />
            ))}
          </ol>
          {sesion.vueltaCalma && <Extra titulo="Vuelta a la calma" bloque={sesion.vueltaCalma} sesion={sesion} />}
          {sesion.ejercicios.length === 0 && <p className="tenue">Esta sesión no tiene ejercicios. Agrega alguno o restaura un quitado.</p>}
          {editando && (
            <div className="edicion">
              {quitados.length > 0 && (
                <div className="subtarjeta">
                  <p className="tenue">Quitados de esta sesión (no vuelven hasta que los restaures):</p>
                  <ul className="lista-simple">
                    {quitados.map((q) => {
                      const nombre = ejercicio(q.ejercicioId).nombre
                      return (
                        <li key={q.espacio}>
                          <span>{nombre}</span>
                          <button type="button" onClick={() => props.onRestaurar(q.espacio, nombre)}>
                            Restaurar
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
              <AgregarEjercicio datos={datos} sesion={sesion} onAgregar={props.onAgregar} />
            </div>
          )}
          <div className="acciones">
            <button type="button" className={registro && !registro.enCurso ? '' : 'primario'} onClick={onRegistrar}>
              {!registro ? '▶ Empezar sesión' : registro.enCurso ? '▶ Continuar sesión (en curso)' : `✓ Registrada (${COMPLETADA[registro.completada]}) · Editar`}
            </button>
            <button type="button" aria-pressed={editando} onClick={() => setEditando(!editando)}>
              {editando ? 'Listo' : 'Editar sesión'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

/** Calentamiento o vuelta a la calma (reglas v2 §7): se lee, no se registra. */
function Extra({ titulo, bloque, sesion }: { titulo: string; bloque: BloqueExtra; sesion: SesionPlan }) {
  const principal = bloque.aproximacion ? sesion.ejercicios.find((e) => e.bloque === 'principal' && e.cargable && e.cargaKg) : undefined
  return (
    <details className="extra">
      <summary>
        {titulo} <span className="tenue">· {bloque.minutos} min</span>
      </summary>
      <ul className="lista-extra">
        {bloque.items.map((it) => (
          <li key={it.texto}>{it.texto}</li>
        ))}
        {principal && (
          <li>
            {ejercicio(principal.ejercicioId).nombre}: {textoAproximacion(principal.cargaKg!, principal.pieza === 'barra' ? 2.5 : 1)}
          </li>
        )}
      </ul>
    </details>
  )
}

interface PropsEjercicio {
  datos: DatosApp
  sesion: SesionPlan
  ep: EjercicioPlan
  editando: boolean
  onCambiar: (espacio: number, id: string) => void
  onVideo: (id: string, url: string) => void
  onDescanso: (etiqueta: string, seg: number) => void
  onFijar: (espacio: number, nombre: string) => void
  onQuitar: (espacio: number, nombre: string) => void
}

function Ejercicio({ datos, sesion, ep, editando, onCambiar, onVideo, onDescanso, onFijar, onQuitar }: PropsEjercicio) {
  const e = ejercicio(ep.ejercicioId)
  const fijado = estaFijado(datos, sesion, ep.espacio)
  const agregado = esAgregado(datos, sesion, ep.espacio)
  const seg = segundosDescanso(ep.descanso)
  const video = datos.videos[e.id] ?? e.video
  const [historial, setHistorial] = useState(false)
  let alternativas: ReturnType<typeof alternativasElegibles> = []
  const readapt = !!ep.readaptacion
  if (!readapt) try {
    const { perfil, kit } = entradaMotor(datos)
    alternativas = alternativasElegibles(
      e.id,
      { kit, nivel: perfil.nivel, lesiones: lesionesDe(datos) },
      new Set(sesion.ejercicios.map((x) => x.ejercicioId)),
    )
  } catch {
    /* perfil incompleto: sin alternativas */
  }

  function guardarVideo() {
    const url = prompt('Pega el enlace del vídeo que quieres usar para este ejercicio:', video ?? '')
    if (url === null) return
    const limpio = url.trim()
    if (limpio && !/^https?:\/\//.test(limpio)) {
      alert('El enlace debe empezar con http:// o https://')
      return
    }
    onVideo(e.id, limpio)
  }

  return (
    <li className="ejercicio">
      <details>
        <summary>
          <span className="nombre">
            {e.nombre}
            {fijado && <span className="marca"> · 📌 Fijado</span>}
            {agregado && <span className="marca"> · Agregado</span>}
          </span>
          <span className="dosis">
            {textoDosis(ep)}
            {ep.pieza && ep.cargaKg ? ` ${conPieza(ep.pieza)}` : ''} · {ep.descanso} · {textoRpe(ep)}
          </span>
          {ep.nota && <span className="nota">{ep.nota}</span>}
        </summary>
        <div className="detalle">
          {ep.avisos.map((a) => (
            <p key={a} className="aviso">
              {a}
            </p>
          ))}
          <p>{e.descripcion}</p>
          <p className="mtb">
            <strong>Para la bici:</strong> {e.utilidadMtb}
          </p>
          <p className="tenue">
            {ep.bloque === 'circuito' ? 'Circuito' : ep.bloque === 'readaptacion' ? 'Readaptación' : ETIQUETAS.bloques[ep.bloque]}{' '}
            · Equipo: {e.equipoReq.length ? e.equipoReq.map((g) => g.map((p) => CATALOGO[p]?.nombre ?? p).join(' o ')).join(' + ') : 'ninguno'}
            {e.carga?.opcional ? ` · Carga opcional: ${e.carga.piezas.map((p) => CATALOGO[p]?.nombre ?? p).join(' o ')}` : ''}
          </p>
          <div className="acciones">
            {video ? (
              <a className="boton" href={video} target="_blank" rel="noreferrer">
                Ver vídeo
              </a>
            ) : (
              <a className="boton" href={e.busquedaVideo} target="_blank" rel="noreferrer">
                Buscar vídeo
              </a>
            )}
            <button type="button" onClick={guardarVideo}>
              {video ? 'Cambiar vídeo' : 'Guardar enlace de vídeo'}
            </button>
            <button type="button" onClick={() => setHistorial(true)}>
              Historial
            </button>
          </div>
          {datos.notasEjercicio[e.id] && <p className="nota-fija">📝 {datos.notasEjercicio[e.id]}</p>}
          {alternativas.length > 0 && (
            <div className="alternativas">
              <p className="tenue">Alternativas aptas para ti:</p>
              <ul>
                {alternativas.map((a) => {
                  const motivo = e.alternativas.find((x) => x.id === a.id)!
                  return (
                    <li key={a.id}>
                      <span>
                        {a.nombre}{' '}
                        <small className="tenue">
                          ({ETIQUETAS.motivosAlternativa[motivo.motivo]}
                          {motivo.zona ? `: ${NOMBRE_ZONA[motivo.zona]}` : ''})
                        </small>
                      </span>
                      <button
                        type="button"
                        onClick={() => confirm(`¿Cambiar ${e.nombre} por ${a.nombre} en esta sesión?`) && onCambiar(ep.espacio, a.id)}
                      >
                        Usar
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      </details>
      {historial && <HistorialEjercicio datos={datos} ejercicioId={e.id} unidad={ep.unidad} onCerrar={() => setHistorial(false)} />}
      {(seg || editando) && (
        <div className="barra-ejercicio">
          {seg && (
            <button type="button" className="descanso" onClick={() => onDescanso(e.nombre, seg)} aria-label={`Iniciar descanso de ${formatoReloj(seg)}`}>
              ⏱ Descanso {formatoReloj(seg)}
            </button>
          )}
          {editando && !agregado && !readapt && (
            <button type="button" aria-pressed={fijado} onClick={() => onFijar(ep.espacio, e.nombre)}>
              {fijado ? 'Soltar' : '📌 Fijar'}
            </button>
          )}
          {editando && !readapt && (
            <button type="button" className="peligro" onClick={() => onQuitar(ep.espacio, e.nombre)}>
              Quitar
            </button>
          )}
        </div>
      )}
    </li>
  )
}
