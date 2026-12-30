"""CONTROL DEL TRACKER "Camino a LA 2028" (data/tracker-la28.json): lo leen la web y el panel.
Uso:  python3 -m bots.tracker.main                 -> revisa el que está
      python3 -m bots.tracker.main nuevo.json      -> revisa el nuevo y, SOLO si está bien, lo guarda en lugar del anterior
Los Juegos Paralímpicos van en otro archivo, data/tracker-la28-paralimpicos.json. Se controla igual: el nombre del archivo tiene que decir "paralimpicos"
(python3 -m bots.tracker.main data/tracker-la28-paralimpicos.json lo revisa; uno de otra carpeta lo guarda ahí). Suma "cl", "clases" y "juego".
Si algo falla sale con error y no guarda nada. Los AVISOS no frenan: hay que contarlos en el resumen."""
import json
import re
import sys
import unicodedata
from datetime import date
from pathlib import Path

from . import marcas

DATA = Path(__file__).resolve().parents[2] / "data"
DESTINO = DATA / "tracker-la28.json"
DESTINO_PARA = DATA / "tracker-la28-paralimpicos.json"
# séptimo dato de cada torneo: qué da de cara a LA 2028 (el panel y la web muestran el cartel que corresponde)
TIPOS = {"clasifica", "puntos", "ranking", "tabla", "preolimpico", "camino"}


def llano(t):
    t = unicodedata.normalize("NFD", str(t).lower())
    return " ".join("".join(c for c in t if unicodedata.category(c) != "Mn").split())


def es_fecha(t):
    try:
        return isinstance(t, str) and len(t) == 10 and bool(date.fromisoformat(t))
    except ValueError:
        return False


def es_link(x):
    return isinstance(x, list) and len(x) == 2 and all(isinstance(i, str) and i.strip() for i in x) and x[1].startswith("https://")


def revisar(d, para=False):
    """Lista de errores (vacía = se puede guardar)."""
    mal = []
    if not isinstance(d, dict):
        return ["El archivo no es un objeto JSON"]
    if not es_fecha(d.get("actualizado")):
        mal.append("'actualizado' tiene que ser AAAA-MM-DD")
    for k, tipo in (("deportes", list), ("filas", list), ("torneos", list), ("caminos", dict)):
        if not isinstance(d.get(k), tipo) or (k in ("deportes", "filas") and not d[k]):
            mal.append(f"falta '{k}' o está vacío o mal")
    if mal:
        return mal
    ids = []
    for i, x in enumerate(d["deportes"]):
        if not isinstance(x, dict):
            mal.append(f"deporte {i}: no es un objeto")
            continue
        n = f"deporte '{x.get('nombre', i)}'"
        mal += [f"{n}: falta '{k}'" for k in ("id", "nombre", "regla", "criterio") if not (isinstance(x.get(k), str) and x[k].strip())]
        mal += [f"{n}: '{k}' tiene que ser [texto, link https]" for k in ("fuente", "reglas") if not es_link(x.get(k))]
        if "resto" in x and not isinstance(x["resto"], str):
            mal.append(f"{n}: 'resto' tiene que ser texto")
        if not para and ("clases" in x or "juego" in x):
            mal.append(f"{n}: 'clases' y 'juego' son solo del archivo paralímpico")
        if "clases" in x and not (isinstance(x["clases"], list) and x["clases"] and all(isinstance(c, list) and len(c) == 2 and all(isinstance(t, str) and t.strip() for t in c) for c in x["clases"])):
            mal.append(f"{n}: 'clases' tiene que ser una lista de [título, explicación]")
        if "juego" in x and (type(x["juego"]) is not int or x["juego"] != 1):
            mal.append(f"{n}: 'juego' va solo en deportes de equipo y vale 1")
        ids.append(x.get("id"))
    if len(set(ids)) != len(ids):
        mal.append("hay deportes con el mismo 'id'")
    for c, v in d["caminos"].items():
        if not (isinstance(v, list) and v and all(isinstance(t, str) for t in v)):
            mal.append(f"camino '{c}': tiene que ser una lista de textos")
    vistas = set()
    for i, f in enumerate(d["filas"]):
        if not isinstance(f, dict):
            mal.append(f"fila {i}: no es un objeto")
            continue
        n = f"fila '{f.get('q', i)}' ({f.get('d')})"
        mal += [f"{n}: falta '{k}' o no es texto" for k in ("d", "q", "p", "c", "pu") if not (isinstance(f.get(k), str) and f[k].strip())]
        if f.get("d") not in ids:
            mal.append(f"{n}: el deporte no está en 'deportes'")
        if type(f.get("e")) is not int or not 0 <= f["e"] <= 3:
            mal.append(f"{n}: 'e' tiene que ser 0, 1, 2 o 3")
        k = f.get("k")
        if k is not None and not (isinstance(k, str) and k in d["caminos"]) and not (isinstance(k, list) and all(isinstance(t, str) for t in k)):
            mal.append(f"{n}: 'k' tiene que ser una lista de textos o una clave de 'caminos'")
        mal += [f"{n}: '{x}' tiene que ser texto" for x in ("n", "pl") if x in f and not isinstance(f[x], str)]
        mal += [f"{n}: '{x}' tiene que ser número" for x in ("pts", "corte") if x in f and (isinstance(f[x], bool) or not isinstance(f[x], (int, float)))]
        if "f" in f and not es_link(f["f"]):
            mal.append(f"{n}: 'f' tiene que ser [texto, link https]")
        if "fe" in f and not es_fecha(f["fe"]):
            mal.append(f"{n}: 'fe' tiene que ser AAAA-MM-DD")
        if "m" in f:
            mal += [f"{n}: {x}" for x in marcas.revisar(f, es_fecha)]
            if "pts" in f or "corte" in f:
                mal.append(f"{n}: con 'm' no van 'pts' ni 'corte'")
        if "cl" in f and not para:
            mal.append(f"{n}: 'cl' es solo del archivo paralímpico")
        elif "cl" in f and not (isinstance(f["cl"], str) and f["cl"].strip()):
            mal.append(f"{n}: 'cl' tiene que ser texto; si la clase no está confirmada, no se pone")
        clave = (f.get("d"), llano(f.get("q")), llano(f.get("p")), llano(f.get("cl", "")))  # misma prueba en otra clase: no es repetida
        if clave in vistas:
            mal.append(f"{n}: está repetida")
        vistas.add(clave)
        if para and f.get("e") == 0 and not (es_fecha(f.get("fe")) and es_link(f.get("f"))):
            mal.append(f"{n}: para 'e': 0 van 'fe' y 'f' con la fuente oficial")
    if para:
        veces = {}
        for f in d["filas"]:
            if isinstance(f, dict):
                veces[(f.get("d"), f.get("q"))] = veces.get((f.get("d"), f.get("q")), 0) + 1
        mal += [f"fila '{q}' ({dep}): tiene {v} pruebas y el máximo es 3 por persona" for (dep, q), v in veces.items() if v > 3 and q != "Argentina"]
    vistos = set()
    for i, t in enumerate(d["torneos"]):
        n = f"torneo '{t[1] if isinstance(t, list) and len(t) > 1 else i}'"
        if not isinstance(t, list) or len(t) != 7 or not all(isinstance(x, str) for x in t):
            mal.append(f"{n}: tiene que ser [deporte, nombre, desde, hasta, detalle, 'agenda' o '', qué da]")
            continue
        if t[0] not in ids:
            mal.append(f"{n}: el deporte no está en 'deportes'")
        if not (es_fecha(t[2]) and es_fecha(t[3]) and t[2] <= t[3]):
            mal.append(f"{n}: fechas mal")
        if not t[1].strip() or not t[4].strip():
            mal.append(f"{n}: falta el nombre o el detalle")
        if t[5] not in ("agenda", ""):
            mal.append(f"{n}: el sexto dato es 'agenda' o vacío")
        if t[6] not in TIPOS:
            mal.append(f"{n}: el séptimo dato tiene que ser uno de {sorted(TIPOS)}")
        if (t[0], llano(t[1]), t[2]) in vistos:
            mal.append(f"{n}: está repetido")
        vistos.add((t[0], llano(t[1]), t[2]))
    return mal


def una_letra(a, b):
    """True si se diferencian en una sola letra (cambiada, de más o de menos)."""
    if a == b or abs(len(a) - len(b)) > 1:
        return False
    if len(a) == len(b):
        return sum(x != y for x, y in zip(a, b)) == 1
    a, b = sorted((a, b), key=len)
    return any(b[:i] + b[i + 1:] == a for i in range(len(b)))


def avisos(d, viejo, clasif, para=False):
    out = []
    nombres = {x["id"]: x["nombre"] for x in d["deportes"]}
    antes = {(f["d"], llano(f["q"])) for f in (viejo or {}).get("filas", []) if f["e"] == 0}
    quitados = set(clasif.get("quitados", []))
    lista = [c for c in clasif.get("del_doc", []) + clasif.get("a_mano", []) if c.get("id") not in quitados and not c.get("falta") and ("paral" in llano(c.get("juegos"))) == para]
    en_lista = {llano(c.get("quien")) for c in lista}
    en_tracker = {llano(f["q"]) for f in d["filas"] if f["e"] == 0}
    for f in d["filas"]:
        if f["e"] == 0:
            if viejo and (f["d"], llano(f["q"])) not in antes:
                out.append(f"CLASIFICADO NUEVO: {f['q']} ({nombres[f['d']]}, {f['p']})")
            if llano(f["q"]) not in en_lista:
                out.append(f"{f['q']} está clasificado en el tracker y no en data/clasificados.json")
            if "m" in f and f["m"]["falta"]:
                out.append(f"{f['q']} ({f['p']}) figura clasificado y todavía le falta para la marca mínima: revisar")
            if "fe" not in f:
                out.append(f"{f['q']}: falta 'fe' (fecha en que clasificó)")
    for q in sorted({c.get("quien", "") for c in lista}):
        if llano(q) not in en_tracker:
            out.append(f"{q} está en data/clasificados.json y no figura clasificado en el tracker")
    # nombres casi iguales en el mismo deporte: se confirma con Martín, no se corrige solo
    dep = lambda t: llano(t).replace(" sobre cesped", "")
    todos = [(dep(nombres[f["d"]]), f["q"]) for f in d["filas"]] + [(dep(nombres.get(f["d"], f["d"])), f["q"]) for f in (viejo or {}).get("filas", [])] \
        + [(dep(c.get("deporte")), c.get("quien", "")) for c in lista]
    vistos = set()
    for i, (da, a) in enumerate(todos):
        for db, b in todos[i + 1:]:
            par = tuple(sorted((a, b)))
            if da == db and par not in vistos and una_letra(llano(a), llano(b)):
                vistos.add(par)
                out.append(f"NOMBRES CASI IGUALES en {da}: '{a}' y '{b}'. Confirmar con Martín.")
    return out


def leer(ruta):
    try:
        return json.loads(Path(ruta).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None


def main():
    origen = Path(sys.argv[1]) if len(sys.argv) > 1 else DESTINO
    para = "paralimpic" in llano(origen.name)
    destino = DESTINO_PARA if para else DESTINO
    try:
        d = leer(origen)
    except ValueError as e:
        d, mal = None, [f"no es JSON válido: {e}"]
    else:
        mal = revisar(d, para) if d is not None else ["no existe el archivo"]
    if mal:
        print("❌ NO SE GUARDA. Queda el anterior.\n- " + "\n- ".join(mal))
        sys.exit(1)
    viejo = leer(destino) if origen.resolve() != destino.resolve() else None
    for a in avisos(d, viejo, leer(DATA / "clasificados.json") or {}, para):
        print("AVISO:", a)
    if origen.resolve() != destino.resolve():
        destino.write_text(json.dumps(d, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"✅ Tracker{" paralímpico" if para else ""} bien: {len(d['deportes'])} deportes, {len(d['filas'])} filas, {len(d['torneos'])} torneos" + (" (guardado)" if origen.resolve() != destino.resolve() else ""))


if __name__ == "__main__":
    main()
