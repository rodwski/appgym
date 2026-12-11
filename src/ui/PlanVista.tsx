import { useState } from 'react'
import { NOMBRE_DIA, NOMBRE_ZONA, type DatosApp, type EjercicioPlan, type PlanSemanal, type RegistroSesion, type SesionPlan } from '../domain/types'
import { ejercicio, ETIQUETAS } from '../motor/biblioteca'
import { textoDosis, textoRpe } from '../motor/dosis'
import { normalizarLesiones } from '../motor/elegibilidad'
import { desdeIso, fechaDeDia, lunesDe } from '../motor/fechas'
import { cambiarEjercicio, entradaMotor, ErrorPlan, generarPlan, regenerarPlan } from '../motor/generar'
import { adherencia, guardarRegistro, registrosDePlan, siguienteSemana, textoDolor } from '../motor/progresion'
import { alternativasElegibles } from '../motor/seleccion'
import { textoParaIA } from '../motor/textoIA'
import { RegistroForm } from './RegistroForm'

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
    onCambio(guardarRegistro(datos, r))
    setRegistrando(null)
    const zonas = [...new Set(r.ejercicios.map((e) => e.dolor).filter(Boolean))]
    setMensaje({ tipo: 'ok', texto: zonas.length ? zonas.map((z) => textoDolor(z!)).join(' ') : 'Sesión registrada.' })
  }

  function siguiente() {
    const pct = Math.round(adh * 100)
    if (!confirm(`Registraste el ${pct} % de las sesiones. ¿Cerrar la semana y generar la siguiente?`)) return
    intentar(() => {
      const { plan: nuevo } = siguienteSemana(datos)
      onCambio({ ...datos, planes: [...datos.planes.slice(0, -1), { ...plan!, cerrada: true }, nuevo] })
      setMensaje({ tipo: 'ok', texto: `Semana ${nuevo.numeroSemana} generada.` })
      window.scrollTo({ top: 0 })
    })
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
        </div>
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
          onCambiarEjercicio={(espacio, id) => intentar(() => reemplazarPlan(cambiarEjercicio(datos, plan, s.id, espacio, id)))}
          onVideo={(id, url) => onCambio({ ...datos, videos: { ...datos.videos, [id]: url } })}
        />
      ))}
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
  onCambiarEjercicio: (espacio: number, id: string) => void
  onVideo: (id: string, url: string) => void
}

const COMPLETADA = { si: 'completa', parcial: 'en parte', no: 'no hecha' }

function Sesion({ datos, plan, sesion, registro, registrando, onRegistrar, onCancelar, onGuardar, onCambiarEjercicio, onVideo }: PropsSesion) {
  return (
    <section className={`tarjeta sesion clase-${sesion.clase.toLowerCase()}`}>
      <header className="cabecera-sesion">
        <div>
          <h2>
            {NOMBRE_DIA[sesion.dia]} <span className="tenue">{fechaCorta(fechaDeDia(plan.semanaInicio, sesion.dia))}</span>
          </h2>
          <p className="titulo-sesion">{sesion.titulo}</p>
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
        <RegistroForm plan={plan} sesion={sesion} existente={registro} onGuardar={onGuardar} onCancelar={onCancelar} />
      ) : (
        <>
          <ol className="ejercicios">
            {sesion.ejercicios.map((ep) => (
              <Ejercicio key={`${ep.espacio}-${ep.ejercicioId}`} datos={datos} sesion={sesion} ep={ep} onCambiar={onCambiarEjercicio} onVideo={onVideo} />
            ))}
          </ol>
          <div className="acciones">
            <button type="button" className={registro ? '' : 'primario'} onClick={onRegistrar}>
              {registro ? `✓ Registrada (${COMPLETADA[registro.completada]}) · Editar` : 'Registrar sesión'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

interface PropsEjercicio {
  datos: DatosApp
  sesion: SesionPlan
  ep: EjercicioPlan
  onCambiar: (espacio: number, id: string) => void
  onVideo: (id: string, url: string) => void
}

function Ejercicio({ datos, sesion, ep, onCambiar, onVideo }: PropsEjercicio) {
  const e = ejercicio(ep.ejercicioId)
  const video = datos.videos[e.id] ?? e.video
  let alternativas: ReturnType<typeof alternativasElegibles> = []
  try {
    const { perfil, ambiente } = entradaMotor(datos)
    alternativas = alternativasElegibles(
      e.id,
      { ambiente, nivel: perfil.nivel, lesiones: normalizarLesiones(datos.salud.lesiones) },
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
          <span className="nombre">{e.nombre}</span>
          <span className="dosis">
            {textoDosis(ep)} · {ep.descanso} · {textoRpe(ep)}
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
            {ep.bloque === 'circuito' ? 'Circuito' : ETIQUETAS.bloques[ep.bloque]}{' '}
            · Equipo: {e.equipo.join(', ').replaceAll('_', ' ')}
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
          </div>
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
    </li>
  )
}
