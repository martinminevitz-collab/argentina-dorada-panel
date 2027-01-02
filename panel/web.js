// SECCIÓN WEB – todo el contenido de argentinadorada.com.ar desde el panel: crear, editar, publicar y eliminar,
// sin entrar a WordPress. Cada persona conecta SU usuario de la web con una "contraseña de aplicación" (se crea en
// su perfil de WordPress); queda guardada solo en este navegador y se puede revocar desde ese perfil.
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CLAVE = "ad_web_conexion";
  const WEB = "https://argentinadorada.com.ar";

  // Campos: [clave, etiqueta, tipo]. Tipos: texto, area, fecha, url, metal, cuerpo (editor), deporte, edicion,
  // atletas (varios), nota (una), titulo, bajada, foto. Los "ad_*" son campos propios de la web.
  const SECCIONES = {
    notas: { nombre: "Notas", nueva: "Nueva nota", ruta: "posts", categoria: "notas" },
    entrevistas: { nombre: "Entrevistas", nueva: "Nueva entrevista", ruta: "posts", categoria: "entrevistas" },
    investigaciones: { nombre: "Investigaciones", nueva: "Nueva investigación", ruta: "posts", categoria: "investigaciones" },
    atletas: { nombre: "Atletas", nueva: "Nuevo atleta", ruta: "atletas" },
    medallas: { nombre: "Medallas", nueva: "Nueva medalla", ruta: "medallas" },
    agenda: { nombre: "Agenda", nueva: "Nuevo evento", ruta: "eventos" },
    resultados: { nombre: "Resultados", nueva: "Nuevo resultado", ruta: "resultados" },
  };
  const NOTA = [["foto", "Foto principal", "foto"], ["ad_video_youtube", "…o video de YouTube en la portada (pegá el link; si lo ponés, va el video en vez de la foto)", "url"],
    ["credito", "Crédito de la foto (sale debajo de la foto; ej.: Foto: COA)", "credito"], ["titulo", "Título", "titulo"], ["bajada", "Bajada", "bajada"], ["cuerpo", "Texto de la nota", "cuerpo"],
    ["seccion", "Sección", "seccion"], ["deporte", "Deporte", "deporte"], ["ad_atleta", "Atletas de la nota", "atletas"],
    ["sticky", "Nota destacada de la portada (si hay varias marcadas, sale la más nueva)", "destacada"]];
  const CAMPOS = {
    notas: NOTA, entrevistas: NOTA, investigaciones: NOTA,
    atletas: [["foto", "Foto (arrastrala: el círculo es lo que se ve en la página de atletas)", "foto"], ["ad_foto_pos", "", "fotopos"], ["ad_foto_zoom", "", "fotopos"], ["ad_nombre", "Nombre", "texto"], ["ad_apellido", "Apellido", "texto"], ["ad_apodo", "Apodo (opcional)", "texto"], ["deporte", "Deporte", "deporte"],
      ["ad_especialidad", "Especialidad / disciplina", "texto"], ["ad_nacimiento", "Fecha de nacimiento", "fecha"], ["ad_ciudad", "Ciudad", "texto"],
      ["ad_club", "Club", "texto"], ["ad_instagram", "Instagram (link)", "url"], ["ad_foto_creditos", "Créditos de la foto", "texto"], ["ad_destacados", "Datos destacados (uno por renglón; si arranca con un número, la web lo muestra grande. Ej.: 5 Juegos Olímpicos / 39 medallas en Sudamericanos de natación (récord) / Abanderada en Tokio 2020)", "area"], ["ad_otras_medallas", "Otras medallas y títulos (torneos fuera del medallero: no suman en ningún total)", "otras"], ["ad_otros_resultados", "Otros resultados (solo los grandes resultados sin medalla: finales, 4° puestos, diplomas, récords; no cada torneo)", "otrosres"], ["cuerpo", "Biografía (por ahora no se muestra en la web)", "cuerpo"]],
    medallas: [["ad_metal", "Metal", "metal"], ["edicion", "Edición", "edicion"], ["deporte", "Deporte", "deporte"], ["ad_prueba", "Prueba", "texto"],
      ["ad_equipo", "Nombre del equipo (si es de equipo)", "texto"], ["ad_atleta", "Atletas", "atletas"], ["ad_deportistas_txt", "Deportistas (texto original)", "area"]],
    agenda: [["titulo", "Evento", "titulo"], ["ad_inicio", "Empieza", "fecha"], ["ad_fin", "Termina", "fecha"], ["ad_lugar", "Lugar", "texto"],
      ["ad_transmision", "Dónde verlo", "area"], ["ad_link", "Link oficial", "url"], ["deporte", "Deporte", "deporte"], ["ad_atleta", "Atletas que participan", "atletas"], ["cuerpo", "Detalle", "cuerpo"]],
    resultados: [["titulo", "Título interno", "titulo"], ["ad_fecha", "Fecha", "fecha"], ["ad_competencia", "Torneo / competencia", "texto"],
      ["ad_resultado", "Lo principal (una frase)", "texto"],
      ["cuerpo", "Detalle (un renglón por resultado, con barras: puesto | prueba o deportista | marca. Ej.: Bronce | 400 m combinado | 4:22.66. Medallas: Dorada, Plateada o Bronce. «Grupo» arma los subtítulos. Sin barras sale como texto)", "detalle"],
      ["deporte", "Deporte", "deporte"], ["ad_atleta", "Atletas", "atletas"], ["ad_nota", "Nota relacionada", "nota"]],
  };

  const est = { seccion: (() => { try { return localStorage.getItem("ad-web-seccion") || "notas"; } catch { return "notas"; } })(), estado: "draft", buscar: "", deporte: "", edicion: "", competencia: "", pagina: 1, total: 0, items: [], cat: null, deportes: null, ediciones: null };

  function conexion() { try { return JSON.parse(localStorage.getItem(CLAVE)) || null; } catch { return null; } }

  async function api(ruta, { metodo = "GET", cuerpo, archivo } = {}) {
    const c = conexion();
    const credencial = btoa(unescape(encodeURIComponent(c.usuario + ":" + c.clave)));
    // "X-AD-Auth" lleva lo mismo: el hosting de la web descarta "Authorization" y el plugin lo lee de ahí.
    const cab = { Authorization: "Basic " + credencial, "X-AD-Auth": credencial };
    let body;
    if (archivo) {
      cab["Content-Type"] = archivo.type || "image/jpeg";
      cab["Content-Disposition"] = `attachment; filename="${encodeURIComponent(archivo.name.replace(/"/g, ""))}"`;
      body = archivo;
    } else if (cuerpo) {
      cab["Content-Type"] = "application/json";
      body = JSON.stringify(cuerpo);
    }
    const r = await fetch(`${c.web}/wp-json/wp/v2/${ruta}`, { method: metodo, headers: cab, body });
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(datos.message || `La web respondió ${r.status}`), { codigo: datos.code || "" });
    return { datos, total: Number(r.headers.get("X-WP-Total") || 0) };
  }
  // Todas las páginas de una lista corta (deportes, ediciones, secciones).
  async function todo(ruta) {
    let pag = 1, sal = [];
    for (;;) {
      // si la lista tiene justo 100 (o 200…), la página siguiente no existe y la web contesta con un error: ahí ya está todo leído
      const { datos, total } = await api(`${ruta}${ruta.includes("?") ? "&" : "?"}per_page=100&page=${pag}`)
        .catch((err) => { if (pag > 1 && err.codigo === "rest_post_invalid_page_number") return { datos: [], total: sal.length }; throw err; });
      sal = sal.concat(datos);
      if (datos.length < 100 || (total && sal.length >= total)) return sal;
      pag++;
    }
  }

  // ---------- conexión ----------
  function cajaConexion(lista) {
    const c = conexion();
    const caja = document.createElement("section");
    caja.className = "cuenta w-cuenta-web";
    if (c) {
      caja.innerHTML = `Web: <b>argentinadorada.com.ar</b> · conectado como <b>${esc(c.nombre)}</b> · <button type="button" class="link-btn">Desconectar</button>`;
      $("button", caja).onclick = () => { localStorage.removeItem(CLAVE); dibujar(lista); };
      return caja;
    }
    caja.innerHTML = `
      <label><b>Conectá la web</b> · no es tu Gmail</label>
      <p class="ayuda">Con el Gmail ya entraste al panel. Para editar la web hace falta un segundo paso, una sola vez por celu o compu.</p>
      <ol class="w-pasos">
        <li><a class="w-abrir" href="${WEB}/wp-admin/profile.php#application-passwords-section" target="_blank" rel="noopener">Abrir mi perfil de la web ↗</a> <span class="ayuda">(se abre en otra pestaña; si pide entrar, usá tu usuario y contraseña de WordPress)</span></li>
        <li>Bajá hasta <em>Contraseñas de aplicación</em>, escribí <b>Panel</b> y tocá <em>Añadir nueva contraseña de aplicación</em>.</li>
        <li>Copiá la contraseña larga que aparece (se muestra una sola vez), volvé a esta pestaña y completá abajo.</li>
      </ol>
      <form class="w-conectar">
        <div class="fila-entrar"><input name="usuario" required autocomplete="username" placeholder="Tu usuario de WordPress (no el mail)"></div>
        <div class="fila-entrar"><input name="clave" required autocomplete="off" placeholder="Contraseña de aplicación (la larga)"><button>Conectar</button></div>
        <p class="ayuda w-msj" role="status"></p>
        <p class="ayuda">¿No te acordás tu usuario o contraseña de WordPress? Pedíselo a quien administra la web. No mandes contraseñas por chat.</p>
      </form>`;
    $("form", caja).onsubmit = async (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      const datos = { web: WEB, usuario: f.get("usuario").trim(), clave: f.get("clave").replace(/\s+/g, "") };
      localStorage.setItem(CLAVE, JSON.stringify(datos));
      $(".w-msj", caja).textContent = "Probando…";
      try {
        const { datos: yo } = await api("users/me?context=edit&_fields=name");
        localStorage.setItem(CLAVE, JSON.stringify({ ...datos, nombre: yo.name }));
        dibujar(lista);
      } catch (e) {
        localStorage.removeItem(CLAVE);
        // Con el cartel prendido, una clave mala vuelve como "Estamos actualizándonos".
        $(".w-msj", caja).textContent = /actualiz/i.test(e.message) ? "No se reconoció el usuario o la contraseña de aplicación. Revisalos y probá de nuevo." : "No se pudo conectar: " + e.message;
      }
    };
    return caja;
  }

  // ---------- Ciclismo: en la web es UN solo deporte (v182) ----------
  // BMX, pista, ruta y mountain bike van como "Ciclismo"; la disciplina va en la especialidad del perfil, en la prueba de la medalla
  // y en el título de eventos y resultados. Paraciclismo y motociclismo son otros deportes. En el panel (Redes) no cambia nada.
  function disciplinaCiclismo(nombre) {
    const n = sinT(nombre).replace(/\s+/g, " ").trim();
    if (!/^(ciclismo\b|bmx\b|mountain ?bike\b|mtb\b|ciclocross\b)/.test(n) || /adaptado|para ?ciclismo|paralimpic/.test(n)) return null;
    const d = n.replace(/^ciclismo\s*/, "").replace(/^(de|en)\s+/, "").replace(/^(mtb|mountainbike)\b/, "mountain bike").trim();
    return d ? (d[0].toUpperCase() + d.slice(1)).replace(/^Bmx/, "BMX") : ""; // "" = Ciclismo a secas
  }
  const deporteEnWeb = (nombre) => disciplinaCiclismo(nombre) !== null ? "Ciclismo" : typeof nombreDeporte === "function" ? nombreDeporte(nombre) : String(nombre ?? "").trim();
  // agrega la disciplina adelante si el texto todavía no la nombra
  function conDisciplina(texto, deporte, union = ": ") {
    const d = disciplinaCiclismo(deporte), t = String(texto ?? "").trim(); if (!d) return t;
    return !t ? d : sinT(t).includes(sinT(d)) ? t : d + union + t;
  }

  // ---------- Dónde verlo (v182) ---------- un canal por renglón: "TyC Sports | https://..."
  // La web borra los "%20" y parecidos de los textos: el link va sin esos códigos; si no se puede, va solo el canal.
  // links a notas de diarios o blogs no son donde se ve: queda el canal sin link
  const NO_ES_CANAL = /^https?:\/\/(?:www\.)?(?:blog\.|(?:[\w-]+\.)*(?:infobae|lanacion|clarin|ole|pagina12|ambito|perfil|cronica|minutouno|google|bing)\.|[\w.-]*(?:diario|noticias)[\w-]*\.)/i;
  function linkLimpio(u) { let l = String(u || "").trim().replace(/[).,;]+$/, ""); try { l = decodeURI(l); } catch { return ""; } if (NO_ES_CANAL.test(l)) return ""; return /^https?:\/\/[^\s|<>"]+$/i.test(l) && !/%[0-9a-f]{2}/i.test(l) ? l : ""; }
  const SITIO_TV = [[/youtu\.?be/i, "YouTube"], [/twitch\./i, "Twitch"], [/olympics\.com/i, "Olympic Channel"], [/tycsports/i, "TyC Sports"], [/disneyplus/i, "Disney+"], [/\bespn\./i, "ESPN"],
    [/deportv/i, "DeporTV"], [/dsports/i, "DSports"], [/foxsports/i, "Fox Sports"], [/tvpublica/i, "TV Pública"], [/panamsports/i, "Panam Sports Channel"], [/instagram\./i, "Instagram"], [/facebook\./i, "Facebook"]];
  const nombreTV = (link) => SITIO_TV.find(([re]) => re.test(link))?.[1] || (link.match(/^https?:\/\/(?:www\.)?([^/?#]+)/i)?.[1] ?? "");
  // los que la web muestra con logo, siempre con el mismo nombre; los demás salen como texto
  const canalWeb = (n) => [[/\bdirec ?tv sports\b|\bd ?sports\b/gi, "DSports"], [/\bdisney\s*(?:\+|plus\b)/gi, "Disney+"], [/\btyc sports?\b/gi, "TyC Sports"], [/\bdepor ?tv\b/gi, "DeporTV"], [/\bfox sports?\b/gi, "Fox Sports"],
    [/(?<![\p{L}])(?:tv|televisi[oó]n) p[uú]blica(?![\p{L}])/giu, "TV Pública"], [/\byou ?tube\b/gi, "YouTube"], [/\bolympics\.com\b|\bolympics?(?: channel)?(?![\w.])/gi, "Olympic Channel"], [/\bpanam ?sports?(?: channel)?\b/gi, "Panam Sports Channel"], [/\bespn\b/gi, "ESPN"]]
    .reduce((t, [re, bien]) => t.replace(re, bien), n);
  function juntarTV(canales) { // sin repetidos: si uno tiene link, queda ese
    const m = new Map();
    for (const [n, l] of canales) { const nom = canalWeb(n || nombreTV(l)).replace(/\|/g, "/").trim(); if (!nom) continue; const k = sinT(nom); if (!m.has(k) || (l && !m.get(k)[1])) m.set(k, [nom, l]); }
    return [...m.values()].map(([n, l]) => l ? `${n} | ${l}` : n).join("\n");
  }
  // lo que escriben a mano: acomoda la barra si pegaron "Canal https://..."
  const ordenarTV = (t) => juntarTV(String(t || "").split(/\n/).map((r) => { const u = r.match(/https?:\/\/\S+/i)?.[0] || ""; return [r.replace(u, "").replace(/[\s|:–-]+$/, "").trim(), linkLimpio(u)]; }));
  const CANAL = "(?:tyc|directv|panam|olympic|dsports|dgo|espn|tnt|fox|disney|youtube|deportv|tv p|star|flow|claro|olympics|twitch|telefe|canal|hbo|max\\b|prime|paramount|red bull|[\\w.]+ ?tv\\b)";
  // la línea "Transmisión: ..." del bloque. Sin dato confirmado → ""
  const ES_LINEA_TV = /^\W*transmisi[oó]n(?:es)?\s*:\s*(.+)$/i;
  function canalesTV(e) {
    const sal = [];
    for (const b of e.bloques || []) {
      const txt = (b.partes || []).map((p) => p.href && !String(p.t).includes(p.href) ? `${p.t} ${p.href}` : p.t).join("").replace(/\s+/g, " ").trim();
      const t = txt.match(ES_LINEA_TV)?.[1]; if (!t) continue;
      if (/\(creo\b|\bconfirmar\b|\bsin (transmision|confirm|dato)|^no\b|\bno (se|hay|tiene|encontr|esta)/.test(sinT(t))) continue;
      let i = 0;
      const tramo = (hasta, link) => {
        const ns = t.slice(i, hasta).split(/[,;·](?![^(]*\))/).flatMap((x) => x.split(new RegExp(`\\s*(?:\\/|\\s[ye]\\s)\\s*(?=${CANAL})`, "i")))
          .map((x) => x.replace(/\(\s*\)?\s*$/, "").replace(/^[\s).:|–-]+|[\s.:|–-]+$/g, "").replace(/^(y|e)\s+/i, "").replace(/^en (vivo|directo)( (por|en))?\b\s*/i, "").trim()).filter(Boolean);
        if (!ns.length && link) ns.push("");
        ns.forEach((n, j) => sal.push([n, j === ns.length - 1 ? link : ""])); // el link es del último que nombra
      };
      for (const m of t.matchAll(/https?:\/\/\S+/gi)) { tramo(m.index, esLinkTV(m[0].replace(/[).,;]+$/, "")) ? linkLimpio(m[0]) : ""); i = m.index + m[0].length; }
      if (i < t.length) tramo(t.length, "");
    }
    return juntarTV(sal);
  }
  // ¿la web ya tiene el campo? Si no, guardaría en silencio nada: la transmisión sigue yendo en el Detalle como antes.
  const mirarTV = (eventos) => { if (eventos.length) est.conTV = eventos.some((x) => x.meta && "ad_transmision" in x.meta); return Boolean(est.conTV); };
  const webConTV = async () => est.conTV ?? mirarTV((await api("eventos?status=publish,draft&context=edit&per_page=1&_fields=id,meta")).datos);

  // ---------- listas de apoyo ----------
  async function apoyo() {
    if (est.ediciones) return;
    // Las tres a la vez (antes una después de la otra): la primera carga tarda la mitad.
    const [cats, deps, eds] = await Promise.all([todo("categories?_fields=id,slug,name"), todo("deportes?_fields=id,name,count&orderby=name&hide_empty=false"), todo("ediciones?_fields=id,name,parent&orderby=name")]);
    est.cat = Object.fromEntries(cats.map((c) => [c.slug, c]));
    est.deportes = deps.sort((a, b) => a.name.localeCompare(b.name, "es"));
    const padres = Object.fromEntries(eds.filter((e) => !e.parent).map((e) => [e.id, e.name]));
    const anio = (n) => Number(n.match(/\b(18|19|20)\d\d\b/)?.[0] || 0); // "Tokio 2020" → 2020
    est.competencias = eds.filter((e) => !e.parent).map((e) => ({ id: e.id, nombre: e.name })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    est.ediciones = eds.filter((e) => e.parent).map((e) => ({ id: e.id, nombre: e.name, padre: e.parent, grupo: padres[e.parent] || "Otras" }))
      .sort((a, b) => a.grupo.localeCompare(b.grupo, "es") || anio(b.nombre) - anio(a.nombre) || b.nombre.localeCompare(a.nombre, "es"));
  }

  // Ediciones agrupadas por competencia (Juegos Olímpicos › Tokio 2020…), para los desplegables.
  function opcionesEdiciones(actual) {
    const grupos = {};
    for (const e of est.ediciones) (grupos[e.grupo] ||= []).push(e);
    return Object.entries(grupos).map(([g, eds]) => `<optgroup label="${esc(g)}">${eds.map((e) => `<option value="${e.id}"${String(e.id) === String(actual ?? "") ? " selected" : ""}>${esc(e.nombre)}</option>`).join("")}</optgroup>`).join("");
  }

  // Edición de la medalla + "+ Nueva edición" (ej. Juegos Panamericanos › Lima 2027). Si la competencia no existe, también se crea.
  function selectorEdicion(actual) {
    const caja = document.createElement("span"); caja.className = "w-edicion";
    const sel = document.createElement("select"); sel.name = "edicion";
    const llenar = (v) => (sel.innerHTML = `<option value="">— Elegir —</option>` + opcionesEdiciones(v));
    llenar(actual);
    const mas = Object.assign(document.createElement("button"), { type: "button", textContent: "+ Nueva edición" });
    const form = document.createElement("span"); form.className = "w-nueva-edicion"; form.hidden = true;
    form.innerHTML = `<select aria-label="Competencia"><option value="">Competencia…</option>${est.competencias.map((c) => `<option value="${c.id}">${esc(c.nombre)}</option>`).join("")}<option value="nueva">+ Otra competencia…</option></select>
      <input class="w-comp-nueva" placeholder="Nombre de la competencia (ej. Juegos Suramericanos de Playa)" hidden>
      <input class="w-ed-nombre" placeholder="Edición (ej. Lima 2027)"><button type="button" class="principal">Crear</button><button type="button" class="cancelar">Cancelar</button>`;
    const [comp, compNueva, nombre] = [form.querySelector("select"), form.querySelector(".w-comp-nueva"), form.querySelector(".w-ed-nombre")];
    comp.onchange = () => { compNueva.hidden = comp.value !== "nueva"; };
    form.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); form.querySelector(".principal").click(); } }); // no guardar la medalla sin querer
    mas.onclick = () => { form.hidden = false; mas.hidden = true; comp.focus(); };
    form.querySelector(".cancelar").onclick = () => { form.hidden = true; mas.hidden = false; };
    form.querySelector(".principal").onclick = async (ev) => {
      const b = ev.currentTarget, nom = nombre.value.trim();
      if (!comp.value || (comp.value === "nueva" && !compNueva.value.trim())) return comp.focus();
      if (!/\b(18|19|20)\d\d\b/.test(nom)) return alert('Poné la sede y el año, ej. "Lima 2027"');
      let padre = Number(comp.value);
      const grupo = comp.value === "nueva" ? compNueva.value.trim() : est.competencias.find((c) => c.id === padre)?.nombre;
      const ya = est.ediciones.find((e) => sinT(e.nombre) === sinT(nom) && sinT(e.grupo) === sinT(grupo));
      if (ya) { llenar(ya.id); form.hidden = true; mas.hidden = false; return; } // ya existía: la elige
      b.disabled = true;
      try {
        if (comp.value === "nueva") {
          const { datos: c } = await api("ediciones", { metodo: "POST", cuerpo: { name: grupo } });
          if (!c?.id || Array.isArray(c)) throw new Error("la web no creó la competencia (respondió una lista). Revisá que la dirección de la web en el panel empiece con https:// y no termine en /");
          padre = c.id; est.competencias.push({ id: c.id, nombre: c.name || grupo });
        }
        const { datos: e } = await api("ediciones", { metodo: "POST", cuerpo: { name: nom, parent: padre } });
        // si la web redirige (http→https, barra final) el navegador repite el pedido como lectura y no crea nada: avisar
        if (!e?.id || Array.isArray(e)) throw new Error("la web no la creó (respondió una lista). Revisá que la dirección de la web en el panel empiece con https:// y no termine en /");
        est.ediciones.push({ id: e.id, nombre: e.name || nom, padre, grupo });
        llenar(e.id); form.hidden = true; mas.hidden = false;
      } catch (err) { alert("No se pudo crear la edición: " + err.message); }
      b.disabled = false;
    };
    caja.append(sel, mas, form);
    return caja;
  }

  // Deporte + "+ Nuevo deporte" (se crea en la web con el nombre como en la lista del panel: con tilde)
  function selectorDeporte(actual) {
    const caja = document.createElement("span"); caja.className = "w-edicion";
    const s = document.createElement("select"); s.name = "deporte";
    const llenar = (v) => (s.innerHTML = `<option value="">— Elegir —</option>` + est.deportes.filter((d) => !disciplinaCiclismo(d.name) || String(d.id) === String(v ?? "")).map((d) => `<option value="${d.id}"${String(d.id) === String(v ?? "") ? " selected" : ""}>${esc(d.name)}</option>`).join(""));
    llenar(actual);
    const mas = Object.assign(document.createElement("button"), { type: "button", textContent: "+ Nuevo deporte" });
    const form = document.createElement("span"); form.className = "w-nueva-edicion"; form.hidden = true;
    form.innerHTML = `<input placeholder="Deporte (ej. Pelota vasca)" list="w-deps-base"><datalist id="w-deps-base">${[...new Set((typeof listaDeportes === "function" ? listaDeportes() : []).map(deporteEnWeb))].map((d) => `<option value="${esc(d)}">`).join("")}</datalist>
      <button type="button" class="principal">Crear</button><button type="button" class="cancelar">Cancelar</button>`;
    const inp = form.querySelector("input");
    mas.onclick = () => { form.hidden = false; mas.hidden = true; inp.focus(); };
    form.querySelector(".cancelar").onclick = () => { form.hidden = true; mas.hidden = false; };
    form.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); form.querySelector(".principal").click(); } });
    form.querySelector(".principal").onclick = async (ev) => {
      const b = ev.currentTarget;
      let nom = inp.value.trim(); if (!nom) return inp.focus();
      const disc = disciplinaCiclismo(nom); nom = deporteEnWeb(nom);
      if (disc) { // "BMX freestyle" → Ciclismo, y la disciplina va sola a la especialidad o a la prueba
        const campo = caja.closest("form")?.querySelector('[name="ad_especialidad"], [name="ad_prueba"]'); if (campo) campo.value = campo.name === "ad_prueba" ? conDisciplina(campo.value, disc === "Ruta" || disc === "Pista" ? "Ciclismo de " + disc : disc, ", ") : campo.value || disc;
      }
      if (typeof noCubrimos === "function" && noCubrimos(nom)) return alert("Ese deporte no lo cubrimos");
      const ya = est.deportes.find((d) => sinT(d.name) === sinT(nom));
      if (ya) { llenar(ya.id); form.hidden = true; mas.hidden = false; return; } // ya estaba (con o sin tilde): lo elige
      b.disabled = true;
      try {
        const { datos: d } = await api("deportes", { metodo: "POST", cuerpo: { name: nom } });
        if (!d?.id || Array.isArray(d)) throw new Error("la web no lo creó");
        est.deportes.push({ id: d.id, name: d.name || nom }); est.deportes.sort((a, b2) => a.name.localeCompare(b2.name, "es"));
        llenar(d.id); form.hidden = true; mas.hidden = false;
      } catch (err) { alert("No se pudo crear el deporte: " + err.message); }
      b.disabled = false;
    };
    caja.append(s, mas, form);
    return caja;
  }

  // ---------- deportes repetidos en la web (Rugby 7 / Rugby 7s, Gimnasia / Gimnasia artística…) ----------
  // Agrupa los deportes de WordPress con el mismo nombre normalizado del panel (nombreDeporte + SINONIMO de app.js)
  const claveDep = (n) => deporteEnWeb(n).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  function deportesRepetidos() {
    const grupos = new Map();
    for (const d of est.deportes || []) { const k = claveDep(d.name); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(d); }
    const sal = [];
    for (const [k, ds] of grupos) {
      if (ds.length < 2) continue;
      const canon = deporteEnWeb(ds[0].name);
      const queda = ds.find((d) => d.name === canon) || [...ds].sort((a, b) => (b.count || 0) - (a.count || 0))[0];
      for (const d of ds) if (d !== queda) sal.push({ sale: d, queda });
    }
    return sal;
  }
  function avisoRepetidos(reps, lista) {
    const caja = document.createElement("div"); caja.className = "w-repetidos";
    const opciones = (sel) => est.deportes.map((d) => `<option value="${d.id}"${d.id === sel ? " selected" : ""}>${esc(d.name)}</option>`).join("");
    caja.innerHTML = `<details><summary>Ojo: hay ${reps.length} deporte${reps.length > 1 ? "s" : ""} repetido${reps.length > 1 ? "s" : ""} en la web (${reps.map((r) => esc(r.sale.name)).join(", ")}). Tocá para juntarlos.</summary>
      <p class="w-meta">Cada perfil, nota, medalla, evento y resultado del deporte de la izquierda pasa al de la derecha, y después se borra el de la izquierda. Destildá los que no quieras tocar.</p>
      <ul class="w-cambios">${reps.map((r, i) => `<li><label><input type="checkbox" checked data-i="${i}"> <b>${esc(r.sale.name)}</b> (${r.sale.count || 0}) → </label>
        <select data-i="${i}" aria-label="Pasar a">${opciones(r.queda.id)}</select></li>`).join("")}</ul>
      <div class="pie"><button type="button" class="principal w-juntar">Juntar los tildados</button> <span class="w-meta w-juntar-estado"></span></div></details>`;
    caja.querySelector(".w-juntar").onclick = async (ev) => {
      const elegidos = reps.map((r, i) => ({ ...r, ok: caja.querySelector(`input[data-i="${i}"]`).checked, a: Number(caja.querySelector(`select[data-i="${i}"]`).value) }))
        .filter((r) => r.ok && r.a && r.a !== r.sale.id);
      if (!elegidos.length) return;
      const nom = (id) => est.deportes.find((d) => d.id === id)?.name || id;
      if (!confirm("Se van a juntar:\n" + elegidos.map((r) => `• ${r.sale.name} → ${nom(r.a)}`).join("\n") + "\n\nLos de la izquierda se borran de la web (lo que tenían pasa al de la derecha). ¿Seguimos?")) return;
      const b = ev.currentTarget, estado = caja.querySelector(".w-juntar-estado"); b.disabled = true;
      const rutas = [...new Set(Object.entries(SECCIONES).filter(([k]) => CAMPOS[k]?.some((c) => c[2] === "deporte")).map(([, v]) => v.ruta))];
      try {
        for (const r of elegidos) {
          let movidos = 0;
          for (const ruta of rutas) {
            const items = await todo(`${ruta}?deportes=${r.sale.id}&status=publish,draft,pending,private,future&context=edit&_fields=id,deportes,meta`).catch(() => []);
            for (const it of items) {
              const nuevos = [...new Set((it.deportes || []).map((x) => (x === r.sale.id ? r.a : x)))];
              const cuerpo = { deportes: nuevos };
              if (disciplinaCiclismo(r.sale.name) && nom(r.a) === "Ciclismo") { // que no se pierda si era BMX, pista…
                if (ruta === "atletas" && !it.meta?.ad_especialidad) cuerpo.meta = { ad_especialidad: disciplinaCiclismo(r.sale.name) };
                if (ruta === "medallas") cuerpo.meta = { ad_prueba: conDisciplina(it.meta?.ad_prueba, r.sale.name, ", ") };
              }
              await api(`${ruta}/${it.id}`, { metodo: "POST", cuerpo });
              estado.textContent = `${r.sale.name}: ${++movidos} pasados…`;
            }
          }
          await api(`deportes/${r.sale.id}?force=true`, { metodo: "DELETE" });
        }
        est.ediciones = null; est.deporte = ""; // vuelve a leer los deportes
        alert("Listo: deportes juntados."); dibujar(lista);
      } catch (e) { estado.textContent = "No se pudo terminar: " + e.message + " (lo que ya se pasó, quedó pasado; podés volver a tocar el botón)"; b.disabled = false; }
    };
    return caja;
  }

  // Agenda: el orden es por la fecha del evento (la web solo sabe ordenar por la de carga). Se bajan las fechas y se ordena acá.
  const ordenDe = () => est["orden_" + est.seccion] || (est.seccion === "agenda" ? "asc" : "desc");
  async function idsPorFecha(q) {
    const p = new URLSearchParams(q); for (const k of ["page", "per_page", "_embed", "orderby", "order"]) p.delete(k);
    const todos = await todo(`${SECCIONES[est.seccion].ruta}?${p}&_fields=id,meta`), s = ordenDe() === "asc" ? 1 : -1;
    const f = (x) => x.meta?.ad_inicio || ""; // sin fecha: al final
    return todos.sort((a, b) => !f(a) || !f(b) ? (f(a) ? -1 : f(b) ? 1 : b.id - a.id) : s * f(a).localeCompare(f(b)) || a.id - b.id).map((x) => x.id);
  }
  async function cargar() {
    const s = SECCIONES[est.seccion];
    const q = new URLSearchParams({ status: est.estado, context: "edit", per_page: 20, page: est.pagina, _embed: "wp:featuredmedia" });
    // orden por fecha: más nuevas primero (por defecto) o más viejas primero
    q.set("orderby", "date"); q.set("order", ordenDe());
    if (est.buscar) q.set("search", est.buscar);
    if (est.deporte && CAMPOS[est.seccion]?.some((c) => c[2] === "deporte")) q.set("deportes", est.deporte);
    if (s.categoria) q.set("categories", est.cat[s.categoria]?.id || 0);
    if (est.seccion === "medallas" && (est.edicion || est.competencia)) {
      q.set("ediciones[terms]", est.edicion || est.competencia);
      q.set("ediciones[include_children]", "true"); // solo el tipo: todas sus ediciones
    }
    if (est.seccion === "agenda") {
      if (est.pagina === 1 || !est.ids) est.ids = await idsPorFecha(q);
      const van = est.ids.slice((est.pagina - 1) * 20, est.pagina * 20); let items = [];
      if (van.length) items = (await api(`${s.ruta}?${new URLSearchParams({ status: est.estado, context: "edit", per_page: 20, _embed: "wp:featuredmedia", include: van.join(","), orderby: "include" })}`)).datos;
      items.sort((a, b) => van.indexOf(a.id) - van.indexOf(b.id));
      est.items = est.pagina === 1 ? items : est.items.concat(items); est.total = est.ids.length;
      return;
    }
    const { datos, total } = await api(`${s.ruta}?${q}`);
    est.items = est.pagina === 1 ? datos : est.items.concat(datos);
    est.total = total;
  }

  // ---------- pantalla ----------
  async function dibujar(lista) {
    lista.innerHTML = "";
    lista.classList.add("modo-web");
    lista.append(cajaConexion(lista));
    if (!conexion()) return;
    const s = SECCIONES[est.seccion];

    const barra = document.createElement("div");
    barra.className = "filtros w-barra";
    barra.innerHTML = `
      <div class="w-cabeza-seccion"><h2>${esc(s.nombre)}</h2><button type="button" class="btn-crear w-nuevo">+ ${esc(s.nueva)}</button></div>
      <div class="chips-filtro">
        <button type="button" class="${est.estado === "draft" ? "activo" : ""}" data-estado="draft">Para revisar</button>
        <button type="button" class="${est.estado === "publish" ? "activo" : ""}" data-estado="publish">Publicados</button>
        ${est.seccion === "investigaciones" ? `<button type="button" class="${est.estado === "ideas" ? "activo" : ""}" data-estado="ideas">Ideas</button>` : ""}
        ${est.estado !== "ideas" ? `<button type="button" class="w-orden" title="${est.seccion === "agenda" ? "Cambiar el orden, por fecha del evento" : "Cambiar el orden por fecha"}">${ordenDe() === "asc" ? "Más viejas primero" : "Más nuevas primero"}</button>` : ""}
      </div>
      <form><input type="search" placeholder="Buscar por nombre o título" value="${esc(est.buscar)}"></form>`;
    barra.querySelectorAll("[data-estado]").forEach((b) => (b.onclick = () => { est.estado = b.dataset.estado; est.pagina = 1; dibujar(lista); }));
    $("form", barra).onsubmit = (ev) => { ev.preventDefault(); est.buscar = $("input", barra).value.trim(); est.pagina = 1; dibujar(lista); };
    lista.append(barra);
    const bOrden = $(".w-orden", barra);
    if (bOrden) bOrden.onclick = () => { est["orden_" + est.seccion] = ordenDe() === "asc" ? "desc" : "asc"; est.pagina = 1; lista.innerHTML = ""; dibujar(lista); };
    if (est.estado === "ideas" && est.seccion !== "investigaciones") est.estado = "draft";
    if (est.estado === "ideas") { $("form", barra).remove(); $(".w-nuevo", barra).remove(); return dibujarIdeas(lista); }

    const cont = document.createElement("div");
    cont.className = "w-lista";
    cont.innerHTML = `<p class="vacio">Cargando…</p>`;
    lista.append(cont);
    try {
      await apoyo();
      // filtro por deporte (en las secciones que tienen deporte)
      if (CAMPOS[est.seccion]?.some((c) => c[2] === "deporte") && est.deportes?.length) {
        const sd = document.createElement("select"); sd.className = "w-filtro-deporte"; sd.setAttribute("aria-label", "Filtrar por deporte");
        const llenar = (deps) => (sd.innerHTML = `<option value="">Todos los deportes</option>` + deps.map((d) => `<option value="${d.id}"${String(d.id) === String(est.deporte) ? " selected" : ""}>${esc(d.name)}</option>`).join(""));
        llenar(est.deportes);
        // solo los deportes que tienen algo en esta sección (el elegido queda siempre). Si la web todavía no lo sabe responder, quedan todos.
        const TIPO = { atletas: "atleta", medallas: "medalla", agenda: "evento", resultados: "resultado" };
        api(`../../ad/v1/deportes-usados?tipo=${TIPO[est.seccion] || "post"}&estado=${est.estado}&categoria=${s.categoria ? est.cat[s.categoria]?.id || 0 : 0}`)
          .then(({ datos }) => llenar(est.deportes.filter((d) => datos.includes(d.id) || String(d.id) === String(est.deporte)))).catch(() => {});
        sd.onchange = () => { est.deporte = sd.value; est.pagina = 1; dibujar(lista); };
        $("form", barra)?.append(sd);
      }
      const reps = deportesRepetidos();
      if (reps.length) barra.append(avisoRepetidos(reps, lista));
      if (est.seccion === "medallas") {
        // Dos pasos: tipo de evento (Juegos Olímpicos, Paralímpicos…) y, al elegirlo, el año (edición).
        // Así no se confunden ediciones con el mismo nombre en dos competencias (Tokio 2020 olímpico y paralímpico).
        const fila = document.createElement("div");
        fila.className = "fila w-filtro-evento";
        const tipo = document.createElement("select");
        tipo.setAttribute("aria-label", "Tipo de evento");
        tipo.innerHTML = `<option value="">Todos los eventos</option>` + est.competencias.map((c) => `<option value="${c.id}"${String(c.id) === est.competencia ? " selected" : ""}>${esc(c.nombre)}</option>`).join("");
        tipo.onchange = () => { est.competencia = tipo.value; est.edicion = ""; est.pagina = 1; dibujar(lista); };
        fila.append(tipo);
        if (est.competencia) {
          const anio = document.createElement("select");
          anio.setAttribute("aria-label", "Año");
          anio.innerHTML = `<option value="">Todos los años</option>` + est.ediciones.filter((e) => String(e.padre) === est.competencia)
            .map((e) => `<option value="${e.id}"${String(e.id) === est.edicion ? " selected" : ""}>${esc(e.nombre)}</option>`).join("");
          anio.onchange = () => { est.edicion = anio.value; est.pagina = 1; dibujar(lista); };
          fila.append(anio);
        }
        barra.append(fila);
      }
      await cargar();
    } catch (e) {
      cont.innerHTML = `<p class="vacio">No se pudo leer la web: ${esc(e.message)}</p>`;
      return;
    }
    $(".w-nuevo", barra).onclick = () => {
      const nueva = tarjeta({ id: 0, status: "draft", meta: {}, title: { raw: "" } }, lista);
      cont.prepend(nueva);
      $(".cabeza", nueva).click();
      $("input:not([type=file]), .w-editor", nueva)?.focus();
    };
    cont.innerHTML = `<p class="ayuda">${est.total} ${est.estado === "draft" ? "para revisar" : "publicados"}</p>`;
    if (est.seccion === "medallas") cont.prepend(cajaHerramientas(herramientaImportarMedallas(lista), ...(est.estado === "draft" ? [herramientaNombres(lista)] : [])));
    if (est.seccion === "atletas") cont.prepend(cajaHerramientas(herramientaImportar(lista), herramientaCompletar(), herramientaReconectar(lista), herramientaCasi()));
    if (!est.items.length) cont.insertAdjacentHTML("beforeend", `<p class="vacio">Nada por acá.</p>`);
    for (const it of est.items) cont.append(tarjeta(it, lista));
    if (est.items.length < est.total) {
      const mas = document.createElement("button");
      mas.className = "btn-crear w-mas";
      mas.textContent = "Ver más";
      mas.onclick = () => { est.pagina++; dibujar(lista); };
      cont.append(mas);
    }
  }

  // todas las herramientas de la sección en un bloque que se cierra con la flechita; recuerda cómo quedó en cada sección
  function cajaHerramientas(...cosas) {
    const d = document.createElement("details"), clave = `ad-web-herramientas-${est.seccion}`; d.className = "w-caja-herr";
    d.innerHTML = "<summary>Herramientas</summary>"; d.append(...cosas);
    try { d.open = localStorage.getItem(clave) !== "cerrado"; } catch { d.open = true; }
    d.addEventListener("toggle", () => { try { localStorage.setItem(clave, d.open ? "abierto" : "cerrado"); } catch { /* no se recuerda, nada más */ } });
    return d;
  }

  // ---------- Medallas "Para revisar": "Apellido Nombre" → "Nombre Apellido" en "Deportistas (texto original)" ----------
  // La web vieja cargaba "Pareto Paula"; Panamericanos ya vino bien y no se toca. Separados por coma; el nombre del equipo
  // (Las Leonas, Selección…) queda igual. Si la medalla tiene atletas vinculados se usa su nombre y apellido del perfil
  // (apellidos dobles); si no, el apellido (primera palabra) pasa al final ("Pareto Paula Belén" → "Paula Belén Pareto").
  const sinT = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  function darVuelta(pieza, atletas) {
    const m = pieza.match(/^(\s*)(.*?)(\s*(\(.*\))?\s*)$/); const pre = m[1], nom = m[2], post = m[3];
    if (!nom || /^(las|los|la|el|selecci[oó]n|equipo|seleccionado)\b/i.test(nom) || !/\s/.test(nom)) return pieza;
    for (const a of atletas) {
      const n = (a.meta?.ad_nombre || "").trim(), ap = (a.meta?.ad_apellido || "").trim();
      if (!n || !ap) continue;
      if (sinT(nom) === sinT(`${n} ${ap}`)) return pieza; // ya está bien
      if (sinT(nom) === sinT(`${ap} ${n}`) || sinT(nom).startsWith(sinT(ap) + " ")) return `${pre}${n} ${ap}${post}`;
    }
    // sin perfil: el APELLIDO (primera palabra) pasa al final → "Pareto Paula Belén" = "Paula Belén Pareto".
    // Partículas que van con el apellido: "Di María Ángel" → "Ángel Di María", "De la Fuente Juan" → "Juan De la Fuente"
    const w = nom.split(/\s+/);
    let n = 1;
    while (n < w.length - 1 && /^(de|del|la|las|los|di|da|van|von|mc|san|dos)$/i.test(w[n - 1])) n++;
    return `${pre}${[...w.slice(n), ...w.slice(0, n)].join(" ")}${post}`;
  }
  function herramientaNombres(lista) {
    const caja = document.createElement("div"); caja.className = "w-herramienta";
    caja.innerHTML = `<button type="button" class="btn-crear">Dar vuelta nombres (Apellido Nombre → Nombre Apellido)</button>
      <p class="ayuda">Cambia "Deportistas (texto original)" de todas las medallas para revisar, menos Panamericanos. Primero baja una copia y te muestra cómo queda.</p><div class="w-vista"></div>`;
    const btn = $("button", caja), vista = $(".w-vista", caja);
    btn.onclick = async () => {
      btn.disabled = true; vista.innerHTML = `<p class="vacio">Leyendo todas las medallas…</p>`;
      try {
        await apoyo();
        const pana = new Set(est.ediciones.filter((e) => /panamericanos/i.test(e.grupo) && !/para/i.test(e.grupo)).map((e) => e.id));
        const todas = [];
        for (let pag = 1; ; pag++) {
          const { datos, total } = await api(`medallas?status=draft&context=edit&per_page=100&page=${pag}&_fields=id,title,meta,ediciones`);
          todas.push(...datos); vista.innerHTML = `<p class="vacio">Leyendo… ${todas.length} de ${total}</p>`;
          if (todas.length >= total || datos.length < 100) break;
        }
        const aCambiar = todas.filter((m) => !(m.ediciones || []).some((id) => pana.has(id)) && String(m.meta?.ad_deportistas_txt || "").trim());
        // atletas vinculados (para apellidos dobles)
        const ids = [...new Set(aCambiar.flatMap((m) => [].concat(m.meta?.ad_atleta || []).map(Number).filter(Boolean)))];
        const perfiles = new Map();
        for (let i = 0; i < ids.length; i += 100) {
          const { datos } = await api(`atletas?include=${ids.slice(i, i + 100).join(",")}&per_page=100&context=edit&_fields=id,meta&status=any`);
          for (const a of datos) perfiles.set(a.id, a);
        }
        const cambios = [];
        for (const m of aCambiar) {
          const viejo = String(m.meta.ad_deportistas_txt);
          const atl = [].concat(m.meta?.ad_atleta || []).map((id) => perfiles.get(Number(id))).filter(Boolean);
          const nuevo = viejo.split(",").map((p) => darVuelta(p, atl)).join(",");
          if (nuevo !== viejo) cambios.push({ id: m.id, titulo: m.title?.raw || m.title?.rendered || "", viejo, nuevo });
        }
        // copia de seguridad: todo lo que se va a tocar, como estaba
        const copia = new Blob([JSON.stringify({ hecho: new Date().toISOString(), web: conexion().web, medallas: cambios.map(({ id, titulo, viejo }) => ({ id, titulo, ad_deportistas_txt: viejo })) }, null, 1)], { type: "application/json" });
        const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(copia), download: `copia-nombres-medallas-${new Date().toISOString().slice(0, 10)}.json` });
        document.body.append(a); a.click(); a.remove();
        const salteadas = todas.length - aCambiar.length;
        vista.innerHTML = `<p><b>Copia bajada.</b> Van a cambiar <b>${cambios.length}</b> medallas (${salteadas} salteadas: Panamericanos o sin texto).</p>
          <ul class="w-cambios">${cambios.slice(0, 40).map((c) => `<li>${esc(c.viejo)} <b>→</b> ${esc(c.nuevo)}</li>`).join("")}${cambios.length > 40 ? `<li>… y ${cambios.length - 40} más</li>` : ""}</ul>
          <div class="pie"><button type="button" class="principal w-ok">Guardar los ${cambios.length} cambios</button><button type="button" class="cancelar">Cancelar</button></div>`;
        $(".cancelar", vista).onclick = () => { vista.innerHTML = ""; btn.disabled = false; };
        $(".w-ok", vista).onclick = async () => {
          $(".w-ok", vista).disabled = true;
          let ok = 0; const fallas = [];
          for (const c of cambios) {
            try { await api(`medallas/${c.id}`, { metodo: "POST", cuerpo: { meta: { ad_deportistas_txt: c.nuevo } } }); ok++; }
            catch { fallas.push(c.id); }
            if (ok % 10 === 0) $(".w-ok", vista).textContent = `Guardando… ${ok} de ${cambios.length}`;
          }
          vista.innerHTML = `<p><b>Listo:</b> ${ok} medallas cambiadas${fallas.length ? `. No se pudieron guardar ${fallas.length} (ids ${fallas.join(", ")}): probá de nuevo` : ""}.</p>`;
          est.pagina = 1; setTimeout(() => dibujar(lista), 1500);
        };
      } catch (e) { vista.innerHTML = `<p class="vacio">No se pudo: ${esc(e.message)}</p>`; btn.disabled = false; }
    };
    return caja;
  }

  // ---------- Crear perfiles desde un Excel (se lee en el navegador, no se sube a ningún lado) ----------
  // Columnas (como "Perfiles para crear - unificado.xlsx"): DEPORTE, DEPORTISTA, FECHA DE NACIMIENTO, LUGAR DE NACIMIENTO,
  // INSTAGRAM, TÍTULOS / MEDALLAS, ORIGEN, NOTA DE CLAUDE, FUENTE. Todos quedan DESACTIVADOS (borrador) para completar foto y datos.
  const XLSX_CDN = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
  function cargarXLSX() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((ok, mal) => { const sc = document.createElement("script"); sc.src = XLSX_CDN; sc.onload = ok; sc.onerror = () => mal(new Error("no se pudo cargar el lector de Excel")); document.head.append(sc); });
  }
  const PARTICULAS = /^(de|del|della|dal|la|las|los|di|da|van|von|dos|san|mc)$/i;
  // segundos nombres comunes: "María José Bravo" = nombre doble; si no, "Victoria Michel Tosi" = apellido doble
  const NOMBRES = new Set("jose maria paz alicia segundo pablo ignacio belen sol luz agustin agustina manuel martin cruz emilia victoria ines ana laura cecilia florencia lucia sofia valentina camila julieta milagros pilar candela rocio guadalupe josefina catalina juan francisco javier andres tomas nicolas santiago matias lucas joaquin gabriel ezequiel sebastian alejandro alejandra fernando fernanda daniel daniela emanuel emmanuel bautista facundo gonzalo leandro luis carlos david diego eduardo esteban federico gaston german hernan hugo jorge julian julio leonardo marcelo mariano mauro maximiliano miguel octavio pedro rafael ramiro ricardo roberto rodrigo sergio thiago valentin augusto antonio angel benjamin bruno cristian dario elias emiliano enzo franco gerardo gustavo ivan lautaro lisandro lorenzo marcos mateo nahuel patricio renzo ruben simon teo tobias abril antonella aylen azul bianca carolina celeste clara constanza delfina eugenia gabriela isabel jazmin juana lara lourdes luciana magdalena malena mara mariana marina martina melina mercedes micaela natalia noelia paula paulina priscila romina rosario sabrina silvina sonia tamara trinidad vanesa veronica virginia ximena yanina".split(" "));
  function partirNombre(completo) {
    const w = String(completo || "").replace(/\s+/g, " ").trim().split(" ");
    if (w.length < 2) return { nombre: w[0] || "", apellido: "" };
    let i = w.length - 1; // el apellido arranca en la última palabra… o antes, si hay partículas (De la Fuente, Di María, Della Torre)
    while (i > 1 && PARTICULAS.test(w[i - 1])) i--;
    if (i === w.length - 1 && w.length >= 3 && !NOMBRES.has(sinT(w[i - 1]))) i--; // apellido doble (Giménez Losso)
    return { nombre: w.slice(0, i).join(" "), apellido: w.slice(i).join(" ") };
  }
  function fechaISO(v) {
    if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
    if (typeof v === "number") { const d = new Date(Math.round((v - 25569) * 864e5)); return isNaN(d) ? "" : d.toISOString().slice(0, 10); } // número de serie de Excel
    const m = String(v || "").trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
  }
  function herramientaImportar(lista) {
    const caja = document.createElement("div"); caja.className = "w-herramienta";
    caja.innerHTML = `<label class="btn-crear w-importar">Crear perfiles desde un Excel<input type="file" accept=".xlsx,.xls,.csv" hidden></label>
      <p class="ayuda">Se crean todos <b>desactivados</b>, con nombre, deporte, nacimiento, ciudad, Instagram y los títulos en la biografía. Después les agregás la foto y los activás. Los que ya existen se saltean.</p><div class="w-vista"></div>`;
    const inp = $("input", caja), vista = $(".w-vista", caja);
    inp.onchange = async () => {
      const archivo = inp.files[0]; if (!archivo) return;
      vista.innerHTML = `<p class="vacio">Leyendo el Excel…</p>`;
      try {
        await cargarXLSX(); await apoyo();
        const libro = XLSX.read(await archivo.arrayBuffer(), { type: "array", cellDates: true });
        const hoja = libro.Sheets[libro.SheetNames[0]];
        const filas = XLSX.utils.sheet_to_json(hoja, { defval: "", raw: true });
        const col = (f, ...nombres) => { for (const k of Object.keys(f)) if (nombres.some((n) => sinT(k).startsWith(n))) return f[k]; return ""; };
        // los que ya existen (publicados o no)
        const existentes = new Set();
        for (let pag = 1, leidos = 0; ; pag++) { // (se cuentan los leídos, no los nombres: si hay dos con el mismo nombre, pedía una página de más)
          const { datos, total } = await api(`atletas?status=any&context=edit&per_page=100&page=${pag}&_fields=id,title`);
          datos.forEach((a) => existentes.add(sinT(a.title?.raw || ""))); leidos += datos.length;
          vista.innerHTML = `<p class="vacio">Revisando perfiles que ya están… ${leidos} de ${total}</p>`;
          if (leidos >= total || datos.length < 100) break;
        }
        const nuevos = [], repetidos = [];
        for (const f of filas) {
          const quien = String(col(f, "deportista", "nombre", "atleta")).trim(); if (!quien) continue;
          if (existentes.has(sinT(quien))) { repetidos.push(quien); continue; }
          existentes.add(sinT(quien));
          const { nombre, apellido } = partirNombre(quien);
          let dep = String(col(f, "deporte")).trim(); const disc = disciplinaCiclismo(dep) || ""; if (dep) dep = deporteEnWeb(dep);
          if (typeof noCubrimos === "function" && noCubrimos(dep)) continue;
          const ig = String(col(f, "instagram")).trim();
          const titulos = String(col(f, "titulos", "medallas")).trim(), nota = String(col(f, "nota")).trim(), fuente = String(col(f, "fuente")).trim();
          nuevos.push({ quien, nombre, apellido, dep, disc, nac: fechaISO(col(f, "fecha de nac", "nacimiento")), ciudad: String(col(f, "lugar", "ciudad")).trim(),
            ig: ig && !/^https?:/i.test(ig) ? "https://instagram.com/" + ig.replace(/^@/, "") : ig, titulos, nota, fuente });
        }
        const depsFaltan = [...new Set(nuevos.map((n) => n.dep).filter((d) => d && !est.deportes.some((x) => sinT(x.name) === sinT(d))))];
        vista.innerHTML = `<p><b>${nuevos.length} perfiles para crear</b> (desactivados)${repetidos.length ? ` · ${repetidos.length} ya existían y se saltean` : ""}.</p>
          ${depsFaltan.length ? `<p class="ayuda">Deportes que no están en la web y se van a crear: ${depsFaltan.map(esc).join(", ")}.</p>` : ""}
          <ul class="w-cambios">${nuevos.slice(0, 30).map((n) => `<li><b>${esc(n.nombre)}</b> ${esc(n.apellido)} · ${esc(n.dep || "sin deporte")}${n.nac ? " · " + n.nac.split("-").reverse().join("/") : ""}${n.ciudad ? " · " + esc(n.ciudad) : ""}</li>`).join("")}${nuevos.length > 30 ? `<li>… y ${nuevos.length - 30} más</li>` : ""}</ul>
          <p class="ayuda">Nombre y apellido se separan solos (la última palabra es el apellido, con De/Di/Del): revisalos al completar cada perfil.</p>
          <div class="pie"><button type="button" class="principal w-ok">Crear los ${nuevos.length} perfiles</button><button type="button" class="cancelar">Cancelar</button></div>`;
        $(".cancelar", vista).onclick = () => { vista.innerHTML = ""; inp.value = ""; };
        $(".w-ok", vista).onclick = async (ev) => {
          const b = ev.currentTarget; b.disabled = true;
          // deportes que faltan
          for (const d of depsFaltan) {
            try { const { datos } = await api("deportes", { metodo: "POST", cuerpo: { name: d } }); if (datos?.id) est.deportes.push({ id: datos.id, name: datos.name || d }); } catch { /* queda sin deporte */ }
          }
          let ok = 0; const fallas = [];
          for (const n of nuevos) {
            const dep = est.deportes.find((x) => sinT(x.name) === sinT(n.dep));
            const bio = [n.titulos && `Títulos / medallas: ${n.titulos}`, n.nota && `Nota: ${n.nota}`, n.fuente && `Fuente: ${n.fuente}`].filter(Boolean);
            const cuerpo = { title: n.quien, status: "draft", content: bio.map((l) => `<p>${esc(l)}</p>`).join(""),
              meta: { ad_nombre: n.nombre, ad_apellido: n.apellido, ad_nacimiento: n.nac, ad_ciudad: n.ciudad, ad_instagram: n.ig, ...(n.disc ? { ad_especialidad: n.disc } : {}) }, deportes: dep ? [dep.id] : [] };
            try { await api("atletas", { metodo: "POST", cuerpo }); ok++; } catch (e) { fallas.push(`${n.quien} (${e.message})`); }
            if (ok % 5 === 0) b.textContent = `Creando… ${ok} de ${nuevos.length}`;
          }
          vista.innerHTML = `<p class="w-hecho"><b>Listo: ${ok} perfiles creados, desactivados</b> (están en "Para revisar").</p>${fallas.length ? `<p class="ayuda">No se pudieron crear ${fallas.length}: ${fallas.slice(0, 10).map(esc).join("; ")}${fallas.length > 10 ? "…" : ""}</p>` : ""}`;
          inp.value = ""; est.pagina = 1; setTimeout(() => dibujar(lista), 2500);
        };
      } catch (e) { vista.innerHTML = `<p class="vacio">No se pudo leer: ${esc(e.message)}</p>`; inp.value = ""; }
    };
    return caja;
  }

  // ---------- Completar perfiles desde una planilla (v165) ----------
  // Busca cada perfil por "ID web" y compara el nombre. SOLO borradores y SOLO campos vacíos: nunca crea, pisa ni publica.
  // Columnas: ID web, Nombre, Instagram, Club, Especialidad, Ciudad, Nacimiento; opcionales: Nombre correcto, Ojo, Confianza, Fuente.
  // Cada carga queda anotada en este navegador (ad-planilla-tandas) para poder deshacerla.
  const PLANILLA = [["ad_instagram", "Instagram", "instagram"], ["ad_club", "Club", "club"], ["ad_especialidad", "Especialidad", "especialidad"], ["ad_ciudad", "Ciudad", "ciudad"], ["ad_nacimiento", "Nacimiento", "nacimiento"]];
  const usuarioIG = (v) => String(v || "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").split(/[/?#]/)[0].toLowerCase();
  function mismoPerfil(a, b) { // "Santiago Álvarez" = "Santiago Álvarez Fourcade"; mismo primer nombre y el más corto entero adentro del otro
    const w = (t) => sinT(t).replace(/[^a-z0-9 ]/g, "").split(" ").filter(Boolean), x = w(a), y = w(b);
    if (!x.length || !y.length || x[0] !== y[0]) return false;
    const [c, l] = x.length <= y.length ? [x, y] : [y, x];
    return c.length > 1 ? c.every((p) => l.includes(p)) : l.length === 1;
  }
  let planillaVuelta = false; // ya se dibujó una vez desde que abrió la página
  function herramientaCompletar() {
    const caja = document.createElement("div"); caja.className = "w-herramienta w-planilla";
    caja.innerHTML = `<label class="btn-crear w-importar">Completar perfiles desde planilla<input type="file" accept=".xlsx,.xls,.csv" hidden></label>
      <p class="ayuda">Solo llena campos vacíos de perfiles para revisar. No crea perfiles, no cambia lo que ya está y no publica nada. Los ves de a uno y se carga solo el que confirmás.</p>
      <div class="w-deshacer"></div><div class="w-vista"></div>`;
    const inp = $("input", caja), vista = $(".w-vista", caja), zonaDes = $(".w-deshacer", caja), CLAVE_T = "ad-planilla-tandas", CLAVE_S = "ad-planilla-sesion";
    const tandas = () => { try { return JSON.parse(localStorage.getItem(CLAVE_T)) || []; } catch { return []; } };
    const guardarTandas = (t) => { try { localStorage.setItem(CLAVE_T, JSON.stringify(t.slice(-400))); return true; } catch { return false; } };
    const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
    const leerPerfil = async (id) => (await api(`atletas/${id}?context=edit&_fields=id,title,status,meta`)).datos;
    let ocupado = false, alDeshacer = () => {};

    // ----- deshacer la última carga: vacía solo lo que sigue igual a como se cargó, y solo si el perfil no se publicó -----
    function pintarDeshacer(aviso = "") {
      const u = tandas().at(-1);
      const quien = u && (u.perfiles.length === 1 && u.perfiles[0].nombre ? u.perfiles[0].nombre : plural(u.perfiles.length, "perfil", "perfiles"));
      zonaDes.innerHTML = (aviso ? `<p class="w-hecho">${esc(aviso)}</p>` : "") + (u ? `<button type="button" class="cancelar">Deshacer la última carga (${esc(quien)})</button>` : "");
      const b = $("button", zonaDes); if (!b) return;
      b.onclick = async () => {
        if (ocupado || !confirm(`Se vacía lo último que se cargó en ${quien}. Lo que hayas cambiado a mano no se toca. ¿Seguimos?`)) return;
        ocupado = true; b.disabled = true;
        let ok = 0, dejados = 0; const quedan = [];
        for (const [i, p] of u.perfiles.entries()) {
          b.textContent = `Deshaciendo… ${i + 1} de ${u.perfiles.length}`;
          try {
            const a = await leerPerfil(p.id);
            const meta = a.status === "draft" ? Object.fromEntries(Object.entries(p.meta).filter(([k, v]) => String(a.meta?.[k] ?? "") === v).map(([k]) => [k, ""])) : {};
            if (Object.keys(meta).length < Object.keys(p.meta).length) dejados++;
            if (Object.keys(meta).length) { await api(`atletas/${p.id}`, { metodo: "POST", cuerpo: { meta } }); ok++; }
          } catch { quedan.push(p); }
        }
        const t = tandas().filter((x) => x.ts !== u.ts); if (quedan.length) t.push({ ...u, perfiles: quedan });
        guardarTandas(t); ocupado = false; if (u.perfiles.length === 1 && !quedan.length) alDeshacer(u.perfiles[0].id);
        pintarDeshacer(`${ok ? `Deshecho en ${quien}.` : `En ${quien} no se deshizo nada.`}${dejados ? ` En ${dejados} quedó algo sin tocar porque lo cambiaron o ya se publicó.` : ""}${quedan.length ? ` En ${quedan.length} no se pudo: probá de nuevo.` : ""}`);
      };
    }
    pintarDeshacer();

    inp.onchange = async () => {
      const archivo = inp.files[0]; inp.value = ""; if (!archivo || ocupado) return;
      if ($(".w-pl", vista) && !confirm("Ya hay una planilla a medio revisar. Si subís otra, se pierde ese avance (lo cargado queda). ¿Seguimos?")) return;
      vista.innerHTML = `<p class="vacio">Leyendo la planilla…</p>`;
      try {
        await cargarXLSX();
        const libro = XLSX.read(await archivo.arrayBuffer(), { type: "array" });
        const col = (f, n) => { const k = Object.keys(f).find((x) => sinT(x) === n) ?? Object.keys(f).find((x) => sinT(x).startsWith(n)); return k === undefined ? "" : f[k]; };
        // la pestaña que tenga "ID web" y más columnas de datos (la planilla puede traer varias)
        let filas = [], mejor = 0;
        for (const n of libro.SheetNames) {
          const fs = XLSX.utils.sheet_to_json(libro.Sheets[n], { defval: "", raw: true }); if (!fs.length) continue;
          const enc = Object.keys(fs[0]).map(sinT); if (!enc.includes("id web")) continue;
          const c = PLANILLA.filter(([, , h]) => enc.some((x) => x.startsWith(h))).length;
          if (c > mejor) { mejor = c; filas = fs; }
        }
        if (!mejor) throw new Error("ninguna pestaña tiene la columna «ID web» junto con Instagram, Club, Especialidad, Ciudad o Nacimiento");

        const perfiles = new Map(), duenos = new Map(); // duenos: Instagram → perfiles que ya lo tienen
        for (let pag = 1; ; pag++) {
          const { datos, total } = await api(`atletas?status=publish,draft&context=edit&per_page=100&page=${pag}&_fields=id,title,status,meta`);
          datos.forEach((a) => { perfiles.set(a.id, a); const u = usuarioIG(a.meta?.ad_instagram); if (u) duenos.set(u, [...(duenos.get(u) || []), a]); });
          vista.innerHTML = `<p class="vacio">Leyendo perfiles… ${perfiles.size} de ${total}</p>`;
          if (datos.length < 100 || perfiles.size >= total) break;
        }
        const vecesIG = {}; filas.forEach((f) => { const u = usuarioIG(col(f, "instagram")); if (u) vecesIG[u] = (vecesIG[u] || 0) + 1; });

        const casos = [], otroNombre = [], vistos = new Set(); let noEstan = 0, publicados = 0, sinNada = 0;
        for (const f of filas) {
          const id = Number(col(f, "id web")); if (!id || vistos.has(id)) continue; vistos.add(id);
          const a = perfiles.get(id), quien = String(col(f, "nombre")).trim();
          if (!a) { noEstan++; continue; }
          if (a.status !== "draft") { publicados++; continue; }
          const nombre = `${a.meta?.ad_nombre || ""} ${a.meta?.ad_apellido || ""}`.trim() || a.title?.raw || "";
          if (!mismoPerfil(quien, nombre) && !mismoPerfil(quien, a.title?.raw)) { otroNombre.push(`${quien || "sin nombre"} (en la web, ${id} es ${nombre})`); continue; }
          const dudoso = /confirmar/i.test(String(col(f, "confianza"))), campos = [];
          for (const [k, rotulo, h] of PLANILLA) {
            const crudo = col(f, h); if (crudo === "" || crudo == null) continue;
            if (!a.meta || !(k in a.meta)) continue; // la web no conoce ese campo
            const ig = k === "ad_instagram" ? usuarioIG(crudo) : "";
            const valor = k === "ad_nacimiento" ? (/^\d{4}-\d{2}-\d{2}$/.test(crudo) ? crudo : fechaISO(crudo)) : ig ? "https://instagram.com/" + ig : String(crudo).trim();
            const actual = String(a.meta[k] ?? "").trim();
            if (actual) { if (k === "ad_instagram" && usuarioIG(actual) !== ig) campos.push({ k, rotulo, ocupado: "@" + usuarioIG(actual), valor: "@" + ig }); continue; }
            if (!valor) continue;
            const avisos = [];
            const otro = ig && (duenos.get(ig) || []).find((x) => x.id !== id);
            if (otro) avisos.push(`ya lo tiene cargado ${otro.title?.raw || otro.id}`);
            if (ig && vecesIG[ig] > 1) avisos.push("está repetido en la planilla");
            if (/falta|confirmar|sin club|naci[oó]/i.test(valor)) avisos.push("tiene una aclaración: corregilo antes de cargar");
            campos.push({ k, rotulo, valor, avisos, si: !dudoso && !avisos.length });
          }
          if (!campos.some((c) => !c.ocupado)) { sinNada++; continue; }
          casos.push({ id, nombre, dep: String(col(f, "deporte")).trim(), dudoso, campos, bien: String(col(f, "nombre correcto")).trim(), ojo: String(col(f, "ojo")).trim(), fuente: String(col(f, "fuente")).trim() });
        }
        casos.sort((x, y) => Number(x.campos.every((c) => !c.si)) - Number(y.campos.every((c) => !c.si)));
        if (!casos.length) throw new Error("no hay datos nuevos para sumar en los perfiles para revisar");
        mostrar({ ts: Date.now(), pos: 0, casos, r: { noEstan, publicados, sinNada, otroNombre } });
      } catch (e) { vista.innerHTML = `<p class="vacio">No se pudo leer: ${esc(e.message)}.</p>`; }
    };

    // ----- de a un perfil: nada se carga hasta tocar "Cargar" en ESE perfil. El avance queda guardado en este navegador -----
    function mostrar(ses) {
      const { casos, r } = ses, falta = (c) => !c.estado;
      let actual = casos[ses.pos] && falta(casos[ses.pos]) ? ses.pos : casos.findIndex(falta), listo = "";
      const guardar = () => { ses.pos = actual; ses.ts = Date.now(); try { localStorage.setItem(CLAVE_S, JSON.stringify(ses)); return true; } catch { return false; } };
      const otro = (paso) => { // el siguiente (o anterior) que falta, dando la vuelta
        for (let i = 1; i <= casos.length; i++) { const k = (actual + paso * i + casos.length * i) % casos.length; if (falta(casos[k])) return k; }
        return -1;
      };
      const cuantos = (e) => casos.filter((c) => (c.estado || "") === e).length;
      const enPalabras = (l) => l.length > 1 ? l.slice(0, -1).join(", ") + " y " + l.at(-1) : l[0] || "";
      const pintar = () => {
        const seGuarda = guardar(), c = casos[actual], salt = cuantos("salteado");
        const aparte = [r.noEstan && plural(r.noEstan, "no está en la web", "no están en la web"), r.publicados && plural(r.publicados, "ya está publicado", "ya están publicados"), r.sinNada && `${r.sinNada} sin nada nuevo`].filter(Boolean);
        vista.innerHTML = `<p><b>Faltan ${cuantos("")}</b> · Cargados ${cuantos("cargado")} · Salteados ${salt}</p>
          <progress max="${casos.length}" value="${casos.length - cuantos("")}" aria-label="Avance"></progress>
          <p class="ayuda">${seGuarda ? "El avance se guarda solo: podés salir y seguir después desde acá." : "Este navegador no deja guardar el avance: no cierres la página."}</p>
          ${listo ? `<p class="w-hecho">${esc(listo)}</p>` : ""}
          <div class="w-pl-uno"></div>
          <div class="pie w-pl-fin">${salt ? `<button type="button" class="w-volver-salt">${salt === 1 ? "Volver al salteado" : `Revisar los ${salt} salteados`}</button>` : ""}<button type="button" class="cancelar w-cerrar">Cerrar la planilla</button></div>
          ${aparte.length || r.otroNombre.length ? `<details><summary>Filas que no se tocan</summary><p class="ayuda">${aparte.map(esc).join(", ")}${r.otroNombre.length ? `${aparte.length ? ". " : ""}No coincide el nombre: ${r.otroNombre.map(esc).join("; ")}` : ""}.</p></details>` : ""}`;
        $(".w-cerrar", vista).onclick = () => { if (ocupado || (cuantos("") && !confirm("Se cierra la planilla y se pierde el avance de la revisión. Lo que ya cargaste queda. ¿Cerrar?"))) return; try { localStorage.removeItem(CLAVE_S); } catch {} vista.innerHTML = ""; };
        const vs = $(".w-volver-salt", vista); if (vs) vs.onclick = () => { if (ocupado) return; casos.forEach((x) => { if (x.estado === "salteado") delete x.estado; }); if (!c) actual = casos.findIndex(falta); listo = ""; pintar(); };
        const zona = $(".w-pl-uno", vista);
        if (!c) { zona.innerHTML = `<p><b>No queda ninguno por revisar.</b></p>`; return; }
        const fuentes = c.fuente.split(" | ").filter(Boolean).map((u, i) => /^https?:\/\//i.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">fuente ${i + 1}</a>` : esc(u)).join(", ");
        zona.innerHTML = `<div class="w-pl"><p class="w-pl-nombre"><b>${esc(c.nombre)}</b> <span class="w-meta">${esc(c.dep)}${c.dudoso ? " · hay algo a confirmar" : ""}</span></p>${fuentes ? `<p class="w-meta">De dónde salió: ${fuentes}</p>` : ""}
          ${c.bien && sinT(c.bien) !== sinT(c.nombre) ? `<p class="w-casi-ojo">Nombre correcto según la planilla: ${esc(c.bien)}. Se cambia a mano en el perfil.</p>` : ""}
          ${c.ojo ? `<p class="w-casi-ojo">Ojo: ${esc(c.ojo)}</p>` : ""}
          ${c.campos.map((x, i) => x.ocupado ? `<p class="ayuda">${x.rotulo}: el perfil tiene ${esc(x.ocupado)} y la planilla dice ${esc(x.valor)}. No se cambia.</p>`
            : `<div class="w-pl-campo"><label><input type="checkbox" data-i="${i}"${x.si ? " checked" : ""}>${x.rotulo}</label><input type="${x.k === "ad_nacimiento" ? "date" : "text"}" data-v="${i}" aria-label="${x.rotulo} de ${esc(c.nombre)}" value="${esc(x.valor)}">${x.k === "ad_instagram" ? `<a class="w-pl-ig" href="${esc(x.valor)}" target="_blank" rel="noopener">Abrir</a>` : ""}${x.avisos.length ? `<p class="w-casi-ojo">${esc(x.avisos.join("; "))}</p>` : ""}</div>`).join("")}
          <p class="w-pl-cuenta" aria-live="polite"></p>
          <div class="pie"><button type="button" class="principal w-ok"></button><button type="button" class="w-saltear">Saltear</button><button type="button" class="w-ant">Anterior</button><button type="button" class="w-sig">Siguiente</button></div></div>`;
        const bOk = $(".w-ok", zona), msj = $(".w-pl-cuenta", zona);
        const elegido = () => Object.fromEntries(c.campos.filter((x) => x.si && !x.ocupado).map((x) => [x.k, x.k === "ad_instagram" ? (usuarioIG(x.valor) ? "https://instagram.com/" + usuarioIG(x.valor) : "") : x.valor.trim()]).filter(([, v]) => v));
        const rotulos = (m) => enPalabras(PLANILLA.filter(([k]) => k in m).map(([, t]) => t));
        const contar = () => { const m = elegido(); bOk.disabled = !Object.keys(m).length; bOk.textContent = bOk.disabled ? "Tildá algo para cargar" : `Cargar ${rotulos(m)}`; };
        zona.oninput = (ev) => {
          const { i, v } = ev.target.dataset;
          if (i !== undefined) c.campos[i].si = ev.target.checked;
          if (v !== undefined) c.campos[v].valor = ev.target.value;
          guardar(); contar();
        };
        const ab = $(".w-pl-ig", zona);
        if (ab) ab.onclick = (ev) => { // en la compu, ventanita aparte: el panel queda abierto atrás
          const u = usuarioIG(c.campos.find((x) => x.k === "ad_instagram").valor); if (!u) { ev.preventDefault(); return; }
          ab.href = "https://instagram.com/" + encodeURIComponent(u);
          if (matchMedia("(pointer: fine)").matches && innerWidth > 800) { ev.preventDefault(); window.open(ab.href, "_blank", "popup,noopener,width=520,height=760"); }
        };
        contar();
        const ir = (k) => { if (ocupado) return; actual = k; pintar(); };
        const [bAnt, bSig] = [$(".w-ant", zona), $(".w-sig", zona)]; if (cuantos("") < 2) bAnt.hidden = bSig.hidden = true;
        bAnt.onclick = () => { listo = ""; ir(otro(-1)); }; bSig.onclick = () => { listo = ""; ir(otro(1)); };
        $(".w-saltear", zona).onclick = () => { if (ocupado) return; c.estado = "salteado"; listo = `${c.nombre}: salteado, no se cargó nada.`; ir(otro(1)); };
        bOk.onclick = async () => {
          if (ocupado) return; const quiero = elegido(); if (!Object.keys(quiero).length) return;
          ocupado = true; zona.querySelectorAll("input, button").forEach((x) => (x.disabled = true)); msj.textContent = "Cargando…";
          const previas = tandas(); let anotada = false;
          try {
            // se vuelve a leer justo antes: otro pudo completarlo o publicarlo mientras tanto
            const a = await leerPerfil(c.id);
            if (a.status !== "draft") throw new Error("el perfil ya no está para revisar");
            const meta = Object.fromEntries(Object.entries(quiero).filter(([k]) => !String(a.meta?.[k] ?? "").trim()));
            if (!Object.keys(meta).length) throw new Error("esos datos ya estaban completos en la web");
            // se anota ANTES de guardar: si se corta internet en el medio, igual se puede deshacer
            if (!(anotada = guardarTandas([...previas, { ts: Date.now(), perfiles: [{ id: c.id, nombre: c.nombre, meta }] }]))) throw new Error("el navegador no deja anotar la carga para deshacerla");
            const { datos } = await api(`atletas/${c.id}?context=edit`, { metodo: "POST", cuerpo: { meta } });
            const mal = PLANILLA.filter(([k]) => k in meta && String(datos.meta?.[k] ?? "") !== meta[k]).map(([, t]) => t);
            c.estado = "cargado"; listo = `${c.nombre}: ${rotulos(meta)} cargado. Sigue para revisar, sin publicar.${mal.length ? ` Revisá en el perfil: ${mal.join(", ")} no quedó igual.` : ""}`;
            ocupado = false; pintarDeshacer(); ir(otro(1));
          } catch (e) {
            ocupado = false; zona.querySelectorAll("input, button").forEach((x) => (x.disabled = false)); contar(); pintarDeshacer();
            msj.textContent = `No se cargó: ${e.message}.`;
          }
        };
      };
      alDeshacer = (id) => { const c = casos.find((x) => x.id === id); if (c) { delete c.estado; actual = casos.indexOf(c); listo = ""; pintar(); } };
      pintar();
    }
    // si había una planilla a medio revisar (se recargó la página, se cerró el panel…), sigue donde quedó
    try {
      const s = JSON.parse(localStorage.getItem(CLAVE_S));
      if (s?.casos?.length && Date.now() - s.ts < 30 * 864e5) {
        mostrar(s);
        if (!planillaVuelta && Date.now() - s.ts < 36e5) setTimeout(() => $(".w-pl-uno", vista)?.scrollIntoView({ block: "center" }), 300);
      }
    } catch { /* sin planilla guardada */ }
    planillaVuelta = true;
    return caja;
  }

  // ---------- Crear medallas desde un Excel (para completar el medallero sin cargar una por una) ----------
  // Columnas: COMPETENCIA (Juegos Paralímpicos…), EDICIÓN (París 2024), METAL (Dorada/Plateada/Bronce u oro/plata/bronce),
  // DEPORTE, PRUEBA, EQUIPO (opcional: Los Murciélagos), DEPORTISTAS (separados por coma). Quedan "para revisar" (borrador).
  // Conecta solas a los perfiles con el mismo nombre (o mismo primer nombre + último apellido) y saltea las que ya están.
  function herramientaImportarMedallas(lista) {
    const caja = document.createElement("div"); caja.className = "w-herramienta";
    caja.innerHTML = `<label class="btn-crear w-importar">Crear medallas desde un Excel<input type="file" accept=".xlsx,.xls,.csv" hidden></label>
      <p class="ayuda">Columnas: Competencia, Edición, Metal, Deporte, Prueba, Equipo (opcional) y Deportistas (separados por coma). Quedan <b>para revisar</b>, conectadas a los perfiles que encuentre. Las que ya están se saltean.</p><div class="w-vista"></div>`;
    const inp = $("input", caja), vista = $(".w-vista", caja);
    const limpio = (t) => sinT(t).replace(/[^a-z0-9ñ ]/g, " ").replace(/\s+/g, " ").trim();
    const METAL = { oro: "oro", dorada: "oro", plata: "plata", plateada: "plata", bronce: "bronce" };
    const mismoNombre = (a, b) => {
      if (a === b) return true;
      const x = a.split(" "), y = b.split(" ");
      if (x.length < 2 || y.length < 2 || x[0] !== y[0]) return false;
      const [c, l] = x.length <= y.length ? [x, y] : [y, x];
      return c.every((w) => l.includes(w)); // "Santiago Giménez" = "Santiago Giménez Losso"; "Elke Karsten" = "Elke Josselinne Karsten"
    };
    inp.onchange = async () => {
      const archivo = inp.files[0]; if (!archivo) return;
      vista.innerHTML = `<p class="vacio">Leyendo el Excel…</p>`;
      try {
        await cargarXLSX(); await apoyo();
        const libro = XLSX.read(await archivo.arrayBuffer(), { type: "array" });
        const filas = XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]], { defval: "", raw: false });
        const col = (f, ...nombres) => { for (const k of Object.keys(f)) if (nombres.some((n) => sinT(k).startsWith(n))) return String(f[k]).trim(); return ""; };
        const problemas = [], items = [];
        for (const [i, f] of filas.entries()) {
          const comp = col(f, "competencia", "juegos"), edi = col(f, "edicion"), metal = METAL[sinT(col(f, "metal", "medalla"))];
          const depTxt = col(f, "deporte"), prueba = col(f, "prueba"), equipo = col(f, "equipo"), gente = col(f, "deportistas", "atletas");
          if (!edi && !metal && !gente) continue;
          const ed = est.ediciones.filter((e) => limpio(e.nombre) === limpio(edi) && (!comp || limpio(e.grupo).includes(limpio(comp)) || limpio(comp).includes(limpio(e.grupo))));
          if (ed.length !== 1) { problemas.push(`Fila ${i + 2}: no encontré la edición "${comp} › ${edi}"${ed.length > 1 ? " (hay más de una: poné la competencia)" : ""}`); continue; }
          if (!metal) { problemas.push(`Fila ${i + 2}: el metal "${col(f, "metal", "medalla")}" no es Dorada, Plateada o Bronce`); continue; }
          const depNom = depTxt && deporteEnWeb(depTxt);
          const dep = est.deportes.find((d) => limpio(d.name) === limpio(depNom));
          if (!dep) { problemas.push(`Fila ${i + 2}: el deporte "${depTxt}" no está en la web (crealo primero o corregí el nombre)`); continue; }
          items.push({ fila: i + 2, ed: ed[0], metal, dep, prueba: conDisciplina(prueba, depTxt, ", "), equipo, gente: gente.split(/[,;]/).map((g) => g.trim()).filter(Boolean) });
        }
        // perfiles (para conectar) y medallas que ya están en esas ediciones (para no repetir)
        vista.innerHTML = `<p class="vacio">Buscando perfiles y medallas que ya están…</p>`;
        const perfiles = [];
        for (let pag = 1; ; pag++) {
          const { datos, total } = await api(`atletas?status=any&context=edit&per_page=100&page=${pag}&_fields=id,title`);
          perfiles.push(...datos); if (perfiles.length >= total || datos.length < 100) break;
        }
        const yaEstan = [];
        const eds = [...new Set(items.map((x) => x.ed.id))];
        for (const id of eds) for (let pag = 1, leidas = 0; ; pag++) {
          const { datos, total } = await api(`medallas?status=any&ediciones=${id}&context=edit&per_page=100&page=${pag}&_fields=id,deportes,meta,ediciones`);
          yaEstan.push(...datos); leidas += datos.length; if (leidas >= total || datos.length < 100) break;
        }
        const nuevos = [], repetidas = [];
        for (const x of items) {
          const nombres = x.gente.map(limpio);
          const rep = yaEstan.find((m) => (m.ediciones || []).includes(x.ed.id) && (m.deportes || []).includes(x.dep.id) && m.meta?.ad_metal === x.metal &&
            (limpio(m.meta?.ad_prueba) === limpio(x.prueba) || String(m.meta?.ad_deportistas_txt || "").split(",").map(limpio).some((n) => nombres.some((g) => mismoNombre(n, g)))));
          if (rep) { repetidas.push(x); continue; }
          x.atletas = []; x.sinPerfil = [];
          for (const g of nombres) {
            const c = perfiles.filter((p) => mismoNombre(limpio(p.title?.raw || ""), g));
            if (c.length === 1) x.atletas.push(c[0].id); else x.sinPerfil.push(g);
          }
          nuevos.push(x);
        }
        const metalTxt = { oro: "Dorada", plata: "Plateada", bronce: "Bronce" };
        vista.innerHTML = `<p><b>${nuevos.length} medallas para crear</b> (para revisar)${repetidas.length ? ` · ${repetidas.length} ya estaban y se saltean` : ""}.</p>
          ${problemas.length ? `<p class="ayuda"><b>No se van a crear:</b><br>${problemas.map(esc).join("<br>")}</p>` : ""}
          <ul class="w-cambios">${nuevos.map((x) => `<li><b>${metalTxt[x.metal]}</b> · ${esc(x.ed.grupo)} ${esc(x.ed.nombre)} · ${esc(x.dep.name)} · ${esc(x.prueba)} · ${esc(x.equipo || x.gente.join(", "))}
            <span class="w-meta">${x.atletas.length ? `conecta ${x.atletas.length} perfil${x.atletas.length > 1 ? "es" : ""}` : "sin perfil"}${x.sinPerfil.length && x.atletas.length ? ` (sin perfil: ${x.sinPerfil.length})` : ""}</span></li>`).join("")}</ul>
          ${nuevos.length ? `<div class="pie"><button type="button" class="principal w-ok">Crear las ${nuevos.length} medallas</button><button type="button" class="cancelar">Cancelar</button></div>` : `<div class="pie"><button type="button" class="cancelar">Cerrar</button></div>`}`;
        $(".cancelar", vista).onclick = () => { vista.innerHTML = ""; inp.value = ""; };
        const ok$ = $(".w-ok", vista);
        if (ok$) ok$.onclick = async () => {
          ok$.disabled = true; let ok = 0; const fallas = [];
          for (const x of nuevos) {
            const cuerpo = { title: "Medalla", status: "draft", deportes: [x.dep.id], ediciones: [x.ed.id],
              meta: { ad_metal: x.metal, ad_prueba: x.prueba, ad_equipo: x.equipo, ad_atleta: x.atletas, ad_deportistas_txt: x.gente.join(", ") } };
            try { await api("medallas", { metodo: "POST", cuerpo }); ok++; } catch (e) { fallas.push(`fila ${x.fila} (${e.message})`); }
            ok$.textContent = `Creando… ${ok} de ${nuevos.length}`;
          }
          vista.innerHTML = `<p class="w-hecho"><b>Listo: ${ok} medallas creadas</b> (están en "Para revisar").</p>${fallas.length ? `<p class="ayuda">No se pudieron crear: ${fallas.map(esc).join(", ")}</p>` : ""}`;
          inp.value = ""; est.pagina = 1; setTimeout(() => dibujar(lista), 2500);
        };
      } catch (e) { vista.innerHTML = `<p class="vacio">No se pudo leer: ${esc(e.message)}</p>`; inp.value = ""; }
    };
    return caja;
  }

  // ---------- Reconectar medallas: las que apuntan a un perfil en la papelera pasan al perfil vivo con el mismo nombre ----------
  // Caso: el 07/12 se mandaron perfiles viejos a la papelera y después el Excel creó perfiles nuevos con el mismo nombre
  // (Cecilia Biagioli 90 → 11864). Mismo nombre = igual sin tildes, o mismo primer nombre y mismo apellido final
  // ("Elke Josselinne Karsten" = "Elke Karsten"), y un solo candidato. Baja una copia antes de guardar.
  function herramientaReconectar(lista) {
    const caja = document.createElement("div"); caja.className = "w-herramienta";
    caja.innerHTML = `<button type="button" class="btn-crear">Reconectar medallas de perfiles borrados</button>
      <p class="ayuda">Busca medallas conectadas a un perfil que está en la papelera y las pasa al perfil activo (o para revisar) con el mismo nombre. Te muestra la lista antes de guardar.</p><div class="w-vista"></div>`;
    const btn = $("button", caja), vista = $(".w-vista", caja);
    const leerTodo = async (ruta, campos) => {
      const todo = [];
      for (let pag = 1; ; pag++) {
        const { datos, total } = await api(`${ruta}${ruta.includes("?") ? "&" : "?"}context=edit&per_page=100&page=${pag}&_fields=${campos}`);
        todo.push(...datos); vista.innerHTML = `<p class="vacio">Leyendo ${ruta.split("?")[0]}… ${todo.length} de ${total}</p>`;
        if (todo.length >= total || datos.length < 100) break;
      }
      return todo;
    };
    const nombreDe = (a) => sinT(a.title?.raw || a.title?.rendered || "").replace(/[^a-z0-9ñ ]/g, " ").replace(/\s+/g, " ").trim();
    const mismo = (x, y) => {
      if (x === y) return true;
      const a = x.split(" "), b = y.split(" ");
      if (a.length < 2 || b.length < 2 || a[0] !== b[0]) return false;
      const [corto, largo] = a.length <= b.length ? [a, b] : [b, a];
      return corto.every((w) => largo.includes(w)); // mismo primer nombre y el nombre corto entero dentro del largo
    };
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        const papelera = await leerTodo("atletas?status=trash", "id,title");
        const vivos = await leerTodo("atletas?status=any", "id,title,status");
        const destino = new Map(); // id en papelera → perfil vivo
        for (const t of papelera) {
          const n = nombreDe(t); if (!n) continue;
          const cand = vivos.filter((v) => mismo(n, nombreDe(v)));
          if (cand.length === 1) destino.set(t.id, cand[0]);
        }
        if (!destino.size) { vista.innerHTML = `<p class="vacio">Ningún perfil de la papelera tiene un perfil nuevo con el mismo nombre.</p>`; btn.disabled = false; return; }
        const medallas = await leerTodo("medallas?status=any", "id,title,meta");
        const cambios = [];
        for (const m of medallas) {
          const viejos = [].concat(m.meta?.ad_atleta || []).map(Number);
          if (!viejos.some((id) => destino.has(id))) continue;
          const nuevos = [...new Set(viejos.map((id) => destino.get(id)?.id ?? id))];
          cambios.push({ id: m.id, titulo: m.title?.raw || "", viejos, nuevos, quien: viejos.filter((id) => destino.has(id)).map((id) => destino.get(id)) });
        }
        if (!cambios.length) { vista.innerHTML = `<p class="vacio">No hay medallas para reconectar.</p>`; btn.disabled = false; return; }
        const copia = new Blob([JSON.stringify({ hecho: new Date().toISOString(), web: conexion().web, medallas: cambios.map(({ id, titulo, viejos }) => ({ id, titulo, ad_atleta: viejos })) }, null, 1)], { type: "application/json" });
        const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(copia), download: `copia-medallas-reconectar-${new Date().toISOString().slice(0, 10)}.json` });
        document.body.append(a); a.click(); a.remove();
        const perfiles = [...new Map(cambios.flatMap((c) => c.quien).map((p) => [p.id, p])).values()];
        vista.innerHTML = `<p><b>Copia bajada.</b> ${cambios.length} medallas de ${perfiles.length} deportistas pasan a su perfil nuevo. Destildá lo que no corresponda.</p>
          <ul class="w-cambios">${cambios.map((c) => `<li><label><input type="checkbox" checked value="${c.id}"> ${esc(c.titulo)} <span class="w-meta">→ ${c.quien.map((p) => `${esc(p.title?.raw || "")} (ID ${p.id}${p.status === "draft" ? ", para revisar" : ""})`).join(", ")}</span></label></li>`).join("")}</ul>
          <div class="pie"><button type="button" class="principal w-ok">Reconectar las tildadas</button><button type="button" class="cancelar">Cancelar</button></div>`;
        $(".cancelar", vista).onclick = () => { vista.innerHTML = ""; btn.disabled = false; };
        $(".w-ok", vista).onclick = async (ev) => {
          const b = ev.currentTarget; b.disabled = true;
          const ids = new Set([...vista.querySelectorAll("input:checked")].map((i) => Number(i.value)));
          const elegidos = cambios.filter((c) => ids.has(c.id));
          let ok = 0; const fallas = [];
          for (const c of elegidos) {
            try { await api(`medallas/${c.id}`, { metodo: "POST", cuerpo: { meta: { ad_atleta: c.nuevos } } }); ok++; } catch { fallas.push(c.id); }
            if (ok % 10 === 0) b.textContent = `Guardando… ${ok} de ${elegidos.length}`;
          }
          vista.innerHTML = `<p class="w-hecho"><b>Listo:</b> ${ok} medallas reconectadas${fallas.length ? `. Fallaron ${fallas.length} (ids ${fallas.join(", ")}): probá de nuevo` : ""}.</p>`;
          btn.disabled = false;
        };
      } catch (e) { vista.innerHTML = `<p class="vacio">No se pudo: ${esc(e.message)}</p>`; btn.disabled = false; }
    };
    return caja;
  }

  // ---------- nombres con UNA letra distinta: "Policeli" (medalla) y "Policelli" (perfil) ----------
  // una letra de más, de menos, cambiada, o dos vecinas dadas vuelta
  function unaLetra(a, b) {
    if (a === b || Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1)
      || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  const palabrasDe = (t) => sinT(String(t || "").replace(/\(.*?\)/g, "").replace(/['’´`]/g, "")).replace(/[^a-z0-9ñ ]/g, " ").split(" ").filter((x) => x.length > 1);
  // ¿el nombre de la medalla (w) es el del perfil (pal)? En cualquier orden, más corto o más largo
  function calzaNombre(w, pal) {
    const ws = new Set(w);
    if (pal.every((x) => ws.has(x))) return true;
    // nombres más cortos o más largos: "Rodrigo Romero" = perfil "Rodrigo Nahuel Romero" (primer nombre y último apellido)
    if (w.length >= 2 && ws.has(pal[0]) && ws.has(pal.at(-1))) return true;
    // la medalla tiene menos palabras que el perfil: "Santiago Giménez" = perfil "Santiago Giménez Losso" (mismo primer nombre y todas sus palabras están en el perfil)
    return w.length >= 2 && ws.has(pal[0]) && w.every((x) => pal.includes(x));
  }
  // devuelve { mal, bien } (las dos palabras, sin tildes) si cambiando UNA palabra por la del perfil el nombre calza
  function casiNombre(w, pal) {
    if (w.length < 2 || calzaNombre(w, pal)) return null;
    for (const [j, mal] of w.entries()) for (const bien of pal) {
      if (!w.includes(bien) && unaLetra(mal, bien) && calzaNombre(w.map((x, k) => (k === j ? bien : x)), pal)) return { mal, bien };
    }
    return null;
  }
  // cambia una palabra dentro de un nombre respetando MAYÚSCULAS ("POLICELI" → "POLICELLI")
  const cambiarPalabra = (nombre, mal, nueva) => nombre.replace(/[\p{L}\p{M}\d'’´`]+/gu, (x) => palabrasDe(x)[0] !== mal ? x : x.length > 2 && x === x.toUpperCase() ? nueva.toUpperCase() : nueva);

  // nombres de las medallas que son "casi" el del perfil: [{ nombre, mal, bien, medallas, dudas }], los dudosos al final
  function gruposCasi(atl, palabras, medallas, perfiles) {
    const grupos = new Map();
    for (const m of medallas) for (const p of String(m.meta?.ad_deportistas_txt || "").split(",")) {
      const w = palabrasDe(p), c = casiNombre(w, palabras); if (!c) continue;
      const nombre = p.replace(/\(.*?\)/g, "").trim();
      if (!grupos.has(nombre)) {
        // si ese nombre ya es el de otro perfil, es otra persona
        const deOtro = perfiles.some((a) => { if (a.id === atl.id) return false; const q = a._pal ||= palabrasDe(a.title?.raw); return q.length > 1 && calzaNombre(w, q); });
        grupos.set(nombre, deOtro ? null : { nombre, ...c, medallas: [], ya: new Set(), dudas: [] });
      }
      const g = grupos.get(nombre); if (!g || g.medallas.includes(m)) continue;
      g.medallas.push(m); if ([].concat(m.meta?.ad_atleta || []).map(Number).includes(atl.id)) g.ya.add(m.id);
    }
    const sal = [...grupos.values()].filter(Boolean), dep = (atl.deportes || [])[0];
    for (const g of sal) {
      const raiz = (x) => x.replace(/[aeo]?s?$/, "");
      if (palabras[0] === g.bien && raiz(g.mal) === raiz(g.bien)) g.dudas.push("puede ser otro nombre, no un error");
      if (dep && !g.medallas.some((m) => (m.deportes || []).includes(dep))) g.dudas.push("la medalla es de otro deporte");
    }
    return sal.sort((x, y) => x.dudas.length - y.dudas.length);
  }
  // correcciones hechas en este navegador: para pasárselas a Code (si recarga el medallero desde los archivos, vuelven los nombres viejos)
  const leerLista = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
  const sumarLista = (k, x) => { try { localStorage.setItem(k, JSON.stringify([...new Set([...leerLista(k), x])])); } catch { /* sin espacio: no pasa nada */ } };

  // tarjeta aparte para cada nombre parecido: se confirma de a uno, con "cómo se escribe realmente"
  function tarjetaCasi(g, atl, form, alCerrar = () => {}) { // alCerrar("si" | "no")
    const perfil = () => `${atl.meta?.ad_nombre || ""} ${atl.meta?.ad_apellido || ""}`.trim() || atl.title?.raw || "";
    const deBien = (t) => (t.match(/[\p{L}\p{M}\d'’´`]+/gu) || []).find((x) => palabrasDe(x)[0] === g.bien) || "";
    const sugerido = cambiarPalabra(g.nombre, g.mal, deBien(perfil())), n = g.medallas.length;
    const div = document.createElement("div"); div.className = "w-casi";
    div.innerHTML = `<p><b>¿Es la misma persona?</b> Cambia una letra.</p>
      <p class="w-casi-dos"><span>Medallero <b>${esc(g.nombre)}</b></span><span>Perfil <b>${esc(perfil())}</b></span></p>
      ${g.dudas.length ? `<p class="w-casi-ojo">Ojo: ${esc(g.dudas.join(" y "))}.</p>` : ""}
      <ul class="w-cambios">${g.medallas.map((m) => `<li>${esc(m.title?.raw || "")}${g.ya.has(m.id) ? ` <span class="w-meta">(ya vinculada, falta corregir el nombre)</span>` : ""}</li>`).join("")}</ul>
      <label>Cómo se escribe realmente<input type="text" value="${esc(sugerido)}"></label><p class="ayuda w-casi-que"></p>
      <div class="pie"><button type="button" class="principal">Sí, vincular y corregir</button><button type="button" class="cancelar">No es</button></div>`;
    const inp = $("input", div), que = $(".w-casi-que", div), ok = $(".principal", div);
    // si lo que se escribe no es lo del perfil, el que está mal es el perfil: también se corrige
    const plan = () => {
      const real = inp.value.replace(/,/g, " ").replace(/\s+/g, " ").trim(), w = palabrasDe(real);
      const antes = palabrasDe(g.nombre), k = antes.indexOf(g.mal);
      const pal = real.match(/[\p{L}\p{M}\d'’´`]+/gu)?.filter((x) => palabrasDe(x).length) || [];
      const nueva = w.length === antes.length ? pal[k] : null;
      const cambiaPerfil = Boolean(nueva) && nueva.toLowerCase() !== deBien(perfil()).toLowerCase();
      return { real, valido: w.length >= 2, cambiaMedalla: real !== g.nombre, nueva, cambiaPerfil };
    };
    const contar = () => {
      const p = plan(); ok.disabled = !p.valido;
      if (!p.valido) { que.textContent = "Escribí nombre y apellido."; return; }
      const partes = [p.cambiaMedalla ? `En el medallero queda "${p.real}" (${n} medalla${n > 1 ? "s" : ""}).` : "El medallero queda igual."];
      if (p.cambiaPerfil) partes.push(`En el perfil queda "${cambiarPalabra(perfil(), g.bien, p.nueva)}".`);
      que.textContent = partes.join(" ");
    };
    inp.oninput = contar; contar();
    inp.onkeydown = (ev) => { if (ev.key === "Enter") { ev.preventDefault(); if (!ok.disabled) ok.click(); } }; // adentro del perfil, Enter guardaría el formulario
    $(".cancelar", div).onclick = () => { div.remove(); alCerrar("no"); };
    ok.onclick = async () => {
      const p = plan(); ok.disabled = true; ok.textContent = "Guardando…";
      let listas = 0; const fallas = [];
      for (const m of g.medallas) {
        // se vuelve a leer: puede haber cambiado (otra tarjeta u otra persona)
        try {
          const { datos: x } = await api(`medallas/${m.id}?context=edit&_fields=id,meta`);
          const txt = String(x.meta?.ad_deportistas_txt || "").split(",").map((t) => t.replace(/\(.*?\)/g, "").trim() === g.nombre ? t.replace(g.nombre, () => p.real) : t).join(",");
          const { datos } = await api(`medallas/${m.id}?context=edit`, { metodo: "POST", cuerpo: { meta: { ad_deportistas_txt: txt, ad_atleta: [...new Set([...[].concat(x.meta?.ad_atleta || []).map(Number).filter(Boolean), atl.id])] } } });
          if (datos.meta) m.meta = datos.meta;
          listas++;
        } catch { fallas.push(m.title?.raw || m.id); }
      }
      let errPerfil = "";
      if (p.cambiaPerfil && listas) {
        const nom = cambiarPalabra(atl.meta?.ad_nombre || "", g.bien, p.nueva), ap = cambiarPalabra(atl.meta?.ad_apellido || "", g.bien, p.nueva);
        const conMeta = Boolean(nom || ap), titulo = conMeta ? `${nom} ${ap}`.trim() : cambiarPalabra(atl.title?.raw || "", g.bien, p.nueva);
        try {
          await api(`atletas/${atl.id}`, { metodo: "POST", cuerpo: { title: titulo, ...(conMeta ? { meta: { ad_nombre: nom, ad_apellido: ap } } : {}) } });
          atl.title = { ...atl.title, raw: titulo }; if (conMeta) Object.assign(atl.meta, { ad_nombre: nom, ad_apellido: ap });
          if (form?.elements.ad_nombre && conMeta) { form.elements.ad_nombre.value = nom; form.elements.ad_apellido.value = ap; } // que al guardar no vuelva el viejo
        } catch (e) { errPerfil = ` El perfil no se pudo corregir: ${e.message}.`; }
      }
      if (fallas.length) { ok.disabled = false; ok.textContent = "Probar de nuevo"; que.textContent = `Se guardaron ${listas} de ${n}. No se pudo: ${fallas.join("; ")}.${errPerfil}`; return; }
      if (p.cambiaMedalla) sumarLista("ad-nombres-corregidos", `${g.nombre} → ${p.real}`);
      div.innerHTML = `<p class="w-hecho">Listo: ${listas} medalla${listas > 1 ? "s" : ""} de ${esc(p.real)} vinculada${listas > 1 ? "s" : ""}${p.cambiaMedalla ? " y corregida" + (listas > 1 ? "s" : "") + " en el medallero" : ""}${p.cambiaPerfil && !errPerfil ? ". También se corrigió el perfil" : ""}.${esc(errPerfil)}</p>`;
      alCerrar("si");
    };
    return div;
  }

  // ---------- todos los perfiles de una: medallas con el nombre escrito con una letra distinta ----------
  function herramientaCasi() {
    const caja = document.createElement("div"); caja.className = "w-herramienta w-med-caja";
    caja.innerHTML = `<button type="button" class="btn-crear">Revisar nombres con una letra distinta</button>
      <p class="ayuda">Compara todos los perfiles con el medallero y te muestra solo los nombres que cambian en una letra. No cambia nada hasta que confirmes cada uno.</p><div class="w-vista"></div>`;
    const btn = $("button", caja), vista = $(".w-vista", caja), NO = "ad-casi-no";
    const buscar = async (conDescartados = false) => {
      btn.disabled = true; vista.innerHTML = `<p class="vacio">Leyendo perfiles y medallas…</p>`;
      try {
        const leer = async (ruta, campos, que) => {
          const sal = [];
          for (let pag = 1; ; pag++) {
            const { datos, total } = await api(`${ruta}&context=edit&per_page=100&page=${pag}&_fields=${campos}`);
            sal.push(...datos); vista.innerHTML = `<p class="vacio">Leyendo ${que}… ${sal.length} de ${total}</p>`;
            if (sal.length >= total || datos.length < 100) return sal;
          }
        };
        const perfiles = await leer("atletas?status=publish,draft", "id,title,status,meta,deportes", "perfiles");
        const medallas = await leer("medallas?status=any", "id,title,status,meta,deportes", "medallas");
        vista.innerHTML = `<p class="vacio">Comparando nombres…</p>`; await new Promise((ok) => setTimeout(ok, 30));
        // índice por palabra: a cada perfil se lo compara solo con medallas que comparten nombre o apellido
        const porPalabra = new Map();
        for (const m of medallas) for (const w of new Set(palabrasDe(String(m.meta?.ad_deportistas_txt || "").replace(/,/g, " ")))) (porPalabra.get(w) || porPalabra.set(w, new Set()).get(w)).add(m);
        const no = new Set(leerLista(NO)), casos = []; let descartados = 0;
        for (const a of perfiles) {
          const pal = palabrasDe(`${a.meta?.ad_nombre || ""} ${a.meta?.ad_apellido || ""}`.trim() || a.title?.raw); if (pal.length < 2) continue;
          const cerca = new Set(pal.flatMap((w) => [...(porPalabra.get(w) || [])])); if (!cerca.size) continue;
          for (const g of gruposCasi(a, pal, cerca, perfiles)) {
            if (no.has(`${a.id}|${g.nombre}`)) { descartados++; if (!conDescartados) continue; }
            casos.push({ a, g });
          }
        }
        casos.sort((x, y) => x.g.dudas.length - y.g.dudas.length || (x.a.title?.raw || "").localeCompare(y.a.title?.raw || "", "es"));
        const claros = casos.filter((c) => !c.g.dudas.length), dudosos = casos.filter((c) => c.g.dudas.length);
        vista.innerHTML = `<p class="w-casi-cuenta"></p><div class="w-casi-lista"></div>
          <details${claros.length ? "" : " open"}${dudosos.length ? "" : " hidden"}><summary></summary><div class="w-casi-lista"></div></details>
          <div class="pie"><button type="button" class="w-copiar-code" hidden></button><button type="button" class="w-ver-no" hidden></button><button type="button" class="cancelar">Cerrar</button></div>`;
        let f1 = claros.length, f2 = dudosos.length;
        const [l1, l2] = vista.querySelectorAll(".w-casi-lista"), copiar = $(".w-copiar-code", vista), verNo = $(".w-ver-no", vista);
        const contar = () => {
          $(".w-casi-cuenta", vista).innerHTML = casos.length ? `Revisé ${perfiles.length} perfiles y ${medallas.length} medallas. Faltan confirmar <b>${f1}</b>${dudosos.length ? ` y ${f2} con dudas` : ""}.` : `Revisé ${perfiles.length} perfiles y ${medallas.length} medallas: no hay nombres con una letra distinta.`;
          $("summary", vista).textContent = `Con dudas (${f2}): puede ser otra persona`;
          const n = leerLista("ad-nombres-corregidos").length; copiar.hidden = !n; copiar.textContent = `Copiar correcciones para Code (${n})`;
          verNo.hidden = conDescartados || !descartados; verNo.textContent = `Ver los que descarté (${descartados})`;
        };
        const poner = (donde, lista, bajar) => donde.append(...lista.map(({ a, g }) => tarjetaCasi(g, a, null, (r) => {
          bajar(); if (r === "no") { sumarLista(NO, `${a.id}|${g.nombre}`); descartados++; } contar();
        })));
        poner(l1, claros, () => f1--); poner(l2, dudosos, () => f2--); contar();
        copiar.onclick = async () => {
          const txt = `Correcciones de nombres del medallero (mal → bien):\n${leerLista("ad-nombres-corregidos").join("\n")}`;
          try { await navigator.clipboard.writeText(txt); copiar.textContent = "Copiado"; } catch { prompt("Copiá la lista:", txt); }
        };
        verNo.onclick = () => buscar(true);
        $(".pie:last-child .cancelar", vista).onclick = () => { vista.innerHTML = ""; };
      } catch (e) { vista.innerHTML = `<p class="vacio">No se pudo: ${esc(e.message)}</p>`; }
      btn.disabled = false;
    };
    btn.onclick = () => buscar();
    return caja;
  }

  // ---------- perfil nuevo → medallas con su nombre (en cualquier orden) para vincular de un toque ----------
  async function sugerirMedallas(atl, lista, avisar = false, donde = null) {
    const nom = (atl.meta?.ad_nombre || "").trim(), ap = (atl.meta?.ad_apellido || "").trim();
    const palabras = palabrasDe(nom && ap ? `${nom} ${ap}` : atl.title?.raw || "");
    if (palabras.length < 2) return;
    const caja = document.createElement("div"); caja.className = "w-herramienta w-med-caja";
    caja.innerHTML = `<p class="vacio">Buscando medallas de ${esc(atl.title?.raw || "")}…</p>`;
    if (donde) donde.after(caja); else lista.prepend(caja); // desde el perfil: la caja aparece ahí mismo, debajo de los botones
    caja.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    try {
      const todas = [];
      for (let pag = 1; ; pag++) {
        const { datos, total } = await api(`medallas?status=any&context=edit&per_page=100&page=${pag}&_fields=id,title,status,meta,deportes`);
        todas.push(...datos); if (todas.length >= total || datos.length < 100) break;
      }
      const tiene = (m) => [].concat(m.meta?.ad_atleta || []).map(Number);
      const hallazgos = todas.filter((m) => !tiene(m).includes(atl.id) && String(m.meta?.ad_deportistas_txt || "").split(",").some((p) => calzaNombre(palabrasDe(p), palabras)));
      // parecidos por una letra: no se mezclan con los demás, cada nombre se confirma aparte
      const casi = gruposCasi(atl, palabras, todas, await todosLosAtletas());
      const ponerCasi = () => {
        const cc = document.createElement("div"); cc.className = "w-casi-lista";
        cc.append(...casi.map((g) => tarjetaCasi(g, atl, donde?.closest("form"))));
        caja.append(cc);
      };
      if (!hallazgos.length && casi.length) {
        caja.innerHTML = `<p>No hay medallas escritas igual que ${esc(atl.title?.raw || "")}, pero encontré <b>${casi.length === 1 ? "un nombre parecido" : casi.length + " nombres parecidos"}</b>:</p>`;
        ponerCasi(); return;
      }
      if (!hallazgos.length) {
        if (!avisar) { caja.remove(); return; }
        const ya = todas.filter((m) => tiene(m).includes(atl.id));
        caja.innerHTML = ya.length
          ? `<p><b>Ya tiene ${ya.length} medalla${ya.length > 1 ? "s" : ""} conectada${ya.length > 1 ? "s" : ""}</b> y no encontré otras con su nombre:</p><ul class="w-cambios">${ya.map((m) => `<li>${esc(m.title?.raw || "")}${m.status === "draft" ? " <span class=\"w-meta\">(medalla para revisar)</span>" : ""}</li>`).join("")}</ul>${atl.status === "draft" ? `<p class="ayuda">El perfil está para revisar: en la web se ven cuando lo publiques.</p>` : ""}`
          : `<p class="vacio">No encontré medallas con el nombre de ${esc(atl.title?.raw || "")}.</p>`;
        setTimeout(() => caja.remove(), ya.length ? 15000 : 5000); return;
      }
      caja.innerHTML = `<p><b>Encontré ${hallazgos.length} medalla${hallazgos.length > 1 ? "s" : ""} con el nombre de ${esc(atl.title?.raw || "")}.</b> ¿Las vinculo a su perfil?</p>
        <ul class="w-cambios">${hallazgos.map((m) => `<li><label><input type="checkbox" checked value="${m.id}"> ${esc(m.title?.raw || "")} <span class="w-meta">${esc(String(m.meta.ad_deportistas_txt).slice(0, 120))}${m.status === "draft" ? " · para revisar" : ""}</span></label></li>`).join("")}</ul>
        <div class="pie"><button type="button" class="principal">Vincular las elegidas</button><button type="button" class="cancelar">Ahora no</button></div>`;
      const iguales = document.createElement("div"); iguales.append(...caja.childNodes); caja.append(iguales);
      if (casi.length) ponerCasi();
      const cerrar = () => (caja.querySelector(".w-casi") ? iguales.remove() : caja.remove()); // las parecidas quedan hasta contestarlas
      $(".cancelar", iguales).onclick = cerrar;
      $(".principal", iguales).onclick = async (ev) => {
        ev.currentTarget.disabled = true;
        const ids = [...iguales.querySelectorAll("input:checked")].map((i) => Number(i.value));
        let ok = 0;
        for (const id of ids) {
          const m = hallazgos.find((x) => x.id === id);
          try { await api(`medallas/${id}`, { metodo: "POST", cuerpo: { meta: { ad_atleta: [...new Set([...tiene(m), atl.id])] } } }); ok++; } catch { /* sigue con las otras */ }
        }
        iguales.innerHTML = `<p class="w-hecho">Listo: ${ok} de ${ids.length} medallas vinculadas a ${esc(atl.title?.raw || "")}.</p>`;
        setTimeout(cerrar, 4000);
      };
    } catch (e) { caja.innerHTML = `<p class="vacio">No pude buscar sus medallas: ${esc(e.message)}</p>`; }
  }

  // ---------- 💡 Ideas de investigaciones: no se publican, solo las ve el equipo (Supabase) ----------
  const ESTADOS_IDEA = [["idea", "Idea"], ["investigando", "Investigando"], ["lista", "Lista para nota"], ["hecha", "Hecha"]];
  async function dibujarIdeas(lista) {
    const cont = document.createElement("div"); cont.className = "w-lista w-ideas";
    lista.append(cont);
    if (!window.Base?.activa()) { cont.innerHTML = `<p class="vacio">Entrá con tu mail (arriba) para ver y cargar ideas.</p>`; return; }
    cont.innerHTML = `<p class="vacio">Cargando…</p>`;
    let ideas;
    try { ideas = await Base.ideas(); } catch (e) {
      cont.innerHTML = `<p class="vacio">No se pudieron leer las ideas (${esc(e.message)}). ¿Se corrió el SQL de ideas_investigacion?</p>`; return; }
    cont.innerHTML = `<p class="ayuda">Ideas para investigar: no se publican, solo las ve el equipo. Cualquiera puede sumar notas y links.</p>`;
    const nueva = document.createElement("form"); nueva.className = "crear w-idea-nueva";
    nueva.innerHTML = `<input name="titulo" placeholder="Nueva idea (ej. ¿Cuántos medallistas olímpicos salieron del CeNARD?)" maxlength="200" required>
      <input name="deporte" placeholder="Deporte (opcional)"><button class="btn-crear">+ Agregar idea</button>`;
    nueva.onsubmit = async (ev) => { ev.preventDefault(); const f = new FormData(nueva);
      try { await Base.crearIdea({ titulo: f.get("titulo").trim(), deporte: f.get("deporte").trim() || null, encargado: Base.nombre?.() || null }); est.ideaAbierta = null; lista.innerHTML = ""; dibujar(lista); }
      catch (e) { alert("No se pudo guardar: " + e.message); } };
    cont.append(nueva);
    // filtro por estado (las hechas quedan escondidas salvo que se elijan)
    est.filtroIdea ??= "activas";
    const filtro = document.createElement("div"); filtro.className = "chips-filtro";
    filtro.innerHTML = [["activas", "En curso"], ...ESTADOS_IDEA].map(([k, t]) => `<button type="button" data-f="${k}" class="${est.filtroIdea === k ? "activo" : ""}">${t} <span class="n">${k === "activas" ? ideas.filter((i) => i.estado !== "hecha").length : ideas.filter((i) => i.estado === k).length}</span></button>`).join("");
    filtro.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { est.filtroIdea = b.dataset.f; dibujar(lista); }));
    cont.append(filtro);
    const vis = ideas.filter((i) => est.filtroIdea === "activas" ? i.estado !== "hecha" : i.estado === est.filtroIdea);
    if (!vis.length) cont.insertAdjacentHTML("beforeend", `<p class="vacio">Nada por acá.</p>`);
    for (const i of vis) cont.append(tarjetaIdea(i, lista));
  }
  function tarjetaIdea(i, lista) {
    const art = document.createElement("article"); art.className = "tarjeta w-idea";
    const est_ = ESTADOS_IDEA.find(([k]) => k === i.estado)?.[1] || i.estado;
    const abierta = est.ideaAbierta === i.id;
    art.innerHTML = `<div class="cabeza"><div class="chips"><span class="chip">${esc(est_)}</span>${i.deporte ? `<span class="chip">${esc(i.deporte)}</span>` : ""}${i.encargado ? `<span class="chip">${esc(i.encargado)}</span>` : ""}</div>
      <h3>${esc(i.titulo)}</h3><small class="meta">Actualizada ${new Date(i.actualizado_en).toLocaleDateString("es-AR")}</small></div>`;
    $(".cabeza", art).onclick = () => { est.ideaAbierta = abierta ? null : i.id; art.replaceWith(tarjetaIdea(i, lista)); };
    if (!abierta) return art;
    const f = document.createElement("form"); f.className = "crear w-editar";
    f.innerHTML = `<label>Título<input name="titulo" value="${esc(i.titulo)}" maxlength="200" required></label>
      <label>Deporte<input name="deporte" value="${esc(i.deporte || "")}"></label>
      <label>Quién la lleva<input name="encargado" value="${esc(i.encargado || "")}"></label>
      <label>Estado<select name="estado">${ESTADOS_IDEA.map(([k, t]) => `<option value="${k}" ${k === i.estado ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>Notas (lo que van averiguando: datos, fuentes, a quién entrevistar…)<textarea name="notas" rows="8">${esc(i.notas)}</textarea></label>
      <label>Links (uno por renglón)<textarea name="links" rows="3">${esc(i.links)}</textarea></label>
      <div class="links-idea">${(i.links || "").split(/\s+/).filter((l) => /^https?:\/\//.test(l)).map((l) => `<a href="${esc(l)}" target="_blank" rel="noopener">${esc(l.replace(/^https?:\/\/(www\.)?/, "").slice(0, 50))}</a>`).join(" · ")}</div>
      <div class="fila"><button class="btn-crear">Guardar</button><button type="button" class="w-a-nota">Pasar a nota</button><button type="button" class="w-borrar-idea">Borrar</button></div>`;
    const datos = () => { const d = new FormData(f); return { titulo: d.get("titulo").trim(), deporte: d.get("deporte").trim() || null, encargado: d.get("encargado").trim() || null, estado: d.get("estado"), notas: d.get("notas"), links: d.get("links") }; };
    f.onsubmit = async (ev) => { ev.preventDefault(); try { await Base.cambiarIdea(i.id, datos()); dibujar(lista); } catch (e) { alert("No se pudo guardar: " + e.message); } };
    let borrar = false;
    $(".w-borrar-idea", f).onclick = async (ev) => { if (!borrar) { borrar = true; ev.target.textContent = "Tocá de nuevo para borrar"; return; }
      try { await Base.borrarIdea(i.id); dibujar(lista); } catch (e) { alert("No se pudo borrar: " + e.message); } };
    // crea el borrador de la investigación con lo juntado (notas como párrafos + links) y deja la idea "Hecha"
    $(".w-a-nota", f).onclick = async () => {
      const d = datos();
      const html = [...d.notas.split(/\n+/).filter((l) => l.trim()).map((l) => `<p>${esc(l.trim())}</p>`),
        ...(d.links.trim() ? [`<h2>Fuentes</h2>`, ...d.links.split(/\s+/).filter(Boolean).map((l) => `<p><a href="${esc(l)}">${esc(l)}</a></p>`)] : [])].join("");
      try {
        await Base.cambiarIdea(i.id, { ...d, estado: "hecha" });
        est.estado = "draft"; est.pagina = 1; await dibujar(lista);
        const t = tarjeta({ id: 0, status: "draft", meta: {}, title: { raw: d.titulo }, content: { raw: html } }, lista);
        $(".w-lista", lista)?.prepend(t); $(".cabeza", t).click(); t.scrollIntoView({ behavior: "smooth" });
      } catch (e) { alert("No se pudo: " + e.message); }
    };
    art.append(f);
    return art;
  }

  // ---------- recortar fotos (v156) ----------
  // Ventana para elegir qué parte de la foto se ve: arrastrar, zoom (barra, rueda o dos dedos) y formato.
  // Devuelve { x, y, w, h } en fracciones de la foto, { entera: true } o null si se cancela.
  const FORMATOS = { "16:9": 16 / 9, "3:2": 3 / 2, "1:1": 1, "4:5": 4 / 5 };
  const NOMBRE_FORMATO = { "16:9": "Apaisada", "3:2": "Horizontal", "1:1": "Cuadrada", "4:5": "Vertical" };
  function recortador(src, { fijo = "", entera = false, previo = null } = {}) {
    return new Promise((listo) => {
      const d = document.createElement("dialog"); d.className = "prog-dialogo w-recorte"; d.setAttribute("aria-label", "Recortar foto");
      d.innerHTML = `<h3>Acomodá la foto</h3>
        ${fijo ? "" : `<div class="w-rec-formatos" role="group" aria-label="Formato">${entera ? `<button type="button" data-f="entera">Entera</button>` : ""}${Object.keys(FORMATOS).map((f) => `<button type="button" data-f="${f}">${NOMBRE_FORMATO[f]}</button>`).join("")}</div>`}
        <div class="w-rec-area" tabindex="0" aria-label="Arrastrá para mover la foto. También con las flechas."><img alt="" draggable="false"><div class="w-rec-marco"></div></div>
        <div class="w-zoom-foto"><span>Zoom</span><input type="range" min="1" max="4" step="0.02" value="1" aria-label="Zoom"><span class="w-zoom-txt"></span></div>
        <p class="ayuda w-rec-aviso" role="status"></p>
        <div class="w-rec-pie"><button type="button" data-no>Cancelar</button><button type="button" class="principal" data-si>Usar así</button></div>`;
      document.body.append(d);
      const area = $(".w-rec-area", d), img = $("img", area), marco = $(".w-rec-marco", d), rango = $("input", d), txt = $(".w-zoom-txt", d), aviso = $(".w-rec-aviso", d);
      let f = fijo || previo?.f || (entera ? "entera" : "16:9"), z = previo?.z || 1, cx = previo?.cx ?? .5, cy = previo?.cy ?? .5, geo = null, fin = false;
      const cerrar = (r) => { if (fin) return; fin = true; removeEventListener("resize", pintar); d.close(); d.remove(); listo(r); };
      const pintar = () => {
        const nw = img.naturalWidth, nh = img.naturalHeight; if (!nw) return;
        const W = area.clientWidth, H = area.clientHeight, es = f === "entera", rel = es ? nw / nh : FORMATOS[f], M = 20;
        let fw = W - 2 * M, fh = fw / rel; if (fh > H - 2 * M) { fh = H - 2 * M; fw = fh * rel; }
        if (es) { z = 1; cx = cy = .5; }
        const k = Math.max(fw / nw, fh / nh) * z, mx = fw / (2 * nw * k), my = fh / (2 * nh * k);
        cx = Math.min(1 - mx, Math.max(mx, cx)); cy = Math.min(1 - my, Math.max(my, cy));
        geo = { k, nw, nh, x: cx - mx, y: cy - my, w: 2 * mx, h: 2 * my };
        Object.assign(marco.style, { width: fw + "px", height: fh + "px", left: (W - fw) / 2 + "px", top: (H - fh) / 2 + "px" });
        Object.assign(img.style, { width: nw * k + "px", height: nh * k + "px", left: W / 2 - cx * nw * k + "px", top: H / 2 - cy * nh * k + "px" });
        rango.value = z; rango.disabled = es; txt.textContent = Math.round(z * 100) + "%";
        d.querySelectorAll("[data-f]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === f)));
        const px = Math.round(geo.w * nw);
        aviso.textContent = es ? "Va completa, sin recortar." : px < 1000 ? `Así queda chica (${px} px de ancho): en la compu se puede ver borrosa. Probá con menos zoom o una foto más grande.` : "Se ve lo que queda dentro del marco.";
      };
      d.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { f = b.dataset.f; z = 1; pintar(); }));
      const zoom = (n) => { if (f !== "entera") { z = Math.min(4, Math.max(1, n)); pintar(); } };
      rango.oninput = () => zoom(Number(rango.value));
      area.addEventListener("wheel", (ev) => { ev.preventDefault(); zoom(z * (ev.deltaY < 0 ? 1.06 : 1 / 1.06)); }, { passive: false });
      const dedos = new Map(); let pinza = 0;
      const dist = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
      area.addEventListener("pointerdown", (ev) => { ev.preventDefault(); area.focus(); area.setPointerCapture(ev.pointerId); dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); if (dedos.size === 2) pinza = dist() / z; });
      area.addEventListener("pointermove", (ev) => {
        const a = dedos.get(ev.pointerId); if (!a || !geo) return;
        const dx = ev.clientX - a.x, dy = ev.clientY - a.y; dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        if (dedos.size === 2) return zoom(dist() / pinza);
        cx -= dx / (geo.nw * geo.k); cy -= dy / (geo.nh * geo.k); pintar();
      });
      ["pointerup", "pointercancel"].forEach((t) => area.addEventListener(t, (ev) => dedos.delete(ev.pointerId)));
      area.addEventListener("keydown", (ev) => { const p = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (!p || !geo) return; ev.preventDefault(); cx += p[0] * geo.w * .03; cy += p[1] * geo.h * .03; pintar(); });
      $("[data-no]", d).onclick = () => cerrar(null);
      d.addEventListener("cancel", (ev) => { ev.preventDefault(); cerrar(null); });
      $("[data-si]", d).onclick = () => { if (geo) cerrar({ ...(f === "entera" ? { entera: true } : { x: geo.x, y: geo.y, w: geo.w, h: geo.h }), estado: { f, z, cx, cy } }); };
      img.onload = pintar;
      img.onerror = () => { aviso.textContent = "El navegador no puede mostrar esta foto (pasa con las HEIC del iPhone). Pasala a JPG y probá de nuevo."; $("[data-si]", d).disabled = true; };
      addEventListener("resize", pintar); d.showModal(); img.src = src;
    });
  }
  // corta el archivo en el navegador, antes de subirlo. Tope 1800 px de ancho: más grande, WordPress le vuelve a recortar los costados
  async function cortarArchivo(archivo, r) {
    const url = URL.createObjectURL(archivo);
    try {
      const im = new Image(); im.src = url; await im.decode();
      const sw = im.naturalWidth * r.w, sh = im.naturalHeight * r.h, k = Math.min(1, 1800 / sw);
      const c = Object.assign(document.createElement("canvas"), { width: Math.round(sw * k), height: Math.round(sh * k) }), g = c.getContext("2d");
      g.fillStyle = "#0C1A2C"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high";
      g.drawImage(im, im.naturalWidth * r.x, im.naturalHeight * r.y, sw, sh, 0, 0, c.width, c.height);
      const b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", .9)); if (!b) throw new Error("no se pudo recortar la foto");
      return new File([b], archivo.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    } finally { URL.revokeObjectURL(url); }
  }
  // foto que ya está en la web: la recorta WordPress y queda como una foto nueva (la original no se toca)
  const mediaDe = async (id) => (await api(`media/${id}?context=edit&_fields=id,source_url`)).datos;
  const pc = (n) => Math.min(100, Math.max(0, Math.round(n * 1e4) / 100));
  async function cortarEnWeb(m, r) {
    const { datos } = await api(`media/${m.id}/edit`, { metodo: "POST", cuerpo: { src: m.source_url, modifiers: [{ type: "crop", args: { left: pc(r.x), top: pc(r.y), width: Math.min(pc(r.w), 100 - pc(r.x)), height: Math.min(pc(r.h), 100 - pc(r.y)) } }] } });
    return datos;
  }
  const originales = new Map(); // fotos del texto subidas en esta sesión: id → { archivo, estado }, para volver a recortar desde la original

  // ---------- editor de texto (negrita, cursiva, subtítulo, lista, cita, link, foto) ----------
  function editorTexto(html, detalle) { // detalle = Resultados: renglones con barras y grupos <h3>, sin fotos ni videos
    const caja = document.createElement("div");
    caja.className = "w-texto";
    caja.innerHTML = `
      <div class="w-herramientas" role="toolbar" aria-label="Formato">
        <button type="button" data-cmd="bold" title="Negrita"><b>N</b></button>
        <button type="button" data-cmd="italic" title="Cursiva"><i>C</i></button>
        <button type="button" data-bloque="h2" title="Subtítulo">Subtítulo</button>
        <button type="button" data-bloque="p" title="Párrafo">Párrafo</button>
        <button type="button" data-cmd="insertUnorderedList" title="Lista">• Lista</button>
        <button type="button" data-bloque="blockquote" title="Cita destacada">“ Cita</button>
        <button type="button" data-link title="Link">Link</button>
        <button type="button" data-video title="Video de YouTube en el texto">Video de YouTube</button>
        <label class="w-subir-img" title="Foto en el texto">Foto<input type="file" accept="image/*" hidden></label>
        <label class="w-subir-video" title="Subir un video propio (sin YouTube)">Subir video<input type="file" accept="video/mp4,video/webm,video/quicktime" hidden></label>
      </div>
      <div class="w-editor" contenteditable="true"></div>`;
    const ed = $(".w-editor", caja);
    if (detalle) {
      const h = $('[data-bloque="h2"]', caja); h.dataset.bloque = "h3"; h.textContent = "Grupo"; h.title = "Subtítulo para agrupar renglones";
      $('[data-bloque="p"]', caja).textContent = "Renglón";
      caja.querySelectorAll('[data-cmd="insertUnorderedList"], [data-bloque="blockquote"], [data-video], .w-subir-img, .w-subir-video').forEach((x) => (x.style.display = "none"));
    }
    ed.innerHTML = html || "<p></p>";
    try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch {}
    const hacer = (cmd, valor) => { ed.focus(); document.execCommand(cmd, false, valor); };
    caja.querySelectorAll("[data-cmd]").forEach((b) => (b.onclick = () => hacer(b.dataset.cmd)));
    // bloque donde está el cursor (párrafo, subtítulo, cita…)
    const bloqueActual = () => { const sel = getSelection(); let n = sel.rangeCount ? sel.anchorNode : null;
      while (n && n.parentNode !== ed) n = n.parentNode; return n && n.nodeType === 1 ? n : null; };
    // mete un bloque (foto, video, link) después del renglón donde estaba el cursor y deja el cursor en un párrafo nuevo abajo
    // (antes, con dos fotos seguidas la segunda quedaba metida adentro del epígrafe de la primera)
    const insertarBloque = (html, donde) => {
      let blq = null;
      if (donde?.startContainer === ed) blq = ed.childNodes[Math.max(0, donde.startOffset - 1)] || null;
      else if (donde) { let n = donde.startContainer; while (n && n.parentNode !== ed) n = n.parentNode; if (n?.nodeType === 1) blq = n; }
      const tmp = document.createElement("div"); tmp.innerHTML = html;
      const nodos = [...tmp.childNodes];
      if (blq?.nodeType !== 1) blq = null;
      if (blq && blq.tagName === "P" && !blq.textContent.trim() && !blq.querySelector("img, video")) blq.replaceWith(...nodos);
      else if (blq) blq.after(...nodos); else ed.append(...nodos);
      let sig = nodos.at(-1).nextElementSibling;
      if (!sig || sig.tagName !== "P" || sig.textContent.trim()) { sig = Object.assign(document.createElement("p"), { innerHTML: "<br>" }); nodos.at(-1).after(sig); }
      ed.focus(); const r = document.createRange(); r.setStart(sig, 0); r.collapse(true);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); rango = r.cloneRange();
    };
    // sacar la cita: el bloque vuelve a ser párrafo normal (si adentro ya había párrafos, quedan como están)
    const sacarCita = (bq) => { const nuevos = bq.querySelector("p, h2, ul") ? [...bq.childNodes] : [Object.assign(document.createElement("p"), { innerHTML: bq.innerHTML || "<br>" })];
      bq.replaceWith(...nuevos); };
    caja.querySelectorAll("[data-bloque]").forEach((b) => (b.onclick = () => {
      ed.focus(); const blq = bloqueActual();
      // "Cita" sobre una cita (o "Párrafo"/"Subtítulo" sobre una cita) la saca: antes no había forma de quitar la línea amarilla
      if (blq?.tagName === "BLOCKQUOTE") { sacarCita(blq); if (b.dataset.bloque === "blockquote" || b.dataset.bloque === "p") return; }
      hacer("formatBlock", b.dataset.bloque);
    }));
    // video: el link de YouTube solo en su propio párrafo (la web lo muestra como video)
    $("[data-video]", caja).onclick = () => {
      const url = (prompt("Link del video de YouTube") || "").trim();
      if (!url) return;
      if (!/^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(url)) { alert("Tiene que ser un link de YouTube (youtube.com o youtu.be)."); return; }
      insertarBloque(`<p>${esc(url)}</p>`, rango);
    };
    $("[data-link]", caja).onclick = () => { const url = prompt("Dirección del link (https://…)"); if (url) hacer("createLink", url); };
    // se recuerda dónde estaba el cursor: al elegir el archivo y subirlo, el editor lo pierde y la foto iba arriba de todo
    let rango = null;
    const guardarCursor = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) rango = s.getRangeAt(0).cloneRange(); };
    ["keyup", "mouseup", "touchend", "input", "blur"].forEach((t) => ed.addEventListener(t, guardarCursor));
    document.addEventListener("selectionchange", guardarCursor);
    $(".w-subir-img", caja).addEventListener("mousedown", guardarCursor);
    $(".w-subir-video", caja).addEventListener("mousedown", guardarCursor);
    // tocar una foto del texto: botones para subirla, bajarla o sacarla
    ed.addEventListener("click", (ev) => {
      ed.querySelectorAll(".w-foto-ctrl").forEach((x) => x.remove());
      const fig = ev.target.closest("figure"); if (!fig) return;
      const c = document.createElement("span"); c.className = "w-foto-ctrl"; c.contentEditable = "false";
      c.innerHTML = `<button type="button" data-m="arriba">↑ Subir</button><button type="button" data-m="abajo">↓ Bajar</button>${fig.querySelector("img") ? `<button type="button" data-m="recortar">Recortar</button>` : ""}<button type="button" data-m="sacar">Sacar</button>`;
      c.onclick = (e2) => { e2.stopPropagation(); const m = e2.target.dataset.m; c.remove();
        if (m === "arriba" && fig.previousElementSibling) fig.previousElementSibling.before(fig);
        if (m === "abajo" && fig.nextElementSibling) fig.nextElementSibling.after(fig);
        if (m === "sacar") fig.remove();
        if (m === "recortar") recortarDelTexto(fig.querySelector("img"));
        ed.dispatchEvent(new Event("input", { bubbles: true })); };
      fig.prepend(c);
    });
    const cambiarFoto = (im, media) => { ["srcset", "sizes", "width", "height"].forEach((a) => im.removeAttribute(a)); im.className = `wp-image-${media.id}`; im.src = media.source_url; ed.dispatchEvent(new Event("input", { bubbles: true })); };
    async function recortarDelTexto(im) {
      const id = Number(im.className.match(/wp-image-(\d+)/)?.[1]); if (!id) { alert("Esta foto no está en la biblioteca de la web: sacala y volvé a subirla para recortarla."); return; }
      const o = originales.get(id); im.style.opacity = .4;
      try {
        const m = o ? null : await mediaDe(id), url = o ? URL.createObjectURL(o.archivo) : m.source_url;
        const r = await recortador(url, { entera: true, previo: o?.estado });
        if (o) URL.revokeObjectURL(url);
        if (r && !(r.entera && !o)) {
          const media = o ? (await api("media", { metodo: "POST", archivo: r.entera ? o.archivo : await cortarArchivo(o.archivo, r) })).datos : await cortarEnWeb(m, r);
          if (o) originales.set(media.id, { archivo: o.archivo, estado: r.estado });
          cambiarFoto(im, media);
        }
      } catch (e) { alert("No se pudo recortar: " + e.message); }
      im.style.opacity = ""; if (!im.getAttribute("style")) im.removeAttribute("style");
    }
    $(".w-subir-img input", caja).onchange = async (ev) => {
      const archivo = ev.target.files[0];
      if (!archivo) return;
      ev.target.value = "";
      const donde = rango, etiqueta = $(".w-subir-img", caja);
      try {
        let subir = archivo, r = null;
        if (archivo.type !== "image/gif") { // los GIF animados van como están
          const url = URL.createObjectURL(archivo); r = await recortador(url, { entera: true }); URL.revokeObjectURL(url);
          if (!r) return;
          if (!r.entera) subir = await cortarArchivo(archivo, r);
        }
        etiqueta.firstChild.textContent = "Subiendo…";
        const { datos: media } = await api("media", { metodo: "POST", archivo: subir });
        if (r) originales.set(media.id, { archivo, estado: r.estado });
        insertarBloque(`<figure><img class="wp-image-${media.id}" src="${esc(media.source_url)}" alt=""><figcaption>Epígrafe</figcaption></figure>`, donde);
      } catch (e) { alert("No se pudo subir la foto: " + e.message); }
      finally { etiqueta.firstChild.textContent = "Foto"; }
    };
    // video propio: se sube a la biblioteca de la web y va con su reproductor donde estaba el cursor
    $(".w-subir-video input", caja).onchange = async (ev) => {
      const archivo = ev.target.files[0];
      if (!archivo) return;
      const donde = rango, etiqueta = $(".w-subir-video", caja), txt = etiqueta.firstChild.textContent;
      etiqueta.firstChild.textContent = `Subiendo video (${Math.round(archivo.size / 1048576)} MB)…`;
      try {
        const { datos: media } = await api("media", { metodo: "POST", archivo });
        insertarBloque(`<figure class="wp-block-video"><video controls preload="metadata" src="${esc(media.source_url)}"></video></figure>`, donde);
      } catch (e) { alert("No se pudo subir el video: " + e.message + (archivo.size > 60 * 1048576 ? "\nPuede ser muy pesado para la web: probá uno más corto o subilo a YouTube como «no listado» y usá «Video de YouTube»." : "")); }
      etiqueta.firstChild.textContent = txt;
      ev.target.value = "";
    };
    // Pegar solo texto: evita traer estilos de Word o de otras webs.
    ed.addEventListener("paste", (ev) => { ev.preventDefault(); document.execCommand("insertText", false, ev.clipboardData.getData("text/plain")); });
    caja.valor = () => { ed.querySelectorAll(".w-foto-ctrl").forEach((x) => x.remove()); return ed.innerHTML.replace(/<p><br><\/p>/g, "").trim(); };
    return caja;
  }

  // ---------- selector de atletas (varios) o de una nota ----------
  function selector(nombre, ruta, ids, varios) {
    const caja = document.createElement("div");
    caja.className = "w-selector";
    caja.innerHTML = `<div class="chips w-elegidos"></div><input type="search" placeholder="Escribí para buscar y elegí de la lista"><div class="w-opciones"></div>`;
    const elegidos = new Map();
    const pintar = () => {
      $(".w-elegidos", caja).innerHTML = [...elegidos].map(([id, txt]) => `<span class="chip w-chip">${esc(txt)} <button type="button" data-quitar="${id}" aria-label="Quitar ${esc(txt)}">×</button></span>`).join("");
      caja.querySelectorAll("[data-quitar]").forEach((b) => (b.onclick = () => { elegidos.delete(Number(b.dataset.quitar)); pintar(); }));
    };
    if (ids?.length) api(`${ruta}?include=${ids.join(",")}&status=publish,draft,pending&per_page=50&context=edit&_fields=id,title`).then(({ datos }) => {
      const nombres = Object.fromEntries(datos.map((d) => [d.id, d.title.raw]));
      ids.forEach((id) => elegidos.set(id, nombres[id] || `#${id}`)); pintar();
    }).catch(() => {});
    let espera;
    $("input", caja).oninput = (ev) => {
      clearTimeout(espera);
      const q = ev.target.value.trim();
      if (q.length < 2) { $(".w-opciones", caja).innerHTML = ""; return; }
      espera = setTimeout(async () => {
        const { datos } = await api(`${ruta}?search=${encodeURIComponent(q)}&status=publish,draft,pending&per_page=8&context=edit&_fields=id,title`);
        $(".w-opciones", caja).innerHTML = datos.map((d) => `<button type="button" data-id="${d.id}">${esc(d.title.raw)}</button>`).join("") || `<span class="ayuda">Sin resultados</span>`;
        caja.querySelectorAll(".w-opciones [data-id]").forEach((b) => (b.onclick = () => {
          if (!varios) elegidos.clear();
          elegidos.set(Number(b.dataset.id), b.textContent); pintar();
          $(".w-opciones", caja).innerHTML = ""; $("input", caja).value = "";
        }));
      }, 300);
    };
    caja.dataset.nombre = nombre;
    caja.valor = () => [...elegidos.keys()];
    return caja;
  }

  // ---------- tarjeta: ver, editar, publicar, eliminar ----------
  function tarjeta(it, lista) {
    const s = SECCIONES[est.seccion];
    const campos = CAMPOS[est.seccion];
    const foto = it._embedded?.["wp:featuredmedia"]?.[0];
    const mini = foto?.media_details?.sizes?.medium?.source_url || foto?.source_url || "";
    const art = document.createElement("article");
    art.className = "evento w-item";
    const tieneFoto = campos.some((c) => c[2] === "foto");
    const meta = (k) => it.meta?.[k] ?? "";
    const chips = [
      est.seccion === "medallas" && meta("ad_metal") ? `<span class="chip w-metal-${esc(meta("ad_metal"))}">${esc({ oro: "Dorada", plata: "Plateada", bronce: "Bronce" }[meta("ad_metal")] || meta("ad_metal"))}</span>` : "",
      tieneFoto && it.id && !mini ? `<span class="chip w-sinfoto">Sin foto</span>` : "",
      !it.id ? `<span class="chip manual">Nuevo</span>` : "",
    ].join("");
    // Fecha que importa según el tipo: la de publicación en notas, la del evento o del resultado; ninguna en atletas y medallas.
    const cual = { agenda: meta("ad_inicio"), resultados: meta("ad_fecha") }[est.seccion] ?? (s.categoria ? it.date : "");
    const fecha = it.id && cual ? new Date(cual.length === 10 ? cual + "T12:00" : cual).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" }) : "";
    art.innerHTML = `
      <button type="button" class="cabeza" aria-expanded="false">
        <span class="chips">${chips}</span>
        <span class="titulo">${esc(it.title?.raw || (it.id ? "(sin título)" : s.nueva))}</span>
        <span class="fechas">${esc(fecha)}</span>
        <span class="flecha" aria-hidden="true">▾</span>
      </button>
      <div class="detalle" hidden></div>`;
    const cab = $(".cabeza", art);
    const det = $(".detalle", art);
    let armado = false;
    cab.onclick = () => {
      if (!armado) { det.append(formulario(it, s, campos, mini, art, lista)); armado = true; }
      const abierta = art.classList.toggle("abierto");
      cab.setAttribute("aria-expanded", String(abierta));
      det.hidden = !abierta;
    };
    const abrirYa = it.id && est.abrirId === it.id;
    if (abrirYa) { est.abrirId = null; abrioBorrador = true; setTimeout(() => { if (det.hidden) cab.click(); art.scrollIntoView({ block: "start" }); }, 50); }
    const bor = borradores()[claveBorr(it)];
    if (bor) {
      $(".chips", art).insertAdjacentHTML("afterbegin", `<span class="chip w-sin-guardar">Sin guardar</span>`);
      if (!abrioBorrador && Date.now() - bor.ts < 12 * 3600e3) { abrioBorrador = true; setTimeout(() => { cab.click(); art.scrollIntoView({ block: "start" }); }, 50); }
    }
    return art;
  }

  // Perfil de atleta en pestañas: cada campo va a su parte; "Guardar" guarda todo junto.
  function partesAtleta(form, it) {
    const PARTES = [["datos", "Datos y foto"], ["otras", "Otras medallas y títulos"], ["otros", "Otros resultados"], ["notas", "Notas vinculadas"]];
    const vinculadas = notasVinculadas(it); form.append(vinculadas);
    const campos = [...form.children];
    campos.forEach((el) => { el.dataset.parte = el === vinculadas ? "notas" : el.querySelector(".w-otras") ? (el.textContent.startsWith("Otras medallas") ? "otras" : "otros") : "datos"; });
    const nav = document.createElement("div"); nav.className = "w-partes"; nav.setAttribute("role", "tablist");
    nav.innerHTML = PARTES.map(([k, t], i) => `<button type="button" role="tab" data-parte="${k}" aria-selected="${i === 0}">${t}</button>`).join("");
    nav.onclick = (ev) => {
      const b = ev.target.closest("button[data-parte]"); if (!b) return;
      nav.querySelectorAll("button").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
      campos.forEach((el) => (el.hidden = el.dataset.parte !== b.dataset.parte));
      if (b.dataset.parte === "notas") vinculadas.cargar();
      nav.scrollTo({ left: nav.scrollLeft + b.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
    };
    form.prepend(nav);
    campos.forEach((el) => (el.hidden = el.dataset.parte !== "datos"));
  }

  // "Notas vinculadas": las notas que tienen a este atleta en "Atletas de la nota" (filtro ?atleta= del plugin).
  // Sumar o quitar se guarda en el momento, en la nota (no espera al botón Guardar del perfil).
  function notasVinculadas(it) {
    const caja = document.createElement("div"); caja.className = "w-campo w-vinculadas";
    if (!it.id) { caja.innerHTML = `<p class="ayuda">Primero guardá el perfil: después vas a poder vincularle notas.</p>`; caja.cargar = () => {}; return caja; }
    caja.innerHTML = `<p class="ayuda">Las notas donde figura este atleta. Salen en su perfil de la web. Sumar o quitar se guarda en el momento.</p>
      <ul class="w-vinc-lista"></ul><p class="ayuda w-vinc-msj" role="status"></p>
      <div class="w-selector"><input type="search" placeholder="Buscar una nota para sumar" aria-label="Buscar una nota para sumar"><div class="w-opciones"></div></div>`;
    const ul = $(".w-vinc-lista", caja), msj = $(".w-vinc-msj", caja), buscar = $("input", caja), opciones = $(".w-opciones", caja);
    const CAMPOS_N = "context=edit&_fields=id,title,date,status,link,meta";
    const deLaNota = (n) => [].concat(n.meta?.ad_atleta || []).map(Number).filter(Boolean);
    const titulo = (n) => n.title?.raw || "(sin título)";
    let notas = null;
    // Se lee la nota recién antes de guardar, para no pisar un cambio hecho en otro lado.
    const guardar = async (id, si) => {
      const { datos } = await api(`posts/${id}?${CAMPOS_N}`);
      const ids = deLaNota(datos).filter((x) => x !== it.id); if (si) ids.push(it.id);
      if (si !== deLaNota(datos).includes(it.id)) await api(`posts/${id}`, { metodo: "POST", cuerpo: { meta: { ad_atleta: ids } } });
      return datos;
    };
    const pintar = () => {
      ul.innerHTML = notas.map((n) => `<li><span><b>${esc(titulo(n))}</b><small>${esc(new Date(n.date).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" }))}${n.status === "publish" ? "" : " · Borrador"}</small></span>
        ${n.status === "publish" && /^https?:/i.test(n.link || "") ? `<a href="${esc(n.link)}" target="_blank" rel="noopener">Ver</a>` : ""}<button type="button" class="borrar" data-id="${n.id}" aria-label="Quitar «${esc(titulo(n))}»">Quitar</button></li>`).join("");
      msj.textContent = notas.length ? "" : "Todavía no tiene notas vinculadas.";
      ul.querySelectorAll("button").forEach((b) => (b.onclick = async () => {
        const n = notas.find((x) => x.id === Number(b.dataset.id)); b.disabled = true;
        try { await guardar(n.id, false); notas = notas.filter((x) => x !== n); pintar(); msj.textContent = `Se quitó «${titulo(n)}».`; }
        catch (e) { msj.textContent = "No se pudo quitar: " + e.message; b.disabled = false; }
      }));
    };
    caja.cargar = async () => {
      if (notas) return;
      msj.textContent = "Buscando sus notas…";
      try { notas = (await todo(`posts?atleta=${it.id}&status=publish,draft,pending,future,private&${CAMPOS_N}`)).filter((n) => deLaNota(n).includes(it.id)); pintar(); }
      catch (e) { msj.textContent = "No pude buscar sus notas: " + e.message; }
    };
    let espera, vuelta = 0;
    const cerrar = () => { vuelta++; clearTimeout(espera); opciones.innerHTML = ""; };
    buscar.oninput = () => {
      cerrar(); const q = buscar.value.trim(), esta = vuelta; if (q.length < 2) return;
      espera = setTimeout(async () => {
        try {
          const { datos } = await api(`posts?search=${encodeURIComponent(q)}&status=publish,draft,pending,future,private&per_page=8&${CAMPOS_N}`);
          if (esta !== vuelta) return; // ya se escribió otra cosa
          const libres = datos.filter((n) => !deLaNota(n).includes(it.id));
          opciones.innerHTML = libres.map((n) => `<button type="button" data-id="${n.id}">${esc(titulo(n))}</button>`).join("") || `<span class="ayuda">${datos.length ? "Las que encontré ya están vinculadas" : "Sin resultados"}</span>`;
          opciones.querySelectorAll("button").forEach((b) => (b.onclick = async () => {
            opciones.querySelectorAll("button").forEach((x) => (x.disabled = true)); msj.textContent = "Vinculando…";
            try {
              const n = await guardar(Number(b.dataset.id), true);
              if (notas) { notas = [n, ...notas.filter((x) => x.id !== n.id)].sort((a, z) => z.date.localeCompare(a.date)); pintar(); }
              buscar.value = ""; cerrar(); msj.textContent = `Se sumó «${titulo(n)}».`;
            } catch (e) { msj.textContent = "No se pudo sumar: " + e.message; opciones.querySelectorAll("button").forEach((x) => (x.disabled = false)); }
          }));
        } catch (e) { if (esta === vuelta) opciones.innerHTML = `<span class="ayuda">No pude buscar: ${esc(e.message)}</span>`; }
      }, 300);
    };
    buscar.onkeydown = (ev) => { if (ev.key === "Enter") ev.preventDefault(); }; // Enter no guarda el perfil
    for (const t of ["input", "change"]) caja.addEventListener(t, (ev) => ev.stopPropagation()); // buscar no cuenta como cambio sin guardar
    return caja;
  }

  // Año de un título: "2024" o la temporada "2023/24" (también acepta 23/24, 2023-24 y 2023/2024). Si no es ninguna de las dos, ""
  function temporada(t) {
    const m = String(t || "").trim().match(/^(\d{4}|\d{2})(?:\s*[\/–-]\s*(\d{4}|\d{2}))?$/); if (!m || (!m[2] && m[1].length === 2)) return "";
    const ini = m[1].length === 4 ? Number(m[1]) : Number(m[1]) + (Number(m[1]) > 50 ? 1900 : 2000);
    if (!m[2]) return m[1];
    const sigue = ini + 1; if (m[2] !== String(sigue) && m[2] !== String(sigue).slice(2)) return ""; // tienen que ser años seguidos
    return `${ini}/${String(sigue).slice(2)}`;
  }
  // el primer año (o temporada) que nombra un texto
  const anioEn = (t) => { const m = String(t || "").match(/\b((?:19|20)\d{2})(?:[\/-]\d{2,4})?\b/); return m ? temporada(m[0]) || m[1] : ""; };
  function campoAnio(inp) {
    const ver = () => inp.setCustomValidity(inp.value.trim() && !temporada(inp.value) ? "Poné el año (2024) o la temporada (2023/24)." : "");
    inp.addEventListener("input", ver);
    inp.addEventListener("blur", () => { inp.value = temporada(inp.value) || inp.value; ver(); });
    ver();
  }

  // "Otras medallas" del atleta (meta ad_otras_medallas): una fila por medalla; se manda la lista entera
  function otrasMedallas(filas, bio = "") {
    const caja = document.createElement("div"); caja.className = "w-otras";
    const lista = document.createElement("div");
    const fila = (m = {}) => {
      const d = document.createElement("div"); d.className = "w-otra";
      d.innerHTML = `<select data-c="metal" aria-label="Medalla"><option value="">Medalla</option><option value="oro">Dorada</option><option value="plata">Plateada</option><option value="bronce">Bronce</option><option value="titulo">Título</option></select>
        <input data-c="evento" placeholder="Evento *" aria-label="Evento"><input data-c="anio" maxlength="9" placeholder="Año" aria-label="Año o temporada" title="Año (2024) o temporada (2023/24)">
        <input data-c="sede" placeholder="Sede" aria-label="Sede"><input data-c="prueba" placeholder="Prueba (opcional)" aria-label="Prueba">
        <input data-c="fuente" type="url" placeholder="Link de la fuente (opcional)" aria-label="Link de la fuente"><button type="button" class="borrar">Borrar</button>`;
      for (const el of d.querySelectorAll("[data-c]")) el.value = m[el.dataset.c] ?? "";
      d.querySelector(".borrar").onclick = () => d.remove();
      campoAnio(d.querySelector('[data-c="anio"]'));
      lista.append(d);
    };
    (Array.isArray(filas) ? filas : []).forEach(fila);
    const mas = Object.assign(document.createElement("button"), { type: "button", textContent: "+ Agregar medalla" });
    mas.onclick = () => { fila(); lista.lastChild.querySelector("select").focus(); };
    caja.append(lista, mas);
    const METAL = { oro: "Dorada", plata: "Plateada", bronce: "Bronce", titulo: "Título" };
    botonBio(caja, lista, fila, bio, propuestasMedallasBio, (m) => `<b>${METAL[m.metal]}</b> · ${esc(m.evento)}${m.anio ? " · " + m.anio : ""}`, "metal", "No encontré medallas ni títulos fuera de los Juegos en la biografía.");
    caja.valor = () => [...lista.children].map((d) => Object.fromEntries([...d.querySelectorAll("[data-c]")].map((el) => [el.dataset.c, el.value.trim()])))
      .filter((m) => m.metal && m.evento)
      .map((m) => ({ ...m, anio: temporada(m.anio), fuente: /^https?:\/\//i.test(m.fuente) ? m.fuente : "" }));
    return caja;
  }
  // SOLO Juegos Olímpicos y Paralímpicos (Martín, 26/12): del 4° al 8° es diploma → "4° (Diploma)". Ni Juventud ni Preolímpicos.
  function diploma(m) {
    const r = m.resultado || "";
    const ev = sinT(m.evento || "");
    if (/diploma/i.test(r) || !/\bjuegos (paral|ol)impicos\b|\bjj\.? ?(oo|pp)\b/.test(ev) || /juventud|clasific|preolimpic|preparalimpic|\bseries?\b|semifinal|eliminatoria|\bheat\b/.test(`${ev} ${sinT(r)} ${sinT(m.prueba || "")}`)) return m;
    const ORD = /\b(cuart|quint|sext|s[eé]ptim|octav)[oa]\b/i, NUM = /\b([4-8])\s*(°|º|ª|o\b|a\b)/;
    const x = r.match(NUM) || r.match(ORD);
    if (!x) return m;
    let fin = x.index + x[0].length;
    const sigue = r.slice(fin).match(/^\s*(puesto|lugar)\b/i); if (sigue) fin += sigue[0].length;
    return { ...m, resultado: (r.slice(0, fin) + " (Diploma)" + r.slice(fin)).replace(/\s{2,}/g, " ").trim() };
  }

  // "Otros resultados" del atleta (meta ad_otros_resultados): grandes resultados sin medalla, una fila por resultado; se manda la lista entera
  function otrosResultados(filas, bio = "") {
    const caja = document.createElement("div"); caja.className = "w-otras";
    const lista = document.createElement("div");
    const fila = (m = {}) => {
      const d = document.createElement("div"); d.className = "w-otra";
      d.innerHTML = `<input data-c="resultado" placeholder="Resultado * (ej. 4° puesto)" aria-label="Resultado">
        <input data-c="evento" placeholder="Evento *" aria-label="Evento"><input data-c="anio" maxlength="9" placeholder="Año" aria-label="Año o temporada" title="Año (2024) o temporada (2023/24)">
        <input data-c="sede" placeholder="Sede" aria-label="Sede"><input data-c="prueba" placeholder="Prueba (opcional)" aria-label="Prueba">
        <input data-c="fuente" type="url" placeholder="Link de la fuente (opcional)" aria-label="Link de la fuente"><button type="button" class="borrar">Borrar</button>`;
      for (const el of d.querySelectorAll("[data-c]")) el.value = m[el.dataset.c] ?? "";
      d.querySelector(".borrar").onclick = () => d.remove();
      campoAnio(d.querySelector('[data-c="anio"]'));
      lista.append(d);
    };
    (Array.isArray(filas) ? filas : []).forEach(fila);
    const mas = Object.assign(document.createElement("button"), { type: "button", textContent: "+ Agregar resultado" });
    mas.onclick = () => { fila(); lista.lastChild.querySelector("input").focus(); };
    caja.append(lista, mas);
    botonBio(caja, lista, fila, bio, propuestasBio, (m) => `<b>${esc(m.resultado)}</b> · ${esc(m.evento)}${m.anio ? " · " + m.anio : ""}`, "resultado", "No encontré resultados sin medalla en la biografía (busca puestos, finales, diplomas y récords).");
    caja.valor = () => [...lista.children].map((d) => Object.fromEntries([...d.querySelectorAll("[data-c]")].map((el) => [el.dataset.c, el.value.trim()])))
      .filter((m) => m.resultado && m.evento)
      .map((m) => ({ ...diploma(m), anio: temporada(m.anio), fuente: /^https?:\/\//i.test(m.fuente) ? m.fuente : "" }));
    // al salir del campo ya se ve el "(Diploma)" agregado
    lista.addEventListener("focusout", (ev) => { const d = ev.target.closest(".w-otra"); if (!d) return;
      const r = d.querySelector('[data-c="resultado"]'), ev2 = d.querySelector('[data-c="evento"]');
      r.value = diploma({ resultado: r.value, evento: ev2.value, prueba: d.querySelector('[data-c="prueba"]').value }).resultado; });
    return caja;
  }

  // Botón "✨ Sacar de la biografía" (Otras medallas y Otros resultados): propone filas leídas de la biografía guardada, sin IA
  function botonBio(caja, lista, fila, bio, proponer, linea, clave, vacio) {
    if (!bio.trim()) return;
    const sacar = Object.assign(document.createElement("button"), { type: "button", textContent: "Sacar de la biografía" });
    const vista = document.createElement("div");
    sacar.onclick = () => {
      const ya = new Set([...lista.children].map((d) => (d.querySelector(`[data-c="${clave}"]`).value + "|" + d.querySelector('[data-c="evento"]').value).toLowerCase()));
      const props = proponer(bio).filter((m) => !ya.has((m[clave] + "|" + m.evento).toLowerCase()));
      if (!props.length) { vista.innerHTML = `<p class="w-meta">${vacio}</p>`; return; }
      vista.innerHTML = `<p>Encontré <b>${props.length}</b>. Destildá los que no van; después podés corregir cada fila.</p>
        <ul class="w-cambios">${props.map((m, i) => `<li><label><input type="checkbox" checked value="${i}"> ${linea(m)}<br><span class="w-meta">${esc(m.frase)}</span></label></li>`).join("")}</ul>
        <div class="pie"><button type="button" class="principal w-sumar">Sumar los tildados</button><button type="button" class="cancelar">Cancelar</button></div>`;
      vista.querySelector(".cancelar").onclick = () => { vista.innerHTML = ""; };
      vista.querySelector(".w-sumar").onclick = () => {
        for (const c of vista.querySelectorAll("input:checked")) { const { frase, ...m } = props[Number(c.value)]; fila(m); }
        vista.innerHTML = `<p class="w-meta">Listo: revisá las filas y tocá Guardar.</p>`;
      };
    };
    caja.append(sacar, vista);
  }

  // Frases de una biografía (HTML) → lista de oraciones
  function frasesBio(html) {
    const div = document.createElement("div"); div.innerHTML = html.replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, "\n");
    return div.textContent.split(/\n|;\s*|(?<=\.)\s+(?=[A-ZÁÉÍÓÚÑ¿])/).map((f) => f.trim()).filter((f) => f.length > 8);
  }

  // Medallas y títulos fuera del medallero: oro/plata/bronce, campeón/subcampeón, títulos (Masters 1000, Grand Slam…).
  // Saltea los Juegos (Olímpicos, Panamericanos, etc.): esos van en el medallero de la web.
  function propuestasMedallasBio(html) {
    const EVENTO = /((?:Campeonato|Copa|Circuito|Serie|Liga|Torneo) [^,.;()]+|Mundial(?:es)?[^,.;()]*|Panamericano[^,.;()]*|Sudamericano[^,.;()]*|Suramericano[^,.;()]*|Grand Prix[^,.;()]*|Grand Slam[^,.;()]*|Diamond League[^,.;()]*|World (?:Cup|Championships?|Tour)[^,.;()]*|Masters(?: \d+)?[^,.;()]*|ATP[^,.;()]*|WTA[^,.;()]*|Roland Garros|Wimbledon|US Open|Abierto de [A-ZÁÉÍÓÚ][^,.;()]*|Dakar[^,.;()]*|Seven de [A-ZÁÉÍÓÚ][^,.;()]*)/i;
    const out = [];
    for (const f of frasesBio(html)) {
      if (/Juegos (Ol[ií]mpicos|Paral[ií]mpicos|Panamericanos|Parapanamericanos|Suramericanos|Sudamericanos|Odesur|Mundiales|de la Juventud|Bolivarianos)|\b(Tokio|R[ií]o|Londres|Par[ií]s|Pek[ií]n|Beijing|Atenas|Lima|Santiago|Toronto|Guadalajara) (19|20)\d{2}\b/i.test(f)) continue;
      // Formato de AD: "<Evento> de <Ciudad> (<País>) en <año>: Medalla DORADA en <prueba> y medalla de BRONCE en <prueba>." → una fila por medalla
      const cab = f.includes(":") ? f.slice(0, f.indexOf(":")).replace(/^[-•*–]\s*/, "") : "";
      const lugar = cab.match(/^(.*?)\s+(?:de|en)\s+([A-ZÁÉÍÓÚÑ][^()]*?)\s*\(([^)]+)\)/);
      const anioCab = anioEn(cab);
      const evCab = lugar ? lugar[1].trim() : cab.replace(/\s+(en\s+)?(19|20)\d{2}\b.*$/, "").trim();
      const sedeCab = lugar ? `${lugar[2].trim()}, ${lugar[3].trim()}` : "";
      const RE_MED = /medalla\s+(?:de\s+)?(oro|dorada|plata|plateada|bronce)(?:\s+en\s+(.+?))?(?=\s+y\s+(?:la\s+)?medalla|\s*[,;.]|$)/gi;
      const meds = [...(cab ? f.slice(f.indexOf(":") + 1) : f).matchAll(RE_MED)];
      if (meds.length && (cab || meds.length > 1)) {
        const hallado = (cab || f).match(EVENTO)?.[0] || "";
        const evento = evCab || hallado.replace(/\s+(19|20)\d{2}\b.*$/, "").trim() || f.slice(0, 80);
        const anio = anioCab || anioEn(f);
        for (const m of meds) {
          const metal = { oro: "oro", dorada: "oro", plata: "plata", plateada: "plata", bronce: "bronce" }[m[1].toLowerCase()];
          out.push({ metal, evento, anio, sede: sedeCab, prueba: (m[2] || "").trim(), fuente: "", frase: f.length > 160 ? f.slice(0, 157) + "…" : f });
        }
        continue;
      }
      let metal = "";
      if (/medalla de (oro|plata|bronce)|\b(oro|bronce|dorada)\b|(?<!del )\bplata\b/i.test(f)) metal = (f.match(/\b(oro|dorada|plata|bronce)\b/i)?.[1] || "oro").toLowerCase().replace("dorada", "oro");
      else if (/\b(campe[oó]n|campeona|bicampe[oó]n|tricampe[oó]n|conquist[oó]|gan[oó] (?:el|la|los|su)? ?(?:t[ií]tulo|torneo|copa|abierto|campeonato)|t[ií]tulos?)\b/i.test(f) && !/\bsub-?campe/i.test(f)) metal = "titulo";
      else if (/\b(tercer(?:o)? puesto|tercer lugar)\b/i.test(f)) metal = "bronce";
      if (!metal) continue; // subcampeón / finalista sin medalla → van en Otros resultados
      const hallado = f.match(EVENTO)?.[0] || "";
      const ev = hallado.replace(/\s+(19|20)\d{2}\b.*$/, "").replace(/\s+(con|tras|donde|y|en la|en el|al vencer|ante|frente)\s.*$/i, "").trim();
      const anio = anioEn(hallado) || anioEn(f);
      const prueba = (f.match(/medalla\s+(?:de\s+)?(?:oro|dorada|plata|plateada|bronce)\s+en\s+(.+?)(?=\s*[,;.]|$)/i)?.[1] || "").trim();
      out.push({ metal, evento: evCab || ev || f.slice(0, 80), anio: anioCab || anio, sede: sedeCab, prueba: /juegos|campeonato|mundial|copa/i.test(prueba) ? "" : prueba, fuente: "", frase: f.length > 160 ? f.slice(0, 157) + "…" : f });
    }
    return out;
  }

  // Lee una biografía (HTML) y propone "otros resultados": puestos 4° en adelante, finales, diplomas, récords. Saltea medallas.
  function propuestasBio(html) {
    const frases = frasesBio(html);
    const ORD = { cuarto: 4, cuarta: 4, quinto: 5, quinta: 5, sexto: 6, sexta: 6, "séptimo": 7, "séptima": 7, octavo: 8, octava: 8, noveno: 9, novena: 9, "décimo": 10, "décima": 10 };
    const EVENTO = /(Juegos (?:Ol[ií]mpicos|Paral[ií]mpicos|Panamericanos|Parapanamericanos|Suramericanos|Sudamericanos|Odesur|Mundiales|de la Juventud|Ol[ií]mpicos de la Juventud)[^,.;()]*|(?:Campeonato|Copa|Circuito|Serie|Liga) (?:Mundial|del Mundo|Am[eé]rica|Panamericana|Sudamericana|Suramericana|Europea|Diamante)[^,.;()]*|Mundial(?:es)?[^,.;()]*|Panamericano[^,.;()]*|Sudamericano[^,.;()]*|Grand Prix[^,.;()]*|Grand Slam[^,.;()]*|Diamond League[^,.;()]*|World (?:Cup|Championships?|Games|Tour)[^,.;()]*|Masters(?: \d+)?[^,.;()]*|ATP[^,.;()]*|WTA[^,.;()]*|Roland Garros|Wimbledon|US Open|Abierto de [A-ZÁÉÍÓÚ][^,.;()]*|Dakar[^,.;()]*|Seven de [A-ZÁÉÍÓÚ][^,.;()]*)/i;
    const out = [];
    for (const f of frases) {
      if (/\b(oro|(?<!del )plata|bronce|medalla|podio)\b/i.test(f)) continue; // eso va en medallas / otras medallas
      let res = "", m;
      if ((m = f.match(/\b(\d{1,2})\s*(?:°|º|er|do|ro|to|vo|no|mo)\.?\s*(?:puesto|lugar)?/i)) && Number(m[1]) >= 4) res = `${m[1]}° puesto`;
      else if ((m = f.match(/\b(cuart[oa]|quint[oa]|sext[oa]|s[eé]ptim[oa]|octav[oa]|noven[oa]|d[eé]cim[oa])\s+(puesto|lugar|posici[oó]n)/i) || f.match(/\b(?:fue|termin[oó]|qued[oó]|finaliz[oó]|lleg[oó]|ubic[oó])\s+(?:en el\s+|en la\s+)?(cuart[oa]|quint[oa]|sext[oa]|s[eé]ptim[oa]|octav[oa]|noven[oa]|d[eé]cim[oa])\b/i))) res = `${ORD[m[1].toLowerCase()] || ORD[m[1].toLowerCase().replace("e", "é")]}° puesto`;
      else if (/diploma ol[ií]mpico/i.test(f)) res = "Diploma olímpico";
      else if (/diploma paral[ií]mpico/i.test(f)) res = "Diploma paralímpico";
      else if (/\b(r[eé]cord (?:argentino|sudamericano|panamericano|mundial|ol[ií]mpico|nacional))/i.test(f)) res = f.match(/r[eé]cord (?:argentino|sudamericano|panamericano|mundial|ol[ií]mpico|nacional)/i)[0].replace(/^r[eé]cord/i, "Récord");
      else if (/\bsub-?campe[oó]n|subcampeona/i.test(f)) res = "Subcampeón";
      else if (/\bfinalista\b|\bfinal(?:es)? (?:ol[ií]mpica|mundial)|lleg[oó] a la final|disput[oó] la final/i.test(f)) res = "Finalista";
      else if (/semifinal/i.test(f)) res = "Semifinalista";
      else if (/cuartos de final/i.test(f)) res = "Cuartos de final";
      if (!res) continue;
      const sinRec = f.replace(/r[eé]cord (?:argentino|sudamericano|panamericano|mundial|ol[ií]mpico|nacional)/gi, "");
      const hallado = sinRec.match(EVENTO)?.[0] || "";
      let ev = hallado.replace(/\s+(19|20)\d{2}\b.*$/, "").replace(/\s+(con|tras|donde|y|en la|en el)\s.*$/i, "").trim();
      const sede = sinRec.match(/\ben ([A-ZÁÉÍÓÚ][\wáéíóúñ]+(?: [A-ZÁÉÍÓÚ][\wáéíóúñ]+)?) (?:19|20)\d{2}\b/)?.[1] || "";
      if (!ev && sede) ev = /ol[ií]mpico/i.test(res) ? `Juegos Olímpicos de ${sede}` : /paral[ií]mpico/i.test(res) ? `Juegos Paralímpicos de ${sede}` : sede;
      const anio = anioEn(hallado) || anioEn(f);
      out.push({ resultado: res, evento: ev || f.slice(0, 80), anio, sede: "", prueba: "", fuente: "", frase: f.length > 160 ? f.slice(0, 157) + "…" : f });
    }
    return out;
  }

  // Foto del perfil: se arrastra para elegir qué parte se ve (meta ad_foto_pos = "X% Y%", la web la usa como object-position)
  function acomodarFoto(label, pos, zoomGuardado) {
    const marco = label.querySelector(".w-foto");
    marco.classList.add("w-foto-perfil");
    const oculto = Object.assign(document.createElement("input"), { type: "hidden", name: "ad_foto_pos" });
    let [x, y] = (String(pos || "").match(/^(\d{1,3}(?:\.\d+)?)% (\d{1,3}(?:\.\d+)?)%$/) || [0, 50, 50]).slice(1).map(Number);
    const ocZoom = Object.assign(document.createElement("input"), { type: "hidden", name: "ad_foto_zoom" });
    let z = Math.min(3, Math.max(1, Number(zoomGuardado) || 1));
    const pintar = () => { oculto.value = `${Math.round(x)}% ${Math.round(y)}%`; ocZoom.value = z > 1.001 ? z.toFixed(2) : "";
      const img = marco.querySelector("img"); if (img) { img.style.objectPosition = oculto.value; img.style.transformOrigin = oculto.value; img.style.transform = z > 1.001 ? `scale(${z})` : ""; }
      if (rango) { rango.value = z; rangoTxt.textContent = `${Math.round(z * 100)}%`; } };
    const zoomCaja = document.createElement("div"); zoomCaja.className = "w-zoom-foto";
    zoomCaja.innerHTML = `<span>Zoom</span><input type="range" min="1" max="3" step="0.05" aria-label="Zoom de la foto"><span class="w-zoom-txt"></span>`;
    const rango = zoomCaja.querySelector("input"), rangoTxt = zoomCaja.querySelector(".w-zoom-txt");
    rango.addEventListener("input", () => { z = Number(rango.value); pintar(); });
    rango.addEventListener("click", (ev) => ev.stopPropagation());
    const centrar = Object.assign(document.createElement("button"), { type: "button", className: "w-centrar-foto", textContent: "⊕ Centrar" });
    centrar.onclick = (ev) => { ev.preventDefault(); x = 50; y = 50; z = 1; pintar(); };
    centrar.textContent = "⊕ Centrar y sin zoom";
    marco.after(zoomCaja, centrar); label.append(oculto, ocZoom);
    label.querySelector('input[type="file"]').addEventListener("change", (ev) => {
      const archivo = ev.target.files[0]; if (!archivo) return;
      marco.innerHTML = `<img src="${URL.createObjectURL(archivo)}" alt="">`; x = 50; y = 50; z = 1; pintar();
    });
    let ini = null;
    marco.addEventListener("click", (ev) => ev.preventDefault()); // está dentro del <label>: que arrastrar no abra el selector de archivos
    marco.addEventListener("pointerdown", (ev) => { if (!marco.querySelector("img")) return; ev.preventDefault(); marco.setPointerCapture(ev.pointerId); ini = { px: ev.clientX, py: ev.clientY, x, y }; });
    marco.addEventListener("pointermove", (ev) => {
      if (!ini) return;
      const img = marco.querySelector("img"), r = marco.getBoundingClientRect();
      const esc = Math.max(r.width / (img.naturalWidth || r.width), r.height / (img.naturalHeight || r.height));
      const sobraX = (img.naturalWidth || r.width) * esc * z - r.width, sobraY = (img.naturalHeight || r.height) * esc * z - r.height;
      if (sobraX > 1) x = Math.min(100, Math.max(0, ini.x - (ev.clientX - ini.px) / sobraX * 100));
      if (sobraY > 1) y = Math.min(100, Math.max(0, ini.y - (ev.clientY - ini.py) / sobraY * 100));
      pintar();
    });
    const soltar = () => { ini = null; };
    marco.addEventListener("pointerup", soltar); marco.addEventListener("pointercancel", soltar);
    label._fijarPos = (p, zz) => { const m = String(p || "").match(/^(\d{1,3}(?:\.\d+)?)% (\d{1,3}(?:\.\d+)?)%$/); if (m) { x = +m[1]; y = +m[2]; } z = Math.min(3, Math.max(1, Number(zz) || 1)); pintar(); };
    pintar();
  }

  // ---- borradores: si el celu cierra el panel mientras buscás una foto, al volver se recupera lo escrito ----
  const BORR = "ad-web-borradores";
  const borradores = () => { try { return JSON.parse(localStorage.getItem(BORR) || "{}"); } catch { return {}; } };
  const claveBorr = (it) => `${est.seccion}:${it.id || "nuevo"}`;
  function guardarBorr(clave, datos) { const b = borradores(); if (datos) b[clave] = { ...datos, ts: Date.now() }; else { delete b[clave]; fotoBorr?.sacar(clave); }
    for (const [k, v] of Object.entries(b)) if (Date.now() - v.ts > 3 * 86400e3) { delete b[k]; fotoBorr?.sacar(k); } // más de 3 días: se descarta
    try { localStorage.setItem(BORR, JSON.stringify(b)); } catch {} }
  // la foto elegida no entra en localStorage: va a IndexedDB (lugar grande del navegador), así no hay que volver a elegirla
  const idbW = (modo, fn) => new Promise((ok, mal) => { const r = indexedDB.open("ad-panel", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("cosas"); r.onerror = () => mal(r.error);
    r.onsuccess = () => { const t = r.result.transaction("cosas", modo), q = fn(t.objectStore("cosas")); t.oncomplete = () => ok(q?.result); t.onerror = () => mal(t.error); }; });
  const fotoBorr = { poner: (k, f) => idbW("readwrite", (st) => st.put(f, "web-foto:" + k)).catch(() => {}),
    leer: (k) => idbW("readonly", (st) => st.get("web-foto:" + k)).catch(() => null),
    sacar: (k) => idbW("readwrite", (st) => st.delete("web-foto:" + k)).catch(() => {}) };
  // Foto principal de notas: se recorta apaisada (16:9), que es como la muestra la web
  function recorteDePortada(label, it, extras) {
    const input = label.querySelector('input[type="file"]'), marco = label.querySelector(".w-foto"); marco.classList.add("w-foto-portada");
    const b = Object.assign(document.createElement("button"), { type: "button", className: "w-centrar-foto w-recortar", textContent: "Acomodar recorte" });
    marco.after(b); b.hidden = !marco.querySelector("img");
    let original = null, estado = null, propio = false;
    const ver = (url) => { marco.innerHTML = `<img src="${esc(url)}" alt="">`; b.hidden = false; };
    const poner = (archivo) => { const dt = new DataTransfer(); if (archivo) dt.items.add(archivo); input.files = dt.files; delete input.dataset.eligiendo; propio = true; input.dispatchEvent(new Event("change", { bubbles: true })); propio = false; };
    async function recortar(archivo) {
      const url = URL.createObjectURL(archivo);
      const r = await recortador(url, { fijo: "16:9", previo: archivo === original ? estado : null });
      URL.revokeObjectURL(url); if (!r) return false;
      const listo = await cortarArchivo(archivo, r);
      original = archivo; estado = r.estado; extras.fotoWeb = null; poner(listo); ver(URL.createObjectURL(listo)); return true;
    }
    let anterior = null; // la que estaba elegida antes, por si se cancela
    input.addEventListener("change", async () => {
      if (propio) { anterior = input.files[0] || null; return; }
      const f = input.files[0]; if (!f) { if (anterior) poner(anterior); return; }
      input.dataset.eligiendo = "1"; // todavía sin recortar: el borrador no la guarda
      try { if (!(await recortar(f))) poner(anterior); } catch (e) { alert("No se pudo recortar la foto: " + e.message); poner(anterior); }
    });
    b.onclick = async (ev) => {
      ev.preventDefault(); b.disabled = true;
      try {
        const f = original || input.files[0];
        if (f) await recortar(f);
        else if (it.featured_media) { // ya está en la web
          const m = await mediaDe(it.featured_media), r = await recortador(m.source_url, { fijo: "16:9" });
          if (r) { b.textContent = "Recortando…"; const n = await cortarEnWeb(m, r); extras.fotoWeb = n.id; ver(n.source_url); label.dispatchEvent(new Event("input", { bubbles: true })); }
        }
      } catch (e) { alert("No se pudo recortar: " + e.message); }
      b.textContent = "Acomodar recorte"; b.disabled = false;
    };
  }

  let abrioBorrador = false;
  function formulario(it, s, campos, mini, art, lista) {
    const form = document.createElement("form");
    form.className = "crear w-editar";
    const extras = {};
    const pieFoto = document.createElement("div");
    pieFoto.innerHTML = it._embedded?.["wp:featuredmedia"]?.[0]?.caption?.rendered || "";
    let credito = pieFoto.textContent.trim();
    for (const [k, etiqueta, tipo] of campos) {
      // El editor y los buscadores no van dentro de <label>: el navegador toma cualquier click adentro
      // como un click en su primer botón (la "N" de negrita, o la × del primer atleta).
      const compuesto = ["cuerpo", "detalle", "atletas", "nota", "otras", "edicion", "deporte"].includes(tipo);
      const label = document.createElement(compuesto ? "div" : "label");
      if (compuesto) label.className = "w-campo";
      label.textContent = etiqueta;
      let control;
      if (tipo === "foto") {
        label.innerHTML = `${etiqueta}<div class="w-foto">${mini ? `<img src="${esc(mini)}" alt="">` : `<span>Sin foto</span>`}</div><input type="file" name="foto" accept="image/*">
          ${mini ? `<button type="button" class="w-sacar-foto">Sacar foto</button>` : ""}`;
        const bSacar = label.querySelector(".w-sacar-foto");
        if (bSacar) bSacar.onclick = (ev) => { ev.preventDefault();
          extras.sacarFoto = !extras.sacarFoto; extras.fotoWeb = null;
          label.querySelector(".w-foto").innerHTML = extras.sacarFoto ? `<span>Sin foto (se saca al guardar)</span>` : `<img src="${esc(mini)}" alt="">`;
          bSacar.textContent = extras.sacarFoto ? "Dejar la foto" : "Sacar foto"; };
        label.querySelector('input[type="file"]').addEventListener("change", () => { if (extras.sacarFoto) bSacar?.click(); });
        if (campos.some((c) => c[2] === "fotopos")) acomodarFoto(label, it.meta?.ad_foto_pos, it.meta?.ad_foto_zoom);
        else recorteDePortada(label, it, extras);
        form.append(label); continue;
      }
      if (tipo === "fotopos") continue; // va dentro del campo Foto (input oculto)
      if (tipo === "destacada") {
        label.className = "check";
        label.prepend(Object.assign(document.createElement("input"), { type: "checkbox", name: "sticky", checked: Boolean(it.sticky) }));
        form.append(label); continue;
      }
      // El crédito es el "pie" de la foto en WordPress: se guarda en la propia foto, no en la nota.
      if (tipo === "credito") control = Object.assign(document.createElement("input"), { name: "credito", value: credito });
      else if (tipo === "titulo") control = Object.assign(document.createElement("input"), { name: "titulo", value: it.title?.raw ?? "", required: true });
      else if (tipo === "bajada") control = Object.assign(document.createElement("textarea"), { name: "bajada", rows: 2, value: it.excerpt?.raw ?? "" });
      else if (tipo === "area") control = Object.assign(document.createElement("textarea"), { name: k, rows: k === "ad_destacados" ? 4 : 3, value: it.meta?.[k] ?? "", placeholder: k === "ad_destacados" ? "5 Juegos Olímpicos\n39 medallas en Sudamericanos de natación (récord)" : k === "ad_transmision" ? "TyC Sports | https://...\nDSports" : "" });
      else if (tipo === "cuerpo" || tipo === "detalle") { control = editorTexto(it.content?.raw ?? "", tipo === "detalle"); extras.cuerpo = control; }
      else if (tipo === "atletas") { control = selector(k, "atletas", (it.meta?.[k] || []).map(Number).filter(Boolean), true); extras[k] = control; }
      else if (tipo === "otras") { control = otrasMedallas(it.meta?.[k], it.content?.raw ?? ""); extras[k] = control; }
      else if (tipo === "otrosres") { control = otrosResultados(it.meta?.[k], it.content?.raw ?? ""); extras[k] = control; }
      else if (tipo === "nota") { control = selector(k, "posts", it.meta?.[k] ? [Number(it.meta[k])] : [], false); extras[k] = control; }
      else if (tipo === "metal") control = sel("ad_metal", [["oro", "Dorada"], ["plata", "Plateada"], ["bronce", "Bronce"]], it.meta?.ad_metal);
      else if (tipo === "seccion") control = sel("seccion", ["notas", "entrevistas", "investigaciones"].map((c) => [est.cat[c]?.id, est.cat[c]?.name]).filter((o) => o[0]), it.categories?.[0] || est.cat[s.categoria]?.id);
      else if (tipo === "deporte") control = selectorDeporte(it.deportes?.[0]);
      else if (tipo === "edicion") control = selectorEdicion(it.ediciones?.[0]); else control = Object.assign(document.createElement("input"), { name: k, type: tipo === "fecha" ? "date" : tipo === "url" ? "url" : "text", value: it.meta?.[k] ?? "" });
      label.append(control);
      if (k === "ad_apodo") { // solo se muestra: no toca el nombre ni se usa para vincular medallas
        const falta = it.id && it.meta && !("ad_apodo" in it.meta);
        label.append(Object.assign(document.createElement("small"), { className: "ayuda", textContent: falta ? "La web todavía no tiene este campo: lo que pongas no se va a guardar. Falta subir el cambio de Code." : "Si tiene más de uno, separalos con comas. Sin comillas: la web las pone sola." }));
      }
      if (k === "ad_transmision") label.append(Object.assign(document.createElement("small"), { className: "ayuda", textContent: it.id && it.meta && !(k in it.meta)
        ? "La web todavía no tiene este campo: lo que pongas no se va a guardar. Falta subir el cambio de Code." : "Un canal por renglón, el exacto (Disney+ no es ESPN). El link es donde se ve, no el de la nota, y va después de una barra. Si no está confirmado, dejalo vacío." }));
      form.append(label);
    }
    // fecha de publicación: se manda siempre la que tiene la nota, así WordPress no le pone la de hoy al editarla
    // o al volver a publicarla (los borradores viejos tienen la fecha "flotante" y al publicar WordPress usa la de hoy)
    if (s.categoria) {
      const lf = document.createElement("label");
      lf.innerHTML = `Fecha de publicación<input type="datetime-local" name="fecha_pub" value="${it.id && it.date ? esc(it.date.slice(0, 16)) : ""}">
        <small class="ayuda">${it.id ? "Queda la que tiene. Cambiala solo si querés otra." : "Vacía = la fecha y hora en que se publique."}</small>`;
      form.append(lf);
    }
    if (est.seccion === "atletas") partesAtleta(form, it);
    const pie = document.createElement("div");
    pie.className = "pie";
    pie.innerHTML = `
      ${it.id ? `<button type="button" class="w-eliminar">Eliminar</button>` : ""}
      ${it.id && est.seccion === "atletas" ? `<button type="button" class="w-buscar-med">Buscar sus medallas</button>` : ""}
      <button name="accion" value="guardar">${it.id ? "Guardar" : "Guardar borrador"}</button>
      ${it.status === "publish" ? `<button name="accion" value="draft">Volver a borrador</button>` : `<button name="accion" value="publish" class="principal">Guardar y publicar</button>`}`;
    form.append(pie, Object.assign(document.createElement("p"), { className: "ayuda w-msj", role: "status" }));

    if (it.id && s.categoria) setTimeout(() => cajaClaude(it, form), 0);
    const msj = $(".w-msj", form);
    const bMed = $(".w-buscar-med", form);
    if (bMed) bMed.onclick = () => { $(".w-med-caja", form)?.remove(); sugerirMedallas(it, lista, true, pie); };
    const botones = (on) => form.querySelectorAll("button").forEach((b) => (b.disabled = !on));

    $(".w-eliminar", form)?.addEventListener("click", async () => {
      if (!confirm(`¿Eliminar «${it.title?.raw || "esto"}»? Va a la papelera de la web (se puede recuperar desde WordPress durante 30 días).`)) return;
      botones(false); msj.textContent = "Eliminando…";
      try {
        await api(`${s.ruta}/${it.id}`, { metodo: "DELETE" });
        art.replaceWith(Object.assign(document.createElement("p"), { className: "w-hecho", textContent: `«${it.title?.raw || "Listo"}» se mandó a la papelera.` }));
        est.total--;
      } catch (e) { msj.textContent = "No se pudo eliminar: " + e.message; botones(true); }
    });

    const clave = claveBorr(it);
    const tomar = () => { const c = {}; for (const el of form.querySelectorAll("input[name], textarea[name], select[name]")) {
      if (el.type === "file" || el.type === "submit") continue; c[el.name] = el.type === "checkbox" ? el.checked : el.value; }
      return { campos: c, cuerpo: extras.cuerpo?.valor?.() ?? null, titulo: c.titulo || it.title?.raw || "", foto: !!form.querySelector('input[type="file"][name="foto"]')?.files?.length }; };
    let tBorr; const anotar = () => { clearTimeout(tBorr); tBorr = setTimeout(() => form.isConnected && guardarBorr(clave, tomar()), 600); };
    form.addEventListener("input", anotar); form.addEventListener("change", anotar);
    const alOcultar = () => { if (document.hidden && form.isConnected && form.dataset.tocado) guardarBorr(clave, tomar()); };
    form.addEventListener("input", () => (form.dataset.tocado = "1"), { once: true });
    const inFoto = form.querySelector('input[type="file"][name="foto"]');
    inFoto?.addEventListener("change", () => { const f = inFoto.files[0]; if (!f || inFoto.dataset.eligiendo) return; form.dataset.tocado = "1";
      fotoBorr.poner(clave, f).then(() => guardarBorr(clave, { ...tomar(), foto: true })); });
    document.addEventListener("visibilitychange", alOcultar);
    const previo = borradores()[clave];
    if (previo) {
      for (const [n, v] of Object.entries(previo.campos || {})) { const el = form.elements[n]; if (!el || el instanceof RadioNodeList) continue;
        if (el.type === "checkbox") el.checked = !!v; else el.value = v; }
      const ed = form.querySelector(".w-editor"); if (ed && previo.cuerpo != null) ed.innerHTML = previo.cuerpo;
      form.dataset.tocado = "1";
      const hora = new Date(previo.ts).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
      const av = document.createElement("p"); av.className = "w-recuperado";
      av.innerHTML = `Recuperé lo que estabas escribiendo (${hora}). <button type="button">Descartar</button>`;
      if (previo.foto && inFoto) fotoBorr.leer(clave).then((f) => {
        if (!f) { av.firstChild.textContent += " La foto no se pudo recuperar: volvé a elegirla. "; return; }
        try { const dt = new DataTransfer(); dt.items.add(f instanceof File ? f : new File([f], "foto.jpg", { type: f.type || "image/jpeg" })); inFoto.files = dt.files; } catch { return; }
        const marco = form.querySelector(".w-foto"); if (marco) marco.innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`;
        const bRec = form.querySelector(".w-recortar"); if (bRec) bRec.hidden = false;
        const lab = inFoto.closest("label, .w-campo"); lab?._fijarPos?.(previo.campos?.ad_foto_pos, previo.campos?.ad_foto_zoom);
        av.firstChild.textContent = av.firstChild.textContent.replace(").", ", con la foto).");
      });
      av.querySelector("button").onclick = () => { guardarBorr(clave, null); form.replaceWith(formulario(it, s, campos, mini, art, lista)); };
      form.prepend(av);
    }
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const f = new FormData(form);
      const accion = ev.submitter?.value || "guardar";
      const cuerpo = { meta: {} };
      for (const [k, , tipo] of campos) {
        if (tipo === "titulo") cuerpo.title = f.get("titulo");
        else if (tipo === "bajada") cuerpo.excerpt = f.get("bajada");
        else if (tipo === "destacada") cuerpo.sticky = f.get("sticky") === "on";
        else if (tipo === "cuerpo" || tipo === "detalle") cuerpo.content = extras.cuerpo.valor();
        else if (tipo === "seccion") cuerpo.categories = [Number(f.get("seccion"))];
        else if (tipo === "deporte") cuerpo.deportes = f.get("deporte") ? [Number(f.get("deporte"))] : [];
        else if (tipo === "edicion") cuerpo.ediciones = f.get("edicion") ? [Number(f.get("edicion"))] : [];
        else if (tipo === "atletas") cuerpo.meta[k] = extras[k].valor();
        else if (tipo === "otras" || tipo === "otrosres") cuerpo.meta[k] = extras[k].valor();
        else if (tipo === "nota") cuerpo.meta[k] = extras[k].valor()[0] || 0;
        else if (k === "ad_apodo") cuerpo.meta[k] = String(f.get(k) ?? "").replace(/["“”«»]/g, "").split(",").map((x) => x.trim()).filter(Boolean).join(", ");
        else if (k === "ad_transmision") cuerpo.meta[k] = ordenarTV(f.get(k));
        else if (tipo !== "foto" && tipo !== "credito") cuerpo.meta[k] = f.get(k) ?? "";
      }
      if (est.seccion === "atletas") cuerpo.title = `${cuerpo.meta.ad_nombre} ${cuerpo.meta.ad_apellido}`.trim();
      if (!it.id && !cuerpo.title && est.seccion === "medallas") cuerpo.title = "Medalla"; // la web le arma el título solo
      const fechaPub = f.get("fecha_pub");
      if (fechaPub) cuerpo.date = fechaPub.length === 16 ? fechaPub + ":00" : fechaPub;
      // si no tocaron la fecha, se manda también la fecha GMT original (con las dos, WordPress no la "recalcula")
      // Siempre se manda con su GMT: un borrador sin GMT tiene "fecha flotante" y WordPress le pone la de hoy en cada guardado.
      if (cuerpo.date) cuerpo.date_gmt = (it.id && it.date && it.date_gmt && !/^0000/.test(it.date_gmt) && fechaPub.slice(0, 16) === it.date.slice(0, 16))
        ? it.date_gmt : new Date(Date.parse(cuerpo.date + "-03:00")).toISOString().slice(0, 19); // Argentina = GMT-3
      if (accion === "publish" || accion === "draft") cuerpo.status = accion;
      else if (!it.id) cuerpo.status = "draft";
      botones(false);
      try {
        const archivo = f.get("foto");
        if (archivo && archivo.size) {
          msj.textContent = "Subiendo foto…";
          cuerpo.featured_media = (await api("media", { metodo: "POST", archivo })).datos.id;
        } else if (extras.sacarFoto) cuerpo.featured_media = 0; // sin foto de portada
        else if (extras.fotoWeb) cuerpo.featured_media = extras.fotoWeb; // la misma foto, con otro recorte
        msj.textContent = "Guardando…";
        let { datos } = await api(it.id ? `${s.ruta}/${it.id}?context=edit` : `${s.ruta}?context=edit`, { metodo: "POST", cuerpo });
        // control: si la web igual le puso otra fecha (pasa con notas viejas o al publicar un borrador), se le vuelve a mandar la buena
        if (cuerpo.date && datos?.date && datos.date.slice(0, 16) !== cuerpo.date.slice(0, 16)) {
          const arreglo = { date: cuerpo.date }; if (cuerpo.date_gmt) arreglo.date_gmt = cuerpo.date_gmt;
          datos = (await api(`${s.ruta}/${datos.id}?context=edit`, { metodo: "POST", cuerpo: arreglo })).datos || datos;
          if (datos?.date && datos.date.slice(0, 16) !== cuerpo.date.slice(0, 16))
            alert(`Ojo: la web le cambió la fecha (quedó ${datos.date.slice(0, 16).replace("T", " ")} en vez de ${cuerpo.date.slice(0, 16).replace("T", " ")}). Puede ser un ajuste de la web: avisale a Code.`);
        }
        // temporadas ("2023/24"): si la web todavía no las acepta las deja vacías → se guarda el año en que terminó y se avisa
        const sinAnio = ["ad_otras_medallas", "ad_otros_resultados"].filter((k) => (cuerpo.meta[k] || []).some((x, i) => x.anio.includes("/") && datos.meta?.[k]?.[i] && !datos.meta[k][i].anio));
        if (sinAnio.length) {
          const meta = Object.fromEntries(sinAnio.map((k) => [k, cuerpo.meta[k].map((x) => ({ ...x, anio: x.anio.includes("/") ? String(Number(x.anio.slice(0, 4)) + 1) : x.anio }))]));
          datos = (await api(`${s.ruta}/${datos.id}?context=edit`, { metodo: "POST", cuerpo: { meta } })).datos || datos;
          for (const k of sinAnio) extras[k]?.querySelectorAll('[data-c="anio"]').forEach((el) => { if (el.value.includes("/")) el.value = String(Number(el.value.slice(0, 4)) + 1); });
          alert("La web todavía no acepta temporadas (2023/24): guardé el año en que terminó. Falta que Code haga el cambio en la web.");
        }
        const escrito = (f.get("credito") ?? credito).trim();
        // foto nueva con el campo vacío: se conserva el crédito que ya tenía (no se borra)
        const nuevoCredito = cuerpo.featured_media && !escrito ? credito : escrito;
        let aviso = "";
        if (datos.featured_media && nuevoCredito && (nuevoCredito !== credito || cuerpo.featured_media)) {
          await api(`media/${datos.featured_media}`, { metodo: "POST", cuerpo: { caption: nuevoCredito } });
          credito = nuevoCredito;
        } else if (datos.featured_media && !escrito && credito && !cuerpo.featured_media) {
          await api(`media/${datos.featured_media}`, { metodo: "POST", cuerpo: { caption: "" } }); // lo borraron a propósito
          credito = "";
        } else if (!datos.featured_media && escrito) {
          aviso = "El crédito se guarda cuando la nota tenga foto.";
        }
        if (cuerpo.meta.ad_transmision && !datos.meta?.ad_transmision) aviso = "Ojo: «Dónde verlo» NO se guardó. La web todavía no tiene ese campo: falta subir el cambio de Code. El resto sí se guardó.";
        else if (form.elements.ad_transmision) form.elements.ad_transmision.value = cuerpo.meta.ad_transmision;
        // apodo: si la web no tiene el campo lo ignora sin decir nada → se avisa (si no había apodo para guardar, no molesta)
        if (est.seccion === "atletas") {
          const ap = cuerpo.meta.ad_apodo, quedo = datos.meta?.ad_apodo;
          if (quedo === undefined ? ap : Boolean(ap) !== Boolean(quedo)) {
            const av = `Ojo: el apodo${ap ? ` «${ap}»` : ""} NO se ${ap ? "guardó" : "borró"}${quedo === undefined ? ". La web todavía no tiene ese campo: falta subir el cambio de Code" : ""}. El resto del perfil sí se guardó.`;
            aviso = aviso ? `${aviso}\n\n${av}` : av;
          } else if (form.elements.ad_apodo) form.elements.ad_apodo.value = ap;
        }
        const nombre = datos.title?.raw || "Listo";
        clearTimeout(tBorr); guardarBorr(claveBorr(it), null); delete form.dataset.tocado;
        if (accion === "publish" || accion === "draft") {
          art.replaceWith(Object.assign(document.createElement("p"), { className: "w-hecho", textContent: `«${nombre}» ${accion === "publish" ? "quedó publicado" : "volvió a borrador"}.` }));
        } else if (!it.id || cuerpo.featured_media) {
          dibujar(lista); // nuevo o con foto nueva: recargar la lista
        } else {
          Object.assign(it, datos);
          $(".titulo", art).textContent = nombre;
          msj.textContent = "Guardado." + (aviso ? " " + aviso : "");
        }
        if (aviso && (accion === "publish" || accion === "draft" || !it.id || cuerpo.featured_media)) alert(aviso); // la tarjeta se recarga: que se vea igual
        if ((!it.id || accion === "publish") && est.seccion === "atletas") setTimeout(() => sugerirMedallas(datos, lista), 600); // perfil nuevo: ¿tiene medallas cargadas con su nombre?
      } catch (e) {
        msj.textContent = "No se pudo guardar: " + e.message;
      } finally {
        if (form.isConnected) botones(true);
      }
    };
    return form;

    function sel(nombre, opciones, actual) {
      const s = document.createElement("select");
      s.name = nombre;
      s.innerHTML = opciones.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(actual ?? "") ? " selected" : ""}>${esc(t)}</option>`).join("");
      return s;
    }
  }

  // Menú Web: elegir sección (lo usa el desplegable de pestañas).
  function irA(seccion) { if (SECCIONES[seccion]) { est.seccion = seccion; try { localStorage.setItem("ad-web-seccion", seccion); } catch {} est.pagina = 1; est.buscar = ""; est.deporte = ""; } }

  // ---------- puente Doc → web (tanda 16) ----------
  // Agenda y Resultados de Redes pasan a la web con lo que se puede deducir solo: deporte, fechas, lugar, detalle y atletas que ya tienen perfil.
  const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  // "20 al 22 de noviembre", "21 y 22 de noviembre", "21 de noviembre al 1 de diciembre" → ["2026-11-20", "2026-11-22"]
  function fechasDoc(txt, hoy = new Date()) {
    const conAnio = norm(txt).match(/\b(20\d\d)\b/)?.[1]; // "… de 2027"
    const partes = [...norm(txt).replace(/\s*(de\s+)?\b20\d\d\b/g, "").matchAll(/(\d{1,2})(?:\s+de\s+([a-z]+))?/g)].map((m) => ({ dia: Number(m[1]), mes: MESES.indexOf(m[2] ?? "") }));
    for (let i = partes.length - 2; i >= 0; i--) if (partes[i].mes < 0) partes[i].mes = partes[i + 1].mes; // "20 al 22 de nov": el 20 también es de nov
    const ok = partes.filter((p) => p.mes >= 0 && p.dia >= 1 && p.dia <= 31);
    if (!ok.length) return [];
    let anio = hoy.getFullYear();
    if (conAnio) anio = Number(conAnio) - (ok[ok.length - 1].mes < ok[0].mes ? 1 : 0); // el año escrito es el del final
    else if (ok[0].mes < hoy.getMonth() - 6) anio++; // en noviembre, "enero" es del año que viene
    const iso = (p, a) => `${a}-${String(p.mes + 1).padStart(2, "0")}-${String(p.dia).padStart(2, "0")}`;
    const ini = ok[0], fin = ok[ok.length - 1];
    return [iso(ini, anio), iso(fin, fin.mes < ini.mes ? anio + 1 : anio)];
  }

  // El Doc y la web no siempre llaman igual al deporte. Si la web no lo tiene, se crea (ej. "PÁDEL" → "Pádel").
  const ALIAS_DEPORTE = { "gimnasia en trampolin": "gimnasia de trampolin", "gimnasia aerobica": "gimnasia", "pelota vasca": "pelota",
    hockey: "hockey sobre cesped", ecuestre: "equitacion", "rugby 7": "rugby 7s", "tenis adaptado": "tenis", "natacion adaptada": "natacion",
    "tenis de mesa adaptado": "tenis de mesa" };
  async function deporteWeb(nombre) {
    if (nombre) nombre = disciplinaCiclismo(nombre) !== null ? "Ciclismo" : nombre;
    const n = norm(nombre);
    if (!n) return null;
    // 1° igual; 2° la misma variante según la lista del panel ("Beach volley" = "Beach vóley"); 3° los alias de la web
    const panel = (x) => norm(typeof nombreDeporte === "function" ? nombreDeporte(x) : x);
    const hay = est.deportes.find((d) => norm(d.name) === n) || est.deportes.find((d) => panel(d.name) === panel(nombre))
      || est.deportes.find((d) => norm(d.name) === ALIAS_DEPORTE[n]);
    if (hay) return hay;
    const nuevo = typeof nombreDeporte === "function" ? nombreDeporte(nombre) : String(nombre).trim();
    const { datos } = await api("deportes", { metodo: "POST", cuerpo: { name: nuevo } });
    est.deportes.push({ id: datos.id, name: datos.name });
    return datos;
  }

  async function todosLosAtletas() {
    if (!est.atletas) est.atletas = await todo("atletas?status=publish,draft&context=edit&_fields=id,title");
    return est.atletas;
  }

  // Fecha del resultado: el último día que nombra el texto ("del 17 al 20 de diciembre", "sábado 19/12").
  // `terminado_desde` es el día en que el bot lo vio terminado: suele venir 1 o 2 días tarde, así que es el plan B.
  function fechaResultado(e, lineas) {
    const tope = e.terminado_desde || new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10); // hoy en Argentina
    const desde = new Date(Date.parse(tope) - 14 * 864e5).toISOString().slice(0, 10);
    const [anio, mesTope] = tope.split("-").map(Number);
    const hallados = [];
    for (const l of [e.fechas || "", ...lineas].map(norm)) {
      for (const m of l.matchAll(/\b(\d{1,2})(?:\/(\d{1,2})\b| de ([a-z]+))/g)) {
        const mes = m[2] ? Number(m[2]) : MESES.indexOf(m[3]) + 1;
        if (mes < 1 || mes > 12 || m[1] < 1 || m[1] > 31) continue;
        hallados.push(`${mes > mesTope ? anio - 1 : anio}-${String(mes).padStart(2, "0")}-${m[1].padStart(2, "0")}`);
      }
    }
    return hallados.filter((f) => f >= desde && f <= tope).sort().at(-1) || e.terminado_desde || "";
  }
  function pedirFecha(evento) {
    const hoy = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
    for (let msj = ""; ;) {
      const t = prompt(`${msj}¿Qué día terminó «${evento}»? (día/mes, ej. 20/12)`, ""); if (t === null) return "";
      const m = t.trim().match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2}|\d{4}))?$/);
      if (m) {
        let a = m[3] ? Number(m[3].length === 2 ? "20" + m[3] : m[3]) : Number(hoy.slice(0, 4));
        const f = () => `${a}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
        if (!m[3] && f() > hoy) a--; // en enero, "28/12" es del año pasado
        const d = new Date(f() + "T12:00:00Z");
        if (!isNaN(d) && d.toISOString().slice(0, 10) === f() && f() <= hoy) return f();
      }
      msj = "Esa fecha no va: poné un día que ya pasó. ";
    }
  }
  // Atletas con perfil que nombra el texto: nombre completo, o primer nombre + último apellido si no hay dos perfiles iguales
  // ("Cecilia Dieleke" = "Cecilia Mabel Dieleke"). Palabra entera; si después sigue otro apellido es otra persona.
  // No cuentan los rivales con país ("Patricio Álvarez Chávez (MEX)") ni los dueños del récord anterior.
  function atletasEn(texto, perfiles) {
    const plano = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’-]/g, " ").replace(/[^\p{L}\d\s]+/gu, " | ").replace(/\s+/g, " ").trim();
    const conMayus = ` ${plano(texto.replace(/\([^()]*\banterior era\b[^()]*\)/gi, " | ").replace(/(\p{Lu}[\p{L}'’-]+\s+)+\((?!ARG)[A-Z]{3}\)/gu, " | "))} `;
    const txt = conMayus.toLowerCase(), corto = (x) => { const p = x.split(" "); return `${p[0]} ${p.at(-1)}`; };
    const esta = (n) => { for (let i = txt.indexOf(` ${n} `); i >= 0; i = txt.indexOf(` ${n} `, i + 1)) if (!/\p{Lu}/u.test(conMayus[i + n.length + 2] || "")) return true; return false; };
    const todos = perfiles.map((a) => ({ id: a.id, n: plano(a.title.raw).toLowerCase() })).filter((a) => a.n.includes(" "));
    const veces = {}; for (const a of todos) veces[corto(a.n)] = (veces[corto(a.n)] || 0) + 1;
    return todos.filter((a) => txt.includes(` ${a.n} `) || (veces[corto(a.n)] === 1 && esta(corto(a.n)))).map((a) => a.id);
  }
  // ¿Ya está en la web? Aunque le hayan cambiado el título: también mira el torneo y la dirección (slug) con la que se creó.
  // Con más de 20 días de diferencia es otra edición del mismo torneo.
  async function resultadoRepetido(ruta, evento, slug, fecha, deporteId, competencia) {
    const base = `${ruta}?status=publish,draft,pending,future&context=edit&_fields=id,title,slug,status,meta,deportes,content`;
    const listas = await Promise.all([api(`${base}&slug=${slug}`), api(`${base}&per_page=20&search=${encodeURIComponent(evento)}`), api(`${base}&per_page=100&orderby=date&order=desc`)]);
    const ev = norm(evento);
    return listas.flatMap((l) => l.datos).find((x) => {
      const f = x.meta?.ad_fecha;
      if (f && fecha && Math.abs(Date.parse(f) - Date.parse(fecha)) > 20 * 864e5) return false;
      return String(x.slug || "").replace(/-\d$/, "") === slug || norm(x.title?.raw) === ev || norm(x.meta?.ad_competencia) === ev || (norm(x.meta?.ad_competencia) === norm(competencia) && (!deporteId || (x.deportes || []).includes(deporteId)));
    });
  }

  // ---------- pase automático a la web (v169) ----------
  // Agenda: todo evento de la pestaña Agenda se publica solo. Resultados: recién cuando alguien toca "Publicado".
  // Lo hace el panel abierto y conectado a la web (las claves no salen de este navegador). Cada cosa que crea lleva al final del
  // texto una marca invisible con la firma de lo que se mandó: si alguien la edita a mano la firma no da y no se pisa más.
  const AUTO_DESDE = "2026-12-28T03:00:00Z"; // los "Publicado" de antes no se pasan solos (queda el botón)
  const MARCA = /\s*<!-- ad-auto (\S+) (\w+) -->\s*/, SACADO = "<!-- ad-sacado -->";
  const hoyAR = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
  const dias = (x, y) => Math.abs(Date.parse(x) - Date.parse(y)) / 864e5;
  const METAS_AUTO = ["ad_inicio", "ad_fin", "ad_lugar", "ad_link", "ad_fecha", "ad_competencia", "ad_resultado"];
  const llano = (t) => { const d = document.createElement("textarea"); d.innerHTML = String(t ?? "").replace(MARCA, "").replace(SACADO, "").replace(/<[^>]*>/g, " "); return d.value.replace(/\s+/g, " ").trim(); };
  const firma = (titulo, html, meta) => huella([llano(titulo), llano(html), ...METAS_AUTO.map((k) => llano(meta?.[k])),
    ...(meta?.ad_transmision ? [llano(meta.ad_transmision)] : [])].join("¦")); // solo si hay: así lo que ya estaba en la web conserva su firma
  const marcaDe = (x) => { const m = String(x.content?.raw || "").match(MARCA); return m ? { id: m[1], firma: m[2], intacta: firma(x.title?.raw, x.content.raw, x.meta) === m[2] } : null; };
  const conMarca = (cuerpo, id) => ({ ...cuerpo, content: `${cuerpo.content || ""}\n<!-- ad-auto ${id} ${firma(cuerpo.title, cuerpo.content, cuerpo.meta)} -->` });
  // estado de cada evento en la web, para dibujar los botones sin preguntar cada vez
  const leerMapa = () => { try { return JSON.parse(localStorage.getItem("ad-autoweb-mapa")) || {}; } catch { return {}; } };
  const ponerMapa = (cambios, limpiarAgenda) => { const m = leerMapa(); if (limpiarAgenda) for (const k in m) if (m[k].s === "agenda") delete m[k]; Object.assign(m, cambios);
    try { localStorage.setItem("ad-autoweb-mapa", JSON.stringify(m)); } catch { /* sin espacio */ } };
  const inicioDe = (e) => fechasDoc(e.fechas || "")[0] || "";
  const claveAuto = (e) => e.seccion === "agenda" ? `${e.id}@${inicioDe(e)}` : e.id; // en el Doc hay eventos con el mismo id y otra fecha
  const enWeb = (e) => leerMapa()[claveAuto(e)] || null;

  async function cuerpoAgenda(e) {
    const evento = (e.evento || e.titulo || "").trim(), [ini, fin] = fechasDoc(e.fechas || "");
    const conTV = await webConTV(), tv = conTV ? canalesTV(e) : "";
    const lineas = (e.bloques || []).filter((b) => b.tipo === "texto" || b.tipo === "sub").map((b) => DetalleWeb.limpiar(DetalleWeb.crudo(b))).filter((l) => !conTV || !/^transmisi[oó]n(es)?\s*:/i.test(l))
      .filter((l) => /\p{L}{2}/u.test(l) && !/^[^:]{3,30}:$/.test(l) && !/\(creo\b/i.test(l) && !/^(ref panel|faltan?\b|etiquetar|hay fotos|fuente\b|ojo\b|confirmar|revisar|pedir|no encontramos)/.test(norm(l)));
    const { evento: lindo, lugar } = separarLugar(e), deporte = await deporteWeb(e.deporte); // la web muestra el lugar aparte: en el título no va
    // camino a LA 2028: primer renglón, con lo que da de verdad ("Clasifica a…", "Suma puntos para…")
    const da = e.la28 ? `<p><strong>${esc(e.la28.cartel.replace("LA 2028", "Los Ángeles 2028"))}.</strong>${e.la28.detalle ? " " + esc(e.la28.detalle.replace(/\.?$/, ".")) : ""}</p>` : "";
    // "Sitio oficial" en la web: solo si el Doc dice que es la web oficial (los demás links suelen ser notas de otros medios)
    const oficial = (e.bloques || []).find((b) => /\b(web|sitio|p[aá]gina) oficial\b/i.test((b.partes || []).map((p) => p.t).join(" ")))?.partes.find((p) => p.href)?.href || "";
    return { title: conDisciplina(lindo, e.deporte), slug: `${norm(evento).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120)}-${ini}`,
      content: (da ? da + "\n" : "") + lineas.map((l) => `<p>${esc(/^\p{Ll}\p{Lu}/u.test(l) || /^vs\b/i.test(l) ? l.replace(/^vs\b\.?/i, "Vs.") : l[0].toUpperCase() + l.slice(1))}</p>`).join("\n"), deportes: deporte ? [deporte.id] : [],
      meta: { ad_atleta: atletasEn([evento, ...lineas].join(" | "), await todosLosAtletas()), ad_inicio: ini, ad_fin: fin && fin !== ini ? fin : "", ad_lugar: lugar, ad_link: oficial, ...(conTV ? { ad_transmision: tv } : {}) } };
  }
  async function cuerpoResultado(e, preguntar) {
    const evento = (e.evento || e.titulo || "").trim();
    const lineas = (e.bloques || []).filter((b) => b.tipo === "texto" || b.tipo === "sub").map((b) => (b.partes || []).map((p) => p.t).join("").trim()).filter(Boolean);
    const fecha = fechaResultado(e, lineas) || (preguntar ? pedirFecha(evento) : ""); if (!fecha) return null; // la web la necesita: muestra solo los últimos 7 días
    const detalle = DetalleWeb.armar(e), deporte = await deporteWeb(e.deporte);
    // Premios (Olimpia…): decenas de nombres de todos los deportes; se conecta solo a quien aparece en el Resultado.
    const nombran = /\bpremios\b/i.test(evento) ? detalle.principal : [evento, ...lineas].join(" | ");
    return { title: conDisciplina(tituloLindo(evento), e.deporte), slug: `${norm(evento).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 150)}-${fecha.slice(0, 4)}`,
      content: detalle.html, deportes: deporte ? [deporte.id] : [],
      meta: { ad_atleta: atletasEn(nombran, await todosLosAtletas()), ad_fecha: fecha, ad_competencia: conDisciplina(DetalleWeb.corto(evento), e.deporte), ad_resultado: detalle.principal } };
  }
  async function crear(ruta, e, cuerpo, status) {
    const { datos } = await api(`${ruta}?context=edit`, { metodo: "POST", cuerpo: { ...conEdicion(conMarca(cuerpo, e.id), e), status } });
    // si otra persona lo creó en el mismo momento, WordPress le agrega "-2" a la dirección: queda el primero
    if (status === "publish" && datos.slug && datos.slug !== cuerpo.slug && /-\d$/.test(datos.slug) && datos.slug.replace(/-\d$/, "") === cuerpo.slug) {
      const { datos: otro } = await api(`${ruta}?slug=${cuerpo.slug}&status=publish&context=edit&_fields=id,status`);
      if (otro[0]) { await api(`${ruta}/${datos.id}`, { metodo: "DELETE" }); return { id: otro[0].id, status: "publish" }; }
    }
    return datos;
  }
  // lo que ya está: se actualiza solo si nadie lo tocó a mano y cambió algo. Devuelve true si guardó.
  // "Editar" del panel manda aunque lo hayan retocado en la web: una vez por cada edición (queda anotada en el texto, invisible),
  // y solo en lo que se editó (nombre y lugar, fechas, deporte). El resto de lo escrito a mano no se toca.
  const EDICION = /\s*<!-- ad-edit (\w+) -->\s*/;
  const huellaEdicion = (e) => e.editado?.campos?.length ? huella(JSON.stringify(["evento", "lugar", "fechas", "deporte"].map((k) => e[k] ?? ""))) : "";
  const conEdicion = (cuerpo, e) => { const ed = huellaEdicion(e); return ed ? { ...cuerpo, content: `${cuerpo.content}\n<!-- ad-edit ${ed} -->` } : cuerpo; };
  async function actualizar(ruta, e, x, cuerpo) {
    const m = marcaDe(x), ed = huellaEdicion(e), crudo = String(x.content?.raw || "");
    if (!m?.intacta) {
      if (!ed || crudo.match(EDICION)?.[1] === ed) return false;
      const c = e.editado.campos, va = {}, meta = {};
      if (c.includes("evento") || c.includes("lugar")) { va.title = cuerpo.title; meta.ad_lugar = cuerpo.meta.ad_lugar; }
      if (c.includes("fechas")) Object.assign(meta, { ad_inicio: cuerpo.meta.ad_inicio, ad_fin: cuerpo.meta.ad_fin });
      if (c.includes("deporte") && cuerpo.deportes.length) va.deportes = cuerpo.deportes;
      await api(`${ruta}/${x.id}`, { metodo: "POST", cuerpo: { ...va, meta, content: `${crudo.replace(EDICION, "\n")}\n<!-- ad-edit ${ed} -->` } });
      return true;
    }
    if (firma(cuerpo.title, cuerpo.content, cuerpo.meta) === m.firma && (!ed || crudo.match(EDICION)?.[1] === ed)) return false;
    const { slug, ...resto } = cuerpo; // la dirección no cambia: puede estar compartida
    resto.meta = { ...resto.meta, ad_atleta: [...new Set([...(x.meta?.ad_atleta || []).map(Number).filter(Boolean), ...resto.meta.ad_atleta])] };
    const va = conEdicion(conMarca(resto, e.id), e);
    await api(`${ruta}/${x.id}`, { metodo: "POST", cuerpo: va });
    return true;
  }
  // recién editado en el panel: cambia ya el de la web, sin esperar a la pasada. "antes" = el evento como estaba (la fecha pudo cambiar)
  async function cambiar(antes, e) {
    const w = enWeb(antes) || enWeb(e); if (!w?.id) return "despues"; // todavía no se sabe cuál es: lo resuelve la pasada
    await apoyo();
    const ruta = SECCIONES.agenda.ruta, { datos: x } = await api(`${ruta}/${w.id}?context=edit&_fields=id,title,slug,status,meta,deportes,content`);
    if (!["publish", "draft"].includes(x.status)) return "fuera";
    const cambio = await actualizar(ruta, e, x, await cuerpoAgenda(e));
    ponerMapa({ [claveAuto(e)]: { ...w, status: x.status } });
    return x.status !== "publish" ? "fuera" : cambio ? "cambiado" : !marcaDe(x)?.intacta && !e.editado ? "mano" : "igual";
  }
  // eventos de la web que siguen con el lugar repetido en el título (cargados a mano, retocados o ya terminados)
  async function sacarLugarRepetido(ruta, x) {
    const titulo = llano(x.title?.raw), lugar = llano(x.meta?.ad_lugar); if (!lugar) return false;
    const s = separarLugar({ evento: titulo, lugar }); if (s.evento === titulo || s.evento.length < 4) return false;
    const m = marcaDe(x), va = { title: s.evento };
    if (m?.intacta) va.content = conMarca({ title: s.evento, content: String(x.content.raw).replace(MARCA, "\n").trimEnd(), meta: x.meta }, m.id).content;
    await api(`${ruta}/${x.id}`, { metodo: "POST", cuerpo: va }); return true;
  }

  // ---- Agenda completa ----
  async function pasarAgenda(eventos) {
    const ruta = SECCIONES.agenda.ruta, campos = "context=edit&_fields=id,title,slug,status,meta,deportes,content", hoy = hoyAR();
    const vivos = await todo(`${ruta}?status=publish,draft,pending,future&${campos}`);
    mirarTV(vivos);
    const papelera = await todo(`${ruta}?status=trash&${campos}`).catch(() => []);
    const lista = eventos.filter((e) => { const [ini, fin] = fechasDoc(e.fechas || ""); return ini && (fin || ini) >= hoy; });
    const usados = new Set(), tocados = new Set(), mapa = {}, cuenta = { nuevos: 0, cambiados: 0, sacados: 0, borradores: 0 }, fallas = [];
    const repetidoId = (id) => lista.filter((e) => e.id === id).length > 1;
    const buscar = (donde, e, ini) => {
      const ev = norm(e.evento || e.titulo), libre = donde.filter((x) => !usados.has(x.id));
      const s = separarLugar(e), corto = [norm(s.evento), norm(conDisciplina(s.evento, e.deporte))];
      // "Mundial" o "SVNS 2 Femenino" a secas hay varios: por el nombre corto, solo si coinciden también el deporte y el lugar
      const panel = (n) => norm(typeof nombreDeporte === "function" ? nombreDeporte(n) : n), dep = disciplinaCiclismo(e.deporte) !== null ? "ciclismo" : panel(e.deporte);
      const deX = (x) => (x.deportes || []).map((id) => est.deportes.find((d) => d.id === id)?.name).filter(Boolean);
      const mismoDep = (x) => { const d = deX(x); return !d.length || !dep || d.some((n) => panel(n) === dep || norm(n) === ALIAS_DEPORTE[norm(e.deporte)]); };
      const porNombre = (x) => { const t = norm(llano(x.title?.raw)); return mismoDep(x) && ((s.lugar && norm(s.evento) !== ev && [ev, norm(conDisciplina(ev, e.deporte))].includes(t)) || (corto.includes(t) && norm(llano(x.meta?.ad_lugar)) === norm(s.lugar)) || (!s.lugar && [ev, norm(conDisciplina(ev, e.deporte))].includes(t))); };
      const cerca = (x) => !x.meta?.ad_inicio || dias(x.meta.ad_inicio, ini) <= 20;
      const esEl = (x) => (e.la28 && marcaDe(x)?.id === e.la28.id) || String(x.slug || "").replace(/__trashed.*$/, "").replace(/-\d$/, "") === `${ev.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120)}-${ini}`
        || (cerca(x) && (porNombre(x) || marcaDe(x)?.id === e.id)) || (marcaDe(x)?.id === e.id && !repetidoId(e.id));
      return libre.filter(esEl).sort((p, q) => dias(p.meta?.ad_inicio || ini, ini) - dias(q.meta?.ad_inicio || ini, ini))[0];
    };
    const pares = lista.map((e) => { const ini = inicioDe(e), x = buscar(vivos, e, ini); if (x) usados.add(x.id); return { e, ini, x }; });
    for (const par of pares) {
      const { e, ini } = par;
      try {
        if (e.eliminado) { // lo eliminaron del panel: se saca de la web lo que había pasado el panel
          if (par.x?.status === "publish" && marcaDe(par.x)) { await sacarPost(ruta, par.x); cuenta.sacados++; }
          continue;
        }
        if (!par.x) { // lo mandaron a la papelera: no vuelve solo
          const t = buscar(papelera, e, ini); if (t) { usados.add(t.id); mapa[claveAuto(e)] = { s: "agenda", id: 0, status: "trash" }; continue; }
        }
        const cuerpo = await cuerpoAgenda(e);
        if (!par.x) { // mismo deporte y mismas fechas, y no es de otro evento del Doc: le cambiaron el nombre
          const x = cuerpo.deportes[0] && vivos.find((v) => !usados.has(v.id) && (v.deportes || []).includes(cuerpo.deportes[0]) && v.meta?.ad_inicio === ini && (v.meta?.ad_fin || "") === cuerpo.meta.ad_fin
            && (!disciplinaCiclismo(e.deporte) || norm(v.title?.raw).includes(norm(disciplinaCiclismo(e.deporte))))); // Ciclismo junta varias disciplinas
          if (x) { usados.add(x.id); par.x = x; }
        }
        if (par.x) {
          if (par.x.status === "publish" && await actualizar(ruta, e, par.x, cuerpo)) { cuenta.cambiados++; tocados.add(par.x.id); }
          if (par.x.status !== "publish" && !String(par.x.content?.raw).includes(SACADO)) cuenta.borradores++;
          mapa[claveAuto(e)] = { s: "agenda", id: par.x.id, status: par.x.status, sacado: String(par.x.content?.raw).includes(SACADO) };
        } else {
          const d = await crear(ruta, e, cuerpo, "publish"); cuenta.nuevos++; mapa[claveAuto(e)] = { s: "agenda", id: d.id, status: d.status };
        }
      } catch (err) { fallas.push(err.message); if (fallas.length >= 3) break; }
    }
    if (!fallas.length) for (const x of vivos) if (x.status === "publish" && !tocados.has(x.id))
      try { if (await sacarLugarRepetido(ruta, x)) cuenta.cambiados++; } catch (err) { fallas.push(err.message); break; }
    ponerMapa(mapa, !fallas.length);
    return { ...cuenta, fallas };
  }

  // ---- un resultado ---- clic = lo acaban de marcar como Publicado (o tocaron el botón); si no, es la pasada automática
  async function pasarResultado(e, clic) {
    const ruta = SECCIONES.resultados.ruta, cuerpo = await cuerpoResultado(e, clic);
    if (!cuerpo) return { hecho: "sinfecha" };
    if (!clic && dias(cuerpo.meta.ad_fecha, hoyAR()) > 7) return { hecho: "viejo" };
    const ev = (e.evento || e.titulo || "").trim();
    const x = await resultadoRepetido(ruta, ev, cuerpo.slug, cuerpo.meta.ad_fecha, cuerpo.deportes[0] || 0, cuerpo.meta.ad_competencia);
    let hecho, id, status;
    if (x) {
      const cambio = (x.status === "publish" || clic) && await actualizar(ruta, e, x, cuerpo);
      if (clic && x.status !== "publish") { await volverPost(ruta, x.id); x.status = "publish"; hecho = "publicado"; } else hecho = cambio ? "actualizado" : "estaba";
      id = x.id; status = x.status;
    } else {
      // sin una frase principal o sin detalle no se publica a ciegas: queda en borrador para mirarlo
      status = cuerpo.meta.ad_resultado && cuerpo.content ? "publish" : "draft";
      id = (await crear(ruta, e, cuerpo, status)).id; hecho = status === "publish" ? "nuevo" : "revisar";
    }
    ponerMapa({ [claveAuto(e)]: { s: "resultados", id, status } });
    return { hecho, id, status, viejo: dias(cuerpo.meta.ad_fecha, hoyAR()) > 7 };
  }

  // ---- sacar / volver a poner ---- sacar = pasa a borrador con una marca, así no vuelve a subir solo
  async function sacarPost(ruta, x) {
    await api(`${ruta}/${x.id}`, { metodo: "POST", cuerpo: { status: "draft", content: String(x.content?.raw || "").replace(SACADO, "").trimEnd() + SACADO } });
  }
  async function volverPost(ruta, id) {
    const { datos: x } = await api(`${ruta}/${id}?context=edit&_fields=id,content`);
    await api(`${ruta}/${id}`, { metodo: "POST", cuerpo: { status: "publish", content: String(x.content?.raw || "").replace(SACADO, "") } });
  }
  async function sacar(e) {
    const w = enWeb(e); if (!w?.id) return false;
    const ruta = SECCIONES[w.s].ruta, { datos: x } = await api(`${ruta}/${w.id}?context=edit&_fields=id,status,content`);
    if (x.status === "publish") await sacarPost(ruta, x);
    ponerMapa({ [claveAuto(e)]: { ...w, status: "draft", sacado: true } }); return true;
  }
  async function poner(e) { // botón "Poner en la web"
    await apoyo();
    const w = enWeb(e);
    if (w?.id) { await volverPost(SECCIONES[w.s].ruta, w.id); ponerMapa({ [claveAuto(e)]: { ...w, status: "publish", sacado: false } }); return { hecho: "publicado", id: w.id }; }
    if (e.seccion !== "agenda") return pasarResultado(e, true);
    if (!inicioDe(e)) throw new Error("el evento no tiene fecha");
    const d = await crear(SECCIONES.agenda.ruta, e, await cuerpoAgenda(e), "publish");
    ponerMapa({ [claveAuto(e)]: { s: "agenda", id: d.id, status: d.status } }); return { hecho: "nuevo", id: d.id };
  }

  // ---- la pasada ---- corre al abrir el panel y cuando cambia algo; si no cambió nada, una vez por hora
  let pasando = false;
  async function pasada({ agenda, resultados }) {
    if (!conexion() || pasando) return null;
    const clave = huella(JSON.stringify(["v193", agenda.map((e) => [claveAuto(e), e.version, e.fechas, Boolean(e.eliminado), e.la28?.cartel, e.la28?.detalle]), resultados.map((e) => [e.id, e.version])]));
    let antes = {}; try { antes = JSON.parse(localStorage.getItem("ad-autoweb-pasada")) || {}; } catch { /* primera vez */ }
    if (antes.clave === clave && Date.now() - antes.ts < 36e5) return null;
    pasando = true;
    const anotar = (c) => { try { localStorage.setItem("ad-autoweb-pasada", JSON.stringify({ clave: c, ts: Date.now() })); } catch { /* nada */ } };
    const correr = async () => {
      anotar(clave); // si falla, no insiste hasta la hora o hasta que cambie algo
      await apoyo(); est.atletas = null; // perfiles nuevos: que también se conecten
      const r = await pasarAgenda(agenda);
      r.resultados = 0; r.revisar = 0;
      const desde = Date.parse(AUTO_DESDE);
      for (const e of resultados.filter((x) => x.marcadoEn && Date.parse(x.marcadoEn) >= desde)) {
        const w = enWeb(e); if (w && w.status !== "publish") continue; // sacado o para revisar: decide una persona
        try { const x = await pasarResultado(e, false); if (x.hecho === "nuevo" || x.hecho === "actualizado") r.resultados++; if (x.hecho === "revisar") r.revisar++; } catch (err) { r.fallas.push(err.message); }
      }
      return r;
    };
    try { return navigator.locks ? await navigator.locks.request("ad-autoweb", { ifAvailable: true }, (l) => l ? correr() : null) : await correr(); }
    finally { pasando = false; }
  }
  // borradores de Agenda que ya estaban de antes (pasados con el botón viejo): se publican todos juntos si lo piden
  async function publicarBorradores() {
    const m = leerMapa(); let n = 0;
    for (const [k, w] of Object.entries(m)) if (w.s === "agenda" && w.id && w.status !== "publish" && w.status !== "trash" && !w.sacado) { await volverPost(SECCIONES.agenda.ruta, w.id); m[k].status = "publish"; n++; }
    ponerMapa(m); return n;
  }
  const resumenAgenda = () => { const v = Object.values(leerMapa()).filter((w) => w.s === "agenda");
    return { publicados: v.filter((w) => w.status === "publish").length, borradores: v.filter((w) => w.id && w.status !== "publish" && w.status !== "trash" && !w.sacado).length }; };

  // ---------- resultado → nota (v155) ----------
  // Al tocar "Convertir en nota" queda un borrador en Web → Notas. Si Claude ya la escribió (data/notas-web.json) sale esa;
  // si no, sale una versión simple armada con los renglones del Doc y se le pide a Claude ([NOTA] en la base; escribe 11:37 y 23:37).
  const LIMPIOS = new Set(["P", "H2", "UL", "LI", "STRONG", "B", "EM", "I", "BLOCKQUOTE", "BR"]);
  function limpiarHTML(html) { // solo texto con formato: nada de scripts, estilos ni atributos
    const d = new DOMParser().parseFromString(String(html || ""), "text/html").body;
    const pasar = (n) => [...n.childNodes].map((x) => x.nodeType === 3 ? esc(x.data) : x.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(x.tagName) ? ""
      : !LIMPIOS.has(x.tagName) ? pasar(x) : x.tagName === "BR" ? "<br>" : `<${x.tagName.toLowerCase()}>${pasar(x)}</${x.tagName.toLowerCase()}>`).join("");
    return pasar(d);
  }
  const notasClaude = async () => { try { return (await (await fetch(DATA + "notas-web.json?t=" + Date.now(), { cache: "no-store" })).json()).notas || []; } catch { return []; } };
  function notaRapida(e, titulo) {
    const bl = (e.bloques || []).filter((b) => b.tipo === "texto" || b.tipo === "sub")
      .map((b) => ({ sub: b.tipo === "sub", t: (b.partes || []).filter((x) => !x.href).map((x) => x.t).join("").replace(/\(\s*\)/g, "").replace(/\s+/g, " ").trim() })).filter((b) => b.t && !/^(ref panel|transmisi[oó]n)/i.test(b.t));
    const out = []; let lista = [];
    const cerrar = () => { if (lista.length > 2) out.push(`<ul>${lista.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`); else lista.forEach((t) => out.push(`<p>${esc(t)}</p>`)); lista = []; };
    for (const b of bl) { if (!b.sub && b.t.length < 90 && /^[^.:]{2,40}: \S/.test(b.t)) { lista.push(b.t); continue; } cerrar(); out.push(b.sub ? `<h2>${esc(b.t)}</h2>` : `<p>${esc(/[.!?]$/.test(b.t) ? b.t : b.t + ".")}</p>`); }
    cerrar();
    return { titulo, bajada: bl.find((b) => !b.sub && b.t.length > 40)?.t.slice(0, 220) || "", cuerpo: out.join("") };
  }
  async function notaDesdeDoc(e, { titulo, postAnterior } = {}) {
    if (!conexion()) throw new Error("Primero conectá tu usuario en el menú Web.");
    await apoyo();
    if (postAnterior) { // ya se convirtió: se abre la misma, no se crea otra
      const ya = await api(`posts/${postAnterior}?context=edit&_fields=id,status`).then((r) => r.datos).catch(() => null);
      if (ya && ya.status !== "trash") return { id: ya.id, status: ya.status, repetida: true };
    }
    const cat = est.cat.notas?.id; if (!cat) throw new Error("no encontré la sección Notas en la web");
    const deClaude = (await notasClaude()).find((n) => n.evento_id === e.id);
    const n = deClaude || notaRapida(e, titulo || e.evento || e.titulo);
    const cuerpo = limpiarHTML(n.cuerpo), deporte = await deporteWeb(e.deporte);
    const txt = " " + norm(new DOMParser().parseFromString([n.titulo, n.bajada, cuerpo.replace(/</g, " <")].join(" "), "text/html").body.textContent).replace(/[^\p{L}\d]+/gu, " ") + " ";
    const atletas = (await todosLosAtletas()).filter((a) => { const x = norm(a.title.raw).replace(/[^\p{L}\d]+/gu, " ").trim(); return x.includes(" ") && txt.includes(` ${x} `); }).map((a) => a.id);
    const { datos } = await api("posts?context=edit", { metodo: "POST", cuerpo: { title: n.titulo, excerpt: n.bajada, content: cuerpo, status: "draft", categories: [cat], deportes: deporte ? [deporte.id] : [], meta: { ad_atleta: atletas } } });
    return { id: datos.id, status: "draft", atletas: atletas.length, claude: Boolean(deClaude) };
  }
  function abrirNota(id, status = "draft") { irA("notas"); est.estado = status === "publish" ? "publish" : "draft"; est.abrirId = id; }
  // dentro del borrador: ofrece la versión de Claude y muestra lo que hay que revisar antes de publicar
  async function cajaClaude(it, form) {
    const pedido = (window.pedidosNota?.() || []).find((p) => p.post === it.id);
    const n = (await notasClaude()).find((x) => x.post === it.id || (pedido && x.evento_id === pedido.evento_id));
    if (!form.isConnected || (!n && !pedido)) return;
    const c = document.createElement("div"); c.className = "w-recuperado w-claude";
    if (!n) { if (it.status === "publish") return; c.textContent = "Claude está por escribir una versión mejor de esta nota: aparece acá después de las 11:37 o de las 23:37."; form.prepend(c); return; }
    const plano = (h) => norm(new DOMParser().parseFromString(h || "", "text/html").body.textContent);
    const igual = norm(it.title?.raw) === norm(n.titulo) || plano(it.content?.raw).includes(plano(n.cuerpo).slice(0, 80)); // ya es la de Claude
    if (igual && !n.revisar?.length) return;
    if (it.status === "publish") return;
    c.innerHTML = `<div><b>${igual ? "Antes de publicar, revisá" : "Claude ya escribió esta nota"}</b>${n.revisar?.length ? `<ul>${n.revisar.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}</div>${igual ? "" : `<button type="button">Usar esta versión</button>`}`;
    const b = c.querySelector("button");
    if (b) b.onclick = () => {
      if (form.dataset.tocado && !confirm("Reemplaza el título, la bajada y el texto que tenés ahora. ¿Seguimos?")) return;
      form.elements.titulo.value = n.titulo; form.elements.bajada.value = n.bajada || "";
      form.querySelector(".w-editor").innerHTML = limpiarHTML(n.cuerpo);
      form.dispatchEvent(new Event("input", { bubbles: true }));
      b.remove(); c.querySelector("b").textContent = "Lista: agregale la foto, revisá y guardá";
    };
    form.prepend(c);
  }

  // Al volver de un "A la web": mostrar los borradores de esa sección.
  function irABorradores(seccion, status, id) { irA(seccion); if (id) est.abrirId = id; est.estado = status === "publish" ? "publish" : "draft"; }

  window.Web = { dibujar, irA, irABorradores, pasada, cambiar, poner, sacar, enWeb, pasarResultado: async (e) => { await apoyo(); return pasarResultado(e, true); }, publicarBorradores, resumenAgenda, canalesTV, ordenarTV, disciplinaCiclismo, notaDesdeDoc, abrirNota, fechasDoc, conectado: () => Boolean(conexion()), secciones: Object.fromEntries(Object.entries(SECCIONES).map(([k, s]) => [k, s.nombre])), actual: () => est.seccion };
})();
