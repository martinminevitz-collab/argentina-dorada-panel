"""RANKINGS DE TRIATLÓN (World Triathlon, olímpico) Y TIRO CON ARCO (World Archery, mundial), sin IA: guarda solo a los argentinos en
data/triatlon-ranking.json y data/arco-ranking.json. Si una lista falla, queda lo anterior de esa lista."""
import io
import json
import sys
import time
from datetime import datetime, timezone

import requests

from ..comun import guardar, red
from .cambios import comparar, juntar

HOY = datetime.now(timezone.utc).strftime("%Y-%m-%d")
TRI = "https://triathlon.org/api/rankings/{}/export"  # la planilla que ofrece la propia página ("Export")
TRI_LISTAS = {"11": "Individual masculino", "12": "Individual femenino", "64": "Posta mixta"}
ARCO = "https://api.worldarchery.org/v3/WORLDRANKINGS/?CatCode={cat}&Date={hoy}&Detailed=0&RBP=500&SortBy=RANKING&Team={team}"
ARCO_LISTAS = {"RM": ("Recurvo masculino", -1), "RW": ("Recurvo femenino", -1), "CX": ("Compuesto mixto (países)", 1)}


def leer_triatlon(cod):
    import openpyxl
    r = requests.get(TRI.format(cod), headers=red.HEADERS, timeout=40)
    r.raise_for_status()
    filas = [list(f) for f in openpyxl.load_workbook(io.BytesIO(r.content), read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True)]
    for i, f in enumerate(filas[:15]):  # la fila de títulos
        t = [str(x or "").strip().lower() for x in f]
        rk = next((j for j, x in enumerate(t) if x in ("rank", "position", "pos", "#")), None)
        pais = next((j for j, x in enumerate(t) if x in ("noc", "country", "nation", "nf", "country code") or "noc" in x), None)
        pts = next((j for j, x in enumerate(t) if "total" in x and "point" in x), None) or next((j for j, x in enumerate(t) if "point" in x or x == "total"), None)
        if None not in (rk, pais, pts):
            nom = [j for j, x in enumerate(t) if "name" in x and "country" not in x] or [pais]
            break
    else:
        raise ValueError(f"no encontré los títulos: {filas[:6]}")
    out = [{"puesto": int(f[rk]), "puntos": float(str(f[pts]).replace(",", "")), "pais": str(f[pais]), "nombre": " ".join(str(f[j]) for j in nom[:2] if f[j]).strip()}
           for f in filas[i + 1:] if f[rk] not in (None, "") and str(f[rk]).strip().isdigit() and f[pts] not in (None, "")]
    return out


def leer_arco(cod):
    d = json.loads(red.bajar(ARCO.format(cat=cod, hoy=HOY, team=ARCO_LISTAS[cod][1]), espera=5) or "{}")
    items = d.get("items") if isinstance(d, dict) else d
    out = []
    for x in items or []:
        a = x.get("Athlete") or {}
        pais = a.get("NOC") or x.get("NOC") or (x.get("Country") or {}).get("NOC") if not isinstance(x.get("Country"), str) else x["Country"]
        out.append({"puesto": int(x["Rnk"]), "puntos": float(x["Points"]), "pais": str(pais), "nombre": f"{a.get('GName', '')} {str(a.get('FName', '')).title()}".strip() or str(pais)})
    if out and not any(f["pais"] not in ("None", "") for f in out):
        raise ValueError(f"no encontré el país: {json.dumps(items[0])[:400]}")
    return out


def correr(archivo, deporte, listas, leer, minimo, nota, fuente):
    ruta = guardar.DATA / archivo
    viejo = guardar.leer(ruta, {})
    pruebas, nuevos, fallas = dict(viejo.get("pruebas", {})), [], []
    for cod, nombre in listas.items():
        if pruebas.get(cod, {}).get("leido") == HOY:
            continue
        try:
            filas = leer(cod)
            if len(filas) < minimo:
                raise ValueError(f"solo {len(filas)} filas: cambió la página")
            arg = [{k: v for k, v in f.items() if k != "pais"} for f in filas if f["pais"].strip().upper() in ("ARG", "ARGENTINA")]
            nuevos += comparar(f"{deporte}, {nombre.lower()}", pruebas.get(cod, {}).get("argentinos", []), arg, HOY)
            pruebas[cod] = {"prueba": nombre, "leido": HOY, "en_lista": len(filas), "argentinos": arg}
        except Exception as e:
            fallas.append(f"{cod}: {type(e).__name__} {str(e)[:700]}")
        time.sleep(3)
    if pruebas:
        guardar.escribir(ruta, {"_nota": nota, "fuente": fuente, "cambios": juntar(viejo.get("cambios", []), nuevos, HOY), "pruebas": pruebas})
    print(f"✅ {deporte}: {sum(len(p['argentinos']) for p in pruebas.values())} lugares de argentinos en {len(pruebas)} listas" + (f" ⚠️ Fallaron: {fallas}" if fallas else ""))


def main():
    correr("triatlon-ranking.json", "triatlón", TRI_LISTAS, leer_triatlon, 10,
           "Argentinos en el ranking olímpico de triatlón (World Triathlon). Lo escribe un bot los martes; lo usa la tarea semanal del tracker.", "https://triathlon.org/world-rankings/olympic")
    correr("arco-ranking.json", "tiro con arco", {k: v[0] for k, v in ARCO_LISTAS.items()}, leer_arco, 10,
           "Argentinos en el ranking mundial de tiro con arco (World Archery). Lo escribe un bot los martes; lo usa la tarea semanal del tracker.", "https://www.worldarchery.sport/world-ranking")


if __name__ == "__main__":
    main()
