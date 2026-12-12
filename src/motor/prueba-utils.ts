import { ajustesPorDefecto, datosVacios, type AjustesPlan, type DatosApp, type Equipo, type DiaBici, type DiaSemana, type FocoPrincipal, type Lesion, type LugarEntreno, type Nivel } from '../domain/types'

export interface PerfilPrueba {
  nivel?: Nivel
  edad?: number
  lugar?: LugarEntreno
  foco?: FocoPrincipal
  diasGym?: DiaSemana[]
  minutos?: number
  diasBici?: DiaBici[]
  lesiones?: Pick<Lesion, 'zona' | 'estado'>[]
  fechaCarrera?: string
  equipo?: Equipo | null
  ajustes?: Partial<AjustesPlan>
}

/** Datos de prueba con valores por defecto razonables. */
export function datosPrueba(p: PerfilPrueba = {}): DatosApp {
  return {
    ...datosVacios(),
    perfil: { nombre: 'Prueba', disciplina: 'enduro', nivel: p.nivel ?? 'avanzado', edad: p.edad ?? 35 },
    salud: {
      lesiones: (p.lesiones ?? []).map((l, i) => ({ id: `l${i}`, lado: 'no_aplica', descripcion: '', ...l })),
    },
    ambiente: { lugar: p.lugar ?? 'gimnasio' },
    foco: { focoPrincipal: p.foco ?? 'fuerza', fechaCarrera: p.fechaCarrera },
    disponibilidad: {
      diasGym: p.diasGym ?? ['lun', 'mie', 'vie'],
      minutosSesion: p.minutos ?? 75,
      diasBici: p.diasBici ?? [{ dia: 'sab', tipo: 'fuerte' }],
    },
    equipo: p.equipo ?? null,
    ajustes: { ...ajustesPorDefecto(), ...p.ajustes },
  }
}
