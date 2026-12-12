import { Bike, CalendarDays, ChevronDown, Dumbbell, HeartPulse, UserRound, type LucideIcon } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import {
  DIAS_SEMANA,
  NOMBRE_DIA,
  NOMBRE_FOCO,
  NOMBRE_LUGAR,
  NOMBRE_NIVEL,
  NOMBRE_ZONA,
  ZONAS,
  type Bicicleta,
  type DatosApp,
  type DiaSemana,
  type Disciplina,
  type EstadoLesion,
  type FocoPrincipal,
  type Lado,
  type Lesion,
  type AjustesPlan,
  type Equipo,
  type Nivel,
  type TipoBici,
  type TipoDiaBici,
  type Zona,
  NOMBRE_TIPO_LESION,
  TIPOS_LESION,
  type Experiencia,
  type MesesContinuos,
  type SemanasSinEntrenar,
  type TipoLesion,
} from '../domain/types'
import { cargableCon, kitDe } from '../motor/equipo'
import { EJERCICIOS } from '../motor/biblioteca'
import { ORDEN_NIVEL } from '../motor/elegibilidad'
import { categoriaExperiencia, NOMBRE_CATEGORIA } from '../motor/experiencia'
import { iso } from '../motor/fechas'
import { alarmasDe, CIRUGIA, ESCALA_DOLOR, gradoDe, NOMBRE_GRADO, reevaluar, TEXTO_GRADO } from '../motor/lesiones'
import { AjustesForm } from './AjustesForm'
import { EquipoForm } from './EquipoForm'

interface Props {
  datos: DatosApp
  onCambio: (d: DatosApp) => void
}

const numOpcional = (v: string): number | undefined => (v.trim() === '' ? undefined : Number(v))
const txt = (n?: number) => n?.toString() ?? ''

type EstadoBici = 'no' | TipoDiaBici

export function PerfilForm({ datos, onCambio }: Props) {
  const p = datos.perfil
  const [nombre, setNombre] = useState(p?.nombre ?? '')
  const [edad, setEdad] = useState(txt(p?.edad))
  const [disciplina, setDisciplina] = useState<Disciplina>(p?.disciplina ?? 'enduro')
  const [nivel, setNivel] = useState<Nivel>(p?.nivel ?? 'intermedio')
  const [peso, setPeso] = useState(txt(p?.pesoKg))
  const [altura, setAltura] = useState(txt(p?.alturaCm))

  const [lesiones, setLesiones] = useState<Lesion[]>(datos.salud.lesiones)
  const [notasSalud, setNotasSalud] = useState(datos.salud.notas ?? '')

  const b = datos.bicicleta
  const [tipoBici, setTipoBici] = useState<TipoBici>(b?.tipo ?? 'enduro')
  const [recDel, setRecDel] = useState(txt(b?.recorridoDelanteroMm))
  const [recTra, setRecTra] = useState(txt(b?.recorridoTraseroMm))
  const [rodado, setRodado] = useState<Bicicleta['rodado'] | ''>(b?.rodado ?? '')

  const [equipo, setEquipo] = useState<Equipo>(() => structuredClone(kitDe(datos)))
  const [ajustes, setAjustes] = useState<AjustesPlan>(datos.ajustes)
  const [foco, setFoco] = useState<FocoPrincipal>(datos.foco?.focoPrincipal ?? 'fuerza')
  const [fechaCarrera, setFechaCarrera] = useState(datos.foco?.fechaCarrera ?? '')

  const d = datos.disponibilidad
  const [diasGym, setDiasGym] = useState<DiaSemana[]>(d?.diasGym ?? ['lun', 'mie', 'vie'])
  const [minutos, setMinutos] = useState(d?.minutosSesion ?? 60)
  const [bici, setBici] = useState<Record<DiaSemana, EstadoBici>>(() => {
    const r = Object.fromEntries(DIAS_SEMANA.map((x) => [x, 'no'])) as Record<DiaSemana, EstadoBici>
    for (const x of d?.diasBici ?? []) r[x.dia] = x.tipo
    return r
  })
  const [mensaje, setMensaje] = useState<string | null>(null)
  /** Hay cambios sin guardar (muestra la barra fija «Guardar»). */
  const [sucio, setSucio] = useState(false)
  const [hoy] = useState(() => iso(new Date()))

  const ex = p?.experiencia
  const [meses, setMeses] = useState<MesesContinuos | ''>(ex?.mesesContinuos ?? '')
  const [semanasSin, setSemanasSin] = useState<SemanasSinEntrenar>(ex?.semanasSinEntrenar ?? 0)
  const [cargas, setCargas] = useState<Experiencia['cargas']>(ex?.cargas ?? {})
  const [nuevaCarga, setNuevaCarga] = useState('')
  const cargablesKit = EJERCICIOS.filter(
    (e) => !e.readaptacion && cargableCon(e, equipo) && e.carga && (e.bloque === 'principal' || e.bloque === 'accesorio') && ORDEN_NIVEL[e.nivel] <= ORDEN_NIVEL[nivel],
  ).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const experiencia: Experiencia | undefined =
    meses === ''
      ? undefined
      : {
          mesesContinuos: meses,
          semanasSinEntrenar: semanasSin,
          cargas: meses >= 3 ? cargas : {},
          declaradaEn: ex?.declaradaEn ?? '',
        }

  function alternarDiaGym(dia: DiaSemana) {
    setDiasGym((prev) => (prev.includes(dia) ? prev.filter((x) => x !== dia) : DIAS_SEMANA.filter((x) => x === dia || prev.includes(x))))
  }

  function agregarLesion() {
    setLesiones((l) => [...l, { id: `lesion-${Date.now()}`, zona: 'rodilla', estado: 'actual', lado: 'no_aplica', descripcion: '' }])
  }
  function cambiarLesion(id: string, cambio: Partial<Lesion>) {
    setLesiones((l) =>
      l.map((x) => {
        if (x.id !== id) return x
        const n = { ...x, ...cambio, porDolorRegistrado: cambio.estado || cambio.tipo ? false : x.porDolorRegistrado }
        // Reglas v3 §1.1: «Sigo un plan de mi kinesiólogo» viene marcado para cirugía, fractura y luxación.
        if (cambio.tipo && !x.tipo) n.planKinesiologo = CIRUGIA.has(cambio.tipo)
        return n
      }),
    )
  }

  /** Al guardar, un cambio de dolor queda como evaluación (reglas v3 §1.8: mejora de a un grado por semana). */
  function lesionesParaGuardar(): Lesion[] {
    return lesiones.map((l) => {
      if (!l.tipo || l.dolorReposo === undefined || l.dolorMovimiento === undefined || l.estado !== 'actual') return l
      const antes = datos.salud.lesiones.find((x) => x.id === l.id)
      const cambio =
        !antes ||
        antes.dolorReposo !== l.dolorReposo ||
        antes.dolorMovimiento !== l.dolorMovimiento ||
        !!antes.alarma !== !!l.alarma ||
        !l.evaluaciones?.length
      if (!cambio) return l
      const base: Lesion = { ...l, dolorReposo: antes?.dolorReposo, dolorMovimiento: antes?.dolorMovimiento, alarma: antes?.alarma }
      return reevaluar(base, { reposo: l.dolorReposo, movimiento: l.dolorMovimiento, alarma: !!l.alarma }, hoy)
    })
  }

  function guardar(e: FormEvent) {
    e.preventDefault()
    onCambio({
      ...datos,
      perfil: {
        nombre: nombre.trim(),
        edad: numOpcional(edad),
        disciplina,
        nivel,
        pesoKg: numOpcional(peso),
        alturaCm: numOpcional(altura),
        ...(experiencia
          ? {
              experiencia: {
                ...experiencia,
                declaradaEn:
                  ex && ex.mesesContinuos === meses && ex.semanasSinEntrenar === semanasSin && ex.cargas === cargas
                    ? ex.declaradaEn
                    : new Date().toISOString(),
              },
            }
          : {}),
      },
      salud: { lesiones: lesionesParaGuardar(), notas: notasSalud.trim() || undefined },
      bicicleta: { tipo: tipoBici, recorridoDelanteroMm: numOpcional(recDel), recorridoTraseroMm: numOpcional(recTra), rodado: rodado || undefined },
      ambiente: { lugar: equipo.atajo ?? datos.ambiente?.lugar ?? 'gimnasio' },
      equipo,
      ajustes: {
        ...ajustes,
        focoSecundario: ajustes.focoSecundario === foco ? undefined : ajustes.focoSecundario,
        minutosPorDia: Object.fromEntries(Object.entries(ajustes.minutosPorDia).filter(([dia]) => diasGym.includes(dia as DiaSemana))),
      },
      foco: { focoPrincipal: foco, fechaCarrera: fechaCarrera || undefined },
      disponibilidad: {
        diasGym,
        minutosSesion: minutos,
        diasBici: DIAS_SEMANA.filter((x) => bici[x] !== 'no').map((x) => ({ dia: x, tipo: bici[x] as TipoDiaBici })),
      },
    })
    setSucio(false)
    setMensaje(
      diasGym.length === 0
        ? 'Guardado. Elige al menos un día de gimnasio para poder generar el plan.'
        : 'Guardado en este teléfono. Si ya tenías plan, puedes regenerarlo en la pestaña Plan.',
    )
  }

  return (
    <form
      className="formulario"
      onSubmit={guardar}
      onChange={() => {
        setSucio(true)
        setMensaje(null)
      }}
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest('.seccion button[type="button"], .ajustes button[type="button"]')) {
          setSucio(true)
          setMensaje(null)
        }
      }}
      onInvalidCapture={(e) => (e.target as HTMLElement).closest('details')?.setAttribute('open', '')}
    >
      <header className="perfil-cabecera">
        <span className="avatar" aria-hidden="true">
          {(nombre.trim()[0] ?? '?').toUpperCase()}
        </span>
        <div>
          <h1>{nombre.trim() || 'Tu perfil'}</h1>
          <p className="tenue">
            {[NOMBRE_DISCIPLINA[disciplina], NOMBRE_NIVEL[nivel], edad ? `${edad} años` : null].filter(Boolean).join(' · ')}
          </p>
        </div>
      </header>

      <Seccion Icono={UserRound} titulo="Datos personales" resumen={[peso && `${peso} kg`, altura && `${altura} cm`, meses === '' ? 'experiencia sin indicar' : null].filter(Boolean).join(' · ') || 'Nombre, edad, nivel y experiencia'} abierta={!p}>
      <fieldset className="tarjeta">
        <legend>Perfil</legend>
        <label>
          Nombre
          <input required value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="given-name" />
        </label>
        <div className="fila">
          <label>
            Edad
            <input type="number" inputMode="numeric" min="12" max="99" value={edad} onChange={(e) => setEdad(e.target.value)} />
          </label>
          <label>
            Peso (kg)
            <input type="number" inputMode="decimal" min="30" max="200" step="0.1" value={peso} onChange={(e) => setPeso(e.target.value)} />
          </label>
          <label>
            Altura (cm)
            <input type="number" inputMode="numeric" min="120" max="230" value={altura} onChange={(e) => setAltura(e.target.value)} />
          </label>
        </div>
        <label>
          Disciplina
          <select value={disciplina} onChange={(e) => setDisciplina(e.target.value as Disciplina)}>
            <option value="enduro">Enduro</option>
            <option value="downhill">Downhill</option>
            <option value="ambas">Ambas</option>
          </select>
        </label>
        <label>
          Nivel en el gimnasio
          <select value={nivel} onChange={(e) => setNivel(e.target.value as Nivel)}>
            {(Object.keys(NOMBRE_NIVEL) as Nivel[]).map((n) => (
              <option key={n} value={n}>
                {NOMBRE_NIVEL[n]}
              </option>
            ))}
          </select>
          <small>Básico: técnica en aprendizaje. Intermedio: 1–3 años entrenando fuerza. Avanzado: más de 3 años con cargas altas.</small>
        </label>
      </fieldset>

      <fieldset className="tarjeta">
        <legend>Experiencia entrenando fuerza</legend>
        <label>
          ¿Cuántos meses llevas entrenando fuerza (pesas, máquinas o peso corporal con carga) al menos 2 veces por semana, sin parar más
          de 2 semanas seguidas?
          <select value={meses} onChange={(e) => setMeses(e.target.value === '' ? '' : (Number(e.target.value) as MesesContinuos))}>
            <option value="">Prefiero no responder</option>
            <option value="0">Nunca o menos de 1</option>
            <option value="1">1–2 meses</option>
            <option value="3">3–5 meses</option>
            <option value="6">6–11 meses</option>
            <option value="12">12 o más</option>
          </select>
        </label>
        {meses !== '' && (
          <label>
            ¿Cuándo fue tu última sesión de fuerza?
            <select value={semanasSin} onChange={(e) => setSemanasSin(Number(e.target.value) as SemanasSinEntrenar)}>
              <option value="0">Esta semana o la pasada</option>
              <option value="2">Hace 2 a 4 semanas</option>
              <option value="5">Hace más de 4 semanas</option>
            </select>
          </label>
        )}
        <p className="tenue">
          {NOMBRE_CATEGORIA[categoriaExperiencia(experiencia, numOpcional(edad))]} Se aplica en tu primer plan o al reiniciar la semana
          sin historial.
        </p>
        {meses !== '' && meses >= 3 && (
          <div className="subtarjeta">
            <p>
              <strong>¿Cuánto levantas hoy?</strong> (opcional) Kilos × repeticiones de una serie reciente y, si quieres, el RPE.
            </p>
            {Object.entries(cargas).map(([id, c]) => {
              const e = EJERCICIOS.find((x) => x.id === id)
              const cambiar = (cc: Partial<typeof c>) => setCargas((x) => ({ ...x, [id]: { ...c, ...cc } }))
              return (
                <div key={id} className="fila">
                  <span>{e?.nombre ?? id}</span>
                  <label>
                    kg
                    <input type="number" inputMode="decimal" min="0.5" max="500" step="0.5" value={c.cargaKg} onChange={(x) => cambiar({ cargaKg: Number(x.target.value) })} />
                  </label>
                  <label>
                    Reps
                    <input type="number" inputMode="numeric" min="1" max="30" value={c.reps} onChange={(x) => cambiar({ reps: Number(x.target.value) })} />
                  </label>
                  <label>
                    RPE
                    <select value={c.rpe ?? ''} onChange={(x) => cambiar({ rpe: x.target.value === '' ? undefined : Number(x.target.value) })}>
                      <option value="">—</option>
                      {[6, 7, 8, 9, 10].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="peligro"
                    onClick={() => setCargas((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== id)))}
                  >
                    Quitar
                  </button>
                </div>
              )
            })}
            <label>
              Agregar ejercicio
              <select
                value={nuevaCarga}
                onChange={(e) => {
                  const id = e.target.value
                  setNuevaCarga('')
                  if (id) setCargas((x) => ({ ...x, [id]: { cargaKg: 20, reps: 8, fecha: hoy } }))
                }}
              >
                <option value="">Elige un ejercicio…</option>
                {cargablesKit
                  .filter((e) => !cargas[e.id])
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nombre}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        )}
      </fieldset>
      </Seccion>

      <Seccion
        Icono={HeartPulse}
        titulo="Salud y lesiones"
        resumen={(() => {
          const act = lesiones.filter((l) => l.estado === 'actual').length
          const pas = lesiones.length - act
          return lesiones.length === 0 ? 'Sin lesiones registradas' : [act && `${act} actual${act > 1 ? 'es' : ''}`, pas && `${pas} pasada${pas > 1 ? 's' : ''}`].filter(Boolean).join(' · ')
        })()}
      >
      <fieldset className="tarjeta">
        <legend>Salud y lesiones</legend>
        <p className="tenue">
          <strong>Actual</strong>: te molesta hoy o está en recuperación. Marca qué te dijo un profesional y cuánto te duele: con eso el
          plan decide si la entrenas normal, con límites, con ejercicios de readaptación o si la deja descansar. <strong>Pasada</strong>: ya
          pasó, solo quieres cuidarla. La app no diagnostica.
        </p>
        <p className="tenue">{ESCALA_DOLOR}</p>
        {lesiones.length === 0 && <p>Sin lesiones registradas.</p>}
        {lesiones.map((l) => (
          <div key={l.id} className="subtarjeta">
            {l.porDolorRegistrado && <p className="aviso">Agregada por dolor registrado. Quítala o márcala como pasada cuando ya no duela.</p>}
            <div className="fila">
              <label>
                Zona
                <select value={l.zona} onChange={(e) => cambiarLesion(l.id, { zona: e.target.value as Zona })}>
                  {ZONAS.map((z) => (
                    <option key={z} value={z}>
                      {NOMBRE_ZONA[z][0].toUpperCase() + NOMBRE_ZONA[z].slice(1)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Estado
                <select value={l.estado} onChange={(e) => cambiarLesion(l.id, { estado: e.target.value as EstadoLesion })}>
                  <option value="actual">Actual</option>
                  <option value="pasada">Pasada</option>
                </select>
              </label>
              <label>
                Lado
                <select value={l.lado} onChange={(e) => cambiarLesion(l.id, { lado: e.target.value as Lado })}>
                  <option value="no_aplica">—</option>
                  <option value="izquierdo">Izquierdo</option>
                  <option value="derecho">Derecho</option>
                  <option value="ambos">Ambos</option>
                </select>
              </label>
            </div>
            {l.estado === 'actual' && <CamposLesion lesion={l} onCambio={(c) => cambiarLesion(l.id, c)} />}
            {(() => {
              const g = gradoDe(l, hoy)
              const t = TEXTO_GRADO[g](l.zona)
              return (
                <p className={g === 'G3' || g === 'SC' ? 'aviso' : 'tenue'}>
                  <strong>Grado: {NOMBRE_GRADO[g]}.</strong> {t}
                </p>
              )
            })()}
            <label>
              Detalle
              <input value={l.descripcion} onChange={(e) => cambiarLesion(l.id, { descripcion: e.target.value })} />
            </label>
            <button type="button" className="peligro" onClick={() => setLesiones((x) => x.filter((y) => y.id !== l.id))}>
              Quitar lesión
            </button>
          </div>
        ))}
        <button type="button" onClick={agregarLesion}>
          + Agregar lesión
        </button>
        <label>
          Notas de salud
          <textarea rows={2} value={notasSalud} onChange={(e) => setNotasSalud(e.target.value)} />
        </label>
      </fieldset>
      </Seccion>

      <Seccion Icono={Bike} titulo="Bici y foco" resumen={`${NOMBRE_BICI[tipoBici]} · foco ${NOMBRE_FOCO[foco].toLowerCase()}${fechaCarrera ? ' · con carrera' : ''}`}>
      <fieldset className="tarjeta">
        <legend>Bicicleta</legend>
        <div className="fila">
          <label>
            Tipo
            <select value={tipoBici} onChange={(e) => setTipoBici(e.target.value as TipoBici)}>
              <option value="enduro">Enduro</option>
              <option value="downhill">Downhill</option>
              <option value="trail">Trail</option>
              <option value="ebike">E-bike</option>
            </select>
          </label>
          <label>
            Rodado
            <select value={rodado} onChange={(e) => setRodado(e.target.value as Bicicleta['rodado'] | '')}>
              <option value="">—</option>
              <option value="27.5">27,5</option>
              <option value="29">29</option>
              <option value="mullet">Mullet</option>
            </select>
          </label>
        </div>
        <div className="fila">
          <label>
            Recorrido del. (mm)
            <input type="number" inputMode="numeric" value={recDel} onChange={(e) => setRecDel(e.target.value)} />
          </label>
          <label>
            Recorrido tras. (mm)
            <input type="number" inputMode="numeric" value={recTra} onChange={(e) => setRecTra(e.target.value)} />
          </label>
        </div>
      </fieldset>

      <fieldset className="tarjeta">
        <legend>Foco</legend>
        <label>
          Foco principal
          <select value={foco} onChange={(e) => setFoco(e.target.value as FocoPrincipal)}>
            {(Object.keys(NOMBRE_FOCO) as FocoPrincipal[]).map((f) => (
              <option key={f} value={f}>
                {NOMBRE_FOCO[f]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Fecha de la próxima carrera (opcional)
          <input type="date" value={fechaCarrera} onChange={(e) => setFechaCarrera(e.target.value)} />
        </label>
      </fieldset>
      </Seccion>

      <Seccion
        Icono={CalendarDays}
        titulo="Disponibilidad"
        resumen={`${diasGym.length ? diasGym.map((x) => NOMBRE_DIA[x].slice(0, 3)).join(', ') : 'Sin días de gimnasio'} · ${minutos} min`}
      >
      <fieldset className="tarjeta">
        <legend>Disponibilidad</legend>
        <p className="tenue">Días que puedes ir al gimnasio (máximo 5 sesiones por semana):</p>
        <div className="chips" role="group" aria-label="Días de gimnasio">
          {DIAS_SEMANA.map((dia) => (
            <button
              key={dia}
              type="button"
              className={diasGym.includes(dia) ? 'chip activo' : 'chip'}
              aria-pressed={diasGym.includes(dia)}
              onClick={() => alternarDiaGym(dia)}
            >
              {NOMBRE_DIA[dia].slice(0, 3)}
            </button>
          ))}
        </div>
        <label>
          Minutos por sesión: <strong>{minutos}</strong>
          <input type="range" min="20" max="120" step="5" value={minutos} onChange={(e) => setMinutos(Number(e.target.value))} />
        </label>
        <p className="tenue">
          Días en bici. <strong>Suave</strong>: rodaje de menos de 90 min sin descensos exigentes. <strong>Fuerte</strong>: enduro/DH, bike
          park, salida larga o carrera.
        </p>
        <div className="tabla-bici">
          {DIAS_SEMANA.map((dia) => (
            <label key={dia} className="fila-bici">
              <span>{NOMBRE_DIA[dia]}</span>
              <select value={bici[dia]} onChange={(e) => setBici((x) => ({ ...x, [dia]: e.target.value as EstadoBici }))}>
                <option value="no">Sin bici</option>
                <option value="suave">Suave</option>
                <option value="fuerte">Fuerte</option>
              </select>
            </label>
          ))}
        </div>
      </fieldset>
      </Seccion>

      <Seccion Icono={Dumbbell} titulo="Equipo" resumen={equipo.atajo ? NOMBRE_LUGAR[equipo.atajo] : 'Lo que tienes para entrenar'}>
        <EquipoForm equipo={equipo} onCambio={setEquipo} />
      </Seccion>

      <AjustesForm
        ajustes={ajustes}
        onCambio={setAjustes}
        focoPrincipal={foco}
        diasGym={diasGym}
        minutosSesion={minutos}
        edad={numOpcional(edad)}
        lesiones={lesiones}
      />

      <button type="submit" className="primario">
        Guardar
      </button>
      {sucio && (
        <div className="barra-guardar" role="region" aria-label="Cambios sin guardar">
          <span>Cambios sin guardar</span>
          <button type="submit" className="primario">
            Guardar
          </button>
        </div>
      )}
      {mensaje && (
        <p role="status" className="mensaje ok">
          {mensaje}
        </p>
      )}
    </form>
  )
}

const NOMBRE_DISCIPLINA: Record<Disciplina, string> = { enduro: 'Enduro', downhill: 'Downhill', ambas: 'Enduro y DH' }
const NOMBRE_BICI: Record<TipoBici, string> = { enduro: 'Enduro', downhill: 'Downhill', trail: 'Trail', ebike: 'E-bike' }

/** Bloque plegable del perfil con su resumen (APP-12). */
function Seccion({ Icono, titulo, resumen, abierta, children }: { Icono: LucideIcon; titulo: string; resumen: string; abierta?: boolean; children: ReactNode }) {
  return (
    <details className="tarjeta seccion" open={abierta}>
      <summary>
        <span className="icono-fila" aria-hidden="true">
          <Icono />
        </span>
        <span className="fila-texto">
          <strong>{titulo}</strong>
          <span className="tenue">{resumen}</span>
        </span>
        <ChevronDown className="chevron" aria-hidden="true" />
      </summary>
      <div className="seccion-cuerpo">{children}</div>
    </details>
  )
}

/** Reglas v3 §1.1: tipo, dolor, señales de alarma, fecha, alta y plan del kinesiólogo. */
function CamposLesion({ lesion: l, onCambio }: { lesion: Lesion; onCambio: (c: Partial<Lesion>) => void }) {
  const d10 = (v: string): number | undefined => (v.trim() === '' ? undefined : Math.min(10, Math.max(0, Math.round(Number(v)))))
  return (
    <>
      <label>
        ¿Qué te dijo un profesional que tienes?
        <select value={l.tipo ?? ''} onChange={(e) => onCambio({ tipo: (e.target.value || undefined) as TipoLesion | undefined })}>
          <option value="">Elige…</option>
          {TIPOS_LESION.map((t) => (
            <option key={t} value={t}>
              {NOMBRE_TIPO_LESION[t]}
            </option>
          ))}
        </select>
      </label>
      <div className="fila">
        <label>
          Dolor quieto (0–10)
          <input type="number" inputMode="numeric" min="0" max="10" value={l.dolorReposo ?? ''} onChange={(e) => onCambio({ dolorReposo: d10(e.target.value) })} />
        </label>
        <label>
          Dolor al usarla (0–10)
          <input
            type="number"
            inputMode="numeric"
            min="0"
            max="10"
            value={l.dolorMovimiento ?? ''}
            onChange={(e) => onCambio({ dolorMovimiento: d10(e.target.value) })}
          />
        </label>
        <label>
          {l.tipo && CIRUGIA.has(l.tipo) ? 'Fecha de la cirugía' : '¿Desde cuándo?'}
          <input type="date" value={l.inicio ?? ''} onChange={(e) => onCambio({ inicio: e.target.value || undefined })} />
        </label>
      </div>
      <label className="opcion">
        <input type="checkbox" checked={!!l.alarma} onChange={(e) => onCambio({ alarma: e.target.checked })} />
        Tengo alguno de estos: {alarmasDe(l.zona).map((a) => a.toLowerCase()).join(' · ')}
      </label>
      {l.tipo && CIRUGIA.has(l.tipo) && (
        <label className="opcion">
          <input type="checkbox" checked={!!l.altaProfesional} onChange={(e) => onCambio({ altaProfesional: e.target.checked })} />
          Un profesional me autorizó a entrenar esta zona
        </label>
      )}
      <label className="opcion">
        <input type="checkbox" checked={!!l.planKinesiologo} onChange={(e) => onCambio({ planKinesiologo: e.target.checked })} />
        Sigo ejercicios que me dio mi kinesiólogo (la app no agrega readaptación)
      </label>
    </>
  )
}
