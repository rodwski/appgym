import { useEffect, useState } from 'react'
import type { DatosApp } from './domain/types'
import { cargarDatos, guardarDatos, pedirAlmacenamientoPersistente } from './storage/almacen'
import { AjustesAviso } from './ui/AjustesAviso'
import { Inicio } from './ui/Inicio'
import { PerfilForm } from './ui/PerfilForm'
import { PlanVista } from './ui/PlanVista'
import { Respaldo } from './ui/Respaldo'
import { TestCondicion } from './ui/TestCondicion'

type Pestana = 'inicio' | 'plan' | 'perfil' | 'respaldo' | 'test'

const PESTANAS: { id: Pestana; etiqueta: string }[] = [
  { id: 'inicio', etiqueta: 'Inicio' },
  { id: 'plan', etiqueta: 'Plan' },
  { id: 'perfil', etiqueta: 'Perfil' },
  { id: 'respaldo', etiqueta: 'Respaldo' },
]

export default function App() {
  const [datos, setDatos] = useState<DatosApp>(() => cargarDatos())
  const [pestana, setPestana] = useState<Pestana>('inicio')

  useEffect(() => {
    guardarDatos(datos)
  }, [datos])

  useEffect(() => {
    void pedirAlmacenamientoPersistente()
  }, [])

  return (
    <div className="app">
      <header className="cabecera">
        <h1>APPGYM</h1>
        <p className="subtitulo">Gimnasio para enduro y downhill</p>
      </header>

      <main className="contenido">
        {pestana === 'inicio' && (
          <Inicio
            datos={datos}
            irA={(p) => {
              setPestana(p)
              window.scrollTo({ top: 0 })
            }}
          />
        )}
        {pestana === 'test' && <TestCondicion datos={datos} onCambio={setDatos} onSalir={() => setPestana('inicio')} />}
        {pestana === 'plan' && <PlanVista datos={datos} onCambio={setDatos} irAPerfil={() => setPestana('perfil')} />}
        {pestana === 'perfil' && (
          <>
            <PerfilForm datos={datos} onCambio={setDatos} />
            <AjustesAviso valor={datos.temporizador} onCambio={(t) => setDatos((d) => ({ ...d, temporizador: t }))} />
          </>
        )}
        {pestana === 'respaldo' && <Respaldo datos={datos} onReemplazar={setDatos} />}
      </main>

      <nav className="navegacion" aria-label="Secciones">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={pestana === p.id ? 'activa' : ''}
            aria-current={pestana === p.id ? 'page' : undefined}
            onClick={() => {
              setPestana(p.id)
              window.scrollTo({ top: 0 })
            }}
          >
            {p.etiqueta}
          </button>
        ))}
      </nav>
    </div>
  )
}
