import { useMemo, useState } from 'react'
import {
  CODIGOS_PRUEBA,
  NOMBRE_NIVEL,
  NOMBRE_ZONA,
  ZONAS,
  type CodigoPrueba,
  type DatosApp,
  type Nivel,
  type ResultadoTest,
  type Zona,
} from '../domain/types'
import { ejercicio } from '../motor/biblioteca'
import { normalizarLesiones } from '../motor/elegibilidad'
import { kitDe } from '../motor/equipo'
import { calentamiento } from '../motor/extras'
import { desdeIso, iso, lunesDe } from '../motor/fechas'
import { generarPlan } from '../motor/generar'
import {
  avisosCalendario,
  consejoIntento,
  guardarTest,
  MIN_FLEXIONES,
  mejorIntento,
  NOMBRE_GRUPO_RM,
  nivelSugerido,
  pruebasPropuestas,
  pruebasRM,
  resultadoPrueba,
  rmConTransferencia,
  TEXTO_SEGURIDAD,
  type Intento,
} from '../motor/testCondicion'

interface Props {
  datos: DatosApp
  onCambio: (d: DatosApp) => void
  onSalir: () => void
}

type Paso = 'inicio' | 'pruebas' | 'rm' | 'resumen'

interface EstadoPrueba {
  valor: string
  /** T1: menos de 5 flexiones → inclinadas. */
  inclinada: boolean
  dolor: Zona | ''
  omitida: boolean
}

interface EstadoRM {
  intentos: { carga: string; reps: string; rpe: number }[]
  dolor: Zona | ''
  omitida: boolean
}

const UNIDAD: Record<string, string> = { reps: 'repeticiones', reps_pierna: 'repeticiones por pierna (la más débil)', segundos: 'segundos' }

const fmtFecha = (f: string) => {
  const [y, m, d] = f.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

function SelectorDolor({ valor, onCambio }: { valor: Zona | ''; onCambio: (z: Zona | '') => void }) {
  return (
    <label>
      ¿Dolor?
      <select value={valor} onChange={(e) => onCambio(e.target.value as Zona | '')}>
        <option value="">Sin dolor</option>
        {ZONAS.map((z) => (
          <option key={z} value={z}>
            Dolor en {NOMBRE_ZONA[z]} (se omite)
          </option>
        ))}
      </select>
    </label>
  )
}

export function TestCondicion({ datos, onCambio, onSalir }: Props) {
  const [paso, setPaso] = useState<Paso>('inicio')
  const [guardado, setGuardado] = useState<string | null>(null)
  const [hoy] = useState(() => iso(new Date()))
  const perfil = datos.perfil
  const kit = kitDe(datos)
  const lesiones = useMemo(() => normalizarLesiones(datos.salud.lesiones), [datos.salud.lesiones])
  const propuestas = useMemo(() => pruebasPropuestas(kit, lesiones), [kit, lesiones])
  const pruebasPesas = useMemo(() => (perfil ? pruebasRM(kit, lesiones, perfil.nivel, perfil.edad) : []), [kit, lesiones, perfil])

  const [estP, setEstP] = useState<Record<CodigoPrueba, EstadoPrueba>>(
    () => Object.fromEntries(CODIGOS_PRUEBA.map((c) => [c, { valor: '', inclinada: false, dolor: '', omitida: false }])) as Record<CodigoPrueba, EstadoPrueba>,
  )
  const [estRM, setEstRM] = useState<Record<string, EstadoRM>>({})
  const rmDe = (id: string, rpe: number): EstadoRM => estRM[id] ?? { intentos: [{ carga: '', reps: '', rpe }], dolor: '', omitida: false }
  const cambiarP = (c: CodigoPrueba, x: Partial<EstadoPrueba>) => setEstP((e) => ({ ...e, [c]: { ...e[c], ...x } }))
  const cambiarRM = (id: string, rpe: number, x: Partial<EstadoRM>) => setEstRM((e) => ({ ...e, [id]: { ...rmDe(id, rpe), ...x } }))

  const [eleccionNivel, setEleccionNivel] = useState<'sugerido' | 'mantener'>('sugerido')
  const [aplicarCargas, setAplicarCargas] = useState(true)

  if (!perfil) {
    return (
      <section className="tarjeta">
        <h2>Test de condición</h2>
        <p>Primero crea tu perfil.</p>
        <button type="button" onClick={onSalir}>
          Volver
        </button>
      </section>
    )
  }

  // ── Resultado armado con lo anotado ──
  const resultado: ResultadoTest = (() => {
    const pruebas = {} as ResultadoTest['pruebas']
    const dolor = new Set<Zona>()
    for (const p of propuestas) {
      const e = estP[p.codigo]
      if (e.dolor) dolor.add(e.dolor)
      const v = Number(e.valor)
      if (!p.opcion || e.omitida || e.dolor || e.valor.trim() === '' || !Number.isFinite(v)) {
        pruebas[p.codigo] = null
        continue
      }
      const id = p.codigo === 'T1' && e.inclinada && p.alternativaInclinada ? p.alternativaInclinada.ejercicioId : p.opcion.ejercicioId
      pruebas[p.codigo] = resultadoPrueba(p, id, v)
    }
    const rm: ResultadoTest['rm'] = {}
    for (const p of pruebasPesas) {
      const e = rmDe(p.ejercicioId, p.rpeObjetivo)
      if (e.dolor) dolor.add(e.dolor)
      if (e.omitida || e.dolor) continue
      const intentos: Intento[] = e.intentos
        .filter((i) => i.carga.trim() !== '' && i.reps.trim() !== '')
        .map((i) => ({ cargaKg: Number(i.carga), reps: Number(i.reps), rpe: i.rpe }))
      const m = mejorIntento(intentos)
      if (m) rm[p.ejercicioId] = m
    }
    return { fecha: hoy, pruebas, rm, nivelSugerido: nivelSugerido(pruebas, perfil.nivel), ...(dolor.size ? { dolor: [...dolor] } : {}) }
  })()

  const sugerido = resultado.nivelSugerido
  const cambiaNivel = sugerido && sugerido !== perfil.nivel
  const nivelFinal: Nivel = cambiaNivel && eleccionNivel === 'sugerido' ? sugerido : perfil.nivel
  const rmTotal = rmConTransferencia(resultado.rm)
  const hayRM = Object.keys(resultado.rm).length > 0

  function guardar() {
    const nuevo = guardarTest(datos, resultado, { nivel: cambiaNivel && eleccionNivel === 'sugerido' ? sugerido : undefined, aplicarCargas: aplicarCargas && hayRM })
    onCambio(nuevo)
    const partes = ['Test guardado.']
    if (cambiaNivel && eleccionNivel === 'sugerido') partes.push(`Tu nivel ahora es ${NOMBRE_NIVEL[sugerido].toLowerCase()}.`)
    if (aplicarCargas && hayRM) partes.push('Las cargas del test se usan desde el plan siguiente.')
    if ((cambiaNivel && eleccionNivel === 'sugerido') || (aplicarCargas && hayRM))
      partes.push('Si quieres usarlas ya, en Plan toca «Reiniciar semana».')
    setGuardado(partes.join(' '))
    setPaso('inicio')
  }

  // ── Pantallas ──
  if (paso === 'inicio') {
    const avisos = avisosCalendario(datos, hoy)
    const cal = calentamiento(10, 'F1', { kit, nivel: perfil.nivel, lesiones }, new Set())
    return (
      <>
        <section className="tarjeta">
          <h2>Test de condición</h2>
          {guardado && <p className="aviso">{guardado}</p>}
          <p>
            Opcional y repetible. Con 5 pruebas cortas de peso corporal te sugerimos un nivel, y con hasta 3 pruebas con pesas calculamos tus cargas
            iniciales. Tú confirmas antes de aplicar nada. Dura 25–35 min.
          </p>
          <p className="aviso">
            <strong>Antes de empezar:</strong> {TEXTO_SEGURIDAD}
          </p>
          {avisos.length > 0 && (
            <ul className="avisos">
              {avisos.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
          <p className="tenue">No lo hagas el día anterior ni el mismo día que bici fuerte, ni en semana de carrera. Puede reemplazar una sesión de la semana.</p>
          <h3>Calentamiento (10 min)</h3>
          <ul className="lista-extra">
            {(cal?.items ?? [])
              .filter((i) => !i.texto.startsWith('Después'))
              .map((i) => (
                <li key={i.texto}>{i.texto}</li>
              ))}
            <li>Luego 2–3 series suaves del primer ejercicio de cada prueba.</li>
          </ul>
          <div className="acciones">
            <button type="button" className="primario" onClick={() => setPaso('pruebas')}>
              Empezar el test
            </button>
            <button type="button" onClick={onSalir}>
              Volver
            </button>
          </div>
        </section>
        {datos.tests.length > 0 && (
          <section className="tarjeta">
            <h2>Historial</h2>
            <ul className="lista-simple">
              {[...datos.tests].reverse().map((t, k) => {
                const hechas = CODIGOS_PRUEBA.filter((c) => t.pruebas[c])
                return (
                  <li key={`${t.fecha}-${k}`} className="historial-test">
                    <div>
                      <strong>{fmtFecha(t.fecha)}</strong>
                      <br />
                      <small>
                        {hechas.length} prueba{hechas.length === 1 ? '' : 's'} · nivel sugerido: {t.nivelSugerido ? NOMBRE_NIVEL[t.nivelSugerido] : 'sin cambio'}
                        {t.nivelConfirmado ? ` · usado: ${NOMBRE_NIVEL[t.nivelConfirmado]}` : ''}
                        {t.rmAplicado ? ` · cargas aplicadas (${Object.keys(t.rm).length} con pesas)` : ''}
                      </small>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </>
    )
  }

  if (paso === 'pruebas') {
    return (
      <section className="tarjeta formulario test-condicion">
        <h2>1. Pruebas de peso corporal</h2>
        <p className="tenue">Pausa de 2–3 min entre pruebas. Para 1–2 repeticiones antes de que la técnica se rompa. Si duele, para y márcalo.</p>
        {propuestas.map((p) => {
          const e = estP[p.codigo]
          if (!p.opcion) {
            return (
              <fieldset key={p.codigo} className="subtarjeta">
                <legend>
                  {p.codigo} {p.nombre}
                </legend>
                <p className="tenue">{p.motivo}</p>
              </fieldset>
            )
          }
          const usarInclinada = p.codigo === 'T1' && e.inclinada && p.alternativaInclinada
          const op = usarInclinada ? p.alternativaInclinada! : p.opcion
          const ej = ejercicio(op.ejercicioId)
          const v = Number(e.valor)
          const sugerirInclinada =
            p.codigo === 'T1' && !e.inclinada && p.alternativaInclinada && e.valor.trim() !== '' && Number.isFinite(v) && v < MIN_FLEXIONES
          return (
            <fieldset key={p.codigo} className="subtarjeta">
              <legend>
                {p.codigo} {p.nombre}: {ej.nombre}
              </legend>
              {p.motivo && <p className="tenue">{p.motivo}</p>}
              <p className="tenue">{op.como}</p>
              {p.precaucion.length > 0 && (
                <p className="aviso">
                  Cuida tu {p.precaucion.map((z) => NOMBRE_ZONA[z]).join(' y ')}: tope de {p.tope} y detente si aparece dolor.
                </p>
              )}
              {usarInclinada && <p className="aviso">Con flexiones inclinadas la prueba puntúa 0 (sirve de referencia para la próxima vez).</p>}
              <div className="fila">
                <label>
                  {UNIDAD[op.unidad]} (máx. {p.tope})
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max={p.tope}
                    value={e.valor}
                    disabled={e.omitida || !!e.dolor}
                    onChange={(x) => cambiarP(p.codigo, { valor: x.target.value })}
                  />
                </label>
                <SelectorDolor valor={e.dolor} onCambio={(dolor) => cambiarP(p.codigo, { dolor })} />
              </div>
              {sugerirInclinada && (
                <div className="aviso">
                  Menos de {MIN_FLEXIONES} flexiones: descansa 2 min y haz flexiones inclinadas.{' '}
                  <button type="button" onClick={() => cambiarP('T1', { inclinada: true, valor: '' })}>
                    Pasar a inclinadas
                  </button>
                </div>
              )}
              <label className="opcion">
                <input type="checkbox" checked={e.omitida} onChange={(x) => cambiarP(p.codigo, { omitida: x.target.checked })} />
                No la hago
              </label>
            </fieldset>
          )
        })}
        <div className="acciones">
          <button type="button" className="primario" onClick={() => setPaso(pruebasPesas.length ? 'rm' : 'resumen')}>
            {pruebasPesas.length ? 'Siguiente: pruebas con pesas' : 'Ver resultado'}
          </button>
          <button type="button" onClick={() => setPaso('inicio')}>
            Atrás
          </button>
        </div>
      </section>
    )
  }

  if (paso === 'rm') {
    return (
      <section className="tarjeta formulario test-condicion">
        <h2>2. Pruebas con pesas (opcional)</h2>
        <p className="tenue">
          Calculan tus cargas iniciales, no el nivel. Por ejercicio: 2 series de aproximación (10 rep livianas y 5 medianas). Después elige una carga que
          te permita 5–8 repeticiones dejando 2 en reserva. 3 min de pausa entre intentos. Nunca al fallo: si la técnica se rompe o duele, termina esa
          prueba.
        </p>
        {pruebasPesas.map((p) => {
          const e = rmDe(p.ejercicioId, p.rpeObjetivo)
          const ej = ejercicio(p.ejercicioId)
          const ultimo = e.intentos.at(-1)!
          const hecho = ultimo.carga.trim() !== '' && ultimo.reps.trim() !== ''
          const mejor = mejorIntento(
            e.intentos.filter((i) => i.carga.trim() !== '' && i.reps.trim() !== '').map((i) => ({ cargaKg: Number(i.carga), reps: Number(i.reps), rpe: i.rpe })),
          )
          return (
            <fieldset key={p.ejercicioId} className="subtarjeta">
              <legend>
                {NOMBRE_GRUPO_RM[p.grupo]}: {ej.nombre}
              </legend>
              <p className="tenue">
                Hasta {p.maxIntentos} intentos · RPE objetivo {p.rpeObjetivo} (deja {10 - p.rpeObjetivo} en reserva)
                {Number.isFinite(p.maxKg) ? ` · tu equipo llega a ${p.maxKg} kg` : ''}
                {p.pieza === 'mancuernas' || p.pieza === 'kettlebell' ? ' · anota el peso de una pesa' : ''}
              </p>
              {p.precaucion.length > 0 && <p className="aviso">Cuida tu {p.precaucion.map((z) => NOMBRE_ZONA[z]).join(' y ')}: por eso dejas 3 en reserva.</p>}
              {e.intentos.map((i, k) => (
                <div key={k} className="fila">
                  <label>
                    Intento {k + 1}: kg
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      min="0"
                      value={i.carga}
                      disabled={e.omitida || !!e.dolor}
                      onChange={(x) => cambiarRM(p.ejercicioId, p.rpeObjetivo, { intentos: e.intentos.map((y, j) => (j === k ? { ...y, carga: x.target.value } : y)) })}
                    />
                  </label>
                  <label>
                    Reps
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      value={i.reps}
                      disabled={e.omitida || !!e.dolor}
                      onChange={(x) => cambiarRM(p.ejercicioId, p.rpeObjetivo, { intentos: e.intentos.map((y, j) => (j === k ? { ...y, reps: x.target.value } : y)) })}
                    />
                  </label>
                  <label>
                    RPE
                    <select
                      value={i.rpe}
                      disabled={e.omitida || !!e.dolor}
                      onChange={(x) => cambiarRM(p.ejercicioId, p.rpeObjetivo, { intentos: e.intentos.map((y, j) => (j === k ? { ...y, rpe: Number(x.target.value) } : y)) })}
                    >
                      {[5, 6, 7, 8, 9, 10].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ))}
              {hecho && !e.omitida && !e.dolor && <p className="tenue">{consejoIntento({ cargaKg: Number(ultimo.carga), reps: Number(ultimo.reps), rpe: ultimo.rpe }, p.maxKg)}</p>}
              {mejor && !e.omitida && !e.dolor && (
                <p className="tenue">
                  Se usa {mejor.cargaKg} kg × {mejor.reps} → RM estimado {mejor.rmEstKg} kg.
                </p>
              )}
              <div className="fila">
                <SelectorDolor valor={e.dolor} onCambio={(dolor) => cambiarRM(p.ejercicioId, p.rpeObjetivo, { dolor })} />
              </div>
              <div className="acciones">
                {hecho && e.intentos.length < p.maxIntentos && !e.omitida && !e.dolor && (
                  <button type="button" onClick={() => cambiarRM(p.ejercicioId, p.rpeObjetivo, { intentos: [...e.intentos, { carga: '', reps: '', rpe: p.rpeObjetivo }] })}>
                    Otro intento
                  </button>
                )}
              </div>
              <label className="opcion">
                <input type="checkbox" checked={e.omitida} onChange={(x) => cambiarRM(p.ejercicioId, p.rpeObjetivo, { omitida: x.target.checked })} />
                No la hago
              </label>
            </fieldset>
          )
        })}
        <div className="acciones">
          <button type="button" className="primario" onClick={() => setPaso('resumen')}>
            Ver resultado
          </button>
          <button type="button" onClick={() => setPaso('pruebas')}>
            Atrás
          </button>
        </div>
      </section>
    )
  }

  // ── Resumen y confirmación ──
  const hechas = CODIGOS_PRUEBA.filter((c) => resultado.pruebas[c])
  const promedio = hechas.length ? hechas.reduce((a, c) => a + resultado.pruebas[c]!.puntaje, 0) / hechas.length : 0
  const vista = (() => {
    if (!hayRM) return []
    try {
      const d = guardarTest(datos, resultado, { nivel: nivelFinal !== perfil.nivel ? nivelFinal : undefined, aplicarCargas: true })
      const plan = generarPlan(d, { semanaInicio: lunesDe(desdeIso(hoy)) })
      const vistos = new Map<string, number>()
      for (const s of plan.sesiones) for (const ep of s.ejercicios) if (ep.cargaKg && rmTotal[ep.ejercicioId] !== undefined && !vistos.has(ep.ejercicioId)) vistos.set(ep.ejercicioId, ep.cargaKg)
      return [...vistos]
    } catch {
      return []
    }
  })()

  return (
    <section className="tarjeta formulario test-condicion">
      <h2>3. Resultado</h2>
      <ul className="lista-simple">
        {propuestas.map((p) => {
          const r = resultado.pruebas[p.codigo]
          return (
            <li key={p.codigo}>
              <span>
                {p.codigo} {p.nombre}
                {r ? `: ${ejercicio(r.ejercicioId).nombre.toLowerCase()} ${r.valor}` : ''}
              </span>
              <strong>{r ? `${r.puntaje} / 2` : 'omitida'}</strong>
            </li>
          )
        })}
      </ul>
      {sugerido ? (
        <>
          <p>
            Promedio {promedio.toFixed(2).replace('.', ',')}.{' '}
            {cambiaNivel ? (
              <strong>Sugerimos nivel {NOMBRE_NIVEL[sugerido].toLowerCase()}. ¿Lo usamos?</strong>
            ) : (
              <strong>Tu nivel {NOMBRE_NIVEL[perfil.nivel].toLowerCase()} coincide con el test.</strong>
            )}
          </p>
          {cambiaNivel && (
            <div className="opciones">
              <label className="opcion">
                <input type="radio" name="nivel" checked={eleccionNivel === 'sugerido'} onChange={() => setEleccionNivel('sugerido')} />
                Sí, usar {NOMBRE_NIVEL[sugerido].toLowerCase()} desde el plan siguiente
              </label>
              <label className="opcion">
                <input type="radio" name="nivel" checked={eleccionNivel === 'mantener'} onChange={() => setEleccionNivel('mantener')} />
                No, mantener {NOMBRE_NIVEL[perfil.nivel].toLowerCase()}
              </label>
            </div>
          )}
        </>
      ) : (
        <p className="tenue">Hacen falta al menos 3 pruebas para sugerir un nivel: se mantiene {NOMBRE_NIVEL[perfil.nivel].toLowerCase()}.</p>
      )}

      {hayRM && (
        <>
          <h3>Cargas iniciales</h3>
          <ul className="lista-simple">
            {Object.entries(resultado.rm).map(([id, r]) => (
              <li key={id}>
                <span>{ejercicio(id).nombre}</span>
                <span>RM ≈ {r.rmEstKg} kg</span>
              </li>
            ))}
          </ul>
          {vista.length > 0 && (
            <>
              <p className="tenue">Con tu plan actual, la primera semana quedaría así (redondeado a tu equipo):</p>
              <ul className="lista-simple">
                {vista.map(([id, kg]) => (
                  <li key={id}>
                    <span>{ejercicio(id).nombre}</span>
                    <strong>{kg} kg</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="tenue">
            También sirve para {Object.keys(rmTotal).length - Object.keys(resultado.rm).length} ejercicios parecidos. Los demás empiezan con una carga que
            elijas tú (RPE ~7).
          </p>
          <label className="opcion">
            <input type="checkbox" checked={aplicarCargas} onChange={(e) => setAplicarCargas(e.target.checked)} />
            Usar estas cargas en el plan
          </label>
        </>
      )}
      {resultado.dolor && (
        <p className="aviso">
          Marcaste dolor en {resultado.dolor.map((z) => NOMBRE_ZONA[z]).join(', ')}: al guardar queda como lesión actual y el plan sacará los ejercicios
          que la cargan. Si sigue, consulta a un profesional de la salud.
        </p>
      )}
      <div className="acciones">
        <button type="button" className="primario" onClick={guardar} disabled={!hechas.length && !hayRM && !resultado.dolor}>
          Guardar
        </button>
        <button type="button" onClick={() => setPaso(pruebasPesas.length ? 'rm' : 'pruebas')}>
          Atrás
        </button>
      </div>
    </section>
  )
}
