#!/usr/bin/env python3
"""Genera src/motor/__fixtures__/simular.json con la salida de simular.py (referencia de las reglas)
para comparar el motor TypeScript. Uso: python3 tools/fixture_simular.py

Incluye las 13 plantillas (v1 y v2 con regionPasoB), los 4 atajos y los kits del simulador
(reglas v2 §12) y casos con foco secundario (criterio 4b, reglas v2 §4)."""
import json, os, sys, itertools
aqui = os.path.dirname(os.path.abspath(__file__))
raiz = os.path.dirname(aqui)
os.chdir(os.path.join(raiz, "src", "data"))
sys.path.insert(0, aqui)
import simular


KITS = {}


def kit_json(k):
    """Nombre del kit; sus piezas y pesos van una sola vez en "kits"."""
    nombre = k if isinstance(k, str) else next(n for n, v in simular.KITS.items() if v is k)
    piezas, pesos = simular.kit(k)
    KITS[nombre] = {"piezas": sorted(piezas), "pesos": pesos}
    return nombre


casos = [[], [["rodilla", "actual"]], [["hombro", "actual"]], [["lumbar", "pasada"]], [["rodilla", "actual"], ["tobillo", "actual"]]]
out = []
# 1) atajos × lesiones × niveles × foco principal, todas las plantillas
for les, amb, nivel, foco in itertools.product(casos, ["gimnasio", "casa", "sin_equipo", "exterior"], ["basico", "intermedio", "avanzado"], ["fuerza", "potencia"]):
    for pl in simular.P:
        out.append({"plantilla": pl, "kit": kit_json(amb), "nivel": nivel, "focoPrincipal": foco,
                    "lesiones": [{"zona": z, "estado": s} for z, s in les],
                    "ids": simular.llenar(pl, amb, nivel, [tuple(x) for x in les], foco)})
# 2) kits exactos del simulador y foco secundario
for (kn, kv), les, nivel, sec in itertools.product(simular.KITS.items(), casos[:3], ["basico", "avanzado"], [None, "movilidad", "potencia", "resistencia"]):
    for pl in simular.P:
        c = {"plantilla": pl, "kit": kit_json(kv), "nivel": nivel, "focoPrincipal": "fuerza",
             "lesiones": [{"zona": z, "estado": s} for z, s in les],
             "ids": simular.llenar(pl, kv, nivel, [tuple(x) for x in les], "fuerza", foco_sec=sec)}
        if sec: c["focoSecundario"] = sec
        out.append(c)
json.dump({"kits": KITS, "casos": out}, open(os.path.join(raiz, "src", "motor", "__fixtures__", "simular.json"), "w"), ensure_ascii=False)
print(len(out), "casos")
