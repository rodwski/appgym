import { useRef, useState, type ChangeEvent } from 'react'
import { datosEjemplo } from '../domain/ejemplo'
import { datosVacios, type DatosApp } from '../domain/types'
import { ErrorRespaldo, nombreArchivoRespaldo, parsearRespaldo, serializarRespaldo } from '../storage/respaldo'

interface Props {
  datos: DatosApp
  onReemplazar: (d: DatosApp) => void
}

function descargar(texto: string, nombre: string) {
  const blob = new Blob([texto], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Fecha del último respaldo exportado (solo para el recordatorio; se guarda aparte de los datos). */
const CLAVE_ULTIMO = 'appgym:ultimoRespaldo'
const DIAS_AVISO = 7

function diasDesdeRespaldo(): number | null {
  try {
    const t = localStorage.getItem(CLAVE_ULTIMO)
    return t ? Math.floor((Date.now() - Number(t)) / 86_400_000) : null
  } catch {
    return null
  }
}

function anotarRespaldo() {
  try {
    localStorage.setItem(CLAVE_ULTIMO, String(Date.now()))
  } catch {
    /* sin almacenamiento */
  }
}

export function Respaldo({ datos, onReemplazar }: Props) {
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [dias, setDias] = useState(diasDesdeRespaldo)

  function exportar() {
    descargar(serializarRespaldo(datos), nombreArchivoRespaldo())
    anotarRespaldo()
    setDias(0)
    setMensaje({ tipo: 'ok', texto: 'Respaldo descargado. Guárdalo en Drive o donde prefieras.' })
  }

  async function compartir() {
    const nombre = nombreArchivoRespaldo()
    const archivo = new File([serializarRespaldo(datos)], nombre, { type: 'application/json' })
    try {
      await navigator.share({ files: [archivo], title: 'Respaldo APPGYM' })
      anotarRespaldo()
      setDias(0)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') exportar()
    }
  }

  async function importar(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    try {
      const nuevos = parsearRespaldo(await archivo.text())
      if (datos.perfil && !confirm('Esto reemplazará los datos actuales de este teléfono. ¿Continuar?')) return
      onReemplazar(nuevos)
      setMensaje({ tipo: 'ok', texto: 'Respaldo restaurado correctamente.' })
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof ErrorRespaldo ? err.message : 'No se pudo leer el archivo.',
      })
    }
  }

  function cargarEjemplo() {
    if (datos.perfil && !confirm('Esto reemplazará los datos actuales por un perfil de ejemplo. ¿Continuar?')) return
    onReemplazar(datosEjemplo())
    setMensaje({ tipo: 'ok', texto: 'Perfil de ejemplo cargado.' })
  }

  function borrarTodo() {
    if (!confirm('¿Borrar todos los datos de este teléfono? Exporta un respaldo antes.')) return
    onReemplazar(datosVacios())
    setMensaje({ tipo: 'ok', texto: 'Datos borrados.' })
  }

  const puedeCompartir = typeof navigator !== 'undefined' && 'canShare' in navigator

  return (
    <section className="tarjeta" id="respaldo">
      <h2>Respaldo</h2>
      <p>Tus datos viven solo en este teléfono. Exporta un respaldo de vez en cuando.</p>
      {datos.perfil && (dias === null || dias > DIAS_AVISO) && (
        <p className="aviso">
          {dias === null ? 'Todavía no exportaste un respaldo desde este teléfono.' : `Hace ${dias} días que no exportas un respaldo.`}
        </p>
      )}
      <div className="acciones columna">
        <button type="button" className="primario" onClick={exportar}>
          Exportar respaldo (JSON)
        </button>
        {puedeCompartir && (
          <button type="button" onClick={compartir}>
            Compartir respaldo…
          </button>
        )}
        <button type="button" onClick={() => inputRef.current?.click()}>
          Importar respaldo
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={importar}
          data-testid="input-importar"
        />
        <button type="button" onClick={cargarEjemplo}>
          Cargar perfil de ejemplo
        </button>
        <button type="button" className="peligro" onClick={borrarTodo}>
          Borrar todos los datos
        </button>
      </div>
      {mensaje && (
        <p role={mensaje.tipo === 'error' ? 'alert' : 'status'} className={`mensaje ${mensaje.tipo}`}>
          {mensaje.texto}
        </p>
      )}
    </section>
  )
}
