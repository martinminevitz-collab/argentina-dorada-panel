"""RANKING OLÍMPICO DE JUDO (IJF), sin IA: lee los datos que usa la propia página de la federación y guarda solo a los argentinos
y el corte de cada categoría en data/ijf-ranking.json. Si algo falla, queda lo anterior de esa rama."""
import json
import time
from datetime import datetime, timezone

from ..comun import guardar, red
from .cambios import comparar, juntar

URL = "https://ijf.org/api/v2/Rankings?PerPage=1000&Type=olympic&Gender={g}&Page={p}"
DIRECTOS = 17  # entran los 17 mejores de cada categoría, uno por país
MAS = {"+100": "Más de 100 kg", "+78": "Más de 78 kg"}


def bajar(genero):
    filas = []
    for p in range(1, 9):
        r = json.loads(red.bajar(URL.format(g=genero, p=p)) or "{}").get("ranking") or {}
        if not r.get("list"):
            raise ValueError(f"página {p} vacía: no respondió o cambió el formato")
        filas += r["list"]
        if not r.get("hasMore"):
            return filas
        time.sleep(3)
    raise ValueError("demasiadas páginas")


def corte(filas):
    """Puntos del último que entra directo: el 17.º contando uno solo por país."""
    paises, n = set(), 0
    for f in sorted(filas, key=lambda f: f["place"]):
        pais = f["federation"]["country"]["short"]
        if pais in paises:
            continue
        paises.add(pais)
        n += 1
        if n == DIRECTOS:
            return f["totalPoints"]
    return None


def main():
    ruta = guardar.DATA / "ijf-ranking.json"
    viejo = guardar.leer(ruta, {})
    hoy = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    cats, nuevos, fallas = dict(viejo.get("categorias", {})), [], []
    for g, rama in (("m", "varones"), ("f", "mujeres")):
        try:
            filas = bajar(g)
            por = {}
            for f in filas:
                por.setdefault(f["weightCategory"]["name"], []).append(f)
            if len(por) != 7:
                raise ValueError(f"{len(por)} categorías en vez de 7")
            for peso, lista in por.items():
                nombre = MAS.get(peso, f"Hasta {peso[1:]} kg")
                arg = sorted(({"nombre": f"{f['judoka']['givenName']} {f['judoka']['familyName'].title()}", "puesto": f["place"], "puntos": f["totalPoints"],
                               "lugar": ((f.get("ogq") or {}).get("status") or {}).get("short") or ""}
                              for f in lista if f["federation"]["country"]["short"] == "ARG"), key=lambda a: a["puesto"])
                nuevos += comparar(f"judo, {nombre.lower()}", cats.get(peso, {}).get("argentinos", []), arg, hoy)
                cats[peso] = {"categoria": nombre, "rama": rama, "leido": hoy, "corte": corte(lista), "argentinos": arg}
        except Exception as e:  # queda lo anterior, con su fecha vieja
            fallas.append(f"{rama}: {e}")
        time.sleep(3)
    if len(fallas) == 2:
        print("⚠️ No se pudo leer el ranking de judo:", fallas)
        raise SystemExit(1)
    # el lugar por América es uno solo para todo el país: si cambia de manos, es noticia
    dueño = lambda cs: next((a["nombre"] for c in cs.values() for a in c["argentinos"] if a["lugar"] == "continental quota"), "")
    a, b = dueño(viejo.get("categorias", {})), dueño(cats)
    if a and b and a != b and not fallas:
        nuevos.append({"fecha": hoy, "prueba": "judo, lugar por América", "tipo": "paso", "quien": b, "a_quien": a, "texto": f"{b} le sacó a {a} el lugar por América rumbo a Los Ángeles 2028."})
    guardar.escribir(ruta, {"_nota": "Argentinos en el ranking olímpico de judo (IJF). Lo escribe un bot los martes; lo usa la tarea semanal del tracker. 'corte' = puntos del último que entra directo (17, uno por país). "
                                     "'lugar': 'directly' = entra directo, 'continental quota' = lugar por América. 'cambios' = quién pasó a quién (últimos 60 días).",
                            "fuente": "https://ijf.org/world-ranking/olympic", "cambios": juntar(viejo.get("cambios", []), nuevos, hoy), "categorias": cats})
    print(f"✅ Judo: {sum(len(c['argentinos']) for c in cats.values())} argentinos en {len(cats)} categorías, {len(nuevos)} cambios" + (f". Falló {fallas}" if fallas else ""))


if __name__ == "__main__":
    main()
