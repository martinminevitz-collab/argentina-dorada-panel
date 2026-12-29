"""MARCAS MÍNIMAS del tracker (dato "m" de cada fila): lee tiempos y distancias, calcula cuánto falta y controla el período.
Uso:  python3 -m bots.tracker.marcas "2:10:26" "2:05:00"   -> 5 min 26 s"""
import re
import sys
import unicodedata

# desde y hasta cuándo valen las marcas, según los reglamentos del COI (primera regla que coincide con la prueba)
PERIODOS = {
    "atletismo": [(r"marat", "2026-11-01", "2028-04-30"), (r"10\.?000|decatl|heptatl|combinad|marcha|posta|4 ?x", "2026-12-19", "2028-06-18"), (r"", "2027-06-19", "2028-06-18")],
    "natacion": [(r"", "2027-03-01", "2028-06-18")],
}


def llano(t):
    return "".join(c for c in unicodedata.normalize("NFD", str(t).lower()) if unicodedata.category(c) != "Mn")


def leer(t):
    """(tipo, valor en enteros): tiempos en centésimas, distancias en centímetros, puntos. None si no se entiende."""
    t = t.strip()
    if m := re.fullmatch(r"(\d{1,3}),(\d\d) m", t):
        return "metros", int(m[1]) * 100 + int(m[2])
    if m := re.fullmatch(r"(\d{1,2}\.\d{3}|\d{3,4}) puntos", t):
        return "puntos", int(m[1].replace(".", ""))
    if m := re.fullmatch(r"(\d{1,2}):([0-5]\d):([0-5]\d)", t):  # 2:05:00 = horas
        return "tiempo", (int(m[1]) * 3600 + int(m[2]) * 60 + int(m[3])) * 100
    if m := re.fullmatch(r"(?:(\d{1,2}):)?(\d{1,2}),(\d\d)", t):  # 9:06,00 o 48,00
        if m[1] is None or int(m[2]) < 60:
            return "tiempo", (int(m[1] or 0) * 60 + int(m[2])) * 100 + int(m[3])
    return None


def falta(mejor, minima):
    """Lo que falta, con su unidad; vacío si ya la cumplió. En tiempos, menos es mejor; en metros y puntos, más es mejor."""
    a, b = leer(mejor), leer(minima)
    if not a or not b or a[0] != b[0]:
        raise ValueError(f"no se pueden comparar '{mejor}' y '{minima}'")
    d = a[1] - b[1] if a[0] == "tiempo" else b[1] - a[1]
    if d <= 0:
        return ""
    if a[0] == "puntos":
        return f"{d} punto" + ("s" if d != 1 else "")
    if a[0] == "metros":
        return f"{d} cm" if d < 100 else f"{d // 100},{d % 100:02d} m"
    enteros = "," not in mejor and "," not in minima
    s = f"{d % 6000 // 100}" if enteros else f"{d % 6000 // 100},{d % 100:02d}"
    h, mi = d // 360000, d % 360000 // 6000
    return " ".join(x for x in (f"{h} h" if h else "", f"{mi} min" if mi else "", f"{s} s" if not (enteros and s == "0" and (h or mi)) else "") if x)


def periodo(deporte, prueba):
    for patron, desde, hasta in PERIODOS.get(deporte, []):
        if re.search(patron, llano(prueba)):
            return desde, hasta
    return None


def revisar(fila, es_fecha):
    m = fila["m"]
    claves = ("mejor", "fecha", "lugar", "minima", "falta")
    if not isinstance(m, dict) or set(m) != set(claves) or not all(isinstance(m[k], str) for k in claves):
        return ["'m' tiene que tener mejor, fecha, lugar, minima y falta, todos textos"]
    if not leer(m["minima"]):
        return [f"marca mínima mal escrita: '{m['minima']}' (ej. 4:06,27 / 2:05:00 / 78,50 m)"]
    if not m["mejor"]:
        return ["sin 'mejor', también van vacíos 'fecha', 'lugar' y 'falta'"] if m["fecha"] or m["lugar"] or m["falta"] else []
    mal = []
    if not es_fecha(m["fecha"]) or not m["lugar"].strip():
        mal.append("si hay 'mejor', van también 'fecha' (AAAA-MM-DD) y 'lugar'")
    elif p := periodo(fila["d"], fila["p"]):
        if not p[0] <= m["fecha"] <= p[1]:
            mal.append(f"la marca es del {m['fecha']} y en esa prueba valen del {p[0]} al {p[1]}: va en 'n', no en 'm'")
    else:
        mal.append("no está cargado el período de clasificación de ese deporte (PERIODOS en bots/tracker/marcas.py)")
    try:
        bien = falta(m["mejor"], m["minima"])
        if bien != m["falta"]:
            mal.append(f"'falta' dice '{m['falta']}' y tiene que decir '{bien}'")
    except ValueError as e:
        mal.append(str(e))
    return mal


if __name__ == "__main__":
    print(falta(sys.argv[1], sys.argv[2]) or "Ya la cumplió")
