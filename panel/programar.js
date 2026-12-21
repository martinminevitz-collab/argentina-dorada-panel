// 📅 PROGRAMAR EN IG: ventana para programar lo armado en 🎨 Gráficas + pestaña "📅 Programados".
// Sube las imágenes/videos a la base (carpeta "programados") y deja una fila en la tabla "programados".
// El bot de GitHub (bots/publicador) publica cada 15 minutos y después borra los archivos.
(function () {
  const TIPOS = { feed: "Feed (foto o carrusel)", historia: "Historia", reel: "Reel (video)" };
  const ESTADOS = { programado: "⏳ Programado", publicando: "📤 Publicando", publicado: "✅ Publicado", error: "⚠️ Error", cancelado: "Cancelado" };
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dos = (n) => String(n).padStart(2, "0");
  const local = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
  const lindo = (iso) => new Date(iso).toLocaleString("es-AR", { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
  const quien = (mail) => (mail || "").split("@")[0];

  // mejor horario según los números (15 a 18 h): hoy a las 16 si todavía se llega, si no mañana
  function sugerida() {
    const d = new Date(); d.setSeconds(0, 0);
    const hoy16 = new Date(d); hoy16.setHours(16, 0);
    if (hoy16 - d > 20 * 60e3) return hoy16;
    const man = new Date(hoy16); man.setDate(man.getDate() + 1); return man;
  }

  // Instagram solo acepta imágenes en JPG (máx. 8 MB): las PNG del panel se pasan a JPG antes de subir
  async function aJPG(f) {
    if (!f.type.startsWith("image") || f.type === "image/jpeg") return f;
    const bmp = await createImageBitmap(f);
    const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
    const x = c.getContext("2d");
    x.fillStyle = "#0A1626"; // azul noche: lo transparente no queda blanco (texto claro sobre blanco no se lee)
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(bmp, 0, 0);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.92));
    return new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  }

  function abrir({ archivos, formato = "feed", texto = "" }) {
    const hayVideo = archivos.some((f) => f.type.startsWith("video"));
    const tipoInicial = formato === "story" ? "historia" : archivos.length === 1 && hayVideo ? "reel" : "feed";
    const dlg = document.createElement("dialog"); dlg.className = "prog-dialogo";
    const urls = archivos.map((f) => URL.createObjectURL(f));
    dlg.innerHTML = `<form method="dialog" class="prog-form">
      <h3>📅 Programar en Instagram</h3>
      <div class="prog-miniaturas">${archivos.map((f, i) => f.type.startsWith("video") ? `<video src="${urls[i]}" muted playsinline></video>` : `<img src="${urls[i]}" alt="">`).join("")}</div>
      <label>Tipo <select name="tipo">${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}" ${k === tipoInicial ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>Día y hora <input type="datetime-local" name="cuando" required value="${local(sugerida())}" min="${local(new Date(Date.now() + 5 * 60e3))}"></label>
      <p class="ayuda">Sugerido: entre las 15 y las 18 h (el mejor horario según los números). Sale hasta 15 minutos después de la hora elegida.</p>
      <label class="prog-texto">Texto del posteo <textarea name="texto" rows="7" maxlength="2200">${esc(texto)}</textarea>
        <span class="ayuda">Las @cuentas del texto se etiquetan solas en la foto (portada del carrusel o reel), hasta 20.</span></label>
      <label class="prog-colab">Colaboradores (opcional, hasta 3 @cuentas)
        <input name="colab" placeholder="@lasleonasarg, @cahockey" autocomplete="off">
        <span class="ayuda">Si aceptan, el posteo aparece también en su perfil y en el feed de sus seguidores. No va en historias.</span>
        <span class="prog-sugeridos"></span></label>
      <label class="prog-fb"><input type="checkbox" name="facebook" checked> También en la página de Facebook (Threads se repite solo desde Instagram)</label>
      <p class="prog-msj" role="status"></p>
      <div class="g-acciones"><button value="cancelar" formnovalidate>Cancelar</button><button value="ya" formnovalidate>Publicar ahora</button><button class="principal" value="ok">Programar</button></div>
    </form>`;
    document.body.append(dlg);
    const f = dlg.querySelector("form"), msj = dlg.querySelector(".prog-msj");
    // sugerencias: las @cuentas del texto, para sumarlas con un toque
    const sugeridos = f.querySelector(".prog-sugeridos");
    const cuentasTexto = () => [...new Set((f.texto.value.match(/(?<![\w.])@[A-Za-z0-9._]{1,30}/g) || []).map((c) => c.replace(/\.$/, "")))].filter((c) => c.toLowerCase() !== "@argentinadorada").slice(0, 8);
    const pintarSug = () => { sugeridos.innerHTML = cuentasTexto().map((c) => `<button type="button" class="prog-sug">+ ${esc(c)}</button>`).join(""); };
    sugeridos.addEventListener("click", (ev) => {
      const b = ev.target.closest(".prog-sug"); if (!b) return;
      const lista = f.colab.value.split(/[\s,]+/).filter(Boolean); const c = b.textContent.slice(2);
      if (lista.length < 3 && !lista.includes(c)) f.colab.value = [...lista, c].join(", ");
    });
    f.texto.addEventListener("input", pintarSug); pintarSug();
    const refrescar = () => {
      const t = f.tipo.value;
      f.querySelector(".prog-colab").hidden = t === "historia";
      f.querySelector(".prog-texto").hidden = t === "historia";
      f.querySelector(".prog-fb").hidden = t === "historia";
    };
    f.tipo.onchange = refrescar; refrescar();
    const cerrar = () => { urls.forEach(URL.revokeObjectURL); dlg.remove(); };
    dlg.addEventListener("close", cerrar);
    f.addEventListener("submit", async (ev) => {
      const ya = ev.submitter?.value === "ya";
      if (ev.submitter?.value !== "ok" && !ya) return;
      ev.preventDefault();
      if (ya && !confirm(`¿Publicar ahora en Instagram${f.tipo.value !== "historia" && f.facebook.checked ? " y Facebook" : ""}? Sale en 1 o 2 minutos.`)) return;
      const tipo = f.tipo.value, cuando = ya ? new Date() : new Date(f.cuando.value);
      const videos = archivos.filter((a) => a.type.startsWith("video"));
      if (tipo === "reel" && (archivos.length !== 1 || !videos.length)) return (msj.textContent = "El reel tiene que ser un solo video (armalo con 🎬 Video animado).");
      if (tipo === "feed" && archivos.length > 10) return (msj.textContent = "Instagram deja hasta 10 páginas por carrusel.");
      if (!ya && cuando - Date.now() < 2 * 60e3) return (msj.textContent = "Elegí una hora de acá a por lo menos unos minutos.");
      const boton = ev.submitter; boton.disabled = true;
      const id = crypto.randomUUID(), subidos = [];
      try {
        for (const [i, original] of archivos.entries()) {
          msj.textContent = `Subiendo ${i + 1} de ${archivos.length}…`;
          const a = await aJPG(original);
          const ext = (a.name.split(".").pop() || (a.type.includes("png") ? "png" : "mp4")).toLowerCase();
          const ruta = `${id}/${dos(i + 1)}.${ext}`;
          await Base.subirProgramado(ruta, a);
          subidos.push({ ruta, video: a.type.startsWith("video") });
        }
        const colaboradores = tipo === "historia" ? [] : f.colab.value.split(/[\s,]+/).map((c) => c.replace(/^@/, "")).filter(Boolean).slice(0, 3);
        await Base.programar({ id, tipo, archivos: subidos, ...(colaboradores.length ? { colaboradores } : {}), texto: tipo === "historia" ? "" : f.texto.value.trim(), cuando: cuando.toISOString(), facebook: tipo !== "historia" && f.facebook.checked });
        if (ya) {
          const alToque = await Base.publicarYa();
          msj.textContent = alToque ? "Saliendo: en 1 o 2 minutos está publicado. Lo ves en la pestaña Programados." : "Guardado para ya. Sale en la próxima pasada del bot (máximo 15 minutos).";
          setTimeout(() => dlg.close(), 2500);
        } else {
          msj.textContent = "¡Listo! Queda en la pestaña 📅 Programados.";
          setTimeout(() => dlg.close(), 1200);
        }
      } catch (e) {
        console.error(e);
        await Base.borrarArchivosProgramado({ archivos: subidos }).catch(() => {});
        msj.textContent = /bucket|relation|programados/i.test(e.message || "") ? "Falta activar esto en la base (correr supabase/programados.sql)." : `No se pudo programar: ${e.message || e}`;
        boton.disabled = false;
      }
    });
    dlg.showModal();
  }

  // ---------- pestaña 📅 Programados ----------
  async function dibujar(lista) {
    lista.classList.add("modo-numeros");
    const caja = document.createElement("div"); caja.className = "prog-lista";
    lista.append(caja);
    if (!window.Base?.activa?.()) { caja.innerHTML = `<p class="vacio">Entrá con tu mail (arriba) para ver y programar publicaciones.</p>`; return; }
    caja.innerHTML = `<p class="ayuda">Para programar: armá la gráfica en 🎨 Gráficas y tocá "📅 Programar en IG" (para reels, primero 🎬 Video animado). El bot publica cada 15 minutos y después borra los archivos de la base.</p><p class="vacio">Cargando…</p>`;
    let filas;
    try { filas = await Base.programados(); }
    catch (e) { caja.querySelector(".vacio").textContent = /relation|programados/i.test(e.message || "") ? "Falta activar esto en la base (correr supabase/programados.sql)." : "No se pudo cargar la lista."; return; }
    const hace14 = Date.now() - 14 * 864e5;
    const grupos = [
      ["Próximos", filas.filter((f) => ["programado", "publicando"].includes(f.estado)).sort((a, b) => new Date(a.cuando) - new Date(b.cuando))],
      ["Con error", filas.filter((f) => f.estado === "error")],
      ["Publicados (últimos 14 días)", filas.filter((f) => f.estado === "publicado" && new Date(f.cuando) > hace14)],
    ];
    caja.querySelector(".vacio").remove();
    for (const [titulo, fs] of grupos) {
      if (!fs.length && titulo !== "Próximos") continue;
      const sec = document.createElement("section"); sec.className = "nu-caja";
      sec.innerHTML = `<h3>${titulo} <small>(${fs.length})</small></h3>${fs.length ? "" : `<p class="ayuda">No hay nada programado. Con 1 o 2 posteos atemporales por día, la cuenta publica sola a la mejor hora.</p>`}`;
      for (const f of fs) sec.append(tarjeta(f, lista));
      caja.append(sec);
    }
  }

  function tarjeta(f, lista) {
    const el = document.createElement("article"); el.className = "prog-item";
    const primero = (f.archivos || [])[0];
    const mini = !primero || f.estado === "publicado" ? `<span class="prog-mini prog-mini-vacio">${f.tipo === "historia" ? "Historia" : f.tipo === "reel" ? "Reel" : "Feed"}</span>`
      : primero.video ? `<video class="prog-mini" src="${Base.urlProgramado(primero.ruta)}" muted playsinline preload="metadata"></video>` : `<img class="prog-mini" src="${Base.urlProgramado(primero.ruta)}" alt="" loading="lazy">`;
    el.innerHTML = `${mini}<div class="prog-info">
      <p><b>${esc(lindo(f.cuando))}</b> · ${esc(TIPOS[f.tipo] || f.tipo)}${f.archivos?.length > 1 ? ` · ${f.archivos.length} páginas` : ""}${f.facebook ? " · + Facebook" : ""}${f.colaboradores?.length ? ` · con ${f.colaboradores.map((c) => "@" + esc(c)).join(", ")}` : ""} <span class="prog-estado prog-${f.estado}">${ESTADOS[f.estado] || f.estado}</span></p>
      ${f.texto ? `<p class="prog-txt">${esc(f.texto.split("\n").slice(0, 2).join(" ").slice(0, 160))}</p>` : ""}
      <p class="prog-meta">Programó ${esc(quien(f.creado_por))}${f.resultado ? ` · ${esc(f.resultado)}` : ""}</p>
      <div class="prog-botones"></div></div>`;
    const bot = el.querySelector(".prog-botones");
    const accion = (t, fn, clase = "") => { const b = document.createElement("button"); b.textContent = t; b.className = clase;
      b.onclick = async () => { b.disabled = true; try { await fn(); dibujarDeNuevo(lista); } catch (e) { alert("No se pudo: " + (e.message || e)); b.disabled = false; } }; bot.append(b); };
    if (f.estado === "programado") {
      const hora = document.createElement("input"); hora.type = "datetime-local"; hora.value = local(new Date(f.cuando)); hora.className = "prog-hora";
      bot.append(hora);
      accion("Cambiar hora", () => Base.cambiarProgramado(f.id, { cuando: new Date(hora.value).toISOString() }));
      accion("Cancelar", async () => { if (!confirm("¿Cancelar esta publicación?")) return; await Base.cambiarProgramado(f.id, { estado: "cancelado" }); await Base.borrarProgramado(f); });
    }
    if (f.estado === "error") {
      accion("Reintentar ahora", async () => { await Base.cambiarProgramado(f.id, { estado: "programado", cuando: new Date().toISOString(), resultado: null }); Base.publicarYa(); }, "principal");
      accion("Borrar", () => Base.borrarProgramado(f));
    }
    if (f.estado === "publicado") {
      if (f.link) { const a = document.createElement("a"); a.href = f.link; a.target = "_blank"; a.rel = "noopener"; a.className = "boton"; a.textContent = "Ver en Instagram"; bot.append(a); }
      accion("Sacar de la lista", () => Base.borrarProgramado(f));
    }
    return el;
  }

  function dibujarDeNuevo(lista) { lista.querySelector(".prog-lista")?.remove(); dibujar(lista); }

  window.Programar = { abrir, dibujar };
})();
