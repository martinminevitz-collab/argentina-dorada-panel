// Panel Argentina Dorada
// - Resultados y Agenda: salen del Doc "Resultados desde Claude" (data/doc-resultados.json).
// - Radar del bot: noticias sueltas que junta el bot (data/hallazgos/...).
// "Publicado" se guarda en este dispositivo. Cuando se sume la base compartida, se sincroniza con todos.

// publicado: los datos están en data/ al lado del panel. Abierto desde la compu (VS Code / Live Server, .../panel/index.html): están en ../data/
const DATA = /\/panel\/(index\.html)?$/.test(location.pathname) ? "../data/" : "data/";
const $ = (s) => document.querySelector(s);
const ETIQUETAS = {
  publicable: "Publicable", en_curso: "En curso", mas_info: "Falta info", agenda: "Agenda",
};
const estado = {
  tab: (() => { try { const u = JSON.parse(localStorage.getItem("ad-ultima-tab") || "null"); // el panel abre en Hoy; si lo usaste hace menos de 30 minutos (o el navegador recargó la pestaña), sigue donde estabas
    return u && Date.now() - u.ts < 30 * 60e3 && !String(u.tab).startsWith("m:") ? u.tab : "hoy"; } catch { return "hoy"; } })(), eventos: [], noticias: [], doc: null, corrida: {},
  filtroEstado: "", filtroTipo: "", abiertos: new Set(), publicados: leerPublicados(),
};

// ---------- guardado local ----------
// Sin base compartida: en este dispositivo. Con base: en Supabase (lo ven todos). Ver base.js
function leerPublicados() {
  try {
    const d = JSON.parse(localStorage.getItem("ad-publicados") || "{}");
    // formato viejo {id: version} -> {id: {v}}
    for (const k in d) if (typeof d[k] === "string") d[k] = { v: d[k] };
    return d;
  } catch { return {}; }
}
function guardarPublicados() {
  if (window.Base?.activa()) return;
  try { localStorage.setItem("ad-publicados", JSON.stringify(estado.publicados)); } catch {}
}
// publicado = lo marcó alguien, o está en gris en el Doc
function estaPublicado(e) { return e.partes ? e.partes.every(estaPublicado) : e.publicado_en_doc || e.id in estado.publicados; }
function tieneNovedades(e) { return e.partes ? e.partes.some(tieneNovedades) : e.id in estado.publicados && estado.publicados[e.id].v !== e.version; }

// Un evento cargado a mano que junta 2 torneos (ej. una deportista en dos competencias, para un solo posteo):
// el agente lo separa en un bloque por torneo con el mismo "Ref panel". El panel los vuelve a mostrar juntos.
function unirPorRef(eventos) {
  const grupos = new Map();
  for (const e of eventos) {
    const r = (e.refs_panel || [])[0];
    const k = r && e.seccion !== "agenda" ? `${r}|${sinTildes(e.deporte || "")}` : null;
    if (k && grupos.has(k)) grupos.get(k).push(e); else if (k) grupos.set(k, [e]);
  }
  const unidos = new Map();
  for (const lista of grupos.values()) {
    if (lista.length < 2) continue;
    const ev = lista.map((e) => e.evento || e.titulo);
    let pre = ev[0]; for (const x of ev) while (!x.startsWith(pre)) pre = pre.slice(0, -1);
    pre = pre.includes(": ") ? pre.slice(0, pre.lastIndexOf(": ") + 2) : "";
    const evento = pre + ev.map((x) => x.slice(pre.length)).join(" Y ");
    const orden = ["en_curso", "falta_info", "publicable"];
    const bloques = lista.flatMap((e, i) => [...(i ? [{ tipo: "espacio" }] : []), { tipo: "sub", partes: [{ t: (e.evento || e.titulo).slice(pre.length), b: true }] }, ...e.bloques]);
    const u = { ...lista[0], evento, titulo: `${lista[0].deporte} - ${evento}`, bloques, partes: lista,
      etiqueta: lista.map((e) => e.etiqueta).sort((a, b) => orden.indexOf(a) - orden.indexOf(b))[0],
      refs_panel: [...new Set(lista.flatMap((e) => e.refs_panel || []))], fechas: lista.map((e) => e.fechas).filter(Boolean).join(" y ") || null,
      publicado_en_doc: lista.every((e) => e.publicado_en_doc), ya_publicado: lista.every((e) => e.ya_publicado) };
    unidos.set(lista[0], u); lista.slice(1).forEach((e) => unidos.set(e, null));
  }
  return eventos.map((e) => (unidos.has(e) ? unidos.get(e) : e)).filter(Boolean);
}

// ---------- carga ----------
async function bajarJSON(ruta) {
  const r = await fetch(DATA + ruta + "?t=" + Date.now(), { cache: "no-store" });
  if (!r.ok) throw new Error(ruta + " → " + r.status);
  return r.json();
}

// ⚠️ aviso arriba si el Doc no se está leyendo o el agente dejó de actualizarlo (así no pasa de nuevo 3 días sin que nadie se entere)
function alertaDoc(doc, corrida) {
  const horas = (t) => (Date.now() - t) / 36e5;
  const avisos = [];
  if (!doc || !(doc.eventos || []).length) avisos.push("el panel está leyendo 0 eventos del Doc (puede que el Doc haya cambiado de formato)");
  // "leido" solo cambia cuando cambia el Doc: la última vez que CORRIÓ el lector está en ultima-corrida.json → doc.cuando
  const leido = corrida?.doc?.cuando ? new Date(corrida.doc.cuando).getTime() : 0;
  if (leido && horas(leido) > 3) avisos.push(`el bot que lee el Doc no corre desde hace ${Math.round(horas(leido))} h`);
  const m = String(doc?.actualizado_doc || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/);
  if (m) { const t = new Date(+m[3], m[2] - 1, +m[1], +m[4], +m[5]).getTime(); if (horas(t) > 16) avisos.push(`el agente no actualiza el Doc desde hace ${Math.round(horas(t))} h (debería hacerlo 11 y 23 hs)`); }
  let caja = document.getElementById("alerta-doc");
  if (!avisos.length) { caja?.remove(); return; }
  if (!caja) { caja = document.createElement("div"); caja.id = "alerta-doc"; document.getElementById("lista")?.before(caja); }
  caja.innerHTML = `⚠️ <b>Ojo:</b> ${avisos.join(" · ")}. Avisale a Martín (o abrí un chat del proyecto y pedí que lo revise).`;
}

async function cargar() {
  $("#recargar").classList.add("girando");
  try {
    const [doc, corrida, indice, medalleros, manuales, agregados, ba, archivo, insta, modeloAcred, clasif, marcasBot, diasBot, refsPanel] = await Promise.all([
      bajarJSON("doc-resultados.json").catch(() => null),
      bajarJSON("ultima-corrida.json").catch(() => ({})),
      bajarJSON("indice.json").catch(() => ({ dias: [] })),
      bajarJSON("medalleros.json").catch(() => ({})),
      bajarJSON("eventos-manuales.json").catch(() => ({ pendientes: [] })),
      bajarJSON("agregados.json").catch(() => ({ pendientes: [] })),
      bajarJSON("eventos-ba.json").catch(() => ({ eventos: [], lugares: [] })),
      bajarJSON("doc-archivo.json").catch(() => ({ eventos: {} })),
      bajarJSON("instagram.json").catch(() => ({ cuentas: {} })),
      bajarJSON("acreditacion.json").catch(() => ({})),
      bajarJSON("clasificados.json").catch(() => ({})),
      bajarJSON("marcas-cercanas.json").catch(() => ({})),
      bajarJSON("dias.json").catch(() => ({})),
      bajarJSON("refs-panel.json").catch(() => ({})),
    ]);
    estado.archivo = Object.values(archivo.eventos || {});
    estado.refsVistos = refsPanel?.refs || {};
    estado.modeloAcred = modeloAcred;
    estado.clasifBot = clasif || {};
    estado.marcasBot = marcasBot || {};
    estado.diasBot = diasBot || {};
    estado.instagram = Object.entries(insta.cuentas || {}).sort((a, b) => b[0].length - a[0].length);
    estado.homonimos = Object.entries(insta.homonimos || {}).sort((a, b) => b[0].length - a[0].length);
    estado.federaciones = insta.federaciones || {};
    estado.agregadosBot = [...(agregados.pendientes || []), ...(agregados.noticias || []), ...(agregados.ediciones || [])];
    estado.edicionesBot = agregados.ediciones || [];
    estado.ba = ba;
    estado.manualesBot = manuales.pendientes || [];
    // multideportivos que suma solo la tarea mensual (data/multideportivos-auto.json): aparecen como cargados a mano
    estado.igStats = await bajarJSON("ig-stats.json").catch(() => null);
    estado.multiAuto = (await bajarJSON("multideportivos-auto.json").catch(() => ({}))).pendientes || [];
    estado.tracker = await bajarJSON("tracker-la28.json").catch(() => null); // "Camino a LA 2028": lo mismo que lee la web
    estado.circuitos = (await bajarJSON("circuitos.json").catch(() => ({}))).circuitos || []; // circuitos para vigilar (ej. bodyboard): no suben a la web
    estado.medalleros = medalleros;
    estado.doc = doc; estado.corrida = corrida;
    estado.docEventos = unirPorRef(doc?.eventos || []);
    alertaDoc(doc, corrida);
    combinar();
    const listas = await Promise.all(indice.dias.slice(0, 7).map((d) => bajarJSON(d.archivo).catch(() => [])));
    estado.noticias = listas.flat();
  } finally {
    $("#recargar").classList.remove("girando");
  }
  // la 1ª vez espera a la base (publicados, a mano, datos agregados; máx. 3 s): si no, se veía 1 segundo lo viejo de los archivos y "saltaba"
  if (!estado.listo) { await Promise.race([baseLista, new Promise((r) => setTimeout(r, 3000))]); estado.listo = true; }
  mostrarEstado(); llenarDeportes(); dibujar(); irAlEvento(); programarPasada();
}

function haceCuanto(iso) {
  if (!iso) return "";
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ayer" : `hace ${d} días`;
}

function mostrarEstado() {
  const r = estado.corrida.resultados;
  const partes = [];
  if (estado.doc) partes.push(`<span class="ok">●</span> <b>Doc</b> actualizado ${escapar(estado.doc.actualizado_doc || "")}`);
  else partes.push(`<span class="mal">●</span> Todavía no se leyó el Doc`);
  if (r) partes.push(`<span class="ok">●</span> <b>Bot</b> corrió ${haceCuanto(r.cuando)} · ${r.nuevos} noticias nuevas`);
  $("#estado").innerHTML = partes.join("<br>");
}

// palabras de deportes que a veces llegan sin tilde: se muestran con tilde (respetando mayúsculas)
const CON_TILDE = { basquet: "básquet", basquetbol: "básquetbol", equitacion: "equitación", acrobatica: "acrobática", aerobica: "aeróbica",
  artistica: "artística", ritmica: "rítmica", futbol: "fútbol", voley: "vóley", voleibol: "vóleibol", beisbol: "béisbol", softbol: "sóftbol",
  esqui: "esquí", natacion: "natación", triatlon: "triatlón", duatlon: "duatlón", pentatlon: "pentatlón", decatlon: "decatlón", heptatlon: "heptatlón",
  maraton: "maratón", patin: "patín", badminton: "bádminton", paralimpico: "paralímpico", paralimpicos: "paralímpicos", olimpico: "olímpico",
  formula: "fórmula", montana: "montaña", trampolin: "trampolín", halterofilia: "halterofilia", sincronizada: "sincronizada", mountain: "mountain",
  beibol: "béisbol", aristica: "artística", linea: "línea", artistico: "artístico", acuatico: "acuático", orientacion: "orientación" }; // + errores de tipeo que aparecieron
function conTilde(d) {
  return String(d).replace(/[A-Za-zÁÉÍÓÚÑáéíóúñ]+/g, (w) => {
    const ok = CON_TILDE[sinTildes(w)];
    if (!ok || (w.toLowerCase() === ok)) return w;
    return w === w.toUpperCase() ? ok.toUpperCase() : w[0] === w[0].toUpperCase() ? ok[0].toUpperCase() + ok.slice(1) : ok;
  });
}

// nombre único de cada deporte: con tilde, primera letra en mayúscula (siglas quedan) y sinónimos juntos
// títulos que llegan TODO EN MAYÚSCULAS (del Doc) → "Copa del Mundo en Sakai, Japón": se leen mejor en el celu.
// Se respetan siglas (HSBC, SVNS, AMB, BMX, 3x3…): palabras sin vocales, con números raros o de la lista.
const MINUS_TIT = new Set(["de", "del", "la", "las", "el", "los", "en", "y", "e", "o", "a", "al", "vs", "por", "para", "con"]);
function tituloLindo(t) {
  t = String(t || "");
  const letras = t.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, "");
  if (!letras || letras !== letras.toUpperCase()) return t; // ya viene con minúsculas: no se toca
  let i = 0, ant = "";
  return t.replace(/[\p{L}\d]+/gu, (w) => {
    const pos = i++, prev = ant; ant = w.toLowerCase();
    if (ant === "vs") return "vs";
    if (prev === "en" && ["la", "las", "el", "los"].includes(ant)) return ant[0].toUpperCase() + ant.slice(1); // en La Plata, en Los Ángeles
    if (SIGLAS.has(w) || /^[IVX]{2,}$/.test(w) || (w.length > 1 && /[A-ZÁÉÍÓÚÑ]/.test(w) && !/[AEIOUÁÉÍÓÚ]/.test(w)) || /^[A-Z]{2,4}$/.test(w) && ["HSBC", "SVNS", "AMB", "FIFA", "COA", "ODESUR", "WBC", "WBA", "IBF", "WBO"].includes(w)) return w;
    const m = w.toLowerCase();
    if (pos > 0 && MINUS_TIT.has(m)) return m;
    if (/^\d/.test(m)) return m; // 5ta, 2026
    return m[0].toUpperCase() + m.slice(1);
  }).replace(/ en (El|La) (?=\p{Lu}{3})/gu, (x, a) => ` en ${a.toLowerCase()} `); // "en el CENARD", pero "en El Cairo"
}
const SIGLAS = new Set(["BMX", "MMA", "ATP", "WTA", "HYROX", "3X3", "F1", "UCI", "FIBA", "II", "III", "OCR", "UFC", "FEI", "IBU", "UGF", "IESF", "WFADS", "IPSF", "FIE", "FIH", "ITF", "ILCA", "PSA", "FIS", "ISA", "FESA", "FIP", "STU", "WALA", "CEC", "CENARD", "CMAS"]);
const SINONIMO = { "flag football": "flag fútbol", "basquetbol": "básquet", "basquet 3x3": "básquet 3x3", "voleibol": "vóley", "voley playa": "beach vóley",
  "futbol de playa": "fútbol playa", "softball": "sóftbol", "baseball": "béisbol", "equitacion": "equitación",
  "gimnasia en trampolin": "gimnasia trampolín", "orientatlon": "orientación", "rugby y rugby 7s": "rugby",
  "rugby seven": "rugby 7s", "rugby sevens": "rugby 7s", "rugby 7": "rugby 7s", "seven": "rugby 7s", "sevens": "rugby 7s", "skatebording": "skate", "skateboarding": "skate",
  // repetidos que aparecían dos veces (09/12): el general "Gimnasia" pasa a Gimnasia artística (la más común)
  "gimnasia": "gimnasia artística", "gimnasia aristica": "gimnasia artística", "gimnasia artistica": "gimnasia artística", "gimnasia ritmica": "gimnasia rítmica",
  "rugby 7's": "rugby 7s", "rugby7": "rugby 7s", "rugby 7 s": "rugby 7s", "seven de rugby": "rugby 7s",
  "hockey sobre cesped": "hockey", "natacion adaptada": "para natación", "esqui alpino": "esquí alpino", "esqui cross country": "esquí cross country", "softbol": "sóftbol",
  "flag futbol": "flag fútbol", "futbol de talla baja": "fútbol talla baja", "futbol talla baja": "fútbol talla baja", "ecuestre": "equitación", "para ecuestre": "para equitación",
  "beach volley": "beach vóley", "voley de playa": "beach vóley", "basquet 3 x 3": "básquet 3x3",
  // repetidos en la web (13/12)
  "pentatlon": "pentatlón moderno", "pentatlon moderno": "pentatlón moderno", "yachting": "vela", "hockey 5": "hockey 5s", "hockey5": "hockey 5s", "hockey 5's": "hockey 5s", "hockey5s": "hockey 5s" };
function nombreDeporte(d) {
  let t = conTilde(String(d || "").trim().replace(/\s+/g, " ")).toLowerCase();
  t = SINONIMO[sinTildes(t)] || t;
  return t.split(" ").map((w, i) => SIGLAS.has(w.toUpperCase()) ? w.toUpperCase() : i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w).join(" ");
}
// lista para elegir al cargar (sin repetidos)
// deportes olímpicos, paralímpicos y panamericanos: están siempre para elegir aunque todavía no haya eventos
const DEPORTES_BASE = ["Atletismo", "Bádminton", "Básquet", "Básquet 3x3", "Béisbol", "Sóftbol", "Boxeo", "Breaking", "Canotaje", "Canotaje slalom",
  "Ciclismo de ruta", "Ciclismo de pista", "Ciclismo BMX", "BMX freestyle", "Mountain bike", "Clavados", "Equitación", "Escalada", "Esgrima", "Flag fútbol",
  "Fútbol", "Futsal", "Golf", "Gimnasia artística", "Gimnasia rítmica", "Gimnasia trampolín", "Gimnasia aeróbica", "Gimnasia acrobática", "Handball",
  "Beach handball", "Hockey", "Hockey sobre patines", "Judo", "Karate", "Lucha", "Natación", "Natación artística", "Aguas abiertas", "Waterpolo",
  "Pentatlón moderno", "Levantamiento de pesas", "Remo", "Rugby", "Rugby 7s", "Skate", "Surf", "Taekwondo", "Tenis", "Tenis de mesa", "Tiro",
  "Tiro con arco", "Triatlón", "Vela", "Vóley", "Beach vóley", "Squash", "Pádel", "Pelota", "Patín artístico", "Patín carrera", "Bowling", "Racquetball",
  "Esquí alpino", "Esquí cross country", "Snowboard", "Biatlón", "Patinaje artístico sobre hielo", "Hockey sobre hielo", "Curling",
  "Boccia", "Goalball", "Fútbol para ciegos", "Básquet en silla de ruedas", "Tenis adaptado", "Tenis de mesa adaptado", "Natación adaptada",
  "Atletismo adaptado", "Para powerlifting", "Rugby en silla de ruedas", "Vóley sentado", "Para ciclismo", "Para triatlón", "Para canotaje", "Para remo"];
function listaDeportes() {
  const m = new Map(); // clave sin tildes ni mayúsculas → un solo nombre (el de la lista base si está)
  for (const d of [...DEPORTES_BASE, ...estado.eventos.map((e) => e.deporte), ...estado.noticias.map((n) => n.deporte)].filter(Boolean).map(nombreDeporte)) { const k = sinTildes(d.toLowerCase()); if (!m.has(k)) m.set(k, d); }
  return [...m.values()].sort((a, b) => a.localeCompare(b, "es"));
}

function llenarDeportes() {
  const sel = $("#deporte"), actual = sel.value;
  const fuente = estado.tab === "radar" || estado.tab === "noticias" ? estado.noticias.map((n) => n.deporte) : estado.eventos.map((e) => e.deporte);
  // "Natación" y "Natacion" son el mismo: una sola opción, con la versión con tilde; el valor es sin tildes
  const porClave = new Map();
  for (const d of [...fuente, ...estado.eventos.map((e) => e.deporte), ...estado.noticias.map((n) => n.deporte)].filter(Boolean)) {
    const n = nombreDeporte(d); porClave.set(sinTildes(n), n);
  }
  // las tarjetas también muestran la versión con tilde
  for (const x of [...estado.eventos, ...estado.noticias]) if (x.deporte) x.deporte = nombreDeporte(x.deporte);
  const deportes = [...porClave].sort((a, b) => a[1].localeCompare(b[1], "es"));
  sel.innerHTML = `<option value="">Todos los deportes</option>` + deportes.map(([k, d]) => `<option value="${escapar(k)}">${escapar(d)}</option>`).join("");
  sel.value = porClave.has(actual) ? actual : "";
}

// ---------- eventos cargados a mano ("+ Crear evento") ----------
// Viven en la base compartida. Si no estás logueado, se ven igual con la copia que guarda el bot.
// Cuando el agente los pasa al Doc (línea "Ref panel: xxxxxxxx"), el del panel desaparece y queda el del Doc.
// deportes que AD no cubre (Martín, 30/11): nunca aparecen, vengan de donde vengan
const NO_CUBRIMOS = /\b(ajedrez|ajedrecista|chess)/i;
function noCubrimos(t) { return NO_CUBRIMOS.test(sinTildes(t || "")); }

function refDe(fila) { return fila.ref || String(fila.id).replace(/-/g, "").slice(0, 8); }

function partesConNegrita(linea) {
  // **negrita** y links (https://...) clickeables
  return linea.split(/\*\*/).flatMap((t, i) => t.split(/(https?:\/\/[^\s)]+)/).map((x, j) => (j % 2 ? { t: x, href: x } : i % 2 ? { t: x, b: true } : { t: x })))
    .filter((p) => p.t);
}

function aEvento(f) {
  const bloques = [];
  if (f.link) bloques.push({ tipo: "link", partes: [{ t: f.link, href: f.link }, { t: " (Fuente)" }] });
  const multi = String(f.detalle || "").startsWith("[MULTIDEPORTIVO]") || !!f.multideportivo;
  for (const linea of String(f.detalle || "").replace(/^\[MULTIDEPORTIVO\]\n?/, "").split("\n")) {
    const l = linea.trim();
    if (!l) { if (bloques.length && bloques.at(-1).tipo !== "espacio") bloques.push({ tipo: "espacio" }); continue; }
    bloques.push({ tipo: /^\*\*[^*]+\*\*:?$/.test(l) ? "sub" : "texto", partes: partesConNegrita(l) });
  }
  const ref = refDe(f);
  return { id: "manual:" + ref, ref, idBase: f.id && f.id.includes("-") ? f.id : null, manual: true,
    titulo: f.titulo, evento: f.titulo, deporte: f.deporte || "", seccion: f.seccion,
    etiqueta: f.seccion === "agenda" ? "agenda" : (f.estado || "en_curso"),
    fechas: [f.fechas, f.lugar].filter(Boolean).join(" · "), bloques, version: huella(JSON.stringify(f)), esMulti: multi };
}

// ---------- torneos del tracker "Camino a LA 2028" en la Agenda ----------
// data/tracker-la28.json → torneos: [deporte, nombre, desde, hasta, detalle, "agenda" si va Argentina, qué da]
// Qué da: no todos clasifican. Cada uno lleva su cartel, en el panel y en la web.
const DA_LA28 = {
  clasifica: ["Clasifica a", "clasifican"], puntos: ["Suma puntos para", "suman"], ranking: ["Suma para el ranking de", "suman"],
  tabla: ["Suma para clasificar a", "suman"], preolimpico: ["Da lugar en el preolímpico de", "suman"], camino: ["En el camino a", ""] };
const MES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function fechasLargas(a, b) { // "5 al 27 de junio de 2027"
  const [ya, ma, da] = a.split("-").map(Number), [yb, mb, db] = b.split("-").map(Number), fin = `${db} de ${MES_LARGO[mb - 1]} de ${yb}`;
  if (a === b) return fin;
  return ya !== yb ? `${da} de ${MES_LARGO[ma - 1]} de ${ya} al ${fin}` : ma !== mb ? `${da} de ${MES_LARGO[ma - 1]} al ${fin}` : `${da} ${db - da === 1 ? "y" : "al"} ${fin}`;
}
function torneosLA28(T = estado.tracker) {
  const dep = new Map((T?.deportes || []).map((d) => [d.id, d.nombre]));
  return (T?.torneos || []).filter((t) => Array.isArray(t) && dep.has(t[0])).map(([d, nombre, desde, hasta, detalle, agenda, da]) => {
    const tipo = DA_LA28[da] ? da : "camino";
    // "Mundial masculino, en Alemania" → lugar "Alemania"
    const lugar = (nombre.match(/^.*\sen\s+(.+)$/)?.[1] || nombre.match(/^(?:Copa|Mundial|Panamericano)[^,]*,\s+(?!sede)([^,]+)$/)?.[1] || nombre.match(/^Campeonato Mundial[^:]*:\s+(.+)$/)?.[1] || "").trim();
    const ya = sinTildes(detalle) === "suma puntos" || sinTildes(detalle).startsWith(sinTildes(DA_LA28[tipo][0]));
    return { deporte: dep.get(d), nombre, desde, hasta, detalle: ya ? "" : detalle, agenda: agenda === "agenda", tipo, lugar,
      id: "la28:" + d + "-" + sinTildes(nombre).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") };
  });
}
const cartelLA28 = (t) => `${DA_LA28[t.tipo][0]} LA 2028`;
// rama y categoría escritas en un título, para no juntar el Mundial femenino con el masculino ni el Sub 20 con la mayor
function ramaDe(txt) {
  const t = sinTildes(txt), f = /\b(femenin[oa]s?|mujeres|damas|leonas|panteras|garra|yaguaretes)\b/.test(t), m = /\b(masculin[oa]s?|varones|caballeros|leones|gladiadores|pumas)\b/.test(t);
  return { rama: f === m ? "" : f ? "f" : "m", cat: t.match(/\bsub[ -]?(\d\d)\b|\bu-?(\d\d)\b/)?.slice(1).find(Boolean) || (/\b(juvenil|junior|cadetes|infantil|master)\b/.test(t) ? "otra" : "") };
}
function mismoTorneo(t, e) {
  if (sinTildes(nombreDeporte(e.deporte)) !== sinTildes(nombreDeporte(t.deporte))) return false;
  const [ini, fin = ini] = window.Web?.fechasDoc?.(e.fechas || "") || []; if (!ini) return false;
  const lejos = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
  if (lejos(ini, t.desde) > 2) return false;
  const a = ramaDe(t.nombre), b = ramaDe(e.evento || e.titulo);
  if ((a.rama && b.rama && a.rama !== b.rama) || a.cat !== b.cat) return false;
  // en la misma fecha puede haber dos torneos del mismo deporte (SVNS en Perth y SVNS 2 en Montevideo): si la sede no coincide o termina otro día, se tienen que llamar parecido
  const pal = (x) => new Set(sinTildes(x).replace(/sao paulo/g, "san pablo").replace(/\bcatar\b/g, "qatar").split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^\d+$/.test(w) && !["del", "las", "los", "san"].includes(w)));
  const q = pal(e.evento || e.titulo), comunes = [...pal(t.nombre)].filter((w) => q.has(w)).length, sede = [...pal(t.lugar || "")];
  if (lejos(fin, t.hasta) <= 2 && (!sede.length || sede.some((w) => q.has(w)))) return true;
  return comunes >= 2;
}
// el evento que ya está (Doc o cargado a mano) manda y solo suma el cartel; si no está y va Argentina, aparece solo en la Agenda
function sumarCaminoLA28(eventos) {
  const hoy = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10), out = eventos.slice();
  // si le cambiaron el nombre en el panel y el Doc ya usa el nuevo, sigue siendo el mismo torneo
  const conEdicion = (t, e) => { const c = estado.edicionesLA28?.[t.id]; return Boolean(c?.evento) && mismoTorneo({ ...t, nombre: c.evento, lugar: c.lugar || t.lugar }, e); };
  for (const t of torneosLA28()) {
    if (t.hasta < hoy) continue;
    const la28 = { id: t.id, tipo: t.tipo, cartel: cartelLA28(t), detalle: t.detalle };
    let esta = false;
    out.forEach((e, i) => { if (!e.la28 && !e.multideportivo && !e.esMulti && (mismoTorneo(t, e) || conEdicion(t, e))) { out[i] = { ...e, la28 }; esta = true; } });
    if (esta || !t.agenda) continue;
    const titulo = t.nombre.replace(/,\s+en\s+/, " en ");
    out.push({ id: t.id, delTracker: true, titulo, evento: titulo, deporte: t.deporte, seccion: "agenda", etiqueta: "agenda", lugar: t.lugar,
      fechas: fechasLargas(t.desde, t.hasta), bloques: [], la28, version: huella(JSON.stringify(t)) });
  }
  return out;
}

// circuitos internacionales donde puede haber argentinos (data/circuitos.json). Cuando el agente confirma uno, carga la etapa en el Doc y manda esa.
function sumarCircuitos(eventos) {
  const hoy = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10), out = eventos.slice();
  const pal = (x) => sinTildes(x).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !["bodyboard", "final", "gran", "festival"].includes(w));
  for (const c of estado.circuitos || []) for (const t of c.eventos || []) {
    if (t.hasta < hoy) continue;
    const suyas = new Set(pal(`${t.nombre} ${t.lugar}`));
    if (eventos.some((e) => { // ya está en el Doc o cargado a mano: mismo deporte, fechas que se pisan y nombre o lugar en común
      if (sinTildes(nombreDeporte(e.deporte)) !== sinTildes(nombreDeporte(c.deporte))) return false;
      const [ini, fin = ini] = window.Web?.fechasDoc?.(e.fechas || "") || [];
      return ini && ini <= t.hasta && fin >= t.desde && pal(`${e.evento || e.titulo} ${e.lugar || ""}`).some((w) => suyas.has(w));
    })) continue;
    out.push({ id: `circ:${c.id}-${sinTildes(t.nombre).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${t.desde.slice(0, 4)}`, delTracker: true, vigilar: true, titulo: t.nombre, evento: t.nombre,
      deporte: c.deporte, seccion: "agenda", etiqueta: "agenda", lugar: t.lugar, fechas: fechasLargas(t.desde, t.hasta), version: huella(JSON.stringify(t)),
      bloques: [{ tipo: "texto", partes: [{ t: `${c.nombre}. ${t.detalle}.` }] }, ...(t.fechas_a_confirmar ? [{ tipo: "texto", partes: [{ t: "Las fechas todavía pueden cambiar." }] }] : []), { tipo: "link", partes: [{ t: t.link, href: t.link }] }] });
  }
  return out;
}

function combinar() {
  const doc = estado.docEventos || [];
  // también los que ya estuvieron en el Doc y el agente sacó (publicados/eliminados/vencidos): si no, el de a mano reaparecía
  const refs = new Set([...doc.flatMap((e) => e.refs_panel || []), ...Object.keys(estado.refsVistos || {})]);
  const base = estado.manualesBase ?? estado.manualesBot ?? [];
  // + los multideportivos automáticos, salvo que ya haya uno parecido (cargado a mano o en el Doc): manda el de ustedes
  const nombre = (t) => String(t || "").split(/\s+en\s+|,|\(/i)[0]; // sin sede ni fechas: "Juegos Panamericanos Lima 2027"
  const yaEstan = [...base.filter((f) => String(f.detalle || "").startsWith("[MULTIDEPORTIVO]")), ...doc.filter((e) => e.multideportivo || e.esMulti)];
  const filas = [...base, ...(estado.multiAuto || []).filter((a) => !parecidos(nombre(a.titulo), "", yaEstan, (x) => nombre(x.titulo || x.evento)).length)];
  // cargados a mano: desaparecen cuando el agente los pasa al Doc (Ref panel) o 5 días después de su fecha final
  const manuales = filas.map(aEvento).filter((m) => !refs.has(m.ref) && !(m.etiqueta !== "agenda" && fechaFin(m.fechas) < Date.now() - DIAS_VISIBLE * 864e5));
  // datos agregados desde el panel ("+ Agregar dato"): se suman al final del evento hasta que el agente los pasa al Doc
  const todos = (estado.agregadosBase ?? estado.agregadosBot ?? []).filter((a) => !refs.has(refDe(a)));
  // marcas especiales (se guardan como "correccion" con [ELIMINAR] / [PUBLICABLE] adelante: no hace falta tocar la base)
  const esMarca = (a, m) => a.tipo === m.toLowerCase() || String(a.texto || "").startsWith(`[${m}]`);
  const ags = todos.filter((a) => !esMarca(a, "ELIMINAR") && !esMarca(a, "EDITAR") && !esMarca(a, "PUBLICABLE") && !esMarca(a, "ESTADO") && !esMarca(a, "NOTA") && !esMarca(a, "NOTICIA") && !esMarca(a, "NOTICIA-EDIT") && !esMarca(a, "CLASIFICADO") && !esMarca(a, "QUITAR-CLASIFICADO"));
  // noticias cargadas a mano en la pestaña 📰 Noticias (se guardan como dato con [NOTICIA] adelante)
  estado.noticiasMano = (estado.agregadosBase ?? estado.agregadosBot ?? []).filter((a) => esMarca(a, "NOTICIA")).map((a) => {
    let d = {}; try { d = JSON.parse(String(a.texto).replace(/^\[NOTICIA\]\s*/, "")); } catch {}
    return { id: "mano-" + refDe(a), idBase: String(a.id || "").includes("-") ? a.id : null, manual: true, noticia: true,
      titulo: d.titulo || a.evento_titulo, link: d.link || "", deporte: d.deporte || "", resumen: d.resumen || "",
      fuente: "Cargada a mano", publicado: a.creado_en, encontrado: a.creado_en };
  }).filter((n) => n.titulo);
  const bajas = todos.filter((a) => esMarca(a, "ELIMINAR")); // "Eliminar": se oculta para todos y el agente lo saca del Doc
  const listos = todos.filter((a) => esMarca(a, "PUBLICABLE")); // "Falta info" que ya completaron: pasa a Publicable
  const cambios = todos.filter((a) => esMarca(a, "ESTADO")); // "Estado ▾": Publicable / Falta info / En curso (el último manda)
  // lo que el agente ya sacó del Doc por publicado: queda 5 días para "Mostrar los que ya publiqué"
  const enDoc = new Set(doc.flatMap((e) => (e.partes || [e]).map((x) => x.id)));
  const archivados = (estado.archivo || []).filter((e) => !enDoc.has(e.id)).map((e) => ({ ...e, publicado_en_doc: true, archivado: true }));
  const esDe = (a, e) => (e.partes || [e]).some((x) => a.evento_id === x.id || sinTildes(a.evento_titulo) === sinTildes(x.titulo));
  // "Editar" en la Agenda (v184): título, fechas, lugar o deporte cambiados a mano; manda sobre el Doc y el tracker hasta que el agente lo pasa al Doc
  // la base borra todo a los 30 días: las ediciones más viejas salen de la copia que guarda el bot
  const guardadas = estado.agregadosBase ? (estado.edicionesBot || []).filter((a) => Date.now() - Date.parse(a.creado_en) > 29 * 864e5 && !refs.has(refDe(a)) && !todos.some((b) => b.id === a.id)).map((a) => ({ ...a, vieja: true })) : [];
  const ediciones = [...todos.filter((a) => esMarca(a, "EDITAR")), ...guardadas].sort((a, b) => String(a.creado_en).localeCompare(String(b.creado_en)));
  estado.edicionesLA28 = Object.fromEntries(ediciones.filter((a) => String(a.evento_id).startsWith("la28:")).map((a) => [a.evento_id, leerEdicion(a)]));
  const todosEv = sumarCircuitos(sumarCaminoLA28([...manuales, ...doc, ...archivados]));
  estado.eventos = todosEv.filter((e) => !noCubrimos(`${e.deporte} ${e.titulo || e.evento}`)).map((e) => {
    const baja = bajas.find((a) => esDe(a, e));
    const suyas = ediciones.filter((a) => esDe(a, e) || (e.la28 && a.evento_id === e.la28.id)), edicion = suyas.at(-1);
    if (edicion) { const c = leerEdicion(edicion);
      // torneo del tracker que ya entró al Doc: del cambio queda el nombre; las fechas y la sede las lleva el Doc
      if (!esDe(edicion, e)) { delete c.fechas; delete c.lugar; delete c.deporte; }
      if (Object.keys(c).length) e = { ...e, ...c, version: e.version + ":" + huella(JSON.stringify(c)), editado: { campos: Object.keys(c), filas: suyas.filter((a) => !a.vieja).map((a) => a.id).filter((id) => String(id || "").includes("-")), vieja: suyas.some((a) => a.vieja), antes: { evento: e.evento, fechas: e.fechas, lugar: e.lugar, deporte: e.deporte } } }; }
    if (baja) e = { ...e, eliminado: { en: baja.creado_en, idBase: String(baja.id || "").includes("-") ? baja.id : null } };
    const listo = (e.etiqueta === "mas_info" || e.etiqueta === "en_curso") && listos.find((a) => esDe(a, e) && !refs.has(refDe(a)));
    if (listo) e = { ...e, etiqueta: "publicable", pasadoAPublicable: { antes: e.etiqueta, idBase: String(listo.id || "").includes("-") ? listo.id : null } };
    const cambio = cambios.filter((a) => esDe(a, e) && !refs.has(refDe(a))).sort((a, b) => String(a.creado_en).localeCompare(String(b.creado_en))).at(-1);
    const nuevaEt = cambio && (String(cambio.texto).match(/^\[ESTADO\]\s*(publicable|mas_info|en_curso)/) || [])[1];
    if (nuevaEt && nuevaEt !== e.etiqueta) e = { ...e, etiqueta: nuevaEt, cambioEstado: { antes: e.etiqueta, idBase: String(cambio.id || "").includes("-") ? cambio.id : null } };
    // datos que el agente ya pasó al Doc (dejó su "Ref panel") se ven como el resto del texto: no se repiten resaltados
    const mios = ags.filter((a) => esDe(a, e) && !refs.has(refDe(a)));
    if (!mios.length) return e;
    return { ...e, version: e.version + ":" + huella(mios.map((a) => a.texto).join("|")),
      bloques: [...e.bloques, ...mios.map((a) => ({ tipo: "texto", agregado: true, idBase: String(a.id || "").includes("-") ? a.id : null,
        partes: partesConNegrita((a.tipo === "correccion" ? "Corrección: " : "") + a.texto) }))] };
  });
}

const leerEdicion = (a) => { try { const d = JSON.parse(String(a.texto).slice(String(a.texto).indexOf("{"))); return Object.fromEntries(["evento", "fechas", "lugar", "deporte"].filter((k) => typeof d[k] === "string" && (d[k] || k === "lugar")).map((k) => [k, d[k]])); } catch { return {}; } };

// ---------- editar un evento de la Agenda ----------
// Se guarda como "correccion" con [EDITAR] y los campos cambiados (no hace falta tocar la base). Lo ven todos y sube a la web.
// El lugar va una sola vez: fuera del nombre y en su propio renglón ("Mundial Masculino en Alemania" → "Mundial Masculino" + "Alemania").
// Si el nombre no lo tiene ("Mundial Australia 2027") o nombra otro lugar que el cargado, el nombre no se toca.
const NO_ES_LUGAR = /^(silla|l[ií]nea|pista|ruta|sala|altura|aguas?|equipos?|parejas?|dobles|homenaje|vivo|trampol[ií]n|bicicleta|bote|kayak|canoa|hielo|nieve|playa$|honor|memoria|conjunto|\d)/i;
function separarLugar(e) {
  const nombre = tituloLindo(e.evento || e.titulo).trim(), cola = nombre.match(/^(.+?)((?:\s*\([^()]*\))?)$/), cuerpo = cola?.[1] || nombre, parentesis = cola?.[2] || "";
  const sin = (t) => t.replace(/^(el|la|los|las)\s+(?=\p{L})/u, "").trim(), limpio = (t) => sinTildes(t).replace(/^(el|la|los|las) /, "").replace(/[^a-z0-9]+/g, " ").trim();
  const m = cuerpo.match(/^(.+)\sen\s+([^()]+)$/i), sede = m && !NO_ES_LUGAR.test(m[2].trim()) ? sin(m[2]) : "";
  let lugar = e.lugar ?? (e.manual ? (e.fechas || "").split(" · ").slice(1).join(" · ") || undefined : undefined);
  if (lugar === undefined) lugar = sede || (e.editado ? separarLugar(e.editado.antes).lugar : ""); // al renombrarlo le sacaron el lugar: sigue siendo el de antes
  lugar = String(lugar || "").trim();
  const a = limpio(lugar), b = limpio(sede), junta = (x) => (x + parentesis).trim();
  if (a && b && (` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `)) && m[1].trim().length > 2) return { evento: junta(m[1].trim().replace(/[,:]$/, "")), lugar: b.length > a.length ? sede : sin(lugar) };
  const fin = a && cuerpo.match(/^(.+?)\s*[,:]\s+([^,:]+(?:,[^,:]+)?)$/); // "Copa del Mundo, El Cairo"
  if (fin && limpio(fin[2]) === a && fin[1].length > 2) return { evento: junta(fin[1]), lugar };
  return { evento: nombre, lugar: lugar && lugar === sede ? sede : sin(lugar) };
}
function cajaEditar(e, t) {
  const f = document.createElement("form"), { evento: titulo, lugar: sede } = separarLugar(e), [ini = "", fin = ini] = window.Web?.fechasDoc?.(e.fechas || "") || [];
  f.className = "crear editar-evento";
  f.innerHTML = `<label>Evento<input name="evento" required minlength="3" maxlength="200" value="${escapar(titulo)}"></label>
    <div class="fila2"><label>Empieza<input type="date" name="ini" value="${ini}"></label><label>Termina<input type="date" name="fin" value="${fin}"></label></div>
    <div class="fila2"><label>Lugar<input name="lugar" maxlength="120" value="${escapar(sede)}"></label><label>Deporte<input name="deporte" maxlength="60" list="deportes-editar" value="${escapar(nombreDeporte(e.deporte))}"></label></div>
    <datalist id="deportes-editar">${listaDeportes().map((d) => `<option value="${escapar(d)}">`).join("")}</datalist>
    <p class="ayuda">El lugar va solo en «Lugar», no hace falta repetirlo en el nombre. Lo ven todos y también cambia en la web. Para sumar horarios, rivales o dónde se ve, usá «+ Agregar dato».</p>
    <div class="pie-editar"><button type="submit" class="principal">Guardar</button><button type="button" class="cancelar">Cancelar</button></div>`;
  const cerrar = () => { estado.editandoEn = null; };
  f.querySelector(".cancelar").onclick = () => { cerrar(); t.replaceWith(tarjetaEvento(e, $("#tpl-evento"))); };
  // una edición de hace más de 30 días ya no está en la base: se anula con otra vacía
  const anular = () => Base.agregarDato({ evento_id: e.id, evento_titulo: e.titulo, tipo: "correccion", texto: "[EDITAR] Dejar el título de este evento como estaba. {}" });
  if (e.editado) f.querySelector(".pie-editar").append(Object.assign(boton("Volver al original", async () => {
    try { for (const id of e.editado.filas) await Base.borrarDato(id); if (e.editado.vieja) await anular(); cerrar(); dibujar(); avisar("Volvió a como estaba"); editadoALaWeb(e); } catch { avisar("No se pudo. Probá de nuevo"); }
  }), { type: "button" }));
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const d = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v).trim().replace(/\s+/g, " ")])), o = e.editado?.antes || e, c = {};
    if (d.ini && d.fin && d.fin < d.ini) return avisar("La fecha en que termina es anterior a la que empieza");
    if (!d.ini && ini) return avisar("Falta la fecha en que empieza");
    // escribieron el lugar en el nombre: pasa a "Lugar" (salvo que también hayan cambiado "Lugar")
    const esc = separarLugar({ evento: d.evento });
    if (esc.lugar && (d.lugar === sede || !d.lugar)) { d.evento = esc.evento; d.lugar = esc.lugar; } else d.evento = separarLugar({ evento: d.evento, lugar: d.lugar }).evento;
    const orig = separarLugar({ ...o, manual: e.manual });
    if (d.deporte && nombreDeporte(d.deporte) !== nombreDeporte(o.deporte)) c.deporte = nombreDeporte(d.deporte);
    const cambioLugar = d.lugar !== sede, cambioFecha = d.ini && (d.ini !== ini || (d.fin || d.ini) !== fin);
    if (d.evento !== orig.evento || d.lugar !== orig.lugar) { c.evento = d.evento; c.lugar = d.lugar; } // juntos: así el lugar no se pierde al cambiar el nombre
    if (cambioFecha || (e.manual && cambioLugar && d.ini)) c.fechas = fechasLargas(d.ini, d.fin || d.ini) + (e.manual && d.lugar ? " · " + d.lugar : "");
    else if (e.editado && e.fechas !== o.fechas) c.fechas = e.fechas;
    if (!Object.keys(c).length && !e.editado) { cerrar(); return t.replaceWith(tarjetaEvento(e, $("#tpl-evento"))); }
    const b = f.querySelector("[type=submit]"); b.disabled = true;
    try {
      const viejas = e.editado?.filas || [];
      if (Object.keys(c).length) {
        const dice = [c.evento && `se llama «${c.evento}»`, c.deporte && `el deporte es ${c.deporte}`, c.fechas && `las fechas son ${c.fechas.split(" · ")[0]}`, c.lugar && `el lugar es ${c.lugar}`].filter(Boolean).join("; ");
        await Base.agregarDato({ evento_id: e.id, evento_titulo: e.titulo, tipo: "correccion", texto: `[EDITAR] Cambiar el título del bloque de este evento: ${dice}. ${JSON.stringify(c)}` });
      } else if (e.editado?.vieja) await anular();
      for (const id of viejas) await Base.borrarDato(id).catch(() => {});
      cerrar(); dibujar(); avisar("Evento cambiado"); editadoALaWeb(e);
    } catch (err) { console.warn(err); b.disabled = false; avisar("No se pudo guardar. Probá de nuevo"); }
  };
  return f;
}

function sinTildes(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }

// ---------- agregar un dato a un evento ----------
estado.borradorDato = {};
function cajaAgregarDato(e, t) {
  const caja = document.createElement("div");
  caja.className = "agregar-dato";
  if (e.archivado) return caja; // ya se publicó y salió del Doc: no tiene dónde ir el dato
  const abierto = estado.agregandoEn === e.id;
  if (!abierto) {
    caja.append(boton("+ Agregar dato", () => {
      if (!window.Base?.activa()) return avisar("Entrá con tu mail (arriba a la izquierda) para agregar datos");
      estado.agregandoEn = e.id; t.replaceWith(tarjetaEvento(e, $("#tpl-evento")));
    }));
    return caja;
  }
  caja.innerHTML = `<select aria-label="Tipo"><option value="dato">Dato nuevo</option><option value="correccion">Corrección</option><option value="clasificado">Clasificó a LA 2028</option><option value="transmision">Transmisión (dónde se ve)</option></select>
    <textarea rows="3" maxlength="1700" placeholder="Ej: Juana Pérez ganó la medalla de **BRONCE** en -57kg"></textarea>
    <input type="url" class="link-dato" maxlength="290" placeholder="Link de la fuente (opcional): así el agente lo puede seguir">
    <div class="fila-btns"><button class="principal">Guardar</button><button class="cancelar">Cancelar</button></div>
    <p class="ayuda">Se ve al toque para todos y el agente lo pasa al Doc en la próxima vuelta. Para negrita: **así**.</p>`;
  const ta = caja.querySelector("textarea"), sel = caja.querySelector("select"), li = caja.querySelector(".link-dato");
  const b = estado.borradorDato[e.id] || {};
  ta.value = b.texto || ""; sel.value = b.tipo || "dato"; li.value = b.link || "";
  const guardarBorrador = () => (estado.borradorDato[e.id] = { texto: ta.value, tipo: sel.value, link: li.value });
  const ayudaTipo = () => { const tv = sel.value === "transmision";
    ta.placeholder = tv ? "El canal exacto. Ej: Disney+ (o: ESPN y Disney+)" : "Ej: Juana Pérez ganó la medalla de **BRONCE** en -57kg";
    li.placeholder = tv ? "Link donde se ve (no el de la nota)" : "Link de la fuente (opcional): así el agente lo puede seguir"; };
  ayudaTipo();
  ta.oninput = guardarBorrador; sel.onchange = () => { guardarBorrador(); ayudaTipo(); }; li.oninput = guardarBorrador;
  caja.querySelector(".cancelar").onclick = () => { estado.agregandoEn = null; delete estado.borradorDato[e.id]; t.replaceWith(tarjetaEvento(e, $("#tpl-evento"))); };
  caja.querySelector(".principal").onclick = async (ev) => {
    let texto = ta.value.trim();
    let link = li.value.trim();
    if (sel.value === "transmision" && texto.length < 2 && link) texto = "en vivo"; // con pegar el link alcanza
    const soloLink = texto.length < 2 && !!link && sel.value !== "clasificado"; // solo el link de resultados: el agente lo lee y completa
    if (texto.length < 2 && !soloLink) return ta.focus();
    if (link && !/^https?:\/\//i.test(link)) link = "https://" + link;
    if (link && !/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(link)) { avisar("Ese link no parece válido"); return li.focus(); }
    if (sel.value === "transmision") { // "Transmisión: YouTube de la federación https://..." (el agente lo pasa al Doc y el botón lo abre)
      texto = "Transmisión: " + texto.replace(/^transmisi[oó]n:?\s*/i, "") + (link ? " " + link : "");
    } else if (soloLink) texto = `Resultados: ${link} (cargar los resultados de los argentinos desde este link)`;
    else if (link) texto += ` (Fuente: ${link})`;
    ev.target.disabled = true;
    try {
      estado.agregandoEn = null;
      if (sel.value === "clasificado") { // va a la pestaña (no al Doc)
        const quien = (texto.match(/^(.+?)\s+(?:se\s+)?(?:clasific|consigui|obtuv|asegur|logr|gan)/i) || [])[1] || texto.split(/[.,]/)[0];
        texto = "[CLASIFICADO] " + JSON.stringify({ quien: quien.replace(/\*\*/g, "").slice(0, 200), texto: texto.replace(/\*\*/g, "").slice(0, 400),
          deporte: e.deporte || "", evento: e.evento || e.titulo, juegos: /paral[ií]mpic/i.test(texto) || deportePara(e.deporte) ? "Paralímpicos LA 2028" : "Los Ángeles 2028" });
      }
      await Base.agregarDato({ evento_id: e.id, evento_titulo: e.titulo, tipo: ["clasificado", "transmision"].includes(sel.value) ? "dato" : sel.value, texto });
      delete estado.borradorDato[e.id];
      dibujar(); avisar("Dato agregado");
    } catch (err) {
      estado.agregandoEn = e.id; ev.target.disabled = false;
      avisar(/does not exist|schema cache/.test(err.message || "") ? "Falta activar esto en la base (avisale a Martín)" : "No se pudo guardar. Probá de nuevo");
    }
  };
  setTimeout(() => ta.focus(), 0);
  return caja;
}

// ---------- pestaña Bs. As.: planilla de eventos para cubrir + lo de la Agenda que es en Buenos Aires ----------
function esDeBA(e) {
  const lugares = (estado.ba?.lugares || []).map(sinTildes);
  // solo título, fechas/lugar y líneas de sede: en el detalle hay nombres de deportistas (ej. "Lautaro Núñez", "Pilar")
  const sede = (e.bloques || []).map((b) => (b.partes || []).map((p) => p.t).join("")).filter((t) => /^\s*(📍|lugar|sede)/i.test(t));
  const txt = sinTildes([e.titulo, e.evento, e.fechas, ...sede].join(" "));
  return lugares.some((l) => new RegExp(`\\b${l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(txt));
}
function eventosBA() {
  const deLaPlanilla = (estado.ba?.eventos || []).map((f) => {
    const bloques = [];
    if (f.fuente && /^https?:/.test(f.fuente)) bloques.push({ tipo: "link", partes: [{ t: f.fuente, href: f.fuente }, { t: " (Fuente)" }] });
    if (f.nota) bloques.push({ tipo: "texto", partes: [{ t: f.nota }] });
    if (f.lugar) bloques.push({ tipo: "texto", partes: [{ t: "📍 " + f.lugar }] });
    const fechas = [f.inicio, f.fin && f.fin !== f.inicio ? f.fin : ""].filter(Boolean).join(" al ");
    return { id: "ba:" + huella(f.evento + f.inicio), titulo: f.evento, evento: f.evento, deporte: f.deporte, seccion: "agenda", etiqueta: "agenda",
      fechas: [fechas, f.lugar].filter(Boolean).join(" · "), soloFechas: fechas, lugar: f.lugar, contactoAcred: f.acreditacion || "", bloques, version: "1" };
  });
  // si un evento de la Agenda ya está en la planilla (títulos parecidos), queda solo el de la planilla
  // (mismo deporte y palabras propias en común: "campeonato", "argentino", "remo"... no cuentan)
  const COMUNES = new Set(["campeonato", "argentino", "argentina", "nacional", "torneo", "abierto", "copa", "mundial", "buenos", "aires",
    "tigre", "caba", "fecha", "etapa", "open", "grand", "gran", "premio", "internacional", "sudamericano", "panamericano", "americano"]);
  const palabras = (t) => new Set(sinTildes(t).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !COMUNES.has(w)));
  const planilla = deLaPlanilla.map((e) => ({ dep: sinTildes(e.deporte), p: palabras(e.titulo) }));
  const repetido = (e) => { const p = palabras(e.evento || e.titulo), dep = sinTildes(e.deporte);
    return planilla.some((q) => (!q.dep || !dep || q.dep === sinTildes(dep)) && [...p].filter((w) => q.p.has(w)).length >= Math.max(2, Math.min(p.size, q.p.size) * 0.6)); };
  const deLaAgenda = estado.eventos.filter((e) => e.seccion === "agenda" && !e.multideportivo && !e.eliminado && esDeBA(e) && !repetido(e));
  const q = sinTildes($("#buscar").value), dep = $("#deporte").value;
  return [...deLaPlanilla, ...deLaAgenda].sort((a, b) => fechaInicio(a) - fechaInicio(b)).filter((e) => (!dep || sinTildes(e.deporte) === dep) && (!q || sinTildes(e.titulo + " " + e.deporte + " " + e.fechas).includes(q)));
}
function dibujarBA(lista) {
  barraCrear(lista);
  const eventos = eventosBA();
  if (!eventos.length) {
    lista.insertAdjacentHTML("beforeend", `<p class="vacio">${estado.ba?.eventos ? "No hay eventos en Buenos Aires por ahora." : ""}
      ${(estado.ba?.eventos || []).length ? "" : "Para que aparezca la planilla de eventos, hay que publicarla como CSV (avisale a Claude el link)."}</p>`);
    return;
  }
  const tpl = $("#tpl-evento");
  for (const e of eventos) { const t = tarjetaEvento(e, tpl); t.append(cajaAcreditacion(e)); lista.append(t); }
}

// ---------- acreditaciones (Bs. As.) ----------
// "Voy a pedir" (armando, los demás se suman) → "Ya la pedí" (abre mail / WhatsApp / formulario con el texto) → ✅ / ✕
const ESTADOS_ACRED = { armando: "Armando pedido", pedida: "Pedida", confirmada: "✅ Confirmada", rechazada: "✕ Rechazada" };
function tipoContacto(c) {
  c = (c || "").trim();
  if (/^https?:\/\//i.test(c)) return { tipo: "link", url: c };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return { tipo: "mail", mail: c };
  if (/^@[\w.]+$/.test(c)) return { tipo: "ig", url: "https://www.instagram.com/" + c.slice(1) + "/" };
  const n = c.replace(/\D/g, "");
  if (n.length >= 8) return { tipo: "wa", num: n.length === 10 ? "549" + n : n.startsWith("54") ? n : n };
  return c ? { tipo: "texto" } : null;
}
function textoAcred(e, personas) {
  const m = estado.modeloAcred || {};
  const lugar = e.lugar ? ", " + e.lugar : "";
  const reemplazar = (s) => (s || "").replace(/\{evento\}/g, e.evento || e.titulo).replace(/\{fechas\}/g, e.soloFechas || e.fechas || "fechas a confirmar")
    .replace(/\{lugar\}/g, lugar).replace(/\{deporte\}/g, e.deporte || "").replace(/\{personas\}/g, personas.map((p) => "- " + p).join("\n"));
  return { asunto: reemplazar(m.asunto || "Pedido de acreditación – Argentina Dorada – {evento}"), texto: reemplazar(m.texto || "Hola, queremos pedir acreditación para {evento} para:\n{personas}\n\nArgentina Dorada") };
}
function cajaAcreditacion(e) {
  const caja = document.createElement("div");
  caja.className = "acred";
  const filas = (estado.acred || []).filter((a) => a.evento_id === e.id);
  // contactos: columna ACREDITACIÓN de la planilla + los cargados desde el panel + el de la sede (ej. CeNARD → Secretaría)
  const delPanel = (estado.contactos || {})[e.id] || "";
  const sede = sedeAcred(e);
  const contactos = [...new Set([e.contactoAcred, delPanel, sede?.contacto].flatMap(partirContactos))];
  const contactoBase = contactos[0] || "";
  const logueado = window.Base?.activa();
  const tit = document.createElement("div"); tit.className = "acred-tit";
  tit.innerHTML = `<b>Acreditación</b> <span>${contactos.length ? (contactos.length > 1 ? "Contactos: " : "Contacto: ") + contactos.map(escapar).join(" · ") : "Sin contacto todavía"}</span>`;
  if (logueado && estado.acred !== false && !e.contactoAcred) {
    const ed = boton(delPanel ? "Editar" : "+ Cargar contacto", async () => {
      const c = prompt("Contacto para pedir acreditación: link del formulario, mail, WhatsApp o @usuario. Si hay varios, separalos con ; (punto y coma). Dejalo vacío para borrarlo.", delPanel);
      if (c === null) return;
      try {
        if (c.trim()) { await Base.guardarContacto(e.id, e.titulo, c.trim().slice(0, 500)); avisar("Contacto guardado"); }
        else if (delPanel) { await Base.borrarContacto(e.id); avisar("Contacto borrado"); }
      } catch { avisar("No se pudo guardar. Probá de nuevo"); }
    });
    ed.className = "acred-editar"; tit.append(ed);
  }
  caja.append(tit);
  if (sede) caja.insertAdjacentHTML("beforeend", `<p class="acred-sede">📍 ${escapar(sede.nota)}${sede.contacto ? "" : " (falta cargar su contacto)"}</p>`);
  if (estado.acred === false) { caja.insertAdjacentHTML("beforeend", `<p class="acred-aviso">Falta activar esto en la base (correr supabase/acreditaciones.sql).</p>`); return caja; }
  if (!logueado) { if (filas.length) caja.insertAdjacentHTML("beforeend", `<p class="acred-aviso">${filas.length} pedido(s). Entrá con tu mail para verlos.</p>`); return caja; }
  const yo = Base.nombre();
  const guardar = async (fn, ok) => { try { await fn(); if (ok) avisar(ok); } catch { avisar("No se pudo guardar. Probá de nuevo"); } };
  for (const a of filas) {
    const f = document.createElement("div"); f.className = "acred-fila " + a.estado;
    const quien = (window.__miembros || []).find((m) => (m.email || "").toLowerCase() === (a.creado_por || "").toLowerCase())?.nombre || (a.creado_por || "").split("@")[0];
    const fecha = new Date(a.actualizado_en || a.creado_en).toLocaleDateString("es-AR", { day: "numeric", month: "numeric" });
    f.innerHTML = `<div><span class="acred-estado">${ESTADOS_ACRED[a.estado]}</span> <small>${escapar(quien)} · ${fecha}</small></div>
      <div class="acred-personas">${a.personas.length ? a.personas.map((p) => `<span>${escapar(p)}</span>`).join("") : "<em>Nadie todavía</em>"}</div>
      ${a.nota ? `<p class="acred-nota">${escapar(a.nota)}</p>` : ""}`;
    const pie = document.createElement("div"); pie.className = "acred-pie";
    const estoy = a.personas.some((p) => sinTildes(p) === sinTildes(yo));
    if (a.estado === "armando") {
      pie.append(boton(estoy ? "Me bajo" : "Me sumo", () => guardar(() => Base.cambiarAcred(a.id, { personas: estoy ? a.personas.filter((p) => sinTildes(p) !== sinTildes(yo)) : [...a.personas, yo] }), estoy ? "Te bajaste" : "Te sumaste")));
      pie.append(boton("+ Otra persona", () => {
        const n = prompt("¿A quién sumás? (nombre y, si querés, rol: foto, prensa, video)");
        if (n && n.trim()) guardar(() => Base.cambiarAcred(a.id, { personas: [...a.personas, n.trim().slice(0, 80)] }), "Sumado");
      }));
      pie.append(boton("Ya la pido", () => abrirPedido(e, a, contactos, caja)));
    } else if (a.estado === "pedida") {
      pie.append(boton("✅ Confirmada", () => guardar(() => Base.cambiarAcred(a.id, { estado: "confirmada" }), "¡Confirmada!")));
      pie.append(boton("✕ Rechazada", () => guardar(() => Base.cambiarAcred(a.id, { estado: "rechazada" }), "Anotado")));
      pie.append(boton("Ver texto", () => abrirPedido(e, a, contactos, caja, true)));
    } else {
      pie.append(boton("Volver a pedida", () => guardar(() => Base.cambiarAcred(a.id, { estado: "pedida" }))));
    }
    const del = boton("Borrar", () => {
      if (del.dataset.ok !== "1") { del.dataset.ok = "1"; del.textContent = "¿Seguro?"; setTimeout(() => { del.dataset.ok = ""; del.textContent = "Borrar"; }, 4000); return; }
      guardar(() => Base.borrarAcred(a.id), "Borrado");
    });
    del.className = "borrar"; pie.append(del);
    f.append(pie); caja.append(f);
  }
  if (!contactoBase) return caja; // sin link ni contacto no hay a quién pedirle: no aparece "Voy a pedir"
  const nuevo = boton("Voy a pedir", () => {
    const nota = prompt("¿Querés dejar una nota? (ej: \"la pido el lunes, avisen si se suman\"). Podés dejarlo vacío.") ?? null;
    if (nota === null) return;
    guardar(() => Base.crearAcred({ evento_id: e.id, evento_titulo: e.titulo, personas: [yo], nota: nota.trim().slice(0, 300) || null, contacto: contactoBase || null }),
      "Listo: los demás ya pueden sumarse");
  });
  nuevo.className = "acred-nuevo";
  caja.append(nuevo);
  return caja;
}
function partirContactos(c) { return String(c || "").split(/\s*[;\n]\s*/).map((x) => x.trim()).filter((x) => x.length > 2); }
function sedeAcred(e) {
  const txt = sinTildes([e.titulo, e.evento, e.fechas, e.lugar, ...(e.bloques || []).map((b) => (b.partes || []).map((p) => p.t).join(""))].join(" "));
  return (estado.modeloAcred?.por_sede || []).find((s) => (s.buscar || []).some((w) => txt.includes(sinTildes(w))));
}
function abrirPedido(e, a, contactos, caja, soloVer = false) {
  caja.querySelector(".acred-form")?.remove();
  const { asunto, texto } = textoAcred(e, a.personas);
  const f = document.createElement("div"); f.className = "acred-form";
  const lista = [...new Set([a.contacto, ...contactos].filter(Boolean))];
  f.innerHTML = `<label>Contacto (link del formulario, mail, WhatsApp o @usuario)<input name="contacto" list="contactos-${a.id}" value="${escapar(lista[0] || "")}" placeholder="Ej: prensa@federacion.org.ar">
    <datalist id="contactos-${a.id}">${lista.map((c) => `<option value="${escapar(c)}">`).join("")}</datalist></label>
    ${lista.length > 1 ? `<div class="acred-opciones">${lista.map((c) => `<button type="button" data-c="${escapar(c)}">${escapar(c)}</button>`).join("")}</div>` : ""}
    <label>Texto (revisalo y sumá lo que pida el evento: rol, DNI, etc.)<textarea name="texto" rows="9">${escapar(texto)}</textarea></label>
    <div class="acred-pie"></div>`;
  f.querySelectorAll(".acred-opciones button").forEach((b) => (b.onclick = () => { f.querySelector("[name=contacto]").value = b.dataset.c; }));
  const pie = f.querySelector(".acred-pie");
  const val = () => ({ c: f.querySelector("[name=contacto]").value.trim(), t: f.querySelector("[name=texto]").value });
  pie.append(boton("Abrir y copiar texto", async () => {
    const { c, t } = val();
    const k = tipoContacto(c);
    try { await navigator.clipboard.writeText(t); } catch {}
    if (!k || k.tipo === "texto") return avisar("Texto copiado. Poné un link, mail o WhatsApp para abrirlo directo");
    if (k.tipo === "mail") location.href = `mailto:${k.mail}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(t)}`;
    else if (k.tipo === "wa") window.open(`https://wa.me/${k.num}?text=${encodeURIComponent(t)}`, "_blank");
    else { window.open(k.url, "_blank"); avisar("Texto copiado: pegalo en el formulario o en el mensaje"); }
    if (c && c !== a.contacto) Base.cambiarAcred(a.id, { contacto: c }).catch(() => {});
  }));
  if (!soloVer) pie.append(boton("✓ Marcar como pedida", async () => {
    const { c } = val();
    f.remove();
    try { await Base.cambiarAcred(a.id, { estado: "pedida", contacto: c || null }); avisar("Marcada como pedida"); } catch { avisar("No se pudo guardar"); }
    dibujar();
  }));
  pie.append(boton("Cerrar", () => { f.remove(); dibujar(); }));
  caja.append(f);
  f.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

// ---------- ¿ya está cargado? (gratis, sin agente): compara palabras importantes del título/detalle ----------
const VACIAS = new Set("para con por del los las una uno que vs sus como entre desde hasta sobre ante tras torneo campeonato mundial copa abierto open juegos argentina argentino argentinos argentinas seleccion fecha final semifinal partido evento resultado resultados noticia ".split(" "));
function palabrasClave(txt) {
  return new Set(sinTildes(String(txt || "")).replace(/https?:\/\/\S+/g, " ").split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !VACIAS.has(w) && !/^\d+$/.test(w)));
}
function parecidos(texto, deporte, lista, aTexto) {
  const a = palabrasClave(texto); if (a.size < 2) return [];
  const dep = deporte ? sinTildes(nombreDeporte(deporte)) : "";
  return lista.map((x) => {
    if (dep && x.deporte && sinTildes(nombreDeporte(x.deporte)) !== dep) return null;
    const b = palabrasClave(aTexto(x)); let comun = 0; for (const w of a) if (b.has(w)) comun++;
    return comun >= 2 && comun / Math.min(a.size, b.size || 1) >= 0.4 ? { x, comun } : null;
  }).filter(Boolean).sort((p, q) => q.comun - p.comun).slice(0, 3).map((r) => r.x);
}
// muestra el aviso dentro del formulario; devuelve true si hay que frenar el guardado (primera vez)
function avisoRepetido(f, encontrados, { nombre, ir }) {
  let caja = f.querySelector(".aviso-repetido");
  if (!encontrados.length) { caja?.remove(); f.dataset.confirmado = ""; return false; }
  if (f.dataset.confirmado === "1") return false;
  if (!caja) { caja = document.createElement("div"); caja.className = "aviso-repetido"; f.querySelector(".pie").before(caja); }
  caja.innerHTML = `<b>⚠️ Parece que ya está:</b>` + encontrados.map((x, i) => `<div class="rep-fila"><span>${escapar(nombre(x))}</span><button type="button" data-ir="${i}">Ir a ${f.id === "form-noticia" ? "esa noticia" : "ese evento"}</button></div>`).join("") +
    `<button type="button" class="rep-igual">No es el mismo: guardar igual</button>`;
  caja.querySelectorAll("[data-ir]").forEach((b) => (b.onclick = () => ir(encontrados[+b.dataset.ir])));
  caja.querySelector(".rep-igual").onclick = () => { f.dataset.confirmado = "1"; f.requestSubmit(); };
  return true;
}

function formCrear() {
  if (estado.formEl) return estado.formEl;
  const f = document.createElement("form");
  f.className = "crear";
  f.innerHTML = `
    <h3>Crear evento</h3>
    <label>¿Qué es?<select name="estado">
      <option value="publicable">Resultado terminado (listo para publicar)</option>
      <option value="en_curso">Resultado en curso</option>
      <option value="mas_info">Resultado, falta info</option>
      <option value="agenda">Agenda (evento que viene)</option></select></label>
    <label>Deporte<input name="deporte" list="lista-deportes" placeholder="Ej: Judo" maxlength="60"></label>
    <label>Evento *<input name="titulo" required minlength="3" maxlength="200" placeholder="Ej: Panamericano de Judo en Lima, Perú"></label>
    <div class="fila2">
      <label>Fechas<input name="fechas" placeholder="Ej: 12 al 15/11" maxlength="60"></label>
      <label>Lugar<input name="lugar" placeholder="Ej: CeNARD, CABA" maxlength="120"></label>
    </div>
    <label>Qué pasó / detalle<textarea name="detalle" rows="5" maxlength="5000" placeholder="Una línea por resultado. Para negrita: **BRONCE**"></textarea></label>
    <label>Link de la fuente<input name="link" type="url" placeholder="https://…"></label>
    <label class="check"><input type="checkbox" name="multi"> 🏅 Es multideportivo (Juegos con muchos deportes: va en su propia pestaña, como Dakar)</label>
    <p class="ayuda">Queda en el panel al toque. En la próxima vuelta el agente lo pasa al Doc y le sigue el rastro.</p>
    <div class="pie"><button type="submit" class="principal">Guardar</button><button type="button" class="cancelar">Cancelar</button></div>
    <datalist id="lista-deportes"></datalist>`;
  f.querySelector(".cancelar").onclick = () => { estado.creando = false; f.reset(); dibujar(); };
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    if (d.deporte) d.deporte = nombreDeporte(d.deporte); // si escriben "natacion" o "NATACIÓN" queda "Natación", igual que en la lista
    const multi = !!d.multi; delete d.multi;
    for (const k in d) d[k] = d[k].trim() || null;
    // multideportivo: marca al principio del detalle; el bot le avisa al lector del Doc que lo ponga en su propia pestaña
    if (multi) d.detalle = "[MULTIDEPORTIVO]" + (d.detalle ? "\n" + d.detalle : "");
    const fila = { ...d, seccion: d.estado === "agenda" ? "agenda" : "resultados" };
    // ¿dos sedes en un mismo evento? (ej. "SVNS en Dubái y Ciudad del Cabo"): mejor uno por sede, así cada uno se publica cuando termina
    const sedeTxt = `${(d.titulo || "").split(/\s+en\s+/i).slice(1).join(" en ")} | ${d.lugar || ""}`;
    if (f.dataset.dosSedes !== "1" && /[A-ZÁÉÍÓÚÑ][\wáéíóúñ.]+(?:\s+(?:del?\s+)?[A-ZÁÉÍÓÚÑ][\wáéíóúñ.]+)*\s*(?:\sy\s|\se\s|\/|&|\s-\s)\s*[A-ZÁÉÍÓÚÑ][\wáéíóúñ.]+/.test(sedeTxt)) {
      if (!confirm("Parece que este evento tiene dos sedes (por ejemplo \"Dubái y Ciudad del Cabo\").\n\nConviene cargar uno por sede: así cada uno se marca Publicable cuando termina y el primero no queda viejo.\n\n¿Guardarlo igual así?")) return;
      f.dataset.dosSedes = "1";
    }
    // ¿ya existe? (Doc + cargados a mano, no eliminados)
    const vivos = estado.eventos.filter((e) => !e.eliminado && !e.vencido);
    const rep = parecidos(`${d.titulo || ""} ${d.lugar || ""} ${d.detalle || ""}`, d.deporte, vivos, (e) => `${e.titulo} ${e.fechas || ""} ${(e.bloques || []).map((b) => (b.partes || []).map((p) => p.t).join("")).join(" ")}`);
    if (avisoRepetido(f, rep, { nombre: (e) => e.titulo, ir: (e) => { estado.creando = false; f.reset(); f.dataset.confirmado = ""; f.querySelector(".aviso-repetido")?.remove();
      estado.tab = e.seccion === "agenda" ? "agenda" : "resultados"; $("#buscar").value = e.titulo.split(/\s+-\s+/).slice(1).join(" - ").slice(0, 40) || e.titulo.slice(0, 40); llenarDeportes(); dibujar(); avisar("Abrilo y usá «+ Agregar dato»"); } })) return;
    const b = f.querySelector("[type=submit]"); b.disabled = true;
    try {
      await Base.crearManual(fila);
      estado.creando = false; f.reset(); f.dataset.confirmado = ""; f.dataset.dosSedes = ""; f.querySelector(".aviso-repetido")?.remove();
      estado.tab = fila.seccion; llenarDeportes(); dibujar();
      avisar("Evento creado");
    } catch (err) {
      avisar(/does not exist|schema cache/.test(err.message || "") ? "Falta activar esto en la base (avisale a Martín)" : "No se pudo guardar. Probá de nuevo");
    } finally { b.disabled = false; }
  };
  return (estado.formEl = f);
}

function barraCrear(lista) {
  const barra = document.createElement("div");
  barra.className = "barra-crear";
  if (!estado.creando) {
    const b = boton("+ Crear evento", () => {
      if (!window.Base?.activa()) return avisar("Entrá con tu mail (arriba a la izquierda) para crear eventos");
      estado.creando = true; dibujar();
      const f = estado.formEl;
      f.querySelector("[name=estado]").value = estado.tab === "agenda" || estado.tab === "ba" ? "agenda" : "publicable";
      f.querySelector("[name=titulo]").focus();
    });
    b.className = "btn-crear";
    barra.append(b);
    lista.append(barra);
    return;
  }
  const f = formCrear();
  const deps = listaDeportes();
  f.querySelector("#lista-deportes").innerHTML = deps.map((d) => `<option value="${escapar(d)}">`).join("");
  lista.append(f);
}

// ---------- filtros ----------
function textoEvento(e) {
  return [e.titulo, ...e.bloques.flatMap((b) => (b.partes || []).map((p) => p.t))].join(" ").toLowerCase();
}

// En Resultados: primero lo Publicable, después En curso y al final Falta info.
// Dentro de cada grupo se respeta el orden del Doc. La Agenda queda por fecha (como en el Doc).
const ORDEN = { publicable: 0, en_curso: 1, mas_info: 2 };

// "21 de noviembre al 1 de diciembre", "03 al 06/12", "1 al 10 de enero de 2027" -> fecha del primer día (sin fecha: al final)
const MESES_C = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
// último día que aparece en las fechas ("12 al 15/11", "5 al 13 de diciembre", "06-12-2026"); sin fecha = nunca vence
function fechaFin(txt) {
  const t = sinTildes(String(txt || "").split(" · ")[0]);
  const todas = [...t.matchAll(/(\d{1,2})\s*(?:[\/-]\s*(\d{1,2})(?:[\/-]\s*(\d{2,4}))?|de\s+([a-z]{3,})(?:\s+de\s+(\d{4}))?)/g)];
  const m = todas.at(-1); if (!m) return 9e15;
  const mes = m[2] ? Number(m[2]) - 1 : MESES_C.indexOf(m[4].slice(0, 3)); if (mes < 0 || mes > 11) return 9e15;
  const hoy = new Date(); let anio = Number(m[3] || m[5]) || hoy.getFullYear(); if (anio < 100) anio += 2000;
  let f = new Date(anio, mes, Number(m[1]), 23, 59);
  if (!m[3] && !m[5]) { // sin año: el más cercano a hoy ("10/01" en noviembre = enero que viene)
    if (f - hoy > 180 * 864e5) f.setFullYear(anio - 1); else if (hoy - f > 180 * 864e5) f.setFullYear(anio + 1);
  }
  return f.getTime();
}

function fechaInicio(e) {
  const t = sinTildes(e.fechas || "") || sinTildes(String(e.titulo || "").match(/\(([^)]*\d[^)]*)\)\s*$/)?.[1] || "");
  const m = t.match(/(\d{1,2})(?:\s*(?:de\s+)?([a-z]{3,})|\s*\/\s*(\d{1,2}))?/);
  if (!m) return 9e15;
  let mes = m[3] ? Number(m[3]) - 1 : MESES_C.indexOf((m[2] || "").slice(0, 3));
  if (mes < 0) { // "21 y 22 de noviembre": el mes viene después
    const n = t.match(/de\s+([a-z]{3,})/) || t.match(/\/\s*(\d{1,2})/);
    mes = n ? (/\d/.test(n[1]) ? Number(n[1]) - 1 : MESES_C.indexOf(n[1].slice(0, 3))) : -1;
  }
  if (mes < 0) return 9e15;
  const hoy = new Date(), anio = Number((t.match(/\b(20\d\d)\b/) || [])[1]) || (mes < hoy.getMonth() - 2 ? hoy.getFullYear() + 1 : hoy.getFullYear());
  return new Date(anio, mes, Number(m[1])).getTime();
}

function eventosDe(tab, conFiltros = true) {
  const seccion = tab === "agenda" ? "agenda" : "resultados";
  const lista = estado.eventos.map((e, i) => ({ e, i }));
  // publicables: primero los que terminaron hace más tiempo (son los primeros que hay que publicar)
  const termino = (e) => { const d = e.terminado_desde ? new Date(e.terminado_desde) : fechaFin(e.fechas || (String(e.titulo || "").match(/\(([^)]*\d[^)]*)\)\s*$/) || [])[1]); return d && !isNaN(d) ? +d : Infinity; };
  if (seccion === "resultados") lista.sort((a, b) => (ORDEN[a.e.etiqueta] ?? 9) - (ORDEN[b.e.etiqueta] ?? 9)
    || (a.e.etiqueta === "publicable" ? termino(a.e) - termino(b.e) : 0) || a.i - b.i);
  else lista.sort((a, b) => fechaInicio(a.e) - fechaInicio(b.e) || a.i - b.i); // agenda: por fecha de inicio (los cargados a mano también)
  return lista.map((x) => x.e).filter((e) => {
    if (e.seccion !== seccion) return false;
    if (seccion === "resultados" && e.multideportivo) return false;
    if (e.vencido) return false; // terminó hace más de 5 días
    if (e.eliminado && (!conFiltros || !$("#ver-publicados").checked)) return false;
    if (e.eliminado && haceMasDeUnaSemana(e.eliminado.en)) return false; // eliminados: se ven 5 días y desaparecen
    const esAgenda = seccion === "agenda"; // la agenda no se "publica": siempre se ve todo
    if (!conFiltros) return esAgenda || !estaPublicado(e) || tieneNovedades(e);
    if (!esAgenda && !$("#ver-publicados").checked && estaPublicado(e) && !tieneNovedades(e)) return false;
    if (!esAgenda && estaPublicado(e) && !tieneNovedades(e) && haceMasDeUnaSemana(estado.publicados[e.id]?.en)) return false; // publicados: 5 días
    if (tab === "resultados" && estado.filtroEstado && e.etiqueta !== estado.filtroEstado) return false;
    const dep = $("#deporte").value;
    if (dep && sinTildes(e.deporte) !== dep) return false;
    const q = sinTildes($("#buscar").value);
    if (q && !sinTildes(textoEvento(e)).includes(q)) return false; // buscar sin tilde también encuentra
    return true;
  });
}

const DIAS_VISIBLE = 5; // terminados, publicados y eliminados se van del panel a los 5 días
function haceMasDeUnaSemana(fecha) { return !!fecha && Date.now() - new Date(fecha).getTime() > DIAS_VISIBLE * 864e5; }

function dentroDelRango(n) {
  const desde = Date.now() - Number($("#rango").value) * 864e5;
  return new Date(n.encontrado || n.publicado || 0).getTime() >= desde - 3 * 36e5;
}
function noticiasFiltradas(conFiltros = true) {
  return estado.noticias.filter((n) => {
    if (!dentroDelRango(n) || noCubrimos(`${n.deporte} ${n.titulo}`)) return false;
    if (!conFiltros) return true;
    const t = estado.filtroTipo;
    if (t === "ba" ? !n.en_buenos_aires : t && n.tipo !== t) return false;
    const dep = $("#deporte").value;
    if (dep && sinTildes(n.deporte) !== dep) return false;
    const q = sinTildes($("#buscar").value);
    if (q && !sinTildes(`${n.titulo} ${n.resumen} ${n.fuente}`).includes(q)) return false;
    return true;
  });
}

// ---------- dibujo ----------
function multiActivos() { return estado.eventos.filter((e) => e.multideportivo && e.seccion === "resultados" && !e.vencido); }
// los multideportivos que vienen (del Doc y los creados en el panel que el agente todavía no pasó), por fecha
function multiProximos() {
  return estado.eventos.filter((e) => e.seccion === "agenda" && (e.multideportivo || e.esMulti) && !e.eliminado)
    .sort((a, b) => fechaInicio(a) - fechaInicio(b));
}
function multiProximo() { return multiProximos()[0]; }

function pestanasMulti() {
  const caja = $("#tabs-multi");
  const activos = multiActivos();
  // durante la competencia, cada multideportivo tiene su pestaña propia arriba; los que vienen están en Eventos → Multideportivos
  const tabs = activos.map((e) => ({ tab: "m:" + e.id, txt: e.multi.nombre, en_vivo: true }));
  const bProx = document.querySelector('.pestanas [data-tab="m:prox"]'); if (bProx) bProx.hidden = !multiProximo();
  caja.innerHTML = tabs.map((t) =>
    `<button role="tab" data-tab="${t.tab}" class="multi">${t.en_vivo ? '<span class="vivo">●</span> ' : ""}${escapar(t.txt)} <span class="n"></span></button>`).join("");
  caja.querySelectorAll("button[data-tab]").forEach((b) => (b.onclick = () => { estado.tab = b.dataset.tab; llenarDeportes(); dibujar(); window.scrollTo({ top: 0 }); }));
  // si la pestaña elegida ya no existe (terminó el evento), volvemos a Resultados
  if (estado.tab.startsWith("m:") && !tabs.some((t) => t.tab === estado.tab) && !(estado.tab === "m:prox" && multiProximo())) estado.tab = "resultados";
}

function anotarTab() { try { localStorage.setItem("ad-ultima-tab", JSON.stringify({ tab: estado.tab, ts: Date.now() })); } catch {} }
function dibujar() {
  anotarTab();
  if (estado.fondo && (estado.tab === "web" || estado.tab === "graficas" || estado.tab === "reel")) return; // no pisar lo que se está editando
  pestanasMulti();
  const esMulti = estado.tab.startsWith("m:");
  for (const b of document.querySelectorAll(".pestanas button[data-tab]")) {
    const t = b.dataset.tab;
    b.classList.toggle("activa", t === estado.tab);
    if (t === "clasif") b.hidden = false; // sector fijo de clasificados (se carga a mano o lo detecta el Doc)
    const n = t === "dias" ? listaDias().filter((d) => d.falta <= 30).length : t === "marcas" ? listaMarcas().length : t === "clasif" ? listaClasif().filter((c) => !c.falta).length : t === "radar" ? noticiasFiltradas(false).length : t === "noticias" ? noticiasParaPublicar(false).length : t === "ba" ? eventosBA().length : t.startsWith("m:") || t === "hoy" || t === "graficas" || t === "reel" || t === "web" || t === "numeros" || t === "programados" ? "" : eventosDe(t, false).length;
    b.querySelector(".n").textContent = n || "";
  }
  document.querySelectorAll("[data-para]").forEach((el) => (el.hidden = !el.dataset.para.split(" ").includes(estado.tab)));
  document.querySelector(".filtros").hidden = esMulti || estado.tab === "hoy" || estado.tab === "graficas" || estado.tab === "reel" || estado.tab === "web" || estado.tab === "numeros" || estado.tab === "programados";

  const lista = $("#lista");
  lista.innerHTML = "";
  lista.classList.remove("modo-multi", "modo-graficas", "modo-web", "modo-numeros", "modo-reel", "modo-hoy");
  if (estado.tab === "reel") return window.Reel?.dibujar(lista);
  window.Reel?.pausar();
  if (estado.tab === "graficas") return window.Graficas?.dibujar(lista);
  if (estado.tab === "hoy") return window.Hoy?.dibujar(lista);
  if (estado.tab === "web") return window.Web?.dibujar(lista);
  if (estado.tab === "numeros") return window.Numeros?.dibujar(lista, estado.igStats);
  if (estado.tab === "programados") return window.Programar?.dibujar(lista);
  if (estado.tab === "radar") return dibujarRadar(lista);
  if (estado.tab === "noticias") return dibujarNoticias(lista);
  if (estado.tab === "clasif") return dibujarClasif(lista);
  if (estado.tab === "marcas") return dibujarMarcas(lista);
  if (estado.tab === "dias") return dibujarDias(lista);
  if (estado.tab === "ba") return dibujarBA(lista);
  if (esMulti) return dibujarMulti(lista);

  const eventos = eventosDe(estado.tab);
  barraCrear(lista);
  if (!estado.doc && !eventos.length) { lista.insertAdjacentHTML("beforeend", `<p class="vacio">Todavía no se leyó el Doc. Se carga solo en la próxima vuelta del bot.</p>`); return; }
  if (!eventos.length) { lista.insertAdjacentHTML("beforeend", `<p class="vacio">Nada por acá. Probá con "Todos" o tildá "Mostrar publicados y eliminados".</p>`); return; }
  if (estado.tab === "agenda" && window.Web?.conectado()) {
    const { publicados: n, borradores: b } = Web.resumenAgenda();
    if (n || b) {
      const c = document.createElement("p"); c.className = "ayuda w-resumen-agenda";
      c.textContent = `La agenda sube sola a la web: ${n} publicado${n === 1 ? "" : "s"}${b ? ` y ${b} en borrador de antes. ` : "."}`;
      if (b) c.append(boton(b === 1 ? "Publicar el borrador" : `Publicar los ${b} borradores`, async (ev) => {
        ev.target.disabled = true;
        try { avisar(`Publicados: ${await Web.publicarBorradores()}`); dibujar(); } catch (err) { avisar("No se pudo: " + err.message); ev.target.disabled = false; }
      }));
      lista.append(c);
    }
  }
  const tpl = $("#tpl-evento");
  for (const e of eventos) lista.append(tarjetaEvento(e, tpl));
}

// notas pedidas con "Convertir en nota": [NOTA] {evento_id, post} en la base
function pedidosNota() {
  return (estado.agregadosBase ?? []).filter((a) => String(a.texto || "").startsWith("[NOTA]"))
    .map((a) => { try { return JSON.parse(String(a.texto).slice(6)); } catch { return null; } }).filter((p) => p?.evento_id && p.post);
}
window.pedidosNota = pedidosNota;

function tarjetaEvento(e, tpl) {
  const t = tpl.content.firstElementChild.cloneNode(true); t.dataset.evento = e.id;
  const dep = t.querySelector(".deporte");
  dep.textContent = e.deporte; dep.hidden = !e.deporte;
  const et = t.querySelector(".etiqueta");
  et.textContent = ETIQUETAS[e.etiqueta] || e.etiqueta; et.classList.add(e.etiqueta);
  t.querySelector(".novedad").hidden = !tieneNovedades(e);
  const enAgenda = e.seccion === "agenda" && !e.multideportivo ? separarLugar(e) : null; // el lugar, al lado de la fecha y una sola vez
  t.querySelector(".titulo").textContent = enAgenda ? enAgenda.evento : tituloLindo(e.evento || e.titulo);
  const f = t.querySelector(".fechas"); f.textContent = enAgenda ? [(e.fechas || "").split(" · ")[0], enAgenda.lugar].filter(Boolean).join(" · ") : e.fechas || ""; f.hidden = !f.textContent;

  const abierto = estado.abiertos.has(e.id);
  const cabeza = t.querySelector(".cabeza"), detalle = t.querySelector(".detalle");
  cabeza.setAttribute("aria-expanded", abierto);
  t.classList.toggle("abierto", abierto);
  if (e.la28) { const c = document.createElement("span"); c.className = "chip rumbo " + e.la28.tipo; c.textContent = e.la28.cartel; t.querySelector(".chips").append(c); }
  if (e.vigilar) { const c = document.createElement("span"); c.className = "chip rumbo"; c.textContent = "Falta ver si va Argentina"; t.querySelector(".chips").append(c); }
  if (abierto) { detalle.hidden = false;
    if (estado.editandoEn === e.id && window.Base?.activa()) detalle.append(cajaEditar(e, t));
    if (e.la28) { const p = document.createElement("p"); p.className = "la28-da"; p.innerHTML = `<b>${escapar(e.la28.cartel)}.</b> ${escapar(e.la28.detalle ? e.la28.detalle.replace(/\.?$/, ".") : "")}`; detalle.append(p); }
    detalle.append(...renderBloques(e.bloques)); if (!e.id.startsWith("ba:")) detalle.append(cajaAgregarDato(e, t)); }
  cabeza.onclick = () => {
    estado.abiertos.has(e.id) ? estado.abiertos.delete(e.id) : estado.abiertos.add(e.id);
    t.replaceWith(tarjetaEvento(e, tpl));
  };

  if (e.seccion === "agenda") { t.querySelector(".publicado").remove(); t.querySelector(".novedad").hidden = true; }
  else configurarPublicado(t.querySelector(".publicado"), t, e);
  t.querySelector(".copiar").onclick = () => copiarEvento(e);
  if (e.seccion === "resultados" && window.Graficas) {
    const hecha = estado.graficasEq?.get(e.id);
    const g = boton(hecha ? "Seguir gráfica" : "Gráfica", async () => {
      g.disabled = true; await Graficas.abrirEvento({ ...e, bloques: sinPrevias(e) }, { medalla: tipoMedalla, textoIG: textoIG(e), compartida: !!estado.graficasEq });
      estado.tab = "graficas"; dibujar(); window.scrollTo({ top: 0 });
    });
    if (hecha) g.title = `La guardó ${Base.nombreDe(hecha.guardado_por)}`;
    g.classList.add("b-grafica");
    t.querySelector(".pie").insertBefore(g, t.querySelector(".pie .publicado"));
    if (window.Reel) t.querySelector(".pie").insertBefore(boton("Reel", () => { estado.tab = "reel"; dibujar(); Reel.desdeEvento(e.id); window.scrollTo({ top: 0 }); }), t.querySelector(".pie .publicado"));
  }
  // Web (v169): la agenda sube sola y los resultados suben al tocar "Publicado". Acá queda el botón para sacarlo o volver a ponerlo.
  if (window.Web?.conectado() && !e.eliminado && !e.vigilar && (e.seccion === "agenda" || estaPublicado(e) || Web.enWeb(e))) {
    const w = botonWeb(e); t.querySelector(".pie").insertBefore(w, t.querySelector(".pie .publicado") || null);
  }
  if (window.Web?.conectado() && e.seccion === "resultados" && (e.archivado || e.etiqueta === "publicable" || e.pasadoAPublicable)) {
    const previo = pedidosNota().find((p) => p.evento_id === e.id);
    const n = boton(previo ? "Ver la nota" : "Convertir en nota", async () => {
      const txt = n.textContent; n.disabled = true; n.textContent = "Escribiendo…";
      try {
        const r = await Web.notaDesdeDoc({ ...e, bloques: sinPrevias(e) }, { titulo: tituloLindo(e.evento || e.titulo), postAnterior: previo?.post });
        if (!r.repetida) {
          // el pedido a Claude: si no se puede guardar, la nota igual quedó creada
          try { await Base.agregarDato({ evento_id: "nota:" + e.id, evento_titulo: e.titulo.slice(0, 200), tipo: "dato", texto: "[NOTA] " + JSON.stringify({ evento_id: e.id, post: r.id }) }); }
          catch (err) { console.warn("pedido de nota", err); if (!r.claude) avisar("La nota quedó creada, pero no se pudo pedir la versión de Claude."); }
          avisar(r.claude ? "Nota escrita: agregale las fotos y revisala." : "Borrador listo. La versión de Claude aparece después de las 11:37 o de las 23:37.");
        }
        Web.abrirNota(r.id, r.status); estado.tab = "web"; dibujar(); window.scrollTo({ top: 0 });
      } catch (err) { avisar("No se pudo crear la nota: " + err.message); n.disabled = false; n.textContent = txt; }
    });
    t.querySelector(".pie").insertBefore(n, t.querySelector(".pie .publicado") || null);
  }
  if (e.seccion === "agenda" && !e.archivado && !e.eliminado && !e.multideportivo && !e.partes && !e.id.startsWith("ba:")) {
    const b = boton("Editar", () => {
      if (!window.Base?.activa()) return avisar("Entrá con tu mail (arriba a la izquierda) para editar");
      estado.editandoEn = e.id; estado.abiertos.add(e.id); const n = tarjetaEvento(e, tpl); t.replaceWith(n); n.querySelector(".editar-evento input")?.focus();
    });
    b.classList.add("b-editar"); t.querySelector(".pie").insertBefore(b, t.querySelector(".pie .publicado") || null);
  }
  if (!e.manual && !e.archivado && !e.delTracker && !e.id.startsWith("ba:")) botonEliminar(e, t);
  if (!e.archivado && e.etiqueta !== "agenda") selectorEstado(e, t);
  if (e.seccion === "agenda" || e.etiqueta === "en_curso") botonTransmision(e, t);
  if (e.manual) {
    const chip = document.createElement("span"); chip.className = "chip manual"; chip.textContent = "A mano";
    if (e.esMulti) { const m = document.createElement("span"); m.className = "chip manual"; m.textContent = "🏅 Multideportivo"; t.querySelector(".chips").append(m); }
    chip.title = "Lo cargó alguien desde el panel. Cuando el agente lo pase al Doc, queda el del Doc.";
    t.querySelector(".chips").append(chip);
    if (window.Base?.activa() && e.idBase) {
      const borrar = boton("Borrar", async () => {
        if (borrar.dataset.ok !== "1") { borrar.dataset.ok = "1"; borrar.textContent = "¿Seguro? Tocá de nuevo"; return; }
        try { await Base.borrarManual(e.idBase); avisar("Borrado"); } catch { avisar("No se pudo borrar"); }
      });
      borrar.className = "borrar";
      t.querySelector(".pie").append(borrar);
    }
  }
  // Tarjeta cerrada: solo lo principal (Copiar, Gráfica, A la web, Publicado, Pasar a Publicable). Transmisión, Estado, Eliminar,
  // Convertir en nota y Borrar aparecen al abrirla (antes eran 5-6 botones por tarjeta y se desarmaba la grilla).
  // En Agenda todavía no hay resultados para copiar: a la vista queda la transmisión y Copiar pasa a "al abrir".
  const principales = e.seccion === "agenda" ? ".b-tv, .b-web, .publicado" : ".copiar, .publicado, .b-grafica, .b-web, .pasar-publicable";
  if (!abierto) for (const b of t.querySelector(".pie")?.children || []) if (!b.matches(principales)) b.classList.add("secundario");

  return t;
}

// "Falta info" que ya completaron con "+ Agregar dato": se pasa a Publicable para todos (el agente cambia el título en el Doc)
// dónde se ve: si el evento ya tiene un link de transmisión lo abre; si no, busca en Google y abre "+ Agregar dato" → Transmisión para pegar el link
const ES_TRANSMISION = /youtube\.com|youtu\.be|twitch\.tv|olympics\.com\/.*(live|en-vivo|directo)|\btv\b|dsports|espn|tyc|deportv|disney|star\+|stream|en vivo|directo|transmisi/i;
// ¿el link lleva a donde se ve, o es la nota de donde salió el dato? (30/12) Vale YouTube/Twitch, la web de un canal o una dirección de vivo;
// las notas ("canal.com/noticias/…") no.
const CANAL_WEB = /(^|\.)(tycsports|tycsportsplay|deportv|dsports|dgo|directvgo|espn|disneyplus|foxsports|tvpublica|contar|cont|olympics|panamsportschannel|panamsports|paramountplus|flow|telefe|eltrecetv|redbull)\./i;
function esLinkTV(href) {
  let u; try { u = new URL(href); } catch { return false; }
  if (/(^|\.)(youtube\.com|youtu\.be|twitch\.tv|kick\.com)$/i.test(u.hostname)) return true;
  const ruta = u.pathname.toLowerCase();
  if (/^blog\.|noticias|diario|substack|wordpress/i.test(u.hostname) || /\/(notas?|noticias?|news|articulos?|articles?|blog|story|historia)\b|nid:?\d|\/20\d\d\/\d\d?\/|\.html?$/.test(ruta)) return false;
  if (CANAL_WEB.test(u.hostname)) return (ruta.split("/").filter(Boolean).at(-1) || "").split("-").length < 6; // "copa-davis-argentina-volvera-a-jugar…" es una nota
  return /\.tv$|(^|[./-])(tv|live|watch|stream(ing)?|play|en-?vivo|directo|channel)([./-]|$)/i.test(u.hostname + ruta);
}
function linkTransmision(e) {
  for (const b of e.bloques || []) {
    const txt = (b.partes || []).map((p) => p.t).join(" ");
    const conLink = (b.partes || []).find((p) => p.href && esLinkTV(p.href) && (ES_TRANSMISION.test(p.href) || /transmisi|c[oó]mo ver|en vivo|tv/i.test(txt)));
    if (conLink) return conLink.href;
    const m = /transmisi[oó]n:?[^\n]*?(https?:\/\/\S+)/i.exec(txt); if (m && esLinkTV(m[1])) return m[1];
  }
  return "";
}
function botonTransmision(e, t) {
  const link = linkTransmision(e);
  const b = boton(link ? "Ver transmisión" : "Buscar transmisión", () => {
    const q = `${e.evento || e.titulo.replace(/\s*\([^)]*\)\s*$/, "")} transmisión en vivo`;
    window.open(link || "https://www.google.com/search?q=" + encodeURIComponent(q), "_blank", "noopener");
    // si no había link: además abre "+ Agregar dato" en Transmisión para pegar el que encontraron (queda para todos)
    if (!link && window.Base?.activa()) {
      estado.agregandoEn = e.id;
      estado.borradorDato[e.id] = { ...(estado.borradorDato[e.id] || {}), tipo: "transmision" };
      const nueva = tarjetaEvento(e, $("#tpl-evento")); t.replaceWith(nueva);
      setTimeout(() => nueva.querySelector(".link-dato")?.focus(), 0);
    }
  });
  b.classList.add("b-tv");
  if (link) b.classList.add("con-tv");
  t.querySelector(".pie")?.insertBefore(b, t.querySelector(".pie .publicado") || null);
}

// "Estado ▾": pasar entre Publicable / Falta info / En curso (ej. se cargó como Publicable y faltaba info).
// Se guarda como marca [ESTADO] en la base; el panel lo muestra al toque y el agente cambia la etiqueta en el Doc.
const TXT_ESTADO = {
  publicable: "en el título poner PUBLICABLE (sacar \"(Necesito más info)\" o las fechas de en curso)",
  mas_info: "en el título poner (Necesito más info) en vez de PUBLICABLE: faltan datos, buscalos vos",
  en_curso: "en el título sacar PUBLICABLE / (Necesito más info) y poner las fechas entre paréntesis: sigue en curso",
};
function selectorEstado(e, t) {
  if (!window.Base?.activa()) return;
  const sel = document.createElement("select"); sel.className = "sel-estado"; sel.setAttribute("aria-label", "Cambiar estado");
  sel.innerHTML = ["publicable", "mas_info", "en_curso"].map((k) => `<option value="${k}"${k === e.etiqueta ? " selected" : ""}>${k === e.etiqueta ? "Estado: " : "Pasar a "}${ETIQUETAS[k]}</option>`).join("");
  sel.onchange = async () => {
    const nuevo = sel.value;
    if (nuevo === "publicable") {
      // ¿quedan partidos por jugar? (próximo partido en negrita, "Semis/Final vs…", "se juega(n) el…", "el sábado 5/12 a las…")
      const lineas = (e.bloques || []).map((b) => (b.partes || []).map((p) => p.t || "").join("")).filter(Boolean);
      const pend = lineas.filter((l) => !/^~/.test(l) && (/\b(semis?|final(es)?|4tos|cuartos|8vos|octavos|3er puesto|tercer puesto|repechaje)\s+(vs|contra|ante)\b/i.test(l)
        || /\bse\s+juega(n)?\b|\bjuega(n)?\s+(el|este|ma[ñn]ana)\b|\bpr[oó]ximo partido\b/i.test(l)));
      const ultimo = pend.at(-1);
      if (ultimo && !confirm(`Este evento todavía tiene partidos por jugar:\n\n"${ultimo.slice(0, 140)}"\n\n¿Pasarlo igual a Publicable? (Publicable = terminó todo el evento, todas las ramas)`)) { sel.value = e.etiqueta; return; }
    }
    sel.disabled = true;
    try {
      const vieja = e.cambioEstado || e.pasadoAPublicable;
      if (vieja && vieja.antes === nuevo && vieja.idBase) await Base.borrarDato(vieja.idBase); // volver a como estaba: se borra el cambio
      else for (const x of e.partes || [e]) await Base.agregarDato({ evento_id: x.id, evento_titulo: x.titulo, tipo: "correccion", texto: `[ESTADO] ${nuevo} — ${TXT_ESTADO[nuevo]}` });
      avisar(`Pasó a ${ETIQUETAS[nuevo]}`);
    } catch { sel.disabled = false; sel.value = e.etiqueta; avisar("No se pudo guardar. Probá de nuevo"); }
  };
  const pie = t.querySelector(".pie");
  pie.insertBefore(sel, pie.firstChild);
}

function botonPublicable(e, t) {
  if (!window.Base?.activa()) return;
  const volver = !!e.pasadoAPublicable;
  const antes = volver ? e.pasadoAPublicable.antes : e.etiqueta;
  const b = boton(volver ? `Volver a ${ETIQUETAS[antes] || "Falta info"}` : "✓ Pasar a Publicable", async () => {
    b.disabled = true;
    try {
      if (volver) {
        if (!e.pasadoAPublicable.idBase) { b.disabled = false; return avisar("El agente ya lo pasó en el Doc"); }
        await Base.borrarDato(e.pasadoAPublicable.idBase); avisar(`Volvió a ${ETIQUETAS[antes] || "Falta info"}`);
      } else {
        await Base.agregarDato({ evento_id: e.id, evento_titulo: e.titulo, tipo: "correccion",
          texto: antes === "en_curso"
            ? "[PUBLICABLE] Ya se puede publicar aunque siga en curso: en el título cambiar (EN CURSO) por PUBLICABLE y seguir actualizándolo"
            : "[PUBLICABLE] Ya está completo: en el título cambiar (Necesito más info) por PUBLICABLE" });
        avisar("Pasó a Publicable");
      }
    } catch { b.disabled = false; avisar("No se pudo guardar. Probá de nuevo"); }
  });
  b.className = volver ? "borrar" : "pasar-publicable";
  const pie = t.querySelector(".pie");
  pie.insertBefore(b, pie.firstChild);
}

// "Eliminar" (eventos del Doc): se oculta para todos y el agente lo saca del Doc en la próxima vuelta
function botonEliminar(e, t) {
  if (e.eliminado) {
    const chip = document.createElement("span"); chip.className = "chip eliminado"; chip.textContent = "Eliminado";
    t.querySelector(".chips").append(chip); t.classList.add("ya-publicado");
  }
  if (!window.Base?.activa()) return;
  const b = boton(e.eliminado ? "Recuperar" : "Eliminar", async () => {
    if (e.eliminado) {
      if (!e.eliminado.idBase) return avisar("El agente ya lo está sacando del Doc");
      try { await Base.borrarDato(e.eliminado.idBase); avisar("Recuperado"); } catch { avisar("No se pudo recuperar"); }
      return;
    }
    if (b.dataset.ok !== "1") { b.dataset.ok = "1"; b.textContent = "¿Seguro? Tocá de nuevo"; setTimeout(() => { b.dataset.ok = ""; b.textContent = "Eliminar"; }, 4000); return; }
    b.disabled = true;
    try { for (const x of e.partes || [e]) await Base.agregarDato({ evento_id: x.id, evento_titulo: x.titulo, tipo: "correccion", texto: "[ELIMINAR] Sacar este evento del Doc" }); avisar("Eliminado (se puede recuperar con \"Mostrar publicados y eliminados\")"); }
    catch (err) { b.disabled = false; avisar(/check constraint|violates|does not exist/.test(err.message || "") ? "Falta activar esto en la base (avisale a Martín)" : "No se pudo eliminar. Probá de nuevo"); }
  });
  b.className = "borrar";
  t.querySelector(".pie").append(b);
}

const MESES = /\(Creo\)/g;
// "récord/records" siempre en MAYÚSCULA y negrita (Martín, 3/12)
// solo récords de verdad (argentino, nacional, sudamericano, mundial, olímpico, personal… o "nuevo/batió/rompió el récord"),
// no el "récord" de esgrima (victorias-derrotas en la fase de grupos)
const RE_RECORD = /((?:(?:nuevo|nueva|bati[oó]|rompi[oó]|super[oó]|igual[oó]|estableci[oó]|marc[oó])\s+(?:el\s+|un\s+|su\s+)?)r[eé]cords?|r[eé]cords?(?=\s+(?:argentin|nacional|sudamerican|panamerican|american|continental|mundial|ol[ií]mpic|paral[ií]mpic|personal|juvenil|junior|del campeonato|de los juegos|hist[oó]ric|de la competencia|del torneo|de pista|de campeonato)))/gi;
const recordMayus = (t) => String(t || "").replace(RE_RECORD, (w) => w.replace(/r[eé]cords?/i, (r) => (/s$/i.test(r) ? "RÉCORDS" : "RÉCORD")));
function partirRecords(partes) {
  return partes.flatMap((p) => p.href || !RE_RECORD.test(p.t || "") ? [p] : String(p.t).split(RE_RECORD).filter(Boolean).flatMap((t) => (new RegExp(`^${RE_RECORD.source}$`, "i").test(t)
    ? [{ ...p, t: t.replace(/r[eé]cords?$/i, "") }, { ...p, t: /s$/i.test(t) ? "RÉCORDS" : "RÉCORD", b: true }].filter((x) => x.t)
    : [{ ...p, t }])));
}
function renderPartes(partes, destino) {
  partes = partirRecords(partes);
  for (const p of partes) {
    let nodo;
    if (p.href) {
      nodo = document.createElement("a");
      nodo.href = p.href; nodo.target = "_blank"; nodo.rel = "noopener";
      nodo.textContent = nombreLink(p.href);
      nodo.className = "link-en-texto";
    } else {
      nodo = document.createElement(p.b ? "strong" : "span");
      // "(Creo)" se resalta para que salte a la vista
      const trozos = p.t.split(MESES);
      trozos.forEach((tr, i) => {
        nodo.append(tr);
        if (i < trozos.length - 1) { const c = document.createElement("em"); c.className = "creo"; c.textContent = "(Creo)"; nodo.append(c); }
      });
    }
    if (p.c) nodo.classList.add("c-" + p.c);
    // DORADA / PLATEADA / BRONCE en negrita, con el color de su medalla
    if (p.b && !p.href) { const m = tipoMedalla([p]); if (m && /DORAD|PLATEAD|BRONCE|\bORO\b|\bPLATA\b/.test(p.t)) nodo.classList.add("med-" + m.clave); }
    destino.append(nodo);
  }
}

function renderBloques(bloques) {
  const out = [];
  let links = null;
  for (const b of bloques) {
    if (b.tipo === "link") {
      // los links seguidos se agrupan en una fila de botoncitos: "Resultado · afa.com.ar"
      if (!links) { links = document.createElement("div"); links.className = "links"; out.push(links); }
      const href = b.partes.find((p) => p.href)?.href;
      const resto = b.partes.filter((p) => !p.href).map((p) => p.t).join("").trim().replace(/^\(|\)$/g, "");
      const a = document.createElement("a");
      a.href = href; a.target = "_blank"; a.rel = "noopener"; a.className = "link-fuente";
      a.innerHTML = `<b>${escapar(resto || "Link")}</b> <span>${escapar(nombreLink(href))}</span>`;
      links.append(a);
      continue;
    }
    links = null;
    if (b.tipo === "espacio") { const d = document.createElement("div"); d.className = "espacio"; out.push(d); continue; }
    const el = document.createElement(b.tipo === "sub" ? "h4" : "p");
    renderPartes(b.partes, el);
    if (b.agregado) {
      el.classList.add("agregado");
      el.title = "Agregado desde el panel: en la próxima vuelta el agente lo pasa al Doc";
      el.insertAdjacentHTML("afterbegin", `<span class="marca-dato">✍️</span> `);
      if (window.Base?.activa() && b.idBase) {
        const x = document.createElement("button"); x.className = "quitar-dato"; x.textContent = "×"; x.title = "Borrar este dato";
        x.onclick = async () => { try { await Base.borrarDato(b.idBase); avisar("Dato borrado"); } catch { avisar("No se pudo borrar"); } };
        el.append(x);
      }
    }
    out.push(el);
  }
  return out;
}

function nombreLink(href) {
  try {
    const u = new URL(href);
    const dom = u.hostname.replace(/^www\./, "");
    if (dom === "instagram.com") return "@" + u.pathname.split("/").filter(Boolean)[0];
    return dom;
  } catch { return "link"; }
}

// ---------- copiar para Instagram ----------
// Arma el texto listo para pegar en el posteo: sin links de fuentes, con emojis y hashtags.
// Lo que está en gris (ya publicado) no se copia, así en un evento en curso solo sale lo nuevo.
// El emoji sale de lo que está en negrita (la medalla del argentino), no de los rivales ("oro para X").
function sinAcentos(t) { return t.normalize("NFD").replace(/[̀-ͯ]/g, ""); }
function hashtag(t) {
  const limpio = sinAcentos(String(t || "")).replace(/\(.*?\)/g, " ").replace(/[^A-Za-z0-9 ]/g, " ").trim();
  if (!limpio) return "";
  return "#" + limpio.split(/\s+/).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join("");
}
// Hashtags que tienen que ver con el evento: deporte, nombre del torneo y tipo de torneo + deporte.
const TIPOS = [
  [/JUEGOS OLIMPICOS DE LA JUVENTUD/, "JuegosOlimpicosDeLaJuventud"], [/JUEGOS PARALIMPICOS/, "JuegosParalimpicos"],
  [/JUEGOS OLIMPICOS/, "JuegosOlimpicos"], [/PARAPANAMERICANO/, "Parapanamericanos"],
  [/JUEGOS PANAMERICANOS/, "JuegosPanamericanos"], [/JUEGOS (SURAMERICANOS|SUDAMERICANOS|ODESUR)/, "JuegosSuramericanos"],
  [/WORLD GAMES/, "TheWorldGames"],
  [/MUNDIAL|CAMPEONATO DEL MUNDO|WORLD CHAMPIONSHIP/, "Mundial"], [/COPA DEL MUNDO|WORLD CUP/, "CopaDelMundo"],
  [/PANAMERICANO|AMERICAS CHAMPIONSHIP/, "Panamericano"], [/SUDAMERICANO|SURAMERICANO/, "Sudamericano"],
  [/GRAND PRIX/, "GrandPrix"], [/GRAND SLAM/, "GrandSlam"],
];
function hashtagsEvento(e, extra = []) {
  const titulo = sinAcentos((e.titulo || "").toUpperCase());
  const dep = hashtag(e.deporte).slice(1);
  const tags = [...extra];
  if (dep) tags.push("#" + dep);
  for (const [re, nombre] of TIPOS) {
    if (!re.test(titulo)) continue;
    tags.push("#" + nombre + (nombre.startsWith("Juegos") || nombre === "TheWorldGames" || !dep ? "" : dep));
    break;
  }
  // nombre propio del torneo (lo que va antes de " EN "), si es corto: #Finalissima, #MundialFip
  const nombre = (e.evento || "").split(/ EN | DE LA | - /i)[0].replace(/\(.*?\)/g, "").trim();
  const generico = /^(CAMPEONATO|COPA|WORLD CUP|MUNDIAL$|TORNEO|CIERRE)/i.test(sinAcentos(nombre));
  if (nombre && !generico && nombre.split(/\s+/).length <= 4) tags.push(hashtag(nombre));
  const lista = [...new Set(tags.filter((t) => t && t.length > 2))].slice(0, 4);
  return lista.length ? lista : ["#DeporteArgentino"];
}
function emojiDe(linea) {
  const t = sinAcentos(linea.toUpperCase());
  if (/CAMPEO?N|CAMPEONA|CAMPEONES/.test(t) && !/SUBCAMPE/.test(t)) return "🏆 ";
  if (/DORADA|\bORO\b/.test(t)) return "🥇 ";
  if (/PLATEADA|\bPLATA\b|SUBCAMPE/.test(t)) return "🥈 ";
  if (/BRONCE/.test(t)) return "🥉 ";
  if (/CLASIFICO|CLASIFICARON/.test(t)) return "✅ ";
  return "";
}
// nombres que ya tuvieron su Instagram en el Doc (data/instagram.json): se etiquetan solos
const sinAcento = (s) => s.replace(/[áéíóúüÁÉÍÓÚÜ]/g, (c) => "aeiouuAEIOUU"["áéíóúüÁÉÍÓÚÜ".indexOf(c)]); // mismo largo: sirve para ubicar el texto
function etiquetar(txt) {
  txt = txt.normalize("NFC");
  // dos con el mismo nombre (ej. dos atletas): gana el que tiene el deporte/disciplina que aparece en el evento; si no se puede saber, no se etiqueta
  const ctx = sinTildes(estado.ctxIG || "") + " " + sinTildes(txt);
  const palabras = (s) => sinTildes(s || "").split(/[^a-z0-9]+/).filter((w) => w.length > 3);
  const elegidos = (estado.homonimos || []).map(([nombre, lista]) => {
    const puntos = lista.map((x) => palabras(x.disciplina).filter((w) => ctx.includes(w)).length * 2 + palabras(x.deporte).filter((w) => ctx.includes(w)).length);
    const mejor = Math.max(...puntos);
    return mejor > 0 && puntos.filter((p) => p === mejor).length === 1 ? [nombre, lista[puntos.indexOf(mejor)].usuario] : null;
  }).filter(Boolean);
  for (const [nombre, usuario] of [...(estado.instagram || []), ...elegidos]) {
    if (txt.includes("@" + usuario)) continue;
    const i = sinAcento(txt).indexOf(sinAcento(nombre)); // "Nicolas Pretto" en la planilla = "Nicolás Pretto" en el Doc
    if (i < 0) continue;
    const fin = i + nombre.length;
    if (/[\p{L}]/u.test(txt[fin] || "") || (i > 0 && /[\p{L}]/u.test(txt[i - 1]))) continue;
    txt = txt.slice(0, fin) + ` (@${usuario})` + txt.slice(fin);
  }
  return txt;
}
function federacionesDe(deporte) {
  const d = sinTildes(deporte);
  if (!d) return [];
  const todas = Object.entries(estado.federaciones || {});
  const igual = todas.filter(([dep]) => sinTildes(dep) === d);
  if (igual.length) return [...new Set(igual.flatMap(([, u]) => u))];
  // "Hockey" vs "Hockey sobre Cesped": solo si hay una sola federación posible (si no, no se adivina)
  const parecidas = [...new Set(todas.filter(([dep]) => { const x = sinTildes(dep); return d.startsWith(x + " ") || x.startsWith(d + " "); }).flatMap(([, u]) => u))];
  return parecidas.length === 1 ? parecidas : [];
}
function lineaIG(partes, incluirGris) {
  let txt = "";
  for (const p of partes) {
    if (p.c === "gris" && !incluirGris) continue;
    if (p.href) {
      try {
        const u = new URL(p.href);
        if (u.hostname.replace(/^www\./, "") === "instagram.com") { txt += "@" + u.pathname.split("/").filter(Boolean)[0]; continue; }
      } catch {}
      continue; // los demás links (fuentes) no van
    }
    txt += p.t;
  }
  return etiquetar(txt
    .replace(/\(\s*\)/g, ""))                      // paréntesis que quedaron vacíos al sacar el link
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
// incluirGris: en los eventos comunes se postea el torneo completo al final, así que va todo.
// En los multideportivos (posteo diario) lo gris ya se publicó y no se repite.
// Instagram corta en 2200 caracteres: se recortan párrafos del final (nunca la cabecera ni los hashtags) y se avisa
const TOPE_IG = 2200;
function limiteIG(txt) {
  if (txt.length <= TOPE_IG) return txt;
  // se arma de entrada por debajo de 2200: primero salen los renglones menos importantes (de abajo hacia arriba),
  // nunca medallas, campeones, récords, clasificaciones ni finales; tampoco la cabecera, menciones o hashtags.
  const lineas = txt.split("\n");
  const peso = (l, i) => {
    if (i < 2 || /^[#@]/.test(l.trim()) || !l.trim()) return 9;
    if (/🥇|🥈|🥉|DORAD|PLATEAD|BRONCE|CAMPE[OÓ]N|R[EÉ]CORD|CLASIFIC|FINAL|PODIO|SUBCAMPE/i.test(l)) return 8;
    if (/\b[1-8]\s*[°º]|\b(semi|4tos|cuartos|8vos|octavos)\b/i.test(l)) return 5;
    return 2;
  };
  const vivos = lineas.map((l, i) => ({ l, i, p: peso(l, i) }));
  let largo = txt.length, sacados = 0;
  for (const nivel of [2, 5, 8]) {
    for (let k = vivos.length - 1; k >= 0 && largo > TOPE_IG - 60; k--) {
      if (vivos[k].p === nivel) { largo -= vivos[k].l.length + 1; vivos.splice(k, 1); sacados++; }
    }
    if (largo <= TOPE_IG - 60) break;
  }
  let out = vivos.map((x) => x.l).join("\n").replace(/\n{3,}/g, "\n\n");
  return out.length > TOPE_IG ? out.slice(0, TOPE_IG - 1).replace(/\s+\S*$/, "") + "…" : out;
}
// Evento PUBLICABLE (terminado): fuera las líneas de "previa" que dejó el Doc mientras se jugaba ("Compiten…", "X e Y arrancan en semis",
// "juega mañana") y los subtítulos que quedan vacíos. Así el copy y la gráfica muestran solo los resultados.
const RE_PREVIA = /^(compiten?|participan?|debutan?|arrancan?|juegan?|jugar[aá]n?|competir[aá]n?|estar[aá]n?|se presentan?|van? a |correr[aá]n?|disputar[aá]n?|pr[oó]xim[oa]s? (partido|ronda|serie|fecha)|se juegan?)\b|\barrancan? (en|desde) (la |las |los )?(semis|semifinal|cuartos|octavos|final|repechaje|ronda)/i;
// "Final vs Brasil el jueves 12/11 a las 15hs" (próximo partido en negrita): también es previa
const RE_PROXIMO = /^(la\s+)?(final|semis?|semifinal|4tos|cuartos|8vos|octavos|repechaje|bronce|3er puesto|tercer puesto)\s+(vs\.?|ante|contra)\s.*\b(el|hoy|mañana|a las|\d{1,2}[:.]\d{2}|\d{1,2}\s*hs)\b/i;
// evento terminado: lo que el Doc escribió en presente o futuro pasa a pasado
// ("ganó en semis y jugará la final" + el dato de la final → queda solo "ganó en semis"; "es la primera vez que compite" → "fue la primera participación")
const A_PASADO = [
  [/\s*[,;]?\s*(y\s+|donde\s+|en (la|el) que\s+)?(ahora\s+)?(jugar[aá]n?|disputar[aá]n?|enfrentar[aá]n?|buscar[aá]n?|definir[aá]n?|ir[aá]n?\s+por|va(n)?\s+a\s+(jugar|disputar|ir\s+por|buscar|enfrentar)|se\s+medir[aá]n?)(?=\s|$|[.,;])[^.]*/gi, ""],
  [/\b([Ee])s la primera vez que/g, (m, e) => (e === "E" ? "F" : "f") + "ue la primera vez que"],
  [/\bla primera vez que (compiten?|participan?|juegan?|est[aá]n?)\s+(en\s+(el|la|los|las)\s+\S+\s+)?/g, "la primera participación de "],
  [/\b([Ee])s la (\S+) edici[oó]n/g, (m, e, n) => (e === "E" ? "F" : "f") + `ue la ${n} edición`],
  [/\b([Ee])st[aá]n? en el (grupo|zona)/gi, (m, e, g) => (e === "E" ? "I" : "i") + `ntegró el ${g}`],
  [/\b([Cc])ompite(n)? en\b/g, (m, c, n) => (c === "C" ? "C" : "c") + `ompitió${n ? "eron" : ""} en`.replace("ióeron", "ieron")],
];
function aPasado(t) { for (const [re, a] of A_PASADO) t = t.replace(re, a); return t.replace(/\s+([.,;])/g, "$1").replace(/[,;]\s*$/, ""); }
function sinPrevias(e) {
  if (e.sinViejo) return e.bloques || []; // ya pasó por acá
  // lo nuevo pisa a lo viejo: "X compite el sábado en slalom gigante" se va si más abajo está cómo le fue (previas.js)
  const { bloques: frescos, sacadas } = window.Previas?.sacar(e.bloques || []) || { bloques: e.bloques || [], sacadas: [] };
  estado.sacadasIG = sacadas;
  const subsVacios = (bl) => bl.filter((b, i) => { // subtítulo sin texto debajo (hasta el próximo subtítulo) → afuera
    if (b.tipo !== "sub") return true;
    for (let j = i + 1; j < bl.length && bl[j].tipo !== "sub"; j++) if (bl[j].tipo === "texto") return true;
    return false;
  });
  if (e.etiqueta !== "publicable" && e.estado !== "publicable") return sacadas.length ? subsVacios(frescos) : frescos;
  const texto = (b) => (b.partes || []).map((p) => p.t).join("").trim();
  const bl = frescos.filter((b) => !(b.tipo === "texto" && !b.agregado && (RE_PREVIA.test(texto(b)) || RE_PROXIMO.test(texto(b)))))
    .map((b) => b.tipo !== "texto" ? b : { ...b, partes: (b.partes || []).map((p) => p.href ? p : { ...p, t: aPasado(p.t) }).filter((p) => p.href || p.t.trim()) })
    .filter((b) => b.tipo !== "texto" || texto(b));
  return subsVacios(bl);
}
// copy para una gráfica hecha de cero (Gráficas → "Armar copy"): mismas reglas que el de los eventos (@, emojis, hashtags, tope 2200)
window.copyLibre = ({ deporte = "", torneo = "", lineas = [] }) => textoIG({ deporte: nombreDeporte(deporte), evento: torneo || deporte || "Argentina Dorada", titulo: torneo,
  bloques: lineas.map((t) => ({ tipo: "texto", partes: [{ t, b: /DORAD|PLATEAD|BRONCE|CAMPE[OÓ]N|R[EÉ]CORD/i.test(t) }] })) });
function textoIG(e, { cabecera, hashtags, incluirGris = true } = {}) {
  e = { ...e, bloques: sinPrevias(e), sinViejo: true };
  const lineas = [];
  lineas.push(cabecera || `🇦🇷 ${e.deporte ? e.deporte.toUpperCase() + " | " : ""}${(e.evento || e.titulo).toUpperCase()}`);
  if (e.fechas) lineas.push(`🗓️ ${e.fechas}`);
  lineas.push("");
  let sub = "";
  for (const b of e.bloques || []) {
    if (b.tipo === "link") continue;
    if (b.tipo === "espacio") { if (lineas.at(-1) !== "") lineas.push(""); continue; }
    if (b.tipo === "sub") sub = (b.partes || []).map((p) => p.t).join("");
    estado.ctxIG = [e.deporte, e.titulo, e.evento, sub].join(" "); // para elegir entre homónimos
    const t = lineaIG(b.partes, incluirGris);
    if (!t) continue;
    if (b.tipo === "sub") { if (lineas.at(-1) !== "") lineas.push(""); lineas.push(`▪️ ${t.toUpperCase()}`); }
    else lineas.push(emojiDe(b.partes.filter((p) => p.b && (incluirGris || p.c !== "gris")).map((p) => p.t).join(" ")) + t);
  }
  while (lineas.at(-1) === "") lineas.pop();
  // federación del deporte (planilla de etiquetas): va siempre al final, aunque no aparezca en el texto
  const feds = federacionesDe(e.deporte).filter((u) => !lineas.join(" ").includes("@" + u));
  if (feds.length) lineas.push("", feds.map((u) => "@" + u).join(" "));
  const tags = hashtags || hashtagsEvento(e);
  if (tags.length) lineas.push("", tags.join(" "));
  return limiteIG(recordMayus(lineas.join("\n")));
}
async function copiarTexto(texto, aviso = "Copiado para Instagram") {
  if (/instagram|IG/i.test(aviso) && texto.length > TOPE_IG) { texto = limiteIG(texto); aviso += " (recortado a 2200 caracteres, el máximo de IG)"; }
  try { await navigator.clipboard.writeText(texto); avisar(aviso); } catch { avisar("No se pudo copiar"); }
}
// Crear Reel: eventos para elegir y el texto del posteo de cada uno (el mismo que da "Copiar para IG")
window.eventosParaReel = () => {
  const f = (e) => ({ id: e.id, nombre: `${e.deporte ? nombreDeporte(e.deporte) + ": " : ""}${tituloLindo(e.evento || e.titulo)}` });
  const res = estado.eventos.filter((e) => e.seccion === "resultados" && !e.eliminado && !e.vencido && !e.multideportivo), porNombre = (a, b) => a.nombre.localeCompare(b.nombre, "es");
  return { "Resultados sin publicar": res.filter((e) => !estaPublicado(e)).map(f).sort(porNombre), "Resultados publicados": res.filter(estaPublicado).map(f).sort(porNombre), "Agenda": eventosDe("agenda", false).filter((e) => !e.eliminado && !e.multideportivo).map(f).sort(porNombre) };
};
window.eventoParaReel = (id) => {
  const e = estado.eventos.find((x) => x.id === id); if (!e) return null;
  const evento = tituloLindo(e.evento || e.titulo), deporte = e.deporte ? nombreDeporte(e.deporte) : "";
  return { nombre: (deporte ? deporte + ": " : "") + evento, deporte, evento, texto: textoIG(e) };
};
function copiarEvento(e, opciones) {
  const t = textoIG(e, opciones), n = (estado.sacadasIG || []).length; // avisa si dejó afuera algo que ya quedó viejo
  if (n) console.info("Fuera del copy:", estado.sacadasIG);
  return copiarTexto(t, "Copiado para Instagram" + (n ? ` (sin ${n === 1 ? "1 línea que quedó vieja" : n + " líneas que quedaron viejas"})` : ""));
}

// ---------- multideportivos (Dakar 2026, Lima 2027…) ----------
function dibujarMulti(lista) {
  lista.classList.add("modo-multi");
  if (estado.tab === "m:prox") {
    const todos = multiProximos();
    lista.innerHTML = `<section class="multi-cab"><p class="chip agenda">Próximos multideportivos</p>
      <p class="ayuda">Ordenados por fecha. Cuando uno arranca, pasa a su propia pestaña con el día a día.</p></section>`;
    todos.forEach((e, i) => {
      const nombre = e.titulo.replace(/\s*\([^)]*\)\s*$/, "");
      const c = document.createElement("details"); c.className = "prox-multi"; if (i === 0) c.open = true;
      c.innerHTML = `<summary><b>${escapar(nombre)}</b><span class="fechas">${escapar(e.fechas || "")}</span>${e.manual ? `<span class="chip manual">A mano · el agente lo pasa al Doc en la próxima vuelta</span>` : ""}</summary>`;
      if (e.bloques.length) { const d = document.createElement("div"); d.className = "detalle suelto"; d.append(...renderBloques(e.bloques)); c.append(d); }
      lista.append(c);
    });
    return;
  }
  const e = estado.eventos.find((x) => "m:" + x.id === estado.tab);
  const m = e.multi;
  const vista = estado.multiVista || (m.dias.length ? "dia" : "deporte");

  const cab = document.createElement("section");
  cab.className = "multi-cab";
  cab.innerHTML = `<div class="chips"><span class="chip ${e.etiqueta}">${ETIQUETAS[e.etiqueta]}</span></div>
    <h2>${escapar(m.nombre)}</h2><p class="fechas">${escapar(e.fechas || "")}</p>`;
  if (m.medallero) { const p = document.createElement("p"); p.className = "medallero"; renderPartes(m.medallero, p); cab.append(p); }
  const sw = document.createElement("div");
  sw.className = "chips-filtro";
  sw.innerHTML = `<button data-v="dia">Por día</button><button data-v="deporte">Por deporte</button><button data-v="medallas">🏅 Solo medallas</button>`;
  sw.querySelectorAll("button").forEach((b) => {
    b.classList.toggle("activo", b.dataset.v === vista);
    b.onclick = () => { estado.multiVista = b.dataset.v; estado.multiSel = null; estado.multiBusca = ""; estado.filtroMedalla = ""; dibujar(); };
  });
  cab.append(sw);
  lista.append(cab);

  if (m.resumen_final) lista.append(cajaFinal(e));
  if (m.general.length) { const g = cajaMulti(e, "general", "Info general", m.general, { cerrada: true, sinPublicar: true }); g.classList.add("info-general"); lista.append(g); }

  if (vista === "medallas") return dibujarMedallas(lista, e);

  if (vista === "dia") {
    if (!m.dias.length) {
      lista.append(Object.assign(document.createElement("p"), { className: "vacio",
        textContent: "El agente empieza a ordenar este evento día por día desde su próxima vuelta. Mientras tanto, mirá 'Por deporte'." }));
      return;
    }
    const sel = m.dias.find((d) => d.titulo === estado.multiSel) || m.dias[0];
    lista.append(selector(m.dias.map((d) => d.titulo), sel.titulo, (t) => t.replace(/^D[IÍ]A\b\s*/i, "Día ").replace(/^D[IÍ]AS ANTERIORES/i, "Días anteriores")));
    lista.append(buscadorDeporte("Buscar deporte en este día…"));
    const r = sel.resumen;
    const q = normBusca(estado.multiBusca);
    if (!q) {
      if (r.destacados.length || r.posteo) lista.append(cajaResumen(e, sel));
      else lista.append(Object.assign(document.createElement("p"), { className: "ayuda pendiente", textContent: "El resumen del día aparece cuando termina la jornada." }));
    }
    const deps = sel.deportes.filter((dep) => !q || normBusca(dep.nombre).includes(q));
    if (!deps.length) lista.append(Object.assign(document.createElement("p"), { className: "vacio", textContent: "Ese deporte no compitió este día." }));
    for (const dep of deps) lista.append(cajaMulti(e, sel.titulo + "|" + dep.nombre, dep.nombre, dep.bloques, { sub: sel.titulo }));
  } else {
    if (!m.deportes.length) { lista.append(Object.assign(document.createElement("p"), { className: "vacio", textContent: "Todavía no hay deportes cargados." })); return; }
    const q = normBusca(estado.multiBusca);
    // "General" ya está en el día a día y arriba en "Info general": no va como deporte
    const opciones = m.deportes.filter((d) => normBusca(d.nombre) !== "general" && (!q || normBusca(d.nombre).includes(q)));
    lista.append(buscadorDeporte("Buscar deporte…"));
    if (!opciones.length) { lista.append(Object.assign(document.createElement("p"), { className: "vacio", textContent: "No hay ningún deporte con ese nombre." })); return; }
    const sel = opciones.find((d) => d.nombre === estado.multiSel) || opciones[0];
    lista.append(selector(opciones.map((d) => d.nombre), sel.nombre));
    for (const d of sel.dias) lista.append(cajaMulti(e, (d.dia || "") + "|" + sel.nombre, d.dia ? d.dia.replace(/^D[IÍ]A\b\s*/i, "Día ").replace(/^D[IÍ]AS ANTERIORES/i, "Días anteriores") : sel.nombre, d.bloques, { sub: sel.nombre }));
  }
}

// ---------- "Solo medallas": junta las medallas argentinas de todos los deportes ----------
// Sale de lo que ya escribe el agente: una línea con la medalla en negrita = una medalla.
const MEDALLAS = [
  { clave: "oro", titulo: "Oro", emoji: "🥇", re: /DORAD|\bORO\b|CAMPEO?N(A|ES|AS)?\b/ },
  { clave: "plata", titulo: "Plata", emoji: "🥈", re: /PLATEAD|\bPLATA\b|SUBCAMPE/ },
  { clave: "bronce", titulo: "Bronce", emoji: "🥉", re: /BRONCE/ },
];
function tipoMedalla(partes) {
  const negrita = sinAcentos(partes.filter((p) => p.b).map((p) => p.t).join(" ").toUpperCase());
  if (!negrita) return null;
  // primero plata (para que "SUBCAMPEÓN" no cuente como oro)
  for (const k of ["plata", "bronce", "oro"]) {
    const m = MEDALLAS.find((x) => x.clave === k);
    if (m.re.test(negrita) && !(k === "oro" && /SUBCAMPE/.test(negrita))) return m;
  }
  return null;
}
function juntarMedallas(m) {
  const vistas = new Set(), lista = [];
  for (const dep of m.deportes) {
    for (const d of dep.dias) {
      for (const b of d.bloques) {
        // "sub" adentro de un deporte = línea de dato en negrita (ej. "Bronce vs Canadá 36-5")
        if (b.tipo !== "texto" && b.tipo !== "sub") continue;
        const med = tipoMedalla(b.partes);
        if (!med) continue;
        const clave = b.partes.map((p) => p.t).join("").trim();
        if (vistas.has(clave)) continue;
        vistas.add(clave);
        lista.push({ med, deporte: dep.nombre, dia: d.dia, partes: b.partes });
      }
    }
  }
  return lista;
}
function dibujarMedallas(lista, e) {
  const todas = juntarMedallas(e.multi);
  const cuenta = Object.fromEntries(MEDALLAS.map((x) => [x.clave, todas.filter((t) => t.med.clave === x.clave).length]));
  const oficial = estado.medalleros?.[e.multi.nombre];
  const filtro = estado.filtroMedalla || "";

  // fichas de arriba: se tocan para ver solo esa medalla (Total = todas)
  const fichas = document.createElement("section");
  fichas.className = "medallas-total";
  const ficha = (clave, emoji, num, titulo, extra = "") => {
    const b = document.createElement("button");
    b.className = (clave ? "" : "total ") + (filtro === clave ? "activa" : "");
    b.innerHTML = `${emoji ? `<span class="emoji">${emoji}</span>` : ""}<b>${num}</b><span>${titulo}</span>${extra}`;
    b.onclick = () => { estado.filtroMedalla = filtro === clave ? "" : clave; dibujar(); };
    return b;
  };
  for (const x of MEDALLAS) {
    const of = oficial ? oficial[x.clave] : null;
    fichas.append(ficha(x.clave, x.emoji, cuenta[x.clave], x.titulo,
      of != null && of !== cuenta[x.clave] ? `<small class="dif">Oficial: ${of}</small>` : ""));
  }
  fichas.append(ficha("", "", todas.length, "Total",
    oficial && oficial.total !== todas.length ? `<small class="dif">Oficial: ${oficial.total}</small>` : ""));
  lista.append(fichas);

  // aviso: comparación con el medallero oficial
  const aviso = document.createElement("p");
  aviso.className = "ayuda pendiente";
  if (oficial) {
    const falta = oficial.total - todas.length;
    aviso.innerHTML = falta === 0
      ? `✅ Coincide con el <a href="${escapar(oficial.fuente)}" target="_blank" rel="noopener">medallero oficial</a>.`
      : falta > 0
        ? `⚠️ El <a href="${escapar(oficial.fuente)}" target="_blank" rel="noopener">medallero oficial</a> tiene ${falta} medalla${falta > 1 ? "s" : ""} más de las que cargó el agente: falta${falta > 1 ? "n" : ""} cargar en el Doc.`
        : `⚠️ El agente cargó ${-falta} medalla${-falta > 1 ? "s" : ""} más que el <a href="${escapar(oficial.fuente)}" target="_blank" rel="noopener">medallero oficial</a> (puede ser una repetida o una "(Creo)").`;
    aviso.classList.toggle("alerta", falta !== 0);
  } else {
    aviso.textContent = "Contadas desde lo que escribió el agente (una línea con la medalla en negrita = una medalla). Todavía no se pudo leer el medallero oficial.";
  }
  lista.append(aviso);
  lista.append(buscadorDeporte("Buscar deporte o deportista…"));

  if (!todas.length) { lista.append(Object.assign(document.createElement("p"), { className: "vacio", textContent: "Todavía no hay medallas." })); return; }
  const q = normBusca(estado.multiBusca);
  let hubo = false;
  for (const x of MEDALLAS) {
    if (filtro && filtro !== x.clave) continue;
    const items = todas.filter((t) => t.med.clave === x.clave &&
      (!q || normBusca(t.deporte + " " + t.partes.map((p) => p.t).join("")).includes(q)));
    if (!items.length) continue;
    hubo = true;
    const caja = document.createElement("article");
    caja.className = "evento caja-medallas abierto " + x.clave;
    caja.innerHTML = `<div class="cabeza-fija"><span class="titulo">${x.emoji} ${x.titulo} · ${items.length}</span></div>`;
    const det = document.createElement("div");
    det.className = "detalle";
    for (const it of items) {
      const fila = document.createElement("div");
      fila.className = "fila-medalla";
      fila.innerHTML = `<span class="chip deporte">${escapar(it.deporte)}</span>${it.dia ? `<span class="dia-medalla">${escapar(it.dia.replace(/^D[IÍ]A\b\s*/i, "Día ").replace(/^D[IÍ]AS ANTERIORES/i, "Días anteriores").split(" - ")[0])}</span>` : ""}`;
      const p = document.createElement("p");
      renderPartes(it.partes.filter((r) => !r.href), p);
      fila.append(p);
      det.append(fila);
    }
    caja.append(det);
    lista.append(caja);
  }
  if (!hubo) lista.append(Object.assign(document.createElement("p"), { className: "vacio", textContent: "No hay medallas con ese filtro." }));
  const pie = document.createElement("div");
  pie.className = "pie suelto";
  pie.append(boton("Copiar medallero para IG", () => copiarTexto(textoMedallasIG(e, todas, cuenta, oficial))));
  lista.append(pie);
}
function textoMedallasIG(e, todas, cuenta, oficial) {
  // si hay medallero oficial, el total sale de ahí
  const c = oficial || { ...cuenta, total: todas.length };
  const l = [`🇦🇷 ${e.multi.nombre.toUpperCase()} | MEDALLERO ARGENTINO`, "",
    `🥇 ${c.oro}  🥈 ${c.plata}  🥉 ${c.bronce}  ·  Total: ${c.total}`];
  for (const x of MEDALLAS) {
    const items = todas.filter((t) => t.med.clave === x.clave);
    if (!items.length) continue;
    l.push("", `${x.emoji} ${x.titulo.toUpperCase()}`);
    // para el posteo alcanza con la primera oración de cada medalla
    for (const it of items) l.push(`▪️ ${it.deporte}: ${lineaIG(it.partes, true).split(/\.\s+(?=[A-ZÁÉÍÓÚÑ])/)[0].replace(/\.$/, "")}`);
  }
  l.push("", hashtagsEvento({ titulo: e.titulo }, [hashtag(e.multi.nombre)]).join(" "));
  return l.join("\n");
}

function normBusca(t) { return sinAcentos(String(t || "").toLowerCase()).trim(); }

// Buscador de deporte de la pestaña del multideportivo. Se redibuja la lista y se vuelve a poner el cursor donde estaba.
function buscadorDeporte(placeholder) {
  const caja = document.createElement("div");
  caja.className = "buscador-multi";
  caja.innerHTML = `<input type="search" placeholder="${placeholder}" aria-label="Buscar deporte">`;
  const inp = caja.querySelector("input");
  inp.value = estado.multiBusca || "";
  inp.oninput = () => {
    estado.multiBusca = inp.value; estado.multiSel = estado.multiVista === "deporte" ? null : estado.multiSel;
    const pos = inp.selectionStart;
    dibujar();
    const nuevo = document.querySelector(".buscador-multi input");
    if (nuevo) { nuevo.focus(); nuevo.setSelectionRange(pos, pos); }
  };
  return caja;
}

// Fila de días o deportes: se desliza de costado (con el dedo, la ruedita o las flechas ◀ ▶).
function selector(opciones, actual, etiqueta = (x) => x) {
  const caja = document.createElement("div");
  caja.className = "selector-caja";
  const d = document.createElement("div");
  d.className = "selector";
  for (const o of opciones) {
    const b = document.createElement("button");
    b.textContent = etiqueta(o);
    b.classList.toggle("activo", o === actual);
    b.onclick = () => { estado.multiSel = o; estado.selScroll = d.scrollLeft; dibujar(); };
    d.append(b);
  }
  const flecha = (txt, dir) => {
    const f = document.createElement("button");
    f.className = "flecha-sel " + (dir < 0 ? "izq" : "der");
    f.textContent = txt; f.setAttribute("aria-label", dir < 0 ? "Anteriores" : "Siguientes");
    f.onclick = () => d.scrollBy({ left: dir * d.clientWidth * 0.8, behavior: "smooth" });
    return f;
  };
  const izq = flecha("◀", -1), der = flecha("▶", 1);
  const actualizar = () => {
    izq.hidden = d.scrollLeft <= 4;
    der.hidden = d.scrollLeft + d.clientWidth >= d.scrollWidth - 4;
  };
  d.addEventListener("scroll", actualizar, { passive: true });
  // la ruedita del mouse también lo mueve de costado
  d.addEventListener("wheel", (ev) => {
    if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX) && d.scrollWidth > d.clientWidth) { d.scrollLeft += ev.deltaY; ev.preventDefault(); }
  }, { passive: false });
  caja.append(izq, d, der);
  requestAnimationFrame(() => {
    if (estado.selScroll != null) { d.scrollLeft = estado.selScroll; estado.selScroll = null; }
    else {
      // solo se corre la fila de costado: scrollIntoView movía toda la página cada vez que se redibujaba al abrir
      const act = d.querySelector(".activo");
      if (act) {
        const r = act.getBoundingClientRect(), rd = d.getBoundingClientRect();
        if (r.left < rd.left || r.right > rd.right) d.scrollLeft += r.left - rd.left - (rd.width - r.width) / 2;
      }
    }
    actualizar();
  });
  return caja;
}

// cada recuadro (un deporte en un día) es como un mini evento: se copia y se marca Publicado por separado
function cajaMulti(e, clave, titulo, bloques, { sub = "", cerrada = false, sinPublicar = false } = {}) {
  const id = e.id + ":" + clave;
  const mini = { id, titulo: `${e.multi.nombre.toUpperCase()} - ${titulo.toUpperCase()}${sub && !/^d[ií]a/i.test(titulo) ? "" : ""}`,
    evento: titulo, deporte: sub && !/^d[ií]a/i.test(sub) ? "" : "", etiqueta: "multi", bloques,
    version: huella(JSON.stringify(bloques)), publicado_en_doc: bloques.length > 0 && bloques.every((b) => !b.partes || b.partes.every((p) => p.c === "gris")) };
  const t = $("#tpl-evento").content.firstElementChild.cloneNode(true);
  t.classList.add("caja-multi");
  t.querySelector(".deporte").hidden = true;
  t.querySelector(".etiqueta").hidden = true;
  t.querySelector(".novedad").hidden = !tieneNovedades(mini);
  t.querySelector(".titulo").textContent = tituloLindo(titulo);
  t.querySelector(".fechas").hidden = true;
  const abierto = cerrada ? estado.abiertos.has(id) : !estado.cerrados?.has(id);
  const det = t.querySelector(".detalle");
  t.classList.toggle("abierto", abierto);
  if (abierto) { det.hidden = false; det.append(...renderBloques(bloques)); }
  t.querySelector(".cabeza").onclick = () => {
    if (cerrada) estado.abiertos.has(id) ? estado.abiertos.delete(id) : estado.abiertos.add(id);
    else { estado.cerrados ??= new Set(); estado.cerrados.has(id) ? estado.cerrados.delete(id) : estado.cerrados.add(id); }
    dibujar();
  };
  const optsIG = {
    cabecera: `🇦🇷 ${e.multi.nombre.toUpperCase()} | ${(sub && !/^d[ií]a/i.test(sub) ? sub : titulo).toUpperCase()}`,
    incluirGris: false,
    hashtags: hashtagsEvento({ titulo: e.titulo, deporte: sub && !/^d[ií]a/i.test(sub) ? sub : titulo }, [hashtag(e.multi.nombre)]) };
  t.querySelector(".copiar").onclick = () => copiarEvento(mini, optsIG);
  const bPub = t.querySelector(".publicado");
  if (!sinPublicar && window.Graficas) {
    const deporte = sub && !/^d[ií]a/i.test(sub) ? sub : titulo;
    bPub.before(boton("Gráfica", () => {
      Graficas.desdeEvento({ deporte, evento: e.multi.nombre, bloques }, { medalla: tipoMedalla, textoIG: textoIG(mini, optsIG) });
      estado.tab = "graficas"; dibujar(); window.scrollTo({ top: 0 });
    }));
  }
  if (sinPublicar) bPub.remove(); else configurarPublicado(bPub, t, mini);
  return t;
}

function cajaResumen(e, dia) {
  const t = document.createElement("article");
  t.className = "evento resumen-dia abierto";
  t.innerHTML = `<div class="cabeza-fija"><span class="chip publicable">Resumen del día</span><span class="titulo">${escapar(dia.titulo)}</span></div>`;
  const det = document.createElement("div");
  det.className = "detalle";
  if (dia.resumen.destacados.length) { const h = document.createElement("h4"); h.textContent = "Destacados"; det.append(h, ...renderBloques(dia.resumen.destacados)); }
  if (dia.resumen.posteo) {
    const h = document.createElement("h4"); h.textContent = "Para el posteo";
    const p = document.createElement("p"); p.className = "posteo"; p.textContent = dia.resumen.posteo;
    det.append(h, p);
  }
  t.append(det);
  const pie = document.createElement("div");
  pie.className = "pie";
  const mini = { id: e.id + ":resumen:" + dia.titulo, titulo: `${e.multi.nombre.toUpperCase()} - RESUMEN ${dia.titulo}`, etiqueta: "multi",
    bloques: dia.resumen.destacados, version: huella(JSON.stringify(dia.resumen)) };
  if (dia.resumen.posteo) pie.append(boton("Copiar posteo para IG", () =>
    copiarTexto(`${dia.resumen.posteo}\n\n${hashtagsEvento({ titulo: e.titulo }, [hashtag(e.multi.nombre)]).join(" ")}`)));
  pie.append(boton("Copiar destacados", () => copiarEvento(mini, {
    cabecera: `🇦🇷 ${e.multi.nombre.toUpperCase()} | RESUMEN ${dia.titulo.toUpperCase()}`, incluirGris: false,
    hashtags: hashtagsEvento({ titulo: e.titulo }, [hashtag(e.multi.nombre)]) })));
  if (window.Graficas && dia.resumen.destacados.length) pie.append(boton("Gráfica", () => {
    // portada "Resumen día X" + placas de a 4 destacados
    const lineas = dia.resumen.destacados.filter((b) => b.partes && b.tipo !== "link");
    const bloques = [];
    lineas.forEach((b, i) => { if (i % 4 === 0) bloques.push({ tipo: "sub", partes: [{ t: i ? "Destacados (sigue)" : "Destacados del día" }] }); bloques.push({ ...b, tipo: "texto" }); });
    Graficas.desdeEvento({ deporte: "Resumen " + dia.titulo.replace(/^D[IÍ]A\b/i, "día").split(" - ")[0], evento: e.multi.nombre, bloques },
      { textoIG: dia.resumen.posteo ? `${dia.resumen.posteo}\n\n${hashtagsEvento({ titulo: e.titulo }, [hashtag(e.multi.nombre)]).join(" ")}` : "" });
    estado.tab = "graficas"; dibujar(); window.scrollTo({ top: 0 });
  }));
  const bPub = boton("Publicado", null); bPub.className = "publicado";
  pie.append(bPub);
  configurarPublicado(bPub, t, mini);
  t.append(pie);
  return t;
}

// "En la web · Sacar" (pide confirmar con un segundo toque) / "Poner en la web"
function botonWeb(e) {
  const est = Web.enWeb(e), puesto = est?.status === "publish", txt = puesto ? "En la web · Sacar" : "Poner en la web";
  const w = boton(txt, async () => {
    if (puesto && w.dataset.ok !== "1") { w.dataset.ok = "1"; w.textContent = "¿Sacarlo de la web?"; setTimeout(() => { w.dataset.ok = ""; if (!w.disabled) w.textContent = txt; }, 4000); return; }
    w.disabled = true; w.textContent = puesto ? "Sacando…" : "Subiendo…";
    try {
      if (puesto) { await Web.sacar(e); avisar("Lo saqué de la web. No vuelve a subir solo."); }
      else avisarWeb(await Web.poner(e));
      dibujar();
    } catch (err) { avisar("No se pudo: " + err.message); w.disabled = false; w.textContent = txt; }
  });
  w.classList.add("b-web"); if (puesto) w.classList.add("puesto");
  return w;
}
function avisarWeb(r) {
  const T = { nuevo: "Ya está en la web.", publicado: "Ya está en la web.", actualizado: "Lo actualicé en la web.", estaba: "Ya estaba en la web.",
    revisar: "Quedó en borrador en Web → Resultados: no encontré el resultado principal. Completalo y publicalo.", sinfecha: "No subió a la web: falta la fecha en que terminó." };
  avisar((T[r?.hecho] || "Listo.") + (r?.viejo && r.hecho !== "revisar" ? " Ojo: terminó hace más de 7 días, la web no lo muestra en la lista." : ""));
}
// al marcar "Publicado" el resultado pasa a la web; al desmarcarlo, se saca
async function publicadoALaWeb(e, desmarcar) {
  if (!window.Web?.conectado()) { if (!desmarcar) avisar("Marcado. A la web sube cuando abra el panel alguien conectado a la web."); return; }
  try {
    if (!desmarcar) avisarWeb(await Web.pasarResultado(e));
    else if (Web.enWeb(e)?.status === "publish" && await Web.sacar(e)) avisar("Desmarcado: también lo saqué de la web.");
    enFondo(dibujar);
  } catch (err) { avisar("Quedó marcado, pero no subió a la web: " + err.message); }
}
// pasada automática: espera a que esté todo cargado (Doc, base) y a que haya sesión, así no sube algo que eliminaron
let tAuto;
function programarPasada() { clearTimeout(tAuto); tAuto = setTimeout(pasadaWeb, 5000); }
// "Editar" cambia el evento de la web en el momento (antes esperaba a la pasada automática, y si alguien lo había retocado en la web no cambiaba)
async function editadoALaWeb(antes) {
  if (antes.vigilar) return;
  if (!window.Web?.conectado()) return avisar("Evento cambiado. En la web cambia cuando abra el panel alguien conectado a la web");
  const e = estado.eventos.filter((x) => x.id === antes.id).sort((a, b) => (b.titulo === antes.titulo) - (a.titulo === antes.titulo))[0]; if (!e) return;
  try {
    const r = await Web.cambiar(antes, e);
    avisar(r === "cambiado" ? "Listo: también cambió en la web" : r === "fuera" ? "Evento cambiado. No está publicado en la web" : r === "mano" ? "Volvió en el panel. En la web lo habían retocado a mano: ahí cambialo en Web → Agenda" : r === "igual" ? "Evento cambiado. La web ya estaba así" : "Evento cambiado. Sube a la web en unos segundos");
  } catch (err) { avisar("Se guardó en el panel, pero la web no respondió: " + err.message); try { localStorage.removeItem("ad-autoweb-pasada"); } catch { /* nada */ } }
}
async function pasadaWeb() {
  if (!estado.listo || !window.Web?.conectado() || !window.Base?.activa() || llegoBase.size < 3 || !estado.doc) return;
  const marca = (e) => (e.partes || [e]).map((x) => estado.publicados[x.id]).find(Boolean);
  const agenda = estado.eventos.filter((e) => e.seccion === "agenda" && !e.archivado && !e.vencido && !e.vigilar);
  const resultados = estado.eventos.filter((e) => e.seccion === "resultados" && !e.multideportivo && !e.eliminado && estaPublicado(e) && !tieneNovedades(e) && marca(e)?.en)
    .map((e) => ({ ...e, marcadoEn: marca(e).en }));
  try {
    const r = await Web.pasada({ agenda, resultados }); if (!r) return;
    const p = [r.nuevos && `${r.nuevos} evento${r.nuevos > 1 ? "s" : ""} de agenda`, r.resultados && `${r.resultados} resultado${r.resultados > 1 ? "s" : ""}`].filter(Boolean);
    if (r.fallas.length) avisar(`Hubo cosas que no subieron a la web: ${r.fallas[0]}`);
    else if (p.length) avisar(`Subí a la web: ${p.join(" y ")}.`);
    if (!document.querySelector("form.crear, .w-editar, .g-editor")) enFondo(dibujar);
  } catch (err) { avisar("No se pudo pasar a la web: " + err.message); }
}

function configurarPublicado(bPub, t, e) {
  const pub = estaPublicado(e) && !tieneNovedades(e);
  t.classList.toggle("ya-publicado", pub);
  const marca = estado.publicados[e.id];
  bPub.textContent = pub ? "✓ Publicado" : "Publicado";
  if (marca?.por) bPub.title = `Lo marcó ${marca.por}`;
  bPub.classList.toggle("marcado", pub);
  bPub.disabled = e.publicado_en_doc && !(e.partes || [e]).some((x) => x.id in estado.publicados);
  if (bPub.disabled) bPub.title = e.archivado ? "Ya se publicó (el agente lo sacó del Doc)" : "Ya figura como publicado (en gris) en el Doc";
  bPub.onclick = async () => {
    const lista = e.partes || [e]; // evento unido: se marcan todos sus bloques del Doc
    const desmarcar = lista.every((x) => x.id in estado.publicados && estado.publicados[x.id].v === x.version);
    const antes = lista.map((x) => estado.publicados[x.id]);
    for (const x of lista) { if (desmarcar) delete estado.publicados[x.id]; else estado.publicados[x.id] = { v: x.version, por: window.Base?.mail() }; }
    guardarPublicados(); dibujar();
    try {
      if (window.Base?.activa()) for (const x of lista) await (desmarcar ? Base.desmarcar(x) : Base.marcar(x));
      avisar(desmarcar ? "Desmarcado" : "Marcado como publicado");
      if (!desmarcar) { // ya salió: la gráfica compartida no hace más falta
        const ids = [...new Set([e.id, ...lista.map((x) => x.id)])]; window.Graficas?.alPublicar(ids);
        if (window.Base?.activa() && ids.some((x) => estado.graficasEq?.has(x))) Base.borrarGraficas(ids).then(traerGraficasEq).catch((err) => console.warn("gráfica del equipo", err));
      }
      if (e.seccion === "resultados" && !e.multideportivo) publicadoALaWeb(e, desmarcar); // aparte: si la web falla, la marca queda igual
    } catch (err) {
      lista.forEach((x, i) => { if (antes[i]) estado.publicados[x.id] = antes[i]; else delete estado.publicados[x.id]; });
      dibujar(); avisar("No se pudo guardar. Probá de nuevo");
    }
  };
}

function cajaFinal(e) {
  const t = document.createElement("article");
  t.className = "evento resumen-dia resumen-final abierto";
  t.innerHTML = `<div class="cabeza-fija"><span class="chip publicable">Resumen final de los Juegos</span><span class="titulo">${escapar(e.multi.nombre)}</span></div>
    <div class="detalle"><p class="posteo"></p></div>`;
  t.querySelector(".posteo").textContent = e.multi.resumen_final;
  const pie = document.createElement("div"); pie.className = "pie";
  pie.append(boton("Copiar posteo para IG", () =>
    copiarTexto(`${e.multi.resumen_final}\n\n${hashtagsEvento({ titulo: e.titulo }, [hashtag(e.multi.nombre)]).join(" ")}`)));
  if (window.Graficas) pie.append(boton("Gráfica", () => {
    // portada "Resumen final" + placas de a 2 oraciones (+ medallero si está)
    const oraciones = e.multi.resumen_final.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) || [];
    const bloques = [];
    const med = (e.multi.medallero || []).map((p) => p.t).join("").trim();
    if (med) bloques.push({ tipo: "sub", partes: [{ t: "Medallero" }] }, { tipo: "texto", partes: partesConNegrita(med.replace(/^medallero:\s*/i, "")) });
    oraciones.forEach((o, i) => { if (i % 2 === 0) bloques.push({ tipo: "sub", partes: [{ t: i ? "Resumen (sigue)" : "Lo mejor de los Juegos" }] }); bloques.push({ tipo: "texto", partes: [{ t: o }] }); });
    Graficas.desdeEvento({ deporte: "Resumen final", evento: e.multi.nombre, bloques },
      { textoIG: `${e.multi.resumen_final}\n\n${hashtagsEvento({ titulo: e.titulo }, [hashtag(e.multi.nombre)]).join(" ")}` });
    estado.tab = "graficas"; dibujar(); window.scrollTo({ top: 0 });
  }));
  const mini = { id: e.id + ":final", titulo: e.titulo + " - RESUMEN FINAL", bloques: [], version: huella(e.multi.resumen_final) };
  const bPub = boton("Publicado", null); bPub.className = "publicado"; pie.append(bPub); configurarPublicado(bPub, t, mini);
  t.append(pie);
  return t;
}

function boton(txt, fn) { const b = document.createElement("button"); b.textContent = txt; if (fn) b.onclick = fn; return b; }

function huella(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

// ---------- radar ----------
function dibujarRadar(lista) {
  const v = document.createElement("button"); v.type = "button"; v.className = "link-chico"; v.textContent = "← Volver a Noticias";
  v.onclick = () => { estado.tab = "noticias"; dibujar(); }; lista.append(v);
  const items = noticiasFiltradas();
  if (!items.length) { lista.innerHTML = `<p class="vacio">Nada por acá.</p>`; return; }
  const tpl = $("#tpl-noticia");
  for (const n of items) {
    const t = tpl.content.firstElementChild.cloneNode(true);
    t.querySelector(".deporte").textContent = n.deporte;
    const tipo = t.querySelector(".tipo");
    tipo.textContent = { resultado: "Resultado", agenda: "Agenda", otro: "Otro" }[n.tipo] || n.tipo;
    tipo.classList.add(n.tipo);
    t.querySelector(".ba").hidden = !n.en_buenos_aires;
    const a = t.querySelector("h2 a"); a.href = n.link; a.textContent = n.titulo;
    t.querySelector(".meta").textContent = `${n.fuente || ""} · ${haceCuanto(n.publicado || n.encontrado)}`;
    lista.append(t);
  }
}

// ---------- noticias para publicar (no resultados) ----------
function miniNoticia(n) { return { id: "n:" + n.id, titulo: n.titulo, bloques: [], version: "1" }; }
// "✓ Publicada" guarda la versión "1"; "✕ Descartar" guarda "descartada". Las dos salen de la lista (se ven 7 días tildando "Mostrar publicados y eliminados")
function estadoNoticia(n) { const m = estado.publicados["n:" + n.id]; return !m ? "" : m.v === "descartada" ? "descartada" : "publicada"; }
// "Editar" en una noticia (del bot o a mano): se guarda como [NOTICIA-EDIT] {id, ...} y se aplica encima;
// como va por id, sobrevive a cada pasada del bot. La última edición manda.
function edicionesNoticias() {
  const m = new Map();
  for (const a of (estado.agregadosBase ?? estado.agregadosBot ?? []).filter((a) => String(a.texto || "").startsWith("[NOTICIA-EDIT]")).sort((x, y) => String(x.creado_en).localeCompare(String(y.creado_en)))) {
    try { const d = JSON.parse(String(a.texto).replace(/^\[NOTICIA-EDIT\]\s*/, "")); if (d.id) m.set(d.id, { ...(m.get(d.id) || {}), ...d, editado: a.creado_en }); } catch { /* ignorar */ }
  }
  return m;
}
function conEdicion(n, ed) { const e = ed.get(n.id); return e ? { ...n, ...Object.fromEntries(Object.entries(e).filter(([k, v]) => k !== "id" && v !== "")), editada: true } : n; }

function noticiasParaPublicar(conFiltros = true) {
  const ed = edicionesNoticias();
  return noticiasParaPublicar0(conFiltros).map((n) => conEdicion(n, ed));
}
function noticiasParaPublicar0(conFiltros = true) {
  const dep = conFiltros ? $("#deporte").value : "", q = conFiltros ? sinTildes($("#buscar").value) : "";
  const mano = (estado.noticiasMano || []).filter((n) => dentroDelRango(n) && (!dep || sinTildes(n.deporte) === dep) && (!q || sinTildes(n.titulo + " " + n.resumen).includes(q)));
  const verViejas = $("#ver-publicados").checked && conFiltros;
  return [...mano, ...noticiasFiltradas(conFiltros)].filter((n) => n.noticia && (!estadoNoticia(n)
    || (verViejas && !haceMasDeUnaSemana(estado.publicados["n:" + n.id]?.en))));
}
function dibujarNoticias(lista) {
  lista.append(barraNoticia());
  const items = noticiasParaPublicar();
  if (!items.length) { lista.insertAdjacentHTML("beforeend", `<p class="vacio">No hay noticias nuevas. El bot las suma cada 3 horas.</p>`); return; }
  const tpl = $("#tpl-noticia");
  const pendientes = items.filter((n) => !estadoNoticia(n)), hechas = items.filter((n) => estadoNoticia(n));
  for (const [grupo, titulo] of [[pendientes, ""], [hechas.filter((n) => estadoNoticia(n) === "publicada"), "✓ Publicadas"], [hechas.filter((n) => estadoNoticia(n) === "descartada"), "✕ Descartadas"]]) {
    if (!grupo.length) continue;
    if (titulo) lista.insertAdjacentHTML("beforeend", `<h3 class="grupo-noticias">${titulo} <small>(se van solas a la semana)</small></h3>`);
    for (const g of agruparNoticias(grupo)) lista.append(tarjetaNoticia(g[0], tpl, g.slice(1)));
  }
  const r = document.createElement("button"); r.type = "button"; r.className = "link-chico"; r.textContent = "Ver el radar del bot (todo lo que encontró)";
  r.onclick = () => { estado.tab = "radar"; dibujar(); window.scrollTo({ top: 0 }); };
  lista.append(r);
}

// La misma noticia en varios medios (o el mismo tema: "Premios Olimpia") va en UNA tarjeta, con las otras notas adentro
const TEMAS_NOTICIA = ["olimpia", "jorge newbery", "konex", "abanderad", "deportista del ano", "deportistas del ano", "premios fox sports", "balon de oro"];
const NO_CUENTA = new Set(["argentina", "argentino", "argentinos", "argentinas", "seleccion", "sobre", "para", "desde", "hasta", "entre", "contra", "tras", "como",
  "cuando", "donde", "este", "esta", "todo", "todos", "nuevo", "nueva", "anos", "2026", "2027"]);
function agruparNoticias(items) {
  // palabras recortadas ("convocado" y "convocados" cuentan igual) y nombres propios (con mayúscula, no al principio)
  const clave = (n) => { const t = sinTildes(n.titulo);
    const propios = new Set(String(n.titulo).split(/[^\p{L}0-9]+/u).slice(1).filter((w) => /^\p{Lu}\p{Ll}{3,}/u.test(w)).map(sinTildes).filter((w) => !NO_CUENTA.has(w)));
    return { tema: TEMAS_NOTICIA.find((x) => t.includes(x)), dep: sinTildes(n.deporte), propios,
      pal: new Set(t.split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !NO_CUENTA.has(w)).map((w) => w.slice(0, 5))) }; };
  const grupos = [];
  for (const n of items) {
    const k = clave(n);
    const g = grupos.find((g) => (k.tema && g.k.tema === k.tema) || (() => {
      const comun = [...k.pal].filter((w) => g.k.pal.has(w)).length;
      if (comun >= 3 && comun / Math.min(k.pal.size, g.k.pal.size) >= 0.5) return true;
      // mismo deporte + mismo nombre propio + otra palabra en común ("Dato fue convocado" / "Dato, entre los convocados")
      return k.dep && k.dep === g.k.dep && [...k.propios].some((w) => g.k.propios.has(w)) && comun >= 2;
    })());
    if (g) g.n.push(n); else grupos.push({ k, n: [n] });
  }
  return grupos.map((g) => g.n);
}

// marca la noticia y todas las iguales de su tarjeta (tocar de nuevo lo mismo la devuelve a la lista)
async function marcarNoticias(todas, version, txt) {
  const sacar = estado.publicados["n:" + todas[0].id]?.v === version;
  const antes = Object.fromEntries(todas.map((x) => ["n:" + x.id, estado.publicados["n:" + x.id]]));
  for (const x of todas) { const id = "n:" + x.id; if (sacar) delete estado.publicados[id]; else estado.publicados[id] = { v: version, por: window.Base?.mail(), en: new Date().toISOString() }; }
  guardarPublicados(); dibujar();
  try {
    if (window.Base?.activa()) for (const x of todas) { if (sacar) await Base.desmarcar({ id: "n:" + x.id }); else await Base.marcar({ id: "n:" + x.id, version, titulo: x.titulo }); }
    avisar(sacar ? "Volvió a la lista" : txt);
  } catch { for (const [id, v] of Object.entries(antes)) { if (v) estado.publicados[id] = v; else delete estado.publicados[id]; } dibujar(); avisar("No se pudo guardar. Probá de nuevo"); }
}
function tarjetaNoticia(n, tpl, iguales = []) {
  const t = tpl.content.firstElementChild.cloneNode(true);
  if (iguales.length) { // las otras notas del mismo tema, plegadas
    const d = document.createElement("details"); d.className = "iguales";
    d.innerHTML = `<summary>+${iguales.length} ${iguales.length === 1 ? "nota más" : "notas más"} sobre lo mismo</summary><ul>${iguales.map((x) =>
      `<li><a target="_blank" rel="noopener" href="${escapar(x.link || "#")}">${escapar(x.titulo)}</a> <small>${escapar(x.fuente || "")}</small></li>`).join("")}</ul>`;
    queueMicrotask(() => t.querySelector(".pie")?.before(d));
  }
  t.querySelector(".deporte").textContent = n.deporte || "—";
  const tipo = t.querySelector(".tipo"); tipo.textContent = n.manual ? "A mano" : "📰 Noticia"; tipo.classList.add(n.manual ? "manual" : "otro");
  t.querySelector(".ba").hidden = !n.en_buenos_aires;
  // plegada como los resultados: solo el título; al tocarlo se abre el detalle y el link va abajo
  const clave = "n:" + n.id, abierta = estado.abiertos.has(clave);
  const h2 = t.querySelector("h2"); h2.innerHTML = "";
  const bt = document.createElement("button"); bt.type = "button"; bt.className = "titulo-noticia"; bt.setAttribute("aria-expanded", abierta);
  bt.innerHTML = `<span></span><span class="flecha" aria-hidden="true">${abierta ? "▴" : "▾"}</span>`; bt.firstChild.textContent = n.titulo;
  bt.onclick = () => { abierta ? estado.abiertos.delete(clave) : estado.abiertos.add(clave); dibujar(); };
  h2.append(bt);
  t.querySelector(".meta").textContent = `${n.fuente || ""} · ${haceCuanto(n.publicado || n.encontrado)}${n.editada ? " · editada" : ""}`;
  t.classList.toggle("plegada", !abierta);
  if (!abierta) return t;
  if (n.resumen && !n.resumen.startsWith(n.titulo.slice(0, 30))) { const r = document.createElement("p"); r.className = "resumen-noticia"; r.textContent = n.resumen; t.append(r); }
  if (n.extra) { const r = document.createElement("p"); r.className = "resumen-noticia extra-noticia"; r.textContent = n.extra; t.append(r); }
  if (n.link) { const l = document.createElement("a"); l.href = n.link; l.target = "_blank"; l.rel = "noopener"; l.className = "btn-link link-noticia"; l.textContent = "Abrir la nota ↗"; t.append(l); }
  if (estado.editandoNoticia === n.id) t.append(formEditarNoticia(n));
  const pie = document.createElement("div"); pie.className = "pie";
  if (window.Base?.activa() && estado.editandoNoticia !== n.id) pie.append(boton("Editar / agregar info", () => { estado.editandoNoticia = n.id; dibujar(); }));
  pie.append(boton("Copiar", () => copiarTexto(`${n.titulo}${n.link ? "\n" + n.link : ""}`, "Copiado")));
  if (window.Graficas) pie.append(boton("Gráfica", () => {
    // portada con el deporte + el título de la noticia; placa con el resumen (si trae algo más que el título)
    const extra = n.resumen && !n.resumen.startsWith(n.titulo.slice(0, 30)) ? n.resumen.slice(0, 400) : "";
    const bloques = [{ tipo: "sub", partes: [{ t: "Noticia" }] }, { tipo: "texto", partes: [{ t: n.titulo + (extra ? "\n" + extra : "") }] }];
    // título corto para la portada: hasta los dos puntos y como mucho ~50 letras (se puede editar)
    let corto = n.titulo.split(/\s*[:|–—]\s*/)[0];
    if (corto.length > 52) corto = corto.slice(0, 52).replace(/\s+\S*$/, "") + "…";
    // noticia de convocados → arranca directo en la plantilla Convocados (la lista la completan ustedes)
    const esConv = /convoca|n[oó]mina|lista de (jugador|buena fe)|citad[oa]s/i.test(n.titulo + " " + (n.resumen || ""));
    // noticia de sede (Argentina organiza un Mundial, Panamericano…) → plantilla Sede confirmada
    const txtN = n.titulo + " " + (n.resumen || "");
    if (!esConv && /\b(sede|ser[aá] sede|organizar[aá]|albergar[aá]|anfitri[oó]n|will host|awarded)\b/i.test(txtN)) {
      Graficas.conDatos("sede", { deporte: n.deporte || "", etiqueta: "¡Es oficial!", evento: corto, ciudad: "", fechas: "", detalle: "", credito: "" });
      estado.tab = "graficas"; dibujar(); window.scrollTo({ top: 0 }); return;
    }
    Graficas.desdeEvento({ deporte: n.deporte, evento: esConv ? corto : "", bloques: esConv ? [] : bloques },
      { titulo: corto, plantilla: esConv ? "convocados" : undefined, textoIG: `${n.titulo}${n.link ? "\n" + n.link : ""}` });
    estado.tab = "graficas"; dibujar(); window.scrollTo({ top: 0 });
  }));
  const ahora = estadoNoticia(n);
  t.classList.toggle("ya-publicado", !!ahora);
  const marcar = (version, txt) => () => marcarNoticias([n, ...iguales], version, txt);
  const bPub = boton(ahora === "publicada" ? "Volver a la lista" : "✓ Publicada", marcar("1", "Marcada como publicada"));
  bPub.className = "publicado" + (ahora === "publicada" ? " marcado" : "");
  const bDes = boton(ahora === "descartada" ? "Volver a la lista" : "✕ Descartar", marcar("descartada", "Descartada"));
  bDes.className = "borrar";
  if (ahora !== "descartada") pie.append(bPub);
  if (ahora !== "publicada") pie.append(bDes);
  if (n.manual && n.idBase && window.Base?.activa()) pie.append(boton("Borrar", async () => {
    try { await Base.borrarDato(n.idBase); avisar("Borrada"); } catch { avisar("No se pudo borrar"); }
  }));
  t.append(pie);
  return t;
}

function formEditarNoticia(n) {
  const f = document.createElement("form"); f.className = "crear editar-noticia";
  f.innerHTML = `<label>Título<input name="titulo" maxlength="300"></label>
    <label>Deporte<input name="deporte" list="deps-ed-noticia"></label><datalist id="deps-ed-noticia">${["Multideporte", ...listaDeportes()].map((d) => `<option value="${escapar(d)}">`).join("")}</datalist>
    <label>Más información (se suma abajo del resumen)<textarea name="extra" rows="4" maxlength="2000" placeholder="Ej: la delegación viaja el lunes; transmite DeporTV"></textarea></label>
    <label>Link<input name="link" type="url" placeholder="https://…"></label>
    <div class="pie"><button type="submit" class="principal">Guardar</button><button type="button" class="cancelar">Cancelar</button></div>`;
  for (const k of ["titulo", "deporte", "extra", "link"]) f.elements[k].value = n[k] || "";
  f.querySelector(".cancelar").onclick = () => { estado.editandoNoticia = null; dibujar(); };
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(f)); for (const k in d) d[k] = d[k].trim();
    if (!d.titulo) return f.elements.titulo.focus();
    d.deporte = d.deporte ? nombreDeporte(d.deporte) : "";
    const cambios = { id: n.id }; for (const k of ["titulo", "deporte", "extra", "link"]) if (d[k] !== (n[k] || "")) cambios[k] = d[k];
    if (Object.keys(cambios).length === 1) { estado.editandoNoticia = null; return dibujar(); }
    f.querySelector("[type=submit]").disabled = true;
    try {
      await Base.agregarDato({ evento_id: "noticia-edit:" + String(n.id).slice(0, 80), evento_titulo: d.titulo.slice(0, 200), tipo: "dato", texto: "[NOTICIA-EDIT] " + JSON.stringify(cambios) });
      estado.editandoNoticia = null; avisar("Noticia actualizada"); dibujar();
    } catch { f.querySelector("[type=submit]").disabled = false; avisar("No se pudo guardar. Probá de nuevo"); }
  };
  return f;
}

// "+ Agregar noticia": se guarda en la base compartida (como dato con [NOTICIA] adelante) y la ven todos
function barraNoticia() {
  const barra = document.createElement("div"); barra.className = "barra-crear";
  if (!estado.creandoNoticia) {
    const b = boton("+ Agregar noticia", () => {
      if (!window.Base?.activa()) return avisar("Entrá con tu mail (arriba a la izquierda) para agregar noticias");
      estado.creandoNoticia = true; dibujar(); $("#form-noticia [name=titulo]")?.focus();
    });
    b.className = "btn-crear"; barra.append(b); return barra;
  }
  const deps = ["Multideporte", ...listaDeportes()]; // noticia de varios deportes (ej. becas ENARD, premios Olimpia)
  barra.innerHTML = `<form id="form-noticia" class="crear"><h3>Agregar noticia</h3>
    <label>Deporte<input name="deporte" list="deps-noticia" required placeholder="Ej: Hockey (o Multideporte si es de varios)"></label><datalist id="deps-noticia">${deps.map((d) => `<option value="${escapar(d)}">`).join("")}</datalist>
    <label>Título<input name="titulo" required minlength="5" maxlength="200" placeholder="Ej: Las Leonas, nominadas a mejor equipo del año"></label>
    <label>Link (opcional)<input name="link" type="url" placeholder="https://..."></label>
    <label>Resumen (opcional)<textarea name="resumen" rows="2" maxlength="600"></textarea></label>
    <div class="pie"><button type="submit" class="principal">Guardar noticia</button><button type="button" class="cancelar">Cancelar</button></div></form>`;
  const f = barra.querySelector("form");
  f.querySelector(".cancelar").onclick = () => { estado.creandoNoticia = false; dibujar(); };
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(f)); for (const k in d) d[k] = d[k].trim();
    if (d.deporte) d.deporte = nombreDeporte(d.deporte);
    // ¿ya la trajo el bot (Radar/Noticias) o ya la cargó alguien? Mismo link = seguro repetida
    const todas = [...estado.noticias, ...(estado.noticiasMano || [])];
    const mismoLink = d.link ? todas.filter((n) => n.link && n.link.replace(/[?#].*$/, "") === d.link.replace(/[?#].*$/, "")) : [];
    const rep = mismoLink.length ? mismoLink.slice(0, 1) : parecidos(`${d.titulo} ${d.resumen || ""}`, d.deporte, todas, (n) => `${n.titulo} ${n.resumen || ""}`);
    if (avisoRepetido(f, rep, { nombre: (n) => n.titulo, ir: (n) => { estado.creandoNoticia = false; estado.tab = n.noticia || n.mano ? "noticias" : "radar";
      $("#buscar").value = n.titulo.slice(0, 40); llenarDeportes(); dibujar(); } })) return;
    f.querySelector("[type=submit]").disabled = true;
    try {
      await Base.agregarDato({ evento_id: "noticia:" + Date.now().toString(36), evento_titulo: d.titulo.slice(0, 200), tipo: "dato", texto: "[NOTICIA] " + JSON.stringify(d) });
      estado.creandoNoticia = false; avisar("Noticia agregada"); dibujar();
    } catch { f.querySelector("[type=submit]").disabled = false; avisar("No se pudo guardar. Probá de nuevo"); }
  };
  return barra;
}

// ---------- clasificados a los Juegos (LA 2028) ----------
// del Doc (lo detecta el lector) + a mano ("Agregar dato" → Clasificó) - los que alguien quitó
// LA 2028 va separado en Olímpicos ("o") y Paralímpicos ("p"): lista, cupos, clasificatorios y gráficas (v186)
const JUEGOS28 = {
  o: { nombre: "Olímpicos", guarda: "Los Ángeles 2028", titulo: "Los Ángeles 2028", tracker: "tracker" },
  p: { nombre: "Paralímpicos", guarda: "Paralímpicos LA 2028", titulo: "los Paralímpicos de Los Ángeles 2028", tracker: "trackerPara" } };
const deportePara = (d) => /^para\b|^para(?:ciclismo|canotaje|triatlon|remo|natacion|atletismo)|adaptad|paralimpic|en silla|sentado|para ciegos|boccia|goalball|quad rugby/.test(sinTildes(d));
const juegosDe = (c) => /paral/i.test(c.juegos || "") || deportePara(c.deporte) ? "p" : "o";
function listaClasif() {
  const base = estado.agregadosBase ?? [];
  const leer = (a) => { try { return JSON.parse(String(a.texto).replace(/^\[CLASIFICADO\]\s*/, "")); } catch { return null; } };
  const vivos = base.filter((a) => String(a.texto || "").startsWith("[CLASIFICADO]")).map((a) => ({ ...leer(a), id: a.id, desde: String(a.creado_en || "").slice(0, 10), idBase: a.id, mano: true })).filter((c) => c.quien);
  const quitados = new Set([...(estado.clasifBot.quitados || []),
    ...base.filter((a) => String(a.texto || "").startsWith("[QUITAR-CLASIFICADO]")).map((a) => String(a.texto).split("]")[1].trim())]);
  const todos = new Map();
  for (const c of [...(estado.clasifBot.del_doc || []), ...(estado.clasifBot.a_mano || []).map((c) => ({ ...c, mano: true })), ...vivos]) todos.set(c.id, c);
  // misma persona en los mismos Juegos (ej. cargado a mano y después detectado en el Doc) = uno solo:
  // manda el de a mano y completa lo que le falte con el otro; "Quitar" saca los dos
  const unidos = new Map();
  for (const c of [...todos.values()].filter((c) => !quitados.has(c.id))) {
    // "Argentina" (plaza del país) puede estar varias veces: paraciclismo hombres y mujeres, equipos…
    const k = sinTildes(c.quien).replace(/[^a-z0-9]/g, "") + "|" + juegosDe(c) + (/^argentina\b/i.test(c.quien.trim()) ? "|" + sinTildes(c.deporte) + "|" + sinTildes(c.texto) : "");
    const ya = unidos.get(k);
    if (!ya) { unidos.set(k, { ...c, otros: [] }); continue; }
    const [pri, seg] = (c.mano && !ya.mano) ? [c, ya] : [ya, c];
    const junto = { ...seg, ...Object.fromEntries(Object.entries(pri).filter(([, v]) => v !== "" && v != null)), otros: [...(ya.otros || []), seg] };
    if (!c.falta || !ya.falta) delete junto.falta; // si una de las dos ya está confirmada, está confirmada
    if (!pri.texto || pri.texto === pri.quien) junto.texto = seg.texto || pri.texto;
    unidos.set(k, junto);
  }
  return [...unidos.values()];
}
// Plazas a confirmar (v187): las ganó, pero todavía no son oficiales ("falta" dice qué falta). No suman como clasificados ni salen en "Gráfica con todos".
// Las de paraciclismo salen solas del ranking de la UCI: cierra el 31/12/2026 y da plazas al país.
function plazasUCI(lista) {
  const P = estado.uci?.pruebas || {}, cerro = "2027-01-01";
  return [["para-m", "hombres"], ["para-f", "mujeres"]].map(([k, rama]) => {
    const u = P[k]; if (!u?.en_cupo) return null;
    if (lista.some((c) => juegosDe(c) === "p" && /ciclismo/.test(sinTildes(c.deporte)) && sinTildes(c.quien + " " + c.texto).includes(rama))) return null; // ya lo cargaron a mano
    const listo = String(u.leido || "") >= cerro, al = String(u.al || "").split("-").reverse().join("/");
    return { id: "uci:" + k, auto: true, enZona: !listo, juegos: JUEGOS28.p.guarda, deporte: "Para ciclismo", quien: `Argentina (${rama})`, link: u.link || "", plaza: "",
      texto: `${u.en_america}.ª de América en el ranking de naciones de la UCI${listo ? "" : `, al ${al}`} (entran ${u.entran}, uno por país)`,
      falta: (listo ? "Competir en" : "El ranking cierra el 31/12/2026. Después, competir en") + " un Mundial de 2027 o 2028, o en una Copa del Mundo de ruta. La UCI confirma las plazas en junio de 2028." };
  }).filter(Boolean);
}
// formulario para cargar un clasificado directo en el sector (sin pasar por un evento)
function formClasif(lista) {
  const caja = document.createElement("div"); caja.className = "barra-crear";
  if (!estado.cargandoClasif) {
    const b = boton("+ Agregar clasificado", () => {
      if (!window.Base?.activa()) return avisar("Entrá con tu mail (arriba a la izquierda) para cargar clasificados");
      estado.cargandoClasif = true; dibujar();
    });
    b.className = "btn-crear"; caja.append(b); return caja;
  }
  caja.innerHTML = `<form class="crear"><h3>Agregar clasificado</h3>
    <label>Juegos<select name="juegos">${["o", "p"].map((k) => `<option value="${JUEGOS28[k].guarda}"${k === estado.la28Juegos ? " selected" : ""}>${JUEGOS28[k].nombre}</option>`).join("")}</select></label>
    <label>Deporte *<input name="deporte" list="deps-clasif" required placeholder="Ej: Hockey"></label><datalist id="deps-clasif">${[...new Set([...(estado.la28Juegos === "p" ? (estado.la28?.cupos || []).map((c) => c.deporte).filter(deportePara) : []), ...listaDeportes()])].map((d) => `<option value="${escapar(d)}">`).join("")}</datalist>
    <label>Quién *<input name="quien" required maxlength="200" placeholder="Ej: Las Leonas / Nombre Apellido"></label>
    <label>Cómo clasificó (opcional)<input name="texto" maxlength="400" placeholder="Ej: Ganó el Preolímpico de Santiago"></label>
    <div class="fila2"><label>Plaza (opcional)<input name="plaza" maxlength="10" placeholder="Ej: 12"></label>
      <label>Link de la fuente (opcional)<input name="link" type="url" placeholder="https://…"></label></div>
    <label>Estado<select name="estado"><option value="si">Clasificado</option><option value="falta">Plaza a confirmar (la ganó, falta que sea oficial)</option></select></label>
    <label class="campo-falta" hidden>Qué falta para confirmarla<input name="falta" maxlength="300" placeholder="Ej: Competir en un Mundial o en una Copa del Mundo"></label>
    <p class="ayuda">Queda en el sector al toque y las gráficas ("Gráfica con todos", la de cada uno) salen con la lista actualizada.</p>
    <div class="pie"><button type="submit" class="principal">Guardar</button><button type="button" class="cancelar">Cancelar</button></div></form>`;
  const f = caja.querySelector("form");
  f.elements.estado.onchange = () => { f.querySelector(".campo-falta").hidden = f.elements.estado.value !== "falta"; };
  f.querySelector(".cancelar").onclick = () => { estado.cargandoClasif = false; dibujar(); };
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(f)); for (const k in d) d[k] = d[k].trim();
    d.deporte = nombreDeporte(d.deporte);
    if (deportePara(d.deporte)) d.juegos = JUEGOS28.p.guarda; // un deporte paralímpico nunca va con los olímpicos
    const ya = listaClasif().find((c) => sinTildes(c.quien) === sinTildes(d.quien) && juegosDe(c) === juegosDe(d));
    if (ya && !confirm(`${d.quien} ya está en la lista. ¿Cargarlo igual?`)) return;
    f.querySelector("[type=submit]").disabled = true;
    try {
      await Base.agregarDato({ evento_id: "clasif-mano:" + Date.now().toString(36), evento_titulo: d.quien.slice(0, 200), tipo: "dato",
        texto: "[CLASIFICADO] " + JSON.stringify({ quien: d.quien, texto: d.texto || d.quien, deporte: d.deporte, evento: "", juegos: d.juegos, plaza: d.plaza || "", link: d.link || "",
          ...(d.estado === "falta" ? { falta: d.falta || "Confirmación oficial" } : {}) }) });
      estado.cargandoClasif = false; estado.la28Juegos = juegosDe(d); avisar((d.estado === "falta" ? "Plaza a confirmar agregada a " : "Clasificado agregado a ") + JUEGOS28[juegosDe(d)].nombre); dibujar();
    } catch { f.querySelector("[type=submit]").disabled = false; avisar("No se pudo guardar. Probá de nuevo"); }
  };
  return caja;
}

// arriba de LA 2028: cuenta regresiva + cupos por deporte + clasificatorios que vienen (data/la2028.json, lo actualiza una tarea mensual)
const LA28 = { olimpicos: new Date(2028, 6, 14), paralimpicos: new Date(2028, 7, 15) };
function cabeceraLA28() {
  const caja = document.createElement("section"); caja.className = "la28";
  if (estado.la28 === undefined) { estado.la28 = null; bajarJSON("la2028.json").then((d) => { estado.la28 = d || {}; if (estado.tab === "clasif") dibujar(); }).catch(() => { estado.la28 = {}; }); }
  const jj = estado.la28Juegos || "o", mio = (dep) => deportePara(dep) === (jj === "p");
  if (jj === "p" && estado.trackerPara === undefined) { estado.trackerPara = null; bajarJSON("tracker-la28-paralimpicos.json").then((d) => { estado.trackerPara = d; if (estado.tab === "clasif") dibujar(); }).catch(() => {}); }
  const tracker = estado[JUEGOS28[jj].tracker];
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const dias = (f) => Math.max(0, Math.round((f - hoy) / 864e5));
  caja.innerHTML = `<div class="la28-cuenta una">${jj === "o"
    ? `<div><b>${dias(LA28.olimpicos).toLocaleString("es-AR")}</b><span>días para los Juegos Olímpicos<br><small>14 de julio de 2028</small></span></div>`
    : `<div><b>${dias(LA28.paralimpicos).toLocaleString("es-AR")}</b><span>días para los Juegos Paralímpicos<br><small>15 de agosto de 2028</small></span></div>`}</div>`;
  const d = estado.la28 || {};
  const todosJJ = listaClasif().filter((c) => juegosDe(c) === jj), cs = todosJJ.filter((c) => !c.falta), cupos = (d.cupos || []).filter((c) => mio(c.deporte));
  if (cupos.length) {
    const clave = (x) => sinTildes(nombreDeporte(x)).replace(/^para(?=\s|ciclismo|canotaje|triatlon|remo|natacion|atletismo)/, "").replace(/\s/g, ""); // "Para ciclismo" = "Paraciclismo" = "Ciclismo"
    const tiene = (dep) => cs.filter((c) => clave(c.deporte) === clave(dep)).length;
    const esperan = [...todosJJ.filter((c) => c.falta), ...(jj === "p" ? plazasUCI(todosJJ).filter((c) => !c.enZona) : [])], espera = (dep) => esperan.filter((c) => clave(c.deporte) === clave(dep)).length;
    const filas = cupos.map((c) => ({ ...c, arg: c.argentina ?? tiene(c.deporte) })).sort((a, b) => b.arg - a.arg || a.deporte.localeCompare(b.deporte, "es"));
    const det = document.createElement("details"); det.className = "la28-bloque"; det.open = matchMedia("(min-width: 900px)").matches; // en compu abierto, al lado de los clasificatorios
    det.innerHTML = `<summary>Cupos por deporte <small>(${filas.length} deportes · ${filas.filter((f) => f.arg).length} con argentinos)</small></summary>
      <div class="la28-scroll"><table class="la28-tabla"><thead><tr><th>Deporte</th><th>Cupos totales</th><th>Argentina</th></tr></thead><tbody>${filas.map((f) =>
        `<tr${f.arg ? ' class="con-arg"' : ""}><td>${escapar(f.deporte)}${f.nota ? `<small> · ${escapar(f.nota)}</small>` : ""}</td><td>${escapar(String(f.cupos ?? "—"))}</td><td>${f.arg || (espera(f.deporte) ? "" : "—")}${espera(f.deporte) ? `<small> ${espera(f.deporte)} a confirmar</small>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
    caja.append(det);
  }
  // clasificatorios: los del tracker (los mismos que muestra la web) + los de la2028.json de deportes que el tracker todavía no tiene (vela, rugby 7s…)
  const enTracker = new Set((tracker?.deportes || []).map((x) => sinTildes(nombreDeporte(x.nombre)))), hoyISO = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
  const otros = (d.clasificatorios || []).filter((c) => mio(c.deporte) && !enTracker.has(sinTildes(nombreDeporte(c.deporte)))).map((c) => ({ deporte: c.deporte, nombre: c.evento, sede: c.sede, desde: c.desde, hasta: c.hasta || c.desde,
    fechas: c.fechas, detalle: c.reparte || "", tipo: /^suma/i.test(c.reparte || "") ? "tabla" : "clasifica" }));
  const prox = [...torneosLA28(tracker), ...otros].filter((c) => c.hasta >= hoyISO).sort((a, b) => a.desde.localeCompare(b.desde) || a.hasta.localeCompare(b.hasta));
  if (prox.length) {
    const f = estado.la28Filtro || "", grupo = (c) => DA_LA28[c.tipo][1], ver = prox.filter((c) => !f || grupo(c) === f), todos = estado.la28Todos;
    const det = document.createElement("details"); det.className = "la28-bloque"; det.open = true;
    det.innerHTML = `<summary>Clasificatorios que vienen <small>(${prox.length})</small></summary>
      <div class="chips-filtro la28-filtro">${[["", "Todos"], ["clasifican", "Clasifican"], ["suman", "Suman"]].map(([k, n]) =>
        `<button type="button" data-f="${k}" class="${k === f ? "activo" : ""}" aria-pressed="${k === f}">${n} ${k ? prox.filter((c) => grupo(c) === k).length : prox.length}</button>`).join("")}</div>
      <ul class="la28-lista">${(todos ? ver : ver.slice(0, 12)).map((c) =>
      `<li><b>${escapar(c.fechas || fechasLargas(c.desde, c.hasta))}</b> · ${escapar(nombreDeporte(c.deporte))} — ${escapar(c.nombre)}${c.sede ? ` <small>(${escapar(c.sede)})</small>` : ""}<br><span class="la28-tipo ${c.tipo}">${escapar(cartelLA28(c))}</span>${c.detalle ? ` <small>${escapar(c.detalle)}</small>` : ""}${c.agenda ? ` <small class="la28-va">En la Agenda</small>` : ""}</li>`).join("")}</ul>`;
    det.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { estado.la28Filtro = b.dataset.f; dibujar(); }));
    if (ver.length > 12) det.append(boton(todos ? "Ver menos" : `Ver los ${ver.length}`, () => { estado.la28Todos = !todos; dibujar(); }));
    caja.append(det);
  }
  const alDia = (x) => escapar(x.split("-").reverse().join("/"));
  if (d.actualizado) caja.insertAdjacentHTML("beforeend", `<p class="ayuda">Cupos al ${alDia(d.actualizado)} (se revisan cada mes).${tracker?.actualizado ? ` Clasificatorios al ${alDia(tracker.actualizado)} (se revisan cada semana; son los mismos que muestra la web).` : ""}</p>`);
  return caja;
}

function dibujarEspera(lista, cs) {
  if (!cs.length) return;
  const cab = document.createElement("div"); cab.className = "clasif-cab";
  cab.innerHTML = `<h3>Plazas a confirmar <small>${cs.length}</small></h3>`; lista.append(cab);
  for (const c of cs) {
    const t = document.createElement("article"); t.className = "noticia espera";
    t.innerHTML = `<div class="chips"><span class="chip deporte">${escapar(c.deporte || "—")}</span><span class="chip rumbo ${c.enZona ? "" : "clasifica"}">${c.enZona ? "En zona de clasificación" : "Plaza a confirmar"}</span></div>
      <h2>${escapar(c.quien)}</h2>${c.texto && c.texto !== c.quien ? `<p class="resumen-noticia">${escapar(c.texto)}</p>` : ""}<p class="resumen-noticia"><b>Falta:</b> ${escapar(c.falta)}</p>`;
    const pie = document.createElement("div"); pie.className = "pie";
    if (/^https?:/i.test(c.link || "")) pie.append(Object.assign(document.createElement("a"), { className: "btn-link", href: c.link, target: "_blank", rel: "noopener", textContent: "Ver fuente" }));
    const abrir = (plantilla) => () => {
      Graficas.conDatos(plantilla, { deporte: c.deporte || "", titulo: c.enZona ? "En zona de clasificación a LA 2028" : "¡Plaza ganada para LA 2028!", nombre: c.quien, detalle: [c.texto !== c.quien ? c.texto : "", c.enZona ? "" : "Falta la confirmación oficial"].filter(Boolean).join(". ").slice(0, 160), plaza: "" });
      estado.tab = "graficas"; dibujar(); window.scrollTo({ top: 0 });
    };
    if (window.Graficas) pie.append(boton("Gráfica", abrir("clasificado")), boton("Historia", abrir("s-clasificado")));
    if (window.Base?.activa() && !c.enZona) pie.append(boton("Ya es oficial", async () => {
      if (!confirm(`¿${c.quien} ya está confirmado por la federación? Pasa a Clasificados.`)) return;
      try {
        await Base.agregarDato({ evento_id: "clasif-mano:" + Date.now().toString(36), evento_titulo: c.quien.slice(0, 200), tipo: "dato",
          texto: "[CLASIFICADO] " + JSON.stringify({ quien: c.quien, texto: c.texto || c.quien, deporte: c.deporte, evento: c.evento || "", juegos: c.juegos, plaza: c.plaza || "", link: c.link || "" }) });
        for (const x of [c, ...(c.otros || [])]) if (x.falta && !x.auto) await (x.idBase ? Base.borrarDato(x.idBase) : Base.agregarDato({ evento_id: "clasif:" + x.id, evento_titulo: x.quien.slice(0, 200), tipo: "dato", texto: "[QUITAR-CLASIFICADO] " + x.id }));
        avisar("Pasó a Clasificados"); dibujar();
      } catch { avisar("No se pudo. Probá de nuevo"); }
    }));
    if (window.Base?.activa() && !c.auto) pie.append(boton("Quitar", async () => {
      try { for (const x of [c, ...(c.otros || [])]) await (x.idBase ? Base.borrarDato(x.idBase) : Base.agregarDato({ evento_id: "clasif:" + x.id, evento_titulo: x.quien.slice(0, 200), tipo: "dato", texto: "[QUITAR-CLASIFICADO] " + x.id })); avisar("Quitado"); }
      catch { avisar("No se pudo quitar"); }
    }));
    t.append(pie); lista.append(t);
  }
}
function dibujarClasif(lista) {
  const jj = (estado.la28Juegos ||= "o"), conEspera = listaClasif(), todos = conEspera.filter((c) => !c.falta);
  if (estado.uci === undefined) { estado.uci = null; bajarJSON("uci-ranking.json").then((d) => { estado.uci = d; if (estado.tab === "clasif") dibujar(); }).catch(() => {}); }
  lista.append(formClasif(lista)); // el botón arriba de todo; la lista de clasificados queda al fondo
  const sel = document.createElement("div"); sel.className = "chips-filtro la28-juegos";
  sel.innerHTML = Object.entries(JUEGOS28).map(([k, j]) => `<button type="button" data-j="${k}" class="${k === jj ? "activo" : ""}" aria-pressed="${k === jj}">${j.nombre} <span>${todos.filter((c) => juegosDe(c) === k).length}</span></button>`).join("");
  sel.querySelectorAll("[data-j]").forEach((b) => (b.onclick = () => { estado.la28Juegos = b.dataset.j; estado.la28Filtro = ""; estado.la28Todos = false; dibujar(); }));
  lista.append(sel, cabeceraLA28());
  const cs = todos.filter((c) => juegosDe(c) === jj);
  dibujarEspera(lista, [...conEspera.filter((c) => c.falta && juegosDe(c) === jj), ...(jj === "p" ? plazasUCI(conEspera) : [])]);
  if (!cs.length) { const p = document.createElement("p"); p.className = "vacio"; p.textContent = `Todavía no hay clasificados confirmados a los ${JUEGOS28[jj].nombre}. Cargá el primero con «+ Agregar clasificado» (o con «+ Agregar dato» → en un evento).`; lista.append(p); }
  if (cs.length) { const juegos = JUEGOS28[jj].titulo, grupo = cs;
    const cab = document.createElement("div"); cab.className = "clasif-cab";
    cab.innerHTML = `<h3>Clasificados a los ${JUEGOS28[jj].nombre} <small>${grupo.length} ${grupo.length === 1 ? "clasificado" : "clasificados"}</small></h3>`;
    const pieCab = document.createElement("div"); pieCab.className = "pie"; cab.append(pieCab);
    if (window.Graficas) pieCab.append(boton("Gráfica con todos", () => {
      const orden = [...grupo].sort((a, b) => (a.deporte || "").localeCompare(b.deporte || "", "es"));
      Graficas.conDatos("clasificados", { titulo: `Clasificados a ${juegos}`, etiqueta: grupo.length === 1 ? "plaza asegurada" : "plazas aseguradas",
        lista: orden.map((c) => `${c.deporte || ""} | ${c.quien}`).join("\n"), nuevo: [grupo.at(-1).deporte, grupo.at(-1).quien].filter(Boolean).join(" · ") });
      estado.tab = "graficas"; dibujar(); window.scrollTo({ top: 0 });
    }));
    lista.append(cab);
    for (const c of [...grupo].sort((a, b) => (a.deporte || "").localeCompare(b.deporte || "", "es") || (a.desde || "").localeCompare(b.desde || ""))) {
      const t = document.createElement("article"); t.className = "noticia";
      t.innerHTML = `<div class="chips"><span class="chip deporte"></span>${c.mano ? `<span class="chip manual">A mano</span>` : ""}</div><h2></h2><span class="meta"></span>`;
      t.querySelector(".deporte").textContent = c.deporte || "—";
      t.querySelector("h2").textContent = c.quien;
      t.querySelector(".meta").textContent = [c.evento, c.desde ? "desde " + c.desde.split("-").reverse().join("/") : ""].filter(Boolean).join(" · ");
      if (c.texto && c.texto !== c.quien) { const r = document.createElement("p"); r.className = "resumen-noticia"; r.textContent = c.texto; t.append(r); }
      const pie = document.createElement("div"); pie.className = "pie";
      // feed o historia, con los mismos datos
      const abrir = (plantilla) => () => {
        Graficas.conDatos(plantilla, { deporte: c.deporte || "", titulo: `¡Clasificó a ${juegos}!`, nombre: c.quien, detalle: c.texto && c.texto !== c.quien ? c.texto.slice(0, 120) : "", plaza: c.plaza || "" });
        estado.tab = "graficas"; dibujar(); window.scrollTo({ top: 0 });
      };
      if (window.Graficas) pie.append(boton("Gráfica", abrir("clasificado")), boton("📱 Historia", abrir("s-clasificado")));
      if (window.Base?.activa()) pie.append(boton("Quitar", async () => {
        try {
          for (const x of [c, ...(c.otros || [])]) await (x.idBase ? Base.borrarDato(x.idBase) : Base.agregarDato({ evento_id: "clasif:" + x.id, evento_titulo: x.quien.slice(0, 200), tipo: "dato", texto: "[QUITAR-CLASIFICADO] " + x.id }));
          avisar("Quitado");
        }
        catch { avisar("No se pudo quitar"); }
      }));
      t.append(pie); lista.append(t);
    }
  }
  lista.insertAdjacentHTML("beforeend", `<p class="ayuda clasif-ayuda">Se arma con lo que detecta el Doc y con lo que cargan acá («+ Agregar clasificado») o desde un resultado («+ Agregar dato» → «Clasificó a LA 2028»).</p>`);
}

// ---------- 📈 marcas cercanas (récords al alcance de argentinos) ----------
// 'auto' = tarea semanal (data/marcas-cercanas.json) · a mano = [MARCA] en la base (y copia para siempre en el archivo) - quitadas
// marca con "puesto" (ej. 2): subir a ese lugar de la tabla histórica; se logra al superar al que está ahí, no al igualarlo
const faltaMarca = (m) => m.record - m.actual + (m.puesto ? 1 : 0);
function listaMarcas() {
  const base = estado.agregadosBase ?? [];
  const mb = estado.marcasBot || {};
  const leer = (a) => { try { return JSON.parse(String(a.texto).replace(/^\[MARCA\]\s*/, "")); } catch { return null; } };
  const vivos = base.filter((a) => String(a.texto || "").startsWith("[MARCA]")).map((a) => ({ ...leer(a), id: a.id, idBase: a.id, mano: true, al_dia: String(a.creado_en || "").slice(0, 10) })).filter((m) => m.deportista);
  const quitadas = new Set([...(mb.quitados || []), ...base.filter((a) => String(a.texto || "").startsWith("[QUITAR-MARCA]")).map((a) => String(a.texto).split("]")[1].trim())]);
  const todas = new Map();
  for (const m of [...(mb.a_mano || []).map((m) => ({ ...m, mano: true })), ...vivos, ...(mb.auto || [])]) todas.set(m.id, m);
  // misma persona + misma marca = una sola: manda la de fecha más nueva (la tarea semanal actualiza los números)
  const unidas = new Map();
  for (const m of [...todas.values()].filter((m) => !quitadas.has(m.id))) {
    m.actual = Number(m.actual); m.record = Number(m.record);
    const k = sinTildes(m.deportista).replace(/[^a-z0-9]/g, "") + "|" + [...palabrasClave(m.que)].slice(0, 3).join(" ");
    const ya = unidas.get(k);
    if (!ya) { unidas.set(k, { ...m, otros: [] }); continue; }
    const [nueva, vieja] = String(m.al_dia || "") > String(ya.al_dia || "") ? [m, ya] : [ya, m];
    unidas.set(k, { ...vieja, ...nueva, otros: [...(ya.otros || []), vieja] });
  }
  const falta = (m) => (m.record && m.actual ? faltaMarca(m) : 1e9);
  // logradas: se quedan 10 días y van primero
  return [...unidas.values()].filter((m) => !m.logrado || (Date.now() - new Date(m.logrado)) / 864e5 <= 10)
    .sort((a, b) => !!b.logrado - !!a.logrado || falta(a) / (a.record || 1) - falta(b) / (b.record || 1));
}
function fmtNum(n) { return Number.isFinite(n) ? n.toLocaleString("es-AR", { maximumFractionDigits: 2 }) : "—"; }

function formMarca() {
  const caja = document.createElement("div"); caja.className = "barra-crear";
  if (!estado.cargandoMarca) {
    const b = boton("+ Agregar marca", () => {
      if (!window.Base?.activa()) return avisar("Entrá con tu mail (arriba a la izquierda) para cargar marcas");
      estado.cargandoMarca = true; dibujar();
    });
    b.className = "btn-crear"; caja.append(b); return caja;
  }
  caja.innerHTML = `<form class="crear"><h3>Agregar marca cercana</h3>
    <label>Deportista o equipo *<input name="deportista" required maxlength="200" placeholder="Ej: Marcos Moneta"></label>
    <label>Deporte *<input name="deporte" list="deps-marca" required placeholder="Ej: Rugby 7s"></label><datalist id="deps-marca">${listaDeportes().map((d) => `<option value="${escapar(d)}">`).join("")}</datalist>
    <label>Qué récord *<input name="que" required maxlength="200" placeholder="Ej: Máximo tryman argentino del Circuito Mundial"></label>
    <div class="fila2"><label>Tiene hoy *<input name="actual" required inputmode="decimal" placeholder="Ej: 204"></label>
      <label>Récord *<input name="record" required inputmode="decimal" placeholder="Ej: 230"></label></div>
    <div class="fila2"><label>Unidad<input name="unidad" maxlength="30" placeholder="Ej: tries, goles, partidos"></label>
      <label>Quién tiene el récord<input name="poseedor" maxlength="120" placeholder="Ej: Santiago Gómez Cora"></label></div>
    <label>Próxima chance (opcional)<input name="proxima" maxlength="160" placeholder="Ej: SVNS de Ciudad del Cabo (6-7/12)"></label>
    <label>Link de la fuente (opcional)<input name="fuente" type="url" placeholder="https://…"></label>
    <p class="ayuda">Solo acumulados que se pueden seguir (tries, goles, partidos, medallas, títulos). La tarea semanal actualiza los números.</p>
    <div class="pie"><button type="submit" class="principal">Guardar</button><button type="button" class="cancelar">Cancelar</button></div></form>`;
  const f = caja.querySelector("form");
  f.querySelector(".cancelar").onclick = () => { estado.cargandoMarca = false; dibujar(); };
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(f)); for (const k in d) d[k] = d[k].trim();
    d.deporte = nombreDeporte(d.deporte);
    if (noCubrimos(`${d.deporte} ${d.que}`)) return avisar("Ese deporte no lo cubrimos");
    const ya = listaMarcas().find((m) => sinTildes(m.deportista) === sinTildes(d.deportista) && parecidos(d.que, "", [m], (x) => x.que).length);
    if (ya && !confirm(`${d.deportista} ya tiene una marca parecida en la lista. ¿Cargarla igual?`)) return;
    f.querySelector("[type=submit]").disabled = true;
    try {
      await Base.agregarDato({ evento_id: "marca-mano:" + Date.now().toString(36), evento_titulo: d.deportista.slice(0, 200), tipo: "dato", texto: "[MARCA] " + JSON.stringify(d) });
      estado.cargandoMarca = false; avisar("Marca agregada"); dibujar();
    } catch { f.querySelector("[type=submit]").disabled = false; avisar("No se pudo guardar. Probá de nuevo"); }
  };
  return caja;
}

function dibujarMarcas(lista) {
  lista.append(formMarca());
  const ms = listaMarcas();
  if (!ms.length) { const p = document.createElement("p"); p.className = "vacio"; p.textContent = "Todavía no hay marcas cercanas. Cargá la primera con «+ Agregar marca»."; lista.append(p); }
  for (const m of ms) {
    const falta = faltaMarca(m), pct = m.record ? Math.max(0, Math.min(100, (m.actual / m.record) * 100)) : 0;
    const t = document.createElement("article"); t.className = "noticia marca-cercana";
    t.innerHTML = `<div class="chips"><span class="chip deporte"></span>${m.logrado ? `<span class="chip logrado">¡Lo logró!</span>` : ""}${m.mano ? `<span class="chip manual">A mano</span>` : ""}</div>
      <h2></h2><p class="mc-que"></p>
      <div class="mc-numeros"><b class="mc-falta"></b><span class="mc-de"></span></div>
      <div class="mc-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="width:${pct.toFixed(1)}%"></i></div>
      <span class="meta"></span>`;
    t.querySelector(".deporte").textContent = m.deporte || "—";
    t.querySelector("h2").textContent = m.deportista;
    t.querySelector(".mc-que").textContent = m.que;
    t.querySelector(".mc-falta").textContent = m.logrado ? (m.puesto ? `Ya es ${m.puesto}º` : "Récord") : falta > 0 ? `Le ${falta === 1 ? "falta" : "faltan"} ${fmtNum(falta)}${m.unidad ? " " + m.unidad : ""}${m.puesto ? ` para ser ${m.puesto}º` : ""}` : m.puesto ? `Ya es ${m.puesto}º` : "Lo igualó";
    t.querySelector(".mc-de").textContent = m.puesto ? `Tiene ${fmtNum(m.actual)} y ${m.poseedor} ${fmtNum(m.record)}${m.primero ? ` · primero, ${m.primero}` : ""}`
      : `${fmtNum(m.actual)} de ${fmtNum(m.record)}${m.poseedor ? ` · récord de ${m.poseedor}` : ""}`;
    t.querySelector(".meta").textContent = [m.proxima ? "Próxima chance: " + m.proxima : "", m.al_dia ? "al " + m.al_dia.split("-").reverse().join("/") : ""].filter(Boolean).join(" · ");
    const pie = document.createElement("div"); pie.className = "pie";
    if (window.Graficas) pie.append(boton("Gráfica", () => {
      const u = m.unidad || "";
      const titulo = m.logrado || falta <= 0 ? "¡Récord histórico!" : `A ${fmtNum(falta)} ${u} de la historia`.replace(/\s+/g, " ");
      const texto = m.logrado || falta <= 0 ? `${m.deportista} ya es ${m.que.charAt(0).toLowerCase() + m.que.slice(1)}${m.poseedor ? `: superó a ${m.poseedor}` : ""}.`
        : `${m.deportista} tiene ${fmtNum(m.actual)} ${u}. El récord (${m.que.charAt(0).toLowerCase() + m.que.slice(1)}) es de ${m.poseedor || "—"}, con ${fmtNum(m.record)}.`;
      if (m.puesto) { const listo = m.logrado || falta <= 0;
        Graficas.conDatos("marca", { titulo: listo ? `Pasó a ${m.poseedor}` : `A ${fmtNum(falta)} ${u} de pasar a ${m.poseedor}`.replace(/\s+/g, " "),
          texto: listo ? `${m.deportista} ya es el ${m.que.charAt(0).toLowerCase() + m.que.slice(1)}.${m.primero ? ` Primero sigue ${m.primero}.` : ""}` : `${m.deportista} tiene ${fmtNum(m.actual)} ${u} y ${m.poseedor}, ${fmtNum(m.record)}. Si lo supera, será el ${m.que.charAt(0).toLowerCase() + m.que.slice(1)}.${m.primero ? ` Primero está ${m.primero}.` : ""}`, credito: "" });
      } else Graficas.conDatos("marca", { titulo, texto: texto.replace(/\s+/g, " "), credito: "" });
      estado.tab = "graficas"; dibujar(); window.scrollTo({ top: 0 });
    }));
    if (m.fuente) { const a = document.createElement("a"); a.href = m.fuente; a.target = "_blank"; a.rel = "noopener"; a.className = "btn-link"; a.textContent = "Fuente"; pie.append(a); }
    if (window.Base?.activa()) pie.append(boton("Quitar", async () => {
      try {
        for (const x of [m, ...(m.otros || [])]) await (x.idBase ? Base.borrarDato(x.idBase) : Base.agregarDato({ evento_id: "marca:" + x.id, evento_titulo: x.deportista.slice(0, 200), tipo: "dato", texto: "[QUITAR-MARCA] " + x.id }));
        avisar("Quitada");
      } catch { avisar("No se pudo quitar"); }
    }));
    t.append(pie); lista.append(t);
  }
  lista.insertAdjacentHTML("beforeend", `<p class="ayuda clasif-ayuda">Récords argentinos, sudamericanos o históricos de acumulados (tries, goles, partidos, medallas, títulos) que un argentino tiene a tiro (20% o menos). Los busca y actualiza una tarea cada semana; también se cargan a mano.</p>`);
}

// ---------- 📅 Días del (efemérides para posteos + aniversarios redondos de doradas olímpicas y paralímpicas) ----------
const REDONDOS = [5, 10, 15, 20, 25, 30];
function listaDias(horizonte = 60) {
  const db = estado.diasBot || {}, base = estado.agregadosBase ?? [];
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const leer = (a) => { try { return JSON.parse(String(a.texto).replace(/^\[DIA\]\s*/, "")); } catch { return null; } };
  const vivos = base.filter((a) => String(a.texto || "").startsWith("[DIA]")).map((a) => ({ ...leer(a), id: a.id, idBase: a.id, mano: true })).filter((d) => d.cuando);
  const quitados = new Set([...(db.quitados || []), ...base.filter((a) => String(a.texto || "").startsWith("[QUITAR-DIA]")).map((a) => String(a.texto).split("]")[1].trim())]);
  const proxima = (mm, dd) => { let f = new Date(hoy.getFullYear(), mm - 1, dd); if (f < hoy) f = new Date(hoy.getFullYear() + 1, mm - 1, dd); return f; };
  const nDomingo = (anio, mm, n) => { const f = new Date(anio, mm - 1, 1); f.setDate(1 + ((7 - f.getDay()) % 7) + 7 * (n - 1)); return f; };
  const items = [];
  const porId = new Map();
  for (const d of [...(db.fijos || []), ...(db.a_mano || []).map((x) => ({ ...x, mano: true })), ...vivos]) {
    const id = d.id || "fijo-" + d.cuando + "-" + sinTildes(d.nombre).slice(0, 20);
    if (quitados.has(id)) continue;
    const [mm, dd] = d.cuando.split("-").map(Number);
    porId.set(id, { ...d, id, fecha: proxima(mm, dd), tipo: "dia" });
  }
  items.push(...porId.values());
  for (const v of db.variables || []) {
    const [n, , mm] = v.cuando.split("-"); let f = nDomingo(hoy.getFullYear(), +mm, +n);
    if (f < hoy) f = nDomingo(hoy.getFullYear() + 1, +mm, +n);
    items.push({ ...v, id: "var-" + v.cuando, fecha: f, tipo: "dia" });
  }
  for (const o of db.oros || []) {
    const [a, mm, dd] = o.fecha.split("-").map(Number);
    const f = proxima(mm, dd), anios = f.getFullYear() - a;
    if (!REDONDOS.includes(anios)) continue;
    items.push({ id: "oro-" + o.fecha + "-" + sinTildes(o.quien).slice(0, 12), fecha: f, tipo: "oro", anios, nombre: `${anios} años de la dorada de ${o.quien}`, nota: `${o.prueba} · ${o.juegos}${o.tipo === "paralimpico" ? " (Paralímpicos)" : ""}`, o });
  }
  return items.map((d) => ({ ...d, falta: Math.round((d.fecha - hoy) / 864e5) })).filter((d) => d.falta <= horizonte).sort((a, b) => a.falta - b.falta);
}
function formDia() {
  const caja = document.createElement("div"); caja.className = "barra-crear";
  if (!estado.cargandoDia) {
    const b = boton("+ Agregar día", () => { if (!window.Base?.activa()) return avisar("Entrá con tu mail (arriba a la izquierda) para cargar días"); estado.cargandoDia = true; dibujar(); });
    b.className = "btn-crear"; caja.append(b); return caja;
  }
  caja.innerHTML = `<form class="crear"><h3>Agregar día</h3>
    <label>Fecha (se repite todos los años) *<input name="fecha" type="date" required></label>
    <label>Nombre *<input name="nombre" required maxlength="160" placeholder="Ej: Día del Hockey"></label>
    <label>Nota (opcional)<input name="nota" maxlength="300" placeholder="Ej: idea de posteo, de dónde sale la fecha"></label>
    <div class="pie"><button type="submit" class="principal">Guardar</button><button type="button" class="cancelar">Cancelar</button></div></form>`;
  const f = caja.querySelector("form");
  f.querySelector(".cancelar").onclick = () => { estado.cargandoDia = false; dibujar(); };
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(f)); const cuando = d.fecha.slice(5);
    if (listaDias(400).some((x) => x.tipo === "dia" && x.cuando === cuando && sinTildes(x.nombre) === sinTildes(d.nombre.trim()))) return avisar("Ese día ya está");
    f.querySelector("[type=submit]").disabled = true;
    try {
      await Base.agregarDato({ evento_id: "dia-mano:" + Date.now().toString(36), evento_titulo: d.nombre.trim().slice(0, 200), tipo: "dato", texto: "[DIA] " + JSON.stringify({ cuando, nombre: d.nombre.trim(), nota: d.nota.trim() }) });
      estado.cargandoDia = false; avisar("Día agregado"); dibujar();
    } catch { f.querySelector("[type=submit]").disabled = false; avisar("No se pudo guardar. Probá de nuevo"); }
  };
  return caja;
}
function graficaDia(d) {
  if (d.tipo === "oro") Graficas.conDatos("marca", { titulo: `Hace ${d.anios} años`, texto: `${d.o.quien} ganaba la medalla DORADA en ${d.o.juegos}${d.o.tipo === "paralimpico" ? " (Paralímpicos)" : ""}: ${d.o.prueba}.`, credito: "" });
  else Graficas.conDatos("marca", { titulo: d.nombre, texto: d.nota || "", credito: "" });
  estado.tab = "graficas"; dibujar(); window.scrollTo({ top: 0 });
}
function dibujarDias(lista) {
  lista.append(formDia());
  const ds = listaDias();
  const fmt = (f) => f.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  for (const d of ds) {
    const t = document.createElement("article"); t.className = "noticia dia-del" + (d.tipo === "oro" ? " dia-oro" : "");
    t.innerHTML = `<div class="chips"><span class="chip falta"></span>${d.tipo === "oro" ? `<span class="chip logrado">Aniversario</span>` : ""}${d.mano ? `<span class="chip manual">A mano</span>` : ""}</div><h2></h2><p class="mc-que"></p><span class="meta"></span>`;
    t.querySelector(".falta").textContent = d.falta === 0 ? "Hoy" : d.falta === 1 ? "Mañana" : `En ${d.falta} días`;
    t.querySelector("h2").textContent = d.nombre;
    t.querySelector(".mc-que").textContent = d.nota || "";
    t.querySelector(".meta").textContent = fmt(d.fecha);
    const pie = document.createElement("div"); pie.className = "pie";
    if (window.Graficas) pie.append(boton("Gráfica", () => graficaDia(d)));
    if (d.tipo === "dia" && window.Base?.activa()) pie.append(boton("Quitar", async () => {
      try { await (d.idBase ? Base.borrarDato(d.idBase) : Base.agregarDato({ evento_id: "dia:" + d.id, evento_titulo: d.nombre.slice(0, 200), tipo: "dato", texto: "[QUITAR-DIA] " + d.id })); avisar("Quitado"); } catch { avisar("No se pudo quitar"); }
    }));
    t.append(pie); lista.append(t);
  }
  lista.insertAdjacentHTML("beforeend", `<p class="ayuda clasif-ayuda">Próximos 60 días. Aniversarios: solo doradas olímpicas y paralímpicas, a los 5, 10, 15, 20, 25 y 30 años. Revisá la fecha antes de publicar.</p>`);
}

// ---------- varios ----------
function avisar(txt) {
  const a = $("#aviso"); a.textContent = txt; a.hidden = false;
  clearTimeout(avisar.t); avisar.t = setTimeout(() => (a.hidden = true), Math.max(1600, String(txt).length * 60));
}
function escapar(s) { return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

function chips(id, clave) {
  $(id).querySelectorAll("button").forEach((b) => (b.onclick = () => {
    estado[clave] = b.dataset.v;
    $(id).querySelectorAll("button").forEach((x) => x.classList.toggle("activo", x === b));
    dibujar();
  }));
}
chips("#filtro-estado", "filtroEstado");
chips("#filtro-tipo", "filtroTipo");
document.querySelectorAll(".pestanas button[data-tab]").forEach((b) => (b.onclick = () => {
  estado.tab = b.dataset.tab; const f = estado.fondo; estado.fondo = 0; llenarDeportes(); dibujar(); estado.fondo = f; window.scrollTo({ top: 0 });
}));
["#buscar", "#deporte"].forEach((s) => $(s).addEventListener("input", dibujar));
$("#ver-publicados").addEventListener("change", dibujar);
$("#rango").addEventListener("change", dibujar);
$("#recargar").onclick = cargar;
// modo noche: el botón alterna claro/noche; si nunca se tocó, sigue lo que tenga el celu/compu
function temaActual() {
  return document.documentElement.dataset.theme || "dark";
}
function pintarBotonTema() {
  const noche = temaActual() === "dark";
  // sol o luna, dibujados (sin emojis)
  $("#tema").innerHTML = noche ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0-5 1 3h-2l1-3Zm0 20-1-3h2l-1 3ZM2 12l3-1v2l-3-1Zm20 0-3 1v-2l3 1ZM4.9 4.9l2.8 1.4-1.4 1.4-1.4-2.8Zm14.2 14.2-2.8-1.4 1.4-1.4 1.4 2.8ZM4.9 19.1l1.4-2.8 1.4 1.4-2.8 1.4ZM19.1 4.9l-1.4 2.8-1.4-1.4 2.8-1.4Z"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 15.3A8.5 8.5 0 0 1 8.7 4 8.5 8.5 0 1 0 20 15.3Z"/></svg>';
  $("#tema").title = noche ? "Modo día" : "Modo noche";
  document.querySelector('meta[name="theme-color"]').content = noche ? "#0A1626" : "#F6F3EC";
}
$("#tema").onclick = () => {
  const nuevo = temaActual() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = nuevo;
  try { localStorage.setItem("ad-tema", nuevo); } catch {}
  pintarBotonTema();
};
pintarBotonTema();
// al volver a la pestaña se actualizan los datos, pero sin redibujar si estás escribiendo una nota o armando una gráfica (se perdía lo abierto)
document.addEventListener("visibilitychange", () => { if (!document.hidden) enFondo(cargar); else anotarTab(); });
// (es un contador: si dos cosas corren a la vez, la que termina primero no habilita a la otra a redibujar)
function enFondo(fn) { estado.fondo = (estado.fondo || 0) + 1; const fin = () => (estado.fondo = Math.max(0, estado.fondo - 1)); try { const r = fn(); if (r?.finally) r.finally(fin); else fin(); } catch (e) { fin(); throw e; } }

// links que abren una pestaña o un evento (los usa el widget de Android): #ver=marcas · #ver=resultados:<id> · #ver=crear
function abrirDesdeLink() {
  const m = location.hash.match(/^#ver=(hoy|resultados|agenda|marcas|dias|numeros|graficas|crear)(?::([\w-]+))?$/); if (!m) return;
  history.replaceState(null, "", location.pathname + location.search);
  estado.tab = m[1] === "crear" ? "resultados" : m[1]; if (m[2]) estado.abiertos.add(m[2]);
  estado.irA = m[2] || null;
  if (estado.listo) { llenarDeportes(); dibujar(); window.scrollTo({ top: 0 }); irAlEvento(); }
  if (m[1] === "crear") abrirCrear();
}
// espera a que el panel cargue y a que entre la sesión (hasta 10 segundos) y toca "+ Crear evento"
function abrirCrear(vuelta = 0) {
  if (estado.creando || estado.tab !== "resultados") return;
  const b = document.querySelector("#lista .btn-crear, .btn-crear");
  if (estado.listo && b && (window.Base?.activa() || vuelta > 24)) return b.click();
  if (vuelta < 40) setTimeout(() => abrirCrear(vuelta + 1), 400);
}
function irAlEvento() { if (!estado.irA) return; const id = estado.irA; estado.irA = null;
  document.querySelector(`#lista [data-evento="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center" }); }
window.addEventListener("hashchange", abrirDesdeLink); abrirDesdeLink();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => r.update()).catch(() => {});
  // versión nueva del panel: ya no se recarga sola (cortaba lo que estabas cargando). Aparece un aviso con "Actualizar";
  // si la pestaña está en segundo plano y no hay nada abierto a medio cargar, se actualiza al volver.
  let avisado = false;
  const ocupado = () => estado.tab === "graficas" || estado.tab === "reel" || !!document.querySelector("form.crear, .w-pl, .w-editar, .acred-form, .g-editor, [contenteditable='true']:focus") || [...document.querySelectorAll("input, textarea")].some((el) => el.type !== "search" && el.type !== "hidden" && el.value && el.closest("form"));
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (avisado) return; avisado = true;
    const bar = document.createElement("div"); bar.className = "aviso-version";
    bar.innerHTML = `Hay una versión nueva del panel. <button type="button">Actualizar</button>`;
    bar.querySelector("button").onclick = () => location.reload();
    document.body.append(bar);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !ocupado()) location.reload(); });
  });
}
// la base compartida avisa cuando cambian los publicados (de este u otro dispositivo)
// la base avisa la 1ª vez (con datos o null si no hay sesión): cuando llegaron las tres, se dibuja (ver cargar())
const llegoBase = new Set(); let baseOk; const baseLista = new Promise((r) => (baseOk = r));
const base1 = (k) => { llegoBase.add(k); if (llegoBase.size >= 3) baseOk(); return estado.listo; };
window.alCambiarPublicados = (mapa) => { estado.publicados = mapa ?? leerPublicados(); if (base1("p")) enFondo(dibujar); programarPasada(); };
// gráficas a medio hacer del equipo: se miran al entrar, al guardar una y cada minuto
async function traerGraficasEq() {
  if (!window.Base?.activa()) return;
  const filas = await Base.graficas(); if (!filas) return; // null: falta la tabla
  const antes = [...(estado.graficasEq?.keys() || [])].sort().join(); estado.graficasEq = new Map(filas.map((f) => [f.evento_id, f]));
  if (antes !== [...estado.graficasEq.keys()].sort().join() && estado.tab === "resultados") enFondo(dibujar);
}
window.alEntrar = window.alGuardarGrafica = traerGraficasEq;
setInterval(() => { if (!document.hidden) traerGraficasEq(); }, 60e3);
window.alCambiarAgregados = (filas) => { estado.agregadosBase = filas; combinar(); if (base1("a")) enFondo(dibujar); programarPasada(); };
window.alCambiarContactos = (mapa) => { estado.contactos = mapa; if (estado.tab === "ba" && !document.querySelector(".acred-form")) dibujar(); };
window.alCambiarAcred = (filas) => {
  // no redibujar mientras alguien escribe el pedido
  estado.acred = filas;
  if (estado.tab === "ba" && !document.querySelector(".acred-form")) dibujar();
};
window.alCambiarManuales = (filas) => { estado.manualesBase = filas; combinar(); if (base1("m")) { llenarDeportes(); enFondo(dibujar); } programarPasada(); };
window.Base?.iniciar();
cargar();

// el logo de arriba vuelve al inicio (Hoy)
{
  const ir = () => { estado.tab = "hoy"; llenarDeportes(); dibujar(); window.scrollTo({ top: 0 }); };
  const m = document.getElementById("ir-inicio");
  m?.addEventListener("click", ir);
  m?.addEventListener("keydown", (ev) => { if (ev.key === "Enter") ir(); });
}
