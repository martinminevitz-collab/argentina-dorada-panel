// EDITOR DE GRÁFICAS – copia de las plantillas de Canva ("Nuevas graficas") para editarlas desde el panel.
// Cambiás textos y fotos, y descargás las imágenes listas para Instagram (1080 px de ancho).
// Todo pasa en el teléfono/compu: las fotos no se suben a ningún lado.
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // DORADA / PLATEADA / BRONCE en mayúscula salen con el color de su medalla
  // Una sola pasada (antes eran varias y la 2ª pintaba el "oro" de class="g-med-oro" que había puesto la 1ª → se rompía el texto con CAMPEÓN)
  const L = "\\wÁÉÍÓÚÑáéíóúñ";
  const claseMed = (p) => /^campe|^dorad|^oro/i.test(p) ? "g-med-oro" : /^platead|^plata/i.test(p) ? "g-med-plata" : "g-med-bronce";
  const pintaMed = (re) => (h) => h.replace(re, (m, pre, pal, i, todo) =>
    /^plata$/i.test(pal) && /\bdel\s*$/i.test(todo.slice(0, i) + pre) ? m : `${pre}<span class="${claseMed(pal)}">${pal}</span>`); // "Mar del Plata" no se pinta
  const colorMed = pintaMed(new RegExp(`(^|[^${L}])(CAMPE(?:Ó|O)N(?:ES|AS|A)?|DORAD[AO]S?|ORO|PLATEAD[AO]S?|PLATA|BRONCES?)(?![${L}])`, "g"));
  // solo récords de verdad (argentino, mundial, "nuevo récord"…), no el récord de grupos de esgrima
  const RE_REC = /((?:(?:nuevo|nueva|bati[oó]|rompi[oó]|super[oó]|igual[oó]|estableci[oó]|marc[oó])\s+(?:el\s+|un\s+|su\s+)?)r[eé]cords?|r[eé]cords?(?=\s+(?:argentin|nacional|sudamerican|panamerican|american|continental|mundial|ol[ií]mpic|paral[ií]mpic|personal|juvenil|junior|del campeonato|de los juegos|hist[oó]ric|de la competencia|del torneo|de pista|de campeonato)))/gi;
  const conRecord = (h) => h.replace(RE_REC, (w) => w.replace(/r[eé]cords?/i, (r) => `<b class="g-record">${/s$/i.test(r) ? "RÉCORDS" : "RÉCORD"}</b>`));
  const br = (s) => conRecord(colorMed(esc(s))).replace(/\n/g, "<br>");
  // títulos: también con minúsculas ("¡Medalla dorada!", "Oro para Argentina") y CAMPEÓN/CAMPEONA, en el color de su medalla
  const colorMedTit = pintaMed(new RegExp(`(^|[^${L}])(campe(?:ó|o)n(?:es|as|a)?|dorad[ao]s?|oro|platead[ao]s?|plata|bronces?)(?![${L}])`, "gi"));
  const tit = (s) => conRecord(colorMedTit(esc(s))).replace(/\n/g, "<br>");
  const TAM = { feed: [1080, 1350], story: [1080, 1920] };
  const LIBRERIA = "https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js";
  const FUENTES = "https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Montserrat:wght@400;600;700&display=swap";

  // ---------- campos de cada tipo de página ----------
  const C = {
    deporte: { label: "Deporte", ej: "Básquet 3x3" },
    torneo: { label: "Torneo", ej: "Americup - El Salvador" },
    instancia: { label: "Instancia", ej: "Cuartos de final" },
    titulo: { label: "Título", ej: "Argentina entre los ocho mejores del continente", area: true },
    texto: { label: "Texto", ej: "En ambas ramas…", area: true },
    credito: { label: "Crédito de la foto", ej: "CAB" },
    tam: { label: "Tamaño del texto", rango: [60, 150, 5] },
  };
  // plantillas apagadas por ahora: "medalla-juegos" (cintas y franja naranja) tiene el estilo de Dakar 2026 → que no la usen sin querer. Para volver, sacarla de acá.
  // La de todos los días es "medalla".
  const APAGADAS = new Set(["medalla-juegos"]);
  // marca de un resultado: primero un tiempo (2:08.31, 1:02:45), si no un número con unidad después de "con/marca/tiempo/registro"
  // o después de la posición (78,45 m · 10.23 s · 8.123 puntos · 145 kg). Nunca la prueba ("200 m espalda" va antes).
  function marcaDe(l) {
    l = String(l || "");
    const t = l.match(/\b\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\b/); if (t) return t[0];
    const uni = "(?:m|mts|metros|cm|s|seg|segundos|pts|puntos|kg|km)";
    const num = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s?(${uni})\\b`, "i");
    const tras = (re) => { const i = l.search(re); if (i < 0) return null; const r = l.slice(i);
      for (const m of r.matchAll(new RegExp(num.source, "gi"))) if (!/\ben(\s+(los|las|el|la))?\s*$/i.test(r.slice(0, m.index))) return m; // "en los 1500 m" es la prueba
      return null; };
    const m = tras(/\b(con|marca|tiempo|registro|registr[oó]|lanz[oó]|salt[oó]|sum[oó]|levant[oó])\b/i) || tras(/\d+\s*[°º]/);
    if (!m) return "";
    const u = m[2].toLowerCase().replace(/^(mts|metros)$/, "m").replace(/^(seg|segundos)$/, "s").replace(/^puntos$/, "pts");
    return `${m[1]} ${u}`;
  }
  // para usar la portada sola (sin carrusel) o como primera imagen de otra cosa
  const DESLIZA = { k: "desliza", label: "Cartel \"Deslizá\"", opciones: [["si", "Mostrar"], ["no", "Sacar"]] };
  const TIPOS = {
    portada: { formato: "feed", nombre: "Portada", campos: ["deporte", "torneo", "titulo", "credito", DESLIZA] },
    placa: { formato: "feed", nombre: "Placa de texto", campos: ["titulo", "texto", "tam", "credito"] },
    medalla: { formato: "feed", nombre: "Portada medalla", campos: ["deporte", "torneo",
      { k: "medalla", label: "Medalla", opciones: [["oro", "Dorada"], ["plata", "Plateada"], ["bronce", "Bronce"]] },
      { k: "nombre", label: "Deportista o equipo", ej: "Nombre Apellido" }, { k: "prueba", label: "Prueba o categoría (opcional)", ej: "74 kg · Estilo libre" }, "credito", DESLIZA] },
    "s-medalla": { formato: "story", nombre: "Historia medalla", campos: ["deporte", "torneo",
      { k: "medalla", label: "Medalla", opciones: [["oro", "Dorada"], ["plata", "Plateada"], ["bronce", "Bronce"]] },
      { k: "nombre", label: "Deportista o equipo", ej: "Nombre Apellido" }, { k: "prueba", label: "Prueba o categoría (opcional)", ej: "74 kg · Estilo libre" }, "credito"] },
    "medalla-juegos": { formato: "feed", nombre: "Portada medalla Juegos", campos: [
      { k: "prueba", label: "Deporte · prueba", ej: "Natación · 200 m espalda" }, { k: "nombre", label: "Deportista", ej: "Cecilia Dieleke" },
      { k: "medalla", label: "Medalla", opciones: [["oro", "Dorada"], ["plata", "Plateada"], ["bronce", "Bronce"]] },
      { k: "evento", label: "Evento", ej: "Dakar 2026 - Juegos Olímpicos de la Juventud" }, "credito", DESLIZA] },
    "s-portada": { formato: "story", nombre: "Historia portada", campos: ["deporte", "torneo", "instancia",
      { k: "linea1", label: "Título (línea blanca)", ej: "Argentina" }, { k: "linea2", label: "Título (línea celeste)", ej: "a la final" }, "credito"] },
    "s-texto": { formato: "story", nombre: "Historia con texto", campos: ["deporte", "torneo", "instancia", "titulo", "texto", "tam", "credito"] },
    "s-sets": { formato: "story", nombre: "Historia marcador por sets", campos: ["deporte", "torneo",
      { k: "arg", label: "Argentinos", ej: "García/Frascaroli" }, { k: "rival", label: "Rival", ej: "Paniagua/Reyes" },
      { k: "rival_pais", label: "País rival (3 letras)", ej: "DOM" }, { k: "sets", label: "Sets (ARG-rival, separados por coma)", ej: "21-16, 21-12" },
      { k: "frase", label: "Frase", ej: "¡A cuartos de final!" }, "credito"] },
    "s-partido": { formato: "story", nombre: "Historia partido", campos: ["deporte", "torneo", "instancia",
      { k: "gl", label: "Goles/puntos ARG", ej: "3" }, { k: "gv", label: "Goles/puntos rival", ej: "1" },
      { k: "rival_pais", label: "Rival (3 letras)", ej: "BRA" }, { k: "frase", label: "Frase", ej: "Victoria clave" },
      { k: "goleadores", label: "Goleadores / detalle", ej: "Nombre · 00' | Nombre · 00'" }, "credito"] },
    "s-posicion": { formato: "story", nombre: "Historia posición y marca", campos: ["deporte", "torneo", "instancia",
      { k: "prueba", label: "Prueba", ej: "Lanzamiento de jabalina" }, { k: "nombre", label: "Deportista", ej: "Nombre Apellido" },
      { k: "posicion", label: "Posición", ej: "3°" }, { k: "marca", label: "Marca", ej: "78,45 m" },
      { k: "record", label: "Récord (opcional, si hizo uno)", ej: "Récord argentino" }, "credito"] },
    convocados: { formato: "feed", nombre: "Convocados", campos: ["deporte", "torneo",
      { k: "titulo", label: "Título", ej: "Convocadas" },
      { k: "lista", label: "Lista (una persona por línea: número de camiseta, nombre y, con \" - \", club o puesto. El número es opcional)", ej: "10 Nombre Apellido - Club", area: true, filas: 10 },
      { k: "dt", label: "Entrenador/a (opcional)", ej: "Fernando Ferrara" }, "credito"] },
    grupos: { formato: "feed", nombre: "Grupos", sinFoto: true, campos: ["deporte", "torneo", "instancia",
      { k: "grupos", label: "Grupos (uno por línea: \"Grupo A: Argentina, Brasil, Chile\")", ej: "Grupo A: Argentina, Brasil, Chile, Perú", area: true, filas: 8 }] },
    fixture: { formato: "story", nombre: "Fixture", sinFoto: true, campos: ["deporte", "torneo",
      { k: "partidos", label: "Partidos (uno por línea: fecha | hora | rival (sigla) | instancia)", ej: "Sáb 15/11 | 15:00 | Brasil (BRA) | Fase de grupos", area: true, filas: 8 },
      { k: "nota", label: "Nota (opcional)", ej: "Horarios de Argentina · TV: DSports" }] },
    agenda: { formato: "story", nombre: "Agenda del día", sinFoto: true, campos: [
      { k: "titulo", label: "Título", ej: "Agenda del día" }, { k: "fecha", label: "Día", ej: "Sábado 15/11" }, "torneo",
      { k: "items", label: "Agenda (uno por línea: hora | deporte | quién y qué)", ej: "10:00 | Natación | Agostina Hein - 400 m libre (final)", area: true, filas: 10 },
      { k: "nota", label: "Nota (opcional)", ej: "Horarios de Argentina" }] },
    records: { formato: "feed", nombre: "Récords", sinFoto: true, campos: ["deporte", "torneo",
      { k: "titulo", label: "Título", ej: "Récords argentinos" },
      { k: "items", label: "Récords (uno por línea: nombre | prueba | marca | récord)", ej: "Agostina Hein | 100 m libre | 55.36 | Récord argentino absoluto", area: true, filas: 10 },
      { k: "nota", label: "Nota (opcional)", ej: "Campeonato Argentino Open · Buenos Aires" }] },
    "s-records": { formato: "story", nombre: "Historia récords", sinFoto: true, campos: ["deporte", "torneo",
      { k: "titulo", label: "Título", ej: "Récords argentinos" },
      { k: "items", label: "Récords (uno por línea: nombre | prueba | marca | récord)", ej: "Agostina Hein | 100 m libre | 55.36 | Récord argentino absoluto", area: true, filas: 10 },
      { k: "nota", label: "Nota (opcional)", ej: "Campeonato Argentino Open · Buenos Aires" }] },
    "s-convocados": { formato: "story", nombre: "Historia convocados", campos: ["deporte", "torneo",
      { k: "titulo", label: "Título", ej: "Convocadas" },
      { k: "lista", label: "Lista (una persona por línea: número, nombre y, con \" - \", club o puesto)", ej: "10 Nombre Apellido - Club", area: true, filas: 12 },
      { k: "dt", label: "Entrenador/a (opcional)", ej: "Fernando Ferrara" }, "credito"] },
    "s-grupos": { formato: "story", nombre: "Historia grupos", sinFoto: true, campos: ["deporte", "torneo", "instancia",
      { k: "titulo", label: "Título (opcional, ej. cuando va un solo grupo)", ej: "El grupo de Argentina" },
      { k: "grupos", label: "Grupos (uno por línea: \"Grupo A: Argentina, Brasil, Chile\")", ej: "Grupo A: Argentina, Brasil, Chile, Perú", area: true, filas: 8 }] },
    lateral: { formato: "feed", nombre: "Placa foto al costado", campos: ["titulo", "texto", "tam", "credito"] },
    sede: { formato: "feed", nombre: "Sede confirmada", campos: ["deporte",
      { k: "etiqueta", label: "Arriba del evento", ej: "¡Es oficial!" }, { k: "evento", label: "Evento", ej: "Mundial de Hockey 2030" },
      { k: "ciudad", label: "Sede (ciudad, país)", ej: "Buenos Aires, Argentina" }, { k: "fechas", label: "Fechas (opcional)", ej: "Del 4 al 18 de julio de 2030" },
      { k: "detalle", label: "Detalle (opcional)", ej: "Argentina vuelve a recibir un Mundial después de 20 años" }, "credito"] },
    "s-sede": { formato: "story", nombre: "Historia sede confirmada", campos: ["deporte",
      { k: "etiqueta", label: "Arriba del evento", ej: "¡Es oficial!" }, { k: "evento", label: "Evento", ej: "Mundial de Hockey 2030" },
      { k: "ciudad", label: "Sede (ciudad, país)", ej: "Buenos Aires, Argentina" }, { k: "fechas", label: "Fechas (opcional)", ej: "Del 4 al 18 de julio de 2030" },
      { k: "detalle", label: "Detalle (opcional)", ej: "Argentina vuelve a recibir un Mundial después de 20 años" }, "credito"] },
    clasificados: { formato: "feed", nombre: "Clasificados", logo: true, campos: [
      { k: "titulo", label: "Título", ej: "Clasificados a Los Ángeles 2028" },
      { k: "lista", label: "Clasificados (uno por línea: deporte | quién)", ej: "Hockey | Las Leonas", area: true, filas: 10 },
      { k: "total", label: "Número grande (vacío = cuenta la lista)", ej: "" }, { k: "etiqueta", label: "Debajo del número", ej: "plazas" },
      { k: "nuevo", label: "Último en sumarse (opcional)", ej: "Rugby 7 · Los Pumas 7s" }, "credito"] },
    "s-clasificado": { formato: "story", nombre: "Historia clasificado", logo: true, campos: ["deporte",
      { k: "titulo", label: "Título", ej: "¡Clasificada a Los Ángeles 2028!" }, { k: "nombre", label: "Quién", ej: "Nombre Apellido" },
      { k: "detalle", label: "Cómo clasificó (opcional)", ej: "Ganó el oro en los Juegos Panamericanos" },
      { k: "plaza", label: "Número de plaza (opcional)", ej: "12" }, "credito"] },
    clasificado: { formato: "feed", nombre: "Clasificado", logo: true, campos: ["deporte",
      { k: "titulo", label: "Título", ej: "¡Clasificada a Los Ángeles 2028!" }, { k: "nombre", label: "Quién", ej: "Nombre Apellido" },
      { k: "detalle", label: "Cómo clasificó (opcional)", ej: "Ganó el oro en los Juegos Panamericanos" },
      { k: "plaza", label: "Número de plaza (opcional)", ej: "12" }, "credito"] },
  };

  // ---------- plantillas (como vienen de Canva) ----------
  const PLANTILLAS = {
    carrusel: { nombre: "Carrusel feed", paginas: () => [
      pag("portada", { deporte: "Básquet 3x3", torneo: "Americup - El Salvador", titulo: "Argentina entre los ocho mejores del continente", credito: "CAB" }),
      pag("placa", { titulo: "Femenino y masculino", texto: "En ambas ramas, los seleccionados argentinos se despidieron de la Americup en cuartos de final.", credito: "CAB" }),
      pag("placa", { titulo: "La final", texto: "El argentino largó tercero y en los últimos 500 metros pasó a sus rivales para quedarse con el oro.", credito: "Nombre Apellido / Agencia", fondo: "claro" }),
    ] },
    lateral: { nombre: "Carrusel foto al costado", paginas: () => [
      pag("portada", { deporte: "Remo", torneo: "Mundial de Remo 2026", titulo: "Argentina, a la final", credito: "AAR" }),
      pag("lateral", { titulo: "La regata", texto: "El doble par ligero terminó segundo en su semifinal y se metió entre los seis mejores del mundo.", credito: "AAR" }),
      pag("lateral", { titulo: "Lo que viene", texto: "La final se corre el domingo a las 9:30 (hora argentina).", credito: "AAR", acento: "dorado" }),
    ] },
    medalla: { nombre: "Medalla", paginas: () => [
      pag("medalla", { deporte: "Lucha", torneo: "Panamericano 2026", medalla: "oro", nombre: "Nombre Apellido", prueba: "74 kg · Estilo libre", credito: "Nombre Apellido / Agencia" }),
      pag("placa", { titulo: "La final", texto: "Cómo fue la final y qué significa la medalla.", credito: "Nombre Apellido / Agencia" }),
    ] },
    "medalla-juegos": { nombre: "Medalla multideportivo", paginas: () => [
      pag("medalla-juegos", { prueba: "Natación · 200 m espalda", nombre: "Cecilia Dieleke", medalla: "oro", evento: "Dakar 2026 - Juegos Olímpicos de la Juventud", credito: "Olympics" }),
      pag("placa", { titulo: "La final", texto: "Ganó los 200 m espalda con 2:10.05: nuevo récord argentino y sudamericano.", credito: "Olympics", acento: "naranja" }),
      pag("placa", { titulo: "El momento", texto: "“Esto es lo que venía a buscar. Es un sueño cumplido.”\nCecilia Dieleke, 17 años.", credito: "Olympics", fondo: "claro", acento: "naranja" }),
    ] },
    "s-medalla": { nombre: "Historia medalla", paginas: () => [
      pag("s-medalla", { deporte: "Lucha", torneo: "Panamericano 2026", medalla: "oro", nombre: "Nombre Apellido", prueba: "74 kg · Estilo libre", credito: "Nombre Apellido / Agencia" }) ] },
    historia: { nombre: "Historia portada + texto", paginas: () => [
      pag("s-portada", { deporte: "Tenis", torneo: "Copa Davis 2026", instancia: "Cuartos de final", linea1: "Argentina", linea2: "a la final", credito: "Nombre Apellido / Agencia" }),
      pag("s-texto", { deporte: "Tenis", torneo: "Copa Davis 2026", instancia: "Cuartos de final", titulo: "Histórico", texto: "Argentina volvió a demostrar su carácter en una jornada decisiva. El equipo ganó con autoridad y avanzó a la próxima instancia.", credito: "Nombre Apellido / Agencia" }),
    ] },
    sets: { nombre: "Historia por sets", paginas: () => [
      pag("s-sets", { deporte: "Beach vóley", torneo: "Dakar 2026", arg: "García/Frascaroli", rival: "Paniagua/Reyes", rival_pais: "DOM", sets: "21-16, 21-12", frase: "¡A cuartos de final!", credito: "FEVA" })] },
    partido: { nombre: "Historia partido", paginas: () => [
      pag("s-partido", { deporte: "Fútbol", torneo: "Torneo 2026", instancia: "Final", gl: "3", gv: "1", rival_pais: "BRA", frase: "Victoria clave", goleadores: "Nombre · 00' | Nombre · 00'", credito: "Nombre Apellido / Agencia" })] },
    posicion: { nombre: "Historia posición", paginas: () => [
      pag("s-posicion", { deporte: "Atletismo", torneo: "Grand Prix 2026", instancia: "Final", prueba: "Lanzamiento de jabalina", nombre: "Nombre Apellido", posicion: "3°", marca: "78,45 m", record: "", credito: "Nombre Apellido / Agencia" })] },
    convocados: { nombre: "Convocados", paginas: () => [
      pag("convocados", { deporte: "Hockey", torneo: "Pro League 2026", titulo: "Convocadas", dt: "Fernando Ferrara",
        lista: "1 Cristina Cosentino - Arquera\n4 Agustina Gorzelany\n7 Valentina Raposo\n9 Victoria Sauze\n11 Agustina Albertarrio\n12 María José Granatto\n14 Julieta Jankunas\n15 Rocío Sánchez Moccia\n17 Sofía Toccalino\n20 Eugenia Trinchinetti", credito: "CAH" })] },
    grupos: { nombre: "Grupos", paginas: () => [
      pag("grupos", { deporte: "Básquet", torneo: "AmeriCup 2026", instancia: "Así quedaron los grupos",
        grupos: "Grupo A: Argentina, Brasil, Uruguay, Panamá\nGrupo B: Estados Unidos, Canadá, México, Colombia\nGrupo C: Puerto Rico, Venezuela, Dominicana, Chile" })] },
    "s-convocados": { nombre: "Historia convocados", paginas: () => [
      pag("s-convocados", { deporte: "Hockey", torneo: "Pro League 2026", titulo: "Convocadas", dt: "Fernando Ferrara",
        lista: "1 Cristina Cosentino - Arquera\n4 Agustina Gorzelany\n7 Valentina Raposo\n9 Victoria Sauze\n11 Agustina Albertarrio\n12 María José Granatto\n14 Julieta Jankunas\n15 Rocío Sánchez Moccia", credito: "CAH" })] },
    "s-grupos": { nombre: "Historia grupos", paginas: () => [
      pag("s-grupos", { deporte: "Básquet", torneo: "AmeriCup 2026", instancia: "Así quedaron los grupos",
        grupos: "Grupo A: Argentina, Brasil, Uruguay, Panamá\nGrupo B: Estados Unidos, Canadá, México, Colombia\nGrupo C: Puerto Rico, Venezuela, Dominicana, Chile" })] },
    sede: { nombre: "Sede confirmada", paginas: () => [
      pag("sede", { deporte: "Hockey", etiqueta: "¡Es oficial!", evento: "Mundial de Hockey 2030", ciudad: "Buenos Aires, Argentina", fechas: "Del 4 al 18 de julio de 2030", detalle: "", credito: "CAH" })] },
    "s-sede": { nombre: "Historia sede confirmada", paginas: () => [
      pag("s-sede", { deporte: "Hockey", etiqueta: "¡Es oficial!", evento: "Mundial de Hockey 2030", ciudad: "Buenos Aires, Argentina", fechas: "Del 4 al 18 de julio de 2030", detalle: "", credito: "CAH" })] },
    fixture: { nombre: "Fixture", paginas: () => [
      pag("fixture", { deporte: "Básquet", torneo: "AmeriCup 2026",
        partidos: "Sáb 15/11 | 15:00 | Brasil (BRA) | Fase de grupos\nLun 17/11 | 18:30 | Uruguay (URU) | Fase de grupos\nMié 19/11 | 21:00 | Panamá (PAN) | Fase de grupos", nota: "Horarios de Argentina" })] },
    agenda: { nombre: "Agenda del día", paginas: () => [
      pag("agenda", { titulo: "Agenda del día", fecha: "Sábado 15/11", torneo: "Dakar 2026",
        items: "08:30 | Natación | Agostina Hein - 400 m libre (series)\n10:00 | Judo | Nombre Apellido - -57 kg\n13:00 | Hockey 5 | Las Leoncitas vs India\n17:30 | Atletismo | Nombre Apellido - salto en largo (final)", nota: "Horarios de Argentina" })] },
    records: { nombre: "Récords", paginas: () => [pag("records", { deporte: "Natación", torneo: "Campeonato Argentino Open", titulo: "Récords argentinos", items: "Agostina Hein | 100 m libre | 55.36 | Récord argentino absoluto y junior\nAgostina Hein | 200 m combinado | 2:10.62 | Récord sudamericano y argentino", nota: "" })] },
    "s-records": { nombre: "Historia récords", paginas: () => [pag("s-records", { deporte: "Natación", torneo: "Campeonato Argentino Open", titulo: "Récords argentinos", items: "Agostina Hein | 100 m libre | 55.36 | Récord argentino absoluto y junior\nAgostina Hein | 200 m combinado | 2:10.62 | Récord sudamericano y argentino", nota: "" })] },
    clasificado: { nombre: "Clasificado LA 2028", paginas: () => [
      pag("clasificado", { deporte: "Remo", titulo: "¡Clasificado a Los Ángeles 2028!", nombre: "Nombre Apellido", detalle: "Ganó el oro en el Preolímpico de Río", plaza: "12", credito: "COA" })] },
    "s-clasificado": { nombre: "Historia clasificado LA 2028", paginas: () => [
      pag("s-clasificado", { deporte: "Remo", titulo: "¡Clasificado a Los Ángeles 2028!", nombre: "Nombre Apellido", detalle: "Ganó el oro en el Preolímpico de Río", plaza: "12", credito: "COA" })] },
    clasificados: { nombre: "Clasificados LA 2028", paginas: () => [
      pag("clasificados", { titulo: "Clasificados a Los Ángeles 2028", etiqueta: "plazas aseguradas", nuevo: "Hockey · Las Leonas",
        lista: "Hockey | Las Leonas\nHockey | Los Leones\nVóley | La Selección\nTiro | Nombre Apellido", credito: "COA" })] },
    marca: { nombre: "Marca cercana / récord", paginas: () => [
      pag("placa", { titulo: "A 26 tries de la historia", texto: "Nombre Apellido tiene 204 tries en el Circuito Mundial. El récord argentino es de Nombre Apellido, con 230.", credito: "" })] },
  };
  function pag(tipo, datos) { return { tipo, datos: { ...datos }, foto: { src: "", z: 1, x: 50, y: 50 } }; }

  // ---------- estado (se guarda el borrador en el dispositivo, sin las fotos) ----------
  let G = cargarBorrador() || nuevo("carrusel");
  function nuevo(id) { return { plantilla: id, paginas: PLANTILLAS[id].paginas(), sel: 0 }; }
  function cargarBorrador() { try { const g = JSON.parse(localStorage.getItem("ad-grafica") || "null"); return g && PLANTILLAS[g.plantilla] ? g : null; } catch { return null; } }
  // las fotos no entran en localStorage: van a IndexedDB (lugar grande del navegador) para que no se pierdan si el celu cierra el panel
  const idb = (modo, fn) => new Promise((ok, mal) => { const r = indexedDB.open("ad-panel", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("cosas"); r.onerror = () => mal(r.error);
    r.onsuccess = () => { const t = r.result.transaction("cosas", modo), q = fn(t.objectStore("cosas")); t.oncomplete = () => ok(q?.result); t.onerror = () => mal(t.error); }; });
  let firmaFotos = "";
  function guardarFotos() {
    const fotos = G.paginas.map((p) => (p.foto?.src?.startsWith("data:") ? p.foto.src : ""));
    const firma = fotos.map((f) => f.length + f.slice(-24)).join("|"); if (firma === firmaFotos) return; firmaFotos = firma;
    idb("readwrite", (st) => st.put(fotos, "grafica-fotos")).catch(() => {});
  }
  idb("readonly", (st) => st.get("grafica-fotos")).then((fotos) => {
    if (!Array.isArray(fotos)) return; let cambio = false;
    G.paginas.forEach((p, i) => { if (fotos[i] && !p.foto?.src) { p.foto = { ...(p.foto || {}), src: fotos[i] }; cambio = true; } });
    firmaFotos = fotos.map((f) => f.length + f.slice(-24)).join("|");
    if (cambio && document.querySelector(".g-vista")) armar();
  }).catch(() => {});
  function guardar({ equipo = true } = {}) {
    guardarFotos(); if (equipo) alEquipo();
    try { localStorage.setItem("ad-grafica", JSON.stringify({ ...G, paginas: G.paginas.map((p) => ({ ...p, foto: { ...p.foto, src: "", video: "" } })) })); } catch {}
  }
  // ---------- gráfica compartida: mientras no se toque "Publicado", la puede seguir cualquiera del equipo ----------
  // G.origen.ev = { id, titulo, version (del resultado), ver (de la gráfica guardada; null si todavía no se guardó), tocada }
  let espera = 0, guardando = false, otraVez = false, ultimasFotos = "", nota = "", notaMal = false, choque = null;
  const ev = () => G.origen?.ev;
  const hora = (iso) => new Date(iso || Date.now()).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  function decir(t, mal = false) { nota = t; notaMal = mal; pintarNota(); }
  function pintarNota() {
    const c = raiz?.querySelector(".g-equipo"); if (!c) return;
    c.hidden = !nota; c.classList.toggle("mal", notaMal);
    c.innerHTML = `<span>${esc(nota)}</span>${choque ? `<button type="button" data-eq="suya">Ver la suya</button><button type="button" data-eq="mia">Dejar la mía</button>` : ""}`;
    c.querySelector('[data-eq="suya"]')?.addEventListener("click", () => { const f = choque; choque = null; cargarFila(f); armar(); });
    c.querySelector('[data-eq="mia"]')?.addEventListener("click", () => { ev().ver = choque.version; choque = null; ultimasFotos = ""; subirAlEquipo(); });
  }
  function alEquipo(ya = false) {
    if (!ev()) return;
    ev().tocada = true; clearTimeout(espera);
    if (window.Base?.activa?.() && !choque) espera = setTimeout(subirAlEquipo, ya ? 0 : 3000);
  }
  // las fotos viajan más livianas (1600 px): alcanza para la gráfica, que mide 1080
  const livianas = new Map();
  async function liviana(src) {
    if (!src?.startsWith("data:")) return ""; if (livianas.has(src)) return livianas.get(src);
    let out = src;
    try { const im = new Image(); im.src = src; await im.decode(); const k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = im.width * k; c.height = im.height * k;
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); const x = c.toDataURL("image/jpeg", 0.82); if (x.length < src.length && !src.startsWith("data:image/png")) out = x; } catch {}
    livianas.set(src, out); livianas.set(out, out); return out;
  }
  async function subirAlEquipo() {
    clearTimeout(espera); espera = 0; const e = ev(); if (!e || !window.Base?.activa?.()) return;
    if (guardando) { otraVez = true; return; }
    guardando = true; decir("Guardando para el equipo…");
    try {
      const paginas = G.paginas.map((p) => ({ ...p, foto: { ...p.foto, src: "", video: "", eraVideo: !!(p.foto?.video || p.foto?.eraVideo) } })), srcs = G.paginas.map((p) => p.foto?.src || "");
      const datos = JSON.parse(JSON.stringify({ ...G, paginas })), fotos = await Promise.all(srcs.map(liviana));
      const firma = fotos.map((f) => f.length + f.slice(-24)).join("|"), version = crypto.randomUUID(); datos.origen.ev = { ...datos.origen.ev, ver: version };
      const fila = { evento_titulo: e.titulo.slice(0, 200), datos, version, ...(firma !== ultimasFotos || !e.ver ? { fotos } : {}) }; // las fotos solo viajan si cambiaron
      const ok = await Base.guardarGrafica(e.id, fila, e.ver);
      if (ev() !== e) return; // mientras tanto pasó a otra gráfica
      if (ok) { e.ver = version; ultimasFotos = firma; guardar({ equipo: false }); decir(`Guardada para todo el equipo a las ${hora()}. Queda hasta que toquen "Publicado".`); window.alGuardarGrafica?.(); return; }
      const suya = await Base.traerGrafica(e.id);
      if (!suya) { delete G.origen.ev; guardar({ equipo: false }); decir("Este resultado ya se marcó como publicado: la gráfica queda solo en este dispositivo."); window.alGuardarGrafica?.(); return; }
      choque = suya; decir(`${Base.nombreDe(suya.guardado_por)} la cambió a las ${hora(suya.actualizado_en)}, mientras vos la editabas.`, true);
    } catch (err) {
      console.warn("gráfica del equipo", err);
      decir(/graficas_equipo|relation|schema cache/i.test(err.message || "") ? "Queda guardada solo en este dispositivo (falta activar el guardado del equipo en la base)." : "No se pudo guardar para el equipo: queda en este dispositivo y se reintenta con el próximo cambio.", true);
    } finally { guardando = false; if (otraVez) { otraVez = false; alEquipo(true); } }
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden && espera) subirAlEquipo(); });
  function cargarFila(f) {
    const fotos = Array.isArray(f.fotos) ? f.fotos : [];
    G = f.datos; G.sel = 0; G.paginas.forEach((p, i) => (p.foto = { z: 1, x: 50, y: 50, ...(p.foto || {}), src: fotos[i] || "", video: "" }));
    G.origen.ev = { ...G.origen.ev, id: f.evento_id, ver: f.version, tocada: true };
    ultimasFotos = fotos.map((x) => x.length + x.slice(-24)).join("|"); fotos.forEach((x) => x && livianas.set(x, x)); choque = null;
    const conVideo = G.paginas.map((p, i) => (p.foto.eraVideo ? i + 1 : 0)).filter(Boolean);
    guardar({ equipo: false });
    decir(`La guardó ${Base.nombreDe(f.guardado_por)} el ${new Date(f.actualizado_en).toLocaleDateString("es-AR", { day: "numeric", month: "numeric" })} a las ${hora(f.actualizado_en)}.${conVideo.length ? ` El video de la página ${conVideo.join(" y ")} hay que volver a subirlo: se guarda solo un cuadro.` : ""}`);
  }
  // el resultado pudo cambiar desde que se armó: se actualizan los datos de referencia y, si nadie lo editó, el texto del posteo
  function ponerAlDia(e, textoIG) {
    const o = G.origen, v = o.ev; if (v.version === e.version) return;
    const sinEditar = o.textoIG === v.textoAuto;
    o.bloques = conNovedades(e.bloques); if (sinEditar) o.textoIG = textoIG; v.version = e.version; v.textoAuto = textoIG; guardar({ equipo: false });
    decir(`${nota ? nota + " " : ""}Ojo: el resultado cambió desde que se armó. Revisá los textos de la gráfica${sinEditar ? "" : " y el del posteo"}.`, true);
  }
  // abre la del evento: sigue la que está en este dispositivo o en el equipo; si no hay, arma una nueva
  async function abrirEvento(e, opciones = {}) {
    if (espera) await subirAlEquipo(); // lo que quedó sin guardar de la gráfica anterior
    let fila = null, miro = false; if (opciones.compartida && window.Base?.activa?.()) { try { fila = await Base.traerGrafica(e.id); miro = true; } catch (err) { console.warn(err); } }
    const mia = ev()?.id === e.id && ev().tocada ? ev() : null;
    nota = "";
    if (fila && !(mia && mia.ver === fila.version) && PLANTILLAS[fila.datos?.plantilla]) cargarFila(fila);
    else if (!mia || (mia.ver && miro && !fila)) { desdeEvento(e, { ...opciones, ev: true }); return; }
    ponerAlDia(e, opciones.textoIG || "");
  }
  function alPublicar(ids) { if (!ev() || !ids.includes(ev().id)) return; clearTimeout(espera); espera = 0; choque = null; delete G.origen.ev; nota = ""; guardar({ equipo: false }); }

  // texto del posteo: el que vino del evento o el armado desde la gráfica (cuando se empieza de cero)
  const txtIG = () => G.origen?.textoIG || G.copyLibre || "";
  const setTxtIG = (v) => { if (G.origen?.textoIG) G.origen.textoIG = v; else G.copyLibre = v; };
  // arma el copy con lo escrito en las plantillas: deporte y torneo como cabecera, el resto de los textos como líneas
  function copyDeGrafica() {
    let deporte = "", torneo = "";
    const lineas = [], vistos = new Set();
    const sumar = (l) => { l = l.replace(/\s*\|\s*/g, " · ").trim(); if (l && !vistos.has(l.toLowerCase())) { vistos.add(l.toLowerCase()); lineas.push(l); } };
    const MED = { oro: "Medalla DORADA", plata: "Medalla PLATEADA", bronce: "Medalla de BRONCE" };
    // los textos de ejemplo que trae la plantilla (si no los cambiaron) no van al copy
    const ejemplo = new Set();
    try { for (const q of nuevo(G.plantilla).paginas) for (const v of Object.values(q.datos || {})) if (typeof v === "string" && v.trim()) ejemplo.add(v.trim()); } catch {}
    for (const p of G.paginas) {
      for (const c of TIPOS[p.tipo]?.campos || []) {
        const k = typeof c === "string" ? c : c.k, v = String(p.datos?.[k] ?? "").trim();
        if (!v || ejemplo.has(v) || ["credito", "tam", "fondo", "acento", "foto"].includes(k)) continue;
        if (k === "deporte") { deporte ||= v; continue; }
        if (k === "torneo" || k === "evento") { torneo ||= v; continue; }
        if (typeof c === "object" && c.opciones) { if (k === "medalla" && MED[v]) sumar(MED[v]); continue; }
        v.split("\n").forEach(sumar);
      }
    }
    return window.copyLibre ? window.copyLibre({ deporte, torneo, lineas }) : [deporte && torneo ? `🇦🇷 ${deporte.toUpperCase()} | ${torneo.toUpperCase()}` : "", "", ...lineas].join("\n").trim();
  }
  const formato = () => TIPOS[G.paginas[0].tipo].formato;

  // ---------- dibujo de cada página (tamaño real: 1080 de ancho) ----------
  function foto(p, clase = "") {
    const f = p.foto;
    const img = f.src ? `<img src="${f.src}" style="object-position:${f.x}% ${f.y}%;transform:scale(${f.z});transform-origin:${f.x}% ${f.y}%">`
      : `<div class="g-sinfoto">Foto (tocá "Subir foto")</div>`;
    return `<div class="g-foto ${clase}">${img}${f.video ? `<span class="g-es-video">Video</span>` : ""}</div>`;
  }
  // "Foto:" o "Video:" según lo que tenga la página (si escriben "PH:", "Foto:" o "Video:" adelante, queda lo que pusieron)
  let pagConVideo = false;
  const credito = (d, clase = "") => !d.credito ? "" : `<div class="g-credito ${clase}">${/^\s*(foto|ph|video)\s*:/i.test(d.credito) ? esc(d.credito) : `${pagConVideo ? "Video" : "Foto"}: ${esc(d.credito)}`}</div>`;
  // logo de Argentina Dorada (círculo): panel/img/logo-ad.png
  const LOGO_AD = "img/logo-ad.png";
  const marcaAD = (clase = "") => `<img class="g-ad-logo ${clase}" src="${LOGO_AD}" alt="Argentina Dorada">`;
  const logoAD = () => `<img class="g-logo-ad" src="${LOGO_AD}" alt="Argentina Dorada">`;
  const num = (i) => String(i + 1).padStart(2, "0");
  const MEDALLAS = { oro: ["¡Medalla dorada!", "oro"], plata: ["¡Medalla plateada!", "plata"], bronce: ["¡Medalla de bronce!", "bronce"] };

  const DIBUJO = {
    portada: (p) => { const d = p.datos; return `${foto(p, "g-full")}<div class="g-degrade"></div>
      <div class="g-pt-arriba">${d.deporte ? `<span class="g-pill oro">${esc(d.deporte)}</span>` : ""}<div class="g-pt-torneo" data-lineas="2">${esc(d.torneo)}</div></div>
      ${logoAD()}
      <div class="g-pt-titulo" data-fit><div class="g-linea"></div><h1 data-fs="titulo" data-ancho>${tit(d.titulo)}</h1></div>
      ${credito(d, "caja")}${d.desliza === "no" ? "" : `<div class="g-desliza">Deslizá <span>⟶</span></div>`}`; },
    placa: (p, i) => { const d = p.datos; return `<div class="g-placa">
      ${foto(p, "g-pl-foto")}${credito(d, "g-pl-cred")}
      <div class="g-pl-cuerpo" data-fit><div class="g-linea"></div><h2 data-fs="titulo" data-ancho>${tit(d.titulo)}</h2><p data-fs="texto">${br(d.texto)}</p></div>
      ${marcaAD("g-pl-ad")}<div class="g-pl-num">${num(i)}</div></div>`; },
    // medalla del día a día: el nombre va abajo, así la cara queda libre (d.evento: gráficas guardadas con la plantilla vieja)
    medalla: (p) => { const d = p.datos; const [txt, cls] = MEDALLAS[d.medalla] || MEDALLAS.oro; return `${foto(p, "g-full")}<div class="g-degrade"></div>
      <div class="g-pt-arriba">${d.deporte ? `<span class="g-pill oro">${esc(d.deporte)}</span>` : ""}<div class="g-pt-torneo" data-lineas="2">${esc(d.torneo || d.evento || "")}</div></div>
      ${logoAD()}
      <div class="g-mm-cuerpo"><div class="g-linea"></div><h1 class="g-mm-titulo ${cls}" data-ancho>${esc(txt.replace(/[¡!]/g, ""))}</h1>
        ${d.nombre ? `<h2 class="g-mm-nombre" data-lineas="2">${esc(d.nombre)}</h2>` : ""}${d.prueba ? `<p class="g-mm-prueba" data-lineas="2">${esc(d.prueba)}</p>` : ""}</div>
      ${credito(d, "caja")}${d.desliza === "no" ? "" : `<div class="g-desliza">Deslizá <span>⟶</span></div>`}`; },
    "medalla-juegos": (p) => { const d = p.datos; const [txt, cls] = MEDALLAS[d.medalla] || MEDALLAS.oro; return `${foto(p, "g-full")}<div class="g-degrade suave"></div>
      <div class="g-md-prueba">${esc(d.prueba)}</div><div class="g-md-nombre">${esc(d.nombre)}</div>
      ${logoAD()}
      <h1 class="g-md-titulo ${cls}" data-ancho>${esc(txt)}</h1><div class="g-md-evento">${esc(d.evento)}</div>
      <div class="g-guarda"></div>${d.desliza === "no" ? "" : `<div class="g-desliza naranja">Deslizá <span>⟶</span></div>`}${credito(d, "g-md-cred")}`; },
    "s-portada": (p) => { const d = p.datos; return `${foto(p, "g-full")}<div class="g-degrade story"></div>${marcaAD("g-s-head")}
      ${caja(d, "g-sp-caja")}<div class="g-sp-zona" data-fit><h1 class="g-sp-titulo" data-ancho><span data-fs="titulo">${esc(d.linea1)}</span><span class="celeste" data-fs="titulo">${esc(d.linea2)}</span></h1></div>
      <div class="g-marco"></div>${credito(d, "g-s-cred-abajo")}`; },
    "s-texto": (p) => { const d = p.datos; return `${marcaAD("g-s-head")}<div class="g-s-linea-top"></div>
      ${d.deporte ? `<span class="g-pill celeste g-st-pill">${esc(d.deporte)}</span>` : ""}${foto(p, "g-st-foto")}${credito(d, "g-st-cred")}
      <div class="g-st-caja"><b data-lineas="2">${esc(d.torneo)}</b><span>${esc(d.instancia)}</span></div>
      <div class="g-st-abajo" data-fit><h1 class="g-st-titulo" data-fs="titulo" data-ancho>${tit(d.titulo)}</h1><div class="g-st-texto"><div class="g-linea"></div><p data-fs="texto">${br(d.texto)}</p></div></div>`; },
    "s-sets": (p) => { const d = p.datos;
      const sets = String(d.sets || "").split(",").map((s) => s.split("-").map((n) => n.trim())).filter((s) => s.length === 2 && s[0] !== "");
      const cols = sets.map((_, i) => `<th>Set ${i + 1}</th>`).join("");
      const ganados = [0, 1].map((k) => sets.filter((s) => +s[k] > +s[1 - k]).length);
      const gano = ganados[0] === ganados[1] ? -1 : ganados[0] > ganados[1] ? 0 : 1; // en dorado el que ganó el partido
      return `${marcaAD("g-s-head")}<div class="g-ss-cab"><div class="g-ss-torneo" data-lineas="2">${esc(d.torneo)}</div>
      ${d.deporte ? `<span class="g-pill celeste g-ss-pill">${esc(d.deporte)}</span>` : ""}</div>${credito(d, "g-ss-cred")}${foto(p, "g-ss-foto")}
      <div class="g-ss-abajo" data-fit><table class="g-sets n${Math.min(sets.length, 5)}"><tr><th></th>${cols}</tr>
        <tr class="${gano === 0 ? "gana" : ""}"><td><span data-ancho>${esc(d.arg).replace(/([\/-])/g, "$1<wbr>")}</span><small>(ARG)</small></td>${sets.map((s) => `<td class="${+s[0] > +s[1] ? "gana" : ""}">${esc(s[0])}</td>`).join("")}</tr>
        <tr class="${gano === 1 ? "gana" : ""}"><td><span data-ancho>${esc(d.rival).replace(/([\/-])/g, "$1<wbr>")}</span><small>(${esc(d.rival_pais)})</small></td>${sets.map((s) => `<td class="${+s[1] > +s[0] ? "gana" : ""}">${esc(s[1])}</td>`).join("")}</tr></table>
      ${d.frase ? `<div class="g-frase"><div class="g-adorno"></div><h1 data-fs="titulo" data-ancho>${esc(d.frase)}</h1><div class="g-adorno abajo"></div></div>` : ""}</div>`; },
    "s-partido": (p) => { const d = p.datos; return `${marcaAD("g-s-head")}${d.deporte ? `<span class="g-pill celeste g-centro g-sm-pill">${esc(d.deporte)}</span>` : ""}
      ${foto(p, "g-sm-foto")}${credito(d, "g-sm-cred")}<div class="g-sm-abajo" data-fit><div class="g-sm-caja"><b data-lineas="2">${esc(d.torneo)}</b><span>${esc(d.instancia)}</span></div>
      <div class="g-marcador"><div class="eq arg">ARG</div><div class="res">${esc(d.gl)}<i>-</i>${esc(d.gv)}</div><div class="eq riv">${esc(d.rival_pais)}</div></div>
      ${d.goleadores ? `<div class="g-sm-gol"><span class="g-pill celeste">Goleadores</span><p data-fs>${esc(d.goleadores)}</p></div>` : ""}<h1 class="g-sm-frase" data-fs data-ancho>${esc(d.frase)}</h1></div>`; },
    "s-posicion": (p) => { const d = p.datos; return `${marcaAD("g-s-head")}<div class="g-spo-cab">${d.deporte ? `<span class="g-pill celeste">${esc(d.deporte)}</span>` : ""}
      <div><b data-lineas="2">${esc(d.torneo)}</b><span>${esc(d.instancia)}</span></div></div>${foto(p, "g-spo-foto")}${credito(d, "g-spo-cred")}
      <h2 class="g-spo-prueba" data-ancho>${esc(d.prueba)}</h2><div class="g-spo-nombre">${esc(d.nombre)}</div>
      <div class="g-spo-cajas${d.record ? " con-record" : ""}"><div class="pos"><span>Posición</span><b>${esc(d.posicion)}</b></div><div class="mar"><span>Marca</span><b>${esc(d.marca)}</b></div></div>
      ${d.record ? `<div class="g-spo-record" data-ancho>${esc(d.record)}</div>` : ""}`; },
    convocados: (p) => { const d = p.datos; const gente = lineas(d.lista);
      return `${foto(p, "g-cv-foto")}<div class="g-cv-degrade"></div>
      <div class="g-pt-arriba">${d.deporte ? `<span class="g-pill oro">${esc(d.deporte)}</span>` : ""}<div class="g-pt-torneo" data-lineas="2">${esc(d.torneo)}</div></div>
      ${logoAD()}
      <div class="g-cv-cuerpo" data-fit><h1 data-fs="titulo" data-ancho>${tit(d.titulo)}</h1><div class="g-linea"></div>
        <ol class="g-cv-lista ${gente.length > 9 ? "dos" : ""}" data-fs="texto">${gente.map((g) => {
          // "10 Nombre - Club", "#10 Nombre", "10. Nombre" → número de camiseta aparte
          const m = g.match(/^#?(\d{1,3})[.)\-–]?\s+(.+)$/); const resto = m ? m[2] : g; const [n, x] = resto.split(/\s+-\s+/);
          return `<li><i>${m ? esc(m[1]) : ""}</i><b>${esc(n)}</b>${x ? `<span>${esc(x)}</span>` : ""}</li>`; }).join("")}</ol>
        ${d.dt ? `<p class="g-cv-dt" data-fs="texto"><span>DT</span> ${esc(d.dt)}</p>` : ""}</div>
      ${credito(d, "g-cv-cred")}`; },
    grupos: (p) => { const d = p.datos;
      const gs = lineas(d.grupos).map((l) => { const [n, r] = l.includes(":") ? [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1)] : ["", l]; return { n: n.trim(), eq: r.split(",").map((x) => x.trim()).filter(Boolean) }; });
      return `${marcaAD("g-s-head g-gr-head")}<div class="g-gr-cab">${d.deporte ? `<span class="g-pill celeste">${esc(d.deporte)}</span>` : ""}
        <div class="g-gr-torneo" data-lineas="2">${esc(d.torneo)}</div>${d.instancia ? `<div class="g-gr-inst">${esc(d.instancia)}</div>` : ""}</div>
      <div class="g-gr-zona" data-fit>${d.titulo ? `<h1 class="g-gr-titulo" data-ancho>${tit(d.titulo)}</h1>` : ""}<div class="g-gr-grilla n${Math.min(gs.length, 8)}" data-fs="texto">${gs.map((g) => `<div class="g-gr-caja ${g.eq.some(esArg) ? "arg" : ""}">
        <b>${esc(g.n || "Grupo")}</b><ul>${g.eq.map((x) => `<li class="${esArg(x) ? "arg" : ""}">${esc(x)}</li>`).join("")}</ul></div>`).join("")}</div></div>`; },
    fixture: (p) => { const d = p.datos;
      const ps = lineas(d.partidos).map((l) => l.split("|").map((x) => x.trim()));
      return `${marcaAD("g-s-head")}<div class="g-fx-cab">${d.deporte ? `<span class="g-pill celeste">${esc(d.deporte)}</span>` : ""}<div class="g-fx-torneo" data-lineas="2">${esc(d.torneo)}</div></div>
      <h1 class="g-fx-titulo" data-ancho>Fixture</h1>
      <div class="g-fx-zona" data-fit><div class="g-fx-lista" data-fs="texto">${ps.map(([fe, ho, ri, ins]) => { const sig = ((ri || "").match(/\(([A-Za-z]{3})\)/) || [])[1];
        return `<div class="g-fx-fila"><div class="fe">${esc(fe || "")}</div><div class="vs"><b>ARG <i>vs</i> ${esc(sig ? sig.toUpperCase() : ri || "")}</b>${sig ? `<span>${esc(ri.replace(/\s*\([^)]*\)/, ""))}${ins ? " · " + esc(ins) : ""}</span>` : ins ? `<span>${esc(ins)}</span>` : ""}</div><div class="ho">${esc(ho || "")}</div></div>`; }).join("")}</div>
        ${d.nota ? `<p class="g-fx-nota" data-fs="texto">${esc(d.nota)}</p>` : ""}</div>`; },
    agenda: (p) => { const d = p.datos;
      const its = lineas(d.items).map((l) => l.split("|").map((x) => x.trim()));
      return `${marcaAD("g-s-head")}<div class="g-ag-cab">${d.fecha ? `<span class="g-pill oro">${esc(d.fecha)}</span>` : ""}${d.torneo ? `<div class="g-ag-torneo" data-lineas="2">${esc(d.torneo)}</div>` : ""}</div>
      <h1 class="g-ag-titulo" data-ancho>${tit(d.titulo)}</h1>
      <div class="g-ag-zona" data-fit><div class="g-ag-lista" data-fs="texto">${its.map(([ho, dep, det]) => `<div class="g-ag-fila"><div class="ho">${esc(ho || "")}</div>
        <div class="tx"><b>${esc(det === undefined ? "" : dep || "")}</b><span>${esc(det === undefined ? dep || "" : det)}</span></div></div>`).join("")}</div>
        ${d.nota ? `<p class="g-fx-nota" data-fs="texto">${esc(d.nota)}</p>` : ""}</div>`; },
    records: (p) => { const d = p.datos;
      const rs = lineas(d.items).map((l) => l.split("|").map((x) => x.trim()));
      return `${marcaAD("g-s-head")}<div class="g-ag-cab">${d.deporte ? `<span class="g-pill celeste">${esc(d.deporte)}</span>` : ""}${d.torneo ? `<div class="g-ag-torneo" data-lineas="2">${esc(d.torneo)}</div>` : ""}</div>
      <div class="g-ag-zona" data-fit><h1 class="g-rc-titulo">${tit(d.titulo || "Récords")}</h1><div class="g-ag-lista" data-fs="texto">${rs.map(([nom, pru, mar, rec]) => `<div class="g-ag-fila g-rc-fila"><div class="ho">${esc(mar || "")}</div>
        <div class="tx"><span>${esc(nom || "")}</span><b>${esc([pru, rec].filter(Boolean).join(" · "))}</b></div></div>`).join("")}</div>
        ${d.nota ? `<p class="g-fx-nota" data-fs="texto">${esc(d.nota)}</p>` : ""}</div>`; },
    clasificados: (p) => { const d = p.datos; const cl = lineas(d.lista).map((l) => l.split("|").map((x) => x.trim()));
      const total = String(d.total || "").trim() || String(cl.length);
      return `${foto(p, "g-full")}<div class="g-cl-velo"></div>${logoEvento()}${logoAD()}
      <div class="g-cv-cuerpo g-cl-cuerpo" data-fit><div class="g-cl-top"><div class="g-cl-numero"><b>${esc(total)}</b><span>${esc(d.etiqueta || "")}</span></div>
        <h1 data-fs="titulo" data-ancho>${tit(d.titulo)}</h1></div><div class="g-linea"></div>
        ${d.nuevo ? `<p class="g-cl-nuevo" data-fs="texto"><span>Se sumó</span> ${esc(d.nuevo)}</p>` : ""}
        <ul class="g-cl-lista ${cl.length > 8 ? "dos" : ""}" data-fs="texto">${cl.map(([a, b]) => `<li>${b !== undefined ? `<span>${esc(a)}</span><b>${esc(b)}</b>` : `<b>${esc(a)}</b>`}</li>`).join("")}</ul></div>
      ${credito(d, "g-cv-cred")}`; },
  };
  DIBUJO.clasificado = (p) => { const d = p.datos;
    return `${foto(p, "g-c1-foto")}<div class="g-c1-degrade"></div>${logoEvento()}${logoAD()}
      <div class="g-c1-abajo" data-fit>${d.deporte ? `<span class="g-pill oro">${esc(d.deporte)}</span>` : ""}
        <div class="g-linea"></div><h1 data-fs="titulo" data-ancho>${tit(d.titulo)}</h1>
        <h2 class="g-c1-nombre" data-ancho>${esc(d.nombre)}</h2>
        ${d.detalle ? `<p class="g-c1-detalle" data-fs="texto">${esc(d.detalle)}</p>` : ""}
        ${d.plaza ? `<div class="g-c1-plaza"><b>${esc(d.plaza)}</b><span>${/^\d+$/.test(String(d.plaza).trim()) ? "plaza para Argentina" : ""}</span></div>` : ""}</div>
      ${credito(d, "g-cv-cred")}`; };
  // historia: foto de fondo completa, logo AD arriba al centro, logo del evento arriba a la izquierda, texto abajo
  DIBUJO["s-clasificado"] = (p) => DIBUJO.clasificado(p).replace(foto(p, "g-c1-foto"), foto(p, "g-full")).replace('<div class="g-c1-degrade"></div>', '<div class="g-degrade story"></div>')
    .replace(logoAD(), logoAD().replace('class="g-logo-ad"', 'class="g-logo-ad g-sc1-ad"')).replace('class="g-c1-abajo"', 'class="g-c1-abajo g-sc1"');
  DIBUJO["s-convocados"] = (p) => DIBUJO.convocados(p).replace(logoAD(), marcaAD("g-s-head"));
  // en la historia el deporte y el torneo van abajo con el resto: arriba suele estar la cara
  DIBUJO["s-medalla"] = (p) => { const h = DIBUJO.medalla({ ...p, datos: { ...p.datos, desliza: "no" } }), arriba = h.match(/<div class="g-pt-arriba">.*?<\/div><\/div>/s)[0];
    return h.replace(arriba, "").replace('<div class="g-mm-cuerpo">', () => `<div class="g-mm-cuerpo">${arriba}`); };
  DIBUJO["s-grupos"] = DIBUJO.grupos;
  DIBUJO["s-records"] = DIBUJO.records;
  const STICKER = { oro: "Dorada", plata: "Plateada", bronce: "Bronce" };
  // sticker de medalla (botones del editor): imágenes en panel/stickers/<estilo>-<metal>.png
  // sticker de medalla: el panel lo ubica solo (arriba a la derecha de la foto, o arriba a la derecha de la página) en ajustar()
  const STK_ESTILOS = { sol: { nombre: "Sol", prop: 275 / 190, ancho: 1 }, banda: { nombre: "Banda", prop: 274 / 248, ancho: 1.3 } };
  const estiloStk = () => "sol"; // las de "banda" quedan guardadas en panel/stickers/ por si se vuelve a esa
  function ubicarSticker(pagina) {
    const stk = pagina.querySelector(".g-sticker"); if (!stk) return;
    const W = parseFloat(pagina.style.width), H = parseFloat(pagina.style.height), story = H > 1500;
    const R = pagina.getBoundingClientRect(), k = W / (R.width || W);
    const caja = (r) => ({ x0: (r.left - R.left) * k, y0: (r.top - R.top) * k, x1: (r.right - R.left) * k, y1: (r.bottom - R.top) * k });
    const est = STK_ESTILOS[stk.dataset.estilo] || STK_ESTILOS.sol;
    const aw = (story ? 170 : 150) * est.ancho, ah = aw * est.prop;
    // lo que no hay que tapar: cada texto (medido justo, no la caja entera) y los logos
    const esFoto = (el) => el.closest('[class*="-foto"], .g-full');
    const ocupado = [];
    const tw = document.createTreeWalker(pagina, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) {
      const n = tw.currentNode; if (!n.textContent.trim() || n.parentElement.closest(".g-sticker") || esFoto(n.parentElement)) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const r of rg.getClientRects()) if (r.width && r.height) ocupado.push(caja(r));
    }
    for (const im of pagina.querySelectorAll("img")) if (!im.closest(".g-sticker") && !esFoto(im)) ocupado.push(caja(im.getBoundingClientRect()));
    const choque = (x, y) => { const a = { x0: x - aw / 2 - 12, y0: y - ah / 2 - 12, x1: x + aw / 2 + 12, y1: y + ah / 2 + 12 }; let t = 0;
      for (const o of ocupado) { const w = Math.min(a.x1, o.x1) - Math.max(a.x0, o.x0), h = Math.min(a.y1, o.y1) - Math.max(a.y0, o.y0); if (w > 0 && h > 0) t += w * h; } return t; };
    const yMin = (story ? 250 : 30) + ah / 2 + 10, yMax = (story ? 1620 : H - 30) - ah / 2 - 10;
    const xDer = W - aw / 2 - 40, xIzq = aw / 2 + 40, prueba = [];
    // 1° arriba a la derecha de la foto (si hay foto chica), después columna derecha de arriba a abajo, después la izquierda
    const foto = [...pagina.querySelectorAll('[class*="-foto"]')].find((el) => !el.classList.contains("g-full") && el.getBoundingClientRect().height > 0);
    if (foto) { const f = caja(foto.getBoundingClientRect()); prueba.push([f.x1 - aw / 2 - 26, f.y0 + ah / 2 + 20], [f.x1 - aw / 2 - 26, f.y1 - ah / 2 - 50]); }
    for (let y = yMin; y <= yMax; y += 30) prueba.push([xDer, y]);
    for (let y = yMin; y <= yMax; y += 30) prueba.push([xIzq, y]);
    let mejor = null, menor = Infinity;
    for (let [x, y] of prueba) {
      x = Math.min(W - aw / 2 - 20, Math.max(aw / 2 + 20, x)); y = Math.min(yMax, Math.max(yMin, y));
      const c = choque(x, y); if (c < menor) { menor = c; mejor = [x, y]; } if (c === 0) break;
    }
    stk.style.width = aw + "px"; stk.style.left = mejor[0] + "px"; stk.style.top = mejor[1] + "px";
  }
  function stickerHTML(p) {
    const m = p.datos.sticker; if (!STICKER[m]) return "";
    const e = estiloStk(p);
    return `<div class="g-sticker" data-estilo="${e}"><img src="stickers/${e}-${m}.png" alt="Medalla ${STICKER[m]}"></div>`;
  }
  // placa con la foto vertical a la izquierda y el texto a la derecha
  DIBUJO.lateral = (p, i) => { const d = p.datos; return `<div class="g-placa g-lat">${foto(p, "g-lat-foto")}${credito(d, "g-lat-cred")}
      <div class="g-lat-cuerpo" data-fit><div class="g-linea"></div><h2 data-fs="titulo" data-ancho>${tit(d.titulo)}</h2><p data-fs="texto">${br(d.texto)}</p></div>
      ${marcaAD("g-lat-ad")}<div class="g-pl-num">${num(i)}</div></div>`; };
  // sede confirmada: foto de la ciudad/estadio, "¡Es oficial!", evento y la sede con un pin
  const sedeHTML = (d, story) => `<div class="${story ? "g-sd-abajo story" : "g-sd-abajo"}" data-fit>
      ${d.deporte ? `<span class="g-pill oro">${esc(d.deporte)}</span>` : ""}${d.etiqueta ? `<div class="g-sd-etiqueta">${esc(d.etiqueta)}</div>` : ""}
      <h1 data-fs="titulo" data-ancho>${br(d.evento)}</h1><div class="g-linea"></div>
      <div class="g-sd-ciudad"><span class="pin"></span><b data-ancho>${esc(d.ciudad)}</b></div>
      ${d.fechas ? `<div class="g-sd-fechas">${esc(d.fechas)}</div>` : ""}${d.detalle ? `<p data-fs="texto">${esc(d.detalle)}</p>` : ""}</div>`;
  DIBUJO.sede = (p) => `${foto(p, "g-full")}<div class="g-degrade"></div>${logoAD()}${sedeHTML(p.datos)}${credito(p.datos, "caja")}`;
  DIBUJO["s-sede"] = (p) => `${foto(p, "g-full")}<div class="g-degrade story"></div>${marcaAD("g-s-head")}${sedeHTML(p.datos, true)}<div class="g-marco"></div>${credito(p.datos, "g-s-cred-abajo")}`;
  // logo del evento (ej. LA28): lo sube cada uno, queda guardado en ese dispositivo y no se sube a ningún lado
  let LOGO = ""; try { LOGO = localStorage.getItem("ad-logo-evento") || ""; } catch {}
  const logoEvento = () => LOGO ? `<img class="g-logo-evento" src="${LOGO}" alt="">` : `<div class="g-logo-evento g-sinfoto">Logo (opcional)</div>`;
  const lineas = (s) => String(s || "").split("\n").map((x) => x.trim()).filter(Boolean);
  const esArg = (s) => /argentin|\bARG\b/i.test(s);
  function caja(d, clase) {
    return `<div class="${clase}">${d.deporte ? `<span class="g-pill celeste">${esc(d.deporte)}</span>` : ""}
      ${d.torneo || d.instancia ? `<div class="g-caja-torneo"><b data-lineas="2">${esc(d.torneo)}</b><span>${esc(d.instancia)}</span></div>` : ""}</div>`;
  }

  // si el texto no entra en su lugar, se achica la letra de a poco hasta que entre (y se aplica el "Tamaño de letra")
  function ajustar(pagina, p) {
    if (!pagina) return;
    ajustarTextos(pagina, p); ubicarSticker(pagina);
  }
  function ajustarTextos(pagina, p) {
    for (const el of pagina.querySelectorAll("[data-ancho]")) {
      el.style.fontSize = "";
      const celda = el.tagName === "SPAN" ? el.closest("td") || el.parentElement : el;
      let fs = parseFloat(getComputedStyle(el).fontSize);
      while (celda.scrollWidth > celda.clientWidth + 1 && fs > 20) { fs *= 0.94; el.style.fontSize = fs + "px"; }
    }
    for (const el of pagina.querySelectorAll("[data-lineas]")) {
      el.style.fontSize = "";
      const max = Number(el.dataset.lineas), cs = getComputedStyle(el);
      let fs = parseFloat(cs.fontSize);
      const alto = () => el.scrollHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const linea = () => (parseFloat(getComputedStyle(el).lineHeight) || fs * 1.2);
      while (alto() > linea() * max + 4 && fs > 18) { fs *= 0.94; el.style.fontSize = fs + "px"; }
    }
    const tam = (Number(p.datos.tam) || 100) / 100;
    for (const caja of pagina.querySelectorAll("[data-fit]")) {
      const grupo = (rol) => [...caja.querySelectorAll(`[data-fs="${rol}"]`), ...(rol === "titulo" ? caja.querySelectorAll('[data-fs=""]') : [])]
        .map((el) => [el, parseFloat(getComputedStyle(el).fontSize)]);
      const texto = grupo("texto"), titulo = grupo("titulo");
      const poner = (items, f) => items.forEach(([el, base]) => (el.style.fontSize = base * f + "px"));
      const sobra = () => caja.scrollHeight > caja.clientHeight + 8; // margen chico: las letras grandes sobresalen unos px de su caja
      // el "Tamaño del texto" solo cambia el desarrollo; si no entra, primero se achica el texto y después el título
      let ft = tam; poner(texto, ft);
      while (sobra() && texto.length && ft > 0.55) { ft *= 0.94; poner(texto, ft); }
      let fh = 1;
      while (sobra() && fh > 0.7) { fh *= 0.94; poner(titulo, fh); }
      while (sobra() && texto.length && ft > 0.3) { ft *= 0.94; poner(texto, ft); }
    }
  }

  function paginaHTML(p, i) {
    const [w, h] = TAM[TIPOS[p.tipo].formato];
    pagConVideo = !!p.foto?.video;
    return `<div class="g-pagina g-${p.tipo}" style="width:${w}px;height:${h}px">${DIBUJO[p.tipo](p, i)}${stickerHTML(p)}</div>`;
  }
  function escalada(p, i, ancho) {
    const [w, h] = TAM[TIPOS[p.tipo].formato], s = ancho / w;
    return `<div class="g-escala" style="width:${ancho}px;height:${Math.round(h * s)}px"><div style="transform:scale(${s});transform-origin:0 0">${paginaHTML(p, i)}</div></div>`;
  }

  // ---------- Diseño 2026: "Contador de marca" (el número grande es lo que falta para el récord), feed e historia ----------
  TIPOS.contador = { formato: "feed", nombre: "Contador de marca", campos: ["deporte",
    { k: "nombre", label: "Deportista", ej: "Nombre Apellido" }, { k: "que", label: "Qué récord", ej: "Récord argentino de tries en el Circuito Mundial" },
    { k: "actual", label: "Tiene", ej: "204" }, { k: "record", label: "Récord", ej: "230" }, { k: "unidad", label: "Unidad", ej: "tries" },
    { k: "poseedor", label: "Dueño del récord", ej: "Nombre Apellido" }, "credito"] };
  DIBUJO.contador = (p) => { const d = p.datos, a = parseFloat(String(d.actual).replace(",", ".")) || 0, r = parseFloat(String(d.record).replace(",", ".")) || 0;
    const falta = r > a ? String(Math.round((r - a) * 100) / 100).replace(".", ",") : "0", pct = r ? Math.min(100, a / r * 100) : 0;
    return `${foto(p, "g-ct-foto")}<div class="g-ct-degrade"></div>${logoAD()}
      <div class="g-ct-arriba">${d.deporte ? `<span class="g-pill oro">${esc(d.deporte)}</span>` : ""}<div class="g-ct-etq">Marca cercana</div></div>
      <div class="g-ct-cuerpo"><div class="g-ct-falta"><b>${esc(falta)}</b><span>${esc(d.unidad)}<br>para el récord</span></div>
        <div class="g-ct-que">${esc(d.que)}</div>
        <div class="g-ct-barra"><i style="width:${pct}%"></i></div>
        <div class="g-ct-num"><span><b>${esc(d.actual)}</b>${esc(d.nombre)}</span><span class="der"><b>${esc(d.record)} <small>récord</small></b>${esc(d.poseedor)}</span></div></div>
      ${credito(d, "g-ct-cred")}`; };
  TIPOS["s-contador"] = { ...TIPOS.contador, formato: "story", nombre: "Historia contador de marca" };
  DIBUJO["s-contador"] = DIBUJO.contador;
  PLANTILLAS["s-contador"] = { nombre: "Historia contador de marca", paginas: () => [pag("s-contador", { deporte: "Rugby 7s", nombre: "Nombre Apellido", que: "Récord argentino de tries en el Circuito Mundial", actual: "204", record: "230", unidad: "tries", poseedor: "Nombre Apellido", credito: "" })] };
  PLANTILLAS.contador = { nombre: "Contador de marca", paginas: () => [pag("contador", { deporte: "Rugby 7s", nombre: "Nombre Apellido", que: "Récord argentino de tries en el Circuito Mundial", actual: "204", record: "230", unidad: "tries", poseedor: "Nombre Apellido", credito: "" })] };

  // ---------- Retiro de una deportista (página de carrusel + historia) ----------
  // logros: una línea por logro; si dice oro/plata/bronce (o dorada/plateada) lleva el punto de ese color
  // números: "valor · qué" por línea (máx. 3), ej. "312 · partidos"
  TIPOS.retiro = { formato: "feed", nombre: "Retiro", campos: ["deporte",
    { k: "alcance", label: "Encabezado", opciones: [["", "Se retira"], ["seleccion", "Se retira de la selección"]] },
    { k: "nombre", label: "Nombre", ej: "Nombre Apellido" }, { k: "anios", label: "Años en la selección", ej: "2008 — 2026" },
    { k: "numeros", label: "Números clave (valor · qué, uno por línea, máx. 3)", ej: "312 · partidos\n4 · Juegos Olímpicos", area: true },
    { k: "logros", label: "Grandes logros con la selección (uno por línea)", ej: "Medalla de plata en Tokio 2020\nCampeona mundial 2010", area: true, filas: 5 },
    { k: "frase", label: "Frase de despedida (opcional)", ej: "Gracias por tanto", area: true, filas: 2 }, "tam", "credito"] };
  const metalDe = (l) => /\b(oro|dorad[ao]s?|campeona?s?)\b/i.test(l) ? "oro" : /\b(plata|platead[ao]s?|subcampeona?s?)\b/i.test(l) ? "plata" : /\bbronce\b/i.test(l) ? "bronce" : "";
  DIBUJO.retiro = (p) => { const d = p.datos;
    const nums = String(d.numeros || "").split("\n").map((l) => l.split(/\s*[·|\-–—:]\s+/)).filter((x) => x[0].trim()).slice(0, 3);
    const logros = String(d.logros || "").split("\n").map((l) => l.replace(/^\s*[-•·]\s*/, "").trim()).filter(Boolean);
    return `${foto(p, "g-rt-foto")}<div class="g-rt-degrade"></div>${logoAD()}
      ${d.deporte ? `<span class="g-pill oro g-rt-dep">${esc(d.deporte)}</span>` : ""}
      <div class="g-rt-cuerpo" data-fit>
        <div class="g-rt-etq">${d.alcance === "seleccion" ? "Se retira de la selección" : "Se retira"}</div>
        <h1 class="g-rt-nombre" data-fs="titulo" data-ancho>${esc(d.nombre)}</h1>
        ${d.anios ? `<div class="g-rt-anios"><i></i>${esc(d.anios)}</div>` : ""}
        ${nums.length ? `<div class="g-rt-nums n${nums.length}">${nums.map(([v, q]) => `<div><b>${esc(v)}</b><span>${esc(q || "")}</span></div>`).join("")}</div>` : ""}
        ${logros.length ? `<ul class="g-rt-logros" data-fs="texto">${logros.map((l) => `<li class="${metalDe(l)}">${esc(l)}</li>`).join("")}</ul>` : ""}
        ${d.frase ? `<blockquote class="g-rt-frase" data-fs="texto">${esc(d.frase)}</blockquote>` : ""}
      </div>${credito(d, "g-rt-cred")}`; };
  TIPOS["s-retiro"] = { ...TIPOS.retiro, formato: "story", nombre: "Historia retiro" };
  DIBUJO["s-retiro"] = DIBUJO.retiro;
  const EJ_RETIRO = { deporte: "Hockey", alcance: "", nombre: "Nombre Apellido", anios: "2008 — 2026", numeros: "312 · partidos\n4 · Juegos Olímpicos\n2 · Mundiales",
    logros: "Medalla de plata en Tokio 2020\nCampeona del Mundo 2010\nOro en los Panamericanos Lima 2019\nBronce en Londres 2012", frase: "", credito: "" };
  PLANTILLAS.retiro = { nombre: "Retiro", paginas: () => [pag("retiro", { ...EJ_RETIRO })] };
  PLANTILLAS["s-retiro"] = { nombre: "Historia retiro", paginas: () => [pag("s-retiro", { ...EJ_RETIRO })] };

  // ---------- editor ----------
  let raiz = null;
  function dibujar(lista) {
    raiz = document.createElement("div");
    raiz.className = "g-editor";
    lista.append(raiz);
    lista.classList.add("modo-graficas");
    armar();
  }

  function formatosCelu() {
    const pl = PLANTILLAS[G.plantilla], f = pl ? TIPOS[pl.paginas()[0].tipo].formato : "";
    return `<div class="g-formatos">${[["feed", "Feed"], ["story", "Historia"]].map(([k, t]) =>
      `<button type="button" data-fmt="${k}" aria-expanded="false" class="${f === k ? "elegido" : ""}"><b>${t}</b><span>${f === k ? esc(pl.nombre) : "Elegí una plantilla"}</span></button>`).join("")}</div>`;
  }
  function armar() {
    if (G.sel >= G.paginas.length) G.sel = 0;
    const otros = Object.entries(TIPOS).filter(([k, t]) => !APAGADAS.has(k) && t.formato === formato());
    raiz.innerHTML = `
      ${G.origen ? `<p class="g-origen">Con los datos de <b>${esc(G.origen.evento || G.origen.deporte)}</b>. Tocá otra plantilla para pasarlos (feed o historia). <button class="g-soltar">Empezar de cero</button></p>` : ""}
      <div class="g-plantillas-grupos">${formatosCelu()}${[["feed", "Feed"], ["story", "Historias"]].map(([f, titulo]) => `<div class="g-grupo" data-fmt="${f}"><span>${titulo}</span>
        <div class="g-plantillas" role="tablist">${Object.entries(PLANTILLAS).filter(([id, pl]) => !APAGADAS.has(id) && TIPOS[pl.paginas()[0].tipo].formato === f).map(([id, pl]) =>
        `<button data-p="${id}" class="${id === G.plantilla ? "activo" : ""}">${esc(pl.nombre)}</button>`).join("")}</div></div>`).join("")}</div>
      <div class="g-tira">${G.paginas.map((p, i) => `<button class="g-mini ${i === G.sel ? "activo" : ""}" data-i="${i}">${escalada(p, i, 92)}<span>${num(i)}</span></button>`).join("")}
        <div class="g-agregar"><select aria-label="Agregar página">${otros.map(([k, t]) => `<option value="${k}">${esc(t.nombre)}</option>`).join("")}</select><button class="g-mas">+ Página</button></div></div>
      ${G.origen ? `<details class="g-ref" open><summary>Referencia: texto del posteo y datos del resultado</summary>
        <div class="g-ref-cajas">${G.origen.textoIG ? `<label>Texto del posteo (lo podés editar; se copia con "Copiar texto para IG")<textarea class="g-ref-ig" rows="8" maxlength="2200">${esc(G.origen.textoIG.slice(0, 2200))}</textarea><span class="g-ig-cuenta"></span></label>` : ""}
        <div><b>Datos del resultado</b><div class="g-ref-datos">${(G.origen.bloques || []).map((b) => { const t = limpio(b.partes || []); return !t ? "" : b.tipo === "sub" ? `<h4>${esc(t)}</h4>` : `<p>${br(t)}</p>`; }).join("") || "<p>—</p>"}</div></div></div></details>` : ""}
      ${!G.origen?.textoIG ? `<details class="g-ref" open><summary>Texto del posteo</summary>
        <div class="g-ref-cajas">${G.copyLibre ? `<label>Texto del posteo (armado con lo que escribiste en la gráfica; lo podés editar)<textarea class="g-ref-ig" rows="8" maxlength="2200">${esc(G.copyLibre.slice(0, 2200))}</textarea><span class="g-ig-cuenta"></span></label>` : ""}
        <div><button class="g-armar-copy">${G.copyLibre ? "Volver a armar con la gráfica" : "Armar copy con la gráfica"}</button>
        <p class="ayuda">Usa el deporte, el torneo y los textos de todas las páginas, con los @ de la planilla de etiquetas y los hashtags.</p></div></div></details>` : ""}
      <p class="g-equipo" role="status" hidden></p>
      <div class="g-trabajo"><div class="g-vista"></div><div class="g-campos"></div></div>
      <div class="g-acciones">${navigator.canShare ? `<button class="g-compartir principal">Publicar (Instagram, X, WhatsApp…)</button>` : ""}
        <span class="g-bajar-grupo"><button class="g-bajar ${navigator.canShare ? "" : "principal"}">Descargar ▾</button>
          <span class="g-bajar-menu" hidden>${G.paginas.length > 1 ? `<button data-bajar="todas">Todas las páginas (${G.paginas.length})</button>` : ""}
            <button data-bajar="una">Solo la página ${num(G.sel)}${G.paginas[G.sel].foto?.video ? " (video)" : ""}</button></span></span>
        <span class="g-video-grupo"><button class="g-video">Video animado (página ${num(G.sel)})</button>
        <select class="g-entrada" aria-label="Cómo entran los textos">${[["mezcla", "Títulos del costado, resto de abajo"], ["abajo", "Todo desde abajo"], ["costado", "Todo desde el costado"]]
          .map(([v, t]) => `<option value="${v}" ${v === ENTRADA ? "selected" : ""}>${t}</option>`).join("")}</select></span>
        ${txtIG() ? `<button class="g-copiar-ig">Copiar texto para IG</button>` : ""}
        ${window.Base?.activa?.() && window.Programar ? `<button class="g-programar">Programar en IG</button>` : ""}
        <button class="g-reset">Volver a la plantilla</button></div>
      <p class="ayuda">Video animado: al terminar de grabar aparece abajo para verlo, descargarlo o publicarlo (en "Descargar" podés bajar todas o una sola página; las páginas con video se bajan como video). Los textos entran de a uno sobre la foto (o sobre el video, si subiste uno). Al terminar la animación queda 5 segundos quieta para que se pueda leer. Con video dura lo que dure el video (hasta 20 s). Se arma en el momento: no cierres la pantalla mientras graba.</p>
      ${navigator.canShare ? `<p class="ayuda">Publicar abre la lista de apps del celu: elegí Instagram → Publicación y ya va con las ${G.paginas.length} imágenes en orden, sin guardarlas.
        Si Instagram las muestra cuadradas, tocá el ícono de las flechitas (abajo a la izquierda de la foto) para que queden 4:5.</p>` : ""}
      <p class="ayuda">${G.origen?.ev && window.Base?.activa?.() ? 'Los textos y las fotos se guardan para todo el equipo hasta que alguien toque "Publicado". Los videos quedan solo en este dispositivo.' : "Los textos y las fotos se guardan solo en este dispositivo."}</p>`;
    // celu: Feed / Historia; el elegido despliega sus plantillas
    raiz.querySelectorAll(".g-formatos button").forEach((b) => (b.onclick = () => {
      const abrir = b.getAttribute("aria-expanded") !== "true";
      raiz.querySelectorAll(".g-formatos button").forEach((x) => x.setAttribute("aria-expanded", String(abrir && x === b)));
      raiz.querySelectorAll(".g-grupo").forEach((g) => g.classList.toggle("abierta", abrir && g.dataset.fmt === b.dataset.fmt));
    }));
    raiz.querySelectorAll(".g-plantillas button").forEach((b) => (b.onclick = () => {
      // fotos ya subidas: se conservan en el mismo orden
      const fotos = G.paginas.map((p) => p.foto);
      G = G.origen ? armarDesde(G.origen, b.dataset.p) : nuevo(b.dataset.p);
      G.paginas.forEach((p, i) => { if (fotos[i]?.src) p.foto = fotos[i]; });
      guardar(); armar();
    }));
    raiz.querySelector(".g-soltar")?.addEventListener("click", () => { if (espera) subirAlEquipo(); nota = ""; choque = null; G = nuevo(G.plantilla); guardar(); armar(); });
    raiz.querySelectorAll(".g-mini").forEach((b) => (b.onclick = () => { G.sel = Number(b.dataset.i); armar(); }));
    raiz.querySelector(".g-mas").onclick = () => {
      const tipo = raiz.querySelector(".g-agregar select").value;
      const base = G.paginas.at(-1);
      const nueva = pag(tipo, { credito: base.datos.credito, deporte: base.datos.deporte, torneo: base.datos.torneo, instancia: base.datos.instancia,
        titulo: "Título", texto: "Texto" });
      G.paginas.push(nueva); G.sel = G.paginas.length - 1; guardar(); armar();
    };
    const menu = raiz.querySelector(".g-bajar-menu");
    raiz.querySelector(".g-bajar").onclick = () => (menu.hidden = !menu.hidden);
    menu.querySelectorAll("[data-bajar]").forEach((b) => (b.onclick = () => { menu.hidden = true; descargar(false, b.dataset.bajar === "una" ? [G.sel] : null); }));
    raiz.querySelector(".g-compartir")?.addEventListener("click", () => descargar(true));
    raiz.querySelector(".g-video").onclick = () => grabarVideo(G.paginas[G.sel], G.sel);
    raiz.querySelector(".g-entrada").onchange = (ev) => { ENTRADA = ev.target.value; try { localStorage.setItem("ad-entrada", ENTRADA); } catch {} };
    // el texto del posteo: se copia desde acá mismo (si lo editaron abajo, va el editado)
    const areaIG = raiz.querySelector(".g-ref-ig");
    const cuentaIG = () => { const c = areaIG?.parentElement.querySelector(".g-ig-cuenta"); if (c && areaIG) { c.textContent = `${areaIG.value.length} / 2200 (máximo de Instagram)`; c.classList.toggle("lleno", areaIG.value.length >= 2100); } };
    cuentaIG();
    areaIG?.addEventListener("input", () => { setTxtIG(areaIG.value); guardar(); cuentaIG(); });
    raiz.querySelector(".g-armar-copy")?.addEventListener("click", () => {
      if (G.copyLibre && !confirm("¿Volver a armar el texto? Se pierde lo que le cambiaste a mano.")) return;
      G.copyLibre = copyDeGrafica(); guardar(); armar();
    });
    raiz.querySelector(".g-copiar-ig")?.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(txtIG()); alertar("Texto copiado para Instagram"); } catch { alertar("No se pudo copiar"); }
    });
    raiz.querySelector(".g-programar")?.addEventListener("click", async (ev) => {
      const archivos = await descargar(false, null, { soloArmar: true, boton: ev.currentTarget });
      if (archivos?.length) window.Programar.abrir({ archivos, formato: TIPOS[G.paginas[0].tipo].formato, texto: txtIG() });
    });
    raiz.querySelector(".g-reset").onclick = () => { G = G.origen ? armarDesde(G.origen, G.plantilla) : nuevo(G.plantilla); guardar(); armar(); };
    raiz.querySelectorAll(".g-mini").forEach((m) => ajustar(m.querySelector(".g-pagina"), G.paginas[Number(m.dataset.i)]));
    pintarNota(); vista(); campos();
  }

  function vista() {
    const v = raiz.querySelector(".g-vista");
    const ancho = Math.min(v.clientWidth || 360, formato() === "story" ? 340 : 420);
    const p = G.paginas[G.sel];
    v.innerHTML = escalada(p, G.sel, ancho);
    ajustar(v.querySelector(".g-pagina"), p);
    const mini = raiz.querySelector(`.g-mini[data-i="${G.sel}"]`);
    if (mini) { mini.querySelector(".g-escala").outerHTML = escalada(p, G.sel, 92); ajustar(mini.querySelector(".g-pagina"), p); }
  }

  function campos() {
    const p = G.paginas[G.sel], t = TIPOS[p.tipo];
    const caja = raiz.querySelector(".g-campos");
    const lista = t.campos.map((c) => (typeof c === "string" ? { k: c, ...C[c] } : c));
    caja.innerHTML = `<h3>${esc(t.nombre)} <small>${num(G.sel)}</small></h3>
      ${t.sinFoto ? "" : `<div class="g-foto-ctrl"><label class="g-subir">${p.foto.src ? "Cambiar foto o video" : "Subir foto o video"}<input type="file" accept="image/*,video/*" hidden></label>
        ${p.foto.src ? `<label>Zoom<input type="range" data-f="z" min="1" max="3" step="0.05" value="${p.foto.z}"></label>
        <label>↔<input type="range" data-f="x" min="0" max="100" value="${p.foto.x}"></label>
        <label>↕<input type="range" data-f="y" min="0" max="100" value="${p.foto.y}"></label>` : ""}</div>${p.foto.video ? `<div class="g-recorte"></div>` : ""}`}
      ${t.logo ? `<div class="g-foto-ctrl"><label class="g-subir">${LOGO ? "Cambiar logo" : "Subir logo (ej. LA28)"}<input type="file" accept="image/*" data-logo hidden></label>
        ${LOGO ? `<button class="g-sin-logo">Quitar logo</button>` : ""}<small>Queda guardado en este celu/compu.</small></div>` : ""}
      <div class="g-stk-ctrl"><span>Sticker de medalla</span>${Object.entries(STICKER).map(([k, t]) => `<button type="button" data-stk="${k}" class="${p.datos.sticker === k ? "activo" : ""}">${t}</button>`).join("")}
        ${p.datos.sticker ? `<button type="button" data-stk="">Sacar</button>` : ""}</div>
      ${lista.map((c) => {
        const v = p.datos[c.k] ?? "";
        if (c.rango) return `<label>${esc(c.label)}<input type="range" data-k="${c.k}" min="${c.rango[0]}" max="${c.rango[1]}" step="${c.rango[2]}" value="${v || 100}"></label>`;
        if (c.opciones) return `<label>${esc(c.label)}<select data-k="${c.k}">${c.opciones.map(([val, txt]) => `<option value="${val}" ${val === (v || c.opciones[0][0]) ? "selected" : ""}>${esc(txt)}</option>`).join("")}</select></label>`;
        return `<label>${esc(c.label)}${c.area ? `<textarea data-k="${c.k}" rows="${c.filas || 3}" placeholder="${esc(c.ej || "")}">${esc(v)}</textarea>` : `<input data-k="${c.k}" value="${esc(v)}" placeholder="${esc(c.ej || "")}">`}</label>`;
      }).join("")}
      <div class="g-pag-acc">${G.sel > 0 ? `<button class="g-izq">◀ Mover</button>` : ""}${G.sel < G.paginas.length - 1 ? `<button class="g-der">Mover ▶</button>` : ""}
        ${G.paginas.length > 1 ? `<button class="g-quitar">Quitar página</button>` : ""}</div>`;
    caja.querySelectorAll("[data-k]").forEach((el) => el.addEventListener("input", () => { p.datos[el.dataset.k] = el.value; vista(); guardar(); }));
    caja.querySelectorAll("button[data-stk]").forEach((b) => (b.onclick = () => { p.datos.sticker = b.dataset.stk; guardar(); vista(); campos(); }));
    caja.querySelectorAll("[data-f]").forEach((el) => el.addEventListener("input", () => { p.foto[el.dataset.f] = Number(el.value); vista(); guardar(); }));
    if (p.foto.video) cajaRecorte(caja.querySelector(".g-recorte"), p);
    const subirLogo = caja.querySelector("input[data-logo]");
    if (subirLogo) subirLogo.onchange = (ev) => {
      const archivo = ev.target.files[0]; if (!archivo) return;
      const img = new Image();
      img.onload = () => { // PNG para respetar la transparencia, hasta 600 px
        const s = Math.min(1, 600 / Math.max(img.width, img.height));
        const c = document.createElement("canvas"); c.width = img.width * s; c.height = img.height * s;
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        LOGO = c.toDataURL("image/png"); try { localStorage.setItem("ad-logo-evento", LOGO); } catch {}
        URL.revokeObjectURL(img.src); armar();
      };
      img.src = URL.createObjectURL(archivo);
    };
    caja.querySelector(".g-sin-logo")?.addEventListener("click", () => { LOGO = ""; try { localStorage.removeItem("ad-logo-evento"); } catch {} armar(); });
    const subir = caja.querySelector("input[type=file]:not([data-logo])");
    if (subir) subir.onchange = (ev) => {
      const archivo = ev.target.files[0]; if (!archivo) return;
      if (archivo.type.startsWith("video/")) {
        // video: se guarda solo en memoria (no se sube a ningún lado); para la vista se usa un cuadro del principio
        const url = URL.createObjectURL(archivo);
        cuadroDeVideo(url).then(({ src, dur }) => { p.foto = { src, video: url, z: 1, x: 50, y: 50, dur, ini: 0, fin: Math.min(MAX_VIDEO, dur) }; guardar(); vista(); campos(); armar(); })
          .catch(() => alertar("No se pudo abrir ese video"));
        return;
      }
      achicar(archivo).then((src) => { p.foto = { src, z: 1, x: 50, y: 50 }; guardar(); vista(); campos(); armar(); });
    };
    const mover = (d) => { const [x] = G.paginas.splice(G.sel, 1); G.sel += d; G.paginas.splice(G.sel, 0, x); guardar(); armar(); };
    caja.querySelector(".g-izq")?.addEventListener("click", () => mover(-1));
    caja.querySelector(".g-der")?.addEventListener("click", () => mover(1));
    caja.querySelector(".g-quitar")?.addEventListener("click", () => { G.paginas.splice(G.sel, 1); G.sel = Math.max(0, G.sel - 1); guardar(); armar(); });
  }

  // ---------- recortar el video de una página (v188) ---------- de dónde a dónde va; el archivo original no se toca
  const MAX_VIDEO = 20;
  const reloj = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
  const recorteDe = (f) => { const ini = Number(f.ini) || 0; return { ini, fin: Math.min(Number(f.fin) || ini + MAX_VIDEO, ini + MAX_VIDEO) }; };
  function cajaRecorte(caja, p) {
    const f = p.foto, dur = f.dur || 0; if (!caja || !dur) return;
    caja.innerHTML = `<b>Recortar el video</b><video src="${f.video}" playsinline controls preload="auto"></video>
      <div class="g-rec-btns"><button type="button" data-r="ini">Empieza acá</button><button type="button" data-r="fin">Termina acá</button><button type="button" data-r="ver">Ver el recorte</button></div>
      <label>Empieza<input type="range" data-t="ini" min="0" max="${dur}" step="0.1"></label>
      <label>Termina<input type="range" data-t="fin" min="0" max="${dur}" step="0.1"></label>
      <p class="g-rec-dice"></p>`;
    const v = caja.querySelector("video"), ri = caja.querySelector('[data-t="ini"]'), rf = caja.querySelector('[data-t="fin"]');
    let hasta = null, espera;
    const mostrar = () => { const { ini, fin } = recorteDe(f); ri.value = ini; rf.value = fin;
      caja.querySelector(".g-rec-dice").textContent = `Va del ${reloj(ini)} al ${reloj(fin)}: ${(fin - ini).toFixed(1).replace(".", ",")} s (máximo ${MAX_VIDEO}). El video entero dura ${reloj(dur)}.`; };
    // si se pasa de 20 s o se cruzan, se corre la otra punta. Mientras no elijan el final, mover el comienzo lleva los 20 s enteros
    let largo = recorteDe(f).fin - recorteDe(f).ini;
    const poner = (cual, t) => {
      let { ini, fin } = recorteDe(f); t = Math.round(Math.min(dur, Math.max(0, t)) * 10) / 10;
      if (cual === "ini") { ini = Math.min(t, Math.max(0, dur - 1)); if (!f.finFijo || fin - ini < 1 || fin - ini > MAX_VIDEO) fin = Math.min(dur, ini + (f.finFijo && fin - ini > MAX_VIDEO ? MAX_VIDEO : largo)); }
      else { fin = Math.max(Math.min(1, dur), t); if (fin - ini > MAX_VIDEO) ini = fin - MAX_VIDEO; if (fin - ini < 1) ini = Math.max(0, fin - 1); f.finFijo = true; largo = fin - ini; }
      f.ini = ini; f.fin = fin; hasta = null; mostrar(); guardar();
      clearTimeout(espera); espera = setTimeout(() => cuadroDeVideo(f.video, ini).then(({ src }) => { if (f.ini === ini) { f.src = src; guardar(); vista(); } }).catch(() => {}), 400); // la vista muestra donde arranca
    };
    ri.oninput = () => { poner("ini", Number(ri.value)); v.pause(); v.currentTime = f.ini; };
    rf.oninput = () => { poner("fin", Number(rf.value)); v.pause(); v.currentTime = f.fin; };
    caja.querySelector('[data-r="ini"]').onclick = () => poner("ini", v.currentTime);
    caja.querySelector('[data-r="fin"]').onclick = () => { v.pause(); poner("fin", v.currentTime); };
    caja.querySelector('[data-r="ver"]').onclick = () => { const r = recorteDe(f); v.currentTime = r.ini; hasta = r.fin; v.play().catch(() => {}); };
    v.ontimeupdate = () => { if (hasta !== null && v.currentTime >= hasta) { hasta = null; v.pause(); } };
    mostrar();
  }

  function cuadroDeVideo(url, en = null) {
    return new Promise((ok, mal) => {
      const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
      v.onloadeddata = () => { v.currentTime = en === null ? Math.min(0.3, (v.duration || 1) / 2) : Math.min(en + 0.05, Math.max(0, v.duration - 0.05)); };
      v.onseeked = () => {
        const s = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight));
        const c = document.createElement("canvas"); c.width = v.videoWidth * s; c.height = v.videoHeight * s;
        c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); ok({ src: c.toDataURL("image/jpeg", 0.85), dur: Number.isFinite(v.duration) ? v.duration : 0 });
      };
      v.onerror = mal;
    });
  }

  // las fotos del celu son enormes: se achican a 2000 px para que la descarga sea rápida
  function achicar(archivo) {
    return new Promise((ok) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, 2000 / Math.max(img.width, img.height));
        const c = document.createElement("canvas"); c.width = img.width * s; c.height = img.height * s;
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src); ok(c.toDataURL("image/jpeg", 0.9));
      };
      img.src = URL.createObjectURL(archivo);
    });
  }

  // ---------- descarga ----------
  function cargarLibreria() {
    if (window.htmlToImage) return Promise.resolve();
    return new Promise((ok, mal) => { const s = document.createElement("script"); s.src = LIBRERIA; s.onload = ok; s.onerror = mal; document.head.append(s); });
  }
  // las letras de la marca (Bebas Neue y Montserrat) se meten adentro de la imagen; si no, saldría con letra común
  let fuentesCSS = null;
  async function aDataURL(url) {
    const blob = await (await fetch(url)).blob();
    return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
  }
  async function cssFuentes() {
    if (fuentesCSS !== null) return fuentesCSS;
    try {
      let css = await (await fetch(FUENTES)).text();
      // Google manda un bloque por idioma: nos quedamos con latín (castellano)
      if (css.includes("/*")) css = css.split("/*").filter((b) => /^\s*latin(-ext)?\s*\*\//.test(b)).map((b) => "/*" + b).join("\n");
      const urls = [...new Set([...css.matchAll(/url\((['"]?)([^)'"]+)\1\)/g)].map((m) => m[2]))];
      for (const u of urls) css = css.split(u).join(await aDataURL(u));
      fuentesCSS = css;
    } catch { fuentesCSS = undefined; }
    return fuentesCSS;
  }

  // { soloArmar: true } = devuelve los archivos sin bajarlos (para "Programar en IG")
  async function descargar(compartir, cuales = null, { soloArmar = false, boton = null } = {}) {
    if (ev() && !ev().ver) alEquipo(true); // aunque no la hayan tocado: ya la generaron
    const b = boton || raiz.querySelector(compartir ? ".g-compartir" : ".g-bajar"); const txt = b.textContent;
    b.disabled = true; b.textContent = "Armando las imágenes…";
    const taller = document.createElement("div"); taller.className = "g-taller";
    document.body.append(taller);
    try {
      await cargarLibreria(); await document.fonts.ready;
      const fontEmbedCSS = await cssFuentes();
      const archivos = [];
      for (const [i, p] of G.paginas.entries()) {
        if (cuales && !cuales.includes(i)) continue;
        // página con video: se baja como video (textos quietos, con el sonido del video)
        if (p.foto?.video) { b.textContent = `Armando el video de la página ${num(i)}…`; const v = await grabarVideo(p, i, { quieto: true, boton: b }); if (v) archivos.push(v); b.textContent = "Armando las imágenes…"; continue; }
        taller.innerHTML = paginaHTML(p, i);
        const nodo = taller.firstElementChild;
        ajustar(nodo, p);
        await Promise.all([...nodo.querySelectorAll("img")].map((im) => im.decode().catch(() => {})));
        const [w, h] = TAM[TIPOS[p.tipo].formato];
        // fondo azul noche de base: si el degradé no se copia (pasa en algunos celus), la imagen no queda transparente
        const blob = await htmlToImage.toBlob(nodo, { width: w, height: h, pixelRatio: 1, fontEmbedCSS, backgroundColor: "#0A1626" });
        archivos.push(new File([blob], `argentina-dorada-${G.plantilla}-${num(i)}.png`, { type: "image/png" }));
      }
      if (soloArmar) return archivos;
      // "Publicar": se abre la lista de apps (Instagram, X, WhatsApp...) con las imágenes en orden, sin guardarlas
      if (compartir) {
        if (!archivos.length) return;
        if (navigator.canShare?.({ files: archivos })) await navigator.share({ files: archivos }).catch(() => {});
        else alertar("Este navegador no deja compartir imágenes: usá Descargar");
      } else {
        for (const f of archivos) {
          const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
          await new Promise((r) => setTimeout(r, 300)); URL.revokeObjectURL(a.href);
        }
      }
    } catch (e) {
      console.error(e); alertar("No se pudieron armar las imágenes. Probá de nuevo.");
    } finally { taller.remove(); b.disabled = false; b.textContent = txt; }
  }
  // ---------- video animado ----------
  // Capas: 1) fondo (color + foto o video), 2) la gráfica sin textos, 3) cada texto, que entra de a uno (aparece y sube un poco).
  // Se dibuja todo en un canvas y se graba con MediaRecorder (MP4 si el navegador puede; si no, WebM).
  const ANIMA = "h1, h2, p, ol, ul, table, .g-pill, .g-linea, .g-marcador, .g-spo-cajas, .g-spo-nombre, .g-gr-grilla, .g-fx-lista, .g-ag-lista, .g-c1-plaza, "
    + ".g-cl-numero, .g-caja-torneo, .g-st-caja, .g-sm-caja, .g-md-titulo, .g-md-nombre, .g-md-prueba, .g-md-evento, .g-pt-torneo, .g-sd-etiqueta, .g-sd-ciudad, "
    + ".g-sd-fechas, .g-frase, .g-desliza, .g-pl-num, .g-gr-torneo, .g-gr-inst, .g-fx-titulo, .g-ag-titulo, .g-sm-gol, .g-cv-dt";
  let ENTRADA = "mezcla"; try { ENTRADA = localStorage.getItem("ad-entrada") || "mezcla"; } catch {}
  function tipoVideo() {
    for (const t of ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"]) if (window.MediaRecorder?.isTypeSupported?.(t)) return t;
    return "";
  }
  // ---------- video cuadro por cuadro (WebCodecs + mp4-muxer): parejo, sin saltos ----------
  const MUXER = "https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.1/build/mp4-muxer.min.js";
  function cargarMuxer() {
    if (window.Mp4Muxer) return Promise.resolve();
    return new Promise((ok, mal) => { const s = document.createElement("script"); s.src = MUXER; s.onload = ok; s.onerror = mal; document.head.append(s); });
  }
  async function videoCuadroPorCuadro({ w, h, dur, cuadro, lienzo, video, desde = 0, b }) {
    await cargarMuxer();
    const FPS = 30, total = Math.max(1, Math.round(dur * FPS));
    // códec: H.264 (lo que mejor toma Instagram); se prueba de mayor a menor perfil
    let vconf = null;
    for (const codec of ["avc1.640028", "avc1.4d0028", "avc1.42003e", "avc1.42001f"]) {
      const c = { codec, width: w, height: h, bitrate: 8e6, framerate: FPS, avc: { format: "avc" } };
      if ((await VideoEncoder.isConfigSupported(c).catch(() => ({}))).supported) { vconf = c; break; }
    }
    if (!vconf) throw new Error("sin H.264");
    // sonido del video subido (si tiene): se decodifica entero y se recorta a la duración
    let sonido = null, aconf = null;
    if (video && window.AudioEncoder) {
      try {
        const buf = await (await fetch(video.src)).arrayBuffer();
        sonido = await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(buf);
        for (const codec of ["mp4a.40.2", "opus"]) {
          const c = { codec, sampleRate: sonido.sampleRate, numberOfChannels: Math.min(2, sonido.numberOfChannels), bitrate: 128000 };
          if ((await AudioEncoder.isConfigSupported(c).catch(() => ({}))).supported) { aconf = c; break; }
        }
        if (!aconf) sonido = null;
      } catch { sonido = null; } // video sin sonido o formato raro: va mudo
    }
    const destino = new Mp4Muxer.ArrayBufferTarget();
    const muxer = new Mp4Muxer.Muxer({ target: destino, fastStart: "in-memory", firstTimestampBehavior: "offset",
      video: { codec: "avc", width: w, height: h, frameRate: FPS },
      audio: sonido ? { codec: aconf.codec === "opus" ? "opus" : "aac", sampleRate: aconf.sampleRate, numberOfChannels: aconf.numberOfChannels } : undefined });
    let fallo = null;
    const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => (fallo = e) });
    venc.configure(vconf);
    const progreso = (x) => { b.textContent = `Armando video… ${Math.round(x * 100)}%`; };
    if (video && video.requestVideoFrameCallback) {
      // con video de fondo: se reproduce una vez (mudo) y se toma CADA cuadro que entrega el navegador con su tiempo exacto.
      // Tarda lo que dura el video (no hay que buscar cuadro por cuadro, que es lo lento) y no se saltea nada.
      video.muted = true; video.pause(); video.currentTime = desde;
      await new Promise((ok) => { video.onseeked = () => ok(); setTimeout(ok, 1500); });
      let ultimoT = -1, k = 0;
      const tope = Math.min(dur, (video.duration || desde + dur) - desde);
      await new Promise((ok, mal) => {
        const tomar = (_, meta) => {
          try {
            if (fallo) return mal(fallo);
            const t0 = meta.mediaTime - desde, t = Math.max(0, t0); // el cuadro donde arranca el recorte puede ser apenas anterior
            if (t0 > -0.1 && t > ultimoT + 0.001 && t <= tope) {
              cuadro(t);
              const fr = new VideoFrame(lienzo, { timestamp: Math.round(t * 1e6), duration: Math.round(1e6 / FPS) });
              venc.encode(fr, { keyFrame: k % (FPS * 2) === 0 }); fr.close(); k++; ultimoT = t;
              if (k % 10 === 0) progreso(t / tope);
            }
            if (video.ended || t >= tope - 0.02) return ok();
            video.requestVideoFrameCallback(tomar);
          } catch (e) { mal(e); }
        };
        video.requestVideoFrameCallback(tomar);
        video.onended = () => setTimeout(ok, 50);
        video.play().catch(mal);
      });
      video.pause();
      // lo que falte hasta el final (si el video es más corto que la duración pedida) queda quieto en el último cuadro
      for (let t = ultimoT + 1 / FPS; t < dur; t += 1 / FPS) { cuadro(t); const fr = new VideoFrame(lienzo, { timestamp: Math.round(t * 1e6), duration: Math.round(1e6 / FPS) }); venc.encode(fr); fr.close(); }
    } else for (let k = 0; k < total; k++) {
      if (fallo) throw fallo;
      const t = k / FPS;
      if (video) { // se lleva el video subido justo a ese instante (sin depender de que se reproduzca a tiempo)
        const destinoT = Math.min(desde + t, Math.max(0, (video.duration || desde + dur) - 0.04));
        if (Math.abs(video.currentTime - destinoT) > 0.001) await new Promise((ok) => { video.onseeked = () => ok(); video.currentTime = destinoT; setTimeout(ok, 1500); });
      }
      cuadro(t);
      const fr = new VideoFrame(lienzo, { timestamp: Math.round(k * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
      venc.encode(fr, { keyFrame: k % (FPS * 2) === 0 }); fr.close();
      while (venc.encodeQueueSize > 8) await new Promise((ok) => setTimeout(ok, 5));
      if (k % 10 === 0) { progreso(k / total); await new Promise((ok) => setTimeout(ok, 0)); }
    }
    await venc.flush(); venc.close();
    if (sonido) {
      const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => (fallo = e) });
      aenc.configure(aconf);
      const sr = sonido.sampleRate, canales = aconf.numberOfChannels, corrido = Math.round(desde * sr), largo = Math.max(0, Math.min(sonido.length - corrido, Math.round(dur * sr))), PASO = sr; // de a 1 segundo
      for (let ini = 0; ini < largo; ini += PASO) {
        const n = Math.min(PASO, largo - ini), plano = new Float32Array(n * canales);
        for (let c = 0; c < canales; c++) plano.set(sonido.getChannelData(Math.min(c, sonido.numberOfChannels - 1)).subarray(corrido + ini, corrido + ini + n), c * n);
        const ad = new AudioData({ format: "f32-planar", sampleRate: sr, numberOfFrames: n, numberOfChannels: canales, timestamp: Math.round(ini * 1e6 / sr), data: plano });
        aenc.encode(ad); ad.close();
      }
      await aenc.flush(); aenc.close();
      if (fallo) throw fallo;
    }
    muxer.finalize();
    return new Blob([destino.buffer], { type: "video/mp4" });
  }

  // { quieto: true } = los textos ya están desde el principio (para "Descargar" una página con video); devuelve el archivo en vez de mostrarlo
  async function grabarVideo(p, i, { quieto = false, boton = null } = {}) {
    const tipo = tipoVideo();
    if (!tipo || !HTMLCanvasElement.prototype.captureStream) { alertar("Este navegador no puede grabar video. Probá con Chrome o con el celu."); return null; }
    const b = boton || raiz.querySelector(".g-video"); const txt = b.textContent; b.disabled = true; if (!boton) b.textContent = "Preparando…";
    const taller = document.createElement("div"); taller.className = "g-taller"; document.body.append(taller);
    let video = null, audio = null;
    try {
      await cargarLibreria(); await document.fonts.ready;
      const fontEmbedCSS = await cssFuentes();
      const [w, h] = TAM[TIPOS[p.tipo].formato];
      taller.innerHTML = paginaHTML(p, i);
      const nodo = taller.firstElementChild; ajustar(nodo, p);
      await Promise.all([...nodo.querySelectorAll("img")].map((im) => im.decode().catch(() => {})));
      const caja0 = nodo.getBoundingClientRect();
      // los textos a animar (solo los de más afuera), de arriba hacia abajo
      // las listas (fixture, convocados, agenda, grupos, sets...) entran renglón por renglón
      const LISTAS = "ol, ul, table, .g-fx-lista, .g-ag-lista, .g-gr-grilla";
      const todos = [...nodo.querySelectorAll(ANIMA)].filter((el) => el.offsetWidth && !el.parentElement.closest(ANIMA))
        .flatMap((el) => { if (!el.matches(LISTAS)) return [el];
          const hijos = [...(el.tagName === "TABLE" ? el.querySelectorAll("tr") : el.children)].filter((x) => x.offsetWidth);
          hijos.forEach((x) => (x.dataset.renglon = "1")); return hijos.length ? hijos : [el]; });
      const pos = (el) => el.getBoundingClientRect();
      todos.sort((a, c) => pos(a).top - pos(c).top || pos(a).left - pos(c).left);
      const foto = nodo.querySelector(".g-foto");
      const conVideo = !!(p.foto.video && foto);
      // la foto (o el video) va en su propia capa: así solo ella hace el zoom lento y el logo, el torneo, etc. quedan quietos
      const aparte = !!(foto && (conVideo || (p.foto.src && foto.querySelector("img"))));
      const opts = { width: w, height: h, pixelRatio: 1, fontEmbedCSS };
      // capa base: sin textos (y, si hay video, con un agujero donde va el video)
      todos.forEach((el) => (el.style.visibility = "hidden"));
      let colorFondo = getComputedStyle(nodo).backgroundColor, rectFoto = null;
      const fondosSacados = [];
      if (aparte) {
        const r = foto.getBoundingClientRect();
        rectFoto = { x: r.left - caja0.left, y: r.top - caja0.top, w: r.width, h: r.height };
        let hallado = false;
        for (let el = foto; el; el = el.parentElement) {
          const bg = getComputedStyle(el).backgroundColor;
          if (el !== foto && !hallado && bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { colorFondo = bg; hallado = true; }
          fondosSacados.push([el, el.style.background]); el.style.background = "transparent";
          if (el === nodo) break;
        }
        foto.querySelector("img").style.visibility = "hidden";
      }
      const base = await htmlToImage.toCanvas(nodo, opts);
      fondosSacados.forEach(([el, bg]) => (el.style.background = bg));
      if (aparte) foto.querySelector("img").style.visibility = "";
      let fotoQuieta = null;
      if (aparte && !conVideo) { fotoQuieta = new Image(); fotoQuieta.src = p.foto.src; await fotoQuieta.decode().catch(() => {}); }
      // una capa por texto
      const capas = [];
      nodo.style.background = "transparent"; nodo.classList.add("g-capa"); // el marco celeste y la pestaña dorada van solo en la capa de abajo, quietos
      for (const [k, el] of todos.entries()) {
        b.textContent = `Preparando… ${k + 1}/${todos.length}`;
        nodo.querySelectorAll("*").forEach((x) => (x.style.visibility = "hidden"));
        el.style.visibility = "visible"; el.querySelectorAll("*").forEach((x) => (x.style.visibility = "visible"));
        const fondos = []; // los contenedores no tienen que tapar
        for (let x = el.parentElement; x && x !== nodo.parentElement; x = x.parentElement) { fondos.push([x, x.style.background]); x.style.background = "transparent"; }
        // por dónde entra: los títulos grandes desde el costado, lo demás desde abajo (o todo igual, según el selector)
        const esTitulo = /^H[12]$/.test(el.tagName) || el.matches(".g-md-titulo, .g-md-nombre, .g-sd-etiqueta, .g-cl-numero, .g-marcador, .g-spo-nombre");
        const desde = ENTRADA === "abajo" ? "abajo" : ENTRADA === "costado" ? "costado" : esTitulo ? "costado" : "abajo";
        capas.push({ c: await htmlToImage.toCanvas(nodo, opts), desde: el.dataset.renglon ? "abajo" : desde, renglon: !!el.dataset.renglon });
        fondos.forEach(([x, bg]) => (x.style.background = bg));
      }
      // fondo en movimiento
      if (conVideo) {
        video = document.createElement("video"); video.src = p.foto.video; video.playsInline = true; video.preload = "auto";
        await new Promise((ok, mal) => { video.onloadeddata = ok; video.onerror = mal; });
      }
      const ultimo = capas.reduce((m, c, k) => m + (k ? (c.renglon && capas[k - 1].renglon ? 0.25 : 0.45) : 0.3), 0);
      const recorte = recorteDe(p.foto), desde = conVideo ? recorte.ini : 0;
      const dur = conVideo ? Math.max(0.5, Math.min(recorte.fin, video.duration || recorte.fin) - desde) : Math.min(20, Math.max(6, ultimo + 1.6 + 5)); // 5 s quieto al final para que se llegue a leer
      const lienzo = document.createElement("canvas"); lienzo.width = w; lienzo.height = h;
      const ctx = lienzo.getContext("2d");
      const stream = lienzo.captureStream(30);
      if (conVideo) { // el sonido del video también va
        try { audio = new AudioContext(); const dest = audio.createMediaStreamDestination(); audio.createMediaElementSource(video).connect(dest);
          dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t)); } catch {}
      }
      const rec = new MediaRecorder(stream, { mimeType: tipo, videoBitsPerSecond: 8e6 });
      const partes = []; rec.ondataavailable = (ev) => ev.data.size && partes.push(ev.data);
      const listo = new Promise((ok) => (rec.onstop = ok));
      const cubrir = (src, sw, sh, r, z, x, y) => { // como object-fit: cover + zoom y encuadre del editor
        const s0 = Math.max(r.w / sw, r.h / sh); let dw = sw * s0, dh = sh * s0;
        let dx = (r.w - dw) * x / 100, dy = (r.h - dh) * y / 100; const ox = r.w * x / 100, oy = r.h * y / 100;
        dx = ox + (dx - ox) * z; dy = oy + (dy - oy) * z; dw *= z; dh *= z;
        ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip(); ctx.drawImage(src, r.x + dx, r.y + dy, dw, dh); ctx.restore();
      };
      // entra suave y frena despacito al llegar (sin tirón al arrancar)
      const suave = (t) => { t = Math.min(1, Math.max(0, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
      const suaveL = (t) => Math.min(1, Math.max(0, t));
      // cuándo entra cada texto: de a uno, 0,45 s de diferencia, y cada uno tarda 1,6 s en llegar a su lugar
      // (los renglones de una lista salen más seguidos: 0,25 s)
      const INICIO = 0.3, ENTRE = 0.45, ENTRE_RENGLON = 0.25, TARDA = 1.6;
      let cuando = INICIO;
      capas.forEach((capa, k) => { if (k) cuando += capa.renglon && capas[k - 1].renglon ? ENTRE_RENGLON : ENTRE; capa.t0 = quieto ? -99 : cuando; });
      const cuadro = (t) => {
        ctx.globalAlpha = 1;
        if (aparte) {
          ctx.fillStyle = colorFondo; ctx.fillRect(0, 0, w, h);
          if (conVideo) cubrir(video, video.videoWidth, video.videoHeight, rectFoto, p.foto.z, p.foto.x, p.foto.y);
          else cubrir(fotoQuieta, fotoQuieta.naturalWidth, fotoQuieta.naturalHeight, rectFoto, p.foto.z * (1 + 0.06 * suaveL(t / dur)), p.foto.x, p.foto.y); // zoom lento solo de la foto
          ctx.drawImage(base, 0, 0);
        } else ctx.drawImage(base, 0, 0); // sin foto: el fondo queda quieto
        capas.forEach((capa) => { const a = suave((t - capa.t0) / (capa.renglon ? TARDA * 0.8 : TARDA)); if (a <= 0) return;
          const falta = 1 - a; // 1 al arrancar, 0 cuando ya está en su lugar
          ctx.globalAlpha = Math.min(1, a * 1.4);
          if (capa.desde === "costado") ctx.drawImage(capa.c, -w * 0.3 * falta, 0);
          else ctx.drawImage(capa.c, 0, h * 0.08 * falta); });
      };
      // Primero se intenta armar el video cuadro por cuadro (WebCodecs): sale parejo a 30 cuadros por segundo aunque
      // la compu o el celu estén lentos. Grabar "en vivo" (MediaRecorder) salteaba cuadros y quedaba trabado.
      if (window.VideoEncoder && window.VideoFrame) {
        try {
          const blob = await videoCuadroPorCuadro({ w, h, dur, cuadro, lienzo, video: conVideo ? video : null, desde, b });
          stream.getTracks().forEach((tr) => tr.stop()); // recién acá: si falla, la grabación en vivo los necesita
          const archivo = new File([blob], `argentina-dorada-${G.plantilla}-${num(i)}.mp4`, { type: "video/mp4" });
          if (quieto) return archivo;
          mostrarVideo(archivo, "mp4"); return null;
        } catch (err) { console.warn("Cuadro por cuadro no anduvo, grabo en vivo:", err); }
      }
      if (conVideo) { video.pause(); await new Promise((ok) => { video.onseeked = ok; video.currentTime = desde; setTimeout(ok, 1500); }); }
      if (video) video.muted = false; // cuadro por cuadro lo deja mudo
      cuadro(0); rec.start(250);
      if (conVideo) { await audio?.resume().catch(() => {});
        await video.play().catch(() => { video.muted = true; return video.play(); }); } // si el navegador no deja con sonido, va sin sonido
      const t0 = performance.now();
      await new Promise((ok) => {
        const paso = () => {
          const t = conVideo ? Math.max(0, video.currentTime - desde) : (performance.now() - t0) / 1000;
          cuadro(t); b.textContent = `Grabando… ${Math.ceil(dur - t)} s`;
          if (t >= dur || (conVideo && video.ended)) return ok();
          requestAnimationFrame(paso);
        };
        paso();
      });
      video?.pause(); rec.stop(); await listo;
      const ext = tipo.includes("mp4") ? "mp4" : "webm";
      const archivo = new File(partes, `argentina-dorada-${G.plantilla}-${num(i)}.${ext}`, { type: tipo.split(";")[0] });
      if (quieto) return archivo;
      mostrarVideo(archivo, ext);
    } catch (e) {
      console.error(e); alertar("No se pudo armar el video. Probá de nuevo."); return null;
    } finally { audio?.close(); taller.remove(); if (!boton) { b.disabled = false; b.textContent = txt; } }
  }
  // el video terminado se muestra en pantalla con sus botones (compartir/descargar necesitan un toque nuevo: el navegador no deja hacerlo solo)
  let ultimoVideo = null;
  function mostrarVideo(archivo, ext) {
    if (ultimoVideo) URL.revokeObjectURL(ultimoVideo);
    const url = ultimoVideo = URL.createObjectURL(archivo);
    raiz.querySelector(".g-video-listo")?.remove();
    const caja = document.createElement("div"); caja.className = "g-video-listo";
    const puede = navigator.canShare?.({ files: [archivo] });
    caja.innerHTML = `<h3>Video listo</h3><video src="${url}" controls playsinline loop autoplay muted></video>
      <div class="g-acciones">${puede ? `<button class="principal v-compartir">Publicar / compartir</button>` : ""}
        <a class="boton ${puede ? "" : "principal"} v-bajar" href="${url}" download="${archivo.name}">Descargar video</a>
        ${window.Base?.activa?.() && window.Programar ? `<button class="v-programar">Programar en IG</button>` : ""}
        <button class="v-cerrar">Cerrar</button></div>
      ${ext === "webm" ? `<p class="ayuda">Salió en WebM: si Instagram no lo toma, armalo desde el celu (ahí sale en MP4).</p>` : ""}`;
    caja.querySelector(".v-compartir")?.addEventListener("click", () => navigator.share({ files: [archivo] }).catch(() => {}));
    caja.querySelector(".v-cerrar").onclick = () => caja.remove();
    caja.querySelector(".v-programar")?.addEventListener("click", () => window.Programar.abrir({ archivos: [archivo], formato: TIPOS[G.paginas[0].tipo].formato, texto: txtIG() }));
    raiz.querySelector(".g-acciones").after(caja);
    caja.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function alertar(t) { const a = $("#aviso"); if (!a) return; a.textContent = t; a.hidden = false; setTimeout(() => (a.hidden = true), 2500); }

  // ---------- desde un resultado: arma el carrusel con los datos del evento ----------
  function sinTildesG(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function limpio(partes) {
    return partes.filter((x) => !x.href).map((x) => x.t).join("").replace(/https?:\/\/\S+/g, "").replace(/\(\s*\)/g, "").replace(/\s+/g, " ").trim();
  }
  // opciones.medalla(partes) -> {clave: "oro"|"plata"|"bronce"} si la línea tiene una medalla en negrita
  function desdeEvento(e, opciones = {}) {
    // se guarda de dónde salió, así se puede pasar a otra plantilla (carrusel, medalla, historias) con los mismos datos
    // lo que cargó el equipo con "+ Agregar dato" (todavía no pasado al Doc) iba al final y quedaba debajo del último
    // subtítulo (ej. la lista de jugadores del masculino), que la gráfica descarta: va con su propio subtítulo
    const bloques = conNovedades(e.bloques);
    const origen = { deporte: e.deporte || "", evento: e.evento || e.titulo || "", bloques,
      titulo: opciones.titulo || "", medallaAuto: !!opciones.medalla, textoIG: opciones.textoIG || "" };
    if (opciones.ev) origen.ev = { id: e.id, titulo: e.titulo || e.evento || "", version: e.version, ver: null, textoAuto: origen.textoIG };
    if (espera) subirAlEquipo();
    ultimasFotos = ""; choque = null; nota = "";
    G = armarDesde(origen, opciones.plantilla);
    guardar({ equipo: false });
  }
  function conNovedades(lista) {
    const bl = (lista || []).filter((b) => b.partes || b.tipo === "espacio");
    const nuevos = bl.filter((b) => b.agregado && !/^Corrección:/i.test((b.partes || []).map((p) => p.t).join("")));
    const bloques = nuevos.length ? [...bl.filter((b) => !b.agregado), { tipo: "espacio" }, { tipo: "sub", partes: [{ t: "Últimas novedades" }] },
      ...nuevos.flatMap((b) => { // un dato con varios renglones = varios renglones (manteniendo negritas y links)
        const lineas = [[]];
        for (const p of b.partes || []) String(p.t || "").split("\n").forEach((tr, k) => { if (k) lineas.push([]); if (tr) lineas.at(-1).push({ ...p, t: tr }); });
        return lineas.filter((ps) => ps.map((p) => p.t).join("").trim()).map((ps) => ({ tipo: "texto", partes: ps }));
      })] : bl;
    return bloques;
  }

  // en los textos de las placas solo va lo argentino: de un podio o listado de países se queda con lo de ARG
  function soloArg(txt) {
    const esArgTxt = (s) => /\bARG\b|argentin|🇦🇷/i.test(s);
    const cods = [...txt.matchAll(/\(([A-Z]{3})\)/g)].map((m) => m[1]);
    const podio = /^\s*(podio|clasificaci[oó]n|posiciones|top \d)/i.test(txt) || /^\s*(\d{1,2}\s*[°º.)]|(oro|plata|bronce|1ro|2do|3ro)\s*[:\-–])/i.test(txt);
    if (cods.length >= 2) {
      const partes = txt.split(/\s*[;,|]\s*|\s+[-–]\s+(?=\d)/).filter(Boolean);
      if (podio || partes.length >= 3) { const arg = partes.filter(esArgTxt); return arg.length ? arg.join(", ") : null; }
      return txt; // "X (ARG) le ganó a Y (BRA)": es de un argentino, queda
    }
    if (podio && cods.length === 1 && !esArgTxt(txt)) return null;
    return txt;
  }

  // ---- de un evento a placas: solo lo importante y corto ----
  // Señales de que una línea es un resultado (las de fecha, lugar, horario o "compitieron 24" no van a la gráfica)
  const ES_RESULTADO = /medall|dorad|platead|bronce|\bgan[oó]|venci[oó]|cay[oó]|perdi[oó]|empat|campe[oó]n|subcampe|podio|r[eé]cord|clasific|\d+\s*[°º]|\bfinal\b|\d+\s*-\s*\d+|\bvs\.?\b|puesto|termin[oó]|lleg[oó]|eliminad|avanz|pas[oó] a/i;
  const TITULO_NO = /^(fecha|lugar|sede|horario|cronograma|c[oó]mo (ver|seguir)|transmisi|links?|fuentes?|inscript|participan|delegaci[oó]n)/i;
  // acorta una línea: primera oración, sin aclaraciones largas entre paréntesis (los tiempos y países quedan)
  function corta(t) {
    t = t.replace(/\s*\((?![A-Z]{3}\)|\d)[^)]{25,}\)/g, "").trim();
    const primera = t.split(/(?<=[a-záéíóú0-9)])\.\s+(?=[A-ZÁÉÍÓÚ])/)[0];
    if (primera.length >= 25) t = primera;
    if (t.length > 130) t = t.slice(0, 130).replace(/\s+\S*$/, "") + "…";
    return t.replace(/\.$/, "");
  }
  const MED = { oro: /dorad|\boro\b/i, plata: /platead|\bplata\b/i, bronce: /bronce/i };

  function armarDesde(o, plantilla) {
    let placas = [];
    const lineas = [], agregados = [];
    let actual = null, medalla = null, vioSub = false;
    const fnMedalla = o.medallaAuto || /^(s-)?medalla$/.test(plantilla) ? window.tipoMedalla : null;
    for (const b of o.bloques) {
      if (b.tipo === "espacio") { actual = null; continue; } // un renglón vacío en el Doc corta la placa
      const txt = b.tipo === "texto" ? soloArg(limpio(b.partes) || "") : limpio(b.partes);
      if (!txt || /^corrección:/i.test(txt)) continue;
      if (b.tipo === "texto" && /:\s*$/.test(txt) && txt.length < 60) continue; // "Resumen de medallas de Argentina:" sobra (la placa ya dice Medallero) // las correcciones son para el agente, no para la gráfica
      if (b.tipo === "texto" || b.tipo === "sub") lineas.push(txt);
      if (!medalla && fnMedalla && (b.tipo === "texto" || b.tipo === "sub")) {
        const m = fnMedalla(b.partes);
        if (m) medalla = { clave: m.clave, texto: txt };
      }
      if (b.agregado && b.tipo === "texto") { agregados.push({ txt, med: window.tipoMedalla?.(b.partes)?.clave }); continue; }
      if (b.tipo === "sub") { vioSub = true; actual = { titulo: txt.replace(/:\s*$/, ""), texto: [] }; placas.push(actual); }
      else if (b.tipo === "texto") { if (!actual) { actual = { titulo: "", texto: [], intro: !vioSub }; placas.push(actual); } actual.texto.push(corta(txt)); }
    }
    // los datos agregados (amarillo) van donde corresponden: una medalla a su placa de medallas, si nombra una prueba a esa placa
    for (const a of agregados) {
      const t = corta(a.txt), pal = sinTildesG(a.txt);
      const destino = (a.med && placas.find((pl) => MED[a.med].test(pl.titulo)))
        || placas.find((pl) => pl.titulo && sinTildesG(pl.titulo).split(/\s+/).filter((w) => w.length > 3).some((w) => pal.includes(w)));
      if (destino) destino.texto.push(t);
      else if (a.med) placas.unshift({ titulo: "Medalla", texto: [t] }); // una medalla nueva sin placa: va primero
      else (placas.find((pl) => /otros/i.test(pl.titulo)) || placas[placas.push({ titulo: "", texto: [] }) - 1]).texto.push(t);
    }
    // afuera: placas de fecha, lugar, horarios... y textos sueltos que no traen ningún resultado
    const conRes = (pl) => pl.texto.some((x) => ES_RESULTADO.test(x));
    const hayRes = placas.some(conRes); // si no hay ningún resultado (ej. una noticia), queda todo
    placas = placas.filter((pl) => pl.texto.length && !TITULO_NO.test(pl.titulo) && (!hayRes || conRes(pl)));
    placas = placas.map((pl) => (pl.titulo ? pl : { ...pl, titulo: pl.texto.some((x) => /medall/i.test(x)) ? "Medallero" : "Resultado" }));
    // en una placa de medallas no hace falta repetir "ganó la medalla DORADA en": queda "Micaela Levaggi – Milla (4:58.6)"
    const REPITE = /\s+(?:gan[oó]|se colg[oó]|obtuvo|consigui[oó]|logr[oó]|conquist[oó])\s+(?:la\s+)?medalla\s+(?:de\s+)?(?:dorada|plateada|bronce|oro|plata)\s*(?:en\s+(?:el|la|los|las)\s+|en\s+)?/i;
    placas = placas.map((pl) => (Object.values(MED).some((r) => r.test(pl.titulo)) ? { ...pl, texto: pl.texto.map((x) => x.replace(REPITE, " – ")) } : pl));
    // muchas medallas (ej. 29): se agrupan por color, una línea por persona con todas sus pruebas ("Ana – Senior, Copa y Panamericano")
    // cada línea de medalla se separa en quién + pruebas por color. Sirve para los dos formatos:
    // "Ana ganó la medalla DORADA en Senior" (Doc) y "Ana - DORADA en Senior, en Copa y PLATEADA en Junior" (cargado a mano)
    const lineasMed = [];
    const CLAVE_MED = (w) => (/^(dorad|oro)/i.test(w) ? "oro" : /^(platead|plata)/i.test(w) ? "plata" : "bronce");
    const VERBO = /\s+(?:les?\s+)?(?:gan[oó]|ganaron|se colg[oó]|se colgaron|obtuvo|obtuvieron|consigui[oó]|consiguieron|logr[oó]|lograron|conquist[oó]|conquistaron|se qued[oó]|se quedaron)\s+(?:con\s+)?(?:la\s+)?(?:medalla\s+)?(?:de\s+)?(?=dorad|platead|bronce|oro\b|plata\b)/i;
    for (const b of o.bloques) {
      if (b.tipo !== "texto" || !b.partes) continue;
      const t = limpio(b.partes);
      if (!t || /medallero|\d+\s+(?:de\s+)?(?:dorad|platead|bronce|oros?\b|platas?\b)|\d+\s+medallas/i.test(t) || !soloArg(t)) continue; // el resumen ("7 doradas, 12 plateadas…") no es una medalla
      let nom, resto;
      const v = t.split(VERBO);
      if (v.length > 1) { nom = v[0]; resto = v.slice(1).join(" "); }
      else { const d = t.match(/^(.+?)\s+[-–]\s+(.*)$/); if (!d) continue; [, nom, resto] = d; }
      const tramos = [...resto.matchAll(/(?:la\s+medalla\s+)?(?:de\s+)?\b(dorad[ao]s?|platead[ao]s?|bronces?|oro|plata)\b\s*(.*?)(?=(?:\s+y\s+|,\s*)?(?:la\s+medalla\s+)?(?:de\s+)?\b(?:dorad[ao]s?|platead[ao]s?|bronces?)\b|$)/gi)];
      for (const [, w, pr] of tramos) {
        const pruebas = pr.replace(/\.$/, "").split(/,\s*|\s+y\s+/).map((x) => x.replace(/^en+\s+(?:el\s+|la\s+)?/i, "").trim()).filter(Boolean);
        lineasMed.push({ clave: CLAVE_MED(w), nom: nom.trim(), pruebas: pruebas.length ? pruebas : [""] });
      }
    }
    const nMed = (k) => lineasMed.filter((x) => !k || x.clave === k).reduce((a, x) => a + x.pruebas.length, 0);
    const porColor = nMed() >= 6;
    if (porColor) {
      const NOMBRE = { oro: "DORADAS", plata: "PLATEADAS", bronce: "DE BRONCE" };
      const intro = placas.filter((pl) => pl.intro).map((pl) => ({ ...pl, titulo: "Medallero", texto: pl.texto.filter((x) => ES_RESULTADO.test(x)) })).filter((pl) => pl.texto.length);
      const grupos = [];
      for (const k of ["oro", "plata", "bronce"]) {
        const quien = new Map();
        for (const l of lineasMed.filter((x) => x.clave === k)) {
          if (!quien.has(l.nom)) quien.set(l.nom, []);
          quien.get(l.nom).push(...l.pruebas.filter(Boolean));
        }
        const filas = [...quien].map(([nom, pr]) => pr.length ? `${nom} – ${pr.length > 1 ? pr.slice(0, -1).join(", ") + " y " + pr.at(-1) : pr[0]}` : nom);
        // hasta 4 renglones y ~260 letras por placa, así la letra no queda chiquita
        let pl = null;
        for (const f of filas) {
          if (!pl || pl.texto.length >= 4 || pl.texto.join("").length + f.length > 260) { pl = { titulo: NOMBRE[k], texto: [] }; grupos.push(pl); }
          pl.texto.push(f);
        }
      }
      // muchas medallas: en el carrusel van solo las doradas; plateadas y bronces quedan para el texto del posteo (Copiar para IG)
      const doradas = grupos.filter((g) => g.titulo === NOMBRE.oro);
      // el número del resumen del Doc manda (una línea puede tener más de una medalla)
      const todo = lineas.join(" ");
      const delDoc = { plata: (todo.match(/(\d+)\s+platead/i) || [])[1], bronce: (todo.match(/(\d+)\s+(?:de\s+)?bronce/i) || [])[1] };
      const cuenta = (k) => +delDoc[k] || nMed(k);
      const resto = [cuenta("plata") && `${cuenta("plata")} ${cuenta("plata") > 1 ? "PLATEADAS" : "PLATEADA"}`, cuenta("bronce") && `${cuenta("bronce")} de BRONCE`].filter(Boolean);
      const cierre = resto.length ? [{ titulo: "Y además", texto: [`${resto.join(" y ")}`, "Todos los nombres, en el posteo"] }] : [];
      placas = [...intro, ...(doradas.length ? doradas : grupos.slice(0, 2)), ...cierre];
    }
    // máximo 3 renglones por placa: si hay más, sigue en otra placa con el mismo título (así la letra no queda chiquita)
    if (!porColor) placas = placas.flatMap((pl) => { const r = []; for (let i = 0; i < pl.texto.length; i += 3) r.push({ ...pl, texto: pl.texto.slice(i, i + 3) }); return r; });
    if (!plantilla || APAGADAS.has(plantilla)) plantilla = "carrusel"; // (antes con medallaAuto salía "medalla", hoy apagada)
    const tipoPlaca = plantilla === "lateral" ? "lateral" : "placa";
    const lasPlacas = placas.slice(0, 9).map((pl) => pag(tipoPlaca, { titulo: pl.titulo, texto: pl.texto.join("\n"), credito: "" }));
    const base = { deporte: o.deporte, torneo: o.evento, instancia: "", credito: "" };
    // marcador: "2-0 vs Nueva Zelanda (NZL)", "21-16, 21-12 vs X (DOM)"
    const lineaVs = lineas.find((l) => /\bvs\.?\b/i.test(l) && /\d+\s*-\s*\d+/.test(l)) || "";
    const pais = (lineaVs.match(/\(([A-Z]{3})\)/) || [])[1] || "";
    const marcadores = [...lineaVs.matchAll(/(\d{1,3})\s*-\s*(\d{1,3})/g)].map((m) => [m[1], m[2]]);
    const rival = (lineaVs.match(/\bvs\.?\s+([^(,0-9]+?)(?:\s*\(|\s+por\b|,|$)/i) || [])[1] || "";
    let pags;
    if (plantilla === "medalla" || plantilla === "s-medalla") {
      const txt = medalla?.texto || lineas[0] || "";
      // "Cecilia Dieleke ganó la medalla..." -> nombre = lo que está antes del verbo
      const m = txt.match(/^(.+?)\s+(?:les?\s+)?(gan[oó]|logr[oó]|se (colg[oó]|qued[oó]|consagr[oó]|llev[oó])|conquist[oó]|obtuvo|consigui[oó]|fue|termin[oó]|sum[oó])(?=\s|$)/i);
      // "…la medalla DORADA en los 200 m espalda (2:10.05)" -> prueba = lo que sigue a la medalla
      const pr = (txt.match(/(?:dorada|plateada|bronce|oro|plata)\s+en\s+(?:el\s+|la\s+|los\s+|las\s+)?(.+?)(?=\s*[(:;]|\s+con\s|,\s|\.(?:\s|$)|$)/i) || [])[1] || "";
      pags = [pag(plantilla, { deporte: o.deporte, torneo: o.evento, nombre: m ? m[1].replace(/\(.*?\)/g, "").trim() : "", prueba: pr.length < 60 ? pr : "", medalla: medalla?.clave || "oro", credito: "" }), ...(plantilla === "medalla" ? lasPlacas : [])];
    } else if (plantilla === "historia") {
      const pls = placas.slice(0, 6).map((pl) => pag("s-texto", { ...base, titulo: pl.titulo, texto: pl.texto.join("\n") }));
      pags = [pag("s-portada", { ...base, linea1: "Argentina", linea2: "", credito: "" }), ...pls];
    } else if (plantilla === "sets") {
      pags = [pag("s-sets", { ...base, arg: "Argentina", rival, rival_pais: pais, sets: marcadores.map((s) => s.join("-")).join(", "), frase: "" })];
    } else if (plantilla === "partido") {
      const [gl, gv] = marcadores[0] || ["", ""];
      pags = [pag("s-partido", { ...base, gl, gv, rival_pais: pais, frase: "", goleadores: "" })];
    } else if (plantilla === "posicion") {
      const l = lineas.find((x) => /\d+\s*[°º]/.test(x)) || "";
      const nombre = (l.match(/^(.+?)\s+(fue|termin[oó]|qued[oó]|finaliz[oó]|lleg[oó])\b/i) || [])[1] || "";
      pags = [pag("s-posicion", { ...base, prueba: placas[0]?.titulo || "", nombre: nombre.replace(/\(.*?\)/g, "").trim(),
        posicion: (l.match(/(\d+)\s*[°º]/) || [])[1] ? (l.match(/(\d+)\s*[°º]/))[1] + "°" : "", marca: marcaDe(l),
        // "nuevo récord argentino/sudamericano/mundial…" en el resultado → se completa solo (se puede editar o borrar)
        record: ((lineas.join(" ").match(/r[eé]cord(?:s)?\s+(argentino|nacional|sudamericano|panamericano|americano|continental|mundial|ol[ií]mpico|paral[ií]mpico|del campeonato|de los juegos|personal|juvenil|junior)(?:\s+(?:y|e)\s+(sudamericano|panamericano|americano|continental|mundial))?/i) || []).slice(1).filter(Boolean)
          .reduce((t, x, i) => (i ? `${t} y ${x.toLowerCase()}` : `Récord ${x.toLowerCase()}`), "")) })];
    } else if (["convocados", "grupos", "s-convocados", "s-grupos", "fixture", "agenda", "clasificados", "clasificado", "s-clasificado", "sede", "s-sede", "records", "s-records"].includes(plantilla)) {
      const ej = PLANTILLAS[plantilla].paginas()[0];
      const vacio = Object.fromEntries(Object.keys(ej.datos).map((k) => [k, ""]));
      const conv = { titulo: "Convocados", lista: lineas.filter((l) => l.length < 60).join("\n") };
      // récords del Doc: "Agostina Hein (100m libre) 55.36: nuevo récord argentino absoluto y junior (el anterior…)"
      const rec = { titulo: "Récords argentinos", items: lineas.filter((l) => /r[eé]cord/i.test(l)).map((l) => {
        const m = l.replace(/\s*\((?:el )?anterior[^)]*\)/i, "").match(/^(.+?)\s*\(([^)]+)\)\s*([\d:.,]+\s*(?:m|kg|pts|puntos)?)\s*[:\-–]\s*(?:nuevo\s+)?(.+)$/i);
        return m ? [m[1], m[2], m[3], m[4].charAt(0).toUpperCase() + m[4].slice(1)].map((x) => x.trim()).join(" | ") : l; }).join("\n") };
      const sedeX = { etiqueta: "¡Es oficial!", evento: o.evento, ciudad: "", fechas: "" };
      const extra = { convocados: conv, "s-convocados": conv, grupos: { grupos: "" }, "s-grupos": { grupos: "" }, fixture: { partidos: "" }, sede: sedeX, "s-sede": sedeX,
        agenda: { titulo: "Agenda del día", items: "" }, records: rec, "s-records": rec, clasificados: { titulo: "Clasificados a Los Ángeles 2028", lista: "" },
        clasificado: { titulo: "¡Clasificó a Los Ángeles 2028!", detalle: lineas[0] || "" },
        "s-clasificado": { titulo: "¡Clasificó a Los Ángeles 2028!", detalle: lineas[0] || "" } }[plantilla];
      pags = [pag(plantilla, { ...vacio, deporte: o.deporte, torneo: o.evento, ...extra })];
      if (plantilla === "sede" || plantilla === "s-sede") pags[0].datos.credito = "";
    } else {
      pags = [pag("portada", { ...base, titulo: o.titulo || tituloAuto(lineas, lineasMed, o.deporte, o.evento || o.titulo || "") }), ...lasPlacas];
    }
    if (pags.length === 1 && TIPOS[pags[0].tipo].formato === "feed" && ["carrusel", "medalla", "lateral"].includes(plantilla)) pags.push(pag("placa", { titulo: "Título", texto: "", credito: "" }));
    return { plantilla, sel: 0, paginas: pags, origen: o };
  }

  // título de la portada cuando el evento no trae uno
  // Títulos automáticos con variantes (Martín, 4/12: que no salgan todos "¡X medallas para Argentina!").
  // La variante sale del texto del evento: el mismo evento repite el mismo título, eventos distintos varían.
  function elegir(opciones, semilla) {
    let h = 0; for (const ch of semilla) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return opciones[h % opciones.length];
  }
  function tituloAuto(lineas, meds, deporte = "", evento = "") {
    const dep = deporte ? deporte.charAt(0).toUpperCase() + deporte.slice(1).toLowerCase() : "";
    const nom = (meds[0]?.nom || "").replace(/\s*\(.*?\)/g, "").trim();
    const todo = lineas.join(" ");
    // total: "29 medallas" / "(29 total)" / suma de "7 doradas, 12 plateadas y 10 de bronce" / las contadas una por una
    const suma = [...todo.matchAll(/(\d+)\s+(?:de\s+)?(?:dorad|platead|bronce)/gi)].reduce((a, m) => a + +m[1], 0);
    const total = +((todo.match(/(\d+)\s+medallas|(\d+)\s+(?:en\s+)?total/i) || []).slice(1).find(Boolean) || 0) || suma || meds.reduce((a, x) => a + x.pruebas.length, 0);
    const oros = +((todo.match(/(\d+)\s+dorad/i) || [])[1] || 0) || meds.filter((m) => m.clave === "oro").reduce((a, x) => a + x.pruebas.length, 0);
    if (total > 1) return elegir([
      `¡${total} medallas para Argentina!`, `¡Lluvia de medallas: ${total}!`, `${total} veces al podio`, `¡Cosecha de ${total} medallas!`,
      `${total} medallas argentinas`, `Argentina se trajo ${total} medallas`,
      ...(oros > 1 ? [`¡${oros} DORADAS y ${total} medallas!`, `¡${oros} veces DORADA!`] : oros === 1 ? [`¡Una DORADA y ${total} medallas!`] : []),
      // sin números
      "¡Argentina al podio!", "¡Podio celeste y blanco!", "¡Así brilló Argentina!", "Medallas con sello argentino", "¡Puro podio!",
      "¡Argentina se hizo sentir!", "¡Una lluvia de medallas!",
      ...(oros ? ["¡Día dorado para Argentina!", "¡Argentina en lo más alto!", "¡Brillo DORADO!"] : []),
      // tenues, con un poco más de desarrollo
      "Así terminó la participación argentina", "Las medallas que se trae Argentina", "Balance de la delegación argentina",
      "Un buen torneo para Argentina", "Cierre con medallas para Argentina",
      ...(dep ? [`El ${dep.toLowerCase()} argentino sumó podios`, `${dep}: el balance argentino`] : []),
    ], todo);
    if (total === 1 && meds.length && nom && elegir([0, 1, 2], todo + "t") === 0) // a veces, tenue y con el nombre
      return elegir({ oro: [`Medalla DORADA para ${nom}`, `${nom} se quedó con el oro`], plata: [`${nom} subió al podio`, `Medalla PLATEADA para ${nom}`],
        bronce: [`${nom} subió al podio`, `Medalla de BRONCE para ${nom}`] }[meds[0].clave], todo);
    if (total === 1 && meds.length) return elegir({
      oro: ["¡Medalla DORADA!", "¡DORADA para Argentina!", "¡Oro argentino!", "¡A lo más alto: DORADA!", "¡Argentina en lo más alto!", "¡Nadie pudo con Argentina!"],
      plata: ["¡Medalla PLATEADA!", "¡PLATEADA para Argentina!", "¡Al podio con la PLATEADA!", "¡Argentina al podio!", "¡Podio celeste y blanco!"],
      bronce: ["¡Medalla de BRONCE!", "¡BRONCE para Argentina!", "¡Al podio con el BRONCE!", "¡Argentina al podio!", "¡Podio celeste y blanco!"],
    }[meds[0].clave], todo);
    if (lineas.some((l) => /campeon(es|as)\b/i.test(l))) return elegir(["¡Campeones!", "¡Dueños del título!", "¡Son campeones!"], todo);
    // títulos: solo si el campeón es el argentino (no "Cuba, el bicampeón defensor", ni líneas de derrotas)
    const suyo = lineas.filter((l) => !/^\s*(perdi[oó]|cay[oó]|qued[oó] (afuera|eliminad))/i.test(l) && !/\b(bi|tri|tetra)campe|campe[oó]n(a|es)? (defensor|vigente|reinante)|(el|la|los|las|al|del|ante|vs\.?|con) (actual(es)? )?campe/i.test(l));
    const gano = (re) => suyo.some((l) => re.test(l) && /(se consagr|fue|fueron|sali[oó]|salieron|es |son |qued[oó]|gritó|CAMPE)/.test(l));
    if (gano(/campe[oó]n(es|as)\b/i)) return elegir(["¡Campeones!", "¡Dueños del título!", "¡Son campeones!"], todo);
    if (gano(/campe[oó]na\b/i)) return elegir(["¡Campeona!", "¡Se quedó con el título!", "¡Es campeona!"], todo);
    if (gano(/campe[oó]n\b/i)) return elegir(["¡Campeón!", "¡Se quedó con el título!", "¡Es campeón!"], todo);
    if (lineas.some((l) => /clasific[oó]|clasificaron|clasificad[oa]s? (a|al|para)/i.test(l) && !/no clasific/i.test(l))) return elegir(["¡Clasificados!", "¡Pasaje asegurado!", "¡Adentro!"], todo);
    // mejor puesto argentino: "fue 4°", "terminó 7ª", "finalizó en el puesto 16", "quinto puesto"
    const ORD = { primer: 1, segund: 2, tercer: 3, cuart: 4, quint: 5, sext: 6, septim: 7, "séptim": 7, octav: 8, noven: 9, "décim": 10, decim: 10 };
    const puestos = lineas.flatMap((l) => [...l.matchAll(/(?:fue|fueron|termin[oó]|terminaron|finaliz[oó]|finalizaron|qued[oó]|quedaron|ubic[oó]|lleg[oó])\s+(?:en\s+)?(?:el\s+)?(?:puesto\s+)?(\d{1,3})\s*(?:°|º|ª|\b)|puesto\s+(\d{1,3})\b|\b(primer|segund|tercer|cuart|quint|sext|s[eé]ptim|octav|noven|d[eé]cim)[oa]s?\s+(?:puesto|lugar)/gi)]
      .map((m) => +(m[1] || m[2]) || ORD[(m[3] || "").toLowerCase()] || 0)).filter((n) => n > 0);
    const mejor = puestos.length ? Math.min(...puestos) : 0;
    const mundo = /mundial|copa del mundo|world/i.test(evento + " " + todo) ? " del mundo" : "";
    if (mejor && mejor <= 5) return elegir([`¡Top ${mejor <= 3 ? 3 : 5}${mundo}!`, `Entre los ${mejor <= 3 ? 3 : 5} mejores${mundo}`, `¡${mejor}° puesto para Argentina!`, `Argentina, ${mejor}°${mundo}`], todo);
    if (mejor && mejor <= 10) return elegir([`¡Top 10${mundo}!`, `Entre los 10 mejores${mundo}`, `Argentina, ${mejor}°${mundo}`], todo);
    if (lineas.some((l) => /r[eé]cord/i.test(l))) return elegir(["¡Récord argentino!", "¡Nueva marca argentina!", "Récords con sello argentino"], todo);
    if (lineas.some((l) => /primera (vez|participaci[oó]n)|debut (mundialista|hist[oó]rico|ol[ií]mpico|panamericano)|por primera vez/i.test(l)))
      return mundo ? elegir(["¡Debut mundialista!", "Primera vez en un Mundial", "Debut histórico para Argentina", "Argentina ya es mundialista"], todo)
        : elegir(["Debut histórico para Argentina", "Primera vez para Argentina", "¡Un estreno argentino!"], todo);
    return elegir(["Así le fue a Argentina", "Lo que dejó Argentina", "El paso argentino", "Así les fue a los argentinos",
      "Los resultados argentinos", "Cómo terminaron los argentinos", ...(dep ? [`${dep}: así les fue a los argentinos`] : [])], todo);
  }

  // abre una plantilla con datos ya cargados (ej. desde la pestaña 🎯 Clasificados)
  function conDatos(plantilla, datos) { G = nuevo(plantilla); Object.assign(G.paginas[0].datos, datos); guardar(); }
  window.Graficas = { dibujar, desdeEvento, conDatos, abrirEvento, alPublicar };
})();
