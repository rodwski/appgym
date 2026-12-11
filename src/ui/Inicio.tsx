import { NOMBRE_DIA, type DatosApp } from '../domain/types'

interface Props {
  datos: DatosApp
  irA: (p: 'perfil' | 'respaldo') => void
}

export function Inicio({ datos, irA }: Props) {
  const plan = datos.planes.at(-1)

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

  return (
    <>
      <section className="tarjeta">
        <h2>Hola, {datos.perfil.nombre}</h2>
        <p>
          Lesiones registradas: {datos.salud.lesiones.filter((l) => l.estado !== 'resuelta').length} · Sesiones
          registradas: {datos.registros.length}
        </p>
      </section>
      <section className="tarjeta">
        <h2>Plan de la semana</h2>
        {plan ? (
          <ul className="lista">
            {plan.sesiones.map((s) => (
              <li key={s.dia}>
                <strong>{NOMBRE_DIA[s.dia]}:</strong> {s.titulo} ({s.ejercicios.length} ejercicios)
              </li>
            ))}
          </ul>
        ) : (
          <p>El generador de planes llegará en la próxima versión.</p>
        )}
      </section>
    </>
  )
}
