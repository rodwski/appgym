/**
 * Reglas v3 §2 (APP-9): piloto que ya entrena. Con experiencia declarada, el primer plan salta la
 * etapa de inicio (cargas de prueba y objetivo en el mínimo del rango) y parte en su nivel de trabajo.
 */
import type { CategoriaExperiencia, DatosApp, EjercicioPlan, Equipo, Experiencia, Perfil, ResultadoTest } from '../domain/types'
import { ejercicio } from './biblioteca'
import { diasEntre } from './fechas'
import type { LesionMotor } from './lesiones'
import { cargaInicial, rmConTransferencia } from './testCondicion'

export const NOMBRE_CATEGORIA: Record<CategoriaExperiencia, string> = {
  nuevo: 'Empiezas con la etapa de inicio (cargas de prueba y subida gradual).',
  retoma: 'Retomas: partes con tus cargas un poco más bajas (90 %) y subes con calma las 2 primeras semanas.',
  entrenado: 'Ya entrenas: partes directo con tus cargas de trabajo, sin la etapa de inicio.',
}

/** §2.3 con el límite de edad de §2.6 (≥ 50 años: `entrenado` pide 6 meses). */
export function categoriaExperiencia(exp: Experiencia | undefined, edad?: number): CategoriaExperiencia {
  if (!exp || exp.mesesContinuos < 3 || exp.semanasSinEntrenar === 5) return 'nuevo'
  if (exp.semanasSinEntrenar === 2) return 'retoma'
  if ((edad ?? 0) >= 50 && exp.mesesContinuos < 6) return 'retoma'
  return 'entrenado'
}

/** §2.4 y §2.6: factor de la carga calculada. */
export function factorExperiencia(cat: CategoriaExperiencia, edad?: number): number {
  let f = cat === 'entrenado' ? 1 : 0.9
  if ((edad ?? 0) >= 50) f = Math.min(f, 0.95)
  if ((edad ?? 0) >= 60) f = Math.min(f, 0.9)
  return f
}

/** RM estimado de una carga declarada (§2.5): sin RPE se asume RPE 10. */
export const rmDeclarado = (c: Experiencia['cargas'][string]) => c.cargaKg * (1 + (c.reps + 10 - (c.rpe ?? 10)) / 30)

/** RM de los tests confirmados en las últimas 8 semanas (para tomar el menor, §2.5). */
function rmTestsRecientes(tests: readonly ResultadoTest[] | undefined, hoy: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const t of tests ?? []) {
    if (!t.rmAplicado || !t.aplicadoEn) continue
    if (diasEntre(t.aplicadoEn.slice(0, 10), hoy) > 56) continue
    Object.assign(out, t.rmAplicado)
  }
  return out
}

/** §2.5: RM por ejercicio según la prioridad (declarado → test → transferencia desde lo declarado). */
export function rmExperiencia(exp: Experiencia, tests: readonly ResultadoTest[] | undefined, rmTest: Record<string, number>, hoy: string) {
  const declarados: Record<string, { rmEstKg: number }> = {}
  for (const [id, c] of Object.entries(exp.cargas)) declarados[id] = { rmEstKg: rmDeclarado(c) }
  const recientes = rmTestsRecientes(tests, hoy)
  const transferidos = rmConTransferencia(declarados)
  const out: Record<string, { rm: number; origen: 'declarada' | 'test' | 'transferencia' }> = {}
  for (const [id, v] of Object.entries(transferidos)) if (!declarados[id]) out[id] = { rm: v, origen: 'transferencia' }
  for (const [id, rm] of Object.entries(rmTest)) out[id] = { rm, origen: 'test' }
  for (const [id, d] of Object.entries(declarados)) {
    const t = recientes[id]
    out[id] = { rm: t !== undefined ? Math.min(t, d.rmEstKg) : d.rmEstKg, origen: 'declarada' }
  }
  return out
}

export interface EntradaExperiencia {
  datos: Pick<DatosApp, 'tests'> & { perfil: Perfil }
  kit: Equipo
  lesiones: readonly LesionMotor[]
  rmTest: Record<string, number>
  hoy: string
}

const CON_RM = new Set(['reps', 'reps_lado'])
const SIN_CARGA = new Set(['reps', 'reps_lado', 'segundos', 'segundos_lado'])

/**
 * §2.4: aplica la experiencia al primer plan. No toca los ejercicios de readaptación, los de calidad
 * (potencia y técnica), los intervalos ni los de una zona con cirugía reciente (§2.6, usan `nuevo`).
 * Los ejercicios con límites de G1 se ajustan después con §1.4 (80 % de esta carga).
 * Devuelve cuántos ejercicios cambió.
 */
export function aplicarExperiencia(ejercicios: EjercicioPlan[], x: EntradaExperiencia): number {
  const { perfil } = x.datos
  const cat = categoriaExperiencia(perfil.experiencia, perfil.edad)
  if (cat === 'nuevo' || !perfil.experiencia) return 0
  const edad = perfil.edad ?? 0
  const factor = factorExperiencia(cat, edad)
  const rms = rmExperiencia(perfil.experiencia, x.datos.tests, x.rmTest, x.hoy)
  const zonasNuevo = new Set(x.lesiones.filter((l) => l.cirugiaReciente).map((l) => l.zona))
  let n = 0
  for (const ep of ejercicios) {
    if (ep.readaptacion || ep.calidad || ep.bloque === 'circuito') continue
    const e = ejercicio(ep.ejercicioId)
    if (e.precauciones.some((z) => zonasNuevo.has(z)) || e.contraindicaciones.some((z) => zonasNuevo.has(z))) continue
    if (cat === 'retoma') {
      ep.rpeMax = Math.min(ep.rpeMax, 7)
      ep.rpeMin = Math.min(ep.rpeMin, ep.rpeMax)
    }
    if (ep.cargable && CON_RM.has(ep.unidad)) {
      const rir = Math.max(0, 10 - ep.rpeMax)
      const r = rms[ep.ejercicioId]
      const c = r ? cargaInicial(r.rm, ep, x.kit, factor) : null
      if (c !== null) {
        ep.cargaKg = c
        ep.nota =
          r!.origen === 'test'
            ? `Carga calculada con tu test de condición (${c} kg).`
            : `Carga calculada con lo que levantas hoy (${c} kg).`
      } else if (cat === 'entrenado' && !ep.cargaKg) {
        ep.nota = `Elige la carga con la que hoy harías ${ep.rangoMax} repeticiones dejando ${rir} en reserva.`
      }
      if (cat === 'entrenado' && edad < 60) ep.objetivo = Math.max(ep.rangoMin, ep.rangoMax - 1)
      ep.calibracion = 2
      n++
    } else if (!ep.cargable && cat === 'entrenado' && edad < 60 && SIN_CARGA.has(ep.unidad)) {
      ep.objetivo = Math.floor((ep.rangoMin + ep.rangoMax) / 2)
      n++
    }
  }
  return n
}

/** Aviso del nivel (§2.4): con 12 meses o más y nivel básico, se sugiere el test o intermedio. */
export function avisoNivelExperiencia(perfil: Perfil): string | null {
  if (perfil.experiencia?.mesesContinuos === 12 && perfil.nivel === 'basico') {
    return 'Llevas más de un año entrenando fuerza: haz el test de condición o elige el nivel intermedio en tu perfil.'
  }
  return null
}
