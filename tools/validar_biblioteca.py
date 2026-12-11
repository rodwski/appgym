#!/usr/bin/env python3
"""Valida ejercicios.json contra los criterios de aceptación de APP-1."""
import json, sys
from collections import Counter

d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "ejercicios.json", encoding="utf-8"))
en, ex = d["enums"], d["ejercicios"]
ids = {e["id"] for e in ex}
errs, warns = [], []
REQ = ["id", "nombre", "descripcion", "equipo", "ambientes", "patron", "focos", "nivel", "bloque",
       "tipoDosis", "cargable", "contraindicaciones", "precauciones", "alternativas", "utilidadMtb", "video", "busquedaVideo"]
MIN_POR_COMBO = 5

if len(ids) != len(ex): errs.append("ids duplicados")
if not 60 <= len(ex) <= 80: errs.append(f"cantidad fuera de 60-80: {len(ex)}")
for e in ex:
    i = e["id"]
    for k in REQ:
        if k not in e: errs.append(f"{i}: falta {k}")
    for k in ["nombre", "descripcion", "utilidadMtb"]:
        if not e[k].strip(): errs.append(f"{i}: {k} vacío")
    for a in e["ambientes"]:
        if a not in en["ambientes"]: errs.append(f"{i}: ambiente {a}")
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
        alt = next(x for x in ex if x["id"] == a["id"])
        if a["motivo"] == "lesion":
            if a.get("zona") not in en["zonas"]: errs.append(f"{i}: alt lesion sin zona")
            elif a["zona"] in alt["contraindicaciones"]: errs.append(f"{i}: alt {alt['id']} contraindicada en {a['zona']}")
        if a["motivo"] == "equipo" and set(alt["ambientes"]) <= set(e["ambientes"]):
            errs.append(f"{i}: alt equipo {alt['id']} no amplía ambientes")
    # Advertencia: ¿hay alternativa de lesión para cada zona contraindicada?
    cubiertas = {a.get("zona") for a in e["alternativas"] if a["motivo"] == "lesion"}
    for z in e["contraindicaciones"]:
        if z not in cubiertas: warns.append(f"{i}: sin alternativa explícita para zona {z} (usa sustitución por patrón)")
    # ¿hay alternativa de equipo si no está en todos los ambientes?
    if set(e["ambientes"]) != set(en["ambientes"]) and not any(a["motivo"] == "equipo" for a in e["alternativas"]):
        warns.append(f"{i}: no está en todos los ambientes y no tiene alternativa de equipo")

print(f"Ejercicios: {len(ex)}")
print("\nCobertura ambiente × foco (mínimo", MIN_POR_COMBO, "):")
focos = list(en["focos"])
print("ambiente".ljust(12) + "".join(f.ljust(12) for f in focos))
for a in en["ambientes"]:
    row = a.ljust(12)
    for f in focos:
        n = sum(1 for e in ex if a in e["ambientes"] and f in e["focos"])
        if n < MIN_POR_COMBO: errs.append(f"cobertura {a}×{f} = {n}")
        row += str(n).ljust(12)
    print(row)
print("\nPor nivel:", dict(Counter(e["nivel"] for e in ex)))
print("Por bloque:", dict(Counter(e["bloque"] for e in ex)))
print("Por patrón:", dict(Counter(e["patron"] for e in ex)))
print("Motivos alternativa:", dict(Counter(a["motivo"] for e in ex for a in e["alternativas"])))
print(f"\nAdvertencias ({len(warns)}):"); [print(" -", w) for w in warns]
print(f"\nErrores ({len(errs)}):"); [print(" -", x) for x in errs]
sys.exit(1 if errs else 0)

