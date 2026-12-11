import { SCHEMA_VERSION, type DatosApp } from './types'

/** Perfil de ejemplo (ficticio) para probar exportar/importar. */
export function datosEjemplo(): DatosApp {
  return {
    version: SCHEMA_VERSION,
    perfil: {
      nombre: 'Piloto de ejemplo',
      pesoKg: 75,
      alturaCm: 178,
      disciplina: 'ambas',
      experiencia: 'avanzado',
      aniosEntrenandoGym: 5,
    },
    salud: {
      lesiones: [
        {
          id: 'lesion-1',
          zona: 'hombro',
          lado: 'izquierdo',
          descripcion: 'Luxación antigua por caída',
          estado: 'cronica',
          dolor: 2,
          evitar: ['press tras nuca'],
        },
      ],
    },
    bicicleta: { tipo: 'enduro', recorridoDelanteroMm: 170, recorridoTraseroMm: 160, rodado: 'mullet' },
    ambiente: { lugar: 'gimnasio', equipamiento: ['barra', 'mancuernas', 'kettlebell', 'barra_dominadas', 'banco', 'rack'] },
    foco: { temporada: 'pretemporada', objetivos: ['fuerza', 'potencia', 'prevencion'] },
    disponibilidad: { diasGym: ['lun', 'mie', 'vie'], minutosPorSesion: 60, diasBici: ['sab', 'dom'] },
    planes: [
      {
        id: 'plan-ejemplo',
        semanaInicio: '2026-12-07',
        creadoEn: '2026-12-07T08:00:00.000Z',
        sesiones: [
          {
            dia: 'lun',
            titulo: 'Fuerza tren inferior',
            ejercicios: [
              { id: 'e1', nombre: 'Sentadilla trasera', bloque: 'principal', series: 4, repeticiones: '5', descansoSeg: 180 },
              { id: 'e2', nombre: 'Peso muerto rumano', bloque: 'principal', series: 3, repeticiones: '8', descansoSeg: 120 },
            ],
          },
        ],
      },
    ],
    registros: [
      {
        id: 'reg-1',
        fecha: '2026-12-07',
        planId: 'plan-ejemplo',
        dia: 'lun',
        rpe: 7,
        duracionMin: 55,
        ejercicios: [
          { ejercicioId: 'e1', nombre: 'Sentadilla trasera', series: [{ repeticiones: 5, cargaKg: 100 }, { repeticiones: 5, cargaKg: 100 }] },
        ],
      },
    ],
  }
}
