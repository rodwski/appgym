# APPGYM: reglas del motor de planes v3 (APP-8)

Este documento **amplía** las reglas v1 (documento `reglas` de APP-1) y v2 (`docs/reglas-v2.md`, APP-4). Lo que no se menciona acá sigue igual. Igual que antes, todo está escrito como tablas o pseudocódigo para implementarlo tal cual. Si una regla no cubre un caso, el motor elige la opción **más conservadora**: menos volumen, menos impacto o quitar el ejercicio.

> **Seguridad (se mantiene y se amplía).** La app **no diagnostica**. El piloto elige el tipo de lesión (lo que le dijo un profesional, o «No sé») y marca su dolor; la app nunca sugiere un tipo ni interpreta síntomas. Con esos datos el motor solo decide **cuánto** cargar la zona: normal, con límites, con ejercicios de readaptación generales, o nada. Los ejercicios de readaptación son ejercicios generales de bajo riesgo: **no reemplazan un plan de kinesiología**. Si el piloto tiene uno, marca «Sigo un plan de mi kinesiólogo» y la app no agrega readaptación (§1.6). Ante dolor alto, señales de alarma, una lesión aguda o una cirugía sin alta, la zona queda **fuera** del plan y el texto recomienda consultar a un kinesiólogo o médico.

**Archivos:** `src/data/ejercicios.json` (biblioteca v3, **121 ejercicios**, 28 de readaptación), `tools/gen_biblioteca.py` (fuente de verdad), `tools/validar_biblioteca.py` (verificador, CI), `tools/simular.py` (referencia en Python; `--v3` comprueba §1 y sale con 1 si falla; también va en el CI).

---

## 0. Resumen de cambios y precedencia

| # | Cambio | Sección | Perfil nuevo | Migración de un perfil v5 |
|---|---|---|---|---|
| 1 | Lesión calificada (tipo, dolor 0–10, señales de alarma) y grado G0–G3 | §1.1–§1.5 | se pide al cargar la lesión | `actual` → **SC** (sin calificar) = igual que v2; `pasada` → **G0** |
| 2 | Bloque de readaptación | §1.6 | automático en G1 y G2 | ninguno hasta que se califique |
| 3 | Control del dolor (semáforo) | §1.7 | activo con cualquier lesión G1–G2 | activo al calificar |
| 4 | Experiencia previa y salto de la etapa de inicio | §2 | se pregunta en el asistente | sin dato = plan idéntico al de hoy |
| 5 | Registro por serie | §3.1–§3.2 | sí | los registros viejos pasan a series sin perder datos (§4.3) |
| 6 | Progresión por serie y estancamiento | §3.3–§3.6 | sí | sí (los contadores siguen) |

**Precedencia cuando dos reglas chocan** (gana la de arriba; reemplaza la lista de v2 §0):
1. Lesiones: grado, semáforo del dolor y dolor registrado (§1).
2. Carrera (v1 §7).
3. Descarga, programada o anticipada (v1 §9, v2 §10, §3.6).
4. Ubicación respecto de los días en bici (v1 §5, v2 §3).
5. División (v2 §2, con el cambio de §1.5) y minutos por día (v2 §8). El bloque de readaptación se quita **después** de accesorios y core (§1.6.4).
6. Experiencia previa (§2): nunca pasa por encima de 1–5.
7. Foco principal, foco secundario y énfasis (v2 §4, §5).
8. Variedad (v2 §6).

**Supuesto a confirmar con el piloto (pedido 2).** «Etapa de carga del inicio» se interpreta como lo que hoy hace el motor en las primeras semanas del primer bloque: cargas de prueba («elige una carga con la que harías rMax + 2»), objetivo en el mínimo del rango (rMin) y subida de 1 repetición por semana. Con un rango de 6–8, llegar a la carga real de trabajo toma unas 3 semanas. El motor **no** tiene hoy semanas de menor volumen; si el piloto se refería a otra cosa, se ajusta §2.

---

## 1. Lesiones por grado

### 1.1 Datos de la lesión

| Campo | Valores | Pregunta en la app |
|---|---|---|
| `zona` | `rodilla`, `hombro`, `lumbar`, `muneca`, `tobillo`, `cuello` | igual que hoy |
| `lado` | igual que hoy | igual que hoy |
| `estado` | `actual` · `pasada` | «¿Te molesta hoy o está en recuperación?» / «Ya pasó, solo quiero cuidarla» |
| `tipo` | `tendinopatia`, `esguince`, `desgarro`, `contusion`, `postoperatorio`, `fractura`, `luxacion`, `dolor_inespecifico`, `otro` | «¿Qué te dijo un profesional que tienes?». Opción visible: «No sé / nadie me lo dijo» = `dolor_inespecifico` |
| `dolorReposo` | 0–10 | «Dolor quieto, sin mover la zona» |
| `dolorMovimiento` | 0–10 | «Dolor al usarla (subir el brazo, bajar una escalera, apoyar las manos…)» |
| `alarma` | sí/no | «¿Tienes alguno de estos?»: hinchazón grande o que aumenta · la articulación se sale, falla o se traba · hormigueo, adormecimiento o pérdida de fuerza · no puedes apoyar o usar la zona · dolor que te despierta de noche · (lumbar) dolor que baja por la pierna más abajo de la rodilla · (cuello) mareo o dolor que baja por el brazo |
| `inicio` | fecha aproximada (YYYY-MM-DD) | «¿Desde cuándo?» (si es cirugía: fecha de la cirugía) |
| `altaProfesional` | sí/no | solo para `postoperatorio`, `fractura`, `luxacion`: «¿Un profesional te autorizó a entrenar esta zona?» |
| `planKinesiologo` | sí/no | «Sigo ejercicios que me dio mi kinesiólogo». Por defecto **sí** para `postoperatorio`, `fractura` y `luxacion`; **no** para el resto |

Escala de dolor que se muestra siempre: *0 = nada · 1–3 = molestia que no cambia cómo te mueves · 4–5 = dolor que te hace cuidar el movimiento · 6–10 = dolor fuerte.*

### 1.2 Cálculo del grado

`dias = hoy − inicio` (sin `inicio` se toma como 0 días: lo más conservador).

```
si estado == 'pasada'                                        → G0
si falta tipo, dolorReposo o dolorMovimiento                 → SC   (sin calificar)
G3 si se cumple CUALQUIERA:
    dolorReposo ≥ 3
    dolorMovimiento ≥ 6
    alarma
    tipo ∈ {postoperatorio, fractura, luxacion} y no altaProfesional
    tipo ∈ {esguince, desgarro, contusion} y dias < 14       (fase aguda)
G2 si se cumple CUALQUIERA (y no es G3):
    dolorReposo 1–2
    dolorMovimiento 4–5
    tipo == otro
    tipo ∈ {esguince, desgarro, contusion} y dias < 42
    tipo ∈ {postoperatorio, fractura, luxacion} y dias < 84  (con alta)
G1 en el resto: dolorReposo 0 y dolorMovimiento 0–3
```

El grado efectivo de la semana es el **mayor** entre el calculado y `gradoForzado` (lo sube el semáforo, §1.7). La referencia está en `tools/simular.py` (`grado()`).

| Grado | Nombre en la app | Qué significa para el plan |
|---|---|---|
| **G0** | Zona a proteger | se entrena normal, con la precaución de v2 |
| **G1** | Leve | se entrena **con límites** y se agrega **readaptación** |
| **G2** | Moderada | se sacan los ejercicios que la cargan y se agrega **readaptación suave** |
| **G3** | Alta o aguda | se saca **todo** lo que la carga, sin readaptación, y se recomienda ver a un profesional |
| **SC** | Sin calificar | igual que una lesión «actual» de v2 (se saca lo que la carga) y se pide calificarla |

### 1.3 Filtro de ejercicios (reemplaza v1 §1.3)

Para cada lesión L de zona Z y grado G:

| Ejercicio | G0 | G1 | G2 | G3 | SC |
|---|---|---|---|---|---|
| Z en `contraindicaciones` | excluir | excluir | excluir | excluir | excluir |
| Z en `precauciones`, de potencia¹ | con precaución (v2) | **excluir** | excluir | excluir | excluir |
| Z en `precauciones`, patrón excluido en G1² | con precaución | **excluir** | excluir | excluir | excluir |
| Z en `precauciones`, resto | con precaución | **con límites (§1.4)** | excluir | excluir | excluir |
| De readaptación de Z (`readaptacion.zonas` ∋ Z) | solo fase 3 | sí (§1.6) | sí, fase ≤ 2 | no | no |
| Sin relación con Z | normal | normal | normal | normal | normal |

¹ **Potencia** = patrón `salto`, o `focos` incluye `potencia` sin `fuerza` y el bloque es `principal` o `acondicionamiento`.
² **Patrones excluidos en G1:** hombro → `empuje_vertical` (nada por encima de la cabeza); rodilla y tobillo → `salto`. Lumbar, muñeca y cuello: ninguno extra.

Los ejercicios de readaptación nunca llenan los espacios de las plantillas (ya implementado en `seleccion.ts → base()`): solo van en el bloque de §1.6 o agregados a mano.

### 1.4 «Con límites» (G1)

Se aplica a cada ejercicio que tenga Z en `precauciones` y siga elegible en G1:

| Regla | Valor |
|---|---|
| RPE | máximo 7 (`rpeMin = min(rpeMin, 7)`) |
| Series | máximo 3 |
| Tempo (cargables) | `3-0-1` (bajada en 3 s) |
| Carga la primera semana en G1 | 80 % de la última carga registrada del ejercicio, redondeada hacia abajo al peso disponible. Sin carga previa: *«Elige una carga con la que podrías hacer {rMax + 4} repeticiones (RPE ~6).»* |
| Progresión | ritmo `conservador` (v2 §9) y, además, **solo si las 2 últimas semanas fueron verdes** en el semáforo (§1.7). Nunca el salto extra de `agresivo` |
| Rango | aviso fijo: *«Usa solo el rango de movimiento sin dolor. Detente si pasa de 3/10.»* |
| Registro | en cada serie aparece el campo de dolor 0–10 de la zona (§3.1) |

### 1.5 Otras reglas afectadas

| Regla | Antes (v2) | v3 |
|---|---|---|
| División (v2 §2) con hombro o muñeca | `actual` → cuerpo completo | SC, G2, G3 → cuerpo completo. **G1 hombro**: se respeta la división, salvo empuje/tracción/piernas → superior/inferior. **G1 muñeca**: superior/inferior y empuje/tracción/piernas → cuerpo completo |
| Ritmo (v2 §9) | lesión `actual` → máx. `normal` | SC, G1, G2, G3 → máx. `normal`. Los ejercicios con límites (§1.4) usan `conservador` |
| Dolor registrado (v1 §1.4) | marca de dolor → la zona pasa a `actual` y el ejercicio sale una semana | dolor ≥ 4 en una zona **sin lesión** → se crea una lesión **SC** (`porDolorRegistrado`) y ese ejercicio sale la semana siguiente; se pide calificarla. Dolor 1–3 → solo se anota; si se repite en 2 sesiones seguidas, se ofrece calificar la zona. En una zona con lesión manda el semáforo (§1.7) |
| Descarga anticipada (v1 §9.2.3) | dolor en 2 sesiones de la semana | **rojo** en 2 sesiones distintas de la semana (el amarillo no cuenta) |
| Test de condición (v2 §11) | se omite la prueba con la zona `actual` | se omite con G1–G3 y SC; con G0 se hace con aviso |

Cobertura comprobada con `simular.py` (espacios clave vacíos, básico + avanzado, 9 kits): con G1 de hombro, superior/inferior **0** en todos los kits (con v2 «actual» eran hasta 8) y empuje/tracción/piernas 2 (por eso se cambia a superior/inferior). Con G1 de muñeca, superior/inferior deja hasta 8 vacíos sin equipo: por eso pasa a cuerpo completo.

### 1.6 Bloque de readaptación

#### 1.6.1 Cuándo
- Lesiones G1 o G2 con `planKinesiologo = no`. Con G0, solo si la lesión viene de G1 y no terminó la fase 3 (§1.8).
- Como máximo **2 zonas** por sesión: primero las G2 y luego la de mayor `dolorMovimiento`. Si hay más, aviso: *«Tienes más zonas para readaptar de las que entran en una sesión; priorizamos {zona1} y {zona2}.»*
- En **todas** las sesiones de gimnasio de la semana, hasta 4. Si hay menos de 3 días de gimnasio, aviso: *«Puedes repetir los ejercicios de readaptación en casa otro día (unos 10 minutos).»* Fase 3 con impacto (`aterrizaje-escalon-bajo`) no va el día antes de bici `fuerte`; en ese día se usa otro ejercicio.

#### 1.6.2 Qué ejercicios (referencia: `simular.py → bloque_readaptacion()`)
```
fase = L.faseReadaptacion  (al calificar: G2 → 1, G1 → 2; G2 nunca pasa de 2)
pool = ejercicios con readaptacion != null, donde:
         Z ∈ readaptacion.zonas, L.tipo ∈ readaptacion.tipos, grado ∈ readaptacion.grados,
         readaptacion.fase ≤ fase, elegibles por equipo (v2 §1.3)
         y por las OTRAS lesiones del piloto (§1.3), sin repetir en la sesión
elegir 2: el 1.º de la fase actual; el 2.º de la fase anterior (si no hay, de la misma o de otra menor)
orden dentro de cada fase: sha1(id + mesocicloId + zona)   → se mantienen todo el mesociclo
```
Así, G1 de hombro da un ejercicio de fuerza lenta y un isométrico; G2 da dos isométricos.

#### 1.6.3 Dosis (reemplaza la tabla de v1 §6.1 para este bloque)

| Fase | Series × dosis | Descanso | RPE | Tempo | Progresión (solo con semana verde) |
|---|---|---|---|---|---|
| 1 Isométricos y control | 4 × 30 s (o 3 × 8 si es por repeticiones con pausa) | 45–60 s | 4–6 | sostener | +5 s por semana hasta 45 s (o +1 rep hasta 10); después, más fuerza de empuje o banda más dura |
| 2 Fuerza lenta | 3 × 10 (o 3 × 30 s) | 60 s | 6–7 | `3-0-3` | +1 rep por semana hasta 15 (o +5 s hasta 45 s); en 15: +1 a 2 kg o banda más dura y vuelve a 10 |
| 3 Retorno | 3 × 8 (`aterrizaje-escalon-bajo`: 3 × 5) | 60–90 s | 6–7 | controlado | +1 rep por semana hasta 12 (aterrizajes hasta 8). Los aterrizajes cuentan en el máximo de contactos de v1 §6.3 |

Siempre con el dolor de la zona ≤ 3/10. Tiempo estimado del bloque: 8 min.

#### 1.6.4 Ubicación y tiempo
- Va **después de la activación y antes del primer principal** (bloque `readaptacion`, espacios 200, 201…).
- Si no entra en los minutos del día (v1 §4.4 y v2 §8), el orden de recorte pasa a ser: activación extra → acondicionamiento → accesorios → core → **readaptación** → principales. Si solo entra uno, queda el de la fase actual.

#### 1.6.5 Cambio de fase

| Condición | Acción |
|---|---|
| Fase 1, **2 semanas verdes** seguidas (≥ 2 sesiones registradas con readaptación cada semana) | pasa a fase 2 (también en G2) |
| Fase 2, **3 semanas verdes** seguidas y grado G1 con `dolorMovimiento ≤ 2` | pasa a fase 3 |
| Semana amarilla | se queda en la fase, sin subir dosis |
| Semana roja | baja una fase (mínimo 1) |

### 1.7 Control del dolor (semáforo)

Aplica a los ejercicios con límites (§1.4), a los de readaptación y a cualquier ejercicio con la zona en `precauciones` (G0).

**Qué se pregunta:**
- **Durante:** en cada serie de esos ejercicios, «Dolor en {zona} (0–10)», prellenado con 0.
- **Al día siguiente:** la primera vez que se abre la app después de una sesión con esa zona (o al empezar la sesión siguiente si fue antes): *«¿Cómo amaneció tu {zona}? (0–10)»*. Se compara con la **base** = `dolorMovimiento` de la última evaluación (§1.8).

**Colores:**

| Color | Durante el ejercicio | Al día siguiente |
|---|---|---|
| Verde | dolor ≤ 3 | ≤ base + 1 |
| Amarillo | 4–5 | base + 2, o cualquier dolor nuevo en reposo de 1–2 |
| Rojo | ≥ 6, o tuvo que parar el ejercicio | ≥ base + 3, o dolor en reposo ≥ 3 |

El color de una **sesión** es el peor de sus series y del control del día siguiente. El color de la **semana** es el peor de sus sesiones.

**Qué hace la app:**

| Momento | Verde | Amarillo | Rojo |
|---|---|---|---|
| En la sesión, al marcar la serie | nada | *«Baja la carga o el rango en la próxima serie.»* La serie siguiente propone −20 % de carga | *«Para este ejercicio por hoy.»* Las series que faltan quedan como no hechas (con motivo dolor) |
| Próxima vez que sale el ejercicio | progresión normal de su regla | misma carga y dosis, sin subir; si fue amarillo 2 veces seguidas: −20 % | el ejercicio sale la semana siguiente (v1 §1.4) y vuelve después con −20 % |
| Grado de la lesión | puede bajar en la reevaluación (§1.8) | sin cambios | `gradoForzado` = grado + 1 (mínimo G2) hasta una semana entera verde. **2 rojos en 14 días → G3** con el texto de consulta |
| Fase de readaptación | cuenta para subir (§1.6.5) | no cuenta | baja una fase |

### 1.8 Reevaluación semanal, mejoría y alta

- Al cerrar la semana (o al generar la siguiente), para cada lesión `actual`: *«¿Cómo está tu {zona} esta semana?»* con dolor en reposo y al moverse, prellenados con los valores anteriores, y la pregunta de alarma. Se guarda en `evaluaciones` y se recalcula el grado (§1.2).
- **Mejoría:** el grado baja **como máximo un nivel por semana**. De G3 a G2 hace falta, además, que no haya alarma, que hayan pasado los 14 días de una lesión aguda y, en cirugía, fractura o luxación, que tenga el alta. Texto: *«Si un profesional te autorizó, puedes volver a entrenar esta zona de a poco.»*
- **Empeora:** se aplica el grado nuevo enseguida, sin límite de pasos.
- **Sin mejoría:** G2 durante 3 semanas seguidas, o G1 durante 8 semanas sin llegar al alta → aviso de consulta (§1.9).
- **Alta de la lesión:** `dolorReposo = 0` y `dolorMovimiento = 0` en **2 reevaluaciones seguidas** y fase 3 terminada con 2 semanas verdes (o, con plan del kinesiólogo, solo lo primero) → la app ofrece *«¿Marcamos tu {zona} como recuperada?»*. Si el piloto acepta, la lesión pasa a `pasada` (G0). Nunca se cambia sola.

### 1.9 Textos fijos (se suman a v1 §10)

| Cuándo | Texto |
|---|---|
| G1 | *«Entrenas tu {zona} con límites y sumamos ejercicios de readaptación. Detente si el dolor pasa de 3/10. Esto no reemplaza la evaluación de un profesional de la salud.»* |
| G2 | *«Sacamos los ejercicios que cargan tu {zona} y sumamos readaptación suave. Si en 2 semanas no mejora, o empeora, consulta a un kinesiólogo.»* |
| G3 | *«Por lo que marcaste, sacamos del plan todo lo que carga tu {zona}. Te recomendamos consultar a un kinesiólogo o médico antes de volver a entrenarla. El resto del cuerpo sigue entrenando.»* |
| Alarma | *«Con estos síntomas, consulta pronto a un médico o kinesiólogo.»* (además de G3) |
| Cirugía, fractura o luxación sin alta | *«Esta zona vuelve al plan cuando un profesional te dé el alta para entrenarla.»* |
| SC | *«Califica tu lesión de {zona} (tipo y dolor) para que ajustemos el plan. Mientras tanto la cuidamos sacando los ejercicios que la cargan.»* |
| Sin mejoría (§1.8) | *«Tu {zona} no mejora como esperábamos. Te recomendamos consultar a un kinesiólogo.»* |
| Bloque de readaptación | *«Ejercicios generales de readaptación. Si tienes un plan de tu kinesiólogo, sigue el suyo y desactiva estos en la lesión.»* |

### 1.10 Ejercicios de readaptación nuevos (biblioteca v3)

28 ejercicios con el campo `readaptacion = {zonas, tipos, grados, fase}`. Todos son de nivel básico y bloque `activacion` (si se agregan a mano con el motor actual reciben la dosis suave de activación). Grados por fase: fase 1 y 2 → G1 y G2; fase 3 → G0 y G1 (y llevan su zona en `precauciones`). Tipos: casi todos los de fase 1 sirven para cualquier tipo, incluso cirugía, fractura y luxación con alta; los de fase 2 y 3 nunca se etiquetan para esos tres (el verificador lo exige).

| Zona | Fase 1: isométricos y control | Fase 2: fuerza lenta | Fase 3: retorno |
|---|---|---|---|
| Hombro | `isometrico-rotacion-externa-pared` · `isometrico-abduccion-pared` | `rotacion-externa-lado` · `elevacion-plano-escapular` · `flexion-pared-plus` | `rotacion-externa-90-banda` · `transferencia-peso-cuadrupedia` |
| Rodilla | `isometrico-extension-rodilla` · `contraccion-cuadriceps-toalla` · `sentadilla-espanola-banda` | `extension-terminal-rodilla` · `sentadilla-caja-alta-tempo` · `step-down-lento` | `aterrizaje-escalon-bajo` |
| Lumbar | `puente-isometrico` · `curl-up-mcgill` · `plancha-lateral-rodillas` | `bisagra-cadera-pared` | `peso-muerto-desde-escalon` |
| Muñeca | `isometrico-muneca` · `agarre-toalla-suave` | `prono-supinacion-palo` · `extension-muneca-lenta` | `transferencia-peso-cuadrupedia` |
| Tobillo | `isometrico-tobillo-pared` · `alfabeto-tobillo` | `elevacion-talones-lenta` · `equilibrio-unipodal-apoyo` | `aterrizaje-escalon-bajo` |
| Cuello | `flexion-craneocervical` | — (sigue `retraccion-cervical` de la biblioteca normal) | — |

Cada uno trae descripción, utilidad en la bici, alternativas y búsqueda de vídeo en YouTube (`video: null`, como el resto). El verificador exige, para hombro, rodilla, lumbar, muñeca y tobillo: fases 1 y 2 sin equipo, las 3 fases con el equipo de casa y al menos un ejercicio para cada tipo de lesión. `simular.py --v3` exige 2 ejercicios por zona en G1 y G2 en todos los kits salvo el mínimo absoluto (pared y toalla), y comprueba el ejemplo de §1.11.

### 1.11 Ejemplo comprobado (`python3 ../../tools/simular.py --v3`)

Tendinopatía de hombro, intermedio, F1 + F2 + M:

| Caso | Grado | Trabajo de hombro con límites | Readaptación |
|---|---|---|---|
| Reposo 0, al moverse 2 | G1 | gimnasio: `remo-polea-sentado`, `flexiones-pies-elevados`, `plancha-frontal`, `remo-banda`, `plancha-toque-hombro`, `copenhagen-plank` (sin press por encima de la cabeza) | `flexion-pared-plus` (fase 2) + `isometrico-rotacion-externa-pared` (fase 1) |
| Reposo 0, al moverse 5 | G2 | ninguno | `isometrico-rotacion-externa-pared` + `isometrico-abduccion-pared` |
| Reposo 3, al moverse 7 | G3 | ninguno | ninguna + texto de consulta |
| Esguince de hace 5 días | G3 | ninguno | ninguna + texto de consulta |
| Lesión migrada sin calificar | SC | ninguno (igual que hoy) | ninguna + pedido de calificar |

Lo mismo pasa con los kits casa y sin equipo (en casa, `remo-invertido` y `paseo-granjero`). Ningún caso incluye un ejercicio con el hombro contraindicado.

---

## 2. Piloto que ya entrena (saltar la etapa de inicio)

### 2.1 La etapa de inicio
Es lo que el motor hace hoy en las primeras semanas cuando no conoce al piloto, y **sigue igual** para quien empieza:
- Ejercicios cargables sin carga conocida: carga exploratoria (v2 §11.6).
- Con carga del test: `RM_est / (1 + (rMax + RIRobj)/30) × 0,95` (v2 §11.4).
- Objetivo de la semana 1 = rMin; sube 1 repetición por semana hasta rMax antes de subir la carga.

### 2.2 Cómo se declara la experiencia (asistente y Perfil)

| Pregunta | Opciones → valor guardado |
|---|---|
| «¿Cuántos meses llevas entrenando fuerza (con pesas, máquinas o peso corporal con carga) al menos 2 veces por semana, sin parar más de 2 semanas seguidas?» | Nunca o menos de 1 → 0 · 1–2 → 1 · 3–5 → 3 · 6–11 → 6 · 12 o más → 12 (`mesesContinuos`) |
| «¿Cuándo fue tu última sesión de fuerza?» | Esta semana o la pasada → 0 · Hace 2 a 4 semanas → 2 · Hace más de 4 semanas → 5 (`semanasSinEntrenar`) |
| «¿Cuánto levantas hoy?» (opcional, solo si `mesesContinuos ≥ 3`) | para los ejercicios con carga que puede tener su plan según el equipo: kg × repeticiones y, opcional, RPE |

### 2.3 Categoría

| Categoría | Condición |
|---|---|
| `nuevo` | `mesesContinuos < 3`, o `semanasSinEntrenar = 5` |
| `retoma` | `mesesContinuos ≥ 3` y `semanasSinEntrenar = 2` |
| `entrenado` | `mesesContinuos ≥ 3` y `semanasSinEntrenar = 0` |

Sin respuesta (perfil migrado, o se saltó la pregunta): `nuevo` → plan idéntico al de hoy.

### 2.4 Qué cambia para `entrenado` y `retoma` (solo en el **primer plan** del piloto o al pedir «Empezar de nuevo»)

| Regla | `nuevo` (hoy) | `retoma` | `entrenado` |
|---|---|---|---|
| Carga de un cargable con carga declarada (§2.5) | — | `RM_est / (1 + (rMax + RIRobj)/30) × 0,90` | `RM_est / (1 + (rMax + RIRobj)/30) × 1,00` |
| Carga sin dato | exploratoria: *«… con la que podrías hacer {rMax + 2} (RPE ~7)»* | igual que `nuevo` | *«Elige la carga con la que hoy harías {rMax} repeticiones dejando {RIRobj} en reserva.»* |
| Objetivo semana 1, cargables | rMin | rMin | **rMax − 1** (mínimo rMin) |
| Objetivo semana 1, no cargables (reps o segundos) | rMin | rMin | punto medio del rango, redondeado hacia abajo |
| RPE de la semana 1 | tabla | máx. `min(tabla, 7)` | tabla |
| Ritmo (v2 §9) | el elegido | máx. `normal` en las semanas 1–2 | el elegido (con los topes de v2) |
| Semanas para la descarga | tabla | tabla | tabla |

Series y volumen son los de la tabla del nivel desde la semana 1 en todos los casos (el motor no tiene semanas de volumen reducido). El nivel no cambia solo: si `mesesContinuos = 12` y el nivel declarado es básico, se sugiere hacer el test de condición o elegir intermedio.

### 2.5 Cargas declaradas
```
RM_est = carga × (1 + (reps + RIR) / 30)      con RIR = 10 − RPE; sin RPE se asume RPE 10 (RIR 0)
prioridad: 1) carga declarada del mismo ejercicio  2) RM del test confirmado (v2 §11)
           3) transferencia de v2 §11.5 desde una carga declarada o del test
si hay carga declarada y test de las últimas 8 semanas para el mismo ejercicio, se usa el MENOR RM_est
redondear hacia ABAJO al peso disponible y aplicar el tope del equipo (v2 §1.4)
```
Ejemplo: goblet declarado 28 kg × 8 a RPE 8, intermedio (4 × 6–8, RPE 7–8, RIRobj 2) → RM_est = 28 × (1 + 10/30) = 37,3 → 37,3 / (1 + 10/30) × 1,00 = 28 kg, objetivo 7 repeticiones.

### 2.6 Límites de seguridad

| Caso | Regla |
|---|---|
| Edad ≥ 50 | `entrenado` pide `mesesContinuos ≥ 6` (si no, `retoma`); factor máximo 0,95 |
| Edad ≥ 60 | factor máximo 0,90 y objetivo en rMin (solo se saltea la carga exploratoria) |
| Ejercicio con la zona de una lesión G1 en `precauciones` | manda §1.4 (80 % de la carga y tempo) aunque sea `entrenado` |
| Lesión G2, G3 o SC | sus ejercicios están excluidos (§1.3); el resto del cuerpo usa §2.4 |
| Cirugía, fractura o luxación con alta hace menos de 6 meses | esa zona usa `nuevo` |
| Semana de carrera o la previa (v1 §7) | manda la regla de carrera |

### 2.7 Calibración de las semanas 1 y 2
Durante las 2 primeras semanas de un `entrenado` o `retoma`, y en las 2 semanas siguientes a aplicar cargas del test, un **fallo** (§3.4) baja la carga **10 % enseguida** (no espera 2 semanas). Si le pasa a ≥ 50 % de los ejercicios principales en la semana 1: *«Parece que empezamos alto: bajamos 10 % las cargas.»*

---

## 3. Registro por serie y progresión

### 3.1 Qué se registra

| Por serie | Detalle |
|---|---|
| `tipo` | `trabajo` o `aproximacion` (la aproximación del calentamiento de 10 min no cuenta para la progresión) |
| `valor` | repeticiones, segundos o metros según la unidad del ejercicio |
| `cargaKg` | solo cargables; prellenada con la carga del plan |
| `rpe` | 1–10 en pasos de 0,5; opcional en cada serie |
| `dolor` | 0–10; solo aparece en ejercicios del §1.7 |
| `hecha` | se marca al terminarla; guarda la hora |

| Por ejercicio y sesión | Detalle |
|---|---|
| `nota` | texto libre de hasta 200 caracteres (por ejemplo, «me dolió el agarre») |
| **Nota fija** del ejercicio | se guarda aparte (`notasEjercicio`) y se muestra siempre (por ejemplo, «asiento en 4, polea a la altura del pecho») |

Las notas no cambian el plan: el motor no las lee.

### 3.2 Durante la sesión
- Cada ejercicio muestra sus series como filas prellenadas con el **objetivo y la carga del plan**. Un toque marca la serie «hecha como estaba»; se puede corregir peso, valor, RPE y dolor antes o después.
- Al marcar una serie arranca el temporizador de descanso del ejercicio (APP-5).
- **«La última vez»** debajo del nombre: fecha y series de trabajo del registro más reciente de ese `ejercicioId` en **cualquier** sesión (no solo la del mismo día y plantilla), con la nota de ese día y la nota fija. En cargables, también la **mejor marca** (e1RM, §3.3) y un aviso «¡Nueva mejor marca!» cuando se supera.
- **Sugerencia para la serie siguiente** (solo se muestra; el piloto la acepta con un toque):

| Si la serie recién marcada… | Sugerencia para la siguiente |
|---|---|
| `valor < rMin`, o `rpe ≥ Robj + 2` | −5 % de carga (−10 % si `rpe = 10` o `valor ≤ rMin − 3`). Sin carga: objetivo = el valor logrado |
| es la **1.ª serie**, `rpe ≤ Robj − 3` y `valor ≥ objetivo` | +1 incremento de la pieza (una vez por ejercicio y sesión). **No** con límites por lesión (§1.4), ni en descarga, ni en semana de carrera o la previa, ni en las semanas de calibración (§2.7) |
| dolor amarillo o rojo | lo del §1.7 |

- Sesión terminada: las series sin marcar cuentan como no hechas. `completada` = `si` con ≥ 80 % de las series de trabajo hechas, `parcial` con al menos 1, `no` con 0.
- Si el mismo ejercicio sale otra vez **en la misma semana** (otro día), se propone la carga del plan, salvo que la vez anterior haya tenido un fallo duro (§3.4): entonces −5 %.

### 3.3 Valores derivados de las series de trabajo
```
S          = series del plan
hechas     = series de trabajo marcadas, en orden;  completas = |hechas| ≥ S
valores    = valor de cada serie hecha (las primeras S)
cargaRef   = la carga más repetida entre las series hechas (si empatan, la menor)
rpeEj      = el MAYOR rpe informado entre las series hechas; si no informó ninguno, Robj (igual que hoy)
RIR(serie) = 10 − rpe(serie)  (sin rpe: 10 − Robj)
e1RM(serie)= carga × (1 + (valor + RIR) / 30)          (Epley con RIR, igual que v2 §11)
mejorSemana= el mayor e1RM de la semana para ese ejercicio
```
Además se siguen escribiendo los campos viejos (`valores`, `cargaKg = cargaRef`, `rpe = rpeEj`, `dolor`), así el resto del motor y el texto para IA no cambian.

### 3.4 Progresión de cargables (reemplaza v1 §8.2; los porcentajes son los del ritmo de v2 §9)
```
meta = max(rMax, objetivo)
cumpleTodo = completas y todos los valores ≥ meta y rpeEj ≤ Robj
subeReps   = completas y todos los valores ≥ objetivo y rpeEj ≤ Robj + 0,5
falloDuro  = valores[0] < rMin, o alguna serie con rpe 10, o 2 o más series < rMin
fallo      = no completas, o algún valor < rMin, o rpeEj ≥ Robj + 1,5

si cumpleTodo:
    subir carga según el ritmo (v2 §9), con el tope del equipo (v2 §1.4) y el redondeo de siempre
    NUEVO: con ritmo normal, si todas las series tienen rpe ≤ Robj − 2 → incremento × 2 (tope +10 %)
           (no con límites por lesión, edad ≥ 50 ni semana previa a carrera)
    objetivo = rMin
si no, si subeReps:
    NUEVO: objetivo = min(rMax, menor valor hecho), pero al menos objetivo + 1
           (si hizo 8, 8, 9 con objetivo 6, pasa directo a 8)
si no, si completas y todos ≥ rMin y rpeEj ≤ Robj + 1:
    mantener carga y objetivo
si falloDuro:                                         NUEVO
    carga −5 % la próxima vez, semanasFallo + 1;
    si semanasFallo llega a 2 → −10 % en lugar de −5 % (no se suman)
si no, si fallo:
    mantener; semanasFallo + 1; con 2 seguidas → −10 % (igual que v1)
en las semanas de calibración (§2.7): cualquier fallo → −10 % enseguida
dolor amarillo o rojo en la zona (§1.7): no sube, aunque se cumpla lo anterior
```

### 3.5 No cargables, potencia y técnica
- Reps, segundos y metros: misma regla de v1 §8.3 y v2 §9, con `completas`, `valores` y `rpeEj` de §3.3. Además, `subeReps` permite el salto del menor valor hecho (tope 1,5 × rMax).
- Potencia y técnica (`calidad`): sin cambios (v1 §8.4), con `rpeEj`.
- Intervalos y circuito: se registra cada intervalo o ronda como serie (valor = segundos hechos); no progresan (igual que hoy).

### 3.6 Estancamiento
```
semanasSinMejora (por ejercicio cargable, solo semanas de carga registradas):
    + 1 si mejorSemana ≤ mejor e1RM del mesociclo y el resultado no fue «sube»
    vuelve a 0 con una subida de carga o una mejor marca nueva
estancado = semanasSinMejora ≥ 3
```

| Situación | Acción |
|---|---|
| 1.ª vez estancado en el mesociclo | **Reinicio:** carga −10 %, objetivo = rMin, `semanasSinMejora = 0`. Nota: *«Llevas 3 semanas sin mejorar: bajamos 10 % para volver a subir con mejor técnica.»* |
| Estancado otra vez después del reinicio | `cambiarEnProximoMeso = true`: al empezar el próximo mesociclo se elige otro ejercicio para ese espacio, evitando este (como v2 §6). Si el ejercicio está **fijado** a mano, solo se avisa |
| ≥ 50 % de los ejercicios principales estancados a la vez | descarga anticipada (se suma a v1 §9.2) |
| No cargable sin subir el objetivo en 4 semanas | nota *«Prueba la variante más difícil»* y `listoParaProgresar` si tiene `progresaA` |

Las semanas de descarga, carrera o repetidas (adherencia < 50 %) no cuentan ni reinician el contador.

### 3.7 Adherencia y descarga anticipada con series
- Adherencia (v1 §8.5): usa `completada` calculada en §3.2.
- Descarga anticipada 1 (v1 §9.2): RPE medio de la sesión = promedio de `rpeEj` de los ejercicios `principal` y `accesorio` que tengan RPE.

---

## 4. Modelo de datos (esquema v6) y migración

### 4.1 Tipos nuevos o cambiados (`src/domain/types.ts`)
```ts
export const SCHEMA_VERSION = 6 as const

export type TipoLesion = 'tendinopatia' | 'esguince' | 'desgarro' | 'contusion' | 'postoperatorio'
  | 'fractura' | 'luxacion' | 'dolor_inespecifico' | 'otro'          // ya está en biblioteca.ts
export type Grado = 'G0' | 'G1' | 'G2' | 'G3' | 'SC'
export type ColorDolor = 'verde' | 'amarillo' | 'rojo'

export interface EvaluacionLesion {
  fecha: string            // YYYY-MM-DD
  reposo: number           // 0–10
  movimiento: number       // 0–10
  alarma: boolean
}

export interface Lesion {
  id: string; zona: Zona; estado: EstadoLesion; lado: Lado; descripcion: string
  porDolorRegistrado?: boolean
  // v6 (todos opcionales: sin tipo o sin dolor = SC)
  tipo?: TipoLesion
  dolorReposo?: number
  dolorMovimiento?: number
  alarma?: boolean
  inicio?: string
  altaProfesional?: boolean
  planKinesiologo?: boolean
  faseReadaptacion?: 1 | 2 | 3
  semanasVerdes?: number                       // seguidas, en la fase actual
  semanasEnGrado?: number                      // para «sin mejoría» (§1.8)
  gradoForzado?: 'G2' | 'G3'                   // por semáforo rojo (§1.7)
  rojos?: string[]                             // fechas de sesiones rojas (para «2 en 14 días»)
  evaluaciones?: EvaluacionLesion[]
}

export interface Experiencia {
  mesesContinuos: 0 | 1 | 3 | 6 | 12
  semanasSinEntrenar: 0 | 2 | 5
  cargas: Record<string, { cargaKg: number; reps: number; rpe?: number; fecha: string }>
  declaradaEn: string      // ISO
}
// Perfil + experiencia?: Experiencia

export interface SerieRegistrada {
  tipo: 'trabajo' | 'aproximacion'
  valor: number
  cargaKg?: number
  rpe?: number
  dolor?: number
  hecha: boolean
  hechaEn?: string         // ISO
  motivo?: 'dolor'         // no hecha por dolor rojo
}

export interface EjercicioRegistrado {
  ejercicioId: string; espacio: number
  series?: SerieRegistrada[]       // v6: fuente de verdad
  nota?: string                    // v6
  // derivados (se siguen escribiendo, §3.3):
  valores: number[]; cargaKg?: number; rpe?: number; dolor?: Zona | null
}

export interface ControlDolor { zona: Zona; valor: number; fecha: string; color: ColorDolor }
// RegistroSesion + controlDolor?: ControlDolor[]   (respuestas del día siguiente a esa sesión)
// DatosApp + notasEjercicio: Record<string, string>

// EjercicioPlan + (v6):
//   limites?: { zona: Zona; grado: 'G0' | 'G1' }[]
//   readaptacion?: { zona: Zona; fase: 1 | 2 | 3 }
//   semanasSinMejora?: number; reinicios?: number; cambiarEnProximoMeso?: boolean
//   calibracion?: number            // semanas de calibración que quedan (§2.7)
// BloqueEspacio + 'readaptacion';  ESPACIO_READAPTACION = 200
// SesionPlan.avisos: textos de §1.9
```

### 4.2 Migración de lesiones (v5 → v6)
| v5 | v6 | Efecto en el plan |
|---|---|---|
| `estado: 'actual'` | igual, sin `tipo` ni dolor | **SC** = igual que hoy + pedido de calificar |
| `estado: 'pasada'` | igual | **G0** = igual que hoy |
| `porDolorRegistrado` | igual | SC |
| `descripcion`, `lado`, `id` | iguales | — |

### 4.3 Migración de registros (v5 → v6)
```
para cada EjercicioRegistrado sin series:
    series = valores.map((v, i) => ({
        tipo: 'trabajo', valor: v, cargaKg: cargaKg, hecha: true,
        rpe: i == valores.length − 1 ? rpe : undefined }))
    se conservan valores, cargaKg, rpe y dolor tal cual
```
Con un solo RPE en la última serie, `rpeEj` (el mayor) es igual al RPE viejo y la progresión da lo mismo que antes. Un `dolor` de zona viejo se toma como **rojo** de esa sesión (igual que v1 §1.4).

### 4.4 Resto
- `Perfil.experiencia`: sin valor después de migrar → `nuevo` → plan idéntico.
- `DatosApp.notasEjercicio = {}`.
- Respaldo: exporta v6 y sigue importando v1–v5 con la cadena de migraciones. Prueba: un respaldo v5 real → v6 → mismo plan y misma progresión que hoy con las lesiones SC/G0.

---

## 5. Verificación

| Comprobación | Resultado |
|---|---|
| `python3 tools/validar_biblioteca.py src/data/ejercicios.json` | 121 ejercicios, 0 errores (2 advertencias viejas de muñeca) |
| `python3 ../../tools/simular.py` (cobertura v2) | idéntica a la de antes del cambio |
| `python3 ../../tools/simular.py --v3` | todo ✔ (ejemplo §1.11 en 3 kits y cobertura de readaptación) |
| `python3 tools/fixture_simular.py` | 4368 casos, **fixture idéntico byte a byte** al anterior: los ejercicios nuevos no cambian ningún plan actual |
| `npm test` | 265/265 (248 de antes + 17 nuevas: la biblioteca trae las 3 fases por zona y el motor no pone readaptación en los espacios de las plantillas) |
| `npm run typecheck`, `npm run lint`, `npm run build` | en verde |

---

## 6. Lista de implementación para el Ingeniero

**Ya hecho en este cambio (APP-8):** biblioteca v3 con 28 ejercicios de readaptación y campo `readaptacion`; tipo `Readaptacion`/`TipoLesion` en `biblioteca.ts`; `seleccion.ts → base()` excluye la readaptación de los espacios de las plantillas; verificador y simulador (`--v3`) actualizados; el CI corre `simular.py --v3`.

**Lesiones por grado y experiencia (APP-9):**
1. Esquema v6: tipos de §4.1 (lesión, experiencia) y migración de §4.2 y §4.4.
2. Formulario de lesión (§1.1) con la escala de dolor, la lista de alarmas por zona y «Sigo un plan de mi kinesiólogo». Reevaluación semanal (§1.8) al cerrar la semana.
3. `grado()` (§1.2) y filtro por grado (§1.3) en `elegibilidad.ts`, con la referencia de `simular.py` (`grado`, `eleg_v3`, `limites_v3`).
4. Límites de G1 (§1.4) en dosis y progresión; cambios de división, ritmo, dolor registrado, descarga y test (§1.5).
5. Bloque de readaptación (§1.6): selección (`bloque_readaptacion`), dosis por fase, ubicación, recorte por tiempo y cambio de fase.
6. Semáforo del dolor (§1.7): campo de dolor por serie, control del día siguiente, colores, acciones y `gradoForzado`.
7. Mejoría, «sin mejoría» y alta asistida (§1.8); textos de §1.9.
8. Experiencia (§2): preguntas, categoría, cargas declaradas, primer plan según §2.4, límites de §2.6 y calibración de §2.7.
9. Pruebas: los casos de §1.11 en TS (deben coincidir con `simular.py --v3`), G1 de muñeca con superior/inferior → cuerpo completo, cirugía sin alta → G3, 2 rojos en 14 días → G3, migración v5 → v6 con plan idéntico.

**Registro por serie y progresión (APP-10):**
10. Tipos de registro de §4.1 y migración de §4.3 (sin perder `valores`, `cargaKg`, `rpe`, `dolor`).
11. Pantalla de sesión (§3.2): series prellenadas, marcar con un toque, temporizador al marcar, «la última vez» de cualquier sesión, mejor marca, notas por día y nota fija, sugerencia para la serie siguiente, `completada` automática.
12. Valores derivados (§3.3) que sigan escribiendo los campos viejos.
13. Progresión por serie (§3.4, §3.5): `falloDuro`, salto de repeticiones, incremento doble con RPE muy bajo, calibración.
14. Estancamiento (§3.6) con `semanasSinMejora`, reinicio y cambio en el próximo mesociclo; descarga anticipada por estancamiento.
15. Pruebas: tabla de casos de §3.4 (cumpleTodo, subeReps con salto, mantener, fallo, falloDuro, 2 fallos), reinicio por estancamiento y respaldo v5 importado con progresión igual a la de hoy.

Todo sigue sin servidores ni servicios pagos: costo $0.
