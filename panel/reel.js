// CREAR REEL: arma un MP4 vertical (1080 x 1920) con la marca. Todo pasa en la compu o el celu: el video no se sube a ningún lado.
// La vista previa y el archivo final usan la MISMA función (pintar), así salen iguales.
(function () {
  const M = window.REEL_MEDIDAS;
  const BUNNY = "https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.cjs"; // lee y escribe MP4 en el navegador
  const AAC = "https://cdn.jsdelivr.net/npm/@mediabunny/aac-encoder@1.66.8/dist/bundles/mediabunny-aac-encoder.min.js"; // solo si el navegador no sabe grabar sonido AAC
  const FORMATOS = [
    { id: "placa", nombre: "Placa", para: "Video con placa de texto", listo: true },
    { id: "imagen", nombre: "Imagen", para: "Video con foto abajo" },
    { id: "vertical", nombre: "Vertical", para: "Video a pantalla completa" },
  ];
  const est = { formato: "placa", archivo: null, url: "", dur: 0, vw: 0, vh: 0, ini: 0, fin: 0, titulo: "", descripcion: "",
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

  let capaPlaca = null, claveCapa = "";
  // todo lo que queda fijo (placa, textos, logo) se dibuja una sola vez
  function capa() {
    const clave = JSON.stringify([est.formato, est.titulo, est.descripcion, !!logo?.naturalWidth]);
    if (capaPlaca && clave === claveCapa) return capaPlaca;
    const c = document.createElement("canvas"); c.width = M.ancho; c.height = M.alto;
    const x = c.getContext("2d"), P = M.placa, C = M.colores;
    x.fillStyle = C.azul; x.fillRect(0, P.placa.y, M.ancho, P.placa.h);
    x.save(); x.beginPath(); x.rect(0, P.placa.y, M.ancho, P.placa.h); x.clip();
    x.strokeStyle = C.blanco; x.globalAlpha = P.placa.tramaOpacidad; x.lineWidth = 2; x.beginPath();
    for (let d = -P.placa.h; d < M.ancho + P.placa.h; d += P.placa.rombo) {
      x.moveTo(d, P.placa.y); x.lineTo(d + P.placa.h, P.placa.y + P.placa.h);
      x.moveTo(d, P.placa.y); x.lineTo(d - P.placa.h, P.placa.y + P.placa.h);
    }
    x.stroke(); x.restore();
    x.fillStyle = C.dorado; x.fillRect(P.linea.x, P.linea.y, P.linea.w, P.linea.h);
    // textos: se mide el bloque por sus mayúsculas y se centra contra la línea
    const T = P.titulo, D = P.descripcion;
    x.font = FT(T.tam); x.textBaseline = "alphabetic"; x.fillStyle = C.blanco;
    const lin = renglones(x, est.titulo.toUpperCase(), T.hasta - T.x), altoT = x.measureText("H").actualBoundingBoxAscent;
    const desc = est.descripcion.trim(); x.font = FD(D.tam); const altoD = x.measureText("H").actualBoundingBoxAscent;
    const hT = lin.length ? altoT + (lin.length - 1) * T.interlineado : 0, hD = desc ? altoD : 0;
    let y = P.linea.y + (P.linea.h - (hT + hD + (hT && hD ? D.separacion : 0))) / 2;
    x.font = FT(T.tam);
    lin.forEach((l, i) => x.fillText(l, T.x, y + altoT + i * T.interlineado));
    if (hT) y += hT + D.separacion;
    if (desc) { x.font = FD(D.tam); x.fillText(desc, T.x, y + altoD); }
    if (logo?.naturalWidth) { x.imageSmoothingQuality = "high"; x.drawImage(logo, P.logo.x - P.logo.d / 2, P.logo.y - P.logo.d / 2, P.logo.d, P.logo.d); }
    capaPlaca = c; claveCapa = clave;
    return c;
  }
  // un cuadro completo. "poner" dibuja el pedazo de video (cambia si viene de la vista previa o del archivo)
  function pintar(ctx, sw, sh, poner) {
    ctx.fillStyle = M.colores.azul; ctx.fillRect(0, 0, M.ancho, M.alto);
    ctx.imageSmoothingQuality = "high";
    if (sw && sh) { const b = M[est.formato].video, r = recorte(sw, sh, b, est.video); poner(ctx, r, b); }
    ctx.drawImage(capa(), 0, 0);
  }

  // ---------- avisos de texto ----------
  function problemas() {
    const x = document.createElement("canvas").getContext("2d"), T = M.placa.titulo, D = M.placa.descripcion, ancho = T.hasta - T.x, out = {};
    x.font = FT(T.tam);
    const lin = renglones(x, est.titulo.toUpperCase(), ancho), larga = lin.find((l) => x.measureText(l).width > ancho);
    if (larga) out.titulo = `"${larga}" no entra en un renglón.`;
    else if (lin.length > T.lineas) out.titulo = `Ocupa ${lin.length} renglones y entran ${T.lineas}. Acortalo.`;
    const d = est.descripcion.trim(); x.font = FD(D.tam); const w = x.measureText(d).width;
    if (w > ancho) { let n = 0; while (x.measureText(d.slice(0, d.length - n)).width > ancho) n++; out.descripcion = `No entra en un renglón: ${n === 1 ? "sobra 1 letra" : `sobran ${n} letras`}.`; }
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
            <svg viewBox="0 0 54 96" aria-hidden="true">${mini[f.id]}</svg><b>${f.nombre}</b><span>${f.listo ? f.para : "Próximamente"}</span></button>`).join("")}</div>
        </section>
        <section class="r-bloque"><h2>Video</h2>
          <label class="r-subir"><input type="file" accept="video/*,.mov,.mp4,.webm"><span>Elegir video</span></label>
          <p class="r-dato" data-e="archivo">No se sube a ningún lado: se arma en tu compu.</p>
          <div class="r-corte" hidden>
            <div class="r-pista"><i></i><b></b><input type="range" data-r="ini" min="0" step="0.05" aria-label="Inicio"><input type="range" data-r="fin" min="0" step="0.05" aria-label="Fin"></div>
            <div class="r-fila"><button type="button" data-a="ini">Empieza acá</button><button type="button" data-a="fin">Termina acá</button><span class="r-tiempos"></span></div>
          </div>
        </section>
        <section class="r-bloque"><h2>Textos</h2>
          <label class="r-campo">Título<textarea data-t="titulo" rows="3" placeholder="Los Pumas 7s ganaron la final en Sudáfrica"></textarea><em data-p="titulo"></em></label>
          <label class="r-campo">Descripción<input data-t="descripcion" type="text" placeholder="Fue 24-17 en Ciudad del Cabo"><em data-p="descripcion"></em></label>
        </section>
        <section class="r-bloque r-enc" hidden><h2>Encuadre del video</h2>
          <p class="r-dato">Arrastrá el video en la vista previa para moverlo.</p>
          <label class="r-desliza">Zoom<input type="range" data-z min="1" max="3" step="0.01" value="1"><output>1.0x</output></label>
          <button type="button" data-a="centrar">Volver al centro</button>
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
    Promise.all([document.fonts.load(FT(72), "ÁÑ"), document.fonts.load(FD(44), "áñ")]).then(() => { claveCapa = ""; refrescar(); });
    escuchar();
  }
  function previa() {
    pintar(lienzo.getContext("2d"), est.vw, est.vh, (c, r, b) => c.drawImage(video, r.x, r.y, r.w, r.h, b.x, b.y, b.w, b.h));
    const m = $(".r-pista i"); if (m && est.dur) m.style.left = (video.currentTime / est.dur * 100) + "%";
  }
  function refrescar() {
    const p = problemas(), hay = !!est.archivo;
    for (const k of ["titulo", "descripcion"]) { $(`[data-p="${k}"]`).textContent = p[k] || ""; $(`[data-t="${k}"]`).classList.toggle("mal", !!p[k]); }
    $(".r-corte").hidden = $(".r-enc").hidden = !hay; $('[data-a="play"]').disabled = !hay;
    const falta = !hay ? "Falta elegir el video." : !est.titulo.trim() ? "Falta el título." : p.titulo ? "El título no entra." : p.descripcion ? "La descripción no entra." : "";
    $('[data-e="falta"]').textContent = est.generando ? "Dejá esta pestaña abierta hasta que termine." : falta;
    $(".r-generar").disabled = !!falta || !!est.generando;
    if (hay) {
      const a = $('[data-r="ini"]'), b = $('[data-r="fin"]'); a.max = b.max = est.dur; a.value = est.ini; b.value = est.fin;
      const t = $(".r-pista b"); t.style.left = est.ini / est.dur * 100 + "%"; t.style.right = 100 - est.fin / est.dur * 100 + "%";
      $(".r-tiempos").textContent = `${reloj(est.ini)} a ${reloj(est.fin)} · ${(est.fin - est.ini).toFixed(1)} s`;
      $("[data-z]").value = est.video.zoom; $(".r-desliza output").textContent = est.video.zoom.toFixed(1) + "x";
    }
    previa();
  }
  // si se toca algo después de generar, el archivo viejo ya no sirve
  function cambio() { if (est.salida) { URL.revokeObjectURL(est.salida); est.salida = null; $(".r-listo").hidden = true; } refrescar(); }
  function pausar() { video.pause(); $('[data-a="play"]').textContent = "Reproducir"; }
  function ir(t) { pausar(); video.currentTime = limitar(t, 0, Math.max(0, est.dur - 0.03)); }

  async function subir(f) {
    if (!f) return;
    const d = $('[data-e="archivo"]'); d.textContent = "Abriendo…";
    pausar(); const url = URL.createObjectURL(f);
    const ok = await new Promise((r) => { video.onloadeddata = () => r(true); video.onerror = () => r(false); video.src = url; });
    video.onerror = null;
    if (!ok || !video.videoWidth) {
      URL.revokeObjectURL(url); est.archivo = null; est.vw = est.vh = 0;
      d.textContent = "Este navegador no puede abrir ese video. Si es de iPhone, pasalo a MP4 (H.264) o probá con otro."; cambio(); return;
    }
    if (est.url) URL.revokeObjectURL(est.url);
    Object.assign(est, { archivo: f, url, dur: video.duration, vw: video.videoWidth, vh: video.videoHeight, ini: 0, fin: Math.min(video.duration, M.maxSegundos), video: { zoom: 1, x: 50, y: 50 } });
    const vert = est.vh > est.vw, b = M[est.formato].video, r = recorte(est.vw, est.vh, b, est.video);
    const nota = vert ? "Es vertical: le va mejor el formato Vertical (próximamente). En Placa se recorta arriba y abajo." : r.w / est.vw < 0.95 ? `Es horizontal: en Placa se ve el ${Math.round(r.w / est.vw * 100)}% del ancho. Encuadralo.` : "";
    d.textContent = `${f.name.length > 40 ? f.name.slice(0, 37) + "…" : f.name} · ${est.vw}x${est.vh} · ${reloj(est.dur)}. ${nota}`;
    $(".r-subir span").textContent = "Cambiar video"; cambio();
  }

  function escuchar() {
    video.onseeked = previa;
    const paso = () => { if (video.paused) return; if (video.currentTime >= est.fin) { video.currentTime = est.ini; } previa(); requestAnimationFrame(paso); };
    video.onplay = () => { $('[data-a="play"]').textContent = "Pausar"; requestAnimationFrame(paso); };
    video.onended = () => { video.currentTime = est.ini; video.play().catch(pausar); };
    $('input[type="file"]').onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; subir(f); };
    raiz.querySelectorAll("[data-t]").forEach((el) => (el.oninput = () => { est[el.dataset.t] = el.value; cambio(); }));
    const mover = (que, t) => {
      if (que === "ini") { est.ini = limitar(t, 0, est.fin - 0.5); est.fin = Math.min(est.fin, est.ini + M.maxSegundos); }
      else { est.fin = limitar(t, est.ini + 0.5, est.dur); est.ini = Math.max(est.ini, est.fin - M.maxSegundos); }
      est.ini = Math.max(0, est.ini);
    };
    raiz.querySelectorAll("[data-r]").forEach((el) => (el.oninput = () => { mover(el.dataset.r, +el.value); ir(el.dataset.r === "ini" ? est.ini : est.fin); cambio(); }));
    $("[data-z]").oninput = (e) => { est.video.zoom = +e.target.value; cambio(); };
    $("[data-guia]").onchange = (e) => { est.guia = e.target.checked; $(".r-guia").toggleAttribute("hidden", !est.guia); $(".r-guia-txt").hidden = !est.guia; };
    raiz.addEventListener("click", (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
      if (a === "play") { if (!video.paused) return pausar(); if (video.currentTime < est.ini || video.currentTime >= est.fin - 0.05) video.currentTime = est.ini; video.play().catch(pausar); }
      if (a === "ini" || a === "fin") { mover(a, video.currentTime); cambio(); }
      if (a === "centrar") { est.video = { zoom: 1, x: 50, y: 50 }; cambio(); }
      if (a === "cancelar") est.generando?.cancelar();
    });
    $(".r-generar").onclick = generar;
    // arrastrar el video en la vista previa
    let desde = null;
    lienzo.onpointerdown = (e) => {
      if (!est.archivo || est.generando) return;
      const esc = M.ancho / lienzo.clientWidth, c = lienzo.getBoundingClientRect(), b = M[est.formato].video;
      const y = (e.clientY - c.top) * esc; if (y < b.y || y > b.y + b.h) return;
      desde = { x: e.clientX, y: e.clientY, ex: est.video.x, ey: est.video.y, esc }; lienzo.setPointerCapture(e.pointerId); e.preventDefault();
    };
    lienzo.onpointermove = (e) => {
      if (!desde) return;
      const b = M[est.formato].video, r = recorte(est.vw, est.vh, b, est.video), k = r.w / b.w; // píxeles del original por píxel del lienzo
      const sx = est.vw - r.w, sy = est.vh - r.h;
      if (sx > 0.5) est.video.x = limitar(desde.ex - (e.clientX - desde.x) * desde.esc * k / sx * 100, 0, 100);
      if (sy > 0.5) est.video.y = limitar(desde.ey - (e.clientY - desde.y) * desde.esc * k / sy * 100, 0, 100);
      cambio();
    };
    lienzo.onpointerup = lienzo.onpointercancel = () => (desde = null);
  }

  // ---------- archivo final ----------
  const guiones = {};
  const cargar = (src) => (guiones[src] ||= new Promise((ok, mal) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { delete guiones[src]; mal(new Error("red")); }; document.head.append(s); }));

  async function generar() {
    if (est.generando) return;
    pausar();
    let conv = null, cancelado = false, seguro = null, vigia = 0;
    est.generando = { cancelar: () => { cancelado = true; conv?.cancel(); } };
    raiz.classList.add("generando"); raiz.querySelectorAll(".r-controles section:not(.r-fin) :is(input, textarea, button)").forEach((x) => { if (!x.disabled) { x.disabled = true; x.dataset.trabado = "1"; } });
    const caja = $(".r-progreso"), barra = $("progress"), txt = $(".r-progreso span"); caja.hidden = false; barra.value = 0; txt.textContent = "Preparando…";
    $(".r-listo").hidden = true; refrescar();
    const arranque = performance.now();
    try {
      if (!window.VideoEncoder) throw new Error("viejo");
      seguro = await navigator.wakeLock?.request("screen").catch(() => null); // que no se apague la pantalla
      await cargar(BUNNY); await document.fonts.ready;
      const B = window.Mediabunny;
      const input = new B.Input({ source: new B.BlobSource(est.archivo), formats: B.ALL_FORMATS });
      const pistaA = await input.getPrimaryAudioTrack();
      if (pistaA && (await pistaA.getCodec()) !== "aac" && !(await B.canEncodeAudio("aac"))) { await cargar(AAC); window.MediabunnyAacEncoder.registerAacEncoder(); }
      const output = new B.Output({ format: new B.Mp4OutputFormat({ fastStart: "in-memory" }), target: new B.BufferTarget() });
      const c = new OffscreenCanvas(M.ancho, M.alto), ctx = c.getContext("2d", { alpha: false });
      conv = await B.Conversion.init({ input, output, tracks: "primary", trim: { start: est.ini, end: est.fin }, showWarnings: false,
        video: { codec: "avc", bitrate: M.bitrate, forceTranscode: true, keyFrameInterval: 2, processedWidth: M.ancho, processedHeight: M.alto, allowTransformationMetadata: false,
          process: (s) => { pintar(ctx, s.displayWidth, s.displayHeight, (x, r, b) => s.draw(x, r.x, r.y, r.w, r.h, b.x, b.y, b.w, b.h)); return c; } },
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
      a.download = "reel-" + (est.titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 41).replace(/-[^-]*$/, (m, i, t) => (t.length > 40 ? "" : m)) || "ad") + ".mp4";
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
