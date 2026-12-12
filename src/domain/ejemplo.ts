import { ajustesPorDefecto, personalizacionVacia, SCHEMA_VERSION, temporizadorPorDefecto, type DatosApp } from './types'

/** Perfil de ejemplo (ficticio) para probar la app sin cargar datos reales. */
export function datosEjemplo(): DatosApp {
  return {
    version: SCHEMA_VERSION,
    perfil: { nombre: 'Piloto de ejemplo', edad: 34, pesoKg: 75, alturaCm: 178, disciplina: 'ambas', nivel: 'avanzado' },
    salud: {
      lesiones: [
        { id: 'lesion-1', zona: 'hombro', estado: 'pasada', lado: 'izquierdo', descripcion: 'Luxación antigua por caída' },
      ],
    },
    bicicleta: { tipo: 'enduro', recorridoDelanteroMm: 170, recorridoTraseroMm: 160, rodado: 'mullet' },
    ambiente: { lugar: 'gimnasio' },
    foco: { focoPrincipal: 'fuerza' },
    disponibilidad: {
      diasGym: ['lun', 'mie', 'vie'],
      minutosSesion: 60,
      diasBici: [
        { dia: 'sab', tipo: 'fuerte' },
        { dia: 'dom', tipo: 'suave' },
      ],
    },
    planes: [],
    registros: [],
    videos: {},
    personalizacion: personalizacionVacia(),
    equipo: null,
    ajustes: ajustesPorDefecto(),
    tests: [],
    temporizador: temporizadorPorDefecto(),
    notasEjercicio: {},
  }
}
