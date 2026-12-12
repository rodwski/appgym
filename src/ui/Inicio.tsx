import { useState } from 'react'
import { DIAS_SEMANA, NOMBRE_DIA, type DatosApp } from '../domain/types'
import { iso } from '../motor/fechas'
import { registrosDePlan } from '../motor/progresion'
import { convieneTest } from '../motor/testCondicion'

interface Props {
  datos: DatosApp
  irA: (p: 'perfil' | 'respaldo' | 'plan' | 'test') => void
}

export function Inicio({ datos, irA }: Props) {
  const plan = datos.planes.at(-1)
  const [hoy] = useState(() => DIAS_SEMANA[(new Date().getDay() + 6) % 7])
  const [hoyIso] = useState(() => iso(new Date()))

  if (!datos.perfil) {
    return (
      <section className="tarjeta">
        <h2>¡Bienvenido!</h2>
        <p>Todavía no hay perfil. Crea el tuyo o restaura un respaldo para empezar.</p>
        <div className="acciones">
          <button type="button" className="primario" onClick={() => irA('perfil')}>
            Crear perfil
          </button>
          <button type="button" onClick={() => irA('respaldo')}>
            Restaurar respaldo
          </button>
        </div>
      </section>
    )
  }

  const sesionHoy = plan?.sesiones.find((s) => s.dia === hoy)
  const regs = plan ? registrosDePlan(datos, plan) : []
  const actuales = datos.salud.lesiones.filter((l) => l.estado === 'actual').length
  const ultimoTest = datos.tests.at(-1)
  const ofrecerTest = convieneTest(datos.tests, hoyIso)

  return (
    <>
      <section className="tarjeta">
        <h2>Hola, {datos.perfil.nombre}</h2>
        <p>
          Lesiones actuales: {actuales} · Sesiones registradas en total: {datos.registros.length}
        </p>
      </section>
      <section className="tarjeta">
        <h2>Plan de la semana</h2>
        {plan ? (
          <>
            {sesionHoy ? (
              <p>
                <strong>Hoy toca:</strong> {sesionHoy.titulo}
              </p>
            ) : (
              <p>Hoy no hay sesión de gimnasio.</p>
            )}
            <ul className="lista">
              {plan.sesiones.map((s) => (
                <li key={s.id}>
                  <strong>{NOMBRE_DIA[s.dia]}:</strong> {s.titulo} ({s.ejercicios.length} ejercicios)
                  {regs.some((r) => r.sesionId === s.id) ? ' ✓' : ''}
                </li>
              ))}
            </ul>
            <div className="acciones">
              <button type="button" className="primario" onClick={() => irA('plan')}>
                Ver plan
              </button>
            </div>
          </>
        ) : (
          <div className="acciones">
            <button type="button" className="primario" onClick={() => irA('plan')}>
              Generar mi plan
            </button>
          </div>
        )}
      </section>
      <section className="tarjeta">
        <h2>Test de condición</h2>
        <p className="tenue">
          {ultimoTest
            ? `Último test: ${ultimoTest.fecha.split('-').reverse().join('/')}. ${ofrecerTest ? 'Ya pasaron 4 semanas: buen momento para repetirlo, ideal al empezar un bloque.' : 'Se recomienda repetirlo cada 4 semanas o más, al empezar un bloque.'}`
            : 'Opcional (25–35 min): calibra tu nivel y tus cargas iniciales con pruebas que se adaptan a tu equipo y tus lesiones.'}
        </p>
        <div className="acciones">
          <button type="button" className={ofrecerTest ? 'primario' : ''} onClick={() => irA('test')}>
            {ultimoTest ? 'Hacer test de condición' : 'Hacer test de condición (opcional)'}
          </button>
        </div>
      </section>
    </>
  )
}
