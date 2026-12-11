#!/usr/bin/env python3
"""Simula el llenado de plantillas (reglas §3/§4.3) y exporta plantillas.json."""
import json, hashlib, itertools, sys
B = json.load(open("ejercicios.json", encoding="utf-8"))["ejercicios"]
CORE = ["core_antiextension", "core_lateral", "core_antirrotacion"]
# espacio: [bloque, patrones (vacío = cualquiera), foco preferido, obligatorio_foco]
P = {
 "F1": [["activacion", ["abduccion_cadera","hombro","core_antirrotacion","tobillo","salto"], "prevencion"], ["activacion", ["movilidad","bisagra","equilibrio"], "tecnica"],
        ["principal", ["sentadilla","unilateral_pierna"], "fuerza"], ["principal", ["tiron_vertical","tiron_horizontal"], "fuerza"],
        ["accesorio", ["extension_cadera","flexion_rodilla"], "fuerza"], ["accesorio", ["empuje_horizontal","empuje_vertical"], "fuerza"],
        ["core", CORE+["acarreo"], None], ["accesorio", ["agarre","acarreo"], None]],
 "F2": [["activacion", ["abduccion_cadera","hombro","core_antirrotacion","tobillo","salto"], "prevencion"], ["activacion", ["movilidad","bisagra","equilibrio"], "tecnica"],
        ["principal", ["bisagra","extension_cadera"], "fuerza"], ["principal", ["empuje_horizontal","empuje_vertical"], "fuerza"],
        ["accesorio", ["unilateral_pierna"], "fuerza"], ["accesorio", ["tiron_horizontal","tiron_vertical"], "fuerza"],
        ["core", ["core_antirrotacion","core_lateral"], None], ["accesorio", ["aductores","tobillo","hombro","cuello"], "prevencion"]],
 "P":  [["activacion", ["abduccion_cadera","hombro","core_antirrotacion","tobillo","salto"], "prevencion"], ["activacion", ["salto","movilidad","equilibrio","bisagra"], "tecnica"],
        ["principal", ["salto"], "potencia"], ["principal", ["empuje_horizontal","bisagra"], "potencia"],
        ["principal", ["sentadilla","unilateral_pierna"], "fuerza"], ["core", ["core_antirrotacion","core_antiextension"], None],
        ["acondicionamiento", ["locomocion","condicionamiento","salto"], "potencia"]],
 "P2": [["activacion", ["abduccion_cadera","hombro","core_antirrotacion","tobillo","salto"], "prevencion"], ["activacion", ["salto","movilidad","equilibrio","bisagra"], "tecnica"],
        ["principal", ["salto"], "tecnica"], ["principal", ["empuje_horizontal","bisagra"], "potencia"],
        ["principal", ["unilateral_pierna","sentadilla"], "fuerza"], ["core", ["core_antirrotacion","core_antiextension"], None],
        ["acondicionamiento", ["locomocion","condicionamiento","salto"], "potencia"]],
 "R":  [["activacion", ["abduccion_cadera","hombro","core_antirrotacion","tobillo","salto"], "prevencion"],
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
}
ORD = {"basico":0,"intermedio":1,"avanzado":2}
def eleg(e, amb, nivel, les):
    if amb not in e["ambientes"] or ORD[e["nivel"]] > ORD[nivel]: return False
    for z, st in les:
        if z in e["contraindicaciones"]: return False
        if z in e["precauciones"] and st == "actual": return False
    return True
def h(s): return hashlib.sha1(s.encode()).hexdigest()
COMPAT = {"principal": {"principal","accesorio"}, "accesorio": {"accesorio","principal","core"}, "core": {"core","accesorio"},
          "activacion": {"activacion","movilidad"}, "movilidad": {"movilidad","activacion"}, "tecnica": {"tecnica","activacion"},
          "acondicionamiento": {"acondicionamiento","principal"}, "circuito": {"principal","accesorio","core","acondicionamiento"}}
def llenar(pl, amb, nivel, les, foco_user, meso="m1"):
    usados, out = set(), []
    for i, (bl, pats, foco) in enumerate(P[pl]):
        base = [e for e in B if eleg(e, amb, nivel, les) and e["id"] not in usados]
        def orden(c):
            return sorted(c, key=lambda e: (foco not in e["focos"] if foco else 0, e["bloque"] not in COMPAT[bl], e["bloque"] != (bl if bl != "circuito" else e["bloque"]),
                    (foco_user not in e["focos"]) if bl in ("principal","accesorio") else 0,
                    (-ORD[e["nivel"]] if nivel != "basico" else ORD[e["nivel"]]) if bl in ("principal","accesorio") else 0,
                    h(e["id"]+meso+pl+str(i))))
        # paso A: patrón del espacio (principal y circuito exigen el foco)
        c = [e for e in base if e["patron"] in pats and (not foco or bl not in ("principal","circuito") or foco in e["focos"])]
        # paso B (§2.3): mismo bloque compatible y foco del espacio, cualquier patrón
        if not c and foco:
            c = [e for e in base if foco in e["focos"] and e["bloque"] in COMPAT[bl] and e["bloque"] != "tecnica"]
        c = orden(c)
        out.append(c[0]["id"] if c else None)
        if c: usados.add(c[0]["id"])
    return out
if __name__ == "__main__":
    casos = [("sin lesión", []), ("rodilla actual", [("rodilla","actual")]), ("lumbar actual", [("lumbar","actual")]),
             ("hombro actual", [("hombro","actual")]), ("muñeca actual", [("muneca","actual")]),
             ("rodilla+tobillo actual", [("rodilla","actual"),("tobillo","actual")])]
    vacios = 0
    for (nom, les), amb, nivel in itertools.product(casos, ["gimnasio","casa","sin_equipo","exterior"], ["basico","avanzado"]):
        for pl in P:
            if pl == "T" and amb != "exterior": continue
            r = llenar(pl, amb, nivel, les, "fuerza")
            miss = [i+1 for i, x in enumerate(r) if x is None]
            if miss:
                vacios += 1
                print(f"{nom:22} {amb:10} {nivel:9} {pl:3} espacios vacíos: {miss}")
    print("plantillas con huecos:", vacios)
    if "-v" in sys.argv:
        for pl in P: print(pl, llenar(pl, sys.argv[2] if len(sys.argv)>2 else "gimnasio", "avanzado", [], "fuerza"))
    json.dump({k: [{"bloque": b, "patrones": p, "focoPreferido": f} for b, p, f in v] for k, v in P.items()},
              open("plantillas.json","w",encoding="utf-8"), ensure_ascii=False, indent=2)

