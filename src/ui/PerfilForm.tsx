import { useState, type FormEvent } from 'react'
import {
  DIAS_SEMANA,
  NOMBRE_DIA,
  NOMBRE_FOCO,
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
} from '../domain/types'
import { kitDe } from '../motor/equipo'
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

  function alternarDiaGym(dia: DiaSemana) {
    setDiasGym((prev) => (prev.includes(dia) ? prev.filter((x) => x !== dia) : DIAS_SEMANA.filter((x) => x === dia || prev.includes(x))))
  }

  function agregarLesion() {
    setLesiones((l) => [...l, { id: `lesion-${Date.now()}`, zona: 'rodilla', estado: 'actual', lado: 'no_aplica', descripcion: '' }])
  }
  function cambiarLesion(id: string, cambio: Partial<Lesion>) {
    setLesiones((l) => l.map((x) => (x.id === id ? { ...x, ...cambio, porDolorRegistrado: cambio.estado ? false : x.porDolorRegistrado } : x)))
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
      },
      salud: { lesiones, notas: notasSalud.trim() || undefined },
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
    setMensaje(
      diasGym.length === 0
        ? 'Guardado. Elige al menos un día de gimnasio para poder generar el plan.'
        : 'Guardado en este teléfono. Si ya tenías plan, puedes regenerarlo en la pestaña Plan.',
    )
  }

  return (
    <form className="formulario" onSubmit={guardar}>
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
        <legend>Salud y lesiones</legend>
        <p className="tenue">
          <strong>Actual</strong>: duele o estás en recuperación (se sacan los ejercicios que la cargan). <strong>Pasada</strong>: zona a
          proteger (se permiten algunos con esfuerzo moderado).
        </p>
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

      <EquipoForm equipo={equipo} onCambio={setEquipo} />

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
      {mensaje && (
        <p role="status" className="mensaje ok">
          {mensaje}
        </p>
      )}
    </form>
  )
}
