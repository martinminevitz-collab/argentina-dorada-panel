"""NÚMEROS DE INSTAGRAM – Argentina Dorada
Una vez por día baja las estadísticas de la cuenta de Instagram de AD (API oficial con login de Instagram, gratis)
y las guarda en data/ig-stats.json. El panel las muestra en la pestaña "📊 Números".
Sin IA, cero tokens. La llave va en el secreto IG_TOKEN de GitHub (nunca en el código).

Para probarlo:  IG_TOKEN=... python -m bots.instagram_stats.main
"""
import os
import sys

import requests

from bots.comun import guardar

API = "https://graph.instagram.com"
HOSTS = ["https://graph.instagram.com", "https://graph.facebook.com/v24.0"]  # la llave nueva ("Unified login") puede ser de uno u otro
ARCHIVO = guardar.DATA / "ig-stats.json"
MAX_POSTEOS = 100          # últimos posteos que se miran
DIAS_HISTORIAL = 400       # cuántos días de seguidores se guardan
METRICAS = ["reach", "views", "saved", "shares", "total_interactions", "likes", "comments"]


def pedir(ruta, token, **params):
    r = requests.get(f"{API}/{ruta}", params={**params, "access_token": token}, timeout=30)
    datos = r.json() if r.content else {}
    if r.status_code != 200:
        raise RuntimeError(datos.get("error", {}).get("message", f"HTTP {r.status_code}"))
    return datos


def insights_posteo(mid, token, errores):
    """Pide todas las métricas juntas; si Instagram rechaza alguna (según el tipo de posteo), las pide de a una."""
    def leer(d):
        return {x["name"]: (x.get("values") or [{}])[0].get("value") for x in d.get("data", [])}
    try:
        return leer(pedir(f"{mid}/insights", token, metric=",".join(METRICAS)))
    except RuntimeError:
        out = {}
        for m in METRICAS:
            try:
                out.update(leer(pedir(f"{mid}/insights", token, metric=m)))
            except RuntimeError as e:
                if len(errores) < 5:
                    errores.append(f"{m}: {e}")
        return out


def revisar_alertas(posteos, alertas):
    """Posteo de las últimas 48 h que va al doble (o más) del alcance normal → alerta (una sola vez por posteo).
    Si existe el secreto NTFY_TOPIC, además manda un aviso al celu con la app gratis ntfy."""
    from datetime import datetime, timezone
    ahora = datetime.now(timezone.utc)
    edad = lambda p: (ahora - datetime.strptime(p["timestamp"], "%Y-%m-%dT%H:%M:%S%z")).total_seconds() / 3600
    viejos = sorted((p.get("reach") or 0) for p in posteos if edad(p) > 48)[:60] or [0]
    normal = sorted(viejos)[len(viejos) // 2]  # mediana: el alcance "de siempre"
    ya = {a["id"] for a in alertas}
    topic = os.environ.get("NTFY_TOPIC", "").strip()
    for p in posteos:
        r = p.get("reach") or 0
        if p["id"] in ya or edad(p) > 48 or not normal or r < 2 * normal or r < 300:
            continue
        a = {"id": p["id"], "cuando": guardar.ahora().isoformat(timespec="minutes"), "texto": (p.get("caption") or "").split("\n")[0][:120],
             "alcance": r, "veces": round(r / normal, 1), "horas": round(edad(p)), "link": p.get("permalink")}
        alertas.append(a)
        print("🔥 Alerta:", a["texto"], a["veces"], "veces lo normal")
        if topic:
            try:
                requests.post(f"https://ntfy.sh/{topic}", data=f"{a['texto']}\nVa {a['veces']}x de lo normal ({r} personas en {a['horas']} h). Aprovechalo: historia, responder comentarios.".encode(),
                              headers={"Title": "Posteo que explota en IG", "Tags": "fire", "Click": a["link"] or ""}, timeout=15)
            except requests.RequestException as e:
                print("ntfy →", e)
    return alertas[-30:]


def facebook(token, previo):
    """Página de Facebook de AD (con la misma llave): seguidores, posteos recientes con reacciones/comentarios/compartidos
    y, si la llave tiene el permiso read_insights, alcance. Si algo falla, no frena lo de Instagram."""
    fb = {"errores": []}
    try:
        d = requests.get("https://graph.facebook.com/v24.0/me/accounts", params={"fields": "id,name,access_token,instagram_business_account", "access_token": token}, timeout=30).json()
        pag = next((p for p in d.get("data", []) if p.get("instagram_business_account")), None)
        if not pag and "error" in d:  # llave de página (no vence): "me" ya es la página
            yo = requests.get("https://graph.facebook.com/v24.0/me", params={"fields": "id,name,instagram_business_account", "access_token": token}, timeout=30).json()
            if yo.get("instagram_business_account"):
                pag = {**yo, "access_token": token}
        if not pag:
            return {"errores": ["No encontré la página de Facebook"]}
        pt, pid, base = pag["access_token"], pag["id"], "https://graph.facebook.com/v24.0"
        def fbget(ruta, **params):
            r = requests.get(f"{base}/{ruta}", params={**params, "access_token": pt}, timeout=30).json()
            if "error" in r:
                raise RuntimeError(r["error"].get("message", "error"))
            return r
        info = fbget(pid, fields="name,followers_count,fan_count")
        fb.update({"nombre": info.get("name"), "seguidores": info.get("followers_count") or info.get("fan_count")})
        posts = fbget(f"{pid}/posts", fields="message,created_time,permalink_url,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)", limit=50).get("data", [])
        fb["posteos"] = [{
            "texto": (p.get("message") or "")[:300], "fecha": p.get("created_time"), "link": p.get("permalink_url"),
            "reacciones": p.get("reactions", {}).get("summary", {}).get("total_count", 0),
            "comentarios": p.get("comments", {}).get("summary", {}).get("total_count", 0),
            "compartidos": p.get("shares", {}).get("count", 0),
        } for p in posts]
        # alcance por posteo (necesita read_insights). Meta cambió los nombres: se prueba con el primero que ande
        metrica, ultimo_error = None, None
        for m in ("post_total_media_view_unique", "post_media_view", "post_impressions_unique"):
            if not posts:
                break
            try:
                fbget(f"{posts[0]['id']}/insights", metric=m); metrica = m; break
            except RuntimeError as e:
                ultimo_error = e
        if metrica:
            fb["metrica_alcance"] = metrica
            for p, crudo in zip(fb["posteos"][:25], posts[:25]):
                try:
                    ins = fbget(f"{crudo['id']}/insights", metric=metrica).get("data", [])
                    if ins:
                        v = (ins[0].get("values") or [{}])[0].get("value")
                        p["alcance"] = sum(v.values()) if isinstance(v, dict) else v
                except RuntimeError:
                    pass
        elif ultimo_error:
            fb["errores"].append(f"alcance: {ultimo_error}")
    except Exception as e:  # noqa: BLE001
        fb["errores"].append(str(e))
    hoy = guardar.ahora().strftime("%Y-%m-%d")
    hist = [h for h in (previo.get("facebook") or {}).get("historial", []) if h.get("fecha") != hoy]
    if fb.get("seguidores"):
        hist.append({"fecha": hoy, "seguidores": fb["seguidores"]})
    fb["historial"] = sorted(hist, key=lambda h: h["fecha"])[-DIAS_HISTORIAL:]
    return fb


def threads(previo):
    """Threads de AD (llave aparte: secreto THREADS_TOKEN). Seguidores, vistas y posteos recientes con sus números."""
    tok = os.environ.get("THREADS_TOKEN", "").strip()
    if not tok:
        return None
    base, th = "https://graph.threads.net/v1.0", {"errores": []}
    def tget(ruta, **params):
        r = requests.get(f"{base}/{ruta}", params={**params, "access_token": tok}, timeout=30).json()
        if "error" in r:
            raise RuntimeError(r["error"].get("message", "error"))
        return r
    try:
        th["usuario"] = tget("me", fields="id,username").get("username")
        try:
            d = tget("me/threads_insights", metric="followers_count")
            th["seguidores"] = ((d.get("data") or [{}])[0].get("total_value") or {}).get("value")
        except RuntimeError as e:
            th["errores"].append(f"seguidores: {e}")
        posts = tget("me/threads", fields="id,text,timestamp,permalink,media_type,is_quote_post", limit=50).get("data", [])
        th["posteos"] = []
        for p in posts:
            fila = {"texto": (p.get("text") or "")[:300], "fecha": p.get("timestamp"), "link": p.get("permalink"), "tipo": p.get("media_type")}
            try:
                ins = tget(f"{p['id']}/insights", metric="views,likes,replies,reposts,quotes,shares").get("data", [])
                for m in ins:
                    fila[m["name"]] = (m.get("values") or [{}])[0].get("value", (m.get("total_value") or {}).get("value"))
            except RuntimeError as e:
                if len(th["errores"]) < 3:
                    th["errores"].append(f"posteo: {e}")
            th["posteos"].append(fila)
    except Exception as e:  # noqa: BLE001
        th["errores"].append(str(e))
    hoy = guardar.ahora().strftime("%Y-%m-%d")
    hist = [h for h in (previo.get("threads") or {}).get("historial", []) if h.get("fecha") != hoy]
    if th.get("seguidores"):
        hist.append({"fecha": hoy, "seguidores": th["seguidores"]})
    th["historial"] = sorted(hist, key=lambda h: h["fecha"])[-DIAS_HISTORIAL:]
    return th


def main():
    global API
    token = os.environ.get("IG_TOKEN", "").strip().strip('"').strip("'").replace(" ", "").replace("\n", "")
    print(f"Llave: empieza con {token[:3]!r}, {len(token)} letras")  # solo para diagnóstico, no muestra la llave
    if not token:
        print("Falta el secreto IG_TOKEN: no hago nada.")
        return 0
    previo = guardar.leer(ARCHIVO, {})
    errores = []
    hoy = guardar.ahora().strftime("%Y-%m-%d")

    cuenta, ig = None, "me"
    campos = "username,name,followers_count,follows_count,media_count"
    if not token.startswith("EAA"):  # llave de Instagram (las de Facebook y de página empiezan con EAA)
        cuenta = pedir("me", token, fields="user_id," + campos)
    else:  # llave de Facebook ("Unified login"): buscar la cuenta de Instagram a la que da acceso
        API = HOSTS[1]
        try:  # si se entró con la cuenta de Instagram, "me" ya es la cuenta
            cuenta = pedir("me", token, fields=campos)
        except RuntimeError as e:
            print("me (Instagram) →", e)
        if not cuenta:  # la llave dice a qué cuentas da permiso (granular_scopes → target_ids)
            try:
                dbg = pedir("debug_token", token, input_token=token).get("data", {})
                print("Permisos:", ", ".join(x.get("scope", "") + ("(" + str(len(x.get("target_ids") or [])) + ")" if x.get("target_ids") else "") for x in dbg.get("granular_scopes", [])))
                for x in dbg.get("granular_scopes", []):
                    for t in x.get("target_ids") or []:
                        if cuenta:
                            break
                        try:
                            cuenta = pedir(t, token, fields=campos); ig = t
                        except RuntimeError:
                            pass
            except RuntimeError as e:
                print("debug_token →", e)
            for ruta, f in (("me", "id"), ("me", "username"), ("me", "user_id"), ("me/permissions", None)):
                try:
                    d = pedir(ruta, token, **({"fields": f} if f else {}))
                    print("Diag", ruta, f, "→", "OK" if ruta == "me" else [x.get("permission") + ":" + x.get("status", "") for x in d.get("data", [])])
                except RuntimeError as e:
                    print("Diag", ruta, f, "→", e)
        caminos = [] if cuenta else [
            ("me", "instagram_business_account{id}", lambda d: [d.get("instagram_business_account", {}).get("id")]),
            ("me/accounts", "instagram_business_account{id}", lambda d: [x.get("instagram_business_account", {}).get("id") for x in d.get("data", [])]),
            ("me/businesses", "instagram_business_accounts{id},owned_instagram_accounts{id}", lambda d: [y.get("id") for x in d.get("data", []) for k in ("instagram_business_accounts", "owned_instagram_accounts") for y in x.get(k, {}).get("data", [])]),
        ]
        for ruta, f, sacar in caminos:
            try:
                ids = [i for i in sacar(pedir(ruta, token, fields=f)) if i]
                print(ruta, "→", len(ids), "cuentas de Instagram")
                if ids:
                    ig = ids[0]
                    break
            except RuntimeError as e:
                print(ruta, "→", e)
        if not cuenta:
            try:
                cuenta = pedir(ig, token, fields=campos)
            except RuntimeError as e:
                raise RuntimeError(f"La llave es de Facebook y no da acceso a Instagram. Generala de nuevo entrando con la cuenta de Instagram de AD ({e})")
    print("Conectado:", API)

    # posteos con sus números
    posteos = []
    d = pedir(f"{ig}/media", token, fields="id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count", limit=50)
    while True:
        posteos += d.get("data", [])
        sig = d.get("paging", {}).get("next")  # el link "next" ya trae la llave
        if not sig or len(posteos) >= MAX_POSTEOS:
            break
        d = requests.get(sig, timeout=30).json()
    posteos = posteos[:MAX_POSTEOS]
    for p in posteos:
        p.update({k: v for k, v in insights_posteo(p["id"], token, errores).items() if v is not None})
        p["caption"] = (p.get("caption") or "")[:600]

    # alcance de la cuenta de ayer y horario de los seguidores (si Instagram lo da)
    extra = {}
    try:
        d = pedir(f"{ig}/insights", token, metric="reach,views,profile_views,accounts_engaged", period="day", metric_type="total_value")
        extra = {x["name"]: x.get("total_value", {}).get("value") for x in d.get("data", [])}
    except RuntimeError as e:
        errores.append(f"cuenta: {e}")
    online = previo.get("online_seguidores")
    try:
        d = pedir(f"{ig}/insights", token, metric="online_followers", period="lifetime")
        vals = (d.get("data") or [{}])[0].get("values") or []
        if vals and vals[-1].get("value"):
            online = vals[-1]["value"]
    except RuntimeError as e:
        errores.append(f"online_followers: {e}")

    demografia = previo.get("demografia") or {}
    for corte in ("age", "gender", "city", "country"):
        for extra_p in ({}, {"timeframe": "this_month"}):
            try:
                d = pedir(f"{ig}/insights", token, metric="follower_demographics", period="lifetime", metric_type="total_value", breakdown=corte, **extra_p)
                res = ((d.get("data") or [{}])[0].get("total_value", {}).get("breakdowns") or [{}])[0].get("results") or []
                if res:
                    demografia[corte] = {r["dimension_values"][0]: r["value"] for r in res}
                break
            except RuntimeError as e:
                if extra_p:
                    errores.append(f"demografía {corte}: {e}")

    vence = None  # cuándo vence la llave (0 = nunca, como las llaves de página)
    try:
        dt = requests.get("https://graph.facebook.com/v24.0/debug_token", params={"input_token": token, "access_token": token}, timeout=30).json().get("data", {})
        vence = dt.get("data_access_expires_at") if dt.get("expires_at") == 0 else dt.get("expires_at")
        vence = 0 if dt.get("expires_at") == 0 else vence
    except Exception:  # noqa: BLE001
        pass

    historial = [h for h in previo.get("historial", []) if h.get("fecha") != hoy]
    historial.append({"fecha": hoy, "seguidores": cuenta.get("followers_count"), "siguiendo": cuenta.get("follows_count"),
                      "posteos": cuenta.get("media_count"), **{k: v for k, v in extra.items() if v is not None}})
    historial = sorted(historial, key=lambda h: h["fecha"])[-DIAS_HISTORIAL:]

    alertas = revisar_alertas(posteos, previo.get("alertas", []))

    guardar.escribir(ARCHIVO, {
        "alertas": alertas,
        "actualizado": guardar.ahora().isoformat(timespec="minutes"),
        "token_desde": previo.get("token_desde") or hoy,
        "token_vence": vence,
        "cuenta": {k: cuenta.get(k) for k in ("username", "name", "followers_count", "follows_count", "media_count")},
        "historial": historial,
        "posteos": posteos,
        "online_seguidores": online,
        "demografia": demografia,
        "facebook": facebook(token, previo) if token.startswith("EAA") else None,
        "threads": threads(previo),
        "errores": errores,
    })
    print(f"@{cuenta.get('username')}: {cuenta.get('followers_count')} seguidores, {len(posteos)} posteos. Avisos: {len(errores)}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:  # que el panel se entere si la llave venció
        previo = guardar.leer(ARCHIVO, {})
        previo["error_llave"] = f"{guardar.ahora():%Y-%m-%d}: {e}"
        guardar.escribir(ARCHIVO, previo)
        print("ERROR:", e)
        sys.exit(0)
