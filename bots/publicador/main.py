"""PUBLICADOR – Argentina Dorada
Cada 15 minutos mira en la base (Supabase) si hay posteos programados desde el panel y los publica en Instagram
(feed: foto, carrusel o video; historias; reels) y, si se eligió, en la página de Facebook. Threads lo repite solo desde IG.
Después borra las imágenes de la base para no llenarla. Sin IA, cero tokens.
Llave: secreto IG_TOKEN (la misma de "Números de Instagram"). Base: datos públicos de panel/config.js.
"""
import json
import os
import re
import subprocess
import tempfile
import time

import requests

from bots.comun import guardar

FB = "https://graph.facebook.com/v24.0"
CONFIG = (guardar.RAIZ / "panel" / "config.js").read_text(encoding="utf-8")
SB_URL = re.search(r'supabaseUrl:\s*"([^"]+)"', CONFIG).group(1)
SB_KEY = re.search(r'supabaseKey:\s*"([^"]+)"', CONFIG).group(1)
SB = {"apikey": SB_KEY, "Authorization": f"Bearer {SB_KEY}", "Content-Type": "application/json"}
BUCKET = "programados"


class Falla(Exception):
    pass


def g(metodo, ruta, token, **params):
    r = requests.request(metodo, ruta if ruta.startswith("http") else f"{FB}/{ruta}", params={**params, "access_token": token}, timeout=120)
    d = r.json() if r.content else {}
    if r.status_code != 200 or "error" in d:
        raise Falla(d.get("error", {}).get("error_user_msg") or d.get("error", {}).get("message") or f"HTTP {r.status_code}")
    return d


def rpc(nombre, **args):
    r = requests.post(f"{SB_URL}/rest/v1/rpc/{nombre}", headers=SB, data=json.dumps(args), timeout=30)
    if r.status_code >= 300:
        raise Falla(f"Supabase {nombre}: {r.status_code} {r.text[:200]}")
    return r.json() if r.content else None


def url_publica(ruta):
    return f"{SB_URL}/storage/v1/object/public/{BUCKET}/{ruta}"


def cuentas(token):
    """Página de Facebook de AD (con su llave propia) y la cuenta de Instagram unida a ella."""
    try:
        d = g("GET", "me/accounts", token, fields="id,name,access_token,instagram_business_account{id,username}")
        for p in d.get("data", []):
            if p.get("instagram_business_account"):
                return p["instagram_business_account"]["id"], p["id"], p.get("access_token")
    except Falla:  # llave de página (no vence): "me" ya es la página
        yo = g("GET", "me", token, fields="id,instagram_business_account")
        if yo.get("instagram_business_account"):
            return yo["instagram_business_account"]["id"], yo["id"], token
    raise Falla("La llave no da acceso a la página de Facebook con Instagram")


# ---------- Instagram ----------
def esperar(cont, token, max_s=600):
    t0 = time.time()
    while time.time() - t0 < max_s:
        s = g("GET", cont, token, fields="status_code,status").get("status_code")
        if s == "FINISHED":
            return
        if s in ("ERROR", "EXPIRED"):
            raise Falla(f"Instagram no pudo procesar el archivo ({s})")
        time.sleep(8)
    raise Falla("Instagram tardó demasiado en procesar el video")


def preparar_video(url):
    """Si el video no es MP4 (ej. WebM de la compu), se convierte con ffmpeg y se sube directo a Instagram."""
    if url.lower().endswith(".mp4"):
        return None
    tmp = tempfile.mkdtemp()
    ent, sal = os.path.join(tmp, "in"), os.path.join(tmp, "out.mp4")
    open(ent, "wb").write(requests.get(url, timeout=300).content)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", ent, "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-movflags", "+faststart", sal], check=True)
    return sal


def contenedor(ig, token, archivo, **extra):
    url = url_publica(archivo["ruta"])
    if not archivo.get("video"):
        return g("POST", f"{ig}/media", token, image_url=url, **extra)["id"]
    extra.setdefault("media_type", "VIDEO")
    local = preparar_video(url)
    if not local:
        cont = g("POST", f"{ig}/media", token, video_url=url, **extra)["id"]
    else:  # subida directa (resumable)
        cont = g("POST", f"{ig}/media", token, upload_type="resumable", **extra)["id"]
        tam = os.path.getsize(local)
        r = requests.post(f"https://rupload.facebook.com/ig-api-upload/v24.0/{cont}", data=open(local, "rb"),
                          headers={"Authorization": f"OAuth {token}", "offset": "0", "file_size": str(tam)}, timeout=600)
        if r.status_code != 200:
            raise Falla(f"No se pudo subir el video: {r.text[:200]}")
    esperar(cont, token)
    return cont


def etiquetas(texto, con_posicion=True):
    """@cuentas del texto → etiquetas en la imagen (máx. 20), repartidas abajo para no tapar nada. Sin la propia cuenta."""
    vistos = []
    for u in re.findall(r"(?<![\w.])@([A-Za-z0-9._]{1,30})", texto or ""):
        u = u.rstrip(".")
        if u and u.lower() != "argentinadorada" and u.lower() not in [v.lower() for v in vistos]:
            vistos.append(u)
    vistos = vistos[:20]
    if not con_posicion:
        return json.dumps([{"username": u} for u in vistos]) if vistos else None
    n = len(vistos)
    return json.dumps([{"username": u, "x": round((i + 1) / (n + 1), 3), "y": 0.9} for i, u in enumerate(vistos)]) if vistos else None


def con_etiquetas(fn, tags, nota):
    """Intenta con etiquetas; si Instagram rechaza alguna cuenta (no existe, privada…), publica igual sin etiquetas."""
    if not tags:
        return fn({})
    try:
        r = fn({"user_tags": tags}); nota.append(f"{len(json.loads(tags))} etiquetados"); return r
    except Falla as e:
        nota.append(f"sin etiquetas ({e})"); return fn({})


def con_colab(fn, colab, nota):
    """Invita colaboradores (hasta 3); si Instagram rechaza alguno, publica igual sin colaboración."""
    if not colab:
        return fn({})
    try:
        r = fn({"collaborators": json.dumps(colab)}); nota.append("colaboración: " + ", ".join("@" + c for c in colab)); return r
    except Falla as e:
        nota.append(f"sin colaboración ({e})"); return fn({})


def publicar_ig(ig, token, p, nota):
    arch, texto, ids = p["archivos"], p.get("texto") or "", []
    colab = [c.strip().lstrip("@") for c in (p.get("colaboradores") or []) if c and c.strip()][:3]
    if p["tipo"] == "historia":
        for a in arch:  # cada página es una historia, en orden
            c = contenedor(ig, token, a, media_type="STORIES")
            ids.append(g("POST", f"{ig}/media_publish", token, creation_id=c)["id"])
    elif p["tipo"] == "reel" or (len(arch) == 1 and arch[0].get("video")):
        c = con_colab(lambda k: con_etiquetas(lambda t: contenedor(ig, token, arch[0], media_type="REELS", caption=texto, share_to_feed="true", **t, **k), etiquetas(texto, False), nota), colab, nota)
        ids.append(g("POST", f"{ig}/media_publish", token, creation_id=c)["id"])
    elif len(arch) == 1:
        c = con_colab(lambda k: con_etiquetas(lambda t: contenedor(ig, token, arch[0], caption=texto, **t, **k), etiquetas(texto), nota), colab, nota)
        ids.append(g("POST", f"{ig}/media_publish", token, creation_id=c)["id"])
    else:
        # las etiquetas van en la portada (primera imagen); si la primera es video, sin posición
        primero = arch[0]
        tags = etiquetas(texto, not primero.get("video"))
        hijos = [con_etiquetas(lambda t: contenedor(ig, token, primero, is_carousel_item="true", **t), tags, nota)]
        hijos += [contenedor(ig, token, a, is_carousel_item="true") for a in arch[1:10]]
        c = con_colab(lambda k: g("POST", f"{ig}/media", token, media_type="CAROUSEL", children=",".join(hijos), caption=texto, **k)["id"], colab, nota)
        esperar(c, token)
        ids.append(g("POST", f"{ig}/media_publish", token, creation_id=c)["id"])
    try:
        return g("GET", ids[0], token, fields="permalink").get("permalink")
    except Falla:
        return None


# ---------- Facebook (página) ----------
def publicar_fb(pagina, ptoken, p):
    if p["tipo"] == "historia":
        return "historias solo en IG"
    arch, texto = p["archivos"], p.get("texto") or ""
    videos = [a for a in arch if a.get("video")]
    if videos and (p["tipo"] == "reel" or len(arch) == 1):
        g("POST", f"{pagina}/videos", ptoken, file_url=url_publica(videos[0]["ruta"]), description=texto)
        return "ok"
    fotos = [a for a in arch if not a.get("video")]
    if len(fotos) == 1:
        g("POST", f"{pagina}/photos", ptoken, url=url_publica(fotos[0]["ruta"]), message=texto)
    else:
        ids = [g("POST", f"{pagina}/photos", ptoken, url=url_publica(a["ruta"]), published="false")["id"] for a in fotos]
        g("POST", f"{pagina}/feed", ptoken, message=texto, attached_media=json.dumps([{"media_fbid": i} for i in ids]))
    return "ok" + (" (sin los videos del carrusel)" if videos else "")


def borrar_archivos(p):
    rutas = [a["ruta"] for a in p["archivos"]]
    if rutas:
        r = requests.delete(f"{SB_URL}/storage/v1/object/{BUCKET}", headers=SB, data=json.dumps({"prefixes": rutas}), timeout=30)
        print("  archivos borrados" if r.status_code < 300 else f"  no se pudieron borrar los archivos: {r.status_code} {r.text[:150]}")


def main():
    token = os.environ.get("IG_TOKEN", "").strip()
    try:
        pendientes = rpc("bot_tomar_programados") or []
    except Falla as e:
        if "PGRST202" in str(e):
            print("Falta correr supabase/programados.sql en Supabase: no hago nada.")
            return
        raise
    print(f"{len(pendientes)} para publicar")
    if not pendientes:
        return
    if not token:
        for p in pendientes:
            rpc("bot_resultado_programado", p_id=p["id"], p_estado="error", p_resultado="Falta la llave IG_TOKEN en GitHub", p_link=None)
        return
    try:
        ig, pagina, ptoken = cuentas(token)
    except Falla as e:
        for p in pendientes:
            rpc("bot_resultado_programado", p_id=p["id"], p_estado="error", p_resultado=f"Llave: {e}", p_link=None)
        return
    for p in sorted(pendientes, key=lambda x: x["cuando"]):
        print("-", p["tipo"], len(p["archivos"]), "archivo(s), de", p.get("creado_por"))
        notas_ig = []
        try:
            link = publicar_ig(ig, token, p, notas_ig)
        except Exception as e:  # noqa: BLE001
            print("  IG falló:", e)
            rpc("bot_resultado_programado", p_id=p["id"], p_estado="error", p_resultado=f"Instagram: {e}", p_link=None)
            continue
        nota = "Instagram ok" + (f" ({', '.join(notas_ig)})" if notas_ig else "")
        if p.get("facebook"):
            try:
                nota += " · Facebook " + publicar_fb(pagina, ptoken, p)
            except Exception as e:  # noqa: BLE001
                nota += f" · Facebook no: {e}"
        print(" ", nota, link)
        rpc("bot_resultado_programado", p_id=p["id"], p_estado="publicado", p_resultado=nota, p_link=link)
        borrar_archivos(p)


if __name__ == "__main__":
    main()
