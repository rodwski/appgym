#!/usr/bin/env python3
"""Valida ejercicios.json (biblioteca v2, APP-4). Sale con código 1 si hay errores."""
import json, sys
from collections import Counter

d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "ejercicios.json", encoding="utf-8"))
en, ex, EQ, AT = d["enums"], d["ejercicios"], d["equipo"], d["atajos"]
REG = d["regionPatron"]
ids = {e["id"] for e in ex}
por_id = {e["id"]: e for e in ex}
errs, warns = [], []
REQ = ["id", "nombre", "descripcion", "equipo", "equipoReq", "carga", "ambientes", "patron", "focos", "nivel", "bloque",
       "tipoDosis", "cargable", "contraindicaciones", "precauciones", "alternativas", "utilidadMtb", "video", "busquedaVideo"]
MIN_POR_COMBO = 5
PATRONES = {p for ps in REG.values() for p in ps}


def satisface(req, piezas):
    return all(any(p in piezas for p in g) for g in req)


# ── catálogo y atajos
for k, v in EQ.items():
    if v["tipo"] not in ("equipo", "entorno"): errs.append(f"pieza {k}: tipo {v['tipo']}")
for a in en["ambientes"]:
    if a not in AT: errs.append(f"atajo faltante: {a}"); continue
    for p in AT[a]["piezas"]:
        if p not in EQ: errs.append(f"atajo {a}: pieza desconocida {p}")
    for p in AT[a].get("pesos", {}):
        if p not in AT[a]["piezas"]: errs.append(f"atajo {a}: pesos de {p} sin la pieza marcada")

if len(ids) != len(ex): errs.append("ids duplicados")
if not 60 <= len(ex) <= 100: errs.append(f"cantidad fuera de 60-100: {len(ex)}")
usadas = set()
for e in ex:
    i = e["id"]
    falta = [k for k in REQ if k not in e]
    if falta: errs.append(f"{i}: faltan {falta}"); continue
    for k in ["nombre", "descripcion", "utilidadMtb"]:
        if not e[k].strip(): errs.append(f"{i}: {k} vacío")
    # equipo v2
    for g in e["equipoReq"]:
        if not g: errs.append(f"{i}: grupo de equipo vacío")
        for p in g:
            if p not in EQ: errs.append(f"{i}: pieza desconocida {p}")
            usadas.add(p)
    plano = [p for g in e["equipoReq"] for p in g]
    if sorted(set(plano)) != sorted(e["equipo"]): errs.append(f"{i}: 'equipo' no coincide con equipoReq aplanado")
    for t in e["equipo"]:
        if "_o_" in t: errs.append(f"{i}: etiqueta compuesta {t}")
    derivados = [a for a in en["ambientes"] if satisface(e["equipoReq"], AT[a]["piezas"])]
    if derivados != e["ambientes"]: errs.append(f"{i}: ambientes {e['ambientes']} ≠ derivados de atajos {derivados}")
    if not e["ambientes"]: warns.append(f"{i}: ningún atajo lo cubre (solo con equipo elegido a mano)")
    # carga
    c = e["carga"]
    if c is not None:
        if not e["cargable"]: errs.append(f"{i}: tiene carga pero cargable=false")
        if c["modo"] not in en["modosCarga"]: errs.append(f"{i}: modo de carga {c['modo']}")
        if not c["piezas"]: errs.append(f"{i}: carga sin piezas")
        for p in c["piezas"]:
            if p not in EQ: errs.append(f"{i}: carga con pieza desconocida {p}")
            if not c["opcional"] and p not in plano: errs.append(f"{i}: la carga usa {p} pero no está en equipoReq")
        if c["modo"] == "maquina" and c["minKg"]: errs.append(f"{i}: máquina con minKg")
        if c["modo"] == "barra" and c["minKg"] < EQ["barra"]["pesoBarraKg"]: errs.append(f"{i}: barra con minKg < peso de la barra")
        if c["modo"] in ("par", "una") and not set(c["piezas"]) <= {"mancuernas", "kettlebell"}:
            errs.append(f"{i}: modo {c['modo']} solo para mancuernas/kettlebell")
    # resto (v1)
    if e["patron"] not in PATRONES: errs.append(f"{i}: patrón {e['patron']} sin región")
    for f in e["focos"]:
        if f not in en["focos"]: errs.append(f"{i}: foco {f}")
    if e["nivel"] not in en["niveles"]: errs.append(f"{i}: nivel")
    if e["bloque"] not in en["bloques"]: errs.append(f"{i}: bloque")
    if e["tipoDosis"] not in en["tiposDosis"]: errs.append(f"{i}: tipoDosis")
    for z in e["contraindicaciones"] + e["precauciones"]:
        if z not in en["zonas"]: errs.append(f"{i}: zona {z}")
    if set(e["contraindicaciones"]) & set(e["precauciones"]): errs.append(f"{i}: zona en contra y precaución a la vez")
    if not e["alternativas"]: errs.append(f"{i}: sin alternativas")
    if e.get("progresaA") and e["progresaA"] not in ids: errs.append(f"{i}: progresaA inexistente")
    for a in e["alternativas"]:
        if a["id"] not in ids: errs.append(f"{i}: alternativa inexistente {a['id']}"); continue
        if a["id"] == i: errs.append(f"{i}: alternativa a sí mismo")
        alt = por_id[a["id"]]
        if a["motivo"] == "lesion":
            if a.get("zona") not in en["zonas"]: errs.append(f"{i}: alt lesion sin zona")
            elif a["zona"] in alt["contraindicaciones"]: errs.append(f"{i}: alt {alt['id']} contraindicada en {a['zona']}")
        if a["motivo"] == "equipo":
            # La alternativa de equipo debe pedir menos: sirve en algún atajo donde el original no sirve,
            # o sus piezas son un subconjunto estricto.
            if set(alt["ambientes"]) <= set(e["ambientes"]) and not set(alt["equipo"]) < set(e["equipo"]):
                errs.append(f"{i}: alt equipo {alt['id']} no pide menos equipo")
    cubiertas = {a.get("zona") for a in e["alternativas"] if a["motivo"] == "lesion"}
    for z in e["contraindicaciones"]:
        if z not in cubiertas: warns.append(f"{i}: sin alternativa explícita para zona {z} (usa sustitución por patrón)")
    if e["equipoReq"] and not any(a["motivo"] == "equipo" for a in e["alternativas"]) and set(e["ambientes"]) != set(en["ambientes"]):
        warns.append(f"{i}: necesita equipo y no tiene alternativa de equipo")

sin_uso = sorted(set(EQ) - usadas)
for p in sin_uso: errs.append(f"pieza del catálogo que ningún ejercicio usa: {p}")

print(f"Ejercicios: {len(ex)} · Piezas de catálogo: {len(EQ)} ({sum(v['tipo'] == 'equipo' for v in EQ.values())} equipo, "
      f"{sum(v['tipo'] == 'entorno' for v in EQ.values())} entorno)")
print("\nCobertura atajo × foco (mínimo", MIN_POR_COMBO, "):")
focos = list(en["focos"])
print("atajo".ljust(12) + "".join(f.ljust(12) for f in focos))
for a in en["ambientes"]:
    row = a.ljust(12)
    for f in focos:
        n = sum(1 for e in ex if satisface(e["equipoReq"], AT[a]["piezas"]) and f in e["focos"])
        if n < MIN_POR_COMBO: errs.append(f"cobertura {a}×{f} = {n}")
        row += str(n).ljust(12)
    print(row)
print("\nPor nivel:", dict(Counter(e["nivel"] for e in ex)))
print("Por bloque:", dict(Counter(e["bloque"] for e in ex)))
print("Por patrón:", dict(Counter(e["patron"] for e in ex)))
print("Con carga:", dict(Counter((e["carga"] or {}).get("modo", "sin carga") for e in ex)))
print("Uso de piezas:", dict(Counter(p for e in ex for p in e["equipo"]).most_common()))
print("Motivos alternativa:", dict(Counter(a["motivo"] for e in ex for a in e["alternativas"])))
print(f"\nAdvertencias ({len(warns)}):"); [print(" -", w) for w in warns]
print(f"\nErrores ({len(errs)}):"); [print(" -", x) for x in errs]
sys.exit(1 if errs else 0)
