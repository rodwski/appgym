#!/usr/bin/env python3
"""Referencia en Python de las reglas v2 (§1 filtro por equipo y carga, §3 plantillas, §4.3 elección).
Simula la cobertura y exporta plantillas.json.

Uso (desde src/data):  python3 ../../tools/simular.py            → informe de cobertura
                       python3 ../../tools/simular.py -v casa    → plantillas llenadas para un atajo
"""
import json, hashlib, itertools, sys
D = json.load(open("ejercicios.json", encoding="utf-8"))
B, EQ, AT = D["ejercicios"], D["equipo"], D["atajos"]
CORE = ["core_antiextension", "core_lateral", "core_antirrotacion"]
ACT1 = ["abduccion_cadera", "hombro", "core_antirrotacion", "tobillo", "salto"]

# espacio: [bloque, patrones, foco preferido, regionPasoB (None = cualquiera)]
P = {
 # ── v1 (sin cambios)
 "F1": [["activacion", ACT1, "prevencion"], ["activacion", ["movilidad","bisagra","equilibrio"], "tecnica"],
        ["principal", ["sentadilla","unilateral_pierna"], "fuerza"], ["principal", ["tiron_vertical","tiron_horizontal"], "fuerza"],
        ["accesorio", ["extension_cadera","flexion_rodilla"], "fuerza"], ["accesorio", ["empuje_horizontal","empuje_vertical"], "fuerza"],
        ["core", CORE+["acarreo"], None], ["accesorio", ["agarre","acarreo"], None]],
 "F2": [["activacion", ACT1, "prevencion"], ["activacion", ["movilidad","bisagra","equilibrio"], "tecnica"],
        ["principal", ["bisagra","extension_cadera"], "fuerza"], ["principal", ["empuje_horizontal","empuje_vertical"], "fuerza"],
        ["accesorio", ["unilateral_pierna"], "fuerza"], ["accesorio", ["tiron_horizontal","tiron_vertical"], "fuerza"],
        ["core", ["core_antirrotacion","core_lateral"], None], ["accesorio", ["aductores","tobillo","hombro","cuello"], "prevencion"]],
 "P":  [["activacion", ACT1, "prevencion"], ["activacion", ["salto","movilidad","equilibrio","bisagra"], "tecnica"],
        ["principal", ["salto"], "potencia"], ["principal", ["empuje_horizontal","bisagra"], "potencia"],
        ["principal", ["sentadilla","unilateral_pierna"], "fuerza"], ["core", ["core_antirrotacion","core_antiextension"], None],
        ["acondicionamiento", ["locomocion","condicionamiento","salto"], "potencia"]],
 "P2": [["activacion", ACT1, "prevencion"], ["activacion", ["salto","movilidad","equilibrio","bisagra"], "tecnica"],
        ["principal", ["salto"], "tecnica"], ["principal", ["empuje_horizontal","bisagra"], "potencia"],
        ["principal", ["unilateral_pierna","sentadilla"], "fuerza"], ["core", ["core_antirrotacion","core_antiextension"], None],
        ["acondicionamiento", ["locomocion","condicionamiento","salto"], "potencia"]],
 "R":  [["activacion", ACT1, "prevencion"],
        ["circuito", ["sentadilla","unilateral_pierna","bisagra","extension_cadera"], "resistencia"],
        ["circuito", ["empuje_horizontal","empuje_vertical","tiron_horizontal","tiron_vertical"], "resistencia"],
        ["circuito", ["condicionamiento","locomocion"], "resistencia"],
        ["circuito", CORE+["acarreo"], "resistencia"],
        ["circuito", ["agarre","bisagra","sentadilla"], "resistencia"],
        ["movilidad", ["movilidad"], "movilidad"]],
 "M":  [["movilidad", ["movilidad"], "movilidad"], ["movilidad", ["movilidad"], "movilidad"], ["movilidad", ["movilidad"], "movilidad"],
        ["activacion", ["hombro","cuello","tiron_horizontal"], "prevencion"], ["activacion", ["abduccion_cadera","aductores","tobillo"], "prevencion"],
        ["core", CORE, "prevencion"], ["activacion", ["equilibrio","bisagra"], "tecnica"]],
 "T":  [["activacion", ["movilidad"], "movilidad"], ["activacion", ["equilibrio"], "tecnica"],
        ["tecnica", ["tecnica_bici"], "tecnica"], ["tecnica", ["tecnica_bici"], "tecnica"], ["tecnica", ["tecnica_bici","salto","equilibrio"], "tecnica"],
        ["core", CORE, "tecnica"]],
 # ── v2: divisiones superior/inferior y empuje/tracción/piernas (§11 de reglas v2)
 "I1": [["activacion", ["abduccion_cadera","tobillo","core_antirrotacion"], "prevencion"], ["activacion", ["movilidad","bisagra","equilibrio"], "tecnica"],
        ["principal", ["sentadilla","unilateral_pierna"], "fuerza", "inferior"], ["principal", ["bisagra","extension_cadera"], "fuerza", "inferior"],
        ["accesorio", ["unilateral_pierna"], "fuerza", "inferior"], ["accesorio", ["flexion_rodilla","extension_cadera"], "fuerza", "inferior"],
        ["accesorio", ["tobillo","aductores"], "prevencion", "inferior"], ["core", CORE, None]],
 "I2": [["activacion", ["abduccion_cadera","tobillo","core_antirrotacion"], "prevencion"], ["activacion", ["salto","movilidad","equilibrio","bisagra"], "tecnica"],
        ["principal", ["salto"], "potencia", "inferior"], ["principal", ["unilateral_pierna","sentadilla"], "fuerza", "inferior"],
        ["accesorio", ["bisagra","extension_cadera"], "fuerza", "inferior"], ["accesorio", ["flexion_rodilla"], "fuerza", "inferior"],
        ["core", ["core_antirrotacion","core_lateral"], None], ["acondicionamiento", ["locomocion","condicionamiento"], "resistencia"]],
 "S1": [["activacion", ["hombro","tiron_horizontal","cuello"], "prevencion"], ["activacion", ["movilidad","core_antirrotacion"], "movilidad"],
        ["principal", ["tiron_vertical","tiron_horizontal"], "fuerza", "superior"], ["principal", ["empuje_horizontal","empuje_vertical"], "fuerza", "superior"],
        ["accesorio", ["tiron_horizontal","tiron_vertical"], "fuerza", "superior"], ["accesorio", ["empuje_vertical","empuje_horizontal"], "fuerza", "superior"],
        ["accesorio", ["agarre","brazos","acarreo"], None], ["core", CORE, None]],
 "S2": [["activacion", ["hombro","tiron_horizontal","cuello"], "prevencion"], ["activacion", ["movilidad","core_antirrotacion"], "movilidad"],
        ["principal", ["tiron_horizontal","tiron_vertical"], "fuerza", "superior"], ["principal", ["empuje_vertical","empuje_horizontal"], "fuerza", "superior"],
        ["accesorio", ["tiron_vertical","tiron_horizontal"], "fuerza", "superior"], ["accesorio", ["empuje_horizontal","empuje_vertical"], "fuerza", "superior"],
        ["accesorio", ["hombro","cuello"], "prevencion", "superior"], ["core", ["core_antirrotacion","core_lateral","acarreo"], None]],
 "EMP": [["activacion", ["hombro","tiron_horizontal"], "prevencion"], ["activacion", ["movilidad"], "movilidad"],
        ["principal", ["empuje_horizontal"], "fuerza", "superior"], ["principal", ["empuje_vertical","empuje_horizontal"], "fuerza", "superior"],
        ["principal", ["empuje_horizontal"], "potencia", "superior"], ["accesorio", ["hombro"], "prevencion", "superior"],
        ["core", ["core_antiextension","core_lateral"], None], ["accesorio", ["empuje_vertical","empuje_horizontal"], "resistencia", "superior"]],
 "TIR": [["activacion", ["hombro","cuello"], "prevencion"], ["activacion", ["movilidad","bisagra"], "movilidad"],
        ["principal", ["tiron_vertical","tiron_horizontal"], "fuerza", "superior"], ["principal", ["tiron_horizontal","tiron_vertical"], "fuerza", "superior"],
        ["accesorio", ["tiron_horizontal","tiron_vertical"], "prevencion", "superior"], ["accesorio", ["brazos","agarre"], "fuerza", "superior"],
        ["accesorio", ["agarre","acarreo"], "resistencia"], ["core", ["core_antirrotacion","core_lateral"], None]],
}
V1 = ["F1", "F2", "P", "P2", "R", "M", "T"]
REGION = {p: r for r, ps in D["regionPatron"].items() for p in ps}
DIVISIONES = {"automatica": V1, "cuerpo_completo": ["F1","F2","P","P2","R"], "superior_inferior": ["I1","I2","S1","S2"],
              "empuje_traccion_piernas": ["I1","I2","EMP","TIR"]}
ORD = {"basico":0,"intermedio":1,"avanzado":2}
INF = float("inf")


def kit(nombre_o_kit):
    """Acepta un atajo ('casa') o {'piezas': [...], 'pesos': {...}}."""
    k = AT[nombre_o_kit] if isinstance(nombre_o_kit, str) else nombre_o_kit
    return set(k["piezas"]), k.get("pesos", {})


def max_disponible(pieza, modo, pesos):
    """§1.1.3: peso máximo que da una pieza para un modo de carga."""
    if modo == "maquina": return INF
    if pieza == "mancuernas":
        p = pesos.get("mancuernas", {})
        return max(p["pesosKg"]) if p.get("pesosKg") else p.get("pesoMaxKg", 0)
    if pieza == "kettlebell":
        lista = pesos.get("kettlebell", {}).get("pesosKg", [])
        if modo == "par": lista = [w for w in set(lista) if lista.count(w) >= 2]
        return max(lista, default=0)
    if pieza == "barra":
        return EQ["barra"]["pesoBarraKg"] + pesos.get("discos", {}).get("totalKg", 0)
    return INF


def carga_ok(e, piezas, pesos):
    c = e["carga"]
    if not c or c["opcional"]: return True
    return any(p in piezas and max_disponible(p, c["modo"], pesos) >= c["minKg"] for p in c["piezas"])


def satisface(req, piezas):
    return all(any(p in piezas for p in g) for g in req)


def eleg(e, k, nivel, les):
    piezas, pesos = k
    if not satisface(e["equipoReq"], piezas) or not carga_ok(e, piezas, pesos): return False
    if ORD[e["nivel"]] > ORD[nivel]: return False
    for z, st in les:
        if z in e["contraindicaciones"]: return False
        if z in e["precauciones"] and st == "actual": return False
    return True


def h(s): return hashlib.sha1(s.encode()).hexdigest()
COMPAT = {"principal": {"principal","accesorio"}, "accesorio": {"accesorio","principal","core"}, "core": {"core","accesorio"},
          "activacion": {"activacion","movilidad"}, "movilidad": {"movilidad","activacion"}, "tecnica": {"tecnica","activacion"},
          "acondicionamiento": {"acondicionamiento","principal"}, "circuito": {"principal","accesorio","core","acondicionamiento"}}


def llenar(pl, amb, nivel, les, foco_user, meso="m1", foco_sec=None):
    k = kit(amb)
    usados, out = set(), []
    for i, esp in enumerate(P[pl]):
        bl, pats, foco = esp[0], esp[1], esp[2]
        region = esp[3] if len(esp) > 3 else None
        base = [e for e in B if eleg(e, k, nivel, les) and e["id"] not in usados]
        def orden(c):
            return sorted(c, key=lambda e: (foco not in e["focos"] if foco else 0, e["bloque"] not in COMPAT[bl], e["bloque"] != (bl if bl != "circuito" else e["bloque"]),
                    (foco_user not in e["focos"]) if bl in ("principal","accesorio") else 0,
                    (foco_sec not in e["focos"]) if foco_sec and bl in ("principal","accesorio") else 0,   # §13 foco secundario
                    (-ORD[e["nivel"]] if nivel != "basico" else ORD[e["nivel"]]) if bl in ("principal","accesorio") else 0,
                    h(e["id"]+meso+pl+str(i))))
        # paso A: patrón del espacio (principal y circuito exigen el foco)
        c = [e for e in base if e["patron"] in pats and (not foco or bl not in ("principal","circuito") or foco in e["focos"])]
        # paso B (§2.3): mismo bloque compatible y foco del espacio, cualquier patrón… de la región permitida (v2)
        if not c and foco:
            c = [e for e in base if foco in e["focos"] and e["bloque"] in COMPAT[bl] and e["bloque"] != "tecnica"
                 and (region is None or REGION[e["patron"]] in (region, "core"))]
        c = orden(c)
        out.append(c[0]["id"] if c else None)
        if c: usados.add(c[0]["id"])
    return out


# ───────────────────────── Escenarios de cobertura ─────────────────────────
CASA_ENT = AT["sin_equipo"]["piezas"]
KITS = {
    "gimnasio": "gimnasio", "casa": "casa", "sin_equipo": "sin_equipo", "exterior": "exterior",
    "minimo_absoluto": {"piezas": ["pared", "toalla"]},                    # habitación de hotel
    "solo_kb16": {"piezas": CASA_ENT + ["kettlebell"], "pesos": {"kettlebell": {"pesosKg": [16]}}},
    "trx_y_banda": {"piezas": CASA_ENT + ["trx", "banda_elastica", "mini_banda"]},
    "mancuernas_10": {"piezas": CASA_ENT + ["mancuernas", "banco"], "pesos": {"mancuernas": {"pesoMaxKg": 10}}},
    "plaza": {"piezas": [p for p in AT["exterior"]["piezas"] if p not in ("bici", "espacio_seguro", "conos", "pump_track")]},
}
LESIONES = [("sin lesión", [])] + [(f"{z} actual", [(z, "actual")]) for z in ["rodilla","hombro","lumbar","muneca","tobillo","cuello"]] + \
           [("rodilla pasada", [("rodilla", "pasada")]), ("rodilla+tobillo actual", [("rodilla","actual"),("tobillo","actual")])]
# Espacios clave: si quedan vacíos la sesión pierde su sentido (P/P2: 3 y 4 → se degrada a R; resto: principales).
def clave(pl): return [i for i, e in enumerate(P[pl]) if e[0] in ("principal", "tecnica")]


if __name__ == "__main__":
    if "-v" in sys.argv:
        amb = sys.argv[sys.argv.index("-v")+1] if len(sys.argv) > sys.argv.index("-v")+1 else "gimnasio"
        for pl in P: print(pl.ljust(4), llenar(pl, KITS.get(amb, amb), "avanzado", [], "fuerza"))
    else:
        resumen = {}
        for (nom, les), (kn, kv), nivel in itertools.product(LESIONES, KITS.items(), ["basico", "avanzado"]):
            for pl in P:
                if pl == "T" and not satisface([["bici"], ["espacio_seguro"]], kit(kv)[0]): continue
                r = llenar(pl, kv, nivel, les, "fuerza")
                miss = [i+1 for i, x in enumerate(r) if x is None]
                miss_clave = [i+1 for i in clave(pl) if r[i] is None]
                resumen[(nom, kn, nivel, pl)] = (miss, miss_clave)
        # 1) matriz lesión × kit: espacios CLAVE vacíos por división (suma de básico + avanzado)
        for div, pls in DIVISIONES.items():
            print(f"\n== [{div}] espacios clave vacíos (lesión × kit; básico+avanzado; plantillas {', '.join(pls)}) ==")
            print("lesión".ljust(24) + "".join(k[:10].ljust(11) for k in KITS))
            for nom, _ in LESIONES:
                fila = nom.ljust(24)
                for kn in KITS:
                    fila += str(sum(len(v[1]) for k, v in resumen.items() if k[0] == nom and k[1] == kn and k[3] in pls)).ljust(11)
                print(fila)
        # 2) detalle: qué espacio clave falla (agrupado)
        from collections import Counter
        det = Counter()
        for (nom, kn, nivel, pl), (_, m) in resumen.items():
            for i in m: det[(pl, i, P[pl][i-1][2], "/".join(P[pl][i-1][1][:2]), nom)] += 1
        print("\n== Detalle de espacios clave vacíos: plantilla·espacio (foco, patrones) ← lesión: casos ==")
        for (pl, i, f, pats, nom), n in sorted(det.items()):
            print(f"   {pl}·{i} ({f}, {pats}) ← {nom}: {n}")
        # 3) totales por kit
        print("\n== Espacios vacíos totales por kit (todas las plantillas, lesiones y niveles) ==")
        for kn in KITS:
            tot = sum(len(v[0]) for k, v in resumen.items() if k[1] == kn)
            cl = sum(len(v[1]) for k, v in resumen.items() if k[1] == kn)
            print(f"   {kn:16} vacíos {tot:4} · clave {cl:3}")
    json.dump({k: [{"bloque": e[0], "patrones": e[1], "focoPreferido": e[2], **({"regionPasoB": e[3]} if len(e) > 3 else {})} for e in v]
               for k, v in P.items()}, open("plantillas.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
