import {
  NOMBRE_DIA,
  NOMBRE_FOCO,
  NOMBRE_LUGAR,
  NOMBRE_NIVEL,
  NOMBRE_ZONA,
  type DatosApp,
  type PlanSemanal,
} from '../domain/types'
import { ejercicio } from './biblioteca'
import { textoDosis, textoRpe } from './dosis'
import { registrosDePlan } from './progresion'

const TIPO_SEMANA = { carga: 'carga', descarga: 'descarga', carrera: 'semana de carrera', repetida: 'repetición de la semana anterior' }

/** Texto para pegar en cualquier chat de IA y pedir una segunda opinión. No se envía a ningún lado. */
export function textoParaIA(datos: DatosApp, plan: PlanSemanal): string {
  const l: string[] = []
  const p = datos.perfil
  l.push('Soy piloto de enduro/downhill y uso una app que arma mi plan semanal de gimnasio con reglas fijas.')
  l.push('Revisa el plan y dime si ves riesgos, ejercicios que cambiarías o ajustes de volumen. Responde en español.')
  l.push('')
  l.push('## Perfil')
  if (p) {
    l.push(`- Disciplina: ${p.disciplina}; nivel de gimnasio: ${NOMBRE_NIVEL[p.nivel]}`)
    const fis = [p.edad && `${p.edad} años`, p.pesoKg && `${p.pesoKg} kg`, p.alturaCm && `${p.alturaCm} cm`].filter(Boolean)
    if (fis.length) l.push(`- ${fis.join(', ')}`)
  }
  if (datos.bicicleta) {
    const b = datos.bicicleta
    l.push(
      `- Bici: ${b.tipo}${b.recorridoDelanteroMm ? `, ${b.recorridoDelanteroMm}/${b.recorridoTraseroMm ?? '?'} mm` : ''}${b.rodado ? `, rodado ${b.rodado}` : ''}`,
    )
  }
  if (datos.ambiente) l.push(`- Dónde entreno: ${NOMBRE_LUGAR[datos.ambiente.lugar]}`)
  if (datos.foco) {
    l.push(`- Foco: ${NOMBRE_FOCO[datos.foco.focoPrincipal]}${datos.foco.fechaCarrera ? ` (carrera el ${datos.foco.fechaCarrera})` : ''}`)
  }
  const d = datos.disponibilidad
  if (d) {
    l.push(`- Gimnasio: ${d.diasGym.map((x) => NOMBRE_DIA[x]).join(', ')}; ${d.minutosSesion} min por sesión`)
    if (d.diasBici.length) l.push(`- Bici: ${d.diasBici.map((b) => `${NOMBRE_DIA[b.dia]} (${b.tipo})`).join(', ')}`)
  }
  const les = datos.salud.lesiones
  l.push(
    `- Lesiones: ${les.length ? les.map((x) => `${NOMBRE_ZONA[x.zona]} (${x.estado}${x.descripcion ? `: ${x.descripcion}` : ''})`).join('; ') : 'ninguna'}`,
  )
  if (datos.salud.notas) l.push(`- Notas de salud: ${datos.salud.notas}`)
  l.push('')
  l.push(`## Plan semana ${plan.numeroSemana} (desde ${plan.semanaInicio}, ${TIPO_SEMANA[plan.tipo]})`)
  for (const a of plan.avisos) l.push(`> ${a}`)
  for (const s of plan.sesiones) {
    l.push('')
    l.push(`### ${NOMBRE_DIA[s.dia]}: ${s.titulo}${s.nota ? ` (${s.nota})` : ''}`)
    s.ejercicios.forEach((ep, i) => {
      const e = ejercicio(ep.ejercicioId)
      l.push(`${i + 1}. ${e.nombre} [${ep.bloque}]: ${textoDosis(ep)} · descanso ${ep.descanso} · ${textoRpe(ep)}`)
    })
    for (const a of s.avisos) l.push(`> ${a}`)
  }
  const regs = registrosDePlan(datos, plan)
  if (regs.length) {
    l.push('')
    l.push('## Lo que registré esta semana')
    for (const r of regs) {
      const s = plan.sesiones.find((x) => x.id === r.sesionId)
      l.push(`- ${s ? NOMBRE_DIA[s.dia] : r.fecha}: completada ${r.completada}`)
      for (const e of r.ejercicios) {
        if (!e.valores.length) continue
        const carga = e.cargaKg ? ` con ${e.cargaKg} kg` : ''
        const dolor = e.dolor ? `, dolor en ${NOMBRE_ZONA[e.dolor]}` : ''
        l.push(`  - ${ejercicio(e.ejercicioId).nombre}: ${e.valores.join('/')}${carga}, RPE ${e.rpe ?? '?'}${dolor}`)
      }
    }
  }
  return l.join('\n')
}
