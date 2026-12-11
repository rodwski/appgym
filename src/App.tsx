import { useEffect, useState } from 'react'
import type { DatosApp } from './domain/types'
import { cargarDatos, guardarDatos, pedirAlmacenamientoPersistente } from './storage/almacen'
import { Inicio } from './ui/Inicio'
import { PerfilForm } from './ui/PerfilForm'
import { Respaldo } from './ui/Respaldo'

type Pestana = 'inicio' | 'perfil' | 'respaldo'

const PESTANAS: { id: Pestana; etiqueta: string }[] = [
  { id: 'inicio', etiqueta: 'Inicio' },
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
        {pestana === 'inicio' && <Inicio datos={datos} irA={setPestana} />}
        {pestana === 'perfil' && <PerfilForm datos={datos} onCambio={setDatos} />}
        {pestana === 'respaldo' && <Respaldo datos={datos} onReemplazar={setDatos} />}
      </main>

      <nav className="navegacion" aria-label="Secciones">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={pestana === p.id ? 'activa' : ''}
            aria-current={pestana === p.id ? 'page' : undefined}
            onClick={() => setPestana(p.id)}
          >
            {p.etiqueta}
          </button>
        ))}
      </nav>
    </div>
  )
}
