"""RANKING OLÍMPICO DE JUDO (IJF), sin IA: lee los datos que usa la propia página de la federación y guarda solo a los argentinos
y el corte de cada categoría en data/ijf-ranking.json. Si algo falla, queda lo anterior de esa categoría."""
import json
import time
from datetime import datetime, timezone

from ..comun import guardar, red
from .cambios import comparar, juntar

URL = "https://ijf.org/api/v2/Rankings?PerPage=250&Type=olympic&Gender={g}&IdWeight={w}&Page={p}"
DIRECTOS = 17  # entran los 17 mejores de cada categoría, uno por país
MAS = {"+100": "Más de 100 kg", "+78": "Más de 78 kg"}


# de a una categoría: pedir las 7 juntas (miles de filas) a veces les da error 502. El número es el "IdWeight" de la IJF
PESOS = {"m": ["-60", "-66", "-73", "-81", "-90", "-100", "+100"], "f": ["-48", "-52", "-57", "-63", "-70", "-78", "+78"]}


def bajar(genero, w, peso):
    filas = []
    for p in range(1, 9):
        r = json.loads(red.bajar(URL.format(g=genero, w=w, p=p), intentos=2, espera=5) or "{}").get("ranking") or {}
        if not r.get("list"):
            raise ValueError(f"página {p} vacía: no respondió o cambió el formato")
        filas += r["list"]
        if any(f["weightCategory"]["name"] != peso for f in r["list"]):
            raise ValueError("vinieron datos de otra categoría")
        if not r.get("hasMore"):
            return filas
        time.sleep(1.5)
    raise ValueError("demasiadas páginas")


def corte(filas):
    """Puntos del último que entra directo, según el orden que marca la propia IJF (uno por país, sin contar a Estados Unidos, que entra por ser local)."""
    return next((f["totalPoints"] for f in filas if (f.get("ogq") or {}).get("place") == DIRECTOS), None)


def main():
    ruta = guardar.DATA / "ijf-ranking.json"
    viejo = guardar.leer(ruta, {})
    hoy = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    cats, nuevos = dict(viejo.get("categorias", {})), []
    # la página a veces se satura (error 502): lo que falla se vuelve a pedir más tarde, y lo ya leído hoy no se repite
    faltan = [(g, rama, i + (1 if g == "m" else 8), peso) for g, rama in (("m", "varones"), ("f", "mujeres")) for i, peso in enumerate(PESOS[g])
              if cats.get(peso, {}).get("leido") != hoy]
    if not faltan:
        print("✅ Judo: ya estaba todo leído hoy")
        return
    pedidas, fallas = len(faltan), []
    for vuelta in range(3):
        fallas, quedan = [], []
        for g, rama, w, peso in faltan:
            try:
                lista = bajar(g, w, peso)
                nombre = MAS.get(peso, f"Hasta {peso[1:]} kg")
                arg = sorted(({"nombre": f"{f['judoka']['givenName']} {f['judoka']['familyName'].title()}", "puesto": f["place"], "puntos": f["totalPoints"],
                               "lugar": ((f.get("ogq") or {}).get("status") or {}).get("short") or ""}
                              for f in lista if f["federation"]["country"]["short"] == "ARG"), key=lambda a: a["puesto"])
                nuevos += comparar(f"judo, {nombre.lower()}", cats.get(peso, {}).get("argentinos", []), arg, hoy)
                cats[peso] = {"categoria": nombre, "rama": rama, "leido": hoy, "corte": corte(lista), "argentinos": arg}
            except Exception as e:  # queda lo anterior, con su fecha vieja
                fallas.append(f"{peso}: {e}")
                quedan.append((g, rama, w, peso))
            time.sleep(3)
        faltan = quedan
        if not faltan:
            break
        if vuelta < 2:
            time.sleep(90)
    if len(fallas) == pedidas:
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
