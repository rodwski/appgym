# APPGYM: reglas del motor de planes v2 (APP-4)

Este documento **amplía** las reglas v1 (documento `reglas` de APP-1). Lo que no se menciona acá sigue igual que en v1. Igual que en v1, todo está escrito como tablas o pseudocódigo para implementarlo tal cual. Si una regla no cubre un caso, el motor elige la opción **más conservadora**: menos volumen, menos impacto o quitar el ejercicio.

> **Seguridad (sin cambios).** La app no diagnostica ni trata lesiones. Ante una lesión, el motor solo **excluye o sustituye** ejercicios. Ninguna configuración nueva puede saltarse los filtros de lesión y dolor (§1.3 y §1.4 de v1), las reglas de carrera (§7 de v1) ni la descarga anticipada (§9.2 de v1).

**Archivos:** `src/data/ejercicios.json` (biblioteca v2, 93 ejercicios, catálogo y atajos), `src/data/plantillas.json` (13 plantillas), `tools/gen_biblioteca.py` (fuente de verdad), `tools/validar_biblioteca.py` (verificador, CI), `tools/simular.py` (referencia en Python y cobertura).

---

## 0. Resumen de cambios y precedencia

| # | Configuración nueva | Sección | Valor por defecto (perfil nuevo) | Migración de un perfil v2 |
|---|---|---|---|---|
| 1 | Equipo exacto (piezas y pesos) | §1 | atajo elegido en el asistente | piezas y pesos del atajo de su `ambiente.lugar` |
| 2 | Atajos de equipo | §1.2 | — | — |
| 3 | Tipo de división | §2 | `automatica` | `automatica` |
| 4 | Foco secundario | §4 | ninguno | ninguno |
| 5 | Énfasis por zona (máx. 2) | §5 | ninguno | ninguno |
| 6 | Variedad | §6 | `normal` | `normal` |
| 7 | Calentamiento / vuelta a la calma | §7 | 5 min / 5 min | 5 min / **0 min** (el plan no cambia) |
| 8 | Minutos distintos por día | §8 | todos iguales a `minutosSesion` | todos iguales |
| 9 | Ritmo de progresión | §9 | `normal` | `normal` |
| 10 | Frecuencia de descarga | §10 | `automatica` | `automatica` |
| 11 | Test inicial de condición | §11 | se ofrece, opcional | se ofrece una vez, opcional |

Con todos los valores por defecto de la columna «Migración», el plan que sale es **idéntico al de v1**. El fixture del simulador lo comprueba (§12.3).

**Precedencia cuando dos reglas chocan** (gana la de arriba):
1. Lesiones y dolor registrado (v1 §1.3–§1.4).
2. Carrera (v1 §7).
3. Descarga, programada o anticipada (v1 §9; §10).
4. Ubicación respecto de los días en bici (v1 §5; §3).
5. División (§2) y minutos por día (§8).
6. Foco principal, foco secundario y énfasis (§4, §5).
7. Variedad (§6).

---

## 1. Equipo exacto

### 1.1 Catálogo fijo (35 piezas)

`tipo = equipo`: se compra o está en el gimnasio. `tipo = entorno`: lo da el lugar (casa, plaza, monte). La UI muestra dos listas con casillas. «Dato de peso» indica qué pide la app cuando marcas la pieza:
- `max_por_unidad`: peso máximo de una mancuerna (se asume que tienes un par y saltos de 2 kg). Opcional: lista exacta de pesos si son fijas.
- `lista`: los pesos que tienes; si tienes dos iguales, repite el peso (ej. kettlebells `[12, 16, 16]`).
- `total`: kg totales de discos (la barra suma 20 kg aparte).

| pieza | nombre | tipo | dato de peso | Gimnasio | Casa | Sin equipo | Exterior |
|---|---|---|---|---|---|---|---|
| `mancuernas` | Mancuernas | equipo | max_por_unidad | ✓ | ✓ |  |  |
| `kettlebell` | Kettlebell (pesa rusa) | equipo | lista | ✓ | ✓ |  |  |
| `barra` | Barra olímpica (20 kg) | equipo | — | ✓ |  |  |  |
| `discos` | Discos para la barra | equipo | total | ✓ |  |  |  |
| `rack` | Rack o soporte para sentadilla | equipo | — | ✓ |  |  |  |
| `balon_medicinal` | Balón medicinal | equipo | lista | ✓ |  |  |  |
| `banco` | Banco plano firme | equipo | — | ✓ | ✓ |  | ✓ |
| `cajon` | Cajón de saltos o step firme | equipo | — | ✓ |  |  |  |
| `barra_dominadas` | Barra de dominadas | equipo | — | ✓ | ✓ |  | ✓ |
| `trx` | TRX, anillas o correas de suspensión | equipo | — | ✓ |  |  |  |
| `banda_elastica` | Banda elástica larga (con anclaje) | equipo | — | ✓ | ✓ |  |  |
| `mini_banda` | Mini banda (circular corta) | equipo | — | ✓ | ✓ |  |  |
| `rueda_abdominal` | Rueda abdominal | equipo | — | ✓ | ✓ |  |  |
| `rodillo_espuma` | Rodillo de espuma | equipo | — | ✓ | ✓ |  |  |
| `polea` | Polea o máquina de cables | equipo | — | ✓ |  |  |  |
| `prensa` | Prensa de piernas | equipo | — | ✓ |  |  |  |
| `trineo` | Trineo de empuje | equipo | — | ✓ |  |  |  |
| `remoergometro` | Remoergómetro (máquina de remo) | equipo | — | ✓ |  |  |  |
| `bici_estatica` | Bici estática, assault bike o rodillo con tu bici | equipo | — | ✓ | ✓ |  |  |
| `pared` | Pared, muro o árbol | entorno | — | ✓ | ✓ | ✓ | ✓ |
| `escalon` | Escalón o cordón de vereda | entorno | — | ✓ | ✓ | ✓ | ✓ |
| `silla_firme` | Silla firme o sofá | entorno | — |  | ✓ | ✓ |  |
| `mesa_firme` | Mesa muy firme (para colgarse debajo) | entorno | — |  | ✓ | ✓ |  |
| `barra_baja` | Barra baja o baranda firme (plaza, Smith, rack) | entorno | — | ✓ |  |  | ✓ |
| `toalla` | Toalla | entorno | — | ✓ | ✓ | ✓ | ✓ |
| `palo` | Palo de escoba o similar | entorno | — | ✓ | ✓ | ✓ | ✓ |
| `piso_liso` | Piso liso (para deslizar) | entorno | — | ✓ | ✓ | ✓ |  |
| `anclaje_talones` | Anclaje para talones (sofá, mueble pesado o máquina) | entorno | — | ✓ | ✓ | ✓ |  |
| `espacio_amplio` | Espacio libre de 3–4 m para saltar | entorno | — | ✓ |  | ✓ | ✓ |
| `escaleras` | Escaleras | entorno | — |  | ✓ | ✓ | ✓ |
| `cuesta` | Cuesta para correr | entorno | — |  |  |  | ✓ |
| `bici` | Tu bici de montaña | entorno | — |  |  |  | ✓ |
| `espacio_seguro` | Espacio seguro para practicar en bici (pasto o tierra lisa) | entorno | — |  |  |  | ✓ |
| `conos` | Conos o botellas | entorno | — |  |  |  | ✓ |
| `pump_track` | Pump track u ondulaciones | entorno | — |  |  |  | ✓ |

En exterior, `banco` es el banco de plaza y `barra_dominadas` es la barra de plaza.

### 1.2 Atajos

Un atajo **solo pre-marca casillas y pesos**; después el piloto marca o desmarca lo que quiera. Las columnas G/C/S/X de la tabla de arriba son las piezas de cada atajo. Pesos que pre-carga cada atajo (editables):

| Atajo | Pesos pre-cargados |
|---|---|
| Gimnasio completo | mancuernas hasta 40 kg; kettlebells `[8, 12, 12, 16, 16, 20, 20, 24, 24, 32]`; discos 140 kg; balón medicinal `[4, 6, 8]` |
| Casa con poco equipo | mancuernas hasta 20 kg; kettlebell `[16]` |
| Sin equipo | — |
| Exterior | — |

Datos en `ejercicios.json → atajos`. El campo `ambientes` de cada ejercicio ahora **se deriva** de los atajos (el ejercicio está en el ambiente si las piezas del atajo cumplen su `equipoReq`). Con los 80 ejercicios de v1, la derivación da exactamente los mismos ambientes que v1. El verificador lo exige.

**Modelo de datos sugerido** (reemplaza a `Ambiente`):
```ts
interface PesosEquipo {
  mancuernas?: { pesoMaxKg: number; pesosKg?: number[] }   // pesosKg solo si son fijas
  kettlebell?: { pesosKg: number[] }                       // repetir el peso si hay dos iguales
  discos?: { totalKg: number }
  balon_medicinal?: { pesosKg: number[] }
}
interface Equipo { atajo: LugarEntreno | null; piezas: string[]; pesos: PesosEquipo }
```
`atajo` queda como etiqueta («Casa (modificado)» si se tocó alguna casilla).

### 1.3 Elegibilidad por equipo (reemplaza v1 §1.1)

Cada ejercicio trae:
- `equipoReq: string[][]`: lista de **grupos**. Hace falta **al menos una pieza de cada grupo**. `[]` = sin equipo. Ej.: `remo-mancuerna-un-brazo` = `[[mancuernas, kettlebell], [banco, silla_firme, cajon]]`.
- `equipo: string[]`: las mismas piezas aplanadas, solo para mostrar (ya no hay etiquetas compuestas como `mancuerna_o_kettlebell`).
- `carga`: `null` o `{piezas, modo, minKg, opcional}` (§1.4).

```
elegible_por_equipo(e, kit):
  para cada grupo g en e.equipoReq:
     si ninguna pieza de g está en kit.piezas → NO
  si e.carga y no e.carga.opcional:
     si no existe p en e.carga.piezas con p ∈ kit.piezas y max_disponible(p, e.carga.modo) ≥ e.carga.minKg → NO
  SÍ

max_disponible(p, modo):
  modo maquina                  → ∞ (no se limita)
  p = mancuernas                → max(pesosKg) si hay lista; si no, pesoMaxKg
  p = kettlebell, modo una      → max(pesosKg)
  p = kettlebell, modo par      → mayor peso que aparece ≥ 2 veces en pesosKg (0 si ninguno)
  p = barra                     → 20 + discos.totalKg (0 kg de discos si no marcó discos)
```

La plantilla **T** (técnica en bici) existe si el kit tiene `bici` y `espacio_seguro` (reemplaza «solo con ambiente exterior»). Si no, T pasa a M.

### 1.4 Carga mínima y tope de la carga sugerida

`modo`: `par` = dos pesas iguales (una por mano), `una` = una sola pesa, `barra` = barra + discos, `maquina` = máquina sin tope. `opcional: sí` = el ejercicio se puede hacer sin pesas; si hay pesas, se sugiere carga.

| id | modo | piezas | mín. kg | opcional |
|---|---|---|---|---|
| `sentadilla-trasera-barra` | barra | barra | 20 | no |
| `sentadilla-goblet` | una | mancuernas, kettlebell | 6 | no |
| `prensa-piernas` | maquina | prensa | 0 | no |
| `sentadilla-bulgara-mancuernas` | par | mancuernas, kettlebell | 4 | no |
| `step-up-cajon` | par | mancuernas, kettlebell | 0 | sí |
| `zancada-reversa` | par | mancuernas, kettlebell | 0 | sí |
| `peso-muerto-rumano-barra` | barra | barra | 20 | no |
| `peso-muerto-rumano-mancuernas` | par | mancuernas, kettlebell | 6 | no |
| `peso-muerto-unilateral-kb` | una | mancuernas, kettlebell | 6 | no |
| `hip-thrust-barra` | barra | barra | 20 | no |
| `puente-gluteo-unilateral` | una | mancuernas, kettlebell | 0 | sí |
| `elevacion-talones-unipodal` | una | mancuernas, kettlebell | 0 | sí |
| `empuje-trineo` | maquina | trineo | 0 | no |
| `swing-kettlebell` | una | kettlebell | 8 | no |
| `dominadas` | una | mancuernas, kettlebell | 0 | sí (lastre en cinturón o entre los pies) |
| `jalon-polea` | maquina | polea | 0 | no |
| `remo-mancuerna-un-brazo` | una | mancuernas, kettlebell | 6 | no |
| `press-banca-mancuernas` | par | mancuernas | 4 | no |
| `press-landmine` | barra | barra | 20 | no |
| `press-militar-mancuernas` | par | mancuernas, kettlebell | 4 | no |
| `paseo-granjero` | par | mancuernas, kettlebell | 12 | no |
| `paseo-maleta` | una | mancuernas, kettlebell | 12 | no |
| `extension-muneca-mancuerna` | una | mancuernas | 1 | no |
| `pallof-press` | maquina | polea | 0 | sí (con banda, sin kg) |
| `sentadilla-cosaca` | una | mancuernas, kettlebell | 0 | sí |
| `posicion-ataque-isometrica` | par | mancuernas, kettlebell | 0 | sí |
| `curl-martillo` | par | mancuernas, kettlebell | 4 | sí (con banda, sin kg) |
| `remo-polea-sentado` | maquina | polea | 0 | no |
| `get-up-turco` | una | mancuernas, kettlebell | 4 | no |
| `arrastre-trineo-reversa` | maquina | trineo | 0 | no |

**Pieza que se usa para la carga.** Si el kit tiene más de una pieza válida, se usa la que da el mayor `max_disponible`; con empate, `mancuernas` antes que `kettlebell`. La pieza elegida se muestra («con kettlebell»).

**Incremento disponible** (reemplaza la detección por nombre de `incrementoCarga`): barra 2,5 kg; mancuernas 2 kg (o el siguiente peso de su lista si son fijas); kettlebell = el siguiente peso de la lista (si no hay otro mayor, está en el tope); máquina 2,5 kg.

**Tope de carga** (se aplica cada vez que el motor calcula una carga: progresión v1 §8.2, descarga, test §11):
```
carga_sugerida = min(carga_calculada, max_disponible(pieza, modo))
redondear hacia ABAJO al peso disponible (lista de kettlebells o mancuernas fijas, pasos de 2 / 2,5 kg)
si carga_calculada > max_disponible (está en el tope):
    nota: "Llegaste al peso máximo de tu {pieza} ({max} kg)."
    progresión en el tope (en lugar de subir carga):
      1) +1 rep por serie cada semana que cumpla la condición de subir, hasta rMax + 4 (máx. 1,5 × rMax)
      2) después: bajada lenta de 3 s ("tempo 3-0-1") con el rango base
      3) después de 2 semanas con tempo cumplido: listoParaProgresar = true
         → al iniciar el siguiente mesociclo se cambia a progresaA si es elegible; si no, a una alternativa
           elegible del mismo patrón con más dificultad (unilateral o de nivel mayor); si no hay, se mantiene
```
Si al cambiar el kit una carga registrada queda por encima del nuevo máximo, la carga sugerida baja al máximo y se aplica la progresión en el tope.

`carga.opcional` sin pesas en el kit: el ejercicio progresa como `cargable: false` (v1 §8.3).

### 1.5 Ejercicios nuevos (13)

| id | patrón | equipo | nivel | para qué se agregó |
|---|---|---|---|---|
| `remo-banda` | tiron_horizontal | banda | básico | tirón con poco equipo en casa |
| `jalon-banda` | tiron_vertical | banda | básico | tirón vertical sin barra ni polea |
| `remo-polea-sentado` | tiron_horizontal | polea | básico | tirón regulable en el gimnasio |
| `curl-martillo` | brazos (nuevo) | mancuernas, kettlebell o banda | básico | antebrazo en agarre neutro (arm pump) |
| `pinza-discos` | agarre | discos | básico | agarre con muñeca lesionada en el pasado (solo precaución) |
| `flexion-pica` | empuje_vertical | ninguno | intermedio | empuje vertical sin pesas |
| `flexiones-inclinadas` | empuje_horizontal | banco, mesa, silla, cajón o pared | básico | fuerza de empuje de nivel básico sin pesas |
| `flexiones-pies-elevados` | empuje_horizontal | banco, silla, cajón o escalón | intermedio | más empuje sin pesas |
| `empuje-explosivo-pared` | empuje_horizontal | pared | básico | potencia de brazos de nivel básico (cerraba la brecha de P·4) |
| `curl-femoral-trx` | flexion_rodilla | TRX | intermedio | uso del TRX |
| `caida-trx` | core_antiextension | TRX | intermedio | uso del TRX |
| `get-up-turco` | core_lateral | kettlebell o mancuerna | avanzado | uso de la kettlebell, estabilidad de hombro |
| `arrastre-trineo-reversa` | locomocion | trineo | básico | cuádriceps sin excéntrica, amable con la rodilla |

Además, los ejercicios v1 que antes pedían solo mancuernas ahora aceptan kettlebell cuando el gesto lo permite (goblet, rumano, búlgara, remo, press militar, granjero, maleta). `press-banca-mancuernas` y `extension-muneca-mancuerna` siguen solo con mancuernas.

---

## 2. Tipo de división

| División | Mínimo de días | Si hay menos días | Plantillas que usa |
|---|---|---|---|
| `automatica` | 1 | (v1 §4.1) | tabla v1 §4.2 |
| `cuerpo_completo` | 1 | 1 día → «F1 reducida» de v1 | F1, F2, P, P2, R (+ M/T solo por foco secundario) |
| `superior_inferior` | 2 | se usa `cuerpo_completo` + aviso | I1, I2, S1, S2 (+ 5.ª sesión por foco) |
| `empuje_traccion_piernas` | 3 | se usa `cuerpo_completo` + aviso | I1, I2, EMP, TIR (+ 5.ª sesión por foco) |

**Bloqueo por lesión:** con lesión **actual** de hombro o de muñeca, `superior_inferior` y `empuje_traccion_piernas` pasan a `cuerpo_completo` mientras dure. Aviso: *«Mientras cuidas tu {zona}, usamos cuerpo completo: una sesión solo de tren superior quedaría casi vacía.»*
**Aviso por equipo:** si con el kit y las lesiones una sesión S1, S2, EMP o TIR llena menos de 2 espacios `principal`, se muestra *«Con tu equipo, las sesiones de tren superior quedan cortas. Te conviene cuerpo completo o sumar una banda elástica o una barra de dominadas.»* (no se cambia sola).
**Aviso MTB:** con `superior_inferior` y 2 días: *«Con 2 días, las piernas se entrenan una sola vez por semana. Para MTB recomendamos cuerpo completo.»*

### 2.1 Reparto por división (orden = prioridad de ubicación, como v1)

`X` = sesión del foco: `fuerza → M`, `potencia → P2`, `resistencia → R`, `movilidad → M`, `prevencion → M`, `tecnica → T` (M si no hay bici), `carrera → R`. Si hay foco secundario, `X` usa el del secundario (§4).

**cuerpo_completo**

| focoPrincipal | N=2 | N=3 | N=4 | N=5 |
|---|---|---|---|---|
| fuerza | F1, F2 | F1, P, F2 | F1, P, F2, R | F1, P, F2, P2, R |
| potencia | P, F1 | P, F1, P2 | P, F1, P2, F2 | P, F1, P2, F2, R |
| resistencia | F1, R | R, F1, R | R, F1, R, F2 | R, F1, R, F2, P |
| movilidad | F1, F2 | F1, R, F2 | F1, R, F2, R | F1, R, F2, R, P |
| prevencion | F1, F2 | F1, R, F2 | F1, R, F2, R | F1, R, F2, R, P |
| tecnica | F1, P2 | P2, F1, P | P2, F1, P, F2 | P2, F1, P, F2, R |
| carrera | P, R | P, F1, R | P, F1, R, P2 | P, F1, R, P2, F2 |

**superior_inferior**

| focoPrincipal | N=2 | N=3 | N=4 | N=5 |
|---|---|---|---|---|
| potencia, carrera | I2, S1 | I2, S1, I1 | I2, S1, I1, S2 | I2, S1, I1, S2, X |
| resto | I1, S1 | I1, S1, I2 | I1, S1, I2, S2 | I1, S1, I2, S2, X |

**empuje_traccion_piernas**

| focoPrincipal | N=3 | N=4 | N=5 |
|---|---|---|---|
| potencia, carrera | I2, TIR, EMP | I2, TIR, EMP, I1 | I2, TIR, EMP, I1, X |
| resto | I1, TIR, EMP | I1, TIR, EMP, I2 | I1, TIR, EMP, I2, X |

En semana de carrera (v1 §7) vale lo de v1 para cualquier división: series × 0,5, sin sesiones con piernas «alta» en los 3 días previos, después de la carrera solo M.

---

## 3. Ubicación en la semana (generaliza v1 §5)

### 3.1 Carga por grupo de cada plantilla

| Plantilla | Piernas | Empuje | Tirón/agarre | Saltos | Clase v1 |
|---|---|---|---|---|---|
| F1 | alta | media | alta | no | DURA |
| F2 | alta | alta | media | no | DURA |
| P, P2 | alta | media | baja | sí | DURA |
| R | media | media | media | no | MEDIA |
| M, T | baja | baja | baja | no | SUAVE |
| I1 | alta | baja | baja | no | DURA |
| I2 | alta | baja | baja | sí | DURA |
| S1, S2 | baja | alta | alta | no | DURA |
| EMP | baja | alta | baja | no | DURA |
| TIR | baja | baja | alta | no | DURA |

`clase` sigue existiendo para la vista: DURA si algún grupo es «alta», MEDIA si alguno es «media», SUAVE si no.

### 3.2 Restricciones (reemplazan v1 §5.2.2–§5.2.6; 5.2.1 y 5.2.7 siguen igual)
1. **Día anterior y mismo día que bici `fuerte`:** solo SUAVE (M, T). Sin cambios: piernas, agarre y hombros cansados empeoran el control en la bajada.
2. **Día siguiente a bici `fuerte`:** no se ubican plantillas con saltos (P, P2, I2).
3. **Separación por grupo:** dos sesiones con «alta» en el **mismo grupo** necesitan distancia ≥ 2 días (48 h); con edad ≥ 50, ≥ 3 días. Dos sesiones «alta» en grupos distintos (ej. I1 y S1) pueden ir en días seguidos.
4. **Solo en `superior_inferior` y `empuje_traccion_piernas`:** máximo 3 días seguidos de gimnasio con alguna «alta» o «media». En `automatica` y `cuerpo_completo` no se aplica, para no cambiar los planes v1 (ej. R, F1, R, P de lunes a jueves es válido en v1).

Con las plantillas v1, la regla 3 equivale exactamente a la regla v1 «dos DURAS separadas 48 h», porque todas las DURAS de v1 tienen piernas «alta».

### 3.3 Preferencias (se suman a la tabla v1 §5.3)

| Situación | Puntos |
|---|---|
| Día siguiente a bici `fuerte` y plantilla con piernas «baja» y empuje o tirón «alta» (S1, S2, EMP, TIR) | +2 |
| Minutos del día ≥ 60 y plantilla con algún grupo «alta» | +1 |
| Minutos del día < 30 y plantilla con algún grupo «alta» | −2 |
| Minutos del día < 45 y plantilla SUAVE | +1 |

### 3.4 Degradación (amplía v1 §5.4)
`P, P2, F1, F2, I1, I2 → R`; `S1, S2, EMP, TIR → M`; `R → M`. Luego se descarta con el aviso de v1.

---

## 3bis. Plantillas nuevas

Formato igual que v1 §3 (bloque: patrones aceptados, foco preferido). **Nuevo campo `regionPasoB`** en el espacio: si el paso A queda vacío, el paso B (v1 §4.3) solo acepta ejercicios cuyo patrón pertenezca a esa región **o a `core`**. Así una sesión de tren superior nunca se llena con sentadillas. Regiones de patrones en `ejercicios.json → regionPatron` (superior, inferior, core, general). Las plantillas v1 no tienen `regionPasoB` (comportamiento v1).

| Código | Nombre sugerido | Espacios (bloque: patrones, foco · región paso B) |
|---|---|---|
| **I1** | Piernas A (sentadilla + bisagra) | 1. activacion: abduccion_cadera/tobillo/core_antirrotacion, prevencion · 2. activacion: movilidad/bisagra/equilibrio, tecnica · 3. principal: sentadilla/unilateral_pierna, fuerza · inf · 4. principal: bisagra/extension_cadera, fuerza · inf · 5. accesorio: unilateral_pierna, fuerza · inf · 6. accesorio: flexion_rodilla/extension_cadera, fuerza · inf · 7. accesorio: tobillo/aductores, prevencion · inf · 8. core: antiextensión/lateral/antirrotación |
| **I2** | Piernas B (potencia + unilateral) | 1. igual a I1 · 2. activacion: salto/movilidad/equilibrio/bisagra, tecnica · 3. principal: salto, potencia · inf · 4. principal: unilateral_pierna/sentadilla, fuerza · inf · 5. accesorio: bisagra/extension_cadera, fuerza · inf · 6. accesorio: flexion_rodilla, fuerza · inf · 7. core: antirrotación/lateral · 8. acondicionamiento: locomocion/condicionamiento, resistencia |
| **S1** | Tren superior A (tirón vertical + empuje) | 1. activacion: hombro/tiron_horizontal/cuello, prevencion · 2. activacion: movilidad/core_antirrotacion, movilidad · 3. principal: tiron_vertical/tiron_horizontal, fuerza · sup · 4. principal: empuje_horizontal/empuje_vertical, fuerza · sup · 5. accesorio: tiron_horizontal/tiron_vertical, fuerza · sup · 6. accesorio: empuje_vertical/empuje_horizontal, fuerza · sup · 7. accesorio: agarre/brazos/acarreo · 8. core: antiextensión/lateral/antirrotación |
| **S2** | Tren superior B (tirón horizontal + empuje vertical) | 1–2. igual a S1 · 3. principal: tiron_horizontal/tiron_vertical, fuerza · sup · 4. principal: empuje_vertical/empuje_horizontal, fuerza · sup · 5. accesorio: tiron_vertical/tiron_horizontal, fuerza · sup · 6. accesorio: empuje_horizontal/empuje_vertical, fuerza · sup · 7. accesorio: hombro/cuello, prevencion · sup · 8. core: antirrotación/lateral/acarreo |
| **EMP** | Empuje | 1. activacion: hombro/tiron_horizontal, prevencion · 2. activacion: movilidad, movilidad · 3. principal: empuje_horizontal, fuerza · sup · 4. principal: empuje_vertical/empuje_horizontal, fuerza · sup · 5. principal: empuje_horizontal, potencia · sup · 6. accesorio: hombro, prevencion · sup · 7. core: antiextensión/lateral · 8. accesorio: empuje_vertical/empuje_horizontal, resistencia · sup |
| **TIR** | Tracción y agarre | 1. activacion: hombro/cuello, prevencion · 2. activacion: movilidad/bisagra, movilidad · 3. principal: tiron_vertical/tiron_horizontal, fuerza · sup · 4. principal: tiron_horizontal/tiron_vertical, fuerza · sup · 5. accesorio: tiron_horizontal/tiron_vertical, prevencion · sup · 6. accesorio: brazos/agarre, fuerza · sup · 7. accesorio: agarre/acarreo, resistencia · 8. core: antirrotación/lateral |

**Reglas de dosis:** igual que v1 (la dosis la define el bloque del espacio). En EMP, el espacio 5 (potencia) usa la fila «principal, foco potencia». En I2, si el espacio 3 (salto) queda vacío (lesión de rodilla o tobillo), se quita y se avisa (no se degrada la sesión). En I2 el espacio 4 usa la fila de fuerza normal (no la «fuerza en sesión P»).

**Contactos de salto:** el límite v1 §6.3 (40 por sesión; 25 en básico; 20 en descarga) se aplica también a I2.

---

## 4. Foco secundario

- Valores: los mismos de `focoPrincipal` excepto `carrera`; distinto del principal. Opcional.
- **Reparto (`automatica` y `cuerpo_completo`):** con N ≥ 3, la **última sesión** de la fila se reemplaza por la sesión del secundario (`fuerza → F2`, `potencia → P2`, `resistencia → R`, `movilidad → M`, `prevencion → M`, `tecnica → T`, o M si no hay bici), **salvo** que la fila ya contenga esa sesión. Con N = 2 no cambia el reparto.
- **Reparto (`superior_inferior`, `empuje_traccion_piernas`):** la sesión `X` de N = 5 usa el secundario.
- **Selección:** en v1 §4.3 se agrega un criterio **4b** después del 4: en espacios `principal` y `accesorio`, `focoSecundario ∉ e.focos` (falso primero). Solo desempata; nunca saca un ejercicio que gana por el foco principal.
- **Movilidad o prevención como secundario:** además, la vuelta a la calma (§7) agrega 1 ejercicio de movilidad (si está en 0 min, pasa a 5).

---

## 5. Énfasis por zona

Máximo **2 zonas** de: `core`, `agarre`, `piernas`, `espalda`, `hombros`.

| Zona | Patrones de la zona (regla E1) | Espacio extra (regla E2): patrones · foco · región paso B |
|---|---|---|
| core | core_antiextension, core_lateral, core_antirrotacion, acarreo | core_antiextension/core_lateral/core_antirrotacion · — · core |
| agarre | agarre, brazos, acarreo | agarre/brazos/acarreo · — · superior |
| piernas | sentadilla, unilateral_pierna, bisagra, extension_cadera, flexion_rodilla, tobillo, aductores | unilateral_pierna/flexion_rodilla/extension_cadera/tobillo · fuerza · inferior |
| espalda | tiron_horizontal, tiron_vertical | tiron_horizontal/tiron_vertical · fuerza · superior |
| hombros | hombro, empuje_vertical | hombro/empuje_vertical · prevencion · superior |

- **E1 (+volumen):** +1 serie (tope 5) a cada ejercicio de bloque `principal`, `accesorio` o `core` cuyo patrón sea de la zona. No aplica a activación, movilidad ni técnica.
- **E2 (+espacio):** se agrega al final de la sesión un espacio `accesorio` de la zona (dosis de accesorio), en **máximo 2 sesiones por semana en total** (con 2 zonas, 1 cada una). Se elige entre las sesiones DURA o MEDIA, primero las de más minutos y, con empate, la más temprana. Nunca en sesiones SUAVE.
- **Recorte (v1 §4.4):** el espacio E2 es el **primero** que se quita, antes que los accesorios.
- **Piernas y bici:** si la semana tiene ≥ 2 días de bici `fuerte`, el énfasis en piernas solo aplica E1.
- **Orden de aplicación:** E1 y E2 se aplican antes de los multiplicadores de carrera (× 0,5) y descarga (× 0,6). En descarga no se agrega E2.
- **Lesión actual en una zona vinculada → se pausa el énfasis** con el aviso *«Pausamos el énfasis en {zona} para cuidar tu {lesión}.»*: rodilla o tobillo → piernas; hombro → hombros y espalda; muñeca → agarre; lumbar → core y espalda; cuello → hombros.

---

## 6. Variedad (rotación manteniendo patrones)

Las plantillas fijan los patrones de cada espacio; la variedad solo cambia **qué ejercicio** llena el espacio dentro de esos patrones. Se implementa con la `claveRotacion` del desempate (v1 §4.3, criterio 6).

| Variedad | Principal | Accesorio | Activación, core, movilidad |
|---|---|---|---|
| `baja` | cada **2 mesociclos** (`claveRotacion = "mm" + floor((indiceMesociclo − 1) / 2)`) | cada mesociclo | cada mesociclo (la sesión se repite igual todo el mesociclo) |
| `normal` (= v1) | cada mesociclo | cada mesociclo | cada semana |
| `alta` | cada mesociclo | cada **2 semanas de carga** (`mesocicloId + "-b" + floor(semanasCargaPrevias / 2)`) | cada semana |

- **Evitar repetir al rotar** (`normal` y `alta`): si al cambiar la clave el ejercicio elegido es el mismo del período anterior en ese espacio y hay otro candidato igual en los criterios 1–5, se toma el siguiente.
- **Carga al rotar:** si el ejercicio nuevo tiene carga registrada antes, se usa la última; si no, carga exploratoria (§11.6).
- **Sin rotación** en semanas de descarga, de carrera ni en semanas «repetidas» por adherencia baja (v1 §8.5).
- Los cambios por lesión, dolor, equipo o nivel siguen ocurriendo en cualquier momento (v1 §4.3).

---

## 7. Calentamiento y vuelta a la calma

Opciones: **calentamiento 5 o 10 min**; **vuelta a la calma 0, 5 o 10 min**. Se muestran como bloques al inicio y al final de cada sesión, con ejercicios de la biblioteca filtrados por equipo, nivel y lesiones (v1 §1).

### 7.1 Calentamiento
| Opción | Contenido |
|---|---|
| 5 min (= v1) | Los espacios de activación de la plantilla, con el límite de v1 §4.4. |
| 10 min | (a) **3 min de pulso** suave continuo, RPE 3–4: el primero elegible de `intervalos-bici-estatica` → `remo-ergometro` → `subida-escaleras` → `gateo-oso` → `sentadilla-peso-corporal` → `estiramiento-mundial`; si ninguno es elegible, texto fijo *«Camina rápido 3 minutos.»* · (b) los **2 espacios de activación** de la plantilla (sin el límite de §4.4) · (c) **1 movilidad dinámica**, el primero elegible y no usado de `estiramiento-mundial` → `cadera-90-90` → `libro-abierto-toracico` → `movilidad-tobillo-pared` · (d) si el primer espacio `principal` es cargable con carga conocida: **series de aproximación** de texto, 8 rep al 50 % y 4 rep al 70 % de la carga de trabajo (no se registran). |

En sesiones M y T, el calentamiento de 10 min es solo (a) + (b).

### 7.2 Vuelta a la calma
| Opción | Contenido |
|---|---|
| 0 min (= v1) | nada |
| 5 min | 2 ejercicios de movilidad (1 × 45 s o 1 × 8 por lado) + 1 min de respiración lenta por la nariz (texto fijo) |
| 10 min | `rodillo-espuma` 2 min si el kit tiene rodillo y la sesión es DURA o MEDIA, + 3 ejercicios de movilidad (4 si no hay rodillo) + 1 min de respiración |

Grupo de movilidad según la sesión: si la plantilla tiene piernas «alta» o «media» → `estiramiento-flexores-cadera`, `cadera-90-90`, `movilidad-tobillo-pared`, `sentadilla-profunda-mantenida`, `gato-camello`. Si no → `libro-abierto-toracico`, `dislocaciones-hombro`, `gato-camello`, `cadera-90-90`. Se toman los primeros elegibles y no usados en la sesión, **empezando** en la posición `numeroSemana mod largo` (rotación semanal). Las sesiones M no llevan vuelta a la calma.

### 7.3 Efecto en el tiempo de la sesión
El calentamiento de 5 min ya estaba incluido en v1. Para la tabla v1 §4.4 se usa:
```
minutosParaTabla = minutosDelDía − (calentamiento − 5) − vueltaCalma
```
Ejemplo: 60 min con calentamiento de 10 y vuelta a la calma de 5 → 50 → fila 45–59 → 5 espacios.

---

## 8. Minutos distintos por día

- Dato: `minutosPorDia: Partial<Record<DiaSemana, number>>`, de 20 a 120 en pasos de 5. Un día sin valor usa `minutosSesion`.
- **Ubicación:** se suman las preferencias de §3.3 (las sesiones exigentes buscan los días largos; las SUAVE, los cortos).
- **Recorte:** cada sesión usa los minutos de **su** día en §7.3 y v1 §4.4.
- Si un día queda con `minutosParaTabla < 20`, solo admite M (o T) con un aviso: *«{día}: con {n} min solo entra una sesión de movilidad.»*

---

## 9. Ritmo de progresión

Reemplaza los números de v1 §8.2–§8.4 según la opción. `normal` = v1 sin cambios.

| Regla | Conservador | Normal (v1) | Agresivo |
|---|---|---|---|
| Subir carga: condición | todas las series en rMax y RPE ≤ Robj **2 semanas seguidas** | 1 semana | 1 semana |
| Subir carga tren inferior¹ | +2,5 % | +5 % | +7,5 % |
| Subir carga resto | +1,25 % | +2,5 % | +5 % |
| Salto extra | — | — | si RPE ≤ Robj − 1,5: tren inferior +10 %, resto +7,5 % |
| Tope del redondeo hacia arriba | +10 % (si no, +1 rep) | +10 % | +12,5 % |
| No cargable: reps | +1 cada 2 semanas | +1 por semana | +2 por semana |
| No cargable: segundos | +5 s cada 2 semanas | +5 s | +10 s |
| No cargable: metros | +5 m cada 2 semanas | +5 m | +10 m |
| Bajar tras 2 semanas sin completar | −10 % | −10 % | −10 % |
| Potencia/técnica: subir dificultad si RPE ≤ 6 | 3 semanas seguidas | 2 semanas | 2 semanas |

¹ Tren inferior = patrones `sentadilla`, `unilateral_pierna`, `bisagra`, `extension_cadera`, `acarreo`, `locomocion` (igual que v1).

**Límites de seguridad:**
- Edad ≥ 50, o cualquier lesión **actual**: como máximo `normal` (agresivo se trata como normal y se avisa una vez).
- Ejercicio con zona en `precauciones` y lesión pasada: ese ejercicio usa `conservador` (reemplaza el «mitad del incremento» de v1; es equivalente en %, y además pide 2 semanas).
- Semana previa a carrera: no se sube carga (v1 §7), con cualquier ritmo.
- El tope de carga del equipo (§1.4) se aplica después del cálculo.

---

## 10. Frecuencia de descarga

| Opción | Semanas de carga antes de descargar |
|---|---|
| `automatica` (= v1) | básico 4, intermedio 3, avanzado 3 |
| `3`, `4`, `5`, `6` | ese número |

**Topes** (se aplica el menor y se avisa): edad ≥ 50 → máx. 4 · ritmo `agresivo` → máx. 4 · nivel avanzado → máx. 5 · nivel básico → máx. 6.
No existe la opción «sin descarga». La **descarga anticipada** de v1 §9.2 sigue activa con cualquier opción. El contenido de la semana de descarga no cambia (v1 §9.3).

---

## 11. Test inicial de condición

### 11.1 Cuándo
- Se ofrece (opcional) al crear el perfil y como botón «Hacer test de condición». Se recomienda repetirlo al comenzar un mesociclo (después de una descarga); como mínimo cada **4 semanas** entre tests.
- Duración: 25–35 min. Reemplaza a una sesión de la semana o va en un día libre. **No** se hace el día anterior ni el mismo día que bici `fuerte`, ni en semana de carrera.
- Empieza con el calentamiento de 10 min (§7.1).

**Texto fijo antes del test:** *«Esto no es un test máximo. Para cada prueba, detente 1–2 repeticiones antes de que la técnica se rompa. Si aparece dolor, para y márcalo: esa prueba se omite. Esto no reemplaza la evaluación de un profesional de la salud.»*

### 11.2 Pruebas de peso corporal (definen el nivel)

Pausa de 2–3 min entre pruebas. Cada prueba se elige según kit y lesiones; si no hay opción segura, **se omite**. Lesión actual en una zona contraindicada o en precaución → se omite esa prueba. Lesión pasada en precaución → se hace con tope (indicado).

| Prueba | Opción 1 | Opción 2 (si la 1 no es posible) | Se omite si | Cómo se mide |
|---|---|---|---|---|
| T1 Empuje | `flexiones` | `flexiones-inclinadas` (si hace < 5 flexiones; puntúa 0) | hombro o muñeca actual | reps seguidas con técnica completa, sin pausa > 2 s; tope 50 (muñeca/hombro pasada: tope 20) |
| T2 Tirón | `dominadas` (si hay `barra_dominadas`) | `remo-invertido` (barra a la altura de la cadera, pies en el suelo) | hombro actual; no hay barra, TRX ni mesa firme | reps seguidas; tope 25 |
| T3 Piernas | `sentadilla-bulgara-peso-corporal` (bajada en 2 s, cuenta la pierna más débil) | `puente-gluteo-unilateral` (si hay lesión de rodilla o tobillo, actual o pasada) | — | reps por pierna; tope 30 (búlgara) / 40 (puente) |
| T4 Core | `plancha-frontal` | `plancha-lateral`, peor lado (si lumbar actual) | hombro actual | segundos hasta que la cadera cae o sube; tope 120 s (lateral 90 s) |
| T5 Agarre | `colgarse-barra` | — | hombro o muñeca actual; sin barra | segundos colgado con hombros activos; tope 120 s |

**Puntaje por prueba (0 / 1 / 2):**

| Prueba | 0 | 1 | 2 |
|---|---|---|---|
| T1 flexiones | < 10 | 10–24 | ≥ 25 |
| T2 dominadas | 0–2 | 3–9 | ≥ 10 |
| T2 remo invertido | < 8 | 8–15 | ≥ 16 |
| T3 búlgara | < 10 | 10–19 | ≥ 20 |
| T3 puente unilateral | < 15 | 15–29 | ≥ 30 |
| T4 plancha frontal | < 45 s | 45–89 s | ≥ 90 s |
| T4 plancha lateral | < 30 s | 30–59 s | ≥ 60 s |
| T5 colgarse | < 30 s | 30–59 s | ≥ 60 s |

**Nivel sugerido** = promedio de los puntajes de las pruebas hechas: < 0,8 → básico · 0,8–1,59 → intermedio · ≥ 1,6 → avanzado.
- Hacen falta **al menos 3 pruebas**; con menos, se mantiene el nivel declarado.
- El nivel sugerido no puede superar el nivel declarado en más de un escalón.
- La app **sugiere** y el piloto confirma («Sugerimos nivel intermedio. ¿Lo usamos?»). Cambiar de nivel aplica desde el plan siguiente.

### 11.3 RM estimado (opcional; define cargas, no el nivel)

Solo si el kit tiene pesas. Hasta **3 ejercicios**, uno por grupo, el primero elegible de cada lista:
- Piernas: `sentadilla-trasera-barra` (solo nivel declarado intermedio o avanzado y con `rack`) → `sentadilla-goblet` → `prensa-piernas`.
- Empuje: `press-banca-mancuernas` → `press-militar-mancuernas`.
- Tirón: `remo-mancuerna-un-brazo` → `jalon-polea` → `remo-polea-sentado`.

**Protocolo por ejercicio:**
1. 2 series de aproximación: 10 rep livianas y 5 rep medianas.
2. Hasta **3 intentos** (edad ≥ 50: 2) con 3 min de pausa: elegir una carga que permita **5–8 rep dejando 2 en reserva** (RPE 8). Con lesión pasada en una zona de `precauciones`: dejar 3 en reserva (RPE 7).
3. Si hizo > 10 rep, subir la carga y repetir; si hizo < 3, bajar. Se queda el intento válido con más carga.
4. Nunca al fallo. Si la técnica se rompe o aparece dolor, se termina esa prueba.
5. Si `max_disponible` no alcanza para quedar en 5–10 rep, se registra igual (el RM queda subestimado: es lo seguro).

**Fórmula** (Epley con repeticiones en reserva):
```
RIR = 10 − RPE_informado
RM_est = carga × (1 + (reps + RIR) / 30)
```

### 11.4 Cargas iniciales
```
carga_semana1 = RM_est / (1 + (rMax + RIRobj) / 30) × 0,95
   rMax y RIRobj = 10 − rpeMax salen de la fila de v1 §6.1 para el nivel confirmado y el bloque del espacio
   redondear hacia ABAJO al peso disponible y aplicar el tope del equipo (§1.4)
```
Ejemplo: goblet, RM_est 40 kg, intermedio (4 × 6–8, RPE 7–8) → 40 / (1 + (8 + 2)/30) × 0,95 = 28,5 → 28 kg.

### 11.5 Transferencia a ejercicios parecidos (factor sobre el RM_est de la prueba)

| Prueba | Ejercicio | Factor | Unidad |
|---|---|---|---|
| sentadilla-trasera-barra | peso-muerto-rumano-barra | 0,80 | barra |
| sentadilla-trasera-barra | hip-thrust-barra | 1,00 | barra |
| sentadilla-trasera-barra | sentadilla-goblet | 0,40 | una pesa |
| sentadilla-trasera-barra | sentadilla-bulgara-mancuernas | 0,18 | por mano |
| sentadilla-trasera-barra | peso-muerto-rumano-mancuernas | 0,30 | por mano |
| sentadilla-goblet | sentadilla-bulgara-mancuernas | 0,40 | por mano |
| sentadilla-goblet | peso-muerto-rumano-mancuernas | 0,60 | por mano |
| sentadilla-goblet | step-up-cajon | 0,30 | por mano |
| sentadilla-goblet | peso-muerto-unilateral-kb | 0,50 | una pesa |
| press-banca-mancuernas | press-militar-mancuernas | 0,60 | por mano |
| remo-mancuerna-un-brazo | curl-martillo | 0,35 | por mano |
| remo-mancuerna-un-brazo | paseo-maleta / paseo-granjero | 1,00 | por mano |
| jalon-polea | remo-polea-sentado | 0,90 | máquina |

El RM transferido entra en la fórmula de §11.4. Si un ejercicio puede heredar de dos pruebas, se usa el menor resultado.

### 11.6 Carga exploratoria (todo lo demás)
Para un ejercicio cargable sin carga conocida, la primera semana muestra: *«Elige una carga con la que podrías hacer {rMax + 2} repeticiones (RPE ~7).»* Lo registrado esa semana pasa a ser la carga base.

### 11.7 Datos que se guardan
```ts
interface ResultadoTest {
  fecha: string
  pruebas: Record<'T1' | 'T2' | 'T3' | 'T4' | 'T5', { ejercicioId: string; valor: number; puntaje: 0 | 1 | 2 } | null>
  rm: Record<string, { cargaKg: number; reps: number; rpe: number; rmEstKg: number }>
  nivelSugerido: Nivel | null
  nivelConfirmado?: Nivel
}
```
`DatosApp.tests: ResultadoTest[]`. Entra en el respaldo JSON.

---

## 12. Cobertura revisada (simulador)

`python3 tools/simular.py` (desde `src/data`) llena las 13 plantillas para **9 lesiones × 9 kits × 2 niveles** y cuenta los espacios **clave** (principal y técnica) que quedan vacíos.

Kits: los 4 atajos, más `minimo_absoluto` (solo pared y toalla: cuarto de hotel), `solo_kb16` (entorno de casa + una kettlebell de 16 kg), `trx_y_banda`, `mancuernas_10` (mancuernas hasta 10 kg + banco) y `plaza` (exterior sin bici).

### 12.1 Espacios clave vacíos (básico + avanzado)

**automatica** (F1, F2, P, P2, R, M, T)

| lesión | gimnasio | casa | sin_equipo | exterior | mínimo | kb16 | trx+banda | manc. 10 | plaza |
|---|---|---|---|---|---|---|---|---|---|
| sin lesión | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| rodilla actual | 0 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 |
| hombro actual | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| lumbar actual | 0 | 0 | 1 | 0 | 1 | 1 | 1 | 0 | 0 |
| muñeca actual | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| tobillo actual | 0 | 1 | 2 | 1 | 2 | 1 | 2 | 1 | 1 |
| cuello actual | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| rodilla pasada | 0 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| rodilla + tobillo actual | 0 | 2 | 2 | 3 | 2 | 2 | 2 | 2 | 2 |

**cuerpo_completo**: los mismos valores que `automatica` (sin M/T), salvo rodilla + tobillo en exterior: 2.

**superior_inferior** (I1, I2, S1, S2)

| lesión | gimnasio | casa | sin_equipo | exterior | mínimo | kb16 | trx+banda | manc. 10 | plaza |
|---|---|---|---|---|---|---|---|---|---|
| sin lesión | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| rodilla actual | 1 | 1 | 2 | 2 | 4 | 1 | 2 | 2 | 2 |
| hombro actual | 0 | 4 | 8 | 8 | 8 | 4 | 4 | 4 | 8 |
| lumbar actual | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| muñeca actual | 0 | 0 | 4 | 4 | 8 | 0 | 0 | 0 | 4 |
| tobillo actual | 1 | 1 | 2 | 2 | 4 | 1 | 2 | 2 | 2 |
| cuello actual | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| rodilla pasada | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 0 |
| rodilla + tobillo actual | 1 | 1 | 4 | 4 | 4 | 3 | 4 | 2 | 4 |

**empuje_traccion_piernas** (I1, I2, EMP, TIR)

| lesión | gimnasio | casa | sin_equipo | exterior | mínimo | kb16 | trx+banda | manc. 10 | plaza |
|---|---|---|---|---|---|---|---|---|---|
| sin lesión | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| rodilla actual | 1 | 1 | 2 | 2 | 4 | 1 | 2 | 2 | 2 |
| hombro actual | 2 | 6 | 10 | 10 | 10 | 6 | 6 | 6 | 10 |
| lumbar actual | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| muñeca actual | 2 | 2 | 6 | 6 | 10 | 2 | 2 | 2 | 6 |
| tobillo actual | 1 | 1 | 2 | 2 | 4 | 1 | 2 | 2 | 2 |
| cuello actual | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| rodilla pasada | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 0 |
| rodilla + tobillo actual | 1 | 1 | 4 | 4 | 4 | 3 | 4 | 2 | 4 |

**Sin lesión, ningún kit deja espacios clave vacíos en ninguna división**, ni siquiera con solo pared y toalla. Con la biblioteca v1 había 8 huecos sin lesión (P·4 de nivel básico fuera del gimnasio); los cerró `empuje-explosivo-pared`.

### 12.2 Brechas conocidas (decisiones de seguridad, no errores)
- **Hombro o muñeca actual + división superior/inferior o empuje/tracción/piernas:** casi no hay tren superior seguro. Por eso §2 pasa a cuerpo completo mientras dure la lesión. Con esa regla, la cobertura real es la de `cuerpo_completo` (1 hueco).
- **Rodilla o tobillo actual:** sin saltos. P·3, P2·3 e I2·3 se llenan con potencia de tren superior (paso B) o se quitan. P/P2 se degradan a R si quedan vacíos los espacios 3 y 4 (v1).
- **Lumbar actual, nivel básico:** P2·3 (salto con foco técnica) puede quedar vacío fuera del gimnasio.
- **Rodilla actual en I1:** el espacio 3 (sentadilla) se llena con extensión de cadera (puente) y entonces el espacio 4 (bisagra) puede quedar vacío en kits sin pesas.
- **Muñeca actual:** siguen sin agarre seguro `escurrir-toalla` y `extension-muneca-mancuerna` (contraindicados). Con muñeca **pasada** ahora están `pinza-discos` y `curl-martillo` (solo precaución, RPE ≤ 7).
- **Kit `minimo_absoluto`:** no hay tirón (ni barra, ni TRX, ni mesa). Las sesiones S/TIR lo reemplazan por otro ejercicio de tren superior o quitan el espacio, y aparece el aviso de equipo de §2.

### 12.3 Equivalencia con v1
- `tools/fixture_simular.py` regenera el fixture **solo con las plantillas v1** y el motor TS actual da los mismos ejercicios que la referencia en Python con la biblioteca v2 (840 casos; `npm test` 135/135 en verde). Cuando el motor implemente `regionPasoB` y las plantillas nuevas, hay que cambiar `simular.V1` por `simular.P` en el fixture.
- Con los valores por defecto de migración (§0), la elegibilidad por kit da lo mismo que el filtro por ambiente de v1, porque los ambientes de la biblioteca se derivan de los mismos atajos.

---

## 13. Lista de implementación para el Ingeniero

1. **Tipos:** `Ejercicio` + `equipoReq: string[][]` y `carga: {piezas: string[]; modo: 'par' | 'una' | 'barra' | 'maquina'; minKg: number; opcional: boolean} | null`; `Espacio` + `regionPasoB?: 'superior' | 'inferior'`; `CodigoPlantilla` + `'I1' | 'I2' | 'S1' | 'S2' | 'EMP' | 'TIR'`.
2. **Perfil (esquema v3)** con migración desde v2 según §0: `equipo: Equipo` (§1.2), `division`, `focoSecundario?`, `enfasis: Zona[]` (máx. 2), `variedad`, `calentamientoMin: 5 | 10`, `vueltaCalmaMin: 0 | 5 | 10`, `minutosPorDia`, `ritmo`, `descarga: 'automatica' | 3 | 4 | 5 | 6`, `tests: ResultadoTest[]`.
3. **Filtro:** `esElegible` usa §1.3 (kit) en lugar de `ambientes`. T requiere `bici` y `espacio_seguro`.
4. **Selección:** `regionPasoB` en el paso B (§3bis), criterio 4b del foco secundario (§4), claves de rotación de §6.
5. **Reparto y ubicación:** tablas de §2.1, cargas por grupo y restricciones de §3.
6. **Generación:** énfasis (§5), calentamiento y vuelta a la calma (§7), minutos por día (§8).
7. **Progresión:** ritmo (§9), tope de carga del equipo e incrementos por pieza (§1.4; reemplaza `incrementoCarga` por nombre), frecuencia de descarga (§10).
8. **Test inicial** (§11): pantalla guiada, cálculo de nivel y cargas, guardado en el respaldo.
9. **Pruebas:** fixture con todas las plantillas; casos de tope de carga (kettlebell `[16]` en `swing-kettlebell` con progresión), de bloqueo de división por lesión y de minutos por día.
