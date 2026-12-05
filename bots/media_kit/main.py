"""MEDIA KIT – Argentina Dorada
Arma data/media-kit.pdf con los números reales de Instagram (data/ig-stats.json). Se actualiza solo una vez por semana.
Sin IA, cero tokens.  Para probarlo:  python -m bots.media_kit.main
"""
from datetime import datetime, timezone

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen import canvas

from bots.comun import guardar

# Estilo de la web nueva (skill "marca-argentina-dorada-web"): siempre azul noche, dorado y celeste con cuentagotas,
# Bebas Neue para números y títulos cortos, Montserrat para el resto, línea dorada fina ARRIBA de los títulos.
NOCHE, SUPERFICIE, BORDE, TEXTO, BLANCO, SECUNDARIO, CELESTE, DORADO = (HexColor(c) for c in (
    "#0C1A2C", "#13253B", "#2C4A6E", "#D5DDE7", "#FFFFFF", "#B9C6D6", "#8EC3EE", "#D4AE5C"))
FUENTES = __import__("pathlib").Path(__file__).parent / "fuentes"


def registrar_fuentes():
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    for nombre, archivo in (("Mont", "Montserrat-Regular.ttf"), ("Mont-Semi", "Montserrat-SemiBold.ttf"), ("Mont-Bold", "Montserrat-Bold.ttf"), ("Bebas", "BebasNeue-Regular.ttf")):
        ruta = FUENTES / archivo
        if ruta.exists():
            pdfmetrics.registerFont(TTFont(nombre, str(ruta)))
        else:  # sin Bebas (se baja en GitHub): usar Montserrat Bold
            pdfmetrics.registerFont(TTFont(nombre, str(FUENTES / "Montserrat-Bold.ttf")))


LOGO = guardar.RAIZ / "panel" / "img" / "logo-ad.png"
SALIDA = guardar.DATA / "media-kit.pdf"
W, H = A4
M = 48  # margen
MAIL = "argentinadorada2016@gmail.com"
REDES = ["Instagram", "TikTok", "YouTube", "X", "Threads", "Facebook"]
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]

OFERTA = [
    ("Sección presentada por tu marca", "Medallero, Camino a LA 2028, Marcas cercanas o la agenda del finde con tu marca en cada posteo de la sección."),
    ("Carrusel o posteo patrocinado", "Una pieza con nuestra línea gráfica sobre un deportista, una disciplina o un evento, con mención y etiqueta."),
    ("Reel con la mascota de AD", "Nuestro yaguareté cuenta un resultado o una historia y presenta tu marca."),
    ("Cobertura de tu evento", "Fotos, historias en vivo y resumen de torneos en Buenos Aires y alrededores."),
    ("Historias y sorteos", "Menciones en historias, encuestas y sorteos con la comunidad."),
]


def limpio(t):  # la tipografía no tiene emojis: se sacan
    import re
    return re.sub(r"\s+", " ", "".join(ch for ch in t if ord(ch) < 0x2000 or ch in "–—‘’“”…")).strip(" |·-")


def num(n):
    return f"{round(n):,}".replace(",", ".")


def datos():
    d = guardar.leer(guardar.DATA / "ig-stats.json", {})
    ahora = datetime.now(timezone.utc)
    ps = d.get("posteos", [])
    for p in ps:
        p["_dias"] = (ahora - datetime.strptime(p["timestamp"], "%Y-%m-%dT%H:%M:%S%z")).days
        p["_i"] = p.get("total_interactions") or (p.get("like_count", 0) + p.get("comments_count", 0))
    m30 = [p for p in ps if p["_dias"] <= 30] or ps
    seg = d.get("cuenta", {}).get("followers_count") or 0
    prom = lambda xs: sum(xs) / len(xs) if xs else 0
    return {
        "seg": seg,
        "usuario": d.get("cuenta", {}).get("username", "argentinadorada"),
        "posteos_mes": len([p for p in ps if p["_dias"] <= 30]),
        "alcance_prom": prom([p.get("reach") or 0 for p in m30]),
        "vistas_mes": sum(p.get("views") or 0 for p in m30),
        "inter_mes": sum(p["_i"] for p in m30),
        "tasa": prom([p["_i"] for p in m30]) / seg * 100 if seg else 0,
        "top": sorted(ps, key=lambda p: p.get("reach") or 0, reverse=True)[:3],
        "demo": d.get("demografia") or {},
    }


def texto(c, x, y, s, size=11, font="Mont", color=TEXTO, ancho=None, interlinea=1.45):
    c.setFont(font, size); c.setFillColor(color)
    for ln in (simpleSplit(s, font, size, ancho) if ancho else [s]):
        c.drawString(x, y, ln); y -= size * interlinea
    return y


FOTOS = __import__("pathlib").Path(__file__).parent / "fotos"


def foto(c, nombre, x, y, w, h, foco=(0.5, 0.5), radio=6):
    """Foto recortada para llenar el recuadro (como 'cover' en la web), centrada en el foco (0-1)."""
    from io import BytesIO
    from PIL import Image
    from reportlab.lib.utils import ImageReader
    ruta = FOTOS / f"{nombre}.jpg"
    if not ruta.exists():
        return
    im = Image.open(ruta)
    ra, rb = im.width / im.height, w / h
    if ra > rb:  # sobra ancho
        nw = int(im.height * rb); x0 = int(min(max(foco[0] * im.width - nw / 2, 0), im.width - nw)); im = im.crop((x0, 0, x0 + nw, im.height))
    else:
        nh = int(im.width / rb); y0 = int(min(max(foco[1] * im.height - nh / 2, 0), im.height - nh)); im = im.crop((0, y0, im.width, y0 + nh))
    buf = BytesIO(); im.save(buf, "JPEG", quality=85); buf.seek(0)
    c.saveState()
    if radio:
        p = c.beginPath(); p.roundRect(x, y, w, h, radio); c.clipPath(p, stroke=0, fill=0)
    c.drawImage(ImageReader(buf), x, y, w, h)
    c.restoreState()


def fondo(c):
    c.setFillColor(NOCHE); c.rect(0, 0, W, H, stroke=0, fill=1)


def curvas(c, x0, y0, w, h):
    """Trama sutil de curvas de nivel celeste (opacidad baja), solo en la portada."""
    import math
    c.saveState()
    p = c.beginPath(); p.rect(x0, y0, w, h); c.clipPath(p, stroke=0, fill=0)
    c.setStrokeColor(CELESTE); c.setStrokeAlpha(0.08); c.setLineWidth(0.8)
    cx, cy = x0 + w * 0.78, y0 + h * 0.55
    for i in range(1, 22):
        r = i * 22
        path = c.beginPath()
        for k in range(0, 361, 6):
            t = math.radians(k)
            rr = r * (1 + 0.10 * math.sin(3 * t + i * 0.4) + 0.05 * math.cos(5 * t))
            px, py = cx + rr * math.cos(t) * 1.25, cy + rr * math.sin(t)
            path.moveTo(px, py) if k == 0 else path.lineTo(px, py)
        path.close(); c.drawPath(path, stroke=1, fill=0)
    c.restoreState()


def titulo(c, y, kicker, t):
    """Kicker en Bebas celeste + línea dorada corta arriba + título Montserrat 600 blanco."""
    texto(c, M, y, kicker, 16, "Bebas", CELESTE)
    c.setStrokeColor(DORADO); c.setLineWidth(1.4); c.line(M, y - 14, M + 44, y - 14)
    return texto(c, M, y - 44, t, 24, "Mont-Semi", BLANCO, W - 2 * M, 1.2)


def subtitulo(c, y, t):
    c.setStrokeColor(DORADO); c.setLineWidth(1); c.line(M, y + 16, M + 28, y + 16)
    return texto(c, M, y, t, 16, "Bebas", CELESTE) - 4


def pie(c, n):
    c.setStrokeColor(BORDE); c.setLineWidth(0.6); c.line(M, 44, W - M, 44)
    c.setFillColor(SECUNDARIO); c.setFont("Mont", 8)
    c.drawString(M, 30, f"Argentina Dorada · @argentinadorada · {MAIL}")
    c.setFont("Bebas", 11); c.drawRightString(W - M, 30, f"{n:02d}")


def portada(c, k):
    fondo(c)
    corte = H * 0.30
    curvas(c, 0, corte, W * 0.5, H - corte)
    foto(c, "portada", W * 0.5, corte + 1, W * 0.5, H - corte - 1, foco=(0.45, 0.42), radio=0)
    if LOGO.exists():
        c.drawImage(str(LOGO), M, H - M - 84, 84, 84, mask="auto")
    col = W * 0.5 - M - 24
    y = H - 290
    texto(c, M, y, "MEDIA KIT · " + str(datetime.now().year), 19, "Bebas", CELESTE)
    c.setStrokeColor(DORADO); c.setLineWidth(1.6); c.line(M, y - 16, M + 56, y - 16)
    y = texto(c, M, y - 54, "El deporte argentino de selecciones, todos los días.", 28, "Mont-Semi", BLANCO, col, 1.2)
    texto(c, M, y - 10, "Resultados, medallas e historias de los deportistas argentinos, con foco en los deportes olímpicos que casi nadie cubre.", 11, "Mont", TEXTO, col, 1.55)
    c.setStrokeColor(DORADO); c.setLineWidth(0.8); c.line(M, corte - 22, W - M, corte - 22)
    c.setFillColor(BLANCO); c.setFont("Bebas", 84); c.drawString(M, corte - 120, num(k["seg"]))
    texto(c, M, corte - 144, "seguidores en Instagram", 13, "Mont", SECUNDARIO)
    hoy = datetime.now()
    texto(c, M, 40, f"@{k['usuario']} · datos de {MESES[hoy.month - 1]} de {hoy.year}", 9, "Mont", SECUNDARIO)
    c.showPage()


def numeros(c, k):
    fondo(c)
    y = titulo(c, H - M - 16, "LOS NÚMEROS", "Últimos 30 días en Instagram")
    y = texto(c, M, y - 2, "Datos oficiales de la cuenta, actualizados cada semana.", 10.5, "Mont", SECUNDARIO) - 14
    tarjetas = [
        (num(k["seg"]), "seguidores", True),
        (num(k["alcance_prom"]), "personas alcanzadas por posteo, en promedio", False),
        (num(k["vistas_mes"]), "visualizaciones en el mes", False),
        (num(k["inter_mes"]), "interacciones en el mes (me gusta, comentarios, guardados y compartidos)", False),
        (num(k["posteos_mes"]), "publicaciones en el mes", False),
        (num(k["top"][0].get("reach") or 0) if k["top"] else "—", "personas alcanzadas por el posteo más visto", False),
    ]
    gap = 12; tw, th = (W - 2 * M - gap) / 2, 92
    for i, (n, et, oro) in enumerate(tarjetas):
        x = M + (i % 2) * (tw + gap); yy = y - (i // 2) * (th + gap) - th
        c.setFillColor(SUPERFICIE); c.setStrokeColor(BORDE); c.setLineWidth(0.6); c.roundRect(x, yy, tw, th, 8, stroke=1, fill=1)
        c.setFillColor(DORADO if oro else BLANCO); c.setFont("Bebas", 40); c.drawString(x + 18, yy + th - 46, n)
        texto(c, x + 18, yy + th - 64, et, 8.8, "Mont", SECUNDARIO, tw - 34, 1.35)
    y = y - 3 * (th + gap) - 26

    demo = k["demo"]
    if demo:
        y = subtitulo(c, y, "QUIÉNES NOS SIGUEN")
        paises = demo.get("country") or {}
        if paises:
            ar = paises.get("AR", 0) / (sum(paises.values()) or 1) * 100
            y = texto(c, M, y, f"País: Argentina {ar:.0f}%, el resto es comunidad argentina y fans del deporte en el exterior", 10, "Mont", TEXTO, W - 2 * M) - 1
        ciudades = sorted((demo.get("city") or {}).items(), key=lambda kv: -kv[1])[:5]
        if ciudades:
            y = texto(c, M, y, "Ciudades principales: " + ", ".join("CABA" if "Autónoma" in n else n.split(",")[0] for n, _ in ciudades), 10, "Mont", TEXTO, W - 2 * M) - 1
        for et, clave in (("Edad", "age"), ("Género", "gender")):
            vals = sorted((demo.get(clave) or {}).items(), key=lambda kv: -kv[1])[:4]
            tot = sum((demo.get(clave) or {}).values()) or 1
            if vals:
                linea = " · ".join(f"{({'F': 'Mujeres', 'M': 'Varones', 'U': 'Sin dato'}).get(a, a)} {v / tot * 100:.0f}%" for a, v in vals)
                y = texto(c, M, y, f"{et}: {linea}", 10, "Mont", TEXTO, W - 2 * M) - 1
        y -= 16

    y = subtitulo(c, y, "DÓNDE ESTAMOS")
    y = texto(c, M, y, " · ".join(REDES) + " · y nuestra web", 10, "Mont", TEXTO, W - 2 * M) - 16

    if k["top"]:
        y = subtitulo(c, y, "LO QUE MÁS SE VIO")
        for p in k["top"]:
            primera = limpio((p.get("caption") or "").split("\n")[0])[:110] or "Publicación"
            y = texto(c, M, y, primera, 10, "Mont-Semi", BLANCO, W - 2 * M, 1.3)
            y = texto(c, M, y, f"{num(p.get('reach') or 0)} personas alcanzadas · {num(p['_i'])} interacciones", 9, "Mont", SECUNDARIO) - 7
    pie(c, 2)
    c.showPage()


def oferta(c, k):
    fondo(c)
    y = titulo(c, H - M - 16, "TRABAJEMOS JUNTOS", "Formatos para marcas, federaciones y organizadores")
    y = texto(c, M, y - 2, "Para llegar a la comunidad del deporte olímpico argentino, con nuestra línea gráfica y nuestra voz.", 10.5, "Mont", SECUNDARIO, W - 2 * M) - 22
    for i, (t, d) in enumerate(OFERTA, 1):
        c.setStrokeColor(BORDE); c.setLineWidth(0.6); c.line(M, y + 18, W - M, y + 18)
        c.setFillColor(DORADO); c.setFont("Bebas", 26); c.drawString(M, y - 10, f"{i:02d}")
        y2 = texto(c, M + 46, y, t, 13, "Mont-Semi", BLANCO)
        y = texto(c, M + 46, y2 - 1, d, 10, "Mont", TEXTO, W - 2 * M - 46, 1.45) - 16
    # galería de fotos propias, de distintos tamaños
    gh, g = 168, 8
    y -= 4
    ancho = W - 2 * M; izq = ancho * 0.58
    foto(c, "handball", M, y - gh, izq, gh, foco=(0.5, 0.35))
    dx = M + izq + g; dw = ancho - izq - g; mh = (gh - g) / 2
    foto(c, "ciclismo", dx, y - mh, dw, mh, foco=(0.55, 0.45))
    foto(c, "hockey", dx, y - gh, (dw - g) / 2, mh, foco=(0.3, 0.5))
    foto(c, "bmx", dx + (dw - g) / 2 + g, y - gh, (dw - g) / 2, mh, foco=(0.2, 0.4))
    y -= gh + 18
    c.setFillColor(SUPERFICIE); c.setStrokeColor(BORDE); c.roundRect(M, y - 96, W - 2 * M, 96, 10, stroke=1, fill=1)
    c.setStrokeColor(DORADO); c.setLineWidth(1.4); c.line(M + 24, y - 22, M + 68, y - 22)
    texto(c, M + 24, y - 48, "HABLEMOS", 24, "Bebas", BLANCO)
    texto(c, M + 24, y - 72, f"{MAIL}  ·  Instagram: @argentinadorada", 11, "Mont", TEXTO)
    pie(c, 3)
    c.showPage()


def main():
    k = datos()
    if not k["seg"]:
        print("Sin datos de Instagram todavía: no armo el media kit.")
        return
    registrar_fuentes()
    c = canvas.Canvas(str(SALIDA), pagesize=A4)
    c.setTitle("Media kit – Argentina Dorada"); c.setAuthor("Argentina Dorada")
    portada(c, k); numeros(c, k); oferta(c, k)
    c.save()
    print("Media kit listo:", SALIDA)


if __name__ == "__main__":
    main()
