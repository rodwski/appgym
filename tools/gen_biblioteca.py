#!/usr/bin/env python3
"""Genera ejercicios.json (biblioteca APPGYM v2). Fuente de verdad del contenido.

v2 (APP-4): el equipo se expresa con piezas de un catálogo fijo (EQUIPO).
- `equipoReq`: lista de grupos; hace falta AL MENOS UNA pieza de CADA grupo ([] = sin equipo).
- `equipo`: las mismas piezas aplanadas (solo para mostrar y compatibilidad con el motor v1).
- `carga`: de dónde sale la carga externa, cómo se cuenta y el mínimo para que tenga sentido (o null).
- `ambientes`: ya no se escribe a mano; se deriva de los atajos (ATAJOS). Sirve al motor v1.
"""
import json, urllib.parse

# ───────────────────────── CATÁLOGO DE EQUIPO ─────────────────────────
# tipo: "equipo" (se compra o está en el gimnasio) o "entorno" (lo da el lugar).
# peso: qué dato pide la app para limitar la carga sugerida.
#   max_por_unidad = un peso máximo por pieza (mancuernas: se asume par y saltos de 2 kg)
#   lista          = lista de pesos que tienes (repite el peso si tienes dos iguales)
#   total          = kg totales de discos
EQUIPO = {
  # Pesos libres
  "mancuernas":      {"nombre": "Mancuernas", "tipo": "equipo", "peso": "max_por_unidad", "incrementoKg": 2},
  "kettlebell":      {"nombre": "Kettlebell (pesa rusa)", "tipo": "equipo", "peso": "lista", "incrementoKg": 4},
  "barra":           {"nombre": "Barra olímpica (20 kg)", "tipo": "equipo", "peso": None, "pesoBarraKg": 20, "incrementoKg": 2.5},
  "discos":          {"nombre": "Discos para la barra", "tipo": "equipo", "peso": "total"},
  "rack":            {"nombre": "Rack o soporte para sentadilla", "tipo": "equipo", "peso": None},
  "balon_medicinal": {"nombre": "Balón medicinal", "tipo": "equipo", "peso": "lista"},
  # Accesorios
  "banco":           {"nombre": "Banco plano firme", "tipo": "equipo", "peso": None},
  "cajon":           {"nombre": "Cajón de saltos o step firme", "tipo": "equipo", "peso": None},
  "barra_dominadas": {"nombre": "Barra de dominadas", "tipo": "equipo", "peso": None},
  "trx":             {"nombre": "TRX, anillas o correas de suspensión", "tipo": "equipo", "peso": None},
  "banda_elastica":  {"nombre": "Banda elástica larga (con anclaje)", "tipo": "equipo", "peso": None},
  "mini_banda":      {"nombre": "Mini banda (circular corta)", "tipo": "equipo", "peso": None},
  "rueda_abdominal": {"nombre": "Rueda abdominal", "tipo": "equipo", "peso": None},
  "rodillo_espuma":  {"nombre": "Rodillo de espuma", "tipo": "equipo", "peso": None},
  # Máquinas (gimnasio): la carga no se limita
  "polea":           {"nombre": "Polea o máquina de cables", "tipo": "equipo", "peso": None},
  "prensa":          {"nombre": "Prensa de piernas", "tipo": "equipo", "peso": None},
  "trineo":          {"nombre": "Trineo de empuje", "tipo": "equipo", "peso": None},
  "remoergometro":   {"nombre": "Remoergómetro (máquina de remo)", "tipo": "equipo", "peso": None},
  "bici_estatica":   {"nombre": "Bici estática, assault bike o rodillo con tu bici", "tipo": "equipo", "peso": None},
  # Entorno (no se compra: lo da la casa, la plaza o el monte)
  "pared":           {"nombre": "Pared, muro o árbol", "tipo": "entorno", "peso": None},
  "escalon":         {"nombre": "Escalón o cordón de vereda", "tipo": "entorno", "peso": None},
  "silla_firme":     {"nombre": "Silla firme o sofá", "tipo": "entorno", "peso": None},
  "mesa_firme":      {"nombre": "Mesa muy firme (para colgarse debajo)", "tipo": "entorno", "peso": None},
  "barra_baja":      {"nombre": "Barra baja o baranda firme (plaza, Smith, rack)", "tipo": "entorno", "peso": None},
  "toalla":          {"nombre": "Toalla", "tipo": "entorno", "peso": None},
  "palo":            {"nombre": "Palo de escoba o similar", "tipo": "entorno", "peso": None},
  "piso_liso":       {"nombre": "Piso liso (para deslizar)", "tipo": "entorno", "peso": None},
  "anclaje_talones": {"nombre": "Anclaje para talones (sofá, mueble pesado o máquina)", "tipo": "entorno", "peso": None},
  "espacio_amplio":  {"nombre": "Espacio libre de 3–4 m para saltar", "tipo": "entorno", "peso": None},
  "escaleras":       {"nombre": "Escaleras", "tipo": "entorno", "peso": None},
  "cuesta":          {"nombre": "Cuesta para correr", "tipo": "entorno", "peso": None},
  "bici":            {"nombre": "Tu bici de montaña", "tipo": "entorno", "peso": None},
  "espacio_seguro":  {"nombre": "Espacio seguro para practicar en bici (pasto o tierra lisa)", "tipo": "entorno", "peso": None},
  "conos":           {"nombre": "Conos o botellas", "tipo": "entorno", "peso": None},
  "pump_track":      {"nombre": "Pump track u ondulaciones", "tipo": "entorno", "peso": None},
}

# ───────────────────────── ATAJOS (piezas que pre-marca cada ambiente) ─────────────────────────
ENTORNO_CASA = ["pared", "escalon", "silla_firme", "mesa_firme", "toalla", "palo", "piso_liso", "anclaje_talones", "escaleras"]
ATAJOS = {
  "gimnasio": {
    "piezas": ["mancuernas", "kettlebell", "barra", "discos", "rack", "balon_medicinal", "banco", "cajon", "barra_dominadas",
               "trx", "banda_elastica", "mini_banda", "rueda_abdominal", "rodillo_espuma", "polea", "prensa", "trineo",
               "remoergometro", "bici_estatica",
               "pared", "escalon", "barra_baja", "toalla", "palo", "piso_liso", "anclaje_talones", "espacio_amplio"],
    "pesos": {"mancuernas": {"pesoMaxKg": 40}, "kettlebell": {"pesosKg": [8, 12, 12, 16, 16, 20, 20, 24, 24, 32]},
              "discos": {"totalKg": 140}, "balon_medicinal": {"pesosKg": [4, 6, 8]}},
  },
  "casa": {
    "piezas": ["mancuernas", "kettlebell", "banco", "barra_dominadas", "banda_elastica", "mini_banda", "rueda_abdominal",
               "rodillo_espuma", "bici_estatica"] + ENTORNO_CASA,
    "pesos": {"mancuernas": {"pesoMaxKg": 20}, "kettlebell": {"pesosKg": [16]}},
  },
  "sin_equipo": {"piezas": ENTORNO_CASA + ["espacio_amplio"], "pesos": {}},
  "exterior": {
    "piezas": ["pared", "escalon", "banco", "barra_dominadas", "barra_baja", "toalla", "palo", "espacio_amplio", "escaleras",
               "cuesta", "bici", "espacio_seguro", "conos", "pump_track"],
    "pesos": {},
  },
}
# Nota: en exterior "banco" es el banco de plaza y "barra_dominadas" la barra de plaza.

# Etiquetas v1 → grupos v2 (se aplica si el ejercicio no trae `req` propio).
V1_A_GRUPOS = {
  "ninguno": [],
  "barra": [["barra"]], "rack": [["rack"]], "discos": [["discos"]], "banco": [["banco"]],
  "mancuerna_o_kettlebell": [["mancuernas", "kettlebell"]], "kettlebell_o_mancuerna": [["kettlebell", "mancuernas"]],
  "mancuernas_o_kettlebells": [["mancuernas", "kettlebell"]], "mancuerna": [["mancuernas", "kettlebell"]],
  "mancuernas": [["mancuernas"]], "mancuerna_liviana": [["mancuernas"]], "kettlebell": [["kettlebell"]],
  "maquina_prensa": [["prensa"]], "polea": [["polea"]], "trineo": [["trineo"]], "remoergometro": [["remoergometro"]],
  "bici_estatica_o_rodillo": [["bici_estatica"]], "rueda_abdominal": [["rueda_abdominal"]], "rodillo_espuma": [["rodillo_espuma"]],
  "balon_medicinal": [["balon_medicinal"]], "barra_dominadas": [["barra_dominadas"]],
  "silla_o_banco": [["silla_firme", "banco", "cajon"]], "banco_silla_o_sofa": [["banco", "silla_firme", "cajon"]],
  "cajon_o_banco_firme": [["cajon", "banco"]],
  "barra_baja_trx_o_mesa_firme": [["barra_baja", "trx", "mesa_firme"]],
  "banda_mini": [["mini_banda", "banda_elastica"]], "banda": [["banda_elastica", "polea"]], "banda_o_polea": [["banda_elastica", "polea"]],
  "banda_palo_o_toalla": [["banda_elastica", "palo", "toalla"]],
  "anclaje_talones": [["anclaje_talones"]], "toalla_piso_liso": [["toalla"], ["piso_liso"]], "toalla": [["toalla"]],
  "pared": [["pared"]], "escalon": [["escalon"]], "escaleras": [["escaleras"]], "cuesta": [["cuesta"]],
  "palo_o_escoba": [["palo"]], "landmine_o_rincon": [],
  "bici": [["bici"]], "espacio_seguro": [["espacio_seguro"]], "conos_o_botellas": [["conos"]],
  "pump_track_u_ondulaciones": [["pump_track"]],
}

def satisface(req, piezas):
    return all(any(p in piezas for p in g) for g in req)

def C(piezas, modo, minKg=0, opcional=False):
    """Carga externa. modo: par (dos pesas iguales), una (una pesa), barra (barra + discos), maquina (sin tope)."""
    return {"piezas": piezas, "modo": modo, "minKg": minKg, "opcional": opcional}

PESAS = ["mancuernas", "kettlebell"]
ALL = ["gimnasio", "casa", "sin_equipo", "exterior"]
AMB = {"G": "gimnasio", "C": "casa", "S": "sin_equipo", "X": "exterior"}

EX = []
DIFS = []

def E(id, nombre, descripcion, equipo, amb, patron, focos, nivel, bloque, dosis, cargable,
      contra, prec, alts, mtb, busqueda, progresaA=None, req=None, carga=None, readaptacion=None):
    if req is None and id in REQ:
        req = REQ[id]
    if carga is None:
        carga = CARGA.get(id)
    if req is None:
        req = []
        for t in equipo:
            for g in V1_A_GRUPOS[t]:
                if g not in req: req.append(g)
    for g in req:
        for p in g:
            assert p in EQUIPO, f"{id}: pieza desconocida {p}"
    derivados = [a for a in ALL if satisface(req, ATAJOS[a]["piezas"])]
    esperados = [AMB[c] for c in amb]
    if derivados != esperados:
        DIFS.append(f"{id}: ambientes v1 {esperados} → derivados {derivados}")
    plano = []
    for g in req:
        for p in g:
            if p not in plano: plano.append(p)
    EX.append({
        "id": id,
        "nombre": nombre,
        "descripcion": descripcion,
        "equipo": plano,
        "equipoReq": req,
        "carga": carga,
        "ambientes": derivados,
        "patron": patron,
        "focos": focos,
        "nivel": nivel,
        "bloque": bloque,
        "tipoDosis": dosis,
        "cargable": cargable,
        "contraindicaciones": contra,
        "precauciones": prec,
        "alternativas": [{"id": a, "motivo": m, **({"zona": z} if z else {})} for (a, m, z) in alts],
        "progresaA": progresaA,
        "readaptacion": readaptacion,
        "utilidadMtb": mtb,
        "video": None,
        "busquedaVideo": "https://www.youtube.com/results?search_query=" + urllib.parse.quote_plus(busqueda),
    })


# ───────────────────────── AJUSTES v2 POR EJERCICIO ─────────────────────────
# Equipo: solo donde los grupos no salen directo de la etiqueta v1.
REQ = {
  "salto-largo": [["espacio_amplio"]],
  "sentadilla-bulgara-mancuernas": [PESAS, ["banco", "silla_firme", "cajon"]],
  "peso-muerto-rumano-mancuernas": [PESAS],
  "press-militar-mancuernas": [PESAS],
  "remo-mancuerna-un-brazo": [PESAS, ["banco", "silla_firme", "cajon"]],
  "press-banca-mancuernas": [["mancuernas"], ["banco"]],
  "press-landmine": [["barra"], ["discos"]],
  "elevacion-talones-unipodal": [["escalon", "cajon"]],
}
# Carga externa (null = el ejercicio no usa pesas). minKg: por debajo de eso con esa pieza no tiene sentido.
CARGA = {
  "sentadilla-trasera-barra":      C(["barra"], "barra", 20),
  "sentadilla-goblet":             C(PESAS, "una", 6),
  "prensa-piernas":                C(["prensa"], "maquina"),
  "sentadilla-bulgara-mancuernas": C(PESAS, "par", 4),
  "step-up-cajon":                 C(PESAS, "par", 0, True),
  "zancada-reversa":               C(PESAS, "par", 0, True),
  "peso-muerto-rumano-barra":      C(["barra"], "barra", 20),
  "peso-muerto-rumano-mancuernas": C(PESAS, "par", 6),
  "peso-muerto-unilateral-kb":     C(PESAS, "una", 6),
  "hip-thrust-barra":              C(["barra"], "barra", 20),
  "puente-gluteo-unilateral":      C(PESAS, "una", 0, True),
  "elevacion-talones-unipodal":    C(PESAS, "una", 0, True),
  "empuje-trineo":                 C(["trineo"], "maquina"),
  "swing-kettlebell":              C(["kettlebell"], "una", 8),
  "dominadas":                     C(PESAS, "una", 0, True),
  "jalon-polea":                   C(["polea"], "maquina"),
  "remo-mancuerna-un-brazo":       C(PESAS, "una", 6),
  "press-banca-mancuernas":        C(["mancuernas"], "par", 4),
  "press-landmine":                C(["barra"], "barra", 20),
  "press-militar-mancuernas":      C(PESAS, "par", 4),
  "paseo-granjero":                C(PESAS, "par", 12),
  "paseo-maleta":                  C(PESAS, "una", 12),
  "extension-muneca-mancuerna":    C(["mancuernas"], "una", 1),
  "pallof-press":                  C(["polea"], "maquina", 0, True),
  "sentadilla-cosaca":             C(PESAS, "una", 0, True),
  "posicion-ataque-isometrica":    C(PESAS, "par", 0, True),
  # nuevos v2
  "curl-martillo":                 C(PESAS, "par", 4, True),
  "remo-polea-sentado":            C(["polea"], "maquina"),
  "get-up-turco":                  C(PESAS, "una", 4),
  "arrastre-trineo-reversa":       C(["trineo"], "maquina"),
}

# ───────────────────────── FUERZA TREN INFERIOR ─────────────────────────
E("sentadilla-trasera-barra", "Sentadilla trasera con barra",
  "Barra sobre la espalda alta, bajar con control hasta muslos paralelos o algo más y subir empujando el piso.",
  ["barra", "rack", "discos"], "G", "sentadilla", ["fuerza"], "intermedio", "principal", "reps", True,
  ["rodilla", "lumbar"], ["hombro"],
  [("sentadilla-goblet", "equipo", None), ("prensa-piernas", "lesion", "lumbar"), ("hip-thrust-barra", "lesion", "rodilla")],
  "Base de fuerza de piernas para absorber impactos y sostener la posición baja en descensos largos sin que las piernas se quemen.",
  "sentadilla trasera con barra técnica")

E("sentadilla-goblet", "Sentadilla goblet",
  "Sentadilla sosteniendo una mancuerna o kettlebell pegada al pecho, torso erguido y rodillas siguiendo la línea de los pies.",
  ["mancuerna_o_kettlebell"], "GC", "sentadilla", ["fuerza", "tecnica"], "basico", "principal", "reps", True,
  ["rodilla"], ["lumbar"],
  [("sentadilla-peso-corporal", "equipo", None), ("puente-gluteo-unilateral", "lesion", "rodilla")],
  "Enseña a bajar el centro de gravedad con el torso estable, igual que al cargar peso en los pedales en una zona rota.",
  "sentadilla goblet técnica", progresaA="sentadilla-trasera-barra")

E("prensa-piernas", "Prensa de piernas",
  "En máquina de prensa, bajar la plataforma con control sin despegar la pelvis del respaldo y empujar con todo el pie.",
  ["maquina_prensa"], "G", "sentadilla", ["fuerza"], "basico", "principal", "reps", True,
  ["rodilla"], ["lumbar"],
  [("sentadilla-goblet", "equipo", None), ("hip-thrust-barra", "lesion", "rodilla")],
  "Permite cargar las piernas con menos exigencia de espalda; útil para ganar fuerza de empuje en saltos y compresiones.",
  "prensa de piernas técnica correcta")

E("sentadilla-bulgara-mancuernas", "Sentadilla búlgara con mancuernas",
  "Pie trasero apoyado en un banco, bajar la rodilla trasera hacia el piso con el peso en la pierna delantera.",
  ["mancuernas", "banco"], "GC", "unilateral_pierna", ["fuerza"], "intermedio", "principal", "reps_lado", True,
  ["rodilla"], ["tobillo"],
  [("sentadilla-bulgara-peso-corporal", "equipo", None), ("peso-muerto-unilateral-kb", "lesion", "rodilla")],
  "Corrige diferencias entre piernas (pie adelantado vs. atrasado en los pedales) y da estabilidad de cadera al absorber golpes.",
  "sentadilla búlgara mancuernas técnica")

E("sentadilla-bulgara-peso-corporal", "Sentadilla búlgara sin peso",
  "Igual que la búlgara con mancuernas, usando silla, sofá, escalón o banco de plaza como apoyo del pie trasero.",
  ["silla_o_banco"], "GCSX", "unilateral_pierna", ["fuerza", "resistencia"], "basico", "principal", "reps_lado", False,
  ["rodilla"], ["tobillo"],
  [("puente-gluteo-unilateral", "lesion", "rodilla"), ("zancada-reversa", "variedad", None)],
  "Fuerza y resistencia de una pierna con equipo cero; mantiene la estabilidad de rodilla en aterrizajes desparejos.",
  "sentadilla búlgara peso corporal", progresaA="sentadilla-bulgara-mancuernas")

E("step-up-cajon", "Subida al cajón (step-up)",
  "Subir a un cajón o banco firme a la altura de la rodilla empujando solo con la pierna de arriba; bajar con control.",
  ["cajon_o_banco_firme"], "GCX", "unilateral_pierna", ["fuerza", "tecnica"], "basico", "principal", "reps_lado", True,
  ["rodilla"], [],
  [("zancada-reversa", "equipo", None), ("puente-gluteo-unilateral", "lesion", "rodilla")],
  "Transfiere directo a empujar la bici en tramos de subida a pie y a extender la pierna con fuerza para pasar obstáculos.",
  "step up cajón técnica")

E("zancada-reversa", "Zancada hacia atrás",
  "Dar un paso largo hacia atrás, bajar la rodilla trasera cerca del piso y volver empujando con la pierna delantera.",
  ["ninguno"], "GCSX", "unilateral_pierna", ["fuerza", "resistencia"], "basico", "accesorio", "reps_lado", True,
  ["rodilla"], ["tobillo"],
  [("puente-gluteo-unilateral", "lesion", "rodilla")],
  "Es más amable con la rodilla que la zancada hacia adelante y trabaja el control de la pierna en posiciones asimétricas.",
  "zancada hacia atrás técnica")

E("peso-muerto-rumano-barra", "Peso muerto rumano con barra",
  "Rodillas apenas flexionadas, llevar la cadera atrás con espalda neutra bajando la barra por los muslos hasta sentir los isquiotibiales.",
  ["barra", "discos"], "G", "bisagra", ["fuerza"], "intermedio", "principal", "reps", True,
  ["lumbar"], [],
  [("peso-muerto-rumano-mancuernas", "equipo", None), ("puente-gluteo-unilateral", "lesion", "lumbar"), ("curl-femoral-deslizante", "lesion", "lumbar")],
  "La bisagra de cadera es la posición de ataque: glúteos e isquios fuertes sostienen el tronco sobre la bici sin cargar la espalda.",
  "peso muerto rumano barra técnica")

E("peso-muerto-rumano-mancuernas", "Peso muerto rumano con mancuernas",
  "Mismo gesto que el rumano con barra usando dos mancuernas o una kettlebell.",
  ["mancuernas"], "GC", "bisagra", ["fuerza"], "basico", "principal", "reps", True,
  ["lumbar"], [],
  [("peso-muerto-unilateral-peso-corporal", "equipo", None), ("puente-gluteo-unilateral", "lesion", "lumbar")],
  "Fortalece la cadena posterior que mantiene la posición de ataque en descensos largos.",
  "peso muerto rumano mancuernas", progresaA="peso-muerto-rumano-barra")

E("peso-muerto-unilateral-kb", "Peso muerto a una pierna con kettlebell",
  "Sobre una pierna, inclinar el torso hacia adelante llevando la otra pierna atrás, con la pesa en la mano contraria.",
  ["kettlebell_o_mancuerna"], "GC", "bisagra", ["fuerza", "tecnica", "prevencion"], "intermedio", "accesorio", "reps_lado", True,
  [], ["lumbar", "tobillo"],
  [("peso-muerto-unilateral-peso-corporal", "equipo", None), ("puente-gluteo-unilateral", "lesion", "lumbar")],
  "Fuerza de cadera más equilibrio: el mismo control que necesitas al apoyar un pie en una curva cerrada o al bajar de la bici en terreno roto.",
  "peso muerto una pierna kettlebell")

E("peso-muerto-unilateral-peso-corporal", "Peso muerto a una pierna sin peso",
  "Bisagra sobre una pierna con los brazos extendidos al frente, lento y controlado.",
  ["ninguno"], "GCSX", "bisagra", ["tecnica", "prevencion", "movilidad"], "basico", "activacion", "reps_lado", False,
  [], ["tobillo"],
  [("puente-gluteo-unilateral", "lesion", "tobillo")],
  "Activa glúteo e isquio y entrena el equilibrio antes de la sesión; buena entrada en calor para el gesto de bisagra.",
  "peso muerto una pierna peso corporal", progresaA="peso-muerto-unilateral-kb")

E("hip-thrust-barra", "Hip thrust con barra",
  "Espalda alta apoyada en un banco, barra sobre la cadera, empujar la pelvis hacia arriba hasta alinear hombros, cadera y rodillas.",
  ["barra", "discos", "banco"], "G", "extension_cadera", ["fuerza"], "basico", "principal", "reps", True,
  [], ["lumbar"],
  [("puente-gluteo-unilateral", "equipo", None)],
  "Glúteos fuertes empujan el pedal y estabilizan la pelvis cuando la bici se mueve debajo tuyo.",
  "hip thrust barra técnica")

E("puente-gluteo-unilateral", "Puente de glúteo a una pierna",
  "Acostado boca arriba, un pie apoyado y la otra pierna arriba, elevar la cadera apretando el glúteo. Se puede cargar con una pesa sobre la cadera.",
  ["ninguno"], "GCSX", "extension_cadera", ["fuerza", "prevencion", "resistencia"], "basico", "accesorio", "reps_lado", True,
  [], [],
  [("hip-thrust-barra", "variedad", None)],
  "Trabaja el glúteo sin cargar la rodilla ni la espalda: buen reemplazo cuando hay molestias y base para la estabilidad de pelvis.",
  "puente glúteo una pierna", progresaA="hip-thrust-barra")

E("nordic-curl", "Curl nórdico",
  "De rodillas con los talones sujetos (compañero, sofá o máquina), dejarse caer hacia adelante lo más lento posible frenando con los isquios.",
  ["anclaje_talones"], "GCS", "flexion_rodilla", ["fuerza", "prevencion"], "avanzado", "accesorio", "reps", False,
  ["rodilla"], ["lumbar"],
  [("curl-femoral-deslizante", "nivel", None), ("puente-gluteo-unilateral", "lesion", "rodilla"), ("peso-muerto-unilateral-peso-corporal", "equipo", None)],
  "Isquiotibiales fuertes en alargamiento protegen la rodilla y el muslo en aterrizajes y en el pedaleo explosivo.",
  "nordic curl progresión")

E("curl-femoral-deslizante", "Curl femoral deslizante",
  "Boca arriba con los talones sobre una toalla en piso liso (o discos deslizantes), elevar la cadera y llevar los talones hacia los glúteos.",
  ["toalla_piso_liso"], "GCS", "flexion_rodilla", ["fuerza", "prevencion"], "basico", "accesorio", "reps", False,
  [], ["rodilla"],
  [("puente-gluteo-unilateral", "lesion", "rodilla"), ("peso-muerto-unilateral-peso-corporal", "equipo", None)],
  "Fortalece los isquios sin equipo; equilibra el dominio de cuádriceps típico del ciclismo.",
  "curl femoral deslizante toalla", progresaA="nordic-curl")

E("sentadilla-isometrica-pared", "Sentadilla isométrica en pared",
  "Espalda apoyada en una pared o árbol, muslos casi paralelos al piso, mantener la posición.",
  ["pared"], "GCSX", "sentadilla", ["resistencia"], "basico", "accesorio", "segundos", False,
  ["rodilla"], [],
  [("puente-gluteo-unilateral", "lesion", "rodilla"), ("posicion-ataque-isometrica", "variedad", None)],
  "Simula el ardor de cuádriceps de un descenso largo: entrena a sostener la posición baja con las piernas cansadas.",
  "sentadilla isométrica pared")

E("sentadilla-peso-corporal", "Sentadilla sin peso",
  "Sentadilla con el propio peso, ritmo controlado y rango completo cómodo.",
  ["ninguno"], "GCSX", "sentadilla", ["resistencia", "tecnica"], "basico", "activacion", "reps", False,
  ["rodilla"], [],
  [("puente-gluteo-unilateral", "lesion", "rodilla")],
  "Entrada en calor del patrón de sentadilla y trabajo de resistencia muscular de piernas sin equipo.",
  "sentadilla peso corporal técnica", progresaA="sentadilla-goblet")

E("elevacion-talones-unipodal", "Elevación de talones a una pierna",
  "Sobre un escalón, subir en puntas de pie con una pierna y bajar lento el talón por debajo del escalón.",
  ["escalon"], "GCSX", "tobillo", ["prevencion", "fuerza"], "basico", "accesorio", "reps_lado", True,
  [], ["tobillo"],
  [("saltos-pogo", "variedad", None)],
  "Pantorrillas y tendón de Aquiles fuertes amortiguan impactos con talón abajo y protegen el tobillo al poner el pie en el suelo.",
  "elevación de talones una pierna escalón")

E("copenhagen-plank", "Plancha Copenhague",
  "Plancha lateral con la pierna de arriba apoyada en un banco, silla o sofá (rodilla para versión corta, tobillo para larga).",
  ["banco_silla_o_sofa"], "GCSX", "aductores", ["prevencion", "fuerza"], "intermedio", "accesorio", "segundos_lado", False,
  [], ["rodilla", "hombro"],
  [("plancha-lateral", "lesion", "rodilla")],
  "Aductores fuertes aprietan la bici con las piernas y bajan el riesgo de tirones en caídas o al sacar el pie.",
  "copenhagen plank progresión")

E("caminata-lateral-banda", "Caminata lateral con banda",
  "Banda elástica sobre las rodillas o tobillos, media sentadilla y pasos laterales sin juntar los pies.",
  ["banda_mini"], "GC", "abduccion_cadera", ["prevencion"], "basico", "activacion", "reps_lado", False,
  [], [],
  [("almeja-lateral", "equipo", None)],
  "Activa el glúteo medio que mantiene las rodillas alineadas al absorber impactos.",
  "caminata lateral banda glúteo medio")

E("almeja-lateral", "Almeja lateral (clamshell)",
  "Acostado de lado con rodillas flexionadas, abrir la rodilla de arriba sin girar la pelvis. Con o sin banda.",
  ["ninguno"], "GCSX", "abduccion_cadera", ["prevencion"], "basico", "activacion", "reps_lado", False,
  [], [],
  [("caminata-lateral-banda", "variedad", None)],
  "Activación de glúteo medio para estabilidad de cadera y rodilla, sin equipo.",
  "clamshell ejercicio glúteo medio")

E("empuje-trineo", "Empuje de trineo",
  "Empujar un trineo cargado con el cuerpo inclinado y pasos cortos y potentes.",
  ["trineo"], "G", "locomocion", ["potencia", "resistencia", "fuerza"], "basico", "acondicionamiento", "metros", True,
  [], ["lumbar"],
  [("sprint-cuesta", "equipo", None), ("subida-escaleras", "equipo", None)],
  "Potencia de piernas sin impacto ni fase excéntrica: carga mucho y deja poco dolor muscular antes de un día en bici.",
  "empuje de trineo técnica")

# ───────────────────────── POTENCIA ─────────────────────────
E("salto-cajon", "Salto al cajón",
  "Desde parado, contramovimiento rápido y salto a un cajón; aterrizar suave y bajar caminando (no saltando).",
  ["cajon_o_banco_firme"], "GCX", "salto", ["potencia"], "intermedio", "principal", "reps", False,
  ["rodilla", "tobillo"], ["lumbar"],
  [("sentadilla-salto", "equipo", None), ("swing-kettlebell", "lesion", "rodilla"), ("lanzamiento-balon-medicinal-pecho", "lesion", "tobillo")],
  "Potencia de piernas para bunny hops, sacar la bici en escalones y acelerar en la salida de curvas.",
  "box jump técnica aterrizaje")

E("sentadilla-salto", "Sentadilla con salto",
  "Bajar a media sentadilla y saltar lo más alto posible; aterrizar suave y repetir con pausa entre saltos.",
  ["ninguno"], "GCSX", "salto", ["potencia", "resistencia"], "basico", "principal", "reps", False,
  ["rodilla", "tobillo"], ["lumbar"],
  [("swing-kettlebell", "lesion", "rodilla"), ("flexion-explosiva", "lesion", "tobillo")],
  "Explosividad de piernas sin equipo para pops, saltos y sprints cortos.",
  "jump squat técnica")

E("salto-largo", "Salto largo a pies juntos",
  "Desde parado, impulso de brazos y salto hacia adelante lo más lejos posible; aterrizaje estable de 2 segundos.",
  ["ninguno"], "GSX", "salto", ["potencia"], "intermedio", "principal", "reps", False,
  ["rodilla", "tobillo"], ["lumbar"],
  [("sentadilla-salto", "equipo", None), ("swing-kettlebell", "lesion", "rodilla"), ("swing-kettlebell", "lesion", "tobillo")],
  "Extensión explosiva de cadera, el mismo gesto que proyecta la bici hacia adelante en un salto o un doble.",
  "salto largo pies juntos técnica")

E("saltos-patinador", "Saltos de patinador",
  "Saltos laterales de una pierna a la otra, aterrizando estable y controlando la rodilla.",
  ["ninguno"], "GCSX", "salto", ["potencia", "tecnica", "prevencion"], "intermedio", "principal", "reps_lado", False,
  ["rodilla", "tobillo"], [],
  [("caminata-lateral-banda", "lesion", "rodilla"), ("almeja-lateral", "lesion", "tobillo")],
  "Potencia y control lateral: cambios de dirección, inclinar la bici en curvas y recuperar el equilibrio.",
  "skater jumps técnica")

E("saltos-pogo", "Saltos pogo",
  "Saltos cortos y rápidos usando solo los tobillos, rodillas casi rectas, mínimo tiempo en el suelo.",
  ["ninguno"], "GCSX", "salto", ["potencia", "prevencion"], "basico", "activacion", "reps", False,
  ["tobillo"], ["rodilla"],
  [("elevacion-talones-unipodal", "lesion", "tobillo")],
  "Rigidez y reactividad del tobillo: absorber y devolver energía en raíces y piedras con el pie en el pedal.",
  "pogo jumps tobillo")

E("swing-kettlebell", "Swing con kettlebell",
  "Bisagra de cadera explosiva que proyecta la kettlebell a la altura del pecho; la fuerza sale de la cadera, no de los brazos.",
  ["kettlebell"], "GC", "bisagra", ["potencia", "resistencia"], "intermedio", "principal", "reps", True,
  ["lumbar"], ["hombro"],
  [("salto-largo", "equipo", None), ("empuje-trineo", "lesion", "lumbar")],
  "Potencia de cadera y resistencia de la espalda en posición de ataque; el gesto se parece al empuje de cadera de un pump.",
  "kettlebell swing técnica")

E("lanzamiento-balon-medicinal-pecho", "Lanzamiento de balón medicinal desde el pecho",
  "Contra una pared o a un compañero, lanzar el balón con fuerza desde el pecho, de pie y en posición atlética.",
  ["balon_medicinal", "pared"], "G", "empuje_horizontal", ["potencia"], "basico", "principal", "reps", False,
  ["hombro", "muneca"], [],
  [("flexion-explosiva", "equipo", None), ("sentadilla-salto", "lesion", "hombro"), ("sentadilla-salto", "lesion", "muneca")],
  "Empuje explosivo de brazos para frenar la bici con el cuerpo, pasar el manubrio sobre un obstáculo y recuperar tras un golpe.",
  "medicine ball chest pass")

E("flexion-explosiva", "Flexión explosiva",
  "Flexión de brazos en la que se empuja con fuerza para despegar las manos del suelo; aterrizar con codos suaves.",
  ["ninguno"], "GCSX", "empuje_horizontal", ["potencia"], "intermedio", "principal", "reps", False,
  ["hombro", "muneca"], [],
  [("sentadilla-salto", "lesion", "hombro"), ("swing-kettlebell", "lesion", "muneca")],
  "Potencia de tren superior para levantar el frente y absorber caídas con los brazos sin colapsar.",
  "plyometric push up técnica")

E("sprint-cuesta", "Sprint en cuesta",
  "Carrera de 8–10 s cuesta arriba a máxima velocidad; volver caminando y recuperar completo.",
  ["cuesta"], "X", "locomocion", ["potencia", "resistencia"], "intermedio", "acondicionamiento", "intervalos", False,
  ["tobillo"], ["rodilla"],
  [("empuje-trineo", "equipo", None), ("intervalos-bici-estatica", "lesion", "tobillo")],
  "Potencia anaeróbica corta, la misma que necesitas en un sprint de salida o en un repecho de una etapa de enduro.",
  "hill sprints técnica")

E("bunny-hop-bici", "Práctica de bunny hop",
  "En la bici, sobre pasto o tierra lisa: cargar, levantar el frente, empujar el manubrio adelante y recoger la rueda trasera.",
  ["bici", "espacio_seguro"], "X", "tecnica_bici", ["tecnica", "potencia"], "intermedio", "tecnica", "reps", False,
  ["muneca", "hombro"], ["lumbar"],
  [("sentadilla-salto", "equipo", None), ("salto-largo", "lesion", "muneca"), ("salto-largo", "lesion", "hombro")],
  "Técnica directa: pasar raíces, troncos y escalones sin tocar, con coordinación de cadera y brazos.",
  "bunny hop mtb tutorial español")

# ───────────────────────── TREN SUPERIOR ─────────────────────────
E("dominadas", "Dominadas",
  "Colgado de una barra con agarre prono, subir hasta pasar el mentón y bajar con control a brazos extendidos.",
  ["barra_dominadas"], "GCX", "tiron_vertical", ["fuerza"], "intermedio", "principal", "reps", True,
  ["hombro"], ["muneca"],
  [("remo-invertido", "equipo", None), ("jalon-polea", "nivel", None), ("remo-invertido", "lesion", "hombro")],
  "Dorsales y agarre fuertes para tirar de la bici en saltos y sostener el manubrio en tramos bacheados largos.",
  "dominadas técnica correcta")

E("jalon-polea", "Jalón en polea",
  "Sentado en la máquina, llevar la barra hacia el pecho bajando los codos, sin balancear el torso.",
  ["polea"], "G", "tiron_vertical", ["fuerza"], "basico", "principal", "reps", True,
  ["hombro"], [],
  [("remo-invertido", "equipo", None), ("remo-mancuerna-un-brazo", "lesion", "hombro")],
  "Versión regulable de la dominada para construir fuerza de tirón.",
  "jalón al pecho polea técnica", progresaA="dominadas")

E("remo-mancuerna-un-brazo", "Remo con mancuerna a un brazo",
  "Mano y rodilla apoyadas en un banco, tirar la mancuerna hacia la cadera con la espalda neutra.",
  ["mancuerna", "banco"], "GC", "tiron_horizontal", ["fuerza"], "basico", "principal", "reps_lado", True,
  [], ["hombro", "lumbar"],
  [("remo-invertido", "equipo", None)],
  "Tirón horizontal para mover la bici debajo tuyo (pump, manual) y mantener los hombros estables.",
  "remo mancuerna un brazo técnica")

E("remo-invertido", "Remo invertido",
  "Colgado bajo una barra baja, anillas, TRX o una mesa muy firme, cuerpo recto, tirar del pecho hacia la barra.",
  ["barra_baja_trx_o_mesa_firme"], "GCSX", "tiron_horizontal", ["fuerza", "resistencia"], "basico", "principal", "reps", False,
  [], ["hombro"],
  [("remo-mancuerna-un-brazo", "variedad", None)],
  "Tirón con peso corporal y estabilidad de tronco: espalda y brazos que aguantan una tirada completa sin fatigarse.",
  "remo invertido peso corporal", progresaA="dominadas")

E("press-banca-mancuernas", "Press de banca con mancuernas",
  "Acostado en un banco, bajar las mancuernas a la altura del pecho y empujar hacia arriba.",
  ["mancuernas", "banco"], "GC", "empuje_horizontal", ["fuerza"], "basico", "principal", "reps", True,
  ["hombro"], ["muneca"],
  [("flexiones", "equipo", None), ("press-landmine", "lesion", "hombro")],
  "Pecho y tríceps fuertes para absorber caídas con los brazos y empujar la bici en compresiones.",
  "press banca mancuernas técnica")

E("flexiones", "Flexiones de brazos",
  "Cuerpo recto, manos bajo los hombros, bajar el pecho cerca del suelo y empujar. Se facilitan con manos elevadas.",
  ["ninguno"], "GCSX", "empuje_horizontal", ["fuerza", "resistencia"], "basico", "principal", "reps", False,
  ["muneca"], ["hombro"],
  [("press-banca-mancuernas", "lesion", "muneca")],
  "Empuje y estabilidad de hombro con el tronco firme: la base de la posición de brazos en la bici.",
  "flexiones técnica correcta", progresaA="flexion-explosiva")

E("press-landmine", "Press landmine a un brazo",
  "Barra con un extremo anclado al piso, empujar el otro extremo hacia arriba y adelante desde el hombro.",
  ["barra", "landmine_o_rincon"], "G", "empuje_vertical", ["fuerza"], "intermedio", "accesorio", "reps_lado", True,
  [], ["hombro", "lumbar"],
  [("flexiones", "equipo", None)],
  "Empuje por encima del pecho con trayectoria más cómoda para el hombro que el press militar.",
  "landmine press un brazo")

E("press-militar-mancuernas", "Press militar con mancuernas",
  "De pie o sentado, empujar las mancuernas desde los hombros hasta arriba sin arquear la zona lumbar.",
  ["mancuernas"], "GC", "empuje_vertical", ["fuerza"], "intermedio", "accesorio", "reps", True,
  ["hombro", "cuello"], ["lumbar"],
  [("press-landmine", "lesion", "hombro"), ("press-landmine", "lesion", "cuello"), ("flexiones", "equipo", None)],
  "Hombros fuertes y estables para sostener el cuerpo en caídas y controlar la bici al levantar el frente.",
  "press militar mancuernas técnica")

# ───────────────────────── AGARRE Y ACARREOS ─────────────────────────
E("paseo-granjero", "Paseo del granjero",
  "Caminar con una pesa pesada en cada mano, hombros abajo, torso erguido y pasos cortos.",
  ["mancuernas_o_kettlebells"], "GC", "acarreo", ["fuerza", "resistencia"], "basico", "accesorio", "metros", True,
  [], ["lumbar", "hombro"],
  [("escurrir-toalla", "equipo", None)],
  "Agarre y tronco firmes: menos 'arm pump' y más control del manubrio en descensos largos.",
  "farmer walk técnica")

E("paseo-maleta", "Paseo de maleta (una mano)",
  "Caminar con una sola pesa en una mano sin inclinarse hacia el lado de la carga.",
  ["mancuerna_o_kettlebell"], "GC", "acarreo", ["fuerza", "prevencion"], "basico", "core", "metros", True,
  [], ["lumbar"],
  [("plancha-lateral", "equipo", None)],
  "Estabilidad lateral del tronco para no 'romperse' de costado en curvas y peraltes.",
  "suitcase carry")

E("colgarse-barra", "Colgarse de la barra",
  "Colgado de una barra con brazos extendidos y hombros activos, mantener el tiempo indicado.",
  ["barra_dominadas"], "GCX", "agarre", ["resistencia", "movilidad"], "basico", "accesorio", "segundos", False,
  ["hombro"], ["muneca"],
  [("escurrir-toalla", "equipo", None), ("escurrir-toalla", "lesion", "hombro")],
  "Resistencia de agarre para aguantar tiradas largas sin que se cansen los antebrazos.",
  "dead hang barra agarre")

E("escurrir-toalla", "Escurrir toalla",
  "Enrollar una toalla y torcerla con fuerza en ambos sentidos como si se escurriera, manteniendo la tensión.",
  ["toalla"], "GCSX", "agarre", ["resistencia", "prevencion"], "basico", "accesorio", "segundos", False,
  ["muneca"], [],
  [("colgarse-barra", "variedad", None)],
  "Agarre y antebrazos sin equipo; ayuda contra la fatiga de manos en bajadas con frenadas largas.",
  "towel wring grip exercise")

E("extension-muneca-mancuerna", "Flexo-extensión de muñeca con mancuerna",
  "Antebrazo apoyado en el muslo, subir y bajar la mancuerna solo con la muñeca, palma arriba y palma abajo.",
  ["mancuerna_liviana"], "GC", "agarre", ["prevencion", "resistencia"], "basico", "accesorio", "reps", True,
  ["muneca"], [],
  [("escurrir-toalla", "equipo", None)],
  "Antebrazos resistentes para frenar y sostener el manubrio en terreno roto.",
  "wrist curl extensión muñeca mancuerna")

# ───────────────────────── CORE ─────────────────────────
E("plancha-frontal", "Plancha frontal",
  "Apoyo en antebrazos y puntas de pie, cuerpo en línea recta y glúteos apretados.",
  ["ninguno"], "GCSX", "core_antiextension", ["resistencia", "prevencion"], "basico", "core", "segundos", False,
  [], ["lumbar", "hombro"],
  [("dead-bug", "lesion", "lumbar")],
  "Tronco rígido para transmitir fuerza entre piernas y brazos y no perder la posición en golpes.",
  "plancha abdominal técnica")

E("plancha-lateral", "Plancha lateral",
  "Apoyo en un antebrazo y el borde del pie, cadera alta y cuerpo en línea.",
  ["ninguno"], "GCSX", "core_lateral", ["resistencia", "prevencion"], "basico", "core", "segundos_lado", False,
  [], ["hombro"],
  [("dead-bug", "lesion", "hombro")],
  "Estabilidad lateral para inclinar la bici en curvas manteniendo el cuerpo centrado.",
  "plancha lateral técnica", progresaA="copenhagen-plank")

E("dead-bug", "Dead bug (bicho muerto)",
  "Boca arriba, brazos y piernas arriba; bajar brazo y pierna contrarios sin despegar la zona lumbar del suelo.",
  ["ninguno"], "GCSX", "core_antiextension", ["prevencion", "tecnica"], "basico", "core", "reps_lado", False,
  [], [],
  [("bird-dog", "variedad", None)],
  "Control del tronco con brazos y piernas moviéndose de forma independiente, como en la bici sobre terreno irregular.",
  "dead bug ejercicio técnica")

E("bird-dog", "Bird dog (perro de caza)",
  "En cuatro apoyos, extender brazo y pierna contrarios manteniendo la espalda quieta.",
  ["ninguno"], "GCSX", "core_antirrotacion", ["prevencion", "movilidad"], "basico", "activacion", "reps_lado", False,
  [], ["muneca"],
  [("dead-bug", "lesion", "muneca")],
  "Estabilidad de espalda baja; activación útil para quien tiene molestias lumbares después de tiradas largas.",
  "bird dog ejercicio")

E("pallof-press", "Press Pallof",
  "De costado a una polea o banda anclada, empujar las manos al frente y resistir el giro del tronco.",
  ["banda_o_polea"], "GC", "core_antirrotacion", ["prevencion", "fuerza"], "basico", "core", "reps_lado", True,
  [], [],
  [("bird-dog", "equipo", None), ("plancha-toque-hombro", "equipo", None)],
  "Resistir rotaciones: mantener el tronco estable cuando la rueda delantera se desvía por una piedra.",
  "pallof press banda")

E("rueda-abdominal", "Rueda abdominal",
  "De rodillas, rodar la rueda hacia adelante extendiendo el cuerpo sin hundir la zona lumbar y volver.",
  ["rueda_abdominal"], "GC", "core_antiextension", ["fuerza"], "avanzado", "core", "reps", False,
  ["lumbar", "hombro"], [],
  [("plancha-frontal", "equipo", None), ("dead-bug", "lesion", "lumbar"), ("dead-bug", "lesion", "hombro")],
  "Core muy fuerte en extensión: sostener el cuerpo al estirar los brazos en bajadas empinadas.",
  "rueda abdominal técnica")

E("plancha-toque-hombro", "Plancha con toque de hombro",
  "En plancha alta (manos), tocar el hombro contrario alternando sin que la cadera se balancee.",
  ["ninguno"], "GCSX", "core_antirrotacion", ["prevencion", "tecnica", "resistencia"], "basico", "core", "reps_lado", False,
  ["muneca"], ["hombro"],
  [("dead-bug", "lesion", "muneca")],
  "Estabilidad de hombro y tronco con apoyo en manos, como cuando sueltas una mano del manubrio.",
  "plank shoulder taps")

# ───────────────────────── PREVENCIÓN HOMBRO / CUELLO ─────────────────────────
E("face-pull-banda", "Face pull con banda",
  "Banda anclada a la altura de la cara, tirar hacia la frente separando las manos y abriendo los codos.",
  ["banda_o_polea"], "GC", "tiron_horizontal", ["prevencion"], "basico", "activacion", "reps", False,
  [], ["hombro"],
  [("y-t-w-suelo", "equipo", None)],
  "Equilibra la postura encorvada de la bici y protege el hombro ante caídas.",
  "face pull banda técnica")

E("rotacion-externa-banda", "Rotación externa con banda",
  "Codo pegado al cuerpo a 90°, rotar el antebrazo hacia afuera contra la banda y volver lento.",
  ["banda"], "GC", "hombro", ["prevencion"], "basico", "activacion", "reps_lado", False,
  [], ["hombro"],
  [("y-t-w-suelo", "equipo", None)],
  "Fortalece el manguito rotador, los músculos que estabilizan el hombro en impactos y caídas.",
  "rotación externa hombro banda")

E("y-t-w-suelo", "Y-T-W en el suelo",
  "Boca abajo, elevar los brazos formando las letras Y, T y W con los pulgares arriba, sin levantar la cabeza.",
  ["ninguno"], "GCSX", "hombro", ["prevencion", "movilidad"], "basico", "activacion", "reps", False,
  [], ["hombro", "cuello"],
  [("face-pull-banda", "variedad", None)],
  "Activa la parte alta de la espalda y las escápulas para mantener los hombros atrás en la posición de ataque.",
  "Y T W ejercicio escápulas")

E("retraccion-cervical", "Retracción cervical (doble mentón)",
  "Sentado o de pie, llevar la cabeza hacia atrás como haciendo doble mentón, sin inclinarla; sostener 3–5 s.",
  ["ninguno"], "GCSX", "cuello", ["prevencion", "movilidad"], "basico", "activacion", "reps", False,
  [], ["cuello"],
  [("y-t-w-suelo", "variedad", None)],
  "Compensa la cabeza adelantada del ciclista y alivia la carga de cuello con casco y mirada al frente.",
  "chin tuck retracción cervical")

E("isometrico-cuello-mano", "Isométricos de cuello con la mano",
  "Empujar la cabeza contra la propia mano (adelante, atrás y a cada lado) sin que se mueva; fuerza suave a moderada.",
  ["ninguno"], "GCSX", "cuello", ["prevencion", "fuerza"], "intermedio", "activacion", "segundos", False,
  ["cuello"], [],
  [("retraccion-cervical", "lesion", "cuello")],
  "Cuello fuerte para sostener el casco integral en DH y tolerar mejor los golpes.",
  "isometric neck exercises hand")

# ───────────────────────── MOVILIDAD ─────────────────────────
E("cadera-90-90", "Movilidad de cadera 90/90",
  "Sentado con ambas piernas a 90° (una adelante, otra al costado), girar el torso y cambiar de lado sin usar las manos si es posible.",
  ["ninguno"], "GCSX", "movilidad", ["movilidad"], "basico", "movilidad", "reps_lado", False,
  [], ["rodilla"],
  [("estiramiento-mundial", "variedad", None)],
  "Cadera móvil para cargar la bici en curvas y bajar el cuerpo sin que la espalda compense.",
  "90 90 hip mobility")

E("estiramiento-flexores-cadera", "Estiramiento de flexores de cadera",
  "Una rodilla apoyada en el suelo (sobre algo blando), pie adelante, apretar el glúteo de atrás y llevar la cadera adelante.",
  ["ninguno"], "GCSX", "movilidad", ["movilidad", "prevencion"], "basico", "movilidad", "segundos_lado", False,
  [], ["rodilla"],
  [("cadera-90-90", "lesion", "rodilla")],
  "Contrarresta horas sentado y pedaleando con cadera cerrada; ayuda a extender la cadera en la posición de ataque.",
  "estiramiento psoas flexores cadera")

E("libro-abierto-toracico", "Libro abierto (movilidad torácica)",
  "Acostado de lado con rodillas flexionadas, abrir el brazo de arriba hacia el otro lado siguiendo la mano con la mirada.",
  ["ninguno"], "GCSX", "movilidad", ["movilidad", "prevencion"], "basico", "movilidad", "reps_lado", False,
  [], ["hombro"],
  [("gato-camello", "variedad", None)],
  "Espalda alta móvil para girar el torso y mirar la salida de la curva sin forzar cuello ni lumbar.",
  "open book thoracic mobility")

E("movilidad-tobillo-pared", "Movilidad de tobillo en pared",
  "Pie a un palmo de la pared, llevar la rodilla a tocarla sin levantar el talón; alejar el pie de a poco.",
  ["pared"], "GCSX", "movilidad", ["movilidad", "prevencion"], "basico", "movilidad", "reps_lado", False,
  [], ["tobillo", "rodilla"],
  [("cadera-90-90", "lesion", "tobillo")],
  "Tobillo móvil para bajar talones en la posición de ataque y absorber mejor en la parte baja del recorrido.",
  "knee to wall ankle mobility")

E("gato-camello", "Gato-camello",
  "En cuatro apoyos, alternar redondear y arquear la espalda lentamente, vértebra por vértebra.",
  ["ninguno"], "GCSX", "movilidad", ["movilidad"], "basico", "movilidad", "reps", False,
  [], ["muneca", "lumbar"],
  [("libro-abierto-toracico", "lesion", "muneca")],
  "Movilidad suave de columna para descargar la espalda después de pedalear o de un día de descenso.",
  "cat camel ejercicio")

E("sentadilla-profunda-mantenida", "Sentadilla profunda mantenida",
  "Bajar a la sentadilla más profunda cómoda con talones apoyados y quedarse ahí, ayudándose de un soporte si hace falta.",
  ["ninguno"], "GCSX", "movilidad", ["movilidad"], "basico", "movilidad", "segundos", False,
  ["rodilla"], ["tobillo"],
  [("cadera-90-90", "lesion", "rodilla")],
  "Movilidad de cadera y tobillo combinada para bajar el cuerpo cerca de la bici en tramos empinados.",
  "deep squat hold mobility")

E("estiramiento-mundial", "El mejor estiramiento del mundo",
  "Desde zancada larga, codo hacia el empeine, luego rotar el torso abriendo el brazo al cielo; alternar lados.",
  ["ninguno"], "GCSX", "movilidad", ["movilidad", "tecnica"], "basico", "activacion", "reps_lado", False,
  [], ["rodilla", "muneca"],
  [("cadera-90-90", "lesion", "muneca")],
  "Entrada en calor completa: cadera, isquios y espalda alta en un solo movimiento.",
  "worlds greatest stretch")

E("dislocaciones-hombro", "Pasajes de hombro con banda o palo",
  "Con una banda, palo de escoba o toalla en agarre ancho, pasar los brazos estirados de adelante hacia atrás por encima de la cabeza.",
  ["banda_palo_o_toalla"], "GCSX", "movilidad", ["movilidad"], "basico", "movilidad", "reps", False,
  ["hombro"], [],
  [("libro-abierto-toracico", "lesion", "hombro")],
  "Hombros móviles para manejar con codos abiertos y moverse sobre la bici sin tensión.",
  "shoulder dislocates banda palo")

E("rodillo-espuma", "Rodillo de espuma",
  "Rodar lentamente cuádriceps, glúteos, isquios, pantorrillas y espalda alta, pausando en zonas cargadas.",
  ["rodillo_espuma"], "GC", "movilidad", ["movilidad"], "basico", "movilidad", "segundos", False,
  [], [],
  [("gato-camello", "equipo", None)],
  "Ayuda a sentir menos rigidez después de una sesión dura o una salida larga.",
  "foam roller rutina piernas")

E("sentadilla-cosaca", "Sentadilla cosaca",
  "Piernas muy abiertas, bajar hacia un lado flexionando esa rodilla y con la otra pierna recta; alternar.",
  ["ninguno"], "GCSX", "unilateral_pierna", ["movilidad", "fuerza", "tecnica"], "intermedio", "accesorio", "reps_lado", True,
  ["rodilla"], ["tobillo"],
  [("cadera-90-90", "lesion", "rodilla")],
  "Fuerza y movilidad lateral para desplazar el peso de lado a lado en curvas y contrapendientes.",
  "cossack squat técnica")

# ───────────────────────── RESISTENCIA / ACONDICIONAMIENTO ─────────────────────────
E("intervalos-bici-estatica", "Intervalos en bici estática o rodillo",
  "Intervalos cortos y duros (20–40 s) con recuperación suave, en bici de gimnasio, assault bike o tu bici en rodillo.",
  ["bici_estatica_o_rodillo"], "GC", "condicionamiento", ["resistencia"], "basico", "acondicionamiento", "intervalos", False,
  [], ["lumbar", "rodilla"],
  [("subida-escaleras", "equipo", None)],
  "Capacidad de repetir esfuerzos de alta intensidad, como los sprints y repechos dentro de una etapa.",
  "intervalos rodillo bicicleta HIIT")

E("remo-ergometro", "Intervalos en remoergómetro",
  "Intervalos en máquina de remo: empuje de piernas, luego cadera y al final brazos; volver en orden inverso.",
  ["remoergometro"], "G", "condicionamiento", ["resistencia", "potencia"], "basico", "acondicionamiento", "intervalos", False,
  ["lumbar"], [],
  [("intervalos-bici-estatica", "equipo", None), ("intervalos-bici-estatica", "lesion", "lumbar")],
  "Acondicionamiento de cuerpo completo, piernas, espalda y agarre a la vez, como en una bajada exigente.",
  "remo ergómetro técnica")

E("burpees", "Burpees",
  "Desde de pie, apoyar las manos, llevar los pies atrás a plancha, volver y saltar. Versión sin salto o sin flexión si hace falta.",
  ["ninguno"], "GCSX", "condicionamiento", ["resistencia", "potencia"], "intermedio", "acondicionamiento", "reps", False,
  ["muneca", "hombro"], ["lumbar", "rodilla"],
  [("sentadilla-salto", "lesion", "muneca"), ("intervalos-bici-estatica", "lesion", "hombro")],
  "Resistencia general y capacidad de levantarse rápido; sube pulsaciones sin equipo.",
  "burpee técnica correcta")

E("escaladores", "Escaladores (mountain climbers)",
  "En plancha alta, llevar las rodillas al pecho alternando rápido con la cadera baja.",
  ["ninguno"], "GCSX", "condicionamiento", ["resistencia"], "basico", "acondicionamiento", "segundos", False,
  ["muneca"], ["hombro"],
  [("intervalos-bici-estatica", "lesion", "muneca"), ("subida-escaleras", "lesion", "muneca")],
  "Acondicionamiento con tronco firme y apoyo de brazos, parecido a sostener la bici mientras las piernas trabajan.",
  "mountain climbers ejercicio")

E("subida-escaleras", "Subida de escaleras",
  "Subir escaleras rápido (de a uno o de a dos escalones) y bajar caminando como recuperación.",
  ["escaleras"], "CSX", "condicionamiento", ["resistencia"], "basico", "acondicionamiento", "intervalos", False,
  ["rodilla"], ["tobillo"],
  [("burpees", "equipo", None), ("intervalos-bici-estatica", "lesion", "rodilla")],
  "Resistencia de piernas y pulmón, útil cuando hay que empujar o cargar la bici en subidas.",
  "stair climbing workout intervalos")

E("gateo-oso", "Gateo de oso",
  "En cuatro apoyos con rodillas elevadas a un palmo del suelo, avanzar mano y pie contrarios manteniendo la espalda plana.",
  ["ninguno"], "GCSX", "locomocion", ["resistencia", "tecnica", "prevencion"], "basico", "acondicionamiento", "metros", False,
  ["muneca"], ["hombro"],
  [("posicion-ataque-isometrica", "lesion", "muneca")],
  "Coordinación de brazos y piernas con el tronco firme; hombros resistentes para sostener el peso sobre el manubrio.",
  "bear crawl ejercicio")

E("posicion-ataque-isometrica", "Posición de ataque isométrica",
  "De pie con pies al ancho de los pedales, rodillas y cadera flexionadas, torso inclinado y brazos como en el manubrio; sostener. Se puede cargar con mancuernas.",
  ["ninguno"], "GCSX", "bisagra", ["resistencia", "tecnica"], "basico", "accesorio", "segundos", True,
  [], ["lumbar", "rodilla"],
  [("sentadilla-isometrica-pared", "variedad", None)],
  "Es la postura base del descenso: entrena a sostenerla con buena alineación cuando las piernas ya están cansadas.",
  "posición de ataque mtb ejercicio")

# ───────────────────────── TÉCNICA ─────────────────────────
E("equilibrio-unipodal-alcance", "Equilibrio en una pierna con alcances",
  "Sobre una pierna, tocar con el otro pie puntos adelante, al costado y atrás sin perder la postura.",
  ["ninguno"], "GCSX", "equilibrio", ["tecnica", "prevencion"], "basico", "activacion", "reps_lado", False,
  [], ["tobillo", "rodilla"],
  [("bird-dog", "lesion", "tobillo")],
  "Propiocepción de tobillo y rodilla para apoyar el pie en terreno irregular y reaccionar a desequilibrios.",
  "star excursion balance exercise")

E("drill-bisagra-palo", "Bisagra de cadera con palo",
  "Palo o escoba en la espalda tocando cabeza, espalda alta y sacro; llevar la cadera atrás sin perder ningún contacto.",
  ["palo_o_escoba"], "GCSX", "bisagra", ["tecnica", "movilidad"], "basico", "activacion", "reps", False,
  [], ["lumbar"],
  [("peso-muerto-unilateral-peso-corporal", "variedad", None)],
  "Enseña la bisagra que define una buena posición de ataque: cadera atrás y espalda neutra.",
  "hip hinge dowel drill")

E("track-stand-bici", "Track stand (equilibrio parado en la bici)",
  "En la bici, frenar hasta detenerte y sostenerte sin apoyar pies, con pedales a nivel y la rueda delantera girada.",
  ["bici", "espacio_seguro"], "X", "tecnica_bici", ["tecnica"], "basico", "tecnica", "segundos", False,
  [], [],
  [("equilibrio-unipodal-alcance", "equipo", None)],
  "Control fino de equilibrio y freno a baja velocidad para curvas cerradas y pasos técnicos lentos.",
  "track stand mtb tutorial")

E("manual-bici", "Práctica de manual",
  "En la bici sobre una superficie lisa: cargar el frente, llevar la cadera atrás con brazos extendidos y buscar el punto de equilibrio con el freno trasero.",
  ["bici", "espacio_seguro"], "X", "tecnica_bici", ["tecnica"], "intermedio", "tecnica", "reps", False,
  ["muneca"], ["lumbar", "hombro"],
  [("drill-bisagra-palo", "equipo", None), ("drill-bisagra-palo", "lesion", "muneca")],
  "Técnica para pasar compresiones, escalones y raíces sin clavar la rueda delantera.",
  "manual mtb tutorial español")

E("slalom-conos-bici", "Slalom con conos en la bici",
  "Marcar 6–10 conos o botellas, recorrerlos en curvas cerradas mirando adelante y cargando la bici en cada giro.",
  ["bici", "conos_o_botellas"], "X", "tecnica_bici", ["tecnica"], "basico", "tecnica", "reps", False,
  [], ["muneca", "hombro"],
  [("saltos-patinador", "equipo", None)],
  "Mejora la inclinación bici-cuerpo, la mirada y el freno antes de la curva.",
  "mtb cornering drills conos")

E("bombeo-pump-track", "Bombeo en pump track u ondulaciones",
  "Recorrer un pump track o una serie de ondulaciones ganando velocidad solo con el cuerpo, sin pedalear.",
  ["bici", "pump_track_u_ondulaciones"], "X", "tecnica_bici", ["tecnica", "potencia", "resistencia"], "intermedio", "tecnica", "intervalos", False,
  [], ["muneca", "hombro", "lumbar"],
  [("posicion-ataque-isometrica", "equipo", None)],
  "Generar velocidad con el cuerpo en los descensos y resistencia específica de brazos y piernas.",
  "pump track técnica mtb")

# ───────────────────────── NUEVOS v2 (TRX, kettlebell, banda, polea, trineo) ─────────────────────────
E("remo-banda", "Remo con banda elástica",
  "Banda anclada a la altura del pecho, de pie en posición atlética, tirar llevando los codos atrás y juntando los omóplatos; volver lento.",
  [], "GC", "tiron_horizontal", ["fuerza", "resistencia", "prevencion"], "basico", "accesorio", "reps", False,
  [], ["hombro"],
  [("remo-invertido", "equipo", None), ("face-pull-banda", "variedad", None)],
  "Tirón horizontal con poco equipo: espalda alta resistente para sostener la posición de ataque y no encorvarse al final de una bajada larga.",
  "remo con banda elástica de pie", req=[["banda_elastica"]])

E("jalon-banda", "Jalón con banda elástica",
  "Banda anclada arriba (barra o puerta), de rodillas, llevar las manos hacia el pecho bajando los codos sin balancear el torso.",
  [], "GC", "tiron_vertical", ["fuerza", "resistencia"], "basico", "accesorio", "reps", False,
  ["hombro"], [],
  [("remo-invertido", "equipo", None), ("remo-banda", "lesion", "hombro")],
  "Tirón vertical sin barra ni polea: dorsales que ayudan a tirar de la bici en saltos y a sostener el manubrio en terreno roto.",
  "jalón al pecho con banda elástica", progresaA="dominadas", req=[["banda_elastica"]])

E("flexion-pica", "Flexión pica (pike push-up)",
  "En V invertida con la cadera alta, bajar la cabeza hacia el suelo entre las manos doblando los codos y empujar de vuelta.",
  [], "GCSX", "empuje_vertical", ["fuerza"], "intermedio", "accesorio", "reps", False,
  ["hombro", "muneca"], ["cuello"],
  [("flexiones", "nivel", None), ("flexiones", "lesion", "hombro"), ("press-landmine", "lesion", "muneca")],
  "Empuje por encima de la cabeza sin pesas: hombros fuertes para sostener el cuerpo en caídas y al levantar el frente de la bici.",
  "pike push up técnica", req=[])

E("curl-martillo", "Curl martillo",
  "De pie, con agarre neutro (pulgares arriba), flexionar los codos subiendo las pesas o tirando de la banda sin balancear el cuerpo.",
  [], "GC", "brazos", ["fuerza", "resistencia"], "basico", "accesorio", "reps", True,
  [], ["muneca"],
  [("escurrir-toalla", "equipo", None)],
  "Fortalece el antebrazo y el bíceps en agarre neutro, el mismo del manubrio: ayuda contra el 'arm pump' en descensos largos.",
  "curl martillo mancuernas técnica", req=[["mancuernas", "kettlebell", "banda_elastica"]])

E("remo-polea-sentado", "Remo sentado en polea",
  "Sentado con los pies apoyados y la espalda neutra, tirar del agarre hacia el abdomen llevando los codos atrás, sin balancear el torso.",
  [], "G", "tiron_horizontal", ["fuerza"], "basico", "principal", "reps", True,
  [], ["hombro"],
  [("remo-invertido", "equipo", None), ("remo-banda", "equipo", None)],
  "Tirón horizontal regulable para construir espalda y agarre que mueven la bici debajo tuyo en pumps y manuales.",
  "remo sentado polea técnica", req=[["polea"]])

E("curl-femoral-trx", "Curl femoral en TRX",
  "Boca arriba con los talones en las correas, elevar la cadera y llevar los talones hacia los glúteos sin dejar caer la pelvis.",
  [], "G", "flexion_rodilla", ["fuerza", "prevencion"], "intermedio", "accesorio", "reps", False,
  [], ["rodilla"],
  [("curl-femoral-deslizante", "equipo", None), ("puente-gluteo-unilateral", "equipo", None)],
  "Isquiotibiales fuertes y estables que protegen la rodilla en aterrizajes y equilibran el dominio de cuádriceps del ciclista.",
  "curl femoral TRX", progresaA="nordic-curl", req=[["trx"]])

E("caida-trx", "Caída frontal en TRX (fallout)",
  "De pie con las manos en las correas, inclinarse hacia adelante extendiendo los brazos sin hundir la zona lumbar y volver con el abdomen.",
  [], "G", "core_antiextension", ["fuerza", "resistencia"], "intermedio", "core", "reps", False,
  ["lumbar"], ["hombro"],
  [("plancha-frontal", "equipo", None), ("dead-bug", "lesion", "lumbar")],
  "Core firme con los brazos extendidos, como al sostener la bici en una bajada empinada con el peso atrás.",
  "TRX fallout core", req=[["trx"]])

E("get-up-turco", "Levantamiento turco (Turkish get-up)",
  "Acostado con la pesa arriba en un brazo extendido, levantarse paso a paso hasta quedar de pie sin dejar de mirar la pesa; volver en orden inverso.",
  [], "GC", "core_lateral", ["prevencion", "tecnica", "fuerza"], "avanzado", "core", "reps_lado", True,
  ["hombro", "muneca"], ["lumbar", "rodilla"],
  [("plancha-lateral", "equipo", None), ("dead-bug", "lesion", "hombro"), ("dead-bug", "lesion", "muneca")],
  "Estabilidad de hombro y tronco en todas las posiciones; entrena a levantarse con control, como después de una caída.",
  "turkish get up técnica", req=[PESAS])

E("arrastre-trineo-reversa", "Arrastre de trineo hacia atrás",
  "Con un arnés o agarrado de las manijas, caminar hacia atrás con pasos cortos arrastrando el trineo, rodillas flexionadas y torso erguido.",
  [], "G", "locomocion", ["resistencia", "prevencion", "fuerza"], "basico", "acondicionamiento", "metros", True,
  [], [],
  [("subida-escaleras", "equipo", None), ("sentadilla-isometrica-pared", "equipo", None)],
  "Cuádriceps fuertes sin fase excéntrica ni impacto: amable con la rodilla y deja poco dolor muscular antes de un día en bici.",
  "arrastre trineo hacia atrás", req=[["trineo"]])

E("pinza-discos", "Pinza de discos",
  "Sostener dos discos lisos juntos con la punta de los dedos y el pulgar, brazos colgando y hombros abajo, el tiempo indicado.",
  [], "G", "agarre", ["resistencia", "fuerza"], "basico", "accesorio", "segundos", False,
  [], ["muneca"],
  [("escurrir-toalla", "equipo", None)],
  "Fuerza de dedos y pulgar para frenar con un dedo y no soltar el manubrio cuando la mano está cansada.",
  "plate pinch grip", req=[["discos"]])

E("flexiones-inclinadas", "Flexiones con manos elevadas",
  "Manos apoyadas en un banco, mesa firme, silla contra la pared o la pared misma; cuerpo recto, bajar el pecho al borde y empujar. Cuanto más bajo el apoyo, más difícil.",
  [], "GCSX", "empuje_horizontal", ["fuerza", "resistencia"], "basico", "principal", "reps", False,
  ["muneca"], ["hombro"],
  [("press-banca-mancuernas", "lesion", "muneca"), ("flexiones", "variedad", None)],
  "Versión regulable de la flexión para construir empuje y estabilidad de hombro antes de pasar a flexiones completas.",
  "flexiones inclinadas manos elevadas", progresaA="flexiones", req=[["banco", "mesa_firme", "silla_firme", "cajon", "pared"]])

E("flexiones-pies-elevados", "Flexiones con pies elevados",
  "Pies sobre un banco, silla o escalón y manos en el suelo; cuerpo recto, bajar el pecho con control y empujar.",
  [], "GCSX", "empuje_horizontal", ["fuerza"], "intermedio", "principal", "reps", False,
  ["muneca"], ["hombro", "lumbar"],
  [("flexiones", "nivel", None), ("press-banca-mancuernas", "lesion", "muneca")],
  "Más carga de pecho y hombro sin pesas: empuje fuerte para absorber caídas y sostener el frente en bajadas empinadas.",
  "flexiones pies elevados técnica", req=[["banco", "silla_firme", "cajon", "escalon"]])

E("empuje-explosivo-pared", "Empuje explosivo contra la pared",
  "De pie, inclinado hacia una pared con los brazos extendidos; dejarse caer, frenar con las manos y empujar fuerte para volver a quedar parado.",
  [], "GCSX", "empuje_horizontal", ["potencia", "tecnica"], "basico", "principal", "reps", False,
  ["muneca"], ["hombro"],
  [("lanzamiento-balon-medicinal-pecho", "variedad", None), ("sentadilla-salto", "lesion", "muneca")],
  "Primer paso de la potencia de brazos: frenar y devolver el empuje, como al absorber un golpe en el manubrio y recuperar la posición.",
  "wall push off explosive", progresaA="flexion-explosiva", req=[["pared"]])

# ───────────────────────── READAPTACIÓN (reglas v3 §1.6, APP-8) ─────────────────────────
# Ejercicios para la zona de una lesión calificada G1 o G2. El motor NO los elige en los espacios
# normales de las plantillas: van solo en el bloque de readaptación (v3 §1.6) o agregados a mano.
# readaptacion = {zonas, tipos (de lesión), grados (en los que se usan), fase}
#   fase 1 = isométricos y control sin movimiento doloroso (calma y mantiene)
#   fase 2 = fuerza lenta con movimiento (tempo 3-0-3)
#   fase 3 = retorno: más rango, velocidad o impacto bajo (la zona va en precauciones)
TIPOS_TODOS = ["tendinopatia", "esguince", "desgarro", "contusion", "postoperatorio", "fractura", "luxacion", "dolor_inespecifico", "otro"]
TIPOS_SIN_CIRUGIA = ["tendinopatia", "esguince", "desgarro", "contusion", "dolor_inespecifico", "otro"]
GRADOS_FASE = {1: [1, 2], 2: [1, 2], 3: [0, 1]}
CODIGO_AMB = {"gimnasio": "G", "casa": "C", "sin_equipo": "S", "exterior": "X"}


def R(id, nombre, descripcion, req, zonas, fase, patron, dosis, alts, mtb, busqueda,
      tipos=None, prec=(), focos=("prevencion",), carga=None):
    """Ejercicio de readaptación: nivel básico, bloque activación (dosis suave si se agrega a mano en el motor v2)."""
    if tipos is None:
        tipos = TIPOS_TODOS if fase == 1 else TIPOS_SIN_CIRUGIA
    if fase == 3:
        prec = sorted(set(prec) | set(zonas))
    amb = "".join(CODIGO_AMB[a] for a in ALL if satisface(req, ATAJOS[a]["piezas"]))
    E(id, nombre, descripcion, [], amb, patron, list(focos), "basico", "activacion", dosis, carga is not None,
      [], list(prec), alts, mtb, busqueda, req=req, carga=carga,
      readaptacion={"zonas": zonas, "tipos": tipos, "grados": GRADOS_FASE[fase], "fase": fase})


# ── Hombro
R("isometrico-rotacion-externa-pared", "Isométrico de rotación externa contra la pared",
  "De costado a una pared, codo doblado a 90° y pegado al cuerpo (con una toalla enrollada entre el codo y el costado). Empujar el dorso de la mano contra la pared hacia afuera, sin moverse, y sostener.",
  [["pared"]], ["hombro"], 1, "hombro", "segundos_lado",
  [("isometrico-abduccion-pared", "variedad", None)],
  "Activa el manguito rotador sin mover el hombro: suele calmarlo y lo prepara para sostener el manubrio en zonas rotas.",
  "isometric shoulder external rotation wall")

R("isometrico-abduccion-pared", "Isométrico de abducción contra la pared",
  "De costado a una pared, codo doblado a 90° y pegado al cuerpo. Empujar el codo hacia afuera contra la pared, sin moverse, y sostener.",
  [["pared"]], ["hombro"], 1, "hombro", "segundos_lado",
  [("isometrico-rotacion-externa-pared", "variedad", None)],
  "Carga el hombro de forma tolerable: es la base para volver a empujar y frenar con los brazos.",
  "isometric shoulder abduction wall")

R("rotacion-externa-lado", "Rotación externa acostado de lado",
  "Acostado de lado sobre el hombro sano, codo de arriba a 90° pegado al cuerpo con una toalla debajo. Girar el antebrazo hacia arriba en 3 s y bajarlo en 3 s. Sin peso o con una mancuerna liviana.",
  [], ["hombro"], 2, "hombro", "reps_lado",
  [("isometrico-rotacion-externa-pared", "nivel", None), ("elevacion-plano-escapular", "variedad", None)],
  "Fortalece el manguito rotador con una carga que se puede medir: el hombro tolera mejor los golpes del manubrio y las caídas.",
  "side lying external rotation", carga=C(["mancuernas"], "una", 0, True))

R("elevacion-plano-escapular", "Elevación en plano escapular",
  "De pie, brazos un poco adelante del cuerpo y pulgares hacia arriba. Subir hasta la altura del hombro en 3 s y bajar en 3 s. Sin peso o con mancuernas livianas. No pasar de la altura del hombro.",
  [], ["hombro"], 2, "hombro", "reps",
  [("isometrico-abduccion-pared", "nivel", None), ("rotacion-externa-lado", "variedad", None)],
  "Recupera la fuerza del hombro en el rango que usas al manejar, sin cargar por encima de la cabeza.",
  "scaption exercise shoulder", carga=C(["mancuernas"], "par", 0, True))

R("flexion-pared-plus", "Flexión en la pared con empuje final",
  "De pie frente a una pared, manos a la altura del pecho. Hacer una flexión corta y, al volver, empujar un poco más para separar los omóplatos. Volver lento.",
  [["pared"]], ["hombro"], 2, "empuje_horizontal", "reps",
  [("isometrico-abduccion-pared", "nivel", None)],
  "Entrena el serrato, que pega el omóplato a las costillas: el hombro queda más estable al apoyarte en el manubrio.",
  "wall push up plus serratus", prec=["muneca"])

R("rotacion-externa-90-banda", "Rotación externa a 90° con banda",
  "Banda anclada adelante. Brazo levantado al costado hasta la altura del hombro, codo a 90°. Girar el antebrazo hacia arriba y volver en 3 s.",
  [["banda_elastica", "polea"]], ["hombro"], 3, "hombro", "reps_lado",
  [("rotacion-externa-lado", "equipo", None), ("transferencia-peso-cuadrupedia", "variedad", None)],
  "Último paso antes de cargar normal: control del hombro con el brazo arriba, la posición de muchas caídas.",
  "external rotation 90 degrees band", tipos=["tendinopatia", "dolor_inespecifico", "otro"])

R("transferencia-peso-cuadrupedia", "Transferencia de peso en cuatro apoyos",
  "En cuatro apoyos, manos bajo los hombros. Llevar el peso del cuerpo lento hacia adelante, atrás y a los lados sobre las manos, sin dolor, y volver al centro.",
  [], ["hombro", "muneca"], 3, "hombro", "reps",
  [("flexion-pared-plus", "nivel", None)],
  "Acostumbra de nuevo al hombro y la muñeca a sostener el peso del cuerpo con los brazos, como en la posición de ataque.",
  "quadruped weight shifting wrist shoulder")

# ── Rodilla
R("isometrico-extension-rodilla", "Isométrico de cuádriceps sentado",
  "Sentado en una silla, banco o cajón firme, rodilla doblada a unos 60°. Empujar la pierna hacia adelante contra la pata de la silla, el otro pie o una banda, sin moverla, y sostener.",
  [["silla_firme", "banco", "cajon"]], ["rodilla"], 1, "sentadilla", "segundos_lado",
  [("sentadilla-espanola-banda", "variedad", None)],
  "Mantiene fuerte el cuádriceps sin mover la rodilla; suele aliviar el tendón y prepara para absorber impactos.",
  "isometric knee extension seated")

R("contraccion-cuadriceps-toalla", "Contracción de cuádriceps sobre una toalla",
  "Sentado o acostado con la pierna estirada y una toalla enrollada bajo la rodilla. Apretar el muslo empujando la rodilla contra la toalla, con la punta del pie hacia arriba, y sostener 5–10 s.",
  [["toalla"]], ["rodilla"], 1, "sentadilla", "reps_lado",
  [("isometrico-extension-rodilla", "variedad", None)],
  "Mantiene despierto el cuádriceps cuando la rodilla todavía no tolera carga: es lo primero que se pierde y lo que más la protege.",
  "quad set towel knee")

R("sentadilla-espanola-banda", "Sentadilla española isométrica con banda",
  "Banda gruesa anclada a un poste a la altura de las rodillas y pasada por detrás de ellas. Echarse hacia atrás con el torso erguido y bajar hasta que la rodilla esté doblada unos 60°; sostener.",
  [["banda_elastica"]], ["rodilla"], 1, "sentadilla", "segundos",
  [("isometrico-extension-rodilla", "equipo", None)],
  "Carga el tendón de la rótula en la posición de piernas flexionadas de la bajada, con la rodilla protegida.",
  "spanish squat isometric band", tipos=["tendinopatia", "dolor_inespecifico", "otro"])

R("extension-terminal-rodilla", "Extensión final de rodilla con banda",
  "Banda anclada adelante y pasada por detrás de la rodilla. Desde la rodilla un poco doblada, estirarla del todo apretando el muslo, sostener 1 s y volver lento.",
  [["banda_elastica"]], ["rodilla"], 2, "sentadilla", "reps_lado",
  [("sentadilla-caja-alta-tempo", "equipo", None)],
  "Recupera la extensión completa y el control del cuádriceps, que estabiliza la rodilla al pararte sobre los pedales.",
  "terminal knee extension band")

R("sentadilla-caja-alta-tempo", "Sentadilla lenta a caja alta",
  "Sentarse en 3 s sobre una silla, banco o cajón alto (rodilla a 90° o menos), tocar sin dejarse caer y pararse en 3 s. Bajar la altura cuando no duela.",
  [["silla_firme", "banco", "cajon"]], ["rodilla"], 2, "sentadilla", "reps",
  [("isometrico-extension-rodilla", "nivel", None), ("step-down-lento", "variedad", None)],
  "Devuelve fuerza de piernas en un rango seguro para la rodilla, la base para sostener la posición baja en la bajada.",
  "box squat tempo knee rehab", carga=C(PESAS, "una", 0, True))

R("step-down-lento", "Bajada lenta del escalón",
  "De pie de lado sobre un escalón bajo (10–20 cm). Bajar el talón de la otra pierna en 3 s hasta rozar el piso y volver a subir. Rodilla alineada con el pie.",
  [["escalon", "cajon"]], ["rodilla"], 2, "unilateral_pierna", "reps_lado",
  [("sentadilla-caja-alta-tempo", "nivel", None)],
  "Enseña a frenar con una pierna controlando la rodilla, como al absorber una raíz o un escalón con un pie adelante.",
  "lateral step down eccentric knee")

R("aterrizaje-escalon-bajo", "Aterrizaje desde un escalón bajo",
  "Desde un escalón de 15–20 cm, dar un paso al vacío y caer con los dos pies, suave y en silencio, rodillas alineadas y cadera atrás. Quedarse quieto 2 s.",
  [["escalon", "cajon"]], ["rodilla", "tobillo"], 3, "salto", "reps",
  [("step-down-lento", "nivel", None)],
  "Puente hacia los saltos: vuelve a entrenar el aterrizaje, igual que caer de un drop con las piernas.",
  "drop landing low step technique", tipos=["tendinopatia", "esguince", "desgarro", "contusion", "dolor_inespecifico", "otro"])

# ── Zona lumbar
R("puente-isometrico", "Puente de glúteo isométrico",
  "Boca arriba, rodillas dobladas. Subir la cadera hasta alinear rodillas, cadera y hombros, apretando los glúteos sin arquear la espalda baja, y sostener.",
  [], ["lumbar"], 1, "extension_cadera", "segundos",
  [("curl-up-mcgill", "variedad", None)],
  "Activa los glúteos y estabiliza la pelvis con muy poca carga en la espalda: base de la posición de ataque.",
  "isometric glute bridge hold")

R("curl-up-mcgill", "Curl-up de McGill",
  "Boca arriba, una rodilla doblada y la otra estirada, manos bajo la espalda baja. Despegar apenas la cabeza y los hombros sin doblar el cuello ni la espalda, sostener 8–10 s y bajar.",
  [], ["lumbar"], 1, "core_antiextension", "reps",
  [("puente-isometrico", "variedad", None)],
  "Fortalece el abdomen sin flexionar la columna: protege la espalda baja en tiradas largas y golpes.",
  "mcgill curl up", prec=["cuello"])

R("plancha-lateral-rodillas", "Plancha lateral con rodillas apoyadas",
  "De costado, apoyado en el antebrazo y en las rodillas dobladas. Subir la cadera hasta alinear rodillas, cadera y hombros y sostener.",
  [], ["lumbar"], 1, "core_lateral", "segundos_lado",
  [("puente-isometrico", "variedad", None)],
  "Trabaja los músculos laterales del tronco, que sostienen la espalda al inclinar la bici en curvas.",
  "side plank knees", prec=["hombro"])

R("bisagra-cadera-pared", "Bisagra de cadera hacia la pared",
  "De espaldas a una pared, a medio paso de ella. Llevar la cadera atrás hasta tocar la pared con los glúteos, con la espalda recta y las rodillas apenas dobladas; volver apretando los glúteos. Alejarse un poco a medida que mejora.",
  [["pared"]], ["lumbar"], 2, "bisagra", "reps",
  [("puente-isometrico", "nivel", None)],
  "Reaprende a doblarte desde la cadera y no desde la espalda: es la misma bisagra de la posición de ataque.",
  "hip hinge wall drill")

R("peso-muerto-desde-escalon", "Peso muerto desde un escalón",
  "Kettlebell o mancuerna sobre un escalón, cajón o banco. Bisagra de cadera con la espalda recta, tomar la pesa y pararse apretando los glúteos. Bajar la altura cuando no haya dolor.",
  [PESAS, ["escalon", "cajon", "banco"]], ["lumbar"], 3, "bisagra", "reps",
  [("bisagra-cadera-pared", "equipo", None)],
  "Vuelve a cargar la bisagra con rango corto: el paso previo al peso muerto completo y a levantar la bici sin miedo.",
  "kettlebell deadlift elevated block", carga=C(PESAS, "una", 4))

# ── Muñeca
R("isometrico-muneca", "Isométrico de muñeca con la otra mano",
  "Antebrazo apoyado en una mesa o en el muslo, muñeca recta. Empujar la mano hacia arriba contra la otra mano, sin moverla, y sostener; después hacia abajo.",
  [], ["muneca"], 1, "agarre", "segundos_lado",
  [("prono-supinacion-palo", "variedad", None)],
  "Mantiene activo el antebrazo sin mover la muñeca: prepara para volver a agarrar el manubrio con fuerza.",
  "isometric wrist extension flexion")

R("agarre-toalla-suave", "Agarre suave de una toalla enrollada",
  "Sostener una toalla enrollada y apretarla con la mano a mitad de fuerza, con la muñeca recta, sin dolor. Sostener y soltar.",
  [["toalla"]], ["muneca"], 1, "agarre", "segundos_lado",
  [("isometrico-muneca", "variedad", None)],
  "Mantiene la fuerza de agarre con poca carga en la muñeca, para no perderla mientras se recupera.",
  "isometric grip towel squeeze")

R("prono-supinacion-palo", "Giro de antebrazo con palo",
  "Antebrazo apoyado, sostener un palo, un martillo o una mancuerna de un extremo. Girar la palma hacia arriba y hacia abajo en 3 s cada vez. Tomarlo más lejos del extremo pesado lo hace más difícil.",
  [["palo", "mancuernas"]], ["muneca"], 2, "agarre", "reps_lado",
  [("isometrico-muneca", "equipo", None), ("extension-muneca-lenta", "variedad", None)],
  "Fortalece el giro del antebrazo, que controla el manubrio cuando la rueda delantera se desvía.",
  "forearm pronation supination hammer")

R("extension-muneca-lenta", "Extensión de muñeca lenta",
  "Antebrazo apoyado con la mano afuera, palma hacia abajo. Subir la mano con ayuda de la otra y bajarla sola en 3–4 s, con una mancuerna liviana o una banda pisada.",
  [["mancuernas", "banda_elastica"]], ["muneca"], 2, "agarre", "reps_lado",
  [("isometrico-muneca", "equipo", None)],
  "Fortalece los extensores del antebrazo, los que más sufren con el agarre y la vibración del manubrio.",
  "eccentric wrist extension", carga=C(["mancuernas"], "una", 0, True))

# ── Tobillo
R("isometrico-tobillo-pared", "Isométrico de tobillo contra la pared",
  "Sentado o de pie, borde externo del pie contra una pared: empujar hacia afuera sin moverlo y sostener. Después, borde interno contra un mueble o el otro pie.",
  [["pared"]], ["tobillo"], 1, "tobillo", "segundos_lado",
  [("alfabeto-tobillo", "variedad", None)],
  "Activa los músculos que estabilizan el tobillo sin moverlo, el primer paso para volver a apoyar firme en los pedales.",
  "isometric ankle eversion inversion")

R("alfabeto-tobillo", "Alfabeto con el tobillo",
  "Sentado con la pierna estirada, dibujar con el pie las letras del abecedario, con movimiento amplio y sin dolor.",
  [], ["tobillo"], 1, "tobillo", "reps_lado",
  [("isometrico-tobillo-pared", "variedad", None)],
  "Recupera el movimiento del tobillo en todas las direcciones, necesario para acompañar la bici con los pies.",
  "ankle alphabet exercise", focos=("prevencion", "movilidad"))

R("elevacion-talones-lenta", "Elevación de talones con dos pies, lenta",
  "De pie con las manos en una pared, subir en puntas de pie en 2 s, sostener 1 s y bajar en 3 s. Pasar más peso a la pierna afectada a medida que mejora.",
  [["pared"]], ["tobillo"], 2, "tobillo", "reps",
  [("isometrico-tobillo-pared", "nivel", None)],
  "Devuelve fuerza a la pantorrilla y al tendón de Aquiles, que amortiguan cada impacto con los talones bajos.",
  "slow double leg calf raise")

R("equilibrio-unipodal-apoyo", "Equilibrio en un pie con apoyo cerca",
  "Parado en un pie junto a una pared o una silla, rodilla apenas doblada; tocar el apoyo solo si hace falta. Cuando sea fácil, cerrar los ojos o girar la cabeza.",
  [["pared", "silla_firme"]], ["tobillo"], 2, "equilibrio", "segundos_lado",
  [("isometrico-tobillo-pared", "nivel", None)],
  "Reentrena el equilibrio del tobillo, que corrige solo cuando el pie se mueve en el pedal en terreno roto.",
  "single leg balance ankle rehab", focos=("prevencion", "tecnica"))

# ── Cuello
R("flexion-craneocervical", "Flexión cráneo-cervical acostado",
  "Boca arriba con una toalla doblada bajo la cabeza. Hacer un «sí» muy pequeño metiendo el mentón, sin despegar la cabeza, y sostener 10 s.",
  [], ["cuello"], 1, "cuello", "reps",
  [("retraccion-cervical", "variedad", None)],
  "Activa los músculos profundos del cuello, que sostienen la cabeza y el casco en las bajadas largas.",
  "craniocervical flexion exercise", tipos=TIPOS_SIN_CIRUGIA)


# ───────────────────────── SALIDA ─────────────────────────
ENUMS = {
    "ambientes": {"gimnasio": "Gimnasio completo", "casa": "Casa con poco equipo", "sin_equipo": "Sin equipo", "exterior": "Exterior"},
    "focos": {"fuerza": "Fuerza", "potencia": "Potencia", "resistencia": "Resistencia", "movilidad": "Movilidad", "tecnica": "Técnica", "prevencion": "Prevención"},
    "zonas": {"rodilla": "Rodilla", "hombro": "Hombro", "lumbar": "Zona lumbar", "muneca": "Muñeca", "tobillo": "Tobillo", "cuello": "Cuello"},
    "niveles": {"basico": "Básico", "intermedio": "Intermedio", "avanzado": "Avanzado"},
    "bloques": {"activacion": "Activación", "principal": "Principal", "accesorio": "Accesorio", "core": "Core", "acondicionamiento": "Acondicionamiento", "movilidad": "Movilidad", "tecnica": "Técnica en bici"},
    "tiposDosis": {"reps": "repeticiones", "reps_lado": "repeticiones por lado", "segundos": "segundos", "segundos_lado": "segundos por lado", "metros": "metros", "intervalos": "intervalos (trabajo/pausa)"},
    "modosCarga": {"par": "dos pesas iguales", "una": "una pesa", "barra": "barra + discos", "maquina": "máquina (sin tope)"},
    "motivosAlternativa": {"equipo": "Requiere menos equipo", "lesion": "Evita la zona indicada", "nivel": "Versión más fácil", "variedad": "Variante equivalente"},
    "tiposLesion": {"tendinopatia": "Tendinopatía o tendinitis", "esguince": "Esguince", "desgarro": "Desgarro o distensión muscular", "contusion": "Golpe o contusión",
                    "postoperatorio": "Después de una cirugía", "fractura": "Fractura", "luxacion": "Luxación (se salió la articulación)",
                    "dolor_inespecifico": "Dolor sin causa clara o no sé", "otro": "Otro"},
    "fasesReadaptacion": {"1": "Isométricos y control", "2": "Fuerza lenta", "3": "Retorno"},
}

REGION_PATRON = {
    "superior": ["tiron_vertical", "tiron_horizontal", "empuje_horizontal", "empuje_vertical", "hombro", "cuello", "agarre", "brazos"],
    "inferior": ["sentadilla", "unilateral_pierna", "bisagra", "extension_cadera", "flexion_rodilla", "tobillo", "aductores", "abduccion_cadera", "salto"],
    "core": ["core_antiextension", "core_lateral", "core_antirrotacion", "acarreo"],
    "general": ["movilidad", "equilibrio", "locomocion", "condicionamiento", "tecnica_bici"],
}

if __name__ == "__main__":
    if DIFS:
        print("Diferencias de ambientes respecto de v1 (revisar):")
        for d in DIFS: print(" -", d)
    out = {"version": "3.0.0", "idioma": "es", "enums": ENUMS, "equipo": EQUIPO, "atajos": ATAJOS,
           "regionPatron": REGION_PATRON, "ejercicios": EX}
    with open("ejercicios.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print(len(EX), "ejercicios")
