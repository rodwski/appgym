#!/usr/bin/env python3
"""Genera src/motor/__fixtures__/simular.json con la salida de simular.py (referencia de APP-1)
para comparar el motor TypeScript. Uso: python3 tools/fixture_simular.py"""
import json, os, sys, itertools
aqui = os.path.dirname(os.path.abspath(__file__))
raiz = os.path.dirname(aqui)
os.chdir(os.path.join(raiz, "src", "data"))
sys.path.insert(0, aqui)
import simular
casos = [[], [["rodilla", "actual"]], [["hombro", "actual"]], [["lumbar", "pasada"]], [["rodilla", "actual"], ["tobillo", "actual"]]]
out = []
for les, amb, nivel, foco in itertools.product(casos, ["gimnasio", "casa", "sin_equipo", "exterior"], ["basico", "intermedio", "avanzado"], ["fuerza", "potencia"]):
    for pl in simular.V1:  # plantillas v2 (I1, I2, S1, S2, EMP, TIR) entran cuando el motor TS implemente regionPasoB
        out.append({"plantilla": pl, "ambiente": amb, "nivel": nivel, "focoPrincipal": foco,
                    "lesiones": [{"zona": z, "estado": s} for z, s in les],
                    "ids": simular.llenar(pl, amb, nivel, [tuple(x) for x in les], foco)})
json.dump(out, open(os.path.join(raiz, "src", "motor", "__fixtures__", "simular.json"), "w"), ensure_ascii=False)
print(len(out), "casos")
