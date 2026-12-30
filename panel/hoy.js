// "Hoy": la primera pantalla del panel. Junta lo que hay para hacer: publicar, noticias sin revisar, quién compite, días especiales e Instagram.
// No guarda nada propio: usa las mismas listas de cada pestaña (app.js) y cada bloque lleva a la suya.
(function () {
  const SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"], CORTO = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  const cero = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const deISO = (s) => { const [a, m, d] = String(s).split("-").map(Number); return new Date(a, m - 1, d); };
  const faltan = (f) => Math.round((f - cero()) / 864e5);
  const cuando = (f) => { const n = faltan(f); return n <= 0 ? "Hoy" : n === 1 ? "Mañana" : `${CORTO[f.getDay()]} ${f.getDate()} ${MESES_C[f.getMonth()]}`; };
  const largo = (f) => `${SEMANA[f.getDay()]} ${f.getDate()} de ${MES_LARGO[f.getMonth()]}`;
  const num = (n) => Math.round(n).toLocaleString("es-AR");
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  const el = (tag, clase, txt) => { const x = document.createElement(tag); if (clase) x.className = clase; if (txt != null) x.textContent = txt; return x; };

  // "vs Bélgica el sábado 2/1 a las 20:30hs" → { dia, hora: "20:30", rival: "vs Bélgica" }
  function partidos(e) {
    const hoy = cero(), out = [];
    for (const b of e.bloques || []) {
      const t = (b.partes || []).map((p) => p.t).join("");
      const m = t.match(/(?:^|[^a-záéíóú])(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\s+(\d{1,2})(?:\/(\d{1,2})| de ([a-z]+))?/i);
      if (!m) continue;
      const mes = m[2] ? +m[2] - 1 : m[3] ? MESES_C.indexOf(sinTildes(m[3]).slice(0, 3)) : +m[1] >= hoy.getDate() ? hoy.getMonth() : hoy.getMonth() + 1;
      if (mes < 0) continue;
      const dia = new Date(hoy.getFullYear(), mes, +m[1]); if (hoy - dia > 180 * 864e5) dia.setFullYear(dia.getFullYear() + 1);
      if (dia < hoy) continue;
      const h = t.slice(m.index + m[0].length).match(/(\d{1,2})(?:[:.](\d\d))?\s*hs/i);
      const rival = t.slice(0, m.index).replace(/[\s,]*(el)?\s*$/i, "").replace(/\*/g, "").trim();
      out.push({ dia, hora: h ? `${h[1]}:${h[2] || "00"}` : "", rival: /vs\.? /.test(rival) && rival.length < 60 ? rival : "" });
    }
    return out.sort((a, b) => a.dia - b.dia);
  }
  const canal = (e) => { for (const b of e.bloques || []) { const m = (b.partes || []).map((p) => p.t).join("").match(/Transmisi[oó]n:\s*(.+?)\s*(?:https?:|$)/i); if (m) return m[1]; } return ""; };

  // un renglón por evento: con lo próximo que juega Argentina, si está en el detalle
  function compiten() {
    const hoy = cero(), out = [];
    for (const e of estado.eventos) {
      if (e.eliminado || e.vencido || !(e.seccion === "agenda" || e.etiqueta === "en_curso")) continue;
      const [ini, fin = ini] = window.Web?.fechasDoc?.(e.fechas || "") || [];
      const vivo = e.etiqueta === "en_curso" || (ini && deISO(ini) <= hoy);
      if (!vivo && !ini) continue;
      if (e.seccion === "agenda" && fin && deISO(fin) < hoy) continue;
      const base = { e, titulo: tituloLindo(e.evento || e.titulo).replace(/\s*\([^)]*\d[^)]*\)\s*$/, ""), deporte: e.deporte ? tituloLindo(e.deporte) : "", canal: canal(e), duda: /falta confirmar/i.test(e.la28?.detalle || "") };
      const ps = partidos(e), cerca = ps.filter((p) => faltan(p.dia) <= 1);
      if (cerca.length) for (const p of cerca) out.push({ ...base, ...p });
      else if (ps.length && (vivo || ps[0].dia > deISO(ini))) out.push({ ...base, ...ps[0] });
      else out.push({ ...base, dia: vivo ? hoy : deISO(ini), hora: "", rival: "", vivo });
    }
    return out.sort((a, b) => a.dia - b.dia || !!a.vivo - !!b.vivo || a.hora.padStart(5, "0").localeCompare(b.hora.padStart(5, "0")));
  }

  function ir(tab, id) {
    estado.tab = tab; if (id) { estado.abiertos.add(id); estado.irA = id; }
    llenarDeportes(); dibujar(); window.scrollTo({ top: 0 }); if (id) irAlEvento();
  }
  function irA(e) { ir(e.multideportivo && e.seccion === "resultados" ? "m:" + e.id : e.seccion === "agenda" ? "agenda" : "resultados", e.multideportivo ? null : e.id); }

  function bloque(clase, titulo, link, alTocar) {
    const s = el("section", "hoy-bloque " + clase), cab = el("div", "hoy-cab");
    cab.append(el("h2", "", titulo));
    if (link) { const b = boton(link, alTocar); b.className = "hoy-ver"; cab.append(b); }
    s.append(cab); return s;
  }
  // renglón que se toca entero; a la derecha pueden ir botones
  function fila(titulo, meta, alTocar, { fecha = "", ya = false, acciones = [] } = {}) {
    const f = el("div", "hoy-fila" + (fecha ? " con-fecha" : "")), b = el("button", "hoy-toca"); b.type = "button"; b.onclick = alTocar;
    if (fecha) b.append(el("span", "hoy-cuando" + (ya ? " ya" : ""), fecha));
    const txt = el("span", "hoy-txt"); txt.append(el("span", "hoy-tit", titulo)); if (meta) txt.append(el("span", "hoy-meta", meta));
    b.append(txt); f.append(b);
    if (acciones.length) { const a = el("div", "hoy-acc"); a.append(...acciones); f.append(a); }
    return f;
  }
  const nada = (txt) => el("p", "hoy-nada", txt);

  function dibujarHoy(lista) {
    lista.classList.add("modo-hoy");
    const eventos = eventosDe("resultados", false), pubs = eventos.filter((e) => e.etiqueta === "publicable"), info = eventos.filter((e) => e.etiqueta === "mas_info");
    const noticias = agruparNoticias(noticiasParaPublicar(false)), todosDias = listaDias(400), dias = todosDias.filter((d, i) => i < 3 || d.falta <= 30), juegan = compiten();
    const cerca = juegan.filter((j) => faltan(j.dia) <= 1), luego = juegan.filter((j) => faltan(j.dia) > 1).slice(0, Math.max(2, 5 - cerca.length));

    // arriba: la fecha y en una frase lo que hay para hacer
    const cab = el("div", "hoy-arriba"), hoy = cero(), l = largo(hoy);
    const partes = [];
    partes.push(pubs.length ? plural(pubs.length, "resultado para publicar", "resultados para publicar") : "Resultados al día");
    if (noticias.length) partes.push(plural(noticias.length, "noticia sin revisar", "noticias sin revisar"));
    if (dias[0] && dias[0].falta <= 7) partes.push(`${dias[0].nombre}: ${dias[0].falta === 0 ? "hoy" : dias[0].falta === 1 ? "mañana" : "en " + dias[0].falta + " días"}`);
    const tx = el("div", ""); tx.append(el("p", "hoy-fecha", l[0].toUpperCase() + l.slice(1)), el("p", "hoy-frase", partes.join(" · ")));
    const crear = boton("+ Crear evento", () => { if (!window.Base?.activa()) return avisar("Entrá con tu mail (arriba a la izquierda) para crear eventos"); ir("resultados"); document.querySelector("#lista .btn-crear")?.click(); }); crear.className = "btn-crear";
    cab.append(tx, crear);

    const izq = el("div", "hoy-col"), der = el("div", "hoy-col");

    const p = bloque("hoy-pub", "Para publicar", "Ver Resultados", () => ir("resultados"));
    for (const e of pubs.slice(0, 6)) p.append(fila(tituloLindo(e.evento || e.titulo), [e.deporte && tituloLindo(e.deporte), e.fechas].filter(Boolean).join(" · "), () => irA(e)));
    if (pubs.length > 6) p.append(nada(`Y ${pubs.length - 6} más en Resultados`));
    if (!pubs.length) p.append(nada("No hay resultados pendientes"));
    if (info.length) p.append(fila(plural(info.length, "resultado con datos que faltan", "resultados con datos que faltan"), info.slice(0, 3).map((e) => tituloLindo(e.evento || e.titulo)).join(", "), () => { document.querySelector('#filtro-estado [data-v="mas_info"]')?.click(); ir("resultados"); }));

    const n = bloque("hoy-not", "Noticias sin revisar", noticias.length > 5 ? `Ver las ${noticias.length}` : "Ver Noticias", () => ir("noticias"));
    for (const g of noticias.slice(0, 5)) {
      const pub = boton("Publicada", () => marcarNoticias(g, "1", "Marcada como publicada")), des = boton("Descartar", () => marcarNoticias(g, "descartada", "Descartada"));
      pub.className = "hoy-bien";
      n.append(fila(g[0].titulo, [g[0].deporte, g[0].fuente, haceCuanto(g[0].publicado || g[0].encontrado)].filter(Boolean).join(" · "), () => { estado.abiertos.add("n:" + g[0].id); ir("noticias"); }, { acciones: [pub, des] }));
    }
    if (!noticias.length) n.append(nada("No hay noticias nuevas"));
    izq.append(p, n);

    const c = bloque("hoy-com", "Quién compite", "Ver Agenda", () => ir("agenda"));
    if (!cerca.length) c.append(nada("Nada cargado para hoy ni mañana. Lo próximo:"));
    for (const j of [...cerca, ...luego]) {
      const d = faltan(j.dia);
      c.append(fila(j.rival ? `${j.rival}, ${j.titulo}` : j.titulo, [j.deporte, j.vivo ? "En curso" : "", d <= 1 && j.canal, j.duda && "A confirmar"].filter(Boolean).join(" · "), () => irA(j.e), { fecha: [cuando(j.dia), j.hora].filter(Boolean).join(" "), ya: d <= 0 }));
    }

    const f = bloque("hoy-dia", "Días para no olvidar", "Ver todos", () => ir("dias"));
    for (const d of dias.slice(0, 4)) f.append(fila(d.nombre, d.falta > 1 ? `En ${d.falta} días${d.nota ? " · " + d.nota : ""}` : d.nota || "", () => ir("dias"), { fecha: cuando(d.fecha), ya: d.falta <= 1, acciones: window.Graficas ? [boton("Gráfica", () => graficaDia(d))] : [] }));
    if (!dias.length) f.append(nada("Todavía no hay días cargados"));
    der.append(c, f);

    const g = estado.igStats, h = g?.historial || [];
    if (g?.cuenta) {
      const i = bloque("hoy-ig", "Instagram", "Ver Números", () => ir("numeros")), fig = el("div", "hoy-cifras"), po = (g.posteos || [])[0], al = (g.alertas || []).at(-1);
      const cifra = (v, t) => { const x = el("div", ""); x.append(el("b", "", v), el("span", "", t)); fig.append(x); };
      const dif = h.length > 1 ? h.at(-1).seguidores - h.at(-2).seguidores : null;
      cifra(num(g.cuenta.followers_count), dif == null ? "seguidores" : `seguidores, ${dif >= 0 ? "+" : "−"}${num(Math.abs(dif))} desde ayer`);
      if (po) cifra(num(po.reach || 0), `alcance del último posteo, ${haceCuanto(po.timestamp)}`);
      i.append(fig);
      if (al && Date.now() - new Date(al.cuando) < 48 * 36e5) i.append(fila(String(al.texto || "Posteo").split("\n")[0], `Rinde ${String(al.veces).replace(".", ",")} veces lo normal`, () => window.open(al.link, "_blank", "noopener"), {}));
      der.append(i);
    }
    lista.append(cab, izq, der);
  }
  window.Hoy = { dibujar: dibujarHoy };
})();
