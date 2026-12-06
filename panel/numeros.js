// 📊 NÚMEROS: estadísticas de Instagram (data/ig-stats.json, lo baja un bot una vez por día) + ideas automáticas.
// Las ideas salen de reglas fijas (sin IA, gratis). Usa funciones de app.js: sinTildes, listaDeportes, escapar.
(function () {
  const FORMATOS = { REELS: "Reels", CAROUSEL_ALBUM: "Carruseles", IMAGE: "Fotos", VIDEO: "Videos" };
  // temas por palabras del texto del posteo (el primero que coincide gana)
  const TEMAS = [
    ["Mascota", /mascota|tito dorado|nombre (de|para) (la|nuestra) mascota/],
    ["Medallas", /medalla|🥇|🥈|🥉|\boro\b|plata|bronce|podio/],
    ["Clasificados", /clasific/],
    ["Convocatorias y noticias", /convoca|nomina|premio|record|abandera|beca/],
    ["Agenda", /agenda|hoy juega|juegan hoy|se viene|calendario|fixture/],
    ["Resultados", /gano|vencio|cayo|perdio|empato|final|semifinal|cuartos|resultado|termino|finalizo/],
  ];
  const FRANJAS = [[0, 6, "0 a 6 h"], [6, 9, "6 a 9 h"], [9, 12, "9 a 12 h"], [12, 15, "12 a 15 h"], [15, 18, "15 a 18 h"], [18, 21, "18 a 21 h"], [21, 24, "21 a 24 h"]];

  const num = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString("es-AR") : "—");
  const prom = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const interac = (p) => p.total_interactions ?? ((p.like_count || 0) + (p.comments_count || 0) + (p.saved || 0) + (p.shares || 0));
  const alcance = (p) => p.reach ?? p.views ?? 0;
  const horaAR = (p) => (new Date(p.timestamp).getUTCHours() + 21) % 24;
  const dias = (p) => (Date.now() - new Date(p.timestamp)) / 864e5;
  const fecha = (iso) => new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "short" });

  function enriquecer(posteos) {
    const deportes = (typeof listaDeportes === "function" ? listaDeportes() : []).map((d) => [d, sinTildes(d)]).sort((a, b) => b[1].length - a[1].length);
    return posteos.map((p) => {
      const txt = sinTildes(p.caption || "");
      const tema = (TEMAS.find(([, re]) => re.test(txt)) || ["Otros"])[0];
      const dep = deportes.find(([, d]) => d.length > 3 && new RegExp(`(^|[^a-z])#?${d.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, " ?")}([^a-z]|$)`).test(txt));
      return { ...p, formato: FORMATOS[p.media_product_type === "REELS" ? "REELS" : p.media_type] || "Otros", tema, deporte: dep ? dep[0] : "", i: interac(p), a: alcance(p) };
    });
  }

  // agrupa y compara cada grupo contra el promedio general (solo grupos con 2+ posteos)
  function porGrupo(ps, clave, min = 2) {
    const general = prom(ps.map((p) => p.i)) || 1;
    const g = {};
    for (const p of ps) { const k = clave(p); if (k) (g[k] ||= []).push(p); }
    return Object.entries(g).filter(([, xs]) => xs.length >= min)
      .map(([k, xs]) => ({ k, n: xs.length, i: prom(xs.map((p) => p.i)), a: prom(xs.map((p) => p.a)), dif: Math.round((prom(xs.map((p) => p.i)) / general - 1) * 100) }))
      .sort((a, b) => b.i - a.i);
  }

  function barras(titulo, filas, ayuda, unidad = "interacciones promedio") {
    if (!filas.length) return `<section class="nu-caja"><h3>${titulo}</h3><p class="ayuda">Todavía hay pocos posteos para comparar.</p></section>`;
    const max = Math.max(...filas.map((f) => f.i)) || 1;
    return `<section class="nu-caja"><h3>${titulo}</h3>${ayuda ? `<p class="ayuda">${ayuda}</p>` : ""}
      ${filas.map((f) => `<div class="nu-fila"><span class="nu-et">${escapar(f.k)} <small>(${f.n})</small></span>
        <span class="nu-barra"><i style="width:${((f.i / max) * 100).toFixed(1)}%"></i></span>
        <span class="nu-val">${num(f.i)}${f.dif ? ` <small class="${f.dif > 0 ? "sube" : "baja"}">${f.dif > 0 ? "+" : ""}${f.dif}%</small>` : ""}</span></div>`).join("")}
      <p class="nu-pie">${unidad} · entre paréntesis, cuántos posteos</p></section>`;
  }

  function ideas(ps, formatos, temas, franjas, deps, hist) {
    const out = [];
    const f0 = formatos[0], t0 = temas.filter((t) => t.k !== "Otros")[0], h0 = franjas[0], d0 = deps[0];
    if (f0 && f0.dif >= 15) out.push(`Los <b>${f0.k.toLowerCase()}</b> rinden ${f0.dif}% más que el promedio. Hagan más de esos.`);
    if (t0 && t0.dif >= 15) out.push(`Los posteos de <b>${t0.k.toLowerCase()}</b> son los que más mueven (+${t0.dif}%).`);
    const peor = temas.filter((t) => t.k !== "Otros").at(-1);
    if (peor && peor !== t0 && peor.dif <= -30) out.push(`<b>${peor.k}</b> rinde poco (${peor.dif}%). Probá cambiarle el formato (por ejemplo, pasarlo a reel o carrusel).`);
    if (h0) out.push(`El mejor horario hasta ahora: <b>${h0.k}</b> (hora argentina).`);
    if (d0 && d0.dif >= 15) out.push(`<b>${d0.k}</b> es el deporte que más mueve: priorizalo cuando haya resultados.`);
    const semana = ps.filter((p) => dias(p) <= 7).length;
    if (semana < 4) out.push(`Esta semana se publicó ${semana} ${semana === 1 ? "vez" : "veces"}. Con más constancia (1 por día) el algoritmo los muestra más.`);
    const guardados = prom(ps.map((p) => p.saved || 0)), compartidos = prom(ps.map((p) => p.shares || 0));
    if (compartidos > guardados * 1.5 && compartidos > 0) out.push("La gente <b>comparte</b> más de lo que guarda: los posteos de orgullo (medallas, récords) son los que viajan.");
    else if (guardados > compartidos * 1.5 && guardados > 0) out.push("La gente <b>guarda</b> los posteos: el contenido útil (agendas, fixtures, dónde ver) funciona.");
    if (hist.length >= 8) {
      const d = (hist.at(-1).seguidores || 0) - (hist.at(-8).seguidores || 0);
      out.push(d >= 0 ? `Ganaron <b>${num(d)}</b> seguidores en los últimos 7 días.` : `Perdieron <b>${num(-d)}</b> seguidores en 7 días. Fijate qué se publicó esos días.`);
    }
    return out;
  }

  // Facebook (página de AD): seguidores, crecimiento y, si el permiso alcanza, posteos. Comparado con IG.
  function seccionFacebook(fb, segIG, baseIG) {
    if (!fb || !fb.seguidores) return "";
    const h = fb.historial || [], d7 = h.length >= 8 ? fb.seguidores - h.at(-8).seguidores : null;
    const ps = (fb.posteos || []).filter((p) => (Date.now() - new Date(p.fecha)) / 864e5 <= 30);
    const inter = (p) => (p.reacciones || 0) + (p.comentarios || 0) + (p.compartidos || 0);
    const promFB = prom(ps.map(inter)), promIG = prom(baseIG.map((p) => p.i));
    const mejor = [...ps].sort((a, b) => inter(b) - inter(a))[0];
    return `<section class="nu-caja"><h3>Facebook</h3>
      <div class="nu-kpis">
        <div class="nu-kpi"><b>${num(fb.seguidores)}</b><span>seguidores de la página</span>${d7 !== null ? `<small class="${d7 >= 0 ? "sube" : "baja"}">${d7 >= 0 ? "+" : ""}${num(d7)} en 7 días</small>` : ""}</div>
        <div class="nu-kpi"><b>${num(fb.seguidores / segIG * 100)}%</b><span>del tamaño de Instagram</span></div>
        ${ps.some((p) => p.alcance) ? `<div class="nu-kpi"><b>${num(prom(ps.filter((p) => p.alcance).map((p) => p.alcance)))}</b><span>personas alcanzadas por posteo</span><small>en IG: ${num(prom(baseIG.map((p) => p.a)))}</small></div>` : ""}
        ${ps.length ? `<div class="nu-kpi"><b>${num(promFB)}</b><span>interacciones por posteo</span><small>en IG: ${num(promIG)}</small></div>` : ""}
      </div>
      ${mejor ? `<a class="nu-mejor" href="${escapar(mejor.link)}" target="_blank" rel="noopener"><span>${escapar((mejor.texto || "(sin texto)").split("\n")[0].slice(0, 120))}</span><small>Mejor posteo del mes · ${num(inter(mejor))} interacciones${mejor.alcance ? ` · ${num(mejor.alcance)} personas` : ""}</small></a>` : ""}
      ${!ps.length ? `<p class="ayuda">No hubo posteos en Facebook en los últimos 30 días. Con "📅 Programar" + Facebook marcado, se llena solo.</p>` : ""}
    </section>`;
  }

  // Threads: seguidores, vistas e interacciones por posteo (llave aparte THREADS_TOKEN)
  function seccionThreads(th, baseIG) {
    if (!th) return "";
    if (!th.usuario) return `<section class="nu-caja"><h3>Threads</h3><p class="ayuda">No se pudo leer Threads: ${escapar((th.errores || [])[0] || "revisar la llave THREADS_TOKEN")}</p></section>`;
    const h = th.historial || [], d7 = h.length >= 8 && th.seguidores ? th.seguidores - h.at(-8).seguidores : null;
    const ps = (th.posteos || []).filter((p) => (Date.now() - new Date(p.fecha)) / 864e5 <= 30);
    const inter = (p) => (p.likes || 0) + (p.replies || 0) + (p.reposts || 0) + (p.quotes || 0) + (p.shares || 0);
    const mejor = [...ps].sort((a, b) => (b.views || 0) - (a.views || 0))[0];
    return `<section class="nu-caja"><h3>Threads</h3>
      <div class="nu-kpis">
        ${th.seguidores ? `<div class="nu-kpi"><b>${num(th.seguidores)}</b><span>seguidores</span>${d7 !== null ? `<small class="${d7 >= 0 ? "sube" : "baja"}">${d7 >= 0 ? "+" : ""}${num(d7)} en 7 días</small>` : ""}</div>` : ""}
        ${ps.length ? `<div class="nu-kpi"><b>${num(prom(ps.map((p) => p.views || 0)))}</b><span>vistas por posteo</span><small>alcance en IG: ${num(prom(baseIG.map((p) => p.a)))}</small></div>` : ""}
        ${ps.length ? `<div class="nu-kpi"><b>${num(prom(ps.map(inter)))}</b><span>interacciones por posteo</span><small>${num(ps.length)} posteos en 30 días</small></div>` : ""}
      </div>
      ${mejor ? `<a class="nu-mejor" href="${escapar(mejor.link)}" target="_blank" rel="noopener"><span>${escapar((mejor.texto || "(sin texto)").split("\n")[0].slice(0, 120))}</span><small>Más visto del mes · ${num(mejor.views || 0)} vistas · ${num(inter(mejor))} interacciones</small></a>` : ""}
    </section>`;
  }

  function dibujar(lista, datos) {
    lista.classList.add("modo-numeros");
    const caja = document.createElement("div"); caja.className = "numeros";
    if (!datos || !datos.cuenta) {
      caja.innerHTML = `<p class="vacio">Todavía no hay números. El bot de Instagram corre todos los días a las 8:23. ${datos?.error_llave ? `<br><b>Error:</b> ${escapar(datos.error_llave)}` : ""}</p>`;
      return lista.append(caja);
    }
    const ps = enriquecer(datos.posteos || []);
    const ult30 = ps.filter((p) => dias(p) <= 30), base = ult30.length >= 6 ? ult30 : ps;
    const hist = datos.historial || [];
    const formatos = porGrupo(base, (p) => p.formato);
    const temas = porGrupo(base, (p) => p.tema);
    const franjas = porGrupo(ps, (p) => (FRANJAS.find(([a, b]) => horaAR(p) >= a && horaAR(p) < b) || [])[2]);
    const deps = porGrupo(ps, (p) => p.deporte).slice(0, 8);
    const mascota = ps.filter((p) => p.tema === "Mascota");
    const semana = ps.filter((p) => dias(p) <= 7).sort((a, b) => b.i - a.i);
    const mejor = semana[0] || [...ps].sort((a, b) => b.i - a.i)[0];
    const seg = datos.cuenta.followers_count, seg7 = hist.length >= 8 ? seg - hist.at(-8).seguidores : null;
    // token_vence: segundos (0 = no vence, llave de página); si no está, se calcula 60 días desde token_desde
    const nunca = datos.token_vence === 0;
    const vence = datos.token_vence ? new Date(datos.token_vence * 1000) : new Date(new Date(datos.token_desde).getTime() + 60 * 864e5);
    const faltan = nunca ? Infinity : Math.ceil((vence - Date.now()) / 864e5);

    const kpi = (n, et, extra = "") => `<div class="nu-kpi"><b>${n}</b><span>${et}</span>${extra}</div>`;
    const lineaSeg = hist.length >= 2 ? (() => {
      const h = hist.slice(-30), min = Math.min(...h.map((x) => x.seguidores)), max = Math.max(...h.map((x) => x.seguidores)), r = max - min || 1;
      return `<div class="nu-spark" title="Seguidores, últimos ${h.length} días">${h.map((x) => `<i style="height:${(15 + ((x.seguidores - min) / r) * 85).toFixed(0)}%" title="${x.fecha}: ${num(x.seguidores)}"></i>`).join("")}</div>`;
    })() : "";

    caja.innerHTML = `
      ${datos.error_llave ? `<p class="nu-alerta">⚠️ La última vuelta falló: ${escapar(datos.error_llave)}. Si dice algo de token o "session", hay que renovar la llave.</p>` : ""}
      ${faltan <= 10 ? `<p class="nu-alerta">🔑 La llave de Instagram vence en ${Math.max(faltan, 0)} días. Generá una nueva en developers.facebook.com y pegala en GitHub (secreto IG_TOKEN).</p>` : ""}
      ${(datos.alertas || []).filter((a) => (Date.now() - new Date(a.cuando)) / 864e5 <= 3).reverse().map((a) => `<a class="nu-alerta nu-fuego" href="${escapar(a.link)}" target="_blank" rel="noopener">🔥 <b>Posteo que explota:</b> ${escapar(a.texto)} · va ${String(a.veces).replace(".", ",")}x de lo normal (${num(a.alcance)} personas en ${a.horas} h). Aprovechalo: historia o responder comentarios.</a>`).join("")}
      <div class="nu-kpis">
        ${kpi(num(seg), "seguidores", seg7 !== null ? `<small class="${seg7 >= 0 ? "sube" : "baja"}">${seg7 >= 0 ? "+" : ""}${num(seg7)} en 7 días</small>` : "")}
        ${kpi(num(prom(base.map((p) => p.a))), "alcance promedio", "<small>personas por posteo</small>")}
        ${kpi(num(prom(base.map((p) => p.i))), "interacciones promedio", "<small>me gusta + comentarios + guardados + compartidos</small>")}
        ${kpi(num(ps.filter((p) => dias(p) <= 7).length), "posteos esta semana")}
      </div>
      ${lineaSeg}
      <section class="nu-caja nu-ideas"><h3>💡 Ideas de esta semana</h3><ul>${ideas(ps, formatos, temas, franjas, deps, hist).map((t) => `<li>${t}</li>`).join("") || "<li>Hacen falta más posteos para sacar conclusiones.</li>"}</ul></section>
      ${mejor ? `<section class="nu-caja"><h3>🏆 Mejor posteo ${semana[0] ? "de la semana" : "reciente"}</h3>
        <a class="nu-mejor" href="${escapar(mejor.permalink)}" target="_blank" rel="noopener"><span>${escapar((mejor.caption || "(sin texto)").split("\n")[0].slice(0, 140))}</span>
        <small>${fecha(mejor.timestamp)} · ${mejor.formato} · ${num(mejor.a)} de alcance · ${num(mejor.i)} interacciones${mejor.saved ? ` · ${num(mejor.saved)} guardados` : ""}${mejor.shares ? ` · ${num(mejor.shares)} compartidos` : ""}</small></a></section>` : ""}
      <div class="nu-grilla">
        ${barras("Qué funciona: formato", formatos)}
        ${barras("Qué funciona: tema", temas, "El tema sale de las palabras del texto del posteo.")}
        ${barras("Mejor horario para publicar", franjas, "Según cómo rindieron los posteos publicados en cada franja (hora argentina).")}
        ${barras("Deportes que más mueven", deps, "El deporte sale del texto o los hashtags del posteo.")}
      </div>
      <section class="nu-caja"><h3>🐆 Mascota</h3>${mascota.length ? mascota.map((p) => `<a class="nu-mejor" href="${escapar(p.permalink)}" target="_blank" rel="noopener"><span>${escapar((p.caption || "").split("\n")[0].slice(0, 120))}</span>
        <small>${fecha(p.timestamp)} · ${num(p.a)} de alcance · ${num(p.like_count)} me gusta · ${num(p.comments_count)} comentarios (votos)</small></a>`).join("") : `<p class="ayuda">Todavía no se detectó ningún posteo de la mascota (se reconocen por "mascota" o el nombre en el texto).</p>`}</section>
      ${seccionFacebook(datos.facebook, seg, base)}
      ${seccionThreads(datos.threads, base)}
      <section class="nu-caja"><h3>📄 Media kit</h3><p class="ayuda">PDF con los números de AD para mandarle a marcas, federaciones u organizadores. Se actualiza solo todos los lunes.</p>
        <a class="nu-boton" href="data/media-kit.pdf" target="_blank" rel="noopener" download="Media kit Argentina Dorada.pdf">Descargar media kit</a></section>
      <p class="nu-pie">@${escapar(datos.cuenta.username)} · actualizado ${new Date(datos.actualizado).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })} · últimos ${ps.length} posteos · ${nunca ? "llave de página (no vence)" : `la llave vence aprox. el ${vence.toLocaleDateString("es-AR")}`}</p>`;
    lista.append(caja);
  }

  window.Numeros = { dibujar };
})();
