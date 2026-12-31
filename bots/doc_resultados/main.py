"""LECTOR DEL DOC – Argentina Dorada
Lee el Doc "Resultados desde Claude" (publicado en la web) y lo pasa a data/doc-resultados.json
para que el panel muestre cada evento en su recuadro, con el mismo formato del Doc.
No usa IA (cero tokens). Corre cada hora en GitHub Actions.

Para probarlo:  python -m bots.doc_resultados.main
"""
import csv
import hashlib
import io
import json
import re
from datetime import date
from urllib.parse import parse_qs, urlparse

from bs4 import BeautifulSoup

from bots.comun import guardar
from bots.comun.red import bajar
from bots.doc_resultados import cuentas_ig

ROJO = ("#ff0000", "#cc0000", "#e06666", "#ea4335", "#c00000", "#980000")
GRIS = ("#999999", "#666666", "#b7b7b7", "#cccccc", "#808080", "#a6a6a6", "#888888")
AZUL_ETIQUETA = ("#0000ff", "#1155cc", "#4a86e8", "#3c78d8", "#0b5394", "#1c4587", "#3d85c6", "#0070c0")


def estilos_por_clase(sopa):
    """Google arma clases tipo .c6{font-weight:700}. Las paso a {clase: {negrita, color}}."""
    css = " ".join(s.get_text() for s in sopa.find_all("style"))
    clases = {}
    for nombre, cuerpo in re.findall(r"\.(c\d+)\{([^}]*)\}", css):
        d = clases.setdefault(nombre, {})
        if re.search(r"font-weight:\s*(700|bold)", cuerpo):
            d["b"] = True
        m = re.search(r"(?<![-\w])color:\s*(#[0-9a-fA-F]{6})", cuerpo)
        if m:
            d["color"] = m.group(1).lower()
    return clases


def estilo(span, clases):
    e = {}
    for c in span.get("class", []):
        e.update(clases.get(c, {}))
    return e


def link_real(href):
    """Google envuelve los links: google.com/url?q=LINK_REAL&..."""
    if href and "google.com/url" in href:
        q = parse_qs(urlparse(href).query).get("q")
        if q:
            return q[0]
    return href


def color_corto(hexa):
    if not hexa:
        return None
    if hexa in ROJO:
        return "rojo"
    if hexa in GRIS:
        return "gris"
    if hexa in AZUL_ETIQUETA:
        return "azul"
    return None


def leer_parrafo(nodo, clases):
    """Devuelve una lista de pedacitos: {t: texto, b: negrita, c: color, href: link}."""
    partes = []
    for span in nodo.find_all("span", recursive=False) or [nodo]:
        e = estilo(span, clases)
        a = span.find("a")
        texto = span.get_text()
        if not texto:
            continue
        p = {"t": texto}
        if e.get("b"):
            p["b"] = True
        c = color_corto(e.get("color"))
        if c and not a:
            p["c"] = c
        if a:
            p["href"] = link_real(a.get("href"))
        # se juntan pedacitos seguidos con el mismo estilo
        if partes and {k: v for k, v in partes[-1].items() if k != "t"} == {k: v for k, v in p.items() if k != "t"}:
            partes[-1]["t"] += texto
        else:
            partes.append(p)
    # el Doc a veces tiene ** literales alrededor del título: se sacan
    for p in partes:
        p["t"] = p["t"].replace("**", "").replace(" ", " ")
    return [p for p in partes if p["t"]]


def texto_de(partes):
    return "".join(p["t"] for p in partes).strip()


def separar_titulo(texto):
    """'FUTSAL - FINALISSIMA EN ... (6 al 8 de noviembre)' -> deporte, evento, fechas"""
    fechas = None
    m = re.search(r"\(([^()]*\d[^()]*(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|confirmar)[^()]*)\)", texto, re.I)
    if m:
        fechas = m.group(1).strip()
    deporte, sep, evento = texto.partition(" - ")
    if not sep or len(deporte) > 40:
        deporte, evento = "", texto
    if m:  # las fechas se muestran aparte
        evento = evento.replace(m.group(0), "").strip(" -–")
    return deporte.strip(), re.sub(r"\s+", " ", evento).strip(), fechas


def _norm(t):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", (t or "").lower()) if unicodedata.category(c) != "Mn")


def es_multideportivo(titulo, refs=()):
    # creado en el panel con el tilde "Es multideportivo" (data/multi-refs.json, lo arma el bot de eventos a mano)
    marcados = set(guardar.leer(guardar.DATA / "multi-refs.json", {}).get("refs", []))
    if marcados & set(refs):
        return True
    cfg = json.loads((guardar.RAIZ / "config" / "multideportivos.json").read_text(encoding="utf-8"))
    t = _norm(titulo)
    return any(p in t for p in cfg["palabras"]) and not any(x in t for x in cfg["excluir"])


def nombre_corto(titulo):
    """'JUEGOS OLÍMPICOS DE LA JUVENTUD DAKAR 2026, SENEGAL' -> 'Dakar 2026'"""
    m = re.search(r"([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑa-záéíóúñ]+(?: [A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑa-záéíóúñ]+)?) (\d{4})", titulo)
    if m:
        palabras = m.group(1).split()
        # nos quedamos con la ciudad (la última palabra con mayúscula antes del año)
        ciudad = palabras[-1] if palabras[0].upper() in ("DE", "LA", "JUVENTUD") or len(palabras) == 1 else " ".join(palabras)
        for basura in ("JUVENTUD", "OLIMPICOS", "OLÍMPICOS", "PANAMERICANOS", "SURAMERICANOS", "GAMES", "JUEGOS"):
            if ciudad.upper().startswith(basura + " "):
                ciudad = ciudad[len(basura) + 1:]
        return f"{ciudad.title()} {m.group(2)}"
    return " ".join(titulo.split()[:3]).title()


def es_titulo_deporte(texto, estricto=False):
    t = texto.strip()
    if re.search(r"\bvs\.?\b|\d+\s*hs\b|\d+-\d+|\d{1,2}/\d{1,2}", t, re.I):
        return False
    if estricto:
        letras = [c for c in t if c.isalpha()]
        return bool(letras) and all(c.isupper() for c in letras)
    return True


def armar_multideportivo(e):
    """Agrupa los bloques del evento en: general, medallero, días (con deportes y resumen) y deportes."""
    general, dias, medallero = [], [], None
    dia = deporte = None
    en_resumen = en_final = False
    resumen_final = ""
    for b in e["bloques"]:
        texto = texto_de(b.get("partes", [])) if b.get("partes") else ""
        # "## RESUMEN FINAL ..." (al terminar los Juegos): va arriba, antes de los días
        if dia is None and b["tipo"] == "sub" and _norm(texto).startswith("resumen final"):
            en_final = True
            continue
        if en_final and dia is None:
            if b["tipo"] == "sub" and not _norm(texto).startswith("d"):
                en_final = False
            elif b["tipo"] != "sub":
                if b["tipo"] != "espacio":
                    resumen_final += (" " if resumen_final else "") + re.sub(r"^para el posteo:?\s*", "", texto, flags=re.I)
                continue
        if b["tipo"] == "sub" and (re.match(r"^d[ií]a\s*\d+", texto, re.I) or _norm(texto).startswith("dias anteriores")):
            dia = {"titulo": texto, "deportes": [], "resumen": {"destacados": [], "posteo": ""}}
            dias.append(dia); deporte = None; en_resumen = False
            continue
        if dia is None:
            if b["tipo"] == "texto" and _norm(texto).startswith("medallero"):
                medallero = b["partes"]
            general.append(b)
            continue
        if b["tipo"] == "sub" and _norm(texto).startswith("resumen"):
            en_resumen, deporte = True, None
            continue
        if en_resumen:
            if b["tipo"] == "espacio":
                continue
            if _norm(texto).startswith("para el posteo"):
                dia["resumen"]["posteo"] = re.sub(r"^para el posteo:?\s*", "", texto, flags=re.I)
            else:
                dia["resumen"]["destacados"].append(b)
            continue
        # adentro de un día, el deporte va en MAYÚSCULAS ("## NATACIÓN"); una línea en negrita
        # con minúsculas ("**Final vs Portugal el jueves**") es un dato, no un deporte nuevo
        if b["tipo"] == "sub" and es_titulo_deporte(texto, estricto=True):
            deporte = {"nombre": texto.title() if texto.isupper() else texto, "bloques": []}
            dia["deportes"].append(deporte)
            continue
        if deporte is None:
            deporte = {"nombre": "General", "bloques": []}
            dia["deportes"].append(deporte)
        if b["tipo"] == "espacio" and not deporte["bloques"]:
            continue
        deporte["bloques"].append(b)

    for d in dias:
        for dep in d["deportes"]:
            while dep["bloques"] and dep["bloques"][-1]["tipo"] == "espacio":
                dep["bloques"].pop()

    # sin días todavía (formato viejo, por deporte): los deportes salen de las subcategorías generales
    por_deporte = {}
    if dias:
        for d in dias:
            for dep in d["deportes"]:
                por_deporte.setdefault(dep["nombre"], []).append({"dia": d["titulo"], "bloques": dep["bloques"]})
        general_limpio = general
    else:
        general_limpio, actual = [], None
        for b in general:
            if b["tipo"] == "sub" and es_titulo_deporte(texto_de(b["partes"])):
                nombre = texto_de(b["partes"])
                actual = por_deporte.setdefault(nombre.title() if nombre.isupper() else nombre, [])
                actual.append({"dia": None, "bloques": []})
                continue
            if actual is None:
                general_limpio.append(b)
            elif not (b["tipo"] == "espacio" and not actual[-1]["bloques"]):
                actual[-1]["bloques"].append(b)
    while general_limpio and general_limpio[-1]["tipo"] == "espacio":
        general_limpio.pop()
    e["multi"] = {
        "nombre": nombre_corto(e["titulo"]),
        "general": general_limpio,
        "medallero": medallero,
        "resumen_final": resumen_final.strip(),
        "dias": dias,
        "deportes": [{"nombre": k, "dias": v} for k, v in por_deporte.items()],
    }


def leer_doc(html):
    sopa = BeautifulSoup(html, "html.parser")
    clases = estilos_por_clase(sopa)
    cuerpo = sopa.find("div", class_="doc-content") or sopa.body
    actualizado_doc, seccion, eventos, actual = None, "resultados", [], None
    ultimo_vacio = True

    for nodo in cuerpo.find_all(["p", "ul", "table"], recursive=False):
        if nodo.name == "ul":
            for li in nodo.find_all("li"):
                partes = leer_parrafo(li, clases)
                if not partes:
                    continue
                # título = lo que está en negrita y no es la etiqueta
                etiqueta = None
                titulo_partes = []
                for p in partes:
                    t = p["t"].strip()
                    if re.fullmatch(r"\(?\s*(PUBLICABLE|Necesito más info|NECESITO MÁS INFO)\s*\)?", t, re.I):
                        etiqueta = "publicable" if "PUBLICABLE" in t.upper() else "mas_info"
                    else:
                        titulo_partes.append(p)
                titulo = texto_de(titulo_partes)
                deporte, evento, fechas = separar_titulo(titulo)
                if not etiqueta:
                    etiqueta = "agenda" if seccion == "agenda" else "en_curso"
                actual = {"titulo": titulo, "deporte": deporte, "evento": evento, "fechas": fechas,
                          "etiqueta": etiqueta, "seccion": seccion,
                          "ya_publicado": all(p.get("c") == "gris" for p in titulo_partes),
                          "bloques": []}
                eventos.append(actual)
            continue

        partes = leer_parrafo(nodo, clases)
        texto = texto_de(partes)
        # título sin casilla (desde 24/11 el Doc a veces llega sin la lista de casillas): párrafo en rojo y negrita
        # que no sea "AGENDA QUE VIENE" ni una línea de datos
        # o, si el agente no llegó a darle formato (pasa cuando se corta a mitad de camino), una línea en MAYÚSCULAS
        # tipo "DEPORTE - EVENTO EN CIUDAD, PAÍS (fechas)" después de un renglón vacío
        reales = [x for x in partes if x["t"].strip()]
        letras = re.sub(r"\([^)]*\)|[^A-Za-zÁÉÍÓÚÑáéíóúñ]", "", texto)
        # además tiene que parecer un evento de verdad: con sede ("EN …") o fechas entre paréntesis.
        # Así un subtítulo en mayúsculas dentro de un evento ("MÁSTERS - INDOOR") no se corta como evento nuevo (14/12)
        sin_formato = (len(texto) > 15 and " - " in texto[:45] and not texto.lower().startswith("http") and letras
                       and sum(c.isupper() for c in letras) / len(letras) > 0.85 and ultimo_vacio
                       and (re.search(r"\sEN\s", texto.split(" - ", 1)[1].upper()) or "(" in texto))
        ultimo_vacio = not texto
        if ((reales and reales[0].get("c") == "rojo" and reales[0].get("b")) or sin_formato) and texto.upper() != "AGENDA QUE VIENE" \
                and not texto.lower().startswith("última actualización"):
            etiqueta, titulo_partes = None, []
            for x in partes:
                t = x["t"].strip()
                if re.fullmatch(r"\(?\s*(PUBLICABLE|Necesito más info|NECESITO MÁS INFO)\s*\)?", t, re.I):
                    etiqueta = "publicable" if "PUBLICABLE" in t.upper() else "mas_info"
                elif t:
                    titulo_partes.append(x)
            # sin formato la etiqueta viene pegada al final del texto
            if not etiqueta and titulo_partes:
                ult = titulo_partes[-1]
                m2 = re.search(r"\s*(\|\|)?\s*(\(?necesito más info\)?|PUBLICABLE)\s*$", ult["t"], re.I)
                if m2:
                    etiqueta = "publicable" if "PUBLICABLE" in m2.group(2).upper() else "mas_info"
                    titulo_partes[-1] = {**ult, "t": ult["t"][:m2.start()]}
            titulo = texto_de(titulo_partes)
            deporte, evento, fechas = separar_titulo(titulo)
            actual = {"titulo": titulo, "deporte": deporte, "evento": evento, "fechas": fechas,
                      "etiqueta": etiqueta or ("agenda" if seccion == "agenda" else "en_curso"), "seccion": seccion,
                      "ya_publicado": all(x.get("c") == "gris" for x in titulo_partes), "bloques": []}
            eventos.append(actual)
            continue
        if not actualizado_doc and texto.lower().startswith("última actualización"):
            actualizado_doc = texto.split(":", 1)[1].replace("(hora argentina)", "").strip()
            continue
        if texto.upper() == "AGENDA QUE VIENE":
            seccion, actual = "agenda", None
            continue
        if actual is None:
            continue
        if not texto:
            # renglón vacío: separa subcategorías (máximo uno seguido)
            if actual["bloques"] and actual["bloques"][-1]["tipo"] != "espacio":
                actual["bloques"].append({"tipo": "espacio"})
            continue
        # "Ref panel: 1a2b3c4d" = el agente pasó al Doc un evento cargado a mano en el panel (no se muestra)
        m = re.match(r"^ref\.?\s*panel\s*:\s*([a-f0-9]{6,})", texto, re.I)
        if m:
            actual.setdefault("refs_panel", []).append(m.group(1).lower())
            continue
        if any(p.get("href") for p in partes) and texto.startswith("http"):
            tipo = "link"
        elif all(p.get("b") for p in partes if p["t"].strip()):
            tipo = "sub"
        else:
            tipo = "texto"
        actual["bloques"].append({"tipo": tipo, "partes": partes})

    for e in eventos:
        while e["bloques"] and e["bloques"][-1]["tipo"] == "espacio":
            e["bloques"].pop()
        base = re.sub(r"\([^)]*\)", "", e["titulo"]).lower()
        e["id"] = hashlib.sha1(re.sub(r"[^a-z0-9]", "", base).encode()).hexdigest()[:12]
        # huella del contenido: si cambia después de marcarlo "Publicado", el panel avisa que hay novedades
        e["version"] = hashlib.sha1(json.dumps(e["bloques"], ensure_ascii=False).encode()).hexdigest()[:10]
        if es_multideportivo(e["titulo"], e.get("refs_panel", [])):
            e["multideportivo"] = True
            armar_multideportivo(e)
        e["publicado_en_doc"] = e["ya_publicado"] or (
            bool(e["bloques"]) and all(p.get("c") == "gris" for b in e["bloques"] if b.get("partes") for p in b["partes"]))
    return actualizado_doc, eventos


DIAS_VISIBLE = 5  # un evento terminado se saca del panel (y el agente del Doc) después de esto


MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]


def fecha_fin(txt):
    """Último día de "28 de noviembre al 13 de diciembre", "9 al 16 de febrero de 2027", "12 al 15/11" -> "AAAA-MM-DD" (o None)."""
    t = _norm(txt or "")
    hallados = [(int(d), MESES.index(m) + 1 if m in MESES else None, a) for d, m, a in
                re.findall(r"(\d{1,2})\s+de\s+([a-z]+)(?:\s+(?:de\s+)?(\d{4}))?", t)]
    hallados += [(int(d), int(m), a) for d, m, a in re.findall(r"(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?", t)]
    hallados = [h for h in hallados if h[1] and 1 <= h[1] <= 12]
    if not hallados:
        return None
    d, m, a = max(hallados, key=lambda h: (int(h[2]) if h[2] else 0, h[1], h[0])) if any(h[2] for h in hallados) else hallados[-1]
    hoy = guardar.ahora()
    anio = int(a) if a else hoy.year
    if anio < 100:
        anio += 2000
    if not a and m < hoy.month - 6:  # "13 de enero" leído en noviembre = el año que viene
        anio += 1
    return f"{anio:04d}-{m:02d}-{d:02d}"


def marcar_terminados(eventos):
    """Anota el día en que cada evento apareció por primera vez como terminado (Publicable o Falta info).
    data/doc-terminados.json = memoria. data/vencidos.json = los que pasaron 5 días (multideportivos: 5 días después de su fecha final) (lo lee el agente)."""
    from datetime import timedelta
    ruta = guardar.DATA / "doc-terminados.json"
    memoria = guardar.leer(ruta, {})
    hoy = guardar.ahora().strftime("%Y-%m-%d")
    limite = (guardar.ahora() - timedelta(days=DIAS_VISIBLE)).strftime("%Y-%m-%d")
    vencidos = []
    for e in eventos:
        # multideportivos: se van 5 días después de la FECHA FINAL de los Juegos (se publican en el día),
        # aunque el agente todavía no los haya marcado PUBLICABLE
        if e.get("multideportivo") and e["seccion"] == "resultados":
            fin = fecha_fin(e.get("fechas") or e.get("titulo"))
            if fin:
                e["terminado_desde"] = fin
                if fin <= limite:
                    e["vencido"] = True
                    vencidos.append(e["titulo"])
                continue
        if e["seccion"] != "resultados" or e["etiqueta"] not in ("publicable", "mas_info"):
            continue
        desde = memoria.setdefault(e["id"], {"titulo": e["titulo"], "desde": hoy})["desde"]
        e["terminado_desde"] = desde
        if desde <= limite:
            e["vencido"] = True
            vencidos.append(e["titulo"])
    # la memoria se limpia a los 60 días
    viejo = (guardar.ahora() - timedelta(days=60)).strftime("%Y-%m-%d")
    guardar.escribir(ruta, {k: v for k, v in sorted(memoria.items()) if v["desde"] >= viejo})
    guardar.escribir(guardar.DATA / "vencidos.json", {
        "_nota": f"Eventos terminados hace más de {DIAS_VISIBLE} días. El agente los saca del Doc y deja de seguirlos.",
        "vencidos": sorted(vencidos)})


def archivar(eventos):
    """data/doc-archivo.json = copia de los resultados de los últimos 7 días, aunque el agente ya los haya
    sacado del Doc por publicados. Lo usa el botón "Mostrar los que ya publiqué" del panel."""
    from datetime import timedelta
    ruta = guardar.DATA / "doc-archivo.json"
    viejo = guardar.leer(ruta, {}).get("eventos", {})
    hoy = guardar.ahora().strftime("%Y-%m-%d")
    limite = (guardar.ahora() - timedelta(days=DIAS_VISIBLE)).strftime("%Y-%m-%d")
    for e in eventos:
        if e["seccion"] == "resultados" and not e.get("multideportivo") and not e.get("vencido"):
            viejo[e["id"]] = {**e, "visto": hoy}
    archivo = {k: v for k, v in viejo.items() if v.get("visto", "") >= limite}
    guardar.escribir(ruta, {"_nota": f"Resultados vistos en el Doc en los últimos {DIAS_VISIBLE} días (incluye los ya publicados que el agente sacó).",
                            "eventos": dict(sorted(archivo.items()))})


# ---------- clasificados a los Juegos (pestaña 🎯 del panel: aparece sola cuando hay alguno) ----------
JUEGOS = [("Los Ángeles 2028", r"los [aá]ngeles 2028|\bla ?28\b|\bla 2028\b|juegos ol[ií]mpicos(?! de la juventud)|\bjjoo\b"),
          ("Paralímpicos LA 2028", r"paral[ií]mpicos (de )?(los [aá]ngeles|la) ?2028|\bla28 paral|juegos paral[ií]mpicos")]
SI_CLASIFICO = re.compile(r"\b(clasific[oó]|clasificaron|se clasific|consigui[oó]|consiguieron|obtuvo|obtuvieron|asegur[oó]|aseguraron|logr[oó]|lograron|gan[oó]|ganaron|sell[oó]|sellaron)\b", re.I)
NO_ES = re.compile(r"\b(clasificatori[oa]s?|buscar[aá]n?|busca|buscan|podr[ií]a|podr[ií]an|si gana|en juego|reparte|otorga|da (un|una|el) (cupo|plaza|pasaje)|rumbo a)\b", re.I)


def clasificados(eventos):
    """data/clasificados.json -> 'del_doc': líneas del Doc que dicen que alguien clasificó a los Juegos. Se acumula (no se borra)."""
    ruta = guardar.DATA / "clasificados.json"
    datos = guardar.leer(ruta, {})
    viejos = {c["id"]: c for c in datos.get("del_doc", [])}
    for e in eventos:
        if e.get("seccion") != "resultados":
            continue
        for b in e["bloques"]:
            t = texto_de(b.get("partes", [])) if b.get("partes") else ""
            if b.get("tipo") != "texto" or not t or not SI_CLASIFICO.search(t) or NO_ES.search(t):
                continue
            juegos = next((n for n, r in reversed(JUEGOS) if re.search(r, t, re.I)), None)
            if juegos and re.search(r"^para\b|^para(ciclismo|canotaje|triatl|remo|nataci|atletismo)|adaptad|en silla|sentado|para ciegos|boccia|goalball", e.get("deporte", ""), re.I):
                juegos = JUEGOS[1][0]  # un deporte paralímpico nunca va con los olímpicos
            if not juegos or not re.search(r"clasific|plaza|cupo|pasaje|boleto|lugar", t, re.I):
                continue
            cid = hashlib.sha1(_norm(t).encode()).hexdigest()[:10]
            m = SI_CLASIFICO.search(t)
            quien = re.sub(r"[(\[].*$", "", t[:m.start()]).strip(" ,:-–") or t[:80]
            viejos.setdefault(cid, {"id": cid, "juegos": juegos, "quien": quien[:120], "texto": t[:400],
                                     "deporte": e.get("deporte", ""), "evento": e.get("evento") or e["titulo"],
                                     "desde": date.today().isoformat()})
    nuevo = {**datos, "_nota": "Clasificados a los Juegos. 'del_doc' lo junta el lector del Doc; 'a_mano' lo cargan los chicos desde "
                               "el panel (Agregar dato → Clasificó); 'quitados' son ids que alguien sacó desde el panel.",
             "del_doc": sorted(viejos.values(), key=lambda c: c["desde"])}
    if nuevo != datos:
        guardar.escribir(ruta, nuevo)
    print(f"🎯 Clasificados (del Doc): {len(viejos)}")


def nombre_deporte(d):
    """"BEACH TENIS" -> "Beach tenis" (como se escribe en la planilla)."""
    d = (d or "").strip()
    return d[:1].upper() + d[1:].lower() if d.isupper() else d


def nuevas_para_planilla(vistos, en_planilla):
    """data/ig-nuevas.json: cuentas del Doc que faltan en la planilla "Etiquetas Instagram". Las suma el agente de la mañana (el bot no puede escribir ahí).
    'ya_estuvieron' = las que alguna vez figuraron en la planilla: si alguien borra una fila a propósito, no se vuelve a sumar."""
    ruta = guardar.DATA / "ig-nuevas.json"
    viejo = guardar.leer(ruta, {})
    ya = set(viejo.get("ya_estuvieron", [])) | {u for u in en_planilla if not u.startswith("-")}
    pend = {c["usuario"].lower(): c for c in viejo.get("pendientes", []) + viejo.get("sin_nombre", [])}
    for u, c in vistos.items():
        if u not in pend or (c["nombre"] and not pend[u]["nombre"]):
            pend[u] = {**c, "visto": pend.get(u, {}).get("visto") or date.today().isoformat()}
    pend = [c for u, c in pend.items() if u not in ya and "-" + _norm(c["nombre"]) not in en_planilla]
    orden = lambda c: (c["visto"], c["usuario"].lower())
    nuevo = {"_nota": "Cuentas de Instagram que están en el Doc y no en la planilla 'Etiquetas Instagram'. 'pendientes' (con nombre) las suma el agente de la mañana; 'sin_nombre' las revisa una persona.",
             "pendientes": sorted((c for c in pend if c["nombre"]), key=orden), "sin_nombre": sorted((c for c in pend if not c["nombre"]), key=orden),
             "ya_estuvieron": sorted(ya)}
    if nuevo != viejo:
        guardar.escribir(ruta, nuevo)
    print(f"📇 Instagram: {len(nuevo['pendientes'])} para sumar a la planilla, {len(nuevo['sin_nombre'])} sin nombre")


def directorio_instagram(eventos):
    """data/instagram.json = nombre -> @usuario, juntado de todo lo que el agente escribió en el Doc.
    Se acumula para siempre: si un deportista tuvo su Instagram una vez, el panel lo etiqueta en los próximos posteos."""
    ruta = guardar.DATA / "instagram.json"
    cuentas, vistos = guardar.leer(ruta, {}).get("cuentas", {}), {}
    for e in eventos:
        for b in e["bloques"]:
            # con link o escrito como texto: "Marcos Darman (@darmanmarcos)"
            for nombre, usuario in cuentas_ig.en_partes(b.get("partes")):
                vistos.setdefault(usuario.lower(), {"nombre": nombre, "usuario": usuario, "deporte": nombre_deporte(e.get("deporte", "")), "evento": e.get("evento") or e["titulo"]})
                if nombre and not vistos[usuario.lower()]["nombre"]:
                    vistos[usuario.lower()]["nombre"] = nombre
                if nombre and usuario.lower() not in {u.lower() for u in cuentas.values()}:
                    cuentas[nombre] = usuario
    # "Compiten Bianca Chimento" sobra si ya está "Bianca Chimento"
    cuentas = {k: v for k, v in cuentas.items() if not any(k != o and k.endswith(" " + o) for o in cuentas)}
    # la planilla "Etiquetas Instagram" (config/instagram.json) manda: suma, corrige y con "-" saca
    cfg = guardar.leer(guardar.RAIZ / "config" / "instagram.json", {})
    en_planilla, leida = set(), False  # usuarios que ya están (también los que tienen "-" se respetan por nombre)
    de_planilla = {}  # nombre -> [{usuario, deporte, disciplina}] (puede haber homónimos)
    federaciones = {}  # deporte -> [usuarios]: se etiquetan en todo posteo de ese deporte
    for url in cfg.get("csv", []):
        try:
            filas = list(csv.reader(io.StringIO(bajar(url) or "")))
        except Exception as err:
            print(f"⚠️  Planilla de etiquetas: {err}")
            continue
        if not filas:
            continue
        cab = [c.strip().upper() for c in filas[0]]
        if "NOMBRE" not in cab or "INSTAGRAM" not in cab:
            print("⚠️  Planilla de etiquetas sin columnas NOMBRE / INSTAGRAM")
            continue
        col = lambda f, k: (f[cab.index(k)] if k in cab and cab.index(k) < len(f) else "").strip()
        for f in filas[1:]:
            nombre, ig = col(f, "NOMBRE"), col(f, "INSTAGRAM")
            if not nombre:
                continue
            if ig == "-":
                en_planilla.add("-" + _norm(nombre))
                if nombre in cuentas:
                    en_planilla.add(cuentas.pop(nombre).lower())
                continue
            ig = re.sub(r"^https?://(www\.)?instagram\.com/", "", ig).strip("/@ ").split("/")[0].split("?")[0]
            en_planilla.add(ig.lower())
            leida = True
            # TIPO = FEDERACION: se etiqueta en todo posteo de ese deporte (DEPORTE puede traer varios: "Remo, Remo Costal")
            es_fed = _norm(col(f, "TIPO")).startswith("federac") if "TIPO" in cab else bool(re.match(
                r"(federaci|confederaci|asociaci[oó]n argentina|uni[oó]n argentina)", _norm(nombre)))
            if es_fed and re.fullmatch(r"[A-Za-z0-9._]{1,30}", ig):
                for dep in re.split(r"\s*,\s*|\s+y\s+", re.sub(r"\(.*?\)", "", col(f, "DEPORTE"))):
                    dep = dep.strip()
                    if dep and _norm(dep) != "etc":
                        lista = federaciones.setdefault(dep, [])
                        if ig not in lista:
                            lista.append(ig)
            if re.fullmatch(r"[A-Za-z0-9._]{1,30}", ig):
                lista = de_planilla.setdefault(nombre, [])
                if ig not in [x["usuario"] for x in lista]:
                    lista.append({"usuario": ig, "deporte": col(f, "DEPORTE"), "disciplina": col(f, "DISCIPLINA")})
    if leida:
        nuevas_para_planilla(vistos, en_planilla)
    # mismo nombre con distintas cuentas → "homonimos": el panel elige según el deporte/disciplina del evento
    homonimos = {}
    for nombre, lista in de_planilla.items():
        if len(lista) == 1:
            cuentas[nombre] = lista[0]["usuario"]
        else:
            cuentas.pop(nombre, None)
            homonimos[nombre] = lista
    guardar.escribir(ruta, {"_nota": "Nombre del deportista -> usuario de Instagram (sin @). Se arma solo con lo que hay en el Doc. Se puede agregar o corregir a mano.",
                            "cuentas": dict(sorted(cuentas.items())), "homonimos": dict(sorted(homonimos.items())),
                            "federaciones": dict(sorted(federaciones.items()))})


def main():
    url = json.loads((guardar.RAIZ / "config" / "doc.json").read_text(encoding="utf-8"))["pub"]
    html = bajar(url)
    if not html:
        guardar.anotar_corrida("doc", {"ok": False, "error": "No se pudo leer el Doc publicado"})
        print("⚠️  No se pudo leer el Doc")
        return
    actualizado_doc, eventos = leer_doc(html)
    marcar_terminados(eventos)
    archivar(eventos)
    try:
        directorio_instagram(eventos)
        clasificados(eventos)
    except Exception as err:  # el directorio es un extra: si falla, el resto sigue
        print(f"⚠️  Directorio de Instagram: {err}")
    # "Ref panel" que alguna vez estuvieron en el Doc (memoria 60 días): así un evento cargado a mano no vuelve a
    # aparecer en el panel cuando el agente saca su bloque del Doc (publicado, eliminado o vencido)
    from datetime import timedelta
    ruta_refs = guardar.DATA / "refs-panel.json"
    refs = guardar.leer(ruta_refs, {}).get("refs", {})
    hoy = guardar.ahora().strftime("%Y-%m-%d")
    for e in eventos:
        for r in e.get("refs_panel", []):
            refs.setdefault(r, hoy)
    viejo = (guardar.ahora() - timedelta(days=60)).strftime("%Y-%m-%d")
    refs = {k: v for k, v in sorted(refs.items()) if v >= viejo}
    if refs != guardar.leer(ruta_refs, {}).get("refs", {}):
        guardar.escribir(ruta_refs, {"_nota": "Ref panel vistos en el Doc (el evento a mano ya pasó al Doc: no se muestra más).", "refs": refs})
    ruta = guardar.DATA / "doc-resultados.json"
    anterior = guardar.leer(ruta, {})
    nuevo = {"actualizado_doc": actualizado_doc, "eventos": eventos}
    if {k: anterior.get(k) for k in nuevo} != nuevo:   # solo se guarda si cambió algo
        guardar.escribir(ruta, {"leido": guardar.ahora().isoformat(timespec="minutes"), **nuevo})
    por = {k: sum(e["etiqueta"] == k for e in eventos) for k in ("publicable", "en_curso", "mas_info", "agenda")}
    guardar.anotar_corrida("doc", {"ok": True, "eventos": len(eventos), **por, "actualizado_doc": actualizado_doc})
    print(f"✅ Doc leído: {len(eventos)} eventos {por}")


if __name__ == "__main__":
    main()
