// "Hoy": la primera pantalla del panel. Arriba, UNA cosa grande (dorado: hay para publicar; celeste: está todo al día).
// Abajo, cuatro secciones cortas que se abren y cierran con la flecha (cerradas muestran un resumen de un renglón).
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
      if (e.eliminado || e.vencido || e.vigilar || !(e.seccion === "agenda" || e.etiqueta === "en_curso")) continue;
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

  // qué secciones dejó abiertas o cerradas cada uno (queda en ese dispositivo)
  const leer = () => { try { return JSON.parse(localStorage.getItem("ad-hoy") || "{}"); } catch { return {}; } };
  const anotar = (k, v) => { try { localStorage.setItem("ad-hoy", JSON.stringify({ ...leer(), [k]: v })); } catch {} };
  const masDe = new Set(); // secciones con "Ver más" tocado (hasta que se recarga)
  const FLECHA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const ICONO = { bien: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', no: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>' };

  // sección con flecha: cerrada muestra solo el título y el resumen
  function seccion(clave, titulo, resumen, filas, { abierta = true, link, alTocar, vacio } = {}) {
    const s = el("section", `hoy-sec hoy-${clave}`), guardada = leer()[clave], abre = guardada ?? abierta;
    const cab = el("button", "hoy-cab"); cab.type = "button"; cab.setAttribute("aria-expanded", abre);
    const h = el("h2", "", titulo), r = el("span", "hoy-res", resumen); cab.append(h, r); cab.insertAdjacentHTML("beforeend", FLECHA);
    const cuerpo = el("div", "hoy-cuerpo"); cuerpo.hidden = !abre; r.hidden = abre;
    cab.onclick = () => { const ya = cuerpo.hidden; cuerpo.hidden = !ya; r.hidden = ya; cab.setAttribute("aria-expanded", ya); anotar(clave, ya); };
    const pintar = () => {
      const mas = masDe.has(clave), pie = el("div", "hoy-pie");
      cuerpo.replaceChildren(...filas.slice(0, mas ? 10 : 3).map((f) => f()));
      if (!filas.length) cuerpo.append(el("p", "hoy-nada", vacio));
      if (filas.length > 3) { const b = boton(mas ? "Ver menos" : "Ver más", () => { mas ? masDe.delete(clave) : masDe.add(clave); pintar(); }); b.className = "hoy-mas" + (mas ? " menos" : ""); b.insertAdjacentHTML("beforeend", FLECHA); pie.append(b); }
      if (link) { const b = boton(link, alTocar); b.className = "hoy-ir"; pie.append(b); }
      if (pie.childNodes.length) cuerpo.append(pie);
    };
    pintar(); s.append(cab, cuerpo); return s;
  }
  function fila(titulo, meta, alTocar, { antes, acciones = [] } = {}) {
    const f = el("div", "hoy-fila"), b = el("button", "hoy-toca"); b.type = "button"; b.onclick = alTocar;
    if (antes) b.append(antes);
    const txt = el("span", "hoy-txt"); txt.append(el("span", "hoy-tit", titulo)); if (meta) txt.append(el("span", "hoy-meta", meta));
    b.append(txt); f.append(b, ...acciones); return f;
  }
  // el día en grande, como una hoja de almanaque
  function almanaque(f) {
    const n = faltan(f), x = el("span", "hoy-alm" + (n <= 0 ? " ya" : ""));
    if (n <= 0) x.append(el("b", "", "Hoy")); else x.append(el("b", "", f.getDate()), el("i", "", n === 1 ? "mañana" : MESES_C[f.getMonth()]));
    return x;
  }
  function redondo(icono, que, alTocar) { const b = el("button", "hoy-red " + icono); b.type = "button"; b.innerHTML = ICONO[icono]; b.title = que; b.setAttribute("aria-label", que); b.onclick = alTocar; return b; }
  const lista2 = (xs) => (xs.length > 1 ? xs.slice(0, -1).join(", ") + " y " + xs.at(-1) : xs[0] || "");

  // ---------- a quién le toca publicar (planilla "Duplas"; 30/12/2026: Valen ya no está) ----------
  // Para cambiar algo, tocar solo estas líneas. Cada día es una lista de grupos: { q: quiénes, o: quién puede reemplazarlos }.
  const EVE = { q: ["Eve", "Luca"] }, ZANA = { q: ["Zanatus", "Nati"] }, VICKY = { q: ["Vicky", "Fran"] }, YAN = { q: ["Yannick"] };
  const TURNOS = { 1: [{ q: ["Eve", "Luca", "Yannick"] }], 2: [{ q: ["Vicky"], o: "Fran" }], 3: [{ q: ["Fran", "Yannick"] }], 4: [ZANA, EVE], 5: [{ q: ["Zanatus"] }] }; // 1 = lunes … 5 = viernes
  const FINDES = [ZANA, VICKY, EVE, YAN], FINDE_0 = [2026, 10, 28]; // rotan cada semana desde el sábado 28/11/2026
  const SUPLENTES = "Martín y Facu";
  function turno(f) {
    if (f.getDay() % 6) return TURNOS[f.getDay()];
    const sab = new Date(f); if (!f.getDay()) sab.setDate(sab.getDate() - 1);
    const n = Math.round((sab - new Date(...FINDE_0)) / 6048e5); return [FINDES[((n % 4) + 4) % 4]];
  }
  const enDias = (n) => { const d = cero(); d.setDate(d.getDate() + n); return d; };
  const grupo = (g) => lista2(g.q) + (g.o ? ` (o ${g.o})` : "");
  function quienPublica() {
    const s = el("section", "hoy-turno"), hoy = turno(cero()), cab = el("button", "hoy-turno-cab"), semana = el("div", "hoy-turno-sem"); cab.type = "button";
    const quien = el("span", "hoy-turno-hoy"), man = el("span", "hoy-turno-man"), nombres = el("span", "hoy-turno-nom");
    hoy.forEach((g, i) => { if (i) nombres.append(el("i", "", "+")); nombres.append(el("b", "", lista2(g.q))); });
    quien.append(el("span", "hoy-turno-et", hoy.flatMap((g) => g.q).length > 1 ? "Hoy publican" : "Hoy publica"), nombres);
    const nota = hoy.length > 1 ? "Se dividen por horario o por deporte" : hoy[0].o ? `Si no puede, ${hoy[0].o}` : "";
    if (nota) quien.append(el("span", "hoy-turno-nota", nota));
    man.append(el("span", "hoy-turno-et", "Mañana"), el("span", "", turno(enDias(1)).map(grupo).join(" + ")));
    cab.append(quien, man); cab.insertAdjacentHTML("beforeend", FLECHA);
    for (let n = 1; n < 8; n++) { const d = enDias(n), f = el("div", "hoy-turno-dia"); f.append(el("span", "", `${CORTO[d.getDay()]} ${d.getDate()}`), el("b", "", turno(d).map(grupo).join(" + "))); semana.append(f); }
    semana.append(el("p", "hoy-turno-nota", `Si nadie puede, avisen a ${SUPLENTES}.`));
    const ver = (si) => { semana.hidden = !si; cab.setAttribute("aria-expanded", si); }; ver(false);
    cab.setAttribute("aria-label", "A quién le toca publicar: ver la semana"); cab.onclick = () => ver(semana.hidden);
    s.append(cab, semana); return s;
  }

  function dibujarHoy(lista) {
    lista.classList.add("modo-hoy");
    const eventos = eventosDe("resultados", false), pubs = eventos.filter((e) => e.etiqueta === "publicable"), info = eventos.filter((e) => e.etiqueta === "mas_info");
    const noticias = agruparNoticias(noticiasParaPublicar(false)), dias = listaDias(400).filter((d, i) => i < 3 || d.falta <= 30), juegan = compiten().slice(0, 10);
    const nombre = (j) => j.rival || j.titulo.replace(/\s+\S+ 20\d\d, [^,]+$/, ""), hoyL = largo(cero());

    // lo grande de arriba
    const cab = el("section", "hoy-hero" + (pubs.length ? "" : " al-dia"));
    cab.innerHTML = `<svg class="hoy-curvas" viewBox="0 0 800 240" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M${430 + i * 42} 260 C ${400 + i * 46} ${170 - i * 6}, ${560 + i * 30} ${150 - i * 10}, ${540 + i * 40} ${70 - i * 4} S ${650 + i * 30} -10, ${640 + i * 40} -30"/>`).join("")}</svg>`;
    const tx = el("div", "hoy-hero-txt"), p0 = juegan[0];
    tx.append(el("p", "hoy-fecha", hoyL[0].toUpperCase() + hoyL.slice(1)));
    if (pubs.length) tx.append(el("h2", "", plural(pubs.length, "resultado para publicar", "resultados para publicar")), el("p", "hoy-baj", lista2(pubs.slice(0, 3).map((e) => [e.deporte && tituloLindo(e.deporte), tituloLindo(e.evento || e.titulo)].filter(Boolean).join(", ")).concat(pubs.length > 3 ? [`${pubs.length - 3} más`] : []))));
    else tx.append(el("h2", "", "Todo publicado"), el("p", "hoy-baj", p0 ? `Lo próximo: ${nombre(p0)}, ${faltan(p0.dia) <= 0 ? "hoy" : faltan(p0.dia) === 1 ? "mañana" : largo(p0.dia)}${p0.hora ? " a las " + p0.hora : ""}` : ""));
    const bs = el("div", "hoy-botones");
    const b1 = boton(pubs.length ? "Ir a publicar" : "Ver la agenda", () => (pubs.length ? (pubs.length === 1 ? irA(pubs[0]) : ir("resultados")) : ir("agenda"))); b1.className = "hoy-b1";
    const b2 = boton("Crear evento", () => { if (!window.Base?.activa()) return avisar("Entrá con tu mail (arriba a la izquierda) para crear eventos"); ir("resultados"); document.querySelector("#lista .btn-crear")?.click(); }); b2.className = "hoy-b2";
    bs.append(b1, b2);
    if (info.length) { const b3 = boton(plural(info.length, "con datos que faltan", "con datos que faltan"), () => { document.querySelector('#filtro-estado [data-v="mas_info"]')?.click(); ir("resultados"); }); b3.className = "hoy-b2"; bs.append(b3); }
    tx.append(bs); cab.append(tx);

    const izq = el("div", "hoy-col"), der = el("div", "hoy-col");
    izq.append(seccion("not", "Noticias", noticias.length ? `${noticias.length} sin revisar` : "Nada nuevo", noticias.map((g) => () => fila(g[0].titulo, g[0].deporte || "", () => { estado.abiertos.add("n:" + g[0].id); ir("noticias"); },
      { acciones: [redondo("bien", "Ya la publicamos", () => marcarNoticias(g, "1", "Marcada como publicada")), redondo("no", "Descartar", () => marcarNoticias(g, "descartada", "Descartada"))] })),
      { link: noticias.length ? `Las ${noticias.length}` : "", alTocar: () => ir("noticias"), vacio: "No hay noticias nuevas" }));

    der.append(seccion("com", "Quién compite", p0 ? `${cuando(p0.dia)}: ${nombre(p0)}` : "", juegan.map((j) => () => fila(nombre(j), [[j.deporte, j.rival && j.titulo.replace(/\s+en\s+[^,]+(, .*)?$/i, "")].filter(Boolean).join(", "), j.hora, faltan(j.dia) <= 1 && j.canal, j.duda && "a confirmar"].filter(Boolean).join(" · "), () => irA(j.e), { antes: almanaque(j.dia) })),
      { link: "Agenda", alTocar: () => ir("agenda"), vacio: "Nada cargado" }));

    const d0 = dias[0];
    izq.append(seccion("dia", "Días para no olvidar", d0 ? `${d0.falta <= 0 ? "Hoy" : d0.falta === 1 ? "Mañana" : largo(d0.fecha).replace(/^\S+ /, "")}: ${d0.nombre}` : "", dias.map((d) => () => {
      const g = boton("Gráfica", () => graficaDia(d)); g.className = "hoy-chico"; return fila(d.nombre, d.falta > 1 && d.falta <= 14 ? `En ${d.falta} días` : "", () => ir("dias"), { antes: almanaque(d.fecha), acciones: window.Graficas ? [g] : [] }); }),
      { abierta: !!d0 && d0.falta <= 7, link: "Todos", alTocar: () => ir("dias"), vacio: "Todavía no hay días cargados" }));

    const g = estado.igStats, h = g?.historial || [];
    if (g?.cuenta) {
      const po = (g.posteos || [])[0], al = (g.alertas || []).at(-1), dif = h.length > 1 ? h.at(-1).seguidores - h.at(-2).seguidores : 0, signo = `${dif >= 0 ? "+" : "−"}${num(Math.abs(dif))} desde ayer`;
      const cifra = (v, t) => { const x = el("div", ""); x.append(el("b", "", v), el("span", "", t)); return x; };
      const filas = [() => { const f = el("div", "hoy-cifras"); f.append(cifra(num(g.cuenta.followers_count), `seguidores, ${signo}`)); if (po) f.append(cifra(num(po.reach || 0), "alcance del último posteo")); return f; }];
      const alto = al && Date.now() - new Date(al.cuando) < 48 * 36e5;
      if (alto) filas.push(() => fila(String(al.texto || "Posteo").split("\n")[0], `Rinde ${String(al.veces).replace(".", ",")} veces lo normal`, () => window.open(al.link, "_blank", "noopener")));
      der.append(seccion("ig", "Instagram", `${num(g.cuenta.followers_count)} seguidores, ${signo}`, filas, { abierta: false, link: "Números", alTocar: () => ir("numeros") }));
    }
    lista.append(quienPublica(), cab, izq, der);
  }
  window.Hoy = { dibujar: dibujarHoy };
})();
