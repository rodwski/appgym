import { Bike, Check, ChevronRight, ClipboardCheck, Dumbbell, HeartPulse, Play } from 'lucide-react'
import { useState } from 'react'
import { DIAS_SEMANA, NOMBRE_DIA, type DatosApp, type SesionPlan } from '../domain/types'
import { iso } from '../motor/fechas'
import { registrosDePlan } from '../motor/progresion'
import { convieneTest } from '../motor/testCondicion'

interface Props {
  datos: DatosApp
  irA: (p: 'perfil' | 'respaldo' | 'plan' | 'test') => void
  /** Abre la sesión en modo «sesión en curso». */
  onEmpezar: (sesionId: string) => void
}

const INICIAL: Record<string, string> = { lun: 'L', mar: 'M', mie: 'X', jue: 'J', vie: 'V', sab: 'S', dom: 'D' }
const CLASE = { DURA: 'Exigente', MEDIA: 'Media', SUAVE: 'Suave' } as const

function metaSesion(s: SesionPlan): string {
  return [CLASE[s.clase], `${s.ejercicios.length} ejercicios`, s.minutos ? `${s.minutos} min` : null].filter(Boolean).join(' · ')
}

export function Inicio({ datos, irA, onEmpezar }: Props) {
  const plan = datos.planes.at(-1)
  const [hoy] = useState(() => DIAS_SEMANA[(new Date().getDay() + 6) % 7])
  const [hoyIso] = useState(() => iso(new Date()))
  const [fechaTexto] = useState(() => new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'short' }))

  if (!datos.perfil) {
    return (
      <>
        <header className="saludo">
          <h1>APPGYM</h1>
        </header>
        <section className="hoy">
          <p className="etiqueta-hoy">Gimnasio para enduro y downhill</p>
          <p className="titulo-hoy">¡Bienvenido!</p>
          <p className="meta-hoy">Todavía no hay perfil. Crea el tuyo o restaura un respaldo para empezar.</p>
          <button type="button" className="primario boton-grande" onClick={() => irA('perfil')}>
            Crear perfil
          </button>
        </section>
        <button type="button" className="fila-boton" onClick={() => irA('respaldo')}>
          <span className="icono-fila" aria-hidden="true">
            <ClipboardCheck />
          </span>
          <span className="fila-texto">
            <strong>Restaurar respaldo</strong>
            <span className="tenue">Si ya usabas la app en otro teléfono</span>
          </span>
          <ChevronRight className="chevron" aria-hidden="true" />
        </button>
      </>
    )
  }

  const regs = plan ? registrosDePlan(datos, plan) : []
  const regDe = (s: SesionPlan) => regs.find((r) => r.sesionId === s.id)
  const hecha = (s: SesionPlan) => {
    const r = regDe(s)
    return !!r && !r.enCurso
  }
  const sesionHoy = plan?.sesiones.find((s) => s.dia === hoy)
  const iHoy = DIAS_SEMANA.indexOf(hoy)
  const proxima =
    plan?.sesiones.find((s) => !hecha(s) && DIAS_SEMANA.indexOf(s.dia) > iHoy) ?? plan?.sesiones.find((s) => !hecha(s) && s !== sesionHoy)
  const actuales = datos.salud.lesiones.filter((l) => l.estado === 'actual').length
  const ultimoTest = datos.tests.at(-1)
  const ofrecerTest = convieneTest(datos.tests, hoyIso)
  const bici = new Map((datos.disponibilidad?.diasBici ?? []).map((b) => [b.dia, b.tipo]))
  const hechas = plan ? plan.sesiones.filter(hecha).length : 0

  return (
    <>
      <header className="saludo">
        <h1>Hola, {datos.perfil.nombre}</h1>
        <span className="tenue">{fechaTexto}</span>
      </header>

      {plan ? (
        <HoyTarjeta sesionHoy={sesionHoy} proxima={proxima} regHoy={sesionHoy && regDe(sesionHoy)} irA={irA} onEmpezar={onEmpezar} />
      ) : (
        <section className="hoy">
          <p className="etiqueta-hoy">Esta semana</p>
          <p className="titulo-hoy">Sin plan todavía</p>
          <p className="meta-hoy">Arma el plan de la semana con tu perfil, tus días en bici y tus lesiones.</p>
          <button type="button" className="primario boton-grande" onClick={() => irA('plan')}>
            Generar mi plan
          </button>
        </section>
      )}

      {plan && (
        <section className="tarjeta semana" aria-label="Semana">
          <div className="semana-cabecera">
            <h2>Semana {plan.numeroSemana}</h2>
            <span className="tenue">
              {hechas} de {plan.sesiones.length} sesiones
            </span>
          </div>
          <div
            className="progreso"
            role="progressbar"
            aria-label="Sesiones hechas"
            aria-valuemin={0}
            aria-valuemax={plan.sesiones.length}
            aria-valuenow={hechas}
          >
            <span style={{ width: `${plan.sesiones.length ? (hechas / plan.sesiones.length) * 100 : 0}%` }} />
          </div>
          <ul className="tira">
            {DIAS_SEMANA.map((d) => {
              const s = plan.sesiones.find((x) => x.dia === d)
              const b = bici.get(d)
              const ok = s && hecha(s)
              const clases = [s ? 'gym' : '', ok ? 'hecho' : '', d === hoy ? 'hoy-dia' : ''].filter(Boolean).join(' ')
              const desc = [
                NOMBRE_DIA[d],
                d === hoy ? 'hoy' : null,
                s ? `${s.titulo}${ok ? ', hecha' : ''}` : null,
                b ? `bici ${b}` : null,
              ]
                .filter(Boolean)
                .join(', ')
              return (
                <li key={d} className={clases} aria-label={desc}>
                  <span aria-hidden="true">{INICIAL[d]}</span>
                  <span className="marca-dia" aria-hidden="true">
                    {ok ? <Check /> : s ? <Dumbbell /> : b === 'fuerte' ? <Bike /> : b ? <Bike style={{ opacity: 0.55 }} /> : null}
                  </span>
                </li>
              )
            })}
          </ul>
          <p className="leyenda">
            <span>
              <Dumbbell aria-hidden="true" /> Gimnasio
            </span>
            <span>
              <Check aria-hidden="true" /> Hecha
            </span>
            <span>
              <Bike aria-hidden="true" /> Bici
            </span>
          </p>
        </section>
      )}

      <div className="filas">
        <button type="button" className={`fila-boton${ofrecerTest ? ' destacada' : ''}`} onClick={() => irA('test')}>
          <span className="icono-fila" aria-hidden="true">
            <ClipboardCheck />
          </span>
          <span className="fila-texto">
            <strong>Test de condición{ultimoTest ? '' : ' (opcional)'}</strong>
            <span className="tenue">
              {ultimoTest
                ? `Último: ${ultimoTest.fecha.split('-').reverse().join('/')}. ${ofrecerTest ? 'Ya pasaron 4 semanas: buen momento para repetirlo.' : 'Se repite cada 4 semanas o más.'}`
                : '25–35 min. Calibra tu nivel y tus cargas iniciales.'}
            </span>
          </span>
          <ChevronRight className="chevron" aria-hidden="true" />
        </button>
        <button type="button" className="fila-boton" onClick={() => irA('perfil')}>
          <span className="icono-fila" aria-hidden="true">
            <HeartPulse />
          </span>
          <span className="fila-texto">
            <strong>Salud</strong>
            <span className="tenue">
              {actuales === 0 ? 'Sin lesiones actuales' : actuales === 1 ? '1 lesión actual' : `${actuales} lesiones actuales`} ·{' '}
              {datos.registros.length} sesiones registradas en total
            </span>
          </span>
          <ChevronRight className="chevron" aria-hidden="true" />
        </button>
      </div>
    </>
  )
}

interface PropsHoy {
  sesionHoy?: SesionPlan
  proxima?: SesionPlan
  regHoy?: { enCurso?: boolean; completada: 'si' | 'parcial' | 'no' }
  irA: Props['irA']
  onEmpezar: (id: string) => void
}

function HoyTarjeta({ sesionHoy, proxima, regHoy, irA, onEmpezar }: PropsHoy) {
  if (sesionHoy && !(regHoy && !regHoy.enCurso)) {
    return (
      <section className="hoy" aria-label="Hoy">
        <p className="etiqueta-hoy">Hoy toca</p>
        <p className="titulo-hoy">{sesionHoy.titulo}</p>
        <p className="meta-hoy">{metaSesion(sesionHoy)}</p>
        <button type="button" className="primario boton-grande" onClick={() => onEmpezar(sesionHoy.id)}>
          <Play className="icono" aria-hidden="true" fill="currentColor" />
          {regHoy?.enCurso ? 'Continuar sesión' : 'Empezar sesión'}
        </button>
      </section>
    )
  }
  return (
    <section className="hoy" aria-label="Hoy">
      <p className="etiqueta-hoy">{sesionHoy ? 'Hoy' : 'Hoy no hay gimnasio'}</p>
      {sesionHoy ? (
        <>
          <p className="titulo-hoy">{sesionHoy.titulo}</p>
          <p className="meta-hoy listo">
            <Check className="icono" aria-hidden="true" /> Sesión registrada
          </p>
        </>
      ) : (
        <p className="titulo-hoy">Descanso</p>
      )}
      {proxima ? (
        <p className="meta-hoy">
          Próxima: <strong>{NOMBRE_DIA[proxima.dia]}</strong> · {proxima.titulo}
        </p>
      ) : (
        <p className="meta-hoy">Hiciste todas las sesiones de la semana.</p>
      )}
      <button type="button" className="primario boton-grande" onClick={() => irA('plan')}>
        Ver plan
      </button>
    </section>
  )
}
