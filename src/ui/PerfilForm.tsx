import { useState, type FormEvent } from 'react'
import type { DatosApp, Disciplina, NivelExperiencia, Perfil } from '../domain/types'

interface Props {
  datos: DatosApp
  onCambio: (d: DatosApp) => void
}

const numOpcional = (v: string): number | undefined => (v.trim() === '' ? undefined : Number(v))

export function PerfilForm({ datos, onCambio }: Props) {
  const p = datos.perfil
  const [nombre, setNombre] = useState(p?.nombre ?? '')
  const [disciplina, setDisciplina] = useState<Disciplina>(p?.disciplina ?? 'enduro')
  const [experiencia, setExperiencia] = useState<NivelExperiencia>(p?.experiencia ?? 'avanzado')
  const [peso, setPeso] = useState(p?.pesoKg?.toString() ?? '')
  const [altura, setAltura] = useState(p?.alturaCm?.toString() ?? '')
  const [guardado, setGuardado] = useState(false)

  function guardar(e: FormEvent) {
    e.preventDefault()
    const perfil: Perfil = {
      ...p,
      nombre: nombre.trim(),
      disciplina,
      experiencia,
      pesoKg: numOpcional(peso),
      alturaCm: numOpcional(altura),
    }
    onCambio({ ...datos, perfil })
    setGuardado(true)
  }

  return (
    <form className="tarjeta formulario" onSubmit={guardar}>
      <h2>Perfil</h2>
      <label>
        Nombre
        <input required value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="given-name" />
      </label>
      <label>
        Disciplina
        <select value={disciplina} onChange={(e) => setDisciplina(e.target.value as Disciplina)}>
          <option value="enduro">Enduro</option>
          <option value="downhill">Downhill</option>
          <option value="ambas">Ambas</option>
        </select>
      </label>
      <label>
        Experiencia
        <select value={experiencia} onChange={(e) => setExperiencia(e.target.value as NivelExperiencia)}>
          <option value="intermedio">Intermedio</option>
          <option value="avanzado">Avanzado</option>
          <option value="experto">Experto</option>
        </select>
      </label>
      <label>
        Peso (kg)
        <input type="number" inputMode="decimal" min="30" max="200" step="0.1" value={peso} onChange={(e) => setPeso(e.target.value)} />
      </label>
      <label>
        Altura (cm)
        <input type="number" inputMode="numeric" min="120" max="230" value={altura} onChange={(e) => setAltura(e.target.value)} />
      </label>
      <button type="submit" className="primario">
        Guardar
      </button>
      {guardado && <p role="status">Perfil guardado en este teléfono.</p>}
    </form>
  )
}
