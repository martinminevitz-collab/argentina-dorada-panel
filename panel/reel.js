// CREAR REEL: arma un MP4 vertical (1080 x 1920) con la marca. Todo pasa en la compu o el celu: el video no se sube a ningún lado.
// La vista previa y el archivo final usan la MISMA función (pintar), así salen iguales.
(function () {
  const M = window.REEL_MEDIDAS;
  const BUNNY = "https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs"; // lee y escribe MP4 en el navegador
  const AAC = "https://cdn.jsdelivr.net/npm/@mediabunny/aac-encoder@1.66.8/dist/bundles/mediabunny-aac-encoder.min.js"; // solo si el navegador no sabe grabar sonido AAC
  const FORMATOS = [
    { id: "placa", nombre: "Placa", para: "Video con placa de texto", listo: true },
    { id: "imagen", nombre: "Imagen", para: "Video con foto abajo", listo: true },
    { id: "vertical", nombre: "Vertical", para: "Video a pantalla completa", listo: true },
  ];
  // campos de texto de cada formato (el título se comparte: al cambiar de formato no se pierde)
  const CAMPOS = {
    titulo: { label: "Título", ej: "Los Pumas 7s ganaron la final en Sudáfrica", area: true, en: ["placa", "vertical"] },
    descripcion: { label: "Descripción", ej: "Fue 24-17 en Ciudad del Cabo", en: ["placa"] },
    etiqueta: { label: "Etiqueta (opcional)", ej: "Rugby 7s", en: ["vertical"] },
    bajada: { label: "Bajada (opcional)", ej: "Seven de Ciudad del Cabo, Sudáfrica", en: ["vertical"] },
  };
  const est = { formato: "placa", archivo: null, url: "", dur: 0, vw: 0, vh: 0, ini: 0, fin: 0, titulo: "", descripcion: "", etiqueta: "", bajada: "", foto: null, imagen: { zoom: 1, x: 50, y: 50 },
    subs: [], conSubs: false, subsDe: null, oyendo: null,
    video: { zoom: 1, x: 50, y: 50 }, guia: false, generando: null, salida: null };
  let raiz = null, video = null, lienzo = null, logo = null;
  const $ = (s) => raiz.querySelector(s);
  const limitar = (n, a, b) => Math.min(b, Math.max(a, n));
  const reloj = (t) => `${Math.floor(t / 60)}:${(Math.floor((t % 60) * 10) / 10).toFixed(1).padStart(4, "0")}`;

  // ---------- dibujo ----------
  // parte el título en renglones que entren; respeta los Enter
  function renglones(ctx, texto, ancho) {
    const out = [];
    for (const parrafo of texto.split("\n")) {
      let r = "";
      for (const p of parrafo.trim().split(/\s+/).filter(Boolean)) {
        const prueba = r ? r + " " + p : p;
        if (r && ctx.measureText(prueba).width > ancho) { out.push(r); r = p; } else r = prueba;
      }
      if (r) out.push(r);
    }
    return out;
  }
  // recorte tipo "cover": qué pedazo del original se ve en un bloque, con su zoom y encuadre
  function recorte(sw, sh, bloque, enc) {
    const e = Math.max(bloque.w / sw, bloque.h / sh) * enc.zoom, w = bloque.w / e, h = bloque.h / e;
    return { x: (sw - w) * enc.x / 100, y: (sh - h) * enc.y / 100, w, h };
  }
  const FT = (t) => `400 ${t}px "Bebas Neue"`, FD = (t) => `400 ${t}px Montserrat, sans-serif`;

  const FS = (t) => `800 ${t}px Montserrat, sans-serif`;
  const rgba = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;
  const mayus = (x) => x.measureText("H").actualBoundingBoxAscent; // alto de una mayúscula
  const ponerLogo = (x, L) => { if (logo?.naturalWidth) x.drawImage(logo, L.x - L.d / 2, L.y - L.d / 2, L.d, L.d); };

  const CAPAS = {
    placa(x) {
      const P = M.placa, C = M.colores;
      x.fillStyle = C.azul; x.fillRect(0, P.placa.y, M.ancho, P.placa.h);
      x.save(); x.beginPath(); x.rect(0, P.placa.y, M.ancho, P.placa.h); x.clip();
      x.strokeStyle = C.blanco; x.globalAlpha = P.placa.tramaOpacidad; x.lineWidth = 2; x.beginPath();
      for (let d = -P.placa.h; d < M.ancho + P.placa.h; d += P.placa.rombo) {
        x.moveTo(d, P.placa.y); x.lineTo(d + P.placa.h, P.placa.y + P.placa.h);
        x.moveTo(d, P.placa.y); x.lineTo(d - P.placa.h, P.placa.y + P.placa.h);
      }
      x.stroke(); x.restore();
      x.fillStyle = C.dorado; x.fillRect(P.linea.x, P.linea.y, P.linea.w, P.linea.h); x.fillRect(0, P.filete.y, M.ancho, P.filete.h);
      // textos: se mide el bloque por sus mayúsculas y se centra contra la línea
      const T = P.titulo, D = P.descripcion, desc = est.descripcion.trim();
      x.fillStyle = C.blanco; x.font = FD(D.tam); const altoD = mayus(x);
      x.font = FT(T.tam); const lin = renglones(x, est.titulo.toUpperCase(), T.hasta - T.x), altoT = mayus(x);
      const hT = lin.length ? altoT + (lin.length - 1) * T.interlineado : 0, hD = desc ? altoD : 0;
      let y = P.linea.y + (P.linea.h - (hT + hD + (hT && hD ? D.separacion : 0))) / 2;
      lin.forEach((l, i) => x.fillText(l, T.x, y + altoT + i * T.interlineado));
      if (hT) y += hT + D.separacion;
      if (desc) { x.font = FD(D.tam); x.fillText(desc, T.x, y + altoD); }
      ponerLogo(x, P.logo);
    },
    imagen(x) {
      const I = M.imagen, C = M.colores, f = est.foto, b = I.foto;
      x.fillStyle = C.azul; x.fillRect(b.x, b.y, b.w, b.h);
      if (f) { const q = recorte(f.naturalWidth, f.naturalHeight, b, est.imagen); x.drawImage(f, q.x, q.y, q.w, q.h, b.x, b.y, b.w, b.h); }
      x.fillStyle = C.dorado; x.fillRect(0, I.franja.y, M.ancho, I.franja.h);
      x.fillStyle = C.azul; x.fillRect(0, I.filete.y, M.ancho, I.filete.h);
      ponerLogo(x, I.logo);
    },
    vertical(x) {
      const V = M.vertical, C = M.colores;
      for (const g of [V.degradadoArriba, V.degradadoAbajo]) {
        const y0 = g[0][0], y1 = g[g.length - 1][0], d = x.createLinearGradient(0, y0, 0, y1);
        for (const [y, a] of g) d.addColorStop((y - y0) / (y1 - y0), rgba(C.azul, a));
        x.fillStyle = d; x.fillRect(0, y0, M.ancho, y1 - y0);
      }
      const R = V.barraArriba; x.fillStyle = C.dorado; x.fillRect(R.x, R.y, R.w, R.h);
      const E = V.etiqueta, et = est.etiqueta.trim().toUpperCase(), B = V.bajada, ba = est.bajada.trim();
      if (et) {
        x.font = FT(E.tam); const w = x.measureText(et).width;
        x.beginPath(); x.roundRect(E.x, E.y, w + E.margen * 2, E.h, E.radio); x.fill();
        x.fillStyle = C.azul; x.fillText(et, E.x + E.margen, E.y + (E.h + mayus(x)) / 2);
      }
      x.fillStyle = C.blanco;
      if (ba) { x.font = FD(B.tam); x.fillText(ba, B.x, (et ? B.y : E.y) + mayus(x) + 6); }
      ponerLogo(x, V.logo);
      const T = V.titulo; x.font = FT(T.tam);
      const lin = renglones(x, est.titulo.toUpperCase(), T.hasta - T.x);
      lin.forEach((l, i) => x.fillText(l, T.x, T.fin - (lin.length - 1 - i) * T.interlineado));
      if (lin.length) { x.fillStyle = C.dorado; x.fillRect(T.x, yBarra(x, lin.length), V.barra.w, V.barra.h); }
    },
  };
  // Vertical: dónde queda la barra dorada según cuántos renglones tiene el título
  function yBarra(x, n) { const V = M.vertical, T = V.titulo; x.font = FT(T.tam); return T.fin - (n - 1) * T.interlineado - mayus(x) - V.barra.separacion - V.barra.h; }

  let capaLista = null, claveCapa = "", ySub = 0;
  // todo lo que queda fijo (placa, degradados, foto, textos, logo) se dibuja una sola vez
  function capa() {
    const clave = JSON.stringify([est.formato, est.titulo, est.descripcion, est.etiqueta, est.bajada, est.imagen, est.foto?.src, !!logo?.naturalWidth]);
    if (capaLista && clave === claveCapa) return capaLista;
    const c = document.createElement("canvas"); c.width = M.ancho; c.height = M.alto;
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.textBaseline = "alphabetic";
    CAPAS[est.formato](x);
    if (est.formato === "vertical") { const V = M.vertical, T = V.titulo; x.font = FT(T.tam); ySub = yBarra(x, Math.max(1, renglones(x, est.titulo.toUpperCase(), T.hasta - T.x).length)) - V.subtitulos.sobreBarra; }
    else ySub = M[est.formato].subtitulos.y;
    capaLista = c; claveCapa = clave;
    return c;
  }
  function subtitulo(ctx, t) {
    if (!est.conSubs) return;
    const s = est.subs.find((q) => t >= q.a && t < q.b && q.texto.trim()); if (!s) return;
    const S = M.subtitulos; ctx.save(); ctx.font = FS(S.tam); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    const y = ySub + mayus(ctx) / 2; ctx.lineJoin = "round"; ctx.lineWidth = S.contorno; ctx.strokeStyle = S.contornoColor; ctx.fillStyle = M.colores.blanco;
    ctx.strokeText(s.texto.trim(), M.ancho / 2, y); ctx.fillText(s.texto.trim(), M.ancho / 2, y); ctx.restore();
  }
  // un cuadro completo en el instante t (del video original). "poner" dibuja el pedazo de video (cambia si viene de la vista previa o del archivo)
  function pintar(ctx, sw, sh, t, poner) {
    ctx.fillStyle = M.colores.azul; ctx.fillRect(0, 0, M.ancho, M.alto);
    ctx.imageSmoothingQuality = "high";
    if (sw && sh) { const b = M[est.formato].video, r = recorte(sw, sh, b, est.video); poner(ctx, r, b); }
    ctx.drawImage(capa(), 0, 0);
    subtitulo(ctx, t);
  }

  // ---------- avisos de texto ----------
  const medidor = document.createElement("canvas").getContext("2d");
  function problemas() {
    const x = medidor, out = {}, F = est.formato, sobra = (txt, ancho) => { let n = 0; while (x.measureText(txt.slice(0, txt.length - n)).width > ancho) n++; return `No entra en un renglón: ${n === 1 ? "sobra 1 letra" : `sobran ${n} letras`}.`; };
    const una = (k, fuente, ancho) => { const d = est[k].trim(); x.font = fuente; if (x.measureText(d).width > ancho) out[k] = sobra(d, ancho); };
    if (F !== "imagen") {
      const T = M[F].titulo, ancho = T.hasta - T.x; x.font = FT(T.tam);
      const lin = renglones(x, est.titulo.toUpperCase(), ancho), larga = lin.find((l) => x.measureText(l).width > ancho);
      if (larga) out.titulo = `"${larga}" no entra en un renglón.`;
      else if (lin.length > T.lineas) out.titulo = `Ocupa ${lin.length} renglones y entran ${T.lineas}. Acortalo.`;
    }
    if (F === "placa") una("descripcion", FD(M.placa.descripcion.tam), M.placa.titulo.hasta - M.placa.titulo.x);
    if (F === "vertical") {
      const V = M.vertical, E = V.etiqueta; una("bajada", FD(V.bajada.tam), V.bajada.hasta - V.bajada.x);
      x.font = FT(E.tam); const max = V.bajada.hasta - E.x - E.margen * 2, e = est.etiqueta.trim().toUpperCase(); if (x.measureText(e).width > max) out.etiqueta = sobra(e, max);
    }
    x.font = FS(M.subtitulos.tam);
    out.subs = new Set(est.conSubs ? est.subs.filter((s) => s.b > est.ini && s.a < est.fin && x.measureText(s.texto.trim()).width > M.subtitulos.ancho) : []);
    return out;
  }

  // ---------- pantalla ----------
  const mini = {
    placa: '<rect width="54" height="96" rx="4" fill="#0C1A2C"/><rect x="5" y="15" width="1.5" height="13" fill="#D4AE5C"/><path d="M9 17h30M9 21.5h24M9 26h16" stroke="#fff" stroke-width="2.5"/><circle cx="48" cy="30" r="2.5" fill="#fff"/><path d="M0 34h54v58a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4z" fill="#5E7F9B"/><path d="m23 58 11 7-11 7z" fill="#fff"/>',
    imagen: '<rect width="54" height="96" rx="4" fill="#5E7F9B"/><path d="M0 46h54v4H0z" fill="#D4AE5C"/><circle cx="27" cy="48" r="3.5" fill="#fff"/><path d="M0 50h54v42a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4z" fill="#33506E"/><path d="m23 17 11 7-11 7z" fill="#fff"/><path d="m8 86 13-17 9 11 6-7 10 13z" fill="#8FA9C0"/>',
    vertical: '<rect width="54" height="96" rx="4" fill="#5E7F9B"/><path d="M0 52h54v40a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4z" fill="#0C1A2C"/><path d="M4 13h13v4H4z" fill="#D4AE5C"/><circle cx="47" cy="16" r="4" fill="#fff"/><path d="m23 32 11 7-11 7z" fill="#fff"/><path d="M4 61h10" stroke="#D4AE5C" stroke-width="1.5"/><path d="M4 66h32M4 71h26M4 76h18" stroke="#fff" stroke-width="3"/>',
  };
  function armar() {
    raiz = document.createElement("div"); raiz.className = "reel";
    raiz.innerHTML = `
      <div class="r-controles">
        <section class="r-bloque"><h2>Formato</h2>
          <div class="r-formatos">${FORMATOS.map((f) => `<button type="button" data-formato="${f.id}" ${f.listo ? "" : "disabled"} aria-pressed="${f.id === est.formato}">
            <svg viewBox="0 0 54 96" aria-hidden="true">${mini[f.id]}</svg><b>${f.nombre}</b><span>${f.listo ? f.para : ""}</span></button>`).join("")}</div>
        </section>
        <section class="r-bloque"><h2>Video</h2>
          <label class="r-subir"><input type="file" accept="video/*,.mov,.mp4,.webm"><span>Elegir video</span></label>
          <p class="r-dato" data-e="archivo">No se sube a ningún lado: se arma en tu compu.</p>
          <div class="r-corte" hidden>
            <div class="r-pista"><i></i><b></b><input type="range" data-r="ini" min="0" step="0.05" aria-label="Inicio"><input type="range" data-r="fin" min="0" step="0.05" aria-label="Fin"></div>
            <div class="r-fila"><button type="button" data-a="ini">Empieza acá</button><button type="button" data-a="fin">Termina acá</button><span class="r-tiempos"></span></div>
          </div>
        </section>
        <section class="r-bloque r-textos"><h2>Textos</h2>
          ${Object.entries(CAMPOS).map(([k, c]) => `<label class="r-campo" data-campo="${k}">${c.label}${c.area ? `<textarea data-t="${k}" rows="3" placeholder="${c.ej}"></textarea>` : `<input data-t="${k}" type="text" placeholder="${c.ej}">`}<em data-p="${k}"></em></label>`).join("")}
        </section>
        <section class="r-bloque r-foto" hidden><h2>Foto de abajo</h2>
          <label class="r-subir"><input type="file" data-foto accept="image/jpeg,image/png,image/webp"><span>Elegir foto</span></label>
          <p class="r-dato" data-e="foto">JPG, PNG o WebP.</p>
          <label class="r-desliza" hidden>Zoom<input type="range" data-z="imagen" min="1" max="3" step="0.01" value="1"><output>1.0x</output></label>
          <button type="button" data-a="centrar-imagen" hidden>Volver al centro</button>
        </section>
        <section class="r-bloque r-enc" hidden><h2>Encuadre del video</h2>
          <p class="r-dato">Arrastrá el video en la vista previa para moverlo.</p>
          <label class="r-desliza">Zoom<input type="range" data-z="video" min="1" max="3" step="0.01" value="1"><output>1.0x</output></label>
          <button type="button" data-a="centrar">Volver al centro</button>
        </section>
        <section class="r-bloque r-subs" hidden><h2>Subtítulos</h2>
          <label class="r-tilde"><input type="checkbox" data-subs> Poner subtítulos</label>
          <div class="r-subs-caja" hidden>
            <div class="r-fila"><button type="button" data-a="oir">Escribirlos solos</button><button type="button" data-a="sumar">Agregar uno acá</button></div>
            <p class="r-dato" data-e="subs"></p>
            <div class="r-progreso r-oir" hidden><progress max="1" value="0"></progress><span></span><button type="button" data-a="no-oir">Cancelar</button></div>
            <ol class="r-lineas"></ol>
            <div class="r-fila r-corre" hidden><span>Correr todos</span><button type="button" data-a="antes">0,1 s antes</button><button type="button" data-a="despues">0,1 s después</button></div>
          </div>
        </section>
        <section class="r-bloque r-fin">
          <button type="button" class="r-generar" disabled>Generar reel</button>
          <div class="r-progreso" hidden><progress max="1" value="0"></progress><span></span><button type="button" data-a="cancelar">Cancelar</button></div>
          <p class="r-dato" data-e="falta" aria-live="polite"></p>
          <div class="r-listo" hidden><a class="r-bajar">Descargar MP4</a><span></span></div>
        </section>
      </div>
      <div class="r-vista">
        <div class="r-marco"><canvas width="${M.ancho}" height="${M.alto}"></canvas>
          <svg class="r-guia" viewBox="0 0 ${M.ancho} ${M.alto}" hidden aria-hidden="true">${["tapa", "riesgo"].map((t) => M.instagram[t].map((z) => `<rect class="${t}" x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}"/>`).join("")).join("")}</svg>
        </div>
        <div class="r-fila r-mandos"><button type="button" data-a="play" disabled>Reproducir</button><label><input type="checkbox" data-guia> Guía de Instagram</label></div>
        <p class="r-dato r-guia-txt" hidden>Rojo: lo tapa Instagram. Amarillo: se tapa si el texto del posteo es largo. No sale en el video.</p>
      </div>`;
    lienzo = $("canvas"); video = document.createElement("video"); video.playsInline = true; video.preload = "auto";
    logo = new Image(); logo.onload = previa; logo.src = "img/logo-ad.png";
    Promise.all([document.fonts.load(FT(72), "ÁÑ"), document.fonts.load(FD(44), "áñ"), document.fonts.load(FS(52), "áñ")]).then(() => { claveCapa = ""; refrescar(); });
    escuchar();
  }
  function previa() {
    pintar(lienzo.getContext("2d"), est.vw, est.vh, video.currentTime, (c, r, b) => c.drawImage(video, r.x, r.y, r.w, r.h, b.x, b.y, b.w, b.h));
    const m = $(".r-pista i"); if (m && est.dur) m.style.left = (video.currentTime / est.dur * 100) + "%";
  }
  function refrescar() {
    const p = problemas(), hay = !!est.archivo;
    const F = est.formato;
    raiz.querySelectorAll("[data-formato]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.formato === F)));
    for (const [k, c] of Object.entries(CAMPOS)) { $(`[data-campo="${k}"]`).hidden = !c.en.includes(F); $(`[data-p="${k}"]`).textContent = p[k] || ""; $(`[data-t="${k}"]`).classList.toggle("mal", !!p[k]); }
    $(".r-textos").hidden = F === "imagen"; $(".r-foto").hidden = F !== "imagen";
    $(".r-foto .r-desliza").hidden = $('[data-a="centrar-imagen"]').hidden = !est.foto;
    $(".r-corte").hidden = $(".r-enc").hidden = $(".r-subs").hidden = !hay; $('[data-a="play"]').disabled = !hay;
    $('[data-e="archivo"]').textContent = hay ? datoVideo() : est.avisoVideo || "No se sube a ningún lado: se arma en tu compu.";
    $(".r-subs-caja").hidden = $(".r-corre").hidden = !est.conSubs; if (!est.subs.length) $(".r-corre").hidden = true;
    raiz.querySelectorAll(".r-lineas li").forEach((li) => { const q = est.subs[+li.dataset.i]; if (!q) return; const m = p.subs.has(q); li.classList.toggle("mal", m); li.classList.toggle("fuera", q.b <= est.ini || q.a >= est.fin); li.querySelector("em").textContent = m ? "No entra en un renglón. Acortalo." : ""; });
    if (!est.oyendo) $('[data-e="subs"]').textContent = est.avisoSubs || (est.subs.length ? est.subsDe && (est.ini < est.subsDe[0] - 0.3 || est.fin > est.subsDe[1] + 0.3) ? "Agrandaste el corte: hay partes sin subtítulos. Tocá \"Escribirlos solos\" de nuevo." : "Revisá los nombres propios: es donde más se equivoca." : "Escucha el video y los escribe. La primera vez baja unos 300 MB; después queda guardado.");
    const falta = !hay ? "Falta elegir el video." : F === "imagen" && !est.foto ? "Falta elegir la foto." : F !== "imagen" && !est.titulo.trim() ? "Falta el título."
      : Object.keys(CAMPOS).some((k) => p[k]) ? "Hay un texto que no entra." : p.subs.size ? "Hay un subtítulo que no entra." : est.oyendo ? "Esperá a que terminen los subtítulos." : "";
    $('[data-e="falta"]').textContent = est.generando ? "Dejá esta pestaña abierta hasta que termine." : falta;
    $(".r-generar").disabled = !!falta || !!est.generando;
    if (hay) {
      const a = $('[data-r="ini"]'), b = $('[data-r="fin"]'); a.max = b.max = est.dur; a.value = est.ini; b.value = est.fin;
      const t = $(".r-pista b"); t.style.left = est.ini / est.dur * 100 + "%"; t.style.right = 100 - est.fin / est.dur * 100 + "%";
      $(".r-tiempos").textContent = `${reloj(est.ini)} a ${reloj(est.fin)} · ${(est.fin - est.ini).toFixed(1)} s`;
    }
    for (const q of ["video", "imagen"]) { const z = $(`[data-z="${q}"]`); z.value = est[q].zoom; z.nextElementSibling.textContent = est[q].zoom.toFixed(1) + "x"; }
    previa();
  }
  function datoVideo() {
    const r = recorte(est.vw, est.vh, M[est.formato].video, { zoom: 1, x: 50, y: 50 }), vert = est.vh > est.vw, F = est.formato, n = est.archivo.name;
    const ancho = Math.round(r.w / est.vw * 100), alto = Math.round(r.h / est.vh * 100);
    const nota = vert && F !== "vertical" ? "Es vertical: le va mejor el formato Vertical." : !vert && F === "vertical" ? `Es horizontal: acá se ve solo el ${ancho}% del ancho. Le va mejor Placa o Imagen.`
      : ancho < 95 ? `Se ve el ${ancho}% del ancho: encuadralo.` : alto < 95 ? `Se ve el ${alto}% del alto: encuadralo.` : "";
    return `${n.length > 40 ? n.slice(0, 37) + "…" : n} · ${est.vw}x${est.vh} · ${reloj(est.dur)}. ${nota}`;
  }
  // si se toca algo después de generar, el archivo viejo ya no sirve
  function cambio() { if (est.salida) { URL.revokeObjectURL(est.salida); est.salida = null; $(".r-listo").hidden = true; } refrescar(); }
  function pausar() { video.pause(); $('[data-a="play"]').textContent = "Reproducir"; }
  function ir(t) { pausar(); video.currentTime = limitar(t, 0, Math.max(0, est.dur - 0.03)); }

  async function subir(f) {
    if (!f) return;
    const d = $('[data-e="archivo"]'); d.textContent = "Abriendo…";
    est.oyendo?.cancelar(); pausar(); const url = URL.createObjectURL(f);
    const ok = await new Promise((r) => { video.onloadeddata = () => r(true); video.onerror = () => r(false); video.src = url; });
    video.onerror = null;
    if (!ok || !video.videoWidth) {
      URL.revokeObjectURL(url); est.archivo = null; est.vw = est.vh = 0;
      est.avisoVideo = "Este navegador no puede abrir ese video. Si es de iPhone, pasalo a MP4 (H.264) o probá con otro."; cambio(); return;
    }
    if (est.url) URL.revokeObjectURL(est.url);
    Object.assign(est, { archivo: f, url, dur: video.duration, vw: video.videoWidth, vh: video.videoHeight, ini: 0, fin: Math.min(video.duration, M.maxSegundos), video: { zoom: 1, x: 50, y: 50 } });
    est.subs = []; est.subsDe = null; est.avisoSubs = ""; dibujarLineas();
    // según cómo está filmado, propone el formato (se puede cambiar)
    if (est.vh > est.vw) est.formato = "vertical"; else if (est.formato === "vertical") est.formato = "placa";
    $(".r-subir span").textContent = "Cambiar video"; cambio();
  }

  function escuchar() {
    video.onseeked = previa;
    const paso = () => { if (video.paused) return; if (video.currentTime >= est.fin) { video.currentTime = est.ini; } previa(); requestAnimationFrame(paso); };
    video.onplay = () => { $('[data-a="play"]').textContent = "Pausar"; requestAnimationFrame(paso); };
    video.onended = () => { video.currentTime = est.ini; video.play().catch(pausar); };
    raiz.querySelectorAll("[data-formato]").forEach((b) => (b.onclick = () => { est.formato = b.dataset.formato; est.video = { ...est.video, x: 50, y: 50 }; cambio(); }));
    $("[data-foto]").onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ""; if (!f) return;
      const im = new Image(); im.src = URL.createObjectURL(f);
      try { await im.decode(); } catch { URL.revokeObjectURL(im.src); $('[data-e="foto"]').textContent = "No se puede abrir esa foto. Probá con JPG, PNG o WebP."; return; }
      if (est.foto) URL.revokeObjectURL(est.foto.src);
      est.foto = im; est.imagen = { zoom: 1, x: 50, y: 50 };
      $('[data-e="foto"]').textContent = `${f.name.length > 40 ? f.name.slice(0, 37) + "…" : f.name} · ${im.naturalWidth}x${im.naturalHeight}.${im.naturalWidth < 1000 ? " Es chica: puede verse borrosa." : ""} Arrastrala en la vista previa para moverla.`;
      $(".r-foto .r-subir span").textContent = "Cambiar foto"; cambio();
    };
    $("[data-subs]").onchange = (e) => { est.conSubs = e.target.checked; cambio(); };
    $('.r-subir input:not([data-foto])').onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; subir(f); };
    raiz.querySelectorAll("[data-t]").forEach((el) => (el.oninput = () => { est[el.dataset.t] = el.value; cambio(); }));
    const mover = (que, t) => {
      if (que === "ini") { est.ini = limitar(t, 0, est.fin - 0.5); est.fin = Math.min(est.fin, est.ini + M.maxSegundos); }
      else { est.fin = limitar(t, est.ini + 0.5, est.dur); est.ini = Math.max(est.ini, est.fin - M.maxSegundos); }
      est.ini = Math.max(0, est.ini);
    };
    raiz.querySelectorAll("[data-r]").forEach((el) => (el.oninput = () => { mover(el.dataset.r, +el.value); ir(el.dataset.r === "ini" ? est.ini : est.fin); cambio(); }));
    raiz.querySelectorAll("[data-z]").forEach((z) => (z.oninput = () => { est[z.dataset.z].zoom = +z.value; cambio(); }));
    $("[data-guia]").onchange = (e) => { est.guia = e.target.checked; $(".r-guia").toggleAttribute("hidden", !est.guia); $(".r-guia-txt").hidden = !est.guia; };
    raiz.addEventListener("click", (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
      if (a === "play") { if (!video.paused) return pausar(); if (video.currentTime < est.ini || video.currentTime >= est.fin - 0.05) video.currentTime = est.ini; video.play().catch(pausar); }
      if (a === "ini" || a === "fin") { mover(a, video.currentTime); cambio(); }
      if (a === "centrar") { est.video = { zoom: 1, x: 50, y: 50 }; cambio(); }
      if (a === "centrar-imagen") { est.imagen = { zoom: 1, x: 50, y: 50 }; cambio(); }
      if (a === "cancelar") est.generando?.cancelar();
      if (a === "oir") oir();
      if (a === "no-oir") est.oyendo?.cancelar();
      if (a === "antes" || a === "despues") { const d = a === "antes" ? -0.1 : 0.1; est.subs.forEach((q) => { q.a += d; q.b += d; }); dibujarLineas(); cambio(); }
      if (a === "sumar") { const t = video.currentTime, sig = est.subs.find((q) => q.a > t); pausar(); const ant = est.subs.find((q) => t >= q.a && t < q.b); if (ant) ant.b = t;
        est.subs.push({ a: t, b: Math.min(sig ? sig.a : est.dur, t + 2), texto: "" }); est.subs.sort((x, y) => x.a - y.a); dibujarLineas(); cambio(); raiz.querySelector(`.r-lineas li[data-i="${est.subs.findIndex((q) => q.a === t)}"] input`)?.focus(); }
    });
    $(".r-generar").onclick = generar;
    // arrastrar el video en la vista previa
    let desde = null;
    lienzo.onpointerdown = (e) => {
      if (est.generando) return;
      const esc = M.ancho / lienzo.clientWidth, c = lienzo.getBoundingClientRect(), y = (e.clientY - c.top) * esc, en = (b) => y >= b.y && y <= b.y + b.h;
      const que = est.formato === "imagen" && est.foto && en(M.imagen.foto) ? "imagen" : est.archivo && en(M[est.formato].video) ? "video" : ""; if (!que) return;
      desde = { que, x: e.clientX, y: e.clientY, ex: est[que].x, ey: est[que].y, esc }; lienzo.setPointerCapture(e.pointerId); e.preventDefault();
    };
    lienzo.onpointermove = (e) => {
      if (!desde) return;
      const f = desde.que === "imagen", w = f ? est.foto.naturalWidth : est.vw, h = f ? est.foto.naturalHeight : est.vh, enc = est[desde.que];
      const b = f ? M.imagen.foto : M[est.formato].video, r = recorte(w, h, b, enc), k = r.w / b.w; // píxeles del original por píxel del lienzo
      const sx = w - r.w, sy = h - r.h;
      if (sx > 0.5) enc.x = limitar(desde.ex - (e.clientX - desde.x) * desde.esc * k / sx * 100, 0, 100);
      if (sy > 0.5) enc.y = limitar(desde.ey - (e.clientY - desde.y) * desde.esc * k / sy * 100, 0, 100);
      cambio();
    };
    lienzo.onpointerup = lienzo.onpointercancel = () => (desde = null);
  }

  // ---------- subtítulos ----------
  function dibujarLineas() {
    const ol = $(".r-lineas"); ol.innerHTML = "";
    est.subs.forEach((q, i) => {
      const li = document.createElement("li"); li.dataset.i = i;
      li.innerHTML = `<button type="button" title="Ir a este momento">${reloj(Math.max(0, q.a))}</button><input type="text" aria-label="Subtítulo ${i + 1}"><button type="button" class="r-x" aria-label="Borrar subtítulo ${i + 1}">×</button><em></em>`;
      const [b, inp, x] = li.children; inp.value = q.texto;
      b.onclick = () => ir(q.a + 0.02); inp.onfocus = () => ir(q.a + 0.02);
      inp.oninput = () => { q.texto = inp.value; cambio(); };
      x.onclick = () => { est.subs.splice(est.subs.indexOf(q), 1); dibujarLineas(); cambio(); };
      ol.append(li);
    });
  }
  // junta las palabras en renglones de 3 a 6: primero separa por frases (punto o pausa larga) y después reparte parejo cada frase
  function enLineas(palabras) {
    const S = M.subtitulos, out = [], frases = [[]]; medidor.font = FS(S.tam);
    palabras.forEach((p, i) => { const g = frases[frases.length - 1]; g.push(p); const n = palabras[i + 1]; if (n && (/[.!?…]$/.test(p.t) || n.a - p.b > 0.8)) frases.push([]); });
    const txt = (a) => a.map((p) => p.t).join(" "), entra = (a) => a.length <= S.palabrasMax && medidor.measureText(txt(a)).width <= S.ancho;
    for (const f of frases) for (let n = Math.ceil(f.length / S.palabrasMax); f.length; n++) {
      const partes = Array.from({ length: n }, (_, k) => f.slice(Math.round(k * f.length / n), Math.round((k + 1) * f.length / n))).filter((a) => a.length);
      if (partes.every(entra) || n >= f.length) { partes.forEach((g) => out.push({ a: g[0].a, b: g[g.length - 1].b, texto: txt(g) })); break; }
    }
    // cada uno dura hasta que empieza el que sigue, si están cerca (así no parpadean)
    out.forEach((q, i) => { const n = out[i + 1]; q.b = n && n.a - q.b < 0.6 ? n.a : Math.min(q.b + 0.25, n ? n.a : Infinity); if (q.b - q.a < 0.3) q.b = n ? Math.min(n.a, q.a + 0.6) : q.a + 0.6; });
    return out.filter((q) => q.b > q.a);
  }
  // Whisper (IA que pasa voz a texto) corre en un hilo aparte, dentro del navegador. El audio no sale de la compu.
  const OYENTE = `
    import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0";
    env.allowLocalModels = false;
    self.onmessage = async ({ data: { audio, modelo } }) => {
      try {
        const total = {};
        const progress_callback = (p) => { if (p.status === "progress" && p.total) { total[p.file] = [p.loaded, p.total]; const v = Object.values(total); self.postMessage({ baja: v.reduce((a, x) => a + x[0], 0), de: v.reduce((a, x) => a + x[1], 0) }); } };
        const placa = !!(self.navigator.gpu && await self.navigator.gpu.requestAdapter().catch(() => null));
        const abrir = (gpu) => pipeline("automatic-speech-recognition", modelo, gpu ? { device: "webgpu", dtype: { encoder_model: "q4", decoder_model_merged: "q4" }, progress_callback } : { device: "wasm", dtype: "q8", progress_callback });
        const oir = async (gpu) => { const asr = await abrir(gpu); self.postMessage({ oyendo: true }); return asr(audio, { language: "spanish", task: "transcribe", return_timestamps: "word", chunk_length_s: 30, stride_length_s: 5 }); };
        let r; try { r = await oir(placa); } catch (e) { if (!placa) throw e; r = await oir(false); }
        self.postMessage({ listo: r.chunks });
      } catch (e) { self.postMessage({ error: String(e?.message || e) }); }
    };`;
  async function sonido16k(a, b) { // el tramo elegido, en mono y a 16 kHz (lo que pide Whisper)
    await cargarBunny(); const B = window.Mediabunny;
    const input = new B.Input({ source: new B.BlobSource(est.archivo), formats: B.ALL_FORMATS });
    if (!(await input.getPrimaryAudioTrack())) throw new Error("mudo");
    const output = new B.Output({ format: new B.WavOutputFormat(), target: new B.BufferTarget() });
    const c = await B.Conversion.init({ input, output, tracks: "primary", trim: { start: a, end: b }, showWarnings: false, video: { discard: true }, audio: { codec: "pcm-s16", numberOfChannels: 1, sampleRate: 16000, forceTranscode: true } });
    if (!c.isValid) throw new Error("mudo");
    await c.execute();
    return (await new OfflineAudioContext(1, 16000, 16000).decodeAudioData(output.target.buffer)).getChannelData(0).slice();
  }
  async function oir() {
    if (est.oyendo || est.generando || !est.archivo) return;
    if (est.subs.some((q) => q.texto.trim()) && !confirm("Se van a reemplazar los subtítulos que ya hay. ¿Seguimos?")) return;
    pausar();
    const a = est.ini, b = est.fin, caja = $(".r-oir"), barra = caja.querySelector("progress"), txt = caja.querySelector("span");
    let w = null, cortar; const corte = new Promise((_, mal) => (cortar = () => mal(new Error("cancelado")))); corte.catch(() => {});
    est.oyendo = { cancelar: () => cortar() }; est.avisoSubs = ""; caja.hidden = false; barra.value = 0; txt.textContent = "Preparando el sonido…"; $('[data-e="subs"]').textContent = "Podés seguir editando mientras tanto."; $('[data-a="oir"]').disabled = true; refrescar();
    try {
      const audio = await Promise.race([sonido16k(a, b), corte]);
      w = new Worker(URL.createObjectURL(new Blob([OYENTE], { type: "text/javascript" })), { type: "module" });
      const trozos = await Promise.race([corte, new Promise((ok, mal) => {
        w.onerror = () => mal(new Error("red"));
        w.onmessage = ({ data: d }) => {
          if (d.de) { barra.value = d.baja / d.de; txt.textContent = `Preparando el oyente: ${Math.round(d.baja / 1048576)} de ${Math.round(d.de / 1048576)} MB`; }
          if (d.oyendo) { barra.removeAttribute("value"); txt.textContent = "Escuchando el video… Puede tardar lo mismo que dura."; }
          if (d.error) mal(new Error(d.error)); if (d.listo) ok(d.listo);
        };
        w.postMessage({ audio, modelo: window.REEL_MEDIDAS.subtitulos.modelo }, [audio.buffer]);
      })]);
      const pal = []; let ult = 0;
      for (const c of trozos) { const t = c.text.trim(); if (!t || /^\[.*\]$|^♪/.test(t)) continue; if (pal.length && !/^\s/.test(c.text)) { const u = pal[pal.length - 1]; u.t += t; u.b = Math.max(u.b, Math.min(b, a + (c.timestamp[1] ?? 0))); continue; } // "49" + ".800"
        const i = Math.max(ult, c.timestamp[0] ?? ult), f = Math.max(i + 0.08, c.timestamp[1] ?? i + 0.4); if (a + i >= b - 0.05) break; pal.push({ t, a: a + i, b: Math.min(b, a + f) }); ult = i; }
      est.subs = enLineas(pal); est.subsDe = [a, b]; if (!est.subs.length) est.avisoSubs = "No escuché voz en ese tramo. Podés agregarlos a mano.";
      dibujarLineas();
    } catch (e) {
      const m = e.message; if (m !== "cancelado" && m !== "mudo") console.error(e);
      est.avisoSubs = m === "cancelado" ? "Cancelado." : m === "mudo" ? "El video no tiene sonido." : "No se pudieron escribir solos. Revisá internet y probá de nuevo, o agregalos a mano.";
    } finally { w?.terminate(); est.oyendo = null; caja.hidden = true; barra.value = 0; $('[data-a="oir"]').disabled = false; cambio(); }
  }

  // ---------- archivo final ----------
  const guiones = {};
  const cargar = (src) => (guiones[src] ||= new Promise((ok, mal) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { delete guiones[src]; mal(new Error("red")); }; document.head.append(s); }));

  // va como módulo: el .cjs el servidor lo manda con un tipo que Chrome no acepta como script
  const cargarBunny = async () => { if (!window.Mediabunny) window.Mediabunny = await import(BUNNY).catch(() => { throw new Error("red"); }); };

  async function generar() {
    if (est.generando) return;
    pausar();
    let conv = null, cancelado = false, seguro = null, vigia = 0;
    est.generando = { cancelar: () => { cancelado = true; conv?.cancel(); } };
    raiz.classList.add("generando"); raiz.querySelectorAll(".r-controles section:not(.r-fin) :is(input, textarea, button)").forEach((x) => { if (!x.disabled) { x.disabled = true; x.dataset.trabado = "1"; } });
    const caja = $(".r-fin .r-progreso"), barra = caja.querySelector("progress"), txt = caja.querySelector("span"); caja.hidden = false; barra.value = 0; txt.textContent = "Preparando…";
    $(".r-listo").hidden = true; refrescar();
    const arranque = performance.now();
    try {
      if (!window.VideoEncoder) throw new Error("viejo");
      seguro = await navigator.wakeLock?.request("screen").catch(() => null); // que no se apague la pantalla
      await cargarBunny(); await document.fonts.ready;
      const B = window.Mediabunny;
      const input = new B.Input({ source: new B.BlobSource(est.archivo), formats: B.ALL_FORMATS });
      const pistaA = await input.getPrimaryAudioTrack();
      if (pistaA && (await pistaA.getCodec()) !== "aac" && !(await B.canEncodeAudio("aac"))) { await cargar(AAC); window.MediabunnyAacEncoder.registerAacEncoder(); }
      const output = new B.Output({ format: new B.Mp4OutputFormat({ fastStart: "in-memory" }), target: new B.BufferTarget() });
      const c = new OffscreenCanvas(M.ancho, M.alto), ctx = c.getContext("2d", { alpha: false });
      conv = await B.Conversion.init({ input, output, tracks: "primary", trim: { start: est.ini, end: est.fin }, showWarnings: false,
        video: { codec: "avc", bitrate: M.bitrate, forceTranscode: true, keyFrameInterval: 2, processedWidth: M.ancho, processedHeight: M.alto, allowTransformationMetadata: false,
          process: (s) => { pintar(ctx, s.displayWidth, s.displayHeight, est.ini + s.timestamp + 0.001, (x, r, b) => s.draw(x, r.x, r.y, r.w, r.h, b.x, b.y, b.w, b.h)); return c; } },
        audio: { codec: "aac" } }); // si ya es AAC y se puede, se copia tal cual
      if (cancelado) throw new Error("cancelado");
      if (!conv.isValid || !conv.utilizedTracks.some((t) => t.type === "video")) throw new Error("formato");
      const mudo = !!pistaA && !conv.utilizedTracks.some((t) => t.type === "audio");
      let ultimo = performance.now(); // si pasa un minuto sin avanzar, se corta en vez de quedar colgado
      vigia = setInterval(() => { if (performance.now() - ultimo > 60000) conv.cancel(); }, 5000);
      conv.onProgress = (p) => { if (p > barra.value) ultimo = performance.now(); barra.value = p; const pasó = (performance.now() - arranque) / 1000, q = p > 0.08 ? Math.ceil(pasó / p - pasó) : 0; txt.textContent = `${Math.round(p * 100)}%${q > 2 ? ` · faltan ${q} s` : ""}`; };
      await conv.execute();
      const blob = new Blob([output.target.buffer], { type: "video/mp4" });
      est.salida = URL.createObjectURL(blob);
      const a = $(".r-bajar"); a.href = est.salida;
      a.download = "reel-" + ((est.formato === "imagen" ? est.foto.name || "imagen" : est.titulo).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 41).replace(/-[^-]*$/, (m, i, t) => (t.length > 40 ? "" : m)) || "ad") + ".mp4";
      $(".r-listo span").textContent = `${(blob.size / 1048576).toFixed(1).replace(".", ",")} MB · tardó ${Math.round((performance.now() - arranque) / 1000)} s${mudo ? " · salió sin sonido: el navegador no pudo leer el audio" : ""}`;
      $(".r-listo").hidden = false;
      fin("");
    } catch (e) {
      if (!cancelado) console.error(e);
      fin(cancelado ? "Cancelado." : e.message === "viejo" ? "Este navegador no puede armar videos. Usá Chrome actualizado en la compu." : e.message === "red" ? "No se pudo bajar el armador de videos. Revisá internet y probá de nuevo."
        : e.message === "formato" ? "No se puede leer ese video. Pasalo a MP4 (H.264) y probá de nuevo." : "No se pudo armar el reel. Probá con un tramo más corto o con otro video.");
    } finally { clearInterval(vigia); seguro?.release?.(); }
    function fin(msj) {
      est.generando = null; caja.hidden = true; raiz.classList.remove("generando");
      raiz.querySelectorAll("[data-trabado]").forEach((x) => { x.disabled = false; delete x.dataset.trabado; });
      refrescar(); if (msj) $('[data-e="falta"]').textContent = msj;
    }
  }
  window.addEventListener("beforeunload", (e) => { if (est.generando) e.preventDefault(); });

  // la pantalla se arma una vez y se vuelve a mostrar igual: al cambiar de pestaña no se pierde nada
  window.Reel = {
    dibujar(lista) { if (!raiz) armar(); lista.classList.add("modo-reel"); lista.append(raiz); refrescar(); },
    pausar() { if (raiz && !video.paused) pausar(); },
  };
})();
