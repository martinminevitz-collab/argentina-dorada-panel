// LO NUEVO PISA A LO VIEJO: saca del copy lo que ya quedó viejo cuando más abajo está el resultado.
// Ej.: "Baruzzi compite el sábado 02/01 en slalom gigante" + "Baruzzi quedó 28ª en slalom gigante" -> queda solo el resultado.
// Compara quién, qué prueba, qué ronda, contra quién y la fecha. Ante la duda, deja la línea. No usa IA.
(function () {
  const llano = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const DIA = "lunes|martes|miercoles|jueves|viernes|sabado|domingo", MES = "enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre";
  // todo se busca sobre el texto sin tildes y en minúsculas (tiene el mismo largo que el original: ver "plano")
  const FUTURO = /\b(competir|jugar|debutar|disputar|enfrentar|correr|participar|arrancar|estar|buscar|definir|nadar|pelear|combatir|largar|volver|cerrar|empezar|comenzar)an?\b|\bva(n)? a (competir|jugar|debutar|disputar|enfrentar|correr|participar|arrancar|nadar|pelear|buscar)\b|\b(estar)an? (compitiendo|debutando|jugando)\b/;
  const PRESENTE = /\b(compiten?|juegan?|debutan?|disputan?|enfrentan?|corren?|participan?|arrancan?|nadan?|pelean?|combaten?|largan?|vuelven?|empiezan?|comienzan?|cierran?|se miden?|va(n)? (vs|ante|contra))\b/;
  const CUANDO = new RegExp(`\\b(${DIA}|hoy|manana|esta (noche|tarde|semana)|a las? \\d|\\d{1,2}([:.]\\d{2})? ?hs|\\d{1,2}[/-]\\d{1,2}|\\d{1,2} de (${MES}))\\b`);
  const HECHO = /\b(fue|fueron|quedo|quedaron|termino|terminaron|finalizo|finalizaron|gano|ganaron|perdio|perdieron|logro|lograron|vencio|vencieron|cayo|cayeron|supero|superaron|derroto|derrotaron|derrota|triunfo|victoria|empato|empataron|hizo|hicieron|clasifico|clasificaron|avanzo|avanzaron|paso|pasaron|obtuvo|se consagr\w+|sumo|igualo|batio|se impuso|se impusieron|eliminad[oa]s?|abandono|no (pudo|pudieron|completo|termino)|no figura)\b|\bmedalla\b/;
  const PARCIAL = /\b(va|van|marcha|marchan|esta|estan|sigue|siguen)\s+(en (el|la) )?(puesto \d+|\d+ ?[°ºª]|primer[oa]s?|segund[oa]s?|tercer[oa]s?|punter[oa]s?)|\bsiguen? en carrera\b/;
  const FINAL_YA = /\b(termino|terminaron|finalizo|finalizaron|gano|ganaron|perdio|perdieron|logro|lograron|se consagr\w+|quedo|quedaron|fue|fueron)\b/;
  const CIERRE = /(?<!\bno )\b(termino|terminaron|finalizo|finalizaron|se consagr\w+)\b(?! (las?|los?) \w+ (primer|segund|ultim))|\b(sub)?campeon(es|as?)?\b|\bmedalla\b/; // para pisar una posición parcial
  const RONDAS = [["semi", /\bsemi(s|final(es)?)?\b/], ["4tos", /\b(4tos|cuartos)( de final)?\b/], ["8vos", /\b(8vos|octavos)( de final)?\b/], ["16", /\b(16avos|dieciseisavos)( de final)?\b/], ["3p", /\b(3er|tercer) puesto\b|\bpor el bronce\b/], ["rep", /\brepechaje\b/], ["clasif", /\b(clasificacion|clasificatoria|qualy|eliminatorias?|series?)\b/], ["1ra", /\b(1ra|primera) (ronda|fase|fecha|manga)\b/], ["2da", /\b(2da|segunda) (ronda|fase|fecha|manga)\b/], ["3ra", /\b(3ra|tercera) (ronda|fase|fecha|manga)\b/], ["final", /\b(la|las|una|gran|en|de|vs)? ?final(es)?\b/]];
  // de más específica a menos: "slalom gigante" no es lo mismo que "slalom"
  const PRUEBAS = [["superg", /\bsuper ?-?(g|gigante)\b/], ["gigante paralelo", /\bparalelo\b/], ["gigante", /\b(slalom )?gigante\b/], ["slalom", /\bslalom\b/], ["descenso", /\bdescenso\b/], ["media maraton", /\bmedia maraton\b/], ["maraton", /\bmaraton\b/],
    ["dist", /\b(4 ?x ?)?\d+([.,]\d+)? ?(m|metros|km|kilometros|k)\b( (libre|mariposa|espalda|pecho|combinados|con vallas|vallas|obstaculos|marcha))?/], ["kg", /[-+]? ?\d{2,3} ?kg\b/], ["bote", /\b[kc][124]\b/],
    ...["sprint", "persecucion", "mass start", "skiathlon", "relevos?", "posta", "ruta", "contrarreloj", "omnium", "madison", "keirin", "scratch", "eliminacion", "individual", "singles?", "dobles mixtos?", "dobles", "mixtos?", "equipos?", "all[- ]around", "suelo", "salto con garrocha", "salto en (largo|alto)", "salto triple", "salto", "barra fija", "barra", "paralelas", "anillas", "arzones", "viga", "espada", "florete", "sable", "recurvo", "compuesto", "fosa", "skeet", "pistola", "rifle", "carabina", "disco", "bala", "martillo", "jabalina", "decatlon", "heptatlon", "shortboard", "longboard", "programa (corto|largo|libre)", "trampolin", "plataforma", "wing foil", "ilca \\d", "470", "420", "29er", "49er( ?fx)?", "iqfoil", "nacra( 17)?", "finn", "star", "snipe", "formula kite", "kite", "optimist", "windsurf"].map((p) => [p, new RegExp(`\\b${p}\\b`)])];
  const NO_NOMBRE = new Set(("argentina argentino argentinos copa mundial campeonato torneo juegos olimpicos panamericanos panamericano sudamericano open final semis semifinal cuartos octavos grupo zona fase ronda fecha serie circuito liga gran premio slalom super gigante femenino masculino mixto singles dobles debut tambien ademas luego despues ahora hoy manana primera segunda tercera tras se en el la los las su sus con por para de del al un una y no ya fue le estara compite compiten juega juegan debuta debutan arranca arrancan corre corren participa participan enfrenta quedo termino gano perdio medalla oro plata bronce transmision agenda para posteo dia " + DIA + " " + MES).replace(/\|/g, " ").split(" "));

  // sin tildes pero con el mismo largo, para poder cortar en el texto original
  const plano = (t) => [...String(t)].map((c) => { const l = llano(c); return l.length === c.length ? l : c.length === 1 ? (l[0] || " ") : c; }).join("");
  const generoDe = (s) => (/\b(femenin[oa]|mujeres|damas|chicas)\b/.test(s) ? "f" : "") + (/\b(masculin[oa]|varones|hombres|caballeros|chicos)\b/.test(s) ? "m" : "");
  function pruebasDe(s) {
    const out = new Set(); let r = s;
    for (const [id, re] of PRUEBAS) for (let m; (m = r.match(re)); ) { out.add(id === "dist" ? m[0].replace(/ ?metros| ?m\b/, "m").replace(/ ?(kilometros|km|k)\b/, "km").replace(/[\s.]/g, "") : id === "kg" ? m[0].replace(/[^\d]/g, "") + "kg" : id === "bote" ? m[0] : id.replace(/s\?|\?/g, "")); r = r.slice(0, m.index) + " # " + r.slice(m.index + m[0].length); }
    return out;
  }
  const rondasDe = (s) => { const out = new Set(); let r = s; for (const [id, re] of RONDAS) if (re.test(r)) { out.add(id); r = r.replace(re, " # "); } return out; };
  // grupos de palabras con mayúscula: { n: palabras, rival: viene después de "vs/ante/contra", lugar: después de "en" }
  function nombresDe(orig) {
    const out = [], re = /(?:\b(vs\.?|ante|contra|frente a|enfrentar?á?n? a|en|de|del)\s+)?((?:[A-ZÁÉÍÓÚÑ][\p{L}'’-]+)(?:\s+(?:(?:de|del|la|di|van|da)\s+)*[A-ZÁÉÍÓÚÑ][\p{L}'’-]+)*)/gu;
    for (const m of String(orig).replace(/\([^)]*\)|https?:\S+|@\S+/g, (x) => " ".repeat(x.length)).matchAll(re)) {
      const n = llano(m[2]).split(/\s+/).filter((w) => w.length > 2 && !NO_NOMBRE.has(w)); if (!n.length) continue;
      const p = llano(m[1] || "").trim(); out.push({ n, rival: /^(vs|ante|contra|frente|enfr)/.test(p), lugar: /^(en|de|del)$/.test(p) });
    }
    return out;
  }
  function fechaDe(s, hoy) {
    let m = s.match(/\b(\d{1,2})[/-](\d{1,2})\b/), d, me;
    if (m) { d = +m[1]; me = +m[2] - 1; } else if ((m = s.match(new RegExp(`\\b(\\d{1,2}) de (${MES})\\b`)))) { d = +m[1]; me = MES.split("|").indexOf(m[2]); } else return null;
    if (d > 31 || me > 11 || me < 0) return null;
    const f = [-1, 0, 1].map((k) => new Date(hoy.getFullYear() + k, me, d)); // el año más cercano a hoy (diciembre / enero)
    return f.sort((a, b) => Math.abs(a - hoy) - Math.abs(b - hoy))[0];
  }

  // parte el evento en frases con su contexto (subtítulo, nombre que viene de la frase anterior)
  function frases(bloques) {
    const out = []; let sub = "";
    bloques.forEach((b, i) => {
      const t = (b.partes || []).map((p) => p.t).join("");
      if (b.tipo === "sub") { sub = t; return; }
      if (b.tipo !== "texto") return;
      let subL = sub, pos = 0;
      for (const linea of t.split("\n")) {
        const ini = pos; pos += linea.length + 1;
        const l = plano(linea).trim();
        if (!l || /^correccion:/.test(l) || /^transmision/.test(l) || /^para el posteo/.test(l)) continue;
        if (b.agregado && (/:\s*$/.test(l) || (linea === linea.toUpperCase() && /[A-Z]{4}/.test(linea))) && !HECHO.test(l)) { subL = linea; continue; } // subtítulo adentro de un dato agregado
        let antes = [], a = 0; const cortes = [...linea.matchAll(/(?<=[\p{Ll}\d)”"]{2}[.!?])\s+(?=[\p{Lu}¡¿"“\d])/gu)].map((m) => [m.index, m.index + m[0].length]);
        for (const [f, sig] of [...cortes, [linea.length, linea.length]]) {
          const orig = linea.slice(a, f), pl = plano(orig); let partes = [[a, f, false]];
          // "fue 14ª en slalom y el sábado compite en gigante": se separa la parte de lo que viene
          if (HECHO.test(pl)) for (const m of [...pl.matchAll(/\s*[,;]\s+(y\s+)?|\s+(y|pero|mientras que)\s+/g)].reverse()) { const cola = pl.slice(m.index + m[0].length); if (!HECHO.test(cola) && (FUTURO.test(cola) || PRESENTE.test(cola)) && CUANDO.test(cola) && HECHO.test(pl.slice(0, m.index))) { partes = [[a, a + m.index, false], [a + m.index, f, true]]; break; } }
          for (const [x, y, cola] of partes) {
            const o = linea.slice(x, y), s = plano(o), nom = nombresDe(o); let quien = nom.filter((n) => !n.rival && !n.lugar);
            if (!quien.length) quien = antes.length ? antes : nombresDe(subL).filter((n) => !n.lugar); else antes = quien;
            const hecho = HECHO.test(s), viene = !hecho && (FUTURO.test(s) || PRESENTE.test(s)) && CUANDO.test(s), parcial = !viene && PARCIAL.test(s) && !FINAL_YA.test(s);
            const pr = pruebasDe(s);
            out.push({ i, ini: ini + x, fin: ini + (cola && /[.!]$/.test(o) ? y - 1 : y), toda: x === 0 && y === linea.length, orig: o.trim(), s, quien, rival: nom.filter((n) => n.rival), hecho: hecho && !viene, viene, parcial,
              pruebas: pr.size ? pr : pruebasDe(plano(subL)), rondas: rondasDe(s), genero: generoDe(s) || generoDe(plano(subL)) });
          }
          a = sig;
        }
      }
    });
    return out;
  }
  const comparte = (a, texto) => a.n.some((w) => texto.has(w));
  const incluye = (a, b) => [...a].every((x) => b.has(x));

  function pisada(v, r, orden, vieja) { // ¿el resultado r reemplaza a la frase v?
    const pal = new Set([...llano(r.orig).split(/[^\p{L}\d]+/u), ...r.quien.flatMap((q) => q.n)]);
    if (v.genero && r.genero && v.genero !== r.genero) return false;
    if (v.quien.length && !v.quien.every((q) => comparte(q, pal))) return false; // si la previa nombra a 2, tienen que estar los 2
    if (v.rival.length && !v.rival.some((q) => comparte(q, pal))) return false;
    if (v.pruebas.size && r.pruebas.size && !incluye(v.pruebas, r.pruebas)) return false;
    if (v.rondas.size && !incluye(v.rondas, r.rondas)) return false;
    if (v.pruebas.size && !r.pruebas.size && !vieja) return false;
    if (v.parcial && !v.quien.length) return orden && !v.pruebas.size && !r.pruebas.size && CIERRE.test(r.s); // "Va 2°" de un equipo y después "terminó 2°"
    const preciso = v.rival.length || v.pruebas.size || v.rondas.size;
    if (!v.quien.length && !preciso) return false;
    return orden || (!!preciso && v.quien.length > 0 && !v.parcial);
  }

  function sacar(bloques, { hoy = new Date() } = {}) {
    const F = frases(bloques || []), dia = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()), fuera = [], res = F.filter((f) => f.hecho || f.parcial);
    F.forEach((v, k) => {
      if (!v.viene && !v.parcial) return;
      const f = v.viene ? fechaDe(v.s, hoy) : null, vieja = !!f && f < dia;
      const por = res.find((r) => r !== v && (r.hecho || v.parcial) && pisada(v, r, F.indexOf(r) > k, vieja) && (!v.parcial || CIERRE.test(r.s) || PARCIAL.test(r.s)));
      if (por) fuera.push({ ...v, por: por.orig });
      else if (vieja && res.some((r) => r.hecho) && v.orig.length < 140 && !/: \S/.test(v.orig)) // las listas de quiénes compiten no se tocan
         fuera.push({ ...v, por: "la fecha ya pasó" });
    });
    if (!fuera.length) return { bloques, sacadas: [] };
    const out = bloques.map((b, i) => {
      const q = fuera.filter((f) => f.i === i); if (!q.length) return b;
      const t = b.partes.map((p) => p.t).join(""), borrar = new Uint8Array(t.length);
      for (const f of q) { let a = f.ini, z = f.fin; if (f.toda && t[z] === "\n") z++; else if (f.toda && t[a - 1] === "\n") a--; else while (/ /.test(t[z] || "")) z++; borrar.fill(1, a, z); }
      let p0 = 0; const partes = b.partes.map((p) => { const nt = [...Array(p.t.length).keys()].filter((j) => !borrar[p0 + j]).map((j) => p.t[j]).join(""); p0 += p.t.length; return { ...p, t: nt }; }).filter((p) => p.t);
      return { ...b, partes };
    }).filter((b) => b.tipo !== "texto" || (b.partes || []).map((p) => p.t).join("").trim());
    return { bloques: out, sacadas: fuera.map((f) => ({ linea: f.orig, por: f.por })) };
  }
  const api = { sacar };
  if (typeof module !== "undefined") module.exports = api; else window.Previas = api;
})();
