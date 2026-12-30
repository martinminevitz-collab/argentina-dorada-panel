"""EVENTOS CARGADOS A MANO – Argentina Dorada
Los compañeros cargan eventos desde el panel ("+ Crear evento"); quedan en la base compartida (Supabase).
Este bot los baja y guarda data/eventos-manuales.json con los que todavía NO están en el Doc.
El agente de Claude lee ese archivo, los pasa al Doc (con una línea "Ref panel: xxxxxxxx") y los sigue.
Sin IA, cero tokens. Corre cada hora junto al lector del Doc.

Usa la clave publishable (la misma del panel) y una función de la base que solo devuelve los eventos,
sin los mails de quién los cargó.

Para probarlo:  python -m bots.eventos_manuales.main
"""
import json
from datetime import datetime, timezone
import re
import urllib.request

from bots.comun import guardar

REF = 8  # cuántas letras del id usa el agente como referencia


def config_base():
    js = (guardar.RAIZ / "panel" / "config.js").read_text(encoding="utf-8")
    url = re.search(r'supabaseUrl:\s*"([^"]+)"', js).group(1)
    clave = re.search(r'supabaseKey:\s*"([^"]+)"', js).group(1)
    return url, clave


def bajar_eventos(funcion="eventos_manuales_para_bot"):
    url, clave = config_base()
    pedido = urllib.request.Request(
        f"{url}/rest/v1/rpc/{funcion}", data=b"{}", method="POST",
        headers={"apikey": clave, "Authorization": f"Bearer {clave}", "Content-Type": "application/json"})
    with urllib.request.urlopen(pedido, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def main():
    try:
        eventos = bajar_eventos()
    except Exception as e:  # base dormida, función todavía no creada, etc.
        print(f"⚠️  No se pudieron leer los eventos cargados a mano: {e}")
        return
    doc = guardar.leer(guardar.DATA / "doc-resultados.json", {})
    refs = {r for ev in doc.get("eventos", []) for r in ev.get("refs_panel", [])}
    pendientes, multi = [], []
    for ev in eventos:
        ref = ev["id"].replace("-", "")[:REF]
        es_multi = str(ev.get("detalle") or "").startswith("[MULTIDEPORTIVO]")
        if es_multi:
            multi.append(ref)  # creado como multideportivo: el lector del Doc lo pone en su propia pestaña
        if ref in refs:
            continue
        fila = {"ref": ref, **{k: ev.get(k) for k in
                ("seccion", "estado", "deporte", "titulo", "fechas", "lugar", "detalle", "link", "creado_en")}}
        if es_multi:
            fila["detalle"] = re.sub(r"^\[MULTIDEPORTIVO\]\n?", "", fila["detalle"]) or None
            fila["multideportivo"] = True
        pendientes.append(fila)
    rm = guardar.DATA / "multi-refs.json"
    if guardar.leer(rm, {}).get("refs") != multi:
        guardar.escribir(rm, {"_nota": "Eventos creados en el panel como multideportivos (por su 'Ref panel'): van en su propia pestaña.", "refs": multi})
    ruta = guardar.DATA / "eventos-manuales.json"
    nuevo = {"_nota": "Eventos cargados a mano en el panel que todavía no están en el Doc. El agente los pasa al Doc "
                      "y al final del bloque escribe la línea 'Ref panel: <ref>'.",
             "pendientes": pendientes}
    if guardar.leer(ruta, {}).get("pendientes") != pendientes:
        guardar.escribir(ruta, nuevo)
    print(f"✅ Cargados a mano: {len(eventos)} en la base, {len(pendientes)} pendientes de pasar al Doc")
    agregados(refs)
    publicados_panel()


def conservar_ediciones(nuevas, guardadas, en_base, refs):
    """La base borra las filas a los 30 días, pero un torneo de mayo se puede renombrar en diciembre: acá queda la última
    edición de cada evento. Si alguien la borró desde el panel (tiene menos de 29 días y ya no está), no se conserva."""
    hoy = datetime.now(timezone.utc)
    dias = lambda f: (hoy - datetime.fromisoformat(str(f.get("creado_en")).replace("Z", "+00:00"))).days
    viejas = [f for f in guardadas if f["id"] not in en_base and f["id"].replace("-", "")[:REF] not in refs and 29 <= dias(f) < 500]
    ultima = {}
    for f in sorted(viejas + nuevas, key=lambda f: str(f.get("creado_en"))):
        ultima[f.get("evento_id")] = f
    return list(ultima.values())


def agregados(refs):
    """Datos agregados a un evento desde el panel ("+ Agregar dato") -> data/agregados.json."""
    try:
        filas = bajar_eventos("agregados_para_bot")
    except Exception as e:
        print(f"⚠️  No se pudieron leer los datos agregados: {e}")
        return
    pendientes, eliminados, noticias, clasif, marcas, dias, notas, ediciones = [], [], [], [], [], [], [], []
    for f in filas:
        ref = f["id"].replace("-", "")[:REF]
        if str(f.get("texto") or "").startswith(("[CLASIFICADO]", "[QUITAR-CLASIFICADO]")):  # pestaña 🎯: no va al Doc
            clasif.append(f)
            continue
        if str(f.get("texto") or "").startswith(("[MARCA]", "[QUITAR-MARCA]")):  # pestaña 📈 Marcas cercanas: no va al Doc
            marcas.append(f)
            continue
        if str(f.get("texto") or "").startswith(("[DIA]", "[QUITAR-DIA]")):  # pestaña 📅 Días del: no va al Doc
            dias.append(f)
            continue
        if str(f.get("texto") or "").startswith("[NOTA]"):  # "Convertir en nota": lo escribe la tarea "Notas para la web", no va al Doc
            notas.append(f)
            continue
        if str(f.get("texto") or "").startswith("[NOTICIA]"):  # noticia cargada a mano en 📰 Noticias: es solo para el panel, no va al Doc
            noticias.append({k: f.get(k) for k in ("id", "evento_id", "evento_titulo", "tipo", "texto", "creado_en")})
            continue
        if f.get("tipo") == "eliminar" or str(f.get("texto") or "").startswith("[ELIMINAR]"):  # "🗑 Eliminar" del panel: va a la lista de vencidos y el agente saca el bloque del Doc
            eliminados.append(f.get("evento_titulo") or "")
            continue
        if ref in refs:
            continue
        # "Editar" de la Agenda: el panel lo lee de "ediciones". Los del tracker (la28:) no van al agente: todavía no tienen bloque en el Doc
        if str(f.get("texto") or "").startswith("[EDITAR]"):
            ediciones.append({k: f.get(k) for k in ("id", "evento_id", "evento_titulo", "tipo", "texto", "creado_en")})
            if str(f.get("evento_id") or "").startswith("la28:"):
                continue
        pendientes.append({"ref": ref, **{k: f.get(k) for k in ("evento_id", "evento_titulo", "tipo", "texto", "creado_en")}})
    ruta = guardar.DATA / "agregados.json"
    nuevo = {"_nota": "Datos que los compañeros agregaron a un evento desde el panel y que todavía no están en el Doc. "
                      "El agente los suma al bloque de ese evento y al final escribe 'Ref panel: <ref>'. 'noticias' son noticias cargadas a mano: son solo para el panel, el agente no las toca.",
             "pendientes": pendientes, "noticias": noticias, "ediciones": ediciones}
    viejo = guardar.leer(ruta, {})
    ediciones[:] = conservar_ediciones(ediciones, viejo.get("ediciones", []), {f["id"] for f in filas}, refs)
    if viejo.get("pendientes") != pendientes or viejo.get("noticias", []) != noticias or viejo.get("ediciones", []) != ediciones:
        guardar.escribir(ruta, nuevo)
    print(f"✅ Datos agregados: {len(filas)} en la base, {len(pendientes)} pendientes de pasar al Doc")
    guardar_clasificados(clasif)
    guardar_marcas(marcas)
    guardar_dias(dias)
    guardar_notas(notas)
    # vencidos.json lo arma el lector del Doc (corre antes); acá se le suman los eliminados desde el panel
    rv = guardar.DATA / "vencidos.json"
    v = guardar.leer(rv, {"vencidos": []})
    juntos = sorted(set(v.get("vencidos", [])) | {t for t in eliminados if t})
    if juntos != v.get("vencidos"):
        v["vencidos"] = juntos
        v["_nota"] = "Eventos terminados hace más de 5 días o eliminados desde el panel. El agente los saca del Doc y deja de seguirlos."
        guardar.escribir(rv, v)
    print(f"🗑  Eliminados desde el panel: {len(eliminados)}")


def guardar_clasificados(filas):
    """data/clasificados.json -> 'a_mano' y 'quitados'. La base borra los datos a los 30 días, así que acá se guardan para siempre
    (si alguien lo borra en el panel antes de los 30 días, se va también de acá)."""
    ruta = guardar.DATA / "clasificados.json"
    datos = guardar.leer(ruta, {})
    en_base = {f["id"] for f in filas}
    a_mano = {c["id"]: c for c in datos.get("a_mano", []) if c["id"] not in en_base and str(c.get("creado_en", "")) < _hace_29_dias()}
    quitados = set(datos.get("quitados", []))
    for f in filas:
        texto = str(f.get("texto") or "")
        if texto.startswith("[QUITAR-CLASIFICADO]"):
            quitados.add(texto.split("]", 1)[1].strip())
            continue
        try:
            d = json.loads(texto.split("]", 1)[1])
        except ValueError:
            continue
        a_mano[f["id"]] = {"id": f["id"], "juegos": d.get("juegos") or "Los Ángeles 2028", "quien": str(d.get("quien", ""))[:200],
                           "deporte": d.get("deporte", ""), "evento": d.get("evento", ""), "texto": str(d.get("texto", ""))[:400],
                           "plaza": str(d.get("plaza", ""))[:10], "link": str(d.get("link", ""))[:300],
                           "desde": str(f.get("creado_en", ""))[:10], "creado_en": f.get("creado_en")}
        if d.get("falta"):  # plaza ganada que todavía no es oficial: qué falta para confirmarla
            a_mano[f["id"]]["falta"] = str(d["falta"])[:300]
    nuevo = {**datos, "a_mano": sorted(a_mano.values(), key=lambda c: c["desde"]), "quitados": sorted(quitados)}
    if nuevo != datos:
        guardar.escribir(ruta, nuevo)
    print(f"🎯 Clasificados a mano: {len(a_mano)} · quitados: {len(quitados)}")


def guardar_marcas(filas):
    """data/marcas-cercanas.json -> 'a_mano' y 'quitados' (mismo truco que clasificados: la base borra a los 30 días).
    'auto' lo escribe la tarea semanal de marcas cercanas: acá no se toca."""
    ruta = guardar.DATA / "marcas-cercanas.json"
    datos = guardar.leer(ruta, {"auto": []})
    en_base = {f["id"] for f in filas}
    a_mano = {c["id"]: c for c in datos.get("a_mano", []) if c["id"] not in en_base and str(c.get("creado_en", "")) < _hace_29_dias()}
    quitados = set(datos.get("quitados", []))
    for f in filas:
        texto = str(f.get("texto") or "")
        if texto.startswith("[QUITAR-MARCA]"):
            quitados.add(texto.split("]", 1)[1].strip())
            continue
        try:
            d = json.loads(texto.split("]", 1)[1])
        except ValueError:
            continue
        num = lambda x: float(str(x).replace(",", ".")) if str(x).replace(",", ".").replace(".", "", 1).isdigit() else None
        a_mano[f["id"]] = {"id": f["id"], "deportista": str(d.get("deportista", ""))[:200], "deporte": d.get("deporte", ""),
                           "que": str(d.get("que", ""))[:200], "actual": num(d.get("actual")), "record": num(d.get("record")),
                           "unidad": str(d.get("unidad", ""))[:30], "poseedor": str(d.get("poseedor", ""))[:120],
                           "proxima": str(d.get("proxima", ""))[:160], "fuente": str(d.get("fuente", ""))[:300],
                           "al_dia": str(f.get("creado_en", ""))[:10], "creado_en": f.get("creado_en")}
    nuevo = {**datos, "a_mano": sorted(a_mano.values(), key=lambda c: c["al_dia"]), "quitados": sorted(quitados)}
    if nuevo != datos:
        guardar.escribir(ruta, nuevo)
    print(f"📈 Marcas a mano: {len(a_mano)} · quitadas: {len(quitados)}")


def guardar_dias(filas):
    """data/dias.json -> 'a_mano' y 'quitados' (la base borra a los 30 días; acá quedan para siempre: se repiten cada año)."""
    ruta = guardar.DATA / "dias.json"
    datos = guardar.leer(ruta, {"fijos": [], "variables": [], "oros": []})
    en_base = {f["id"] for f in filas}
    a_mano = {c["id"]: c for c in datos.get("a_mano", []) if c["id"] not in en_base and str(c.get("creado_en", "")) < _hace_29_dias()}
    quitados = set(datos.get("quitados", []))
    for f in filas:
        texto = str(f.get("texto") or "")
        if texto.startswith("[QUITAR-DIA]"):
            quitados.add(texto.split("]", 1)[1].strip())
            continue
        try:
            d = json.loads(texto.split("]", 1)[1])
        except ValueError:
            continue
        cuando = str(d.get("cuando", ""))[:5]
        if len(cuando) != 5 or cuando[2] != "-":
            continue
        a_mano[f["id"]] = {"id": f["id"], "cuando": cuando, "nombre": str(d.get("nombre", ""))[:160],
                           "nota": str(d.get("nota", ""))[:300], "creado_en": f.get("creado_en")}
    nuevo = {**datos, "a_mano": sorted(a_mano.values(), key=lambda c: c["cuando"]), "quitados": sorted(quitados)}
    if nuevo != datos:
        guardar.escribir(ruta, nuevo)
    print(f"📅 Días a mano: {len(a_mano)} · quitados: {len(quitados)}")


def guardar_notas(filas):
    """data/notas-pedidas.json: notas pedidas desde el panel que Claude todavía no escribió (las escribe en data/notas-web.json)."""
    escritas = {n.get("evento_id") for n in guardar.leer(guardar.DATA / "notas-web.json", {}).get("notas", [])}
    pedidas = {}
    for f in filas:
        try:
            d = json.loads(str(f.get("texto")).split("]", 1)[1])
            fila = {"evento_id": str(d["evento_id"])[:80], "post": int(d["post"]), "titulo": str(f.get("evento_titulo") or "")[:200], "pedida": f.get("creado_en")}
        except (ValueError, KeyError, TypeError):
            continue
        if fila["evento_id"] not in escritas:
            pedidas[fila["evento_id"]] = fila
    lista = sorted(pedidas.values(), key=lambda x: str(x["pedida"]))
    ruta = guardar.DATA / "notas-pedidas.json"
    if guardar.leer(ruta, {}).get("pendientes") != lista:
        guardar.escribir(ruta, {"_nota": "Notas pedidas con 'Convertir en nota' que Claude todavía no escribió.", "pendientes": lista})
    print(f"📝 Notas pedidas sin escribir: {len(lista)}")


def _hace_29_dias():
    from datetime import datetime, timedelta, timezone
    return (datetime.now(timezone.utc) - timedelta(days=29)).isoformat()



def publicados_panel():
    """Eventos marcados "Publicado" en el panel (últimos 15 días; solo título, sin mails) -> data/publicados-panel.json.
    El agente los trata como si hubieran tildado la casilla del Doc."""
    try:
        filas = bajar_eventos("publicados_para_agente")
    except Exception as e:  # función todavía no creada en Supabase, base dormida, etc.
        print(f"⚠️  No se pudieron leer los publicados del panel: {e}")
        return
    lista = sorted(({"titulo": f.get("titulo") or "", "evento_id": f.get("evento_id"), "marcado_en": f.get("marcado_en")}
                    for f in filas if f.get("titulo")), key=lambda f: f["marcado_en"] or "", reverse=True)
    ruta = guardar.DATA / "publicados-panel.json"
    if guardar.leer(ruta, {}).get("publicados") != lista:
        guardar.escribir(ruta, {"_nota": "Eventos marcados como Publicado en el panel (últimos 15 días). Para el agente: equivale a tildar la casilla en el Doc.",
                                "publicados": lista})

if __name__ == "__main__":
    main()
