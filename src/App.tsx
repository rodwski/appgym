import { CalendarDays, House, UserRound, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { DatosApp } from './domain/types'
import { cargarDatos, guardarDatos, pedirAlmacenamientoPersistente } from './storage/almacen'
import { AjustesAviso } from './ui/AjustesAviso'
import { Apariencia } from './ui/Apariencia'
import { Inicio } from './ui/Inicio'
import { PerfilForm } from './ui/PerfilForm'
import { PlanVista } from './ui/PlanVista'
import { Respaldo } from './ui/Respaldo'
import { aplicarTema, temaGuardado, type Tema } from './ui/tema'
import { TestCondicion } from './ui/TestCondicion'

type Pestana = 'inicio' | 'plan' | 'perfil' | 'test'
type Destino = Pestana | 'respaldo'

const PESTANAS: { id: Pestana; etiqueta: string; Icono: LucideIcon }[] = [
  { id: 'inicio', etiqueta: 'Inicio', Icono: House },
  { id: 'plan', etiqueta: 'Plan', Icono: CalendarDays },
  { id: 'perfil', etiqueta: 'Perfil', Icono: UserRound },
]

export default function App() {
  const [datos, setDatos] = useState<DatosApp>(() => cargarDatos())
  const [pestana, setPestana] = useState<Pestana>('inicio')
  const [tema, setTema] = useState<Tema>(() => temaGuardado())
  /** Sesión que se abre directo en modo «sesión en curso» al ir al Plan desde Inicio. */
  const [abrirSesion, setAbrirSesion] = useState<{ id: string; n: number } | null>(null)

  useEffect(() => {
    guardarDatos(datos)
  }, [datos])

  useEffect(() => {
    void pedirAlmacenamientoPersistente()
  }, [])

  useEffect(() => {
    aplicarTema(tema)
  }, [tema])

  function irA(p: Destino) {
    if (p === 'respaldo') {
      setPestana('perfil')
      // Respaldo vive dentro de Perfil: se baja hasta esa tarjeta.
      setTimeout(() => document.getElementById('respaldo')?.scrollIntoView({ block: 'start' }), 0)
      return
    }
    setPestana(p)
    window.scrollTo({ top: 0 })
  }

  return (
    <div className="app">
      <main className="contenido">
        {pestana === 'inicio' && (
          <Inicio
            datos={datos}
            irA={irA}
            onEmpezar={(id) => {
              setAbrirSesion((a) => ({ id, n: (a?.n ?? 0) + 1 }))
              irA('plan')
            }}
          />
        )}
        {pestana === 'test' && <TestCondicion datos={datos} onCambio={setDatos} onSalir={() => setPestana('inicio')} />}
        {pestana === 'plan' && (
          <PlanVista
            key={abrirSesion?.n ?? 0}
            datos={datos}
            onCambio={setDatos}
            irAPerfil={() => irA('perfil')}
            abrirSesion={abrirSesion?.id}
          />
        )}
        {pestana === 'perfil' && (
          <>
            <PerfilForm datos={datos} onCambio={setDatos} />
            <Apariencia tema={tema} onCambio={setTema} />
            <AjustesAviso valor={datos.temporizador} onCambio={(t) => setDatos((d) => ({ ...d, temporizador: t }))} />
            <Respaldo datos={datos} onReemplazar={setDatos} />
          </>
        )}
      </main>

      <nav className="navegacion" aria-label="Secciones">
        {PESTANAS.map(({ id, etiqueta, Icono }) => {
          const activa = pestana === id || (id === 'inicio' && pestana === 'test')
          return (
            <button
              key={id}
              type="button"
              className={activa ? 'activa' : ''}
              aria-current={activa ? 'page' : undefined}
              onClick={() => {
                setAbrirSesion(null)
                irA(id)
              }}
            >
              <span className="pastilla" aria-hidden="true">
                <Icono />
              </span>
              {etiqueta}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
