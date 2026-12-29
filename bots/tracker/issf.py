"""RANKING OLÍMPICO DE TIRO (ISSF), sin IA: baja las 12 pruebas y guarda solo a los argentinos en data/issf-ranking.json.
La tarea semanal del tracker lee ese archivo en vez de abrir 12 páginas. Si una prueba falla, queda lo anterior de esa prueba."""
import re
import time
from datetime import datetime, timezone

from ..comun import guardar, red
from .cambios import comparar, juntar

URL = "https://www.issf-sports.org/competitions/olympic-qualification-data/qualification-ranking?event="
PRUEBAS = {"ARM": "Rifle de aire 10 m, varones", "R3PM": "Rifle 3 posiciones, varones", "ARW": "Rifle de aire 10 m, mujeres", "R3PW": "Rifle 3 posiciones, mujeres",
           "APM": "Pistola de aire 10 m, varones", "RFPM": "Pistola tiro rápido 25 m, varones", "APW": "Pistola de aire 10 m, mujeres", "SPW": "Pistola 25 m, mujeres",
           "TRM": "Fosa olímpica, varones", "SKM": "Skeet, varones", "TRW": "Fosa olímpica, mujeres", "SKW": "Skeet, mujeres"}
FILA = re.compile(r"#(\d+)</td><td[^>]*>([\d.]+)</td><td[^>]*>\s*<a href=\"/athletes/([^\"]+)\"[^>]*>([^<]+)</a>.*?nat=([A-Z]{3})", re.S)


def leer_filas(html):
    html = html.replace("<!-- -->", "")
    return [{"puesto": int(m[1]), "puntos": float(m[2]), "id": m[3], "nombre": m[4].strip(), "pais": m[5]}
            for tr in re.findall(r"<tr.*?</tr>", html, re.S) if (m := FILA.search(tr))]


def main():
    ruta = guardar.DATA / "issf-ranking.json"
    todo = guardar.leer(ruta, {})
    viejo = todo.get("pruebas", {})
    hoy = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    pruebas, fallas, nuevos = {}, [], []
    for cod, nombre in PRUEBAS.items():
        try:
            filas = leer_filas(red.bajar(URL + cod) or "")
            if len(filas) < 10:
                raise ValueError(f"solo {len(filas)} filas: cambió la página")
            arg = [{k: v for k, v in f.items() if k not in ("pais", "id")} for f in filas if f["pais"] == "ARG"]
            nuevos += comparar(f"tiro, {nombre[0].lower() + nombre[1:]}", viejo.get(cod, {}).get("argentinos", []), arg, hoy)
            pruebas[cod] = {"prueba": nombre, "leido": hoy, "en_lista": len(filas), "argentinos": arg}
        except Exception as e:  # queda lo anterior, con su fecha vieja
            fallas.append(f"{cod}: {e}")
            if cod in viejo:
                pruebas[cod] = viejo[cod]
        time.sleep(2)
    if len(fallas) == len(PRUEBAS):
        print("⚠️ No se pudo leer ninguna prueba:", fallas[0])
        return
    guardar.escribir(ruta, {"_nota": "Argentinos en el ranking olímpico de tiro (ISSF). Lo escribe un bot los lunes; lo usa la tarea semanal del tracker. Los 3 primeros de cada prueba salen aparte en la web y no se leen. 'cambios' = quién pasó a quién (últimos 60 días).",
                            "fuente": URL.split("?")[0], "cambios": juntar(todo.get("cambios", []), nuevos, hoy), "pruebas": pruebas})
    print(f"✅ Tiro: {sum(len(p['argentinos']) for p in pruebas.values())} lugares de argentinos en {len(pruebas)} pruebas" + (f". Fallaron: {fallas}" if fallas else ""))


if __name__ == "__main__":
    main()
