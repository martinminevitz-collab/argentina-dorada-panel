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

AZUL, CELESTE, SOL, TINTA, PAPEL, GRIS = (HexColor(c) for c in ("#1A5E9A", "#4FB3E8", "#F2B632", "#0F1F2E", "#F6F3EC", "#5B6675"))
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


def limpio(t):  # Helvetica no tiene emojis: se sacan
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


def texto(c, x, y, s, size=11, font="Helvetica", color=TINTA, ancho=None, interlinea=1.35):
    c.setFont(font, size); c.setFillColor(color)
    lineas = simpleSplit(s, font, size, ancho) if ancho else [s]
    for ln in lineas:
        c.drawString(x, y, ln); y -= size * interlinea
    return y


def pie(c, n):
    c.setFillColor(GRIS); c.setFont("Helvetica", 8.5)
    c.drawString(M, 28, f"Argentina Dorada · @argentinadorada · {MAIL}")
    c.drawRightString(W - M, 28, str(n))


def portada(c, k):
    c.setFillColor(TINTA); c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setFillColor(AZUL); c.rect(0, 0, W, H * 0.36, stroke=0, fill=1)
    if LOGO.exists():
        c.drawImage(str(LOGO), M, H - M - 120, 120, 120, mask="auto")
    c.setFillColor(SOL); c.setFont("Helvetica-Bold", 13); c.drawString(M, H - 230, "MEDIA KIT")
    y = texto(c, M, H - 290, "El deporte argentino", 40, "Helvetica-Bold", PAPEL)
    y = texto(c, M, y - 4, "de selecciones,", 40, "Helvetica-Bold", PAPEL)
    texto(c, M, y - 4, "todos los días.", 40, "Helvetica-Bold", SOL)
    texto(c, M, H * 0.36 + 40, "Resultados, medallas e historias de los deportistas argentinos, con foco en los deportes olímpicos que casi nadie cubre.", 13, "Helvetica", PAPEL, W - 2 * M)
    c.setFillColor(PAPEL); c.setFont("Helvetica-Bold", 54); c.drawString(M, H * 0.36 - 110, num(k["seg"]))
    c.setFont("Helvetica", 14); c.drawString(M, H * 0.36 - 135, "seguidores en Instagram")
    hoy = datetime.now()
    c.setFont("Helvetica", 10); c.setFillColor(HexColor("#CFE3F5"))
    c.drawString(M, 40, f"@{k['usuario']} · datos de {MESES[hoy.month - 1]} de {hoy.year}")
    c.showPage()


def numeros(c, k):
    c.setFillColor(PAPEL); c.rect(0, 0, W, H, stroke=0, fill=1)
    y = texto(c, M, H - M - 10, "Los números", 28, "Helvetica-Bold", TINTA)
    y = texto(c, M, y - 2, "Últimos 30 días en Instagram. Datos oficiales de la cuenta, actualizados cada semana.", 11, "Helvetica", GRIS, W - 2 * M)
    tarjetas = [
        (num(k["seg"]), "seguidores"),
        (num(k["alcance_prom"]), "personas alcanzadas por posteo, en promedio"),
        (num(k["vistas_mes"]), "visualizaciones en el mes"),
        (num(k["inter_mes"]), "interacciones en el mes (me gusta, comentarios, guardados y compartidos)"),
        (num(k["posteos_mes"]), "publicaciones en el mes"),
        (num(k["top"][0].get("reach") or 0) if k["top"] else "—", "personas alcanzadas por nuestro posteo más visto del período"),
    ]
    tw, th, gap = (W - 2 * M - 16) / 2, 96, 16
    y0 = y - 24
    for i, (n, et) in enumerate(tarjetas):
        x = M + (i % 2) * (tw + gap); yy = y0 - (i // 2) * (th + gap) - th
        c.setFillColor(HexColor("#FFFFFF")); c.roundRect(x, yy, tw, th, 10, stroke=0, fill=1)
        c.setFillColor(SOL if i == 0 else AZUL); c.rect(x, yy + 14, 4, th - 28, stroke=0, fill=1)
        c.setFillColor(TINTA); c.setFont("Helvetica-Bold", 30); c.drawString(x + 20, yy + th - 44, n)
        texto(c, x + 20, yy + th - 64, et, 10, "Helvetica", GRIS, tw - 36, 1.25)
    y = y0 - 3 * (th + gap) - 18

    demo = k["demo"]
    if demo:
        y = texto(c, M, y, "Quiénes nos siguen", 16, "Helvetica-Bold", TINTA) - 4
        paises = demo.get("country") or {}
        if paises:
            ar = paises.get("AR", 0) / (sum(paises.values()) or 1) * 100
            y = texto(c, M, y, f"País: Argentina {ar:.0f}% · el resto, comunidad argentina y fans del deporte en el exterior", 10.5, "Helvetica", TINTA, W - 2 * M) - 2
        ciudades = sorted((demo.get("city") or {}).items(), key=lambda kv: -kv[1])[:5]
        if ciudades:
            y = texto(c, M, y, "Ciudades principales: " + ", ".join(n.split(",")[0].replace("Buenos Aires", "CABA") if "Autónoma" in n else n.split(",")[0] for n, _ in ciudades), 10.5, "Helvetica", TINTA, W - 2 * M) - 2
        for titulo, clave in (("Edad", "age"), ("Género", "gender")):
            vals = sorted((demo.get(clave) or {}).items(), key=lambda kv: -kv[1])[:4]
            if not vals:
                continue
            tot = sum((demo.get(clave) or {}).values()) or 1
            linea = " · ".join(f"{({'F': 'Mujeres', 'M': 'Varones', 'U': 'Sin dato'}).get(a, a)} {v / tot * 100:.0f}%" for a, v in vals)
            y = texto(c, M, y, f"{titulo}: {linea}", 10.5, "Helvetica", TINTA, W - 2 * M) - 2
        y -= 10

    y = texto(c, M, y, "Dónde estamos", 16, "Helvetica-Bold", TINTA) - 2
    y = texto(c, M, y, " · ".join(REDES) + " · y nuestra web", 10.5, "Helvetica", TINTA, W - 2 * M) - 14

    if k["top"]:
        y = texto(c, M, y, "Lo que más se vio", 16, "Helvetica-Bold", TINTA) - 4
        for p in k["top"]:
            primera = limpio((p.get("caption") or "").split("\n")[0])[:110] or "Publicación"
            y = texto(c, M + 12, y, "• " + primera, 10.5, "Helvetica-Bold", TINTA, W - 2 * M - 12, 1.25)
            y = texto(c, M + 22, y, f"{num(p.get('reach') or 0)} personas alcanzadas · {num(p['_i'])} interacciones", 9.5, "Helvetica", GRIS) - 6
    pie(c, 2)
    c.showPage()


def oferta(c, k):
    c.setFillColor(PAPEL); c.rect(0, 0, W, H, stroke=0, fill=1)
    y = texto(c, M, H - M - 10, "Trabajemos juntos", 28, "Helvetica-Bold", TINTA)
    y = texto(c, M, y - 2, "Formatos pensados para marcas, federaciones y organizadores que quieren llegar a la comunidad del deporte olímpico argentino.", 11, "Helvetica", GRIS, W - 2 * M) - 18
    for i, (t, d) in enumerate(OFERTA, 1):
        c.setFillColor(AZUL); c.circle(M + 12, y - 4, 12, stroke=0, fill=1)
        c.setFillColor(PAPEL); c.setFont("Helvetica-Bold", 11); c.drawCentredString(M + 12, y - 8, str(i))
        y2 = texto(c, M + 36, y, t, 13, "Helvetica-Bold", TINTA)
        y = texto(c, M + 36, y2 - 1, d, 10.5, "Helvetica", GRIS, W - 2 * M - 36, 1.3) - 16
    y -= 6
    c.setFillColor(TINTA); c.roundRect(M, y - 110, W - 2 * M, 110, 12, stroke=0, fill=1)
    texto(c, M + 22, y - 34, "Hablemos", 20, "Helvetica-Bold", SOL)
    texto(c, M + 22, y - 60, MAIL, 13, "Helvetica", PAPEL)
    texto(c, M + 22, y - 82, "Instagram: @argentinadorada", 13, "Helvetica", PAPEL)
    pie(c, 3)
    c.showPage()


def main():
    k = datos()
    if not k["seg"]:
        print("Sin datos de Instagram todavía: no armo el media kit.")
        return
    c = canvas.Canvas(str(SALIDA), pagesize=A4)
    c.setTitle("Media kit – Argentina Dorada"); c.setAuthor("Argentina Dorada")
    portada(c, k); numeros(c, k); oferta(c, k)
    c.save()
    print("Media kit listo:", SALIDA)


if __name__ == "__main__":
    main()
