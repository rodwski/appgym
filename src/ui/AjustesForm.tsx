import {
  ajustesPorDefecto,
  NOMBRE_DIA,
  NOMBRE_DIVISION,
  NOMBRE_ENFASIS,
  NOMBRE_FOCO,
  type AjustesPlan,
  type DiaSemana,
  type Division,
  type FocoPrincipal,
  type FocoSecundario,
  type Lesion,
  type ZonaEnfasis,
} from '../domain/types'
import { ZONAS_ENFASIS } from '../motor/enfasis'

interface Props {
  ajustes: AjustesPlan
  onCambio: (a: AjustesPlan) => void
  focoPrincipal: FocoPrincipal
  diasGym: DiaSemana[]
  minutosSesion: number
  edad?: number
  lesiones: Lesion[]
}

const SECUNDARIOS: FocoSecundario[] = ['fuerza', 'potencia', 'resistencia', 'movilidad', 'tecnica', 'prevencion']
const MINUTOS = Array.from({ length: 21 }, (_, i) => 20 + i * 5)

const AYUDA_DIVISION: Record<Division, string> = {
  automatica: 'La app elige según tu foco y tus días (recomendado para MTB).',
  cuerpo_completo: 'Todo el cuerpo en cada sesión.',
  superior_inferior: 'Días de piernas y días de tren superior. Mínimo 2 días.',
  empuje_traccion_piernas: 'Piernas, empuje y tracción por separado. Mínimo 3 días.',
}

/** Ajustes avanzados del plan (reglas v2 §2–§10). */
export function AjustesForm({ ajustes, onCambio, focoPrincipal, diasGym, minutosSesion, edad, lesiones }: Props) {
  const a = ajustes
  const set = (c: Partial<AjustesPlan>) => onCambio({ ...a, ...c })
  const def = ajustesPorDefecto()
  const cambiados =
    (Object.keys(def) as (keyof AjustesPlan)[]).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(def[k])).length +
    (a.focoSecundario ? 1 : 0)
  const lesionActual = lesiones.some((l) => l.estado === 'actual')
  const hombroMuneca = lesiones.find((l) => l.estado === 'actual' && (l.zona === 'hombro' || l.zona === 'muneca'))

  function alternarEnfasis(z: ZonaEnfasis) {
    if (a.enfasis.includes(z)) set({ enfasis: a.enfasis.filter((x) => x !== z) })
    else if (a.enfasis.length < 2) set({ enfasis: [...a.enfasis, z] })
  }

  function minutosDia(dia: DiaSemana, v: string) {
    const m = { ...a.minutosPorDia }
    if (v === '') delete m[dia]
    else m[dia] = Number(v)
    set({ minutosPorDia: m })
  }

  return (
    <details className="tarjeta ajustes">
      <summary>
        <strong>Ajustes del plan</strong>
        <span className="tenue"> · {cambiados ? `${cambiados} cambiado${cambiados > 1 ? 's' : ''}` : 'valores recomendados'}</span>
      </summary>
      <div className="formulario">
        <label>
          Tipo de división
          <select value={a.division} onChange={(e) => set({ division: e.target.value as Division })}>
            {(Object.keys(NOMBRE_DIVISION) as Division[]).map((d) => (
              <option key={d} value={d}>
                {NOMBRE_DIVISION[d]}
              </option>
            ))}
          </select>
          <small>{AYUDA_DIVISION[a.division]}</small>
        </label>
        {hombroMuneca && (a.division === 'superior_inferior' || a.division === 'empuje_traccion_piernas') && (
          <p className="aviso">Mientras tengas la lesión actual, el plan usa cuerpo completo.</p>
        )}
        {a.division === 'superior_inferior' && diasGym.length === 2 && (
          <p className="aviso">Con 2 días, las piernas se entrenan una sola vez por semana. Para MTB recomendamos cuerpo completo.</p>
        )}

        <label>
          Foco secundario
          <select value={a.focoSecundario ?? ''} onChange={(e) => set({ focoSecundario: (e.target.value || undefined) as FocoSecundario | undefined })}>
            <option value="">Ninguno</option>
            {SECUNDARIOS.filter((f) => f !== focoPrincipal).map((f) => (
              <option key={f} value={f}>
                {NOMBRE_FOCO[f]}
              </option>
            ))}
          </select>
          <small>Con 3 o más días, la última sesión de la semana se dedica a este foco.</small>
        </label>

        <div>
          <p className="etiqueta">Énfasis por zona (máximo 2)</p>
          <div className="chips-pesos" role="group" aria-label="Énfasis por zona">
            {ZONAS_ENFASIS.map((z) => {
              const on = a.enfasis.includes(z)
              return (
                <button
                  key={z}
                  type="button"
                  className={on ? 'chip activo' : 'chip'}
                  aria-pressed={on}
                  disabled={!on && a.enfasis.length >= 2}
                  onClick={() => alternarEnfasis(z)}
                >
                  {NOMBRE_ENFASIS[z]}
                </button>
              )
            })}
          </div>
          <small className="tenue">Suma una serie a esos ejercicios y un ejercicio extra en hasta 2 sesiones por semana.</small>
        </div>

        <fieldset className="subtarjeta">
          <legend>Variedad</legend>
          <div className="opciones horizontal">
            {(['baja', 'normal', 'alta'] as const).map((v) => (
              <label key={v} className="opcion">
                <input type="radio" name="variedad" checked={a.variedad === v} onChange={() => set({ variedad: v })} />
                {v === 'baja' ? 'Baja' : v === 'normal' ? 'Normal' : 'Alta'}
              </label>
            ))}
          </div>
          <small className="tenue">
            {a.variedad === 'baja'
              ? 'Los ejercicios principales cambian cada 2 bloques y las sesiones se repiten igual todo el bloque.'
              : a.variedad === 'alta'
                ? 'Los accesorios cambian cada 2 semanas de carga; los principales, en cada bloque.'
                : 'Los principales y accesorios cambian en cada bloque; la activación y el core, cada semana.'}
          </small>
        </fieldset>

        <div className="fila">
          <label>
            Calentamiento
            <select value={a.calentamientoMin} onChange={(e) => set({ calentamientoMin: Number(e.target.value) as 5 | 10 })}>
              <option value={5}>5 min</option>
              <option value={10}>10 min</option>
            </select>
          </label>
          <label>
            Vuelta a la calma
            <select value={a.vueltaCalmaMin} onChange={(e) => set({ vueltaCalmaMin: Number(e.target.value) as 0 | 5 | 10 })}>
              <option value={0}>No</option>
              <option value={5}>5 min</option>
              <option value={10}>10 min</option>
            </select>
          </label>
        </div>
        <small className="tenue">Los minutos extra de calentamiento y la vuelta a la calma se descuentan del tiempo de la sesión.</small>

        <div>
          <p className="etiqueta">Minutos por día</p>
          {diasGym.length === 0 && <p className="tenue">Elige tus días de gimnasio en Disponibilidad.</p>}
          <div className="tabla-bici">
            {diasGym.map((dia) => (
              <label key={dia} className="fila-bici">
                <span>{NOMBRE_DIA[dia]}</span>
                <select value={a.minutosPorDia[dia] ?? ''} onChange={(e) => minutosDia(dia, e.target.value)}>
                  <option value="">Igual ({minutosSesion} min)</option>
                  {MINUTOS.map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </div>

        <fieldset className="subtarjeta">
          <legend>Ritmo de progresión</legend>
          <div className="opciones horizontal">
            {(['conservador', 'normal', 'agresivo'] as const).map((r) => (
              <label key={r} className="opcion">
                <input type="radio" name="ritmo" checked={a.ritmo === r} onChange={() => set({ ritmo: r })} />
                {r === 'conservador' ? 'Conservador' : r === 'normal' ? 'Normal' : 'Agresivo'}
              </label>
            ))}
          </div>
          <small className="tenue">
            {a.ritmo === 'conservador'
              ? 'Sube la carga tras 2 semanas seguidas cumpliendo: +2,5 % en piernas y +1,25 % en el resto.'
              : a.ritmo === 'agresivo'
                ? 'Sube +7,5 % en piernas y +5 % en el resto; si fue muy fácil, +10 % / +7,5 %.'
                : 'Sube +5 % en piernas y +2,5 % en el resto cuando completas todo.'}
          </small>
          {a.ritmo === 'agresivo' && ((edad ?? 0) >= 50 || lesionActual) && (
            <p className="aviso">
              {(edad ?? 0) >= 50 ? 'Con 50 años o más' : 'Con una lesión actual'}, el ritmo agresivo se aplica como normal.
            </p>
          )}
        </fieldset>

        <label>
          Descarga
          <select
            value={String(a.descarga)}
            onChange={(e) => set({ descarga: e.target.value === 'automatica' ? 'automatica' : (Number(e.target.value) as 3 | 4 | 5 | 6) })}
          >
            <option value="automatica">Automática (según tu nivel)</option>
            {[3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                Cada {n} semanas de carga
              </option>
            ))}
          </select>
          <small>
            Siempre hay descarga; también se adelanta si el cuerpo lo pide. Topes: 4 semanas con 50 años o más o con ritmo agresivo; 5 en
            nivel avanzado.
          </small>
        </label>

        {cambiados > 0 && (
          <button type="button" onClick={() => onCambio(ajustesPorDefecto())}>
            Volver a los valores recomendados
          </button>
        )}
      </div>
    </details>
  )
}
