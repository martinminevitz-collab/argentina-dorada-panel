"""RANKINGS DE CICLISMO POR PAÍSES (Unión Ciclista Internacional), sin IA: guarda el puesto de Argentina en los rankings que reparten plazas
para LA 2028 y para los Paralímpicos en data/uci-ranking.json, y avisa cuando entra o sale del cupo. Si uno falla, queda lo anterior de ese."""
import re
import time
from datetime import date, datetime, timezone

import requests

from ..comun import guardar, red
from .cambios import juntar

HOY = datetime.now(timezone.utc).strftime("%Y-%m-%d")
WEB = "https://dataride.uci.ch"
RUTA = guardar.DATA / "uci-ranking.json"
AMERICA = set("ARG BRA COL USA CAN MEX CHI PER ECU VEN URU PAR BOL CRC GUA PAN CUB PUR DOM HON ESA NCA TTO JAM BAR BAH GUY SUR ARU HAI ANT LCA VIN GRN BIZ ISV IVB CAY SKN DMA BER".split())
# clave: (nombre, disciplina, cómo se llama la lista en la página, 22 hombres / 23 mujeres, lugares, temporada fija o None, contar solo América, individual)
LISTAS = {
    "ruta-m": ("Ruta masculina", 10, r"^World Ranking$", 22, 45, None, False, False),
    "ruta-f": ("Ruta femenina", 10, r"^World Ranking$", 23, 45, None, False, False),
    "mtb-m": ("Mountain bike masculino", 7, r"Olympic Qualification", 22, 19, None, False, False),
    "mtb-f": ("Mountain bike femenino", 7, r"Olympic Qualification", 23, 19, None, False, False),
    "bmx-m": ("BMX racing masculino", 1, r"Olympic Qualification", 22, 10, None, False, False),
    "bmx-f": ("BMX racing femenino", 1, r"Olympic Qualification", 23, 10, None, False, False),
    "omnium-m": ("Pista, ómnium masculino", 9, r"Olympic Qualification.*Omnium", 22, 13, None, False, False),
    "omnium-f": ("Pista, ómnium femenino", 9, r"Olympic Qualification.*Omnium", 23, 13, None, False, False),
    "madison-m": ("Pista, madison masculino", 9, r"Olympic Qualification.*Madison", 22, 6, None, False, False),
    "madison-f": ("Pista, madison femenino", 9, r"Olympic Qualification.*Madison", 23, 6, None, False, False),
    "velocidad-m": ("Pista, velocidad y keirin masculino", 9, r"Olympic Qualification.*Sprint and Keirin", 22, 14, None, False, True),
    "velocidad-f": ("Pista, velocidad y keirin femenino", 9, r"Olympic Qualification.*Sprint and Keirin", 23, 14, None, False, True),
    # reparte plazas el ranking que cierra el 31/12/2026: siempre esa temporada
    "para-m": ("Paraciclismo hombres", 8, r"Nations.? Ranking", 22, 10, "2026", True, False),
    "para-f": ("Paraciclismo mujeres", 8, r"Nations.? Ranking", 23, 6, "2026", True, False),
}
S = requests.Session()
S.headers.update({**red.HEADERS, "X-Requested-With": "XMLHttpRequest"})


def pedir(camino, datos=None):
    time.sleep(2)  # sin apurar a la página
    r = S.post(WEB + camino, data=datos, timeout=40) if datos else S.get(WEB + camino, timeout=40)
    r.raise_for_status()
    d = r.json()
    return d if isinstance(d, list) else d.get("data", [])


def filtros(**kw):
    out = {"take": 400, "skip": 0, "page": 1, "pageSize": 400, "filter[logic]": "and"}
    for i, (k, v) in enumerate(kw.items()):
        out[f"filter[filters][{i}][field]"], out[f"filter[filters][{i}][value]"] = k, v
    return out


_temporadas, _listas = {}, {}


def leer(disc, patron, cat, anio, individual):
    if disc not in _temporadas:
        _temporadas[disc] = pedir(f"/iframe/GetDisciplineSeasons/?disciplineId={disc}")
    ss = [s for s in _temporadas[disc] if not anio or s["Name"] == anio]
    for s in ss[:2]:  # la más nueva; si recién empieza y no tiene la lista, la anterior
        k = (disc, cat, s["Id"])
        if k not in _listas:
            _listas[k] = pedir("/iframe/RankingsDiscipline/", {"disciplineId": disc, **filtros(RaceTypeId=0, CategoryId=cat, SeasonId=s["Id"])})
        for g in _listas[k]:
            if not re.search(patron, g["GroupName"]):
                continue
            for r in g.get("Rankings") or []:
                if (r["RankingTypeId"] == 1) != individual or r["RankingTypeId"] == 2:
                    continue
                f = pedir("/iframe/ObjectRankings/", {"rankingId": r["Id"], "disciplineId": disc, "rankingTypeId": r["RankingTypeId"],
                          **filtros(RaceTypeId=r["RaceTypeId"], CategoryId=cat, SeasonId=s["Id"], MomentId=r["MomentId"], CountryId=0, IndividualName="", TeamName="")})
                if f:
                    link = (f"{WEB}/iframe/RankingDetails/{r['Id']}?disciplineId={disc}&groupId={r['GroupId']}&momentId={r['MomentId']}&disciplineSeasonId={s['Id']}"
                            f"&rankingTypeId={r['RankingTypeId']}&categoryId={cat}&raceTypeId={r['RaceTypeId']}")
                    return s["Name"], link, f
    raise ValueError("no encontré la lista: cambió la página")


def fecha(f):
    ms = re.search(r"-?\d+", str(f[0].get("ComputationDate") or ""))
    d = datetime.fromtimestamp(int(ms[0]) / 1000, timezone.utc).date() if ms else None
    return d.isoformat() if d and d > date(2020, 1, 1) else ""


def resumen(f, lugares, america, individual):
    """Puesto de Argentina (en su región si corresponde) y cuánto le falta o le sobra respecto del último que entra."""
    if individual:
        arg = [{"nombre": x.get("IndividualFullName") or x.get("FullName", ""), "puesto": x["Rank"], "puntos": x["Points"]} for x in f if (x.get("FlagCode") or "").lower() == "ar"]
        return {"argentinos": arg, "puesto": arg[0]["puesto"] if arg else None, "puntos": arg[0]["puntos"] if arg else None, "en_cupo": bool(arg) and arg[0]["puesto"] <= lugares}
    filas = [{"pais": (x.get("NationName") or "").strip(), "puesto": x["Rank"], "puntos": x["Points"]} for x in f]
    if not any(re.fullmatch(r"[A-Z]{3}", x["pais"]) for x in filas):
        raise ValueError("no encontré los países: cambió la página")
    zona = [x for x in filas if not america or x["pais"] in AMERICA]
    i = next((n for n, x in enumerate(zona) if x["pais"] == "ARG"), None)
    out = {"puesto": zona[i]["puesto"] if i is not None else None, "puntos": zona[i]["puntos"] if i is not None else None}
    if america:
        out["en_america"] = i + 1 if i is not None else None
    lugar = out["en_america"] if america else out["puesto"]
    out["en_cupo"] = lugar is not None and lugar <= lugares
    vecino = zona[lugares:lugares + 1] if out["en_cupo"] else zona[lugares - 1:lugares]  # el primero que queda afuera, o el último que entra
    if vecino and i is not None:
        out["primero_afuera" if out["en_cupo"] else "ultimo_que_entra"] = vecino[0]
        out["diferencia"] = round(abs(out["puntos"] - vecino[0]["puntos"]), 2)
    return out


def cambio(nombre, antes, ahora, lugares):
    """Entró o salió del cupo, o se movió. La primera vez no hay con qué comparar."""
    if not antes or antes.get("puesto") is None and ahora["puesto"] is None:
        return []
    lug = lambda x: x.get("en_america") or x.get("puesto")
    a, b = lug(antes), lug(ahora)
    donde = " de América" if "en_america" in ahora else ""
    pu = lambda n: f"{n}.ª{donde}" if n else "fuera del ranking"
    if antes["en_cupo"] != ahora["en_cupo"]:
        tipo, t = ("entro", f"Argentina ENTRÓ en zona de clasificación en {nombre}") if ahora["en_cupo"] else ("salio", f"Argentina SALIÓ de la zona de clasificación en {nombre}")
    elif a != b:
        tipo, t = "movio", f"Argentina {'subió' if b and (not a or b < a) else 'bajó'} en {nombre}"
    else:
        return []
    return [{"fecha": HOY, "prueba": nombre, "tipo": tipo, "quien": "Argentina", "texto": f"{t}: de {pu(a)} a {pu(b)}. Entran {lugares}."}]


def main():
    viejo = guardar.leer(RUTA, {})
    pruebas, nuevos, fallas = dict(viejo.get("pruebas", {})), [], []
    for clave, (nombre, disc, patron, cat, lugares, anio, america, individual) in LISTAS.items():
        antes = pruebas.get(clave)
        if antes and antes.get("leido") == HOY:
            continue
        try:
            temporada, link, f = leer(disc, patron, cat, anio, individual)
            if len(f) < 10:
                raise ValueError(f"solo {len(f)} filas: cambió la página")
            r = resumen(f, lugares, america, individual)
            nuevos += cambio(nombre, antes, r, lugares)
            pruebas[clave] = {"prueba": nombre, "leido": HOY, "al": fecha(f), "temporada": temporada, "entran": lugares, "en_lista": len(f), "link": link, **r}
        except Exception as e:
            fallas.append(f"{clave}: {type(e).__name__} {str(e)[:300]}")
    if pruebas:
        guardar.escribir(RUTA, {"_nota": "Argentina en los rankings de la UCI que dan plazas para LA 2028 (olímpicos y paralímpicos). Lo escribe un bot los martes; lo usa la tarea semanal del tracker.",
                                "fuente": WEB + "/iframe/rankings/10", "cambios": juntar(viejo.get("cambios", []), nuevos, HOY), "pruebas": pruebas})
    print(f"✅ ciclismo: {len(pruebas)} rankings, Argentina en el cupo en {[p['prueba'] for p in pruebas.values() if p['en_cupo']]}" + (f" ⚠️ Fallaron: {fallas}" if fallas else ""))
    for c in nuevos:
        print("  ", c["texto"])


if __name__ == "__main__":
    main()
