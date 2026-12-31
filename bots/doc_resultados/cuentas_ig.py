"""Cuentas de Instagram que aparecen en los textos del Doc, con el nombre de la persona que tienen al lado.

"Delfina Arancibia (https://www.instagram.com/arancibiadelfi_/)", "Marcos Darman (@darmanmarcos)" y "Clara Baiocchi @claritabaiocchi"
dan lo mismo: ("Delfina Arancibia", "arancibiadelfi_")…  Si no hay un nombre claro al lado, el nombre va vacío.
"""
import re

MAY = "A-ZÁÉÍÓÚÑÜ"
PALABRA = rf"[{MAY}][\w'’.-]*[\w]"
CUENTA = re.compile(r"(?<![\w./@])@([A-Za-z0-9._]{3,30})")
# de 2 a 5 palabras con mayúscula, con "de", "del", "la" en el medio: "Benjamin Nicolas Fernandez De Landa"
NOMBRE = re.compile(rf"({PALABRA}(?:\s+(?:(?:de|del|la|las|los|di|da)\s+)*{PALABRA}){{1,4}})$")
# palabras que suelen ir pegadas antes del nombre y no son parte de él
SOBRAN = set("compitio compitieron compite compiten participa participan equipo seleccion argentina argentino masculino femenino masculina femenina mixto junior juvenil senior "
             "sub final slalom giant open master en el la los las y con de para por solo ice dance dobles singles individual categoria peso minimo minimosca "
             "tiro rapido copa mundial atleta deportista capitan capitana entrenador entrenadora foto fotos etiquetar tambien".split())
ACCION = re.compile(rf"^\W*({PALABRA}(?:\s+{PALABRA}){{1,3}})\s+(?:se\s+(?:consagr|qued|llev|subi)|logr|gan[oó]|obtuv|termin|fue\s|sum[oó])", re.U)
NO_CUENTAS = {"p", "reel", "reels", "tv", "explore", "stories", "argentinadorada"}


def _llano(t):
    return t.lower().translate(str.maketrans("áéíóúüñ", "aeiouun"))


def _nombre(antes):
    t = re.sub(r"\*\*", "", antes)
    t = re.sub(r"\s*[“\"”][^“\"”]{1,30}[“\"”]", "", t)          # Florencia "La Avispa" López
    t = re.sub(r"[\s(\[]*$", "", t)
    t = re.sub(r"\s*\([^()]{1,12}\)$", "", t).strip()          # Santiago Lange (C)
    m = NOMBRE.search(t)
    if not m:
        return ""
    ps = m.group(1).split()
    while ps and (_llano(ps[0]) in SOBRAN or (ps[0].isupper() and len(ps[0]) > 2)):
        ps.pop(0)
    if len(ps) < 2 or any(p.isupper() and len(p.strip(".")) > 2 for p in ps) or _llano(ps[-1]) in SOBRAN:
        return ""
    return " ".join(ps)


def en_partes(partes):
    """[(nombre o "", usuario)] de un renglón del Doc."""
    texto = ""
    for p in partes or []:
        t, href = p.get("t") or "", p.get("href") or ""
        m = re.search(r"instagram\.com/([A-Za-z0-9._]{3,30})", href)
        if m:
            t = f"@{m[1]}" if re.match(r"\s*(@|https?:|(www\.)?instagram)", t) else f"{t} @{m[1]}"
        texto += t
    return en_texto(texto)


def en_texto(texto):
    texto = re.sub(r"https?://(?:www\.)?instagram\.com/([A-Za-z0-9._]{3,30})/?(?:\?\S*)?", r"@\1", texto)
    hallados, sal = list(CUENTA.finditer(texto)), []
    for m in hallados:
        usuario = m[1].strip(".")
        if usuario.lower() in NO_CUENTAS or re.search(r"youtu\S*$", texto[:m.start()]):
            continue
        nombre = _nombre(texto[:m.start()])
        if not nombre and len(hallados) == 1:                   # "Franco Militello se consagró CAMPEÓN (@militello_franco)"
            a = ACCION.match(texto.replace("**", ""))
            nombre = _nombre(a.group(1)) if a else ""
        sal.append((nombre, usuario))
    return sal
