"""Quién pasó a quién entre los argentinos de una misma prueba o categoría (tiro y judo). Es material para una nota o una historia."""
from datetime import date, timedelta

DIAS = 60  # lo que se guarda


def ord_(n):
    return f"{n}.º"


def comparar(prueba, antes, ahora, hoy):
    """antes / ahora: listas de {nombre, puesto, puntos} de los argentinos de esa prueba."""
    va, vn = {a["nombre"]: a for a in antes}, {a["nombre"]: a for a in ahora}
    out = []
    pts = lambda x: f"{x['puntos']:g}".replace(".", ",")
    for x in ahora:
        a = va.get(x["nombre"])
        if not a:
            continue
        for y in ahora:
            b = va.get(y["nombre"])
            if not b or x is y or not x["puesto"] < y["puesto"] or a["puesto"] < b["puesto"]:
                continue
            como = "se despegó de" if a["puesto"] == b["puesto"] else "pasó a"
            out.append({"fecha": hoy, "prueba": prueba, "tipo": "paso", "quien": x["nombre"], "a_quien": y["nombre"],
                        "texto": f"{x['nombre']} {como} {y['nombre']} en {prueba}: {ord_(x['puesto'])} con {pts(x)} puntos contra {ord_(y['puesto'])} con {pts(y)}."})
    if antes:  # la primera vez no hay con qué comparar
        out += [{"fecha": hoy, "prueba": prueba, "tipo": "nuevo", "quien": n, "texto": f"{n} entró al ranking en {prueba}: {ord_(x['puesto'])} con {pts(x)} puntos."} for n, x in vn.items() if n not in va]
    return out


def juntar(viejos, nuevos, hoy):
    desde = (date.fromisoformat(hoy) - timedelta(days=DIAS)).isoformat()
    vistos, out = set(), []
    for c in nuevos + viejos:
        k = (c["fecha"], c["texto"])
        if c["fecha"] >= desde and k not in vistos:
            vistos.add(k)
            out.append(c)
    return out
