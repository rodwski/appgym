import { ESPACIO_AGREGADO, personalizacionVacia, type CambioSesion, type DatosApp, type DiaSemana, type FocoPrincipal, type Lesion, type LugarEntreno, type Personalizacion, type Zona } from './types'

type Crudo = Record<string, unknown>
const obj = (v: unknown): Crudo | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Crudo) : null)

const ZONA_V1: Record<string, Zona | undefined> = {
  rodilla: 'rodilla',
  hombro: 'hombro',
  espalda_baja: 'lumbar',
  muneca: 'muneca',
  tobillo: 'tobillo',
  cuello: 'cuello',
}

/**
 * v1 → v2. Criterio conservador: lesiones activas, en recuperación o crónicas pasan a "actual"
 * o "pasada" sin perder la descripción; los días en bici sin tipo se marcan como "fuerte".
 * v1 no tenía generador, así que sus planes y registros (solo de ejemplo) no se migran.
 */
/** Datos con el formato v2 (sin cambios a mano). */
export type DatosV2 = Omit<DatosApp, 'version' | 'personalizacion'> & { version: 2 }

export function migrarV1(d: Crudo): DatosV2 {
  const notas: string[] = []
  const salud = obj(d.salud) ?? {}
  if (typeof salud.notas === 'string' && salud.notas) notas.push(salud.notas)
  const lesiones: Lesion[] = []
  for (const l of Array.isArray(salud.lesiones) ? salud.lesiones : []) {
    const x = obj(l)
    if (!x) continue
    const zona = ZONA_V1[String(x.zona)]
    const desc = typeof x.descripcion === 'string' ? x.descripcion : ''
    if (!zona) {
      notas.push(`Lesión en ${String(x.zona)}${desc ? `: ${desc}` : ''} (${String(x.estado)})`)
      continue
    }
    lesiones.push({
      id: typeof x.id === 'string' ? x.id : `lesion-${lesiones.length + 1}`,
      zona,
      estado: x.estado === 'activa' || x.estado === 'en_recuperacion' ? 'actual' : 'pasada',
      lado: (['izquierdo', 'derecho', 'ambos', 'no_aplica'].includes(String(x.lado)) ? x.lado : 'no_aplica') as Lesion['lado'],
      descripcion: desc,
    })
  }

  const p = obj(d.perfil)
  const amb = obj(d.ambiente)
  const foco = obj(d.foco)
  const disp = obj(d.disponibilidad)
  const objetivos = Array.isArray(foco?.objetivos) ? (foco!.objetivos as string[]) : []
  const lugar: LugarEntreno = amb?.lugar === 'gimnasio' ? 'gimnasio' : 'casa'

  return {
    version: 2,
    perfil: p
      ? {
          nombre: String(p.nombre ?? ''),
          pesoKg: typeof p.pesoKg === 'number' ? p.pesoKg : undefined,
          alturaCm: typeof p.alturaCm === 'number' ? p.alturaCm : undefined,
          disciplina: (['enduro', 'downhill', 'ambas'].includes(String(p.disciplina)) ? p.disciplina : 'enduro') as 'enduro',
          nivel: 'intermedio',
        }
      : null,
    salud: { lesiones, notas: notas.length ? notas.join('\n') : undefined },
    bicicleta: (obj(d.bicicleta) as DatosApp['bicicleta']) ?? null,
    ambiente: amb ? { lugar } : null,
    foco: foco
      ? {
          focoPrincipal: (objetivos[0] as FocoPrincipal) ?? 'fuerza',
          fechaCarrera: typeof foco.proximaCarrera === 'string' ? foco.proximaCarrera : undefined,
        }
      : null,
    disponibilidad: disp
      ? {
          diasGym: (Array.isArray(disp.diasGym) ? disp.diasGym : []) as DiaSemana[],
          minutosSesion: typeof disp.minutosPorSesion === 'number' ? disp.minutosPorSesion : 60,
          diasBici: ((Array.isArray(disp.diasBici) ? disp.diasBici : []) as DiaSemana[]).map((dia) => ({ dia, tipo: 'fuerte' as const })),
        }
      : null,
    planes: [],
    registros: [],
    videos: {},
  }
}

/** v2 → v3: agrega los cambios a mano vacíos; el plan y el historial quedan igual. */
export function migrarV2(d: DatosV2): DatosApp {
  return { ...d, version: 3, personalizacion: personalizacionVacia() }
}

/**
 * Limpia la personalización de un respaldo: descarta entradas mal formadas o con
 * ejercicios que la biblioteca ya no tiene, para que el motor no falle.
 */
export function limpiarPersonalizacion(v: unknown, existe: (id: string) => boolean): Personalizacion {
  const o = obj(v)
  if (!o) return personalizacionVacia()
  const lista = (x: unknown, agregados: boolean): CambioSesion[] =>
    (Array.isArray(x) ? x : [])
      .map(obj)
      .filter(
        (c): c is Crudo =>
          !!c &&
          typeof c.sesion === 'string' &&
          typeof c.ejercicioId === 'string' &&
          Number.isInteger(c.espacio) &&
          (c.espacio as number) >= 0 &&
          (agregados ? (c.espacio as number) >= ESPACIO_AGREGADO : true) &&
          existe(c.ejercicioId),
      )
      .map((c) => ({ sesion: c.sesion as string, espacio: c.espacio as number, ejercicioId: c.ejercicioId as string }))
  return { fijados: lista(o.fijados, false), quitados: lista(o.quitados, false), agregados: lista(o.agregados, true) }
}
