// Doc → detalle de un Resultado de la web.
// La página Resultados espera <h3> para agrupar y un <p> por renglón: "puesto | prueba, partido o deportista | marca o aclaración".
// Regla: si una línea no se puede separar con seguridad va entera, sin barras. Nunca se inventa ni se completa nada.
(() => {
  const norm = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const lindo = (t) => (typeof tituloLindo === "function" ? tituloLindo(t) : t);
  const pasado = (t) => (typeof aPasado === "function" ? aPasado(t) : t);
  const Cap = (t) => t && t[0].toUpperCase() + t.slice(1);
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // ---------- limpieza ----------
  // sin @cuentas, links ni emojis; "CAMPEONA DE AMERICA" → "campeona de America"
  function limpiar(t) {
    return String(t || "").replace(/\s*\(\s*(@|https?:)[^()]*\)/g, "").replace(/https?:\/\/\S+/g, "").replace(/(^|\s)@[\w.]+/g, "$1")
      .replace(/\s*\([^()]*\bdel video\b[^()]*\)|\s*\([^()]*última pelea del video\)/gi, "").replace(/\p{Extended_Pictographic}\uFE0F?/gu, "")
      .replace(/\p{Lu}{2,}(\s+\p{Lu}+(?!\p{Ll}))*/gu, (m) => m.split(/(\s+)/).map((w, i, todo) => /^((BI|TRI|TETRA|PENTA|SUB)?CAMPE|DORADA|PLATEADA|BRONCE|PUESTO|CLASIFIC|SUDAMERICAN|PANAMERICAN|MUNDO$|INVICT|FINAL$|SEMI|CUARTOS|OCTAVOS)/.test(w) ? w.toLowerCase()
        : todo.length < 3 ? w : /^(DE|LA|EL|EN|DEL|A|AL|Y|LOS|LAS)$/.test(w) ? w.toLowerCase() : lindo(w)).join("").replace(/\blos (?=Ángeles)/, "Los "))
      .replace(/(\d)(Avos|Tos|Vos)\b/g, (x, a, c) => a + c.toLowerCase()).replace(/(?<=\p{Ll}-)\p{Lu}{4,}/gu, lindo)
      .replace(/\|/g, "/").replace(/\s*\(\s*\)/g, "").replace(/\s+([.,;:])/g, "$1").replace(/^[•·]\s*|^[-–]\s*(?=\D)/, "").replace(/\s+/g, " ").trim().replace(/[.,;]$/, "");
  }
  const crudo = (b) => (b.partes || []).map((p) => p.href ? "" : p.t).join("").replace(/\s+/g, " ").trim();

  // lo que no va a la web: horarios, transmisión, equipo confirmado, previas y notas internas
  const HORARIO = /\ba las? \d{1,2}([:.]\d{2})?\s*(hs|h|horas)?\b|\bdesde las \d|\d{1,2}([:.]\d{2})?\s?hs\b|\bhora argentina\b/;
  const LOGRO = /\b(gano|ganaron|perdio|perdieron|empat\w+|vencio|derroto|supero|fue|fueron|termin\w+|logr\w+|consagr\w+|medalla|record|campeon\w*|elimin\w+)\b/;
  function sobra(t) {
    const n = norm(t);
    return !n || /\(creo\b/.test(n)
      || /^(se (compit|jug|hizo|hicier|corri|disput|nad|entreg|realiz|larg)|compit|compet|arranc|participa|debuta|jueg|jugara|estan?\b|estaban|tambien (hay|compite)|son \d+ selecciones)/.test(n)
      || /^(ref panel|transmisi|en vivo|donde ver|como ver|hora|equipo\b[^.]*:|equipo confirmado|plantel|prelista|convocad|inscript|suplentes|la concentracion|proxim|agenda|fixture)/.test(n)
      || /^(faltan?\b|etiquetar|hay fotos|fuente\b|ojo\b|confirmar|revisar|marca cercana|no (encontramos|figura|aparece)|en los resultados de|en la nota|pidio|aclaracion)/.test(n)
      || /\bno (figuran?|aparecen?) en (el|los|las)\b|\bno encontramos\b|\b(a|por|sin) confirmar\b|\bentradas\b/.test(n)
      || (HORARIO.test(n) && !LOGRO.test(n))
      || (typeof RE_PREVIA !== "undefined" && RE_PREVIA.test(t)) || (typeof RE_PROXIMO !== "undefined" && RE_PROXIMO.test(t));
  }
  const GRUPO_AFUERA = /^(plantel|prelista|convocad|inscript|equipo( argentino| confirmado)?( \(|:|$)|ternad|nominad|agenda|horario|fixture|proxim|donde ver|como ver|transmisi|info\b)/;
  const METAL_GRUPO = /^(?:medallas? (?:de )?)?(dorada|plateada|bronce)s?(?: \(\d+\))?:?$/;
  const METAL = { dorada: "Dorada", doradas: "Dorada", oro: "Dorada", plateada: "Plateada", plateadas: "Plateada", plata: "Plateada", bronce: "Bronce" };

  // ---------- separar un renglón ----------
  const PAL = String.raw`(?:\p{Lu}[\p{L}\d'’.\-]*|"[^"]+")(?:\s\([A-Z]{3}\))?`;
  const NOMBRES = String.raw`${PAL}(?:(?:\s*,\s*|\s*/\s*|\s+)(?:(?:de|del|la|las|los|y|e|da|dos|van|von|di)\s+){0,2}${PAL})*`;
  const TANTO = String.raw`\d{1,3}-\d{1,3}`;
  const SCORE = String.raw`${TANTO}(?:\s*\(\d+(?:-\d+)?\))?(?:(?:,\s*|\s+y\s+)${TANTO}(?:\s*\(\d+(?:-\d+)?\))?)*`;
  const FASE = String.raw`(?:la |las |el |los )?(?:gran )?(?:final|semifinal|semis?|4tos(?: de final)?|cuartos(?: de final)?|8vos(?: de final)?|octavos(?: de final)?|16avos(?: de final)?|debut|partido por el (?:bronce|3er puesto|\d+[°º] puesto))`;
  const SUELTAS = new Set("de del la las los el y e da dos van von di con junto a su por equipo equipos seleccion dupla posta relevo relevos cuarteto trio dobles pareja argentina argentino argentinas argentinos femenina femenino masculina masculino mixta mixto mixtos juvenil junior mayor sub".split(" "));
  const NO_SUJETO = /^(ademas|tambien|luego|despues|hoy|ayer|en|con|fue|habia|es|son|quedo|oro|plata|bronce|tras|este|esta|estaba|asi|ahi|segun|campeon|campeones|ganador|con este|no|les?)\b/;
  function esSujeto(s) {
    s = s.trim();
    if (!s || s.length > 140 || !/^["\p{Lu}]/u.test(s) || NO_SUJETO.test(norm(s))) return false;
    return s.replace(/\([^)]*\)|"[^"]*"/g, " ").split(/[\s,/]+/).filter(Boolean).every((w) => /^\p{Lu}/u.test(w) || SUELTAS.has(norm(w)) || /^\d+s?$/.test(w));
  }
  // corta en oraciones sin partir "vs.", "J." ni números
  const oraciones = (t) => t.split(/(?<!\b(?:vs|dr|dra|st|sr|ej|aprox|\p{Lu}))\.\s+(?=["¡¿]?\p{Lu})/iu).map((x) => x.trim().replace(/\.$/, "")).filter(Boolean);
  function resto(r) {
    r = r.trim().replace(/^[,;:–-]\s*/, "").replace(/^y\s+/, "").trim();
    const par = r.match(/^\(((?:[^()]|\([^()]*\))*)\)\s*(.*)$/); // "(tries de Mare) y clasificó a semis" → "Tries de Mare. Clasificó a semis"
    if (par) { const cola = par[2].replace(/^[,;.]\s*/, "").replace(/^y\s+/, ""); r = Cap(par[1]) + (cola ? `. ${Cap(cola)}` : ""); }
    return Cap(r.replace(/^con (?=\d)/, "").replace(/^en (?=[\d\p{Lu}])/u, ""));
  }
  const fase = (t) => { const x = norm(t).replace(/^(la|las|el|los) (gran )?/, ""); return Cap(x.replace(/^semis?$/, "semifinal").replace(/^cuartos/, "4tos").replace(/^octavos/, "8vos")); };

  // devuelve { filas: [[puesto, que, marca]], frase } o null si no es seguro
  function separar(s, metalGrupo) {
    let m;
    if (metalGrupo) { // bajo "DORADAS": "Carlos Covani – Espada +30"
      m = s.match(/^(.+?)\s+[–—-]\s+(.+)$/);
      return m && esSujeto(m[1]) ? { filas: [[metalGrupo, m[1], m[2]]], quien: m[1], metal: metalGrupo, prueba: m[2] } : null;
    }
    let rotulo = "";
    if ((m = s.match(/^([^:.()]{2,45}): (?=\D)(.+)$/)) && !/\d-\d/.test(m[1]) && !LOGRO.test(norm(m[1]))) { rotulo = m[1] + ": "; s = m[2]; }
    // récord: "Agostina Hein (100m libre) 55.36: nuevo récord argentino…"
    if ((m = (rotulo + s).match(/^([^():]+?) \(([^()]+)\)(?: ([\d:.,]+))?: ((?:nuevo )?récord\b.*)$/i)) && esSujeto(m[1]))
      return { filas: [["Récord", `${m[1]}, ${m[2]}`, m[3] ? `${m[3]}, ${m[4]}` : Cap(m[4])]] };
    // varios puestos en fila: "A fue 20° con 615.5 y B 28° con 611.4"
    const uno = String.raw`(${NOMBRES}) (?:fue |fueron |terminó |terminaron )?(\d{1,3})\s?[°ºª] con ([\d:.,]*\d)`;
    if (new RegExp(String.raw`^${uno.replace(/\((?!\?)/g, "(?:")}(?:(?:, | y )${uno.replace(/\((?!\?)/g, "(?:")})+$`, "u").test(s))
      return { filas: [...s.matchAll(new RegExp(uno, "gu"))].map((x) => [`${x[2]}°`, rotulo + x[1], x[3]]) };

    const verbo = s.match(/^(.*?)\s*\b(?:(?:se )?(?:logr(?:ó|aron)|gan(?:ó|aron)|obtuv(?:o|ieron)|consigui(?:ó|eron)|qued(?:ó|aron)|llev(?:ó|aron)|consagr(?:ó|aron)|fue(?:ron)?|termin(?:ó|aron)|finaliz(?:ó|aron)|cerr(?:ó|aron)|ubic(?:ó|aron))|les? gan|perd(?:ió|ieron)|empat(?:ó|aron)|venci(?:ó|eron)|derrot(?:ó|aron)|super(?:ó|aron))/u);
    const quien = verbo ? verbo[1].trim() : "";
    const conQuien = Boolean(quien) && esSujeto(quien);
    const medallas = [...norm(s).matchAll(/\b(dorada|plateada|bronce)s?\b/g)].map((x) => x[1]);

    // medalla: una sola, singular y de quien se nombra
    if (conQuien && medallas.length === 1 && (m = s.match(/(?:,|\s+y)?\s*(?:con|(?:se )?(?:logr|gan|obtuv|consigu|llev|qued)\p{L}*(?: con)?|:)\s+(?:la|una|otra|su) medalla (?:de )?(dorada|plateada|bronce)\b/iu)) && !/\bpara\b|\bno\b/i.test(s.slice(0, m.index + m[0].length).slice(quien.length))) {
      const metal = METAL[norm(m[1])], antes = s.slice(quien.length, m.index).trim(), desp = s.slice(m.index + m[0].length).trim();
      if (/\b(perdi|cay|elimin|no )/.test(norm(antes)) && metal !== "Plateada" && metal !== "Bronce") return null;
      const puesto = { Dorada: 1, Plateada: 2, Bronce: 3 }[metal];
      const quita = (t) => t.replace(new RegExp(`^:?\\s*(?:fue(?:ron)?|terminó|terminaron) ${puesto}\\s?[°ºª]\\s*`), "");
      const a = quita(antes), d = quita(desp.replace(/^:\s*/, ""));
      const marca = a ? resto(a) + (d ? (/^[,;(]/.test(d) ? (d[0] === "(" ? " " : "") : ", ") + d.replace(/^y\s+/, "") : "") : resto(d);
      const pr = desp.match(/^en (?!la final|semis?\b|la clasif|total)(?:el |la |los |las )?([^,.;:()]+?)(?= con \d| tras | y |[,.;:(]|$)/);
      return { filas: [[metal, rotulo + quien, marca]], quien: rotulo + quien, metal, prueba: pr?.[1], gano: /campe/.test(norm(s)), saca: puesto };
    }
    // el equipo gana la medalla en el partido: "Le ganó 2-0 a Brasil en la final, ganó la medalla dorada…"
    const enPartido = medallas.length === 1 && /(?:con|logr\p{L}*|gan\p{L}*|obtuv\p{L}*|qued\p{L}* con|:) (?:la |una )?medalla (?:de )?(?:dorada|plateada|bronce)\b/iu.test(s) ? METAL[medallas[0]] : "";
    if (medallas.length && !enPartido) return null; // dos medallas, "ganaron varias medallas…": entera

    // partidos
    const EQUIPO = /^(argentina|(los|las|la) (pum|leon|gladiador|seleccion|albiceleste|murcielag)[\p{L} \d]*)$/u; // "Final vs. Sudáfrica": el equipo argentino se sobreentiende
    const cruce = (q, f, r) => (q = EQUIPO.test(norm(q)) ? "" : q, `${f ? fase(f) + (q ? ": " : " ") : ""}${rotulo}${q ? q + " " : ""}vs. ${r}`);
    const fin = String.raw`(?=$|\s*[,;(:]|\s+(?:y|en|por|con|tras|el|la|para)\b)`;
    const armar = (gano, q, f, puntos, r, cola) => {
      if (new RegExp(TANTO).test(cola.replace(/\([^()]*\)/g, ""))) return null; // dos partidos en una línea
      const f2 = cola.match(new RegExp(String.raw`^\s*en (${FASE})\b`)); if (f2 && !f) { f = f2[1]; cola = cola.slice(f2[0].length); }
      if (enPartido) { const c = resto(cola); return gano === null ? null : { filas: [[enPartido, cruce(q, f, r), `${gano ? "Ganó" : "Perdió"} ${puntos}${c ? `. ${c}` : ""}`]] }; }
      const simple = puntos && /^\d+-\d+$/.test(puntos), c = resto(cola);
      if (gano === null) return simple ? { filas: [[puntos, cruce(q, f, r), c]] } : null;
      if (simple) return { filas: [[gano ? puntos : puntos.split("-").reverse().join("-"), cruce(q, f, r), gano ? c : c ? `Derrota. ${c}` : "Derrota"]] };
      return { filas: [[gano ? "Ganó" : "Perdió", cruce(q, f, r), [puntos, c].filter(Boolean).join(c[0] === "(" ? " " : ". ")]] };
    };
    const pre = String.raw`^(?:(?:[Ee]n (?<f0>${FASE}),? )?(?:(?<q>.+?) )?`;
    const partidos = [
      [true, String.raw`[Ll]es? gan(?:ó|aron) (?:(?:en )?(?<f>${FASE}) )?(?:por )?(?<p>${SCORE}) a (?<r>${NOMBRES})`],
      [true, String.raw`[Ll]es? gan(?:ó|aron) (?:(?:en )?(?<f>${FASE}) )?a (?<r>${NOMBRES}) por (?<p>${SCORE})`],
      [true, String.raw`(?:[Vv]enci(?:ó|eron)|[Dd]errot(?:ó|aron)|[Ss]uper(?:ó|aron)) (?<p>${SCORE}) a (?<r>${NOMBRES})`],
      [false, String.raw`[Pp]erd(?:ió|ieron) (?:(?:en )?(?<f>${FASE}) )?(?:por )?(?<p>${SCORE}) (?:vs\.?|con|ante|contra) (?<r>${NOMBRES})`],
      [false, String.raw`[Pp]erd(?:ió|ieron) (?:(?:en )?(?<f>${FASE}) )?(?:vs\.?|con|ante|contra) (?<r>${NOMBRES}) por (?<p>${SCORE})`],
      [null, String.raw`[Ee]mpat(?:ó|aron) (?<p>${SCORE}) (?:vs\.?|con|ante|contra) (?<r>${NOMBRES})`],
    ];
    for (const [gano, re] of partidos) {
      const x = s.match(new RegExp(pre + ")" + re + fin, "u")); if (!x) continue;
      const g = x.groups; if (g.q && !esSujeto(g.q)) return null;
      return armar(gano, g.q || "", g.f0 || g.f, g.p, g.r, s.slice(x[0].length));
    }

    if (enPartido) return null;
    // puesto: "Fulano fue 4° con 3:56.47, nuevo récord"
    if (conQuien && (m = s.slice(quien.length).match(/^\s*(?:fue(?:ron)?|termin(?:ó|aron)|finaliz(?:ó|aron)|qued(?:ó|aron)|cerr(?:ó|aron)|se ubic(?:ó|aron))(?: (?:en )?(?:el|la))? (\d{1,3})\s?[°ºª](?: puesto)?(?=$|[\s,;:(.])(.*)$/u))) {
      const cola = m[2].replace(/\([^()]*\)/g, "");
      if (/\p{Lu}\p{L}+\s\p{Lu}\p{L}+[^,;]*\s\d{1,3}\s?[°ºª]/u.test(cola)) return null; // otro atleta en la misma línea
      return { filas: [[`${m[1]}°`, rotulo + quien, resto(m[2])]], quien: rotulo + quien };
    }
    // título sin medalla: "Fulana se consagró campeona del Tour" (el puesto es 1° / 2°)
    if (conQuien && (m = s.slice(quien.length).match(/^\s*(?:se consagr(?:ó|aron)|fue(?:ron)?|se coron(?:ó|aron)|sali(?:ó|eron)) ((sub)?campe(?:ón|ona|ones|onas)\b.*)$/iu)) && !/\bsub ?campe/i.test(m[1].slice(4)))
      return new RegExp(String.raw`\by ${NOMBRES} en (femenin|masculin)`, "u").test(m[1]) ? null : { filas: [[m[2] ? "2°" : "1°", rotulo + quien, Cap(m[1])]], quien: rotulo + quien, gano: true };
    return null;
  }
  // control: todo número y todo nombre de la línea tiene que estar en lo que sale (si no, va entera)
  function completo(orig, sale, saca) {
    const nums = (t) => t.match(/\d+/g) || [], noms = (t) => (t.match(/\p{Lu}[\p{L}'’]{2,}/gu) || []).map(norm);
    const hayN = nums(sale), hayT = norm(sale);
    const eq = "argentina pumas pumitas leones leonas gladiadores seleccion murcielagos murcielagas los las la albiceleste".split(" ");
    return nums(orig.replace(/\b7s\b/g, "")).every((n) => hayN.includes(n) || Number(n) === saca) && noms(orig).every((n) => hayT.includes(n) || eq.includes(n) || /^(les?|en|perdio|gano|vencio|derroto|supero|empato|perdieron|empataron)$/.test(n));
  }

  // ---------- armar ----------
  const titulo = (t) => { t = limpiar(t).replace(/,?\s+(a|desde|no antes de) las? \d{1,2}([:.]\d{2})?\s*(hs?|horas)?\b.*$/i, "").replace(/:$/, "").replace(/\bvs\b\.?/g, "vs."); return /^\p{Lu}{2,5}( \d+)?$/u.test(t) || /^\p{Ll}\p{Lu}/u.test(t) ? t : Cap(lindo(t)); }; // "ILCA 6", "eFootball" quedan igual
  function armar(e) {
    const grupos = [{ t: "", filas: [] }]; // el primero (sin título) junta lo que no es de ningún grupo
    let g = grupos[0], metal = "", afuera = false, lista = false;
    for (const b of e.bloques || []) {
      if (b.tipo === "espacio") { g = grupos[0]; metal = ""; afuera = lista = false; continue; }
      if (b.tipo === "sub") {
        const t = crudo(b), n = norm(limpiar(t)); lista = false;
        if (!n) continue;
        const suelto = norm(t).startsWith("olimpia de oro:");
        if (suelto) { grupos[0].filas.push({ p: limpiar(t), o: t, g: grupos[0] }); g = grupos[0]; continue; }
        afuera = GRUPO_AFUERA.test(n) || /\(creo\b/i.test(t);
        metal = METAL[n.match(METAL_GRUPO)?.[1]] || "";
        g = { t: titulo(t), filas: [] }; if (!afuera) grupos.push(g);
        continue;
      }
      if (b.tipo !== "texto") { lista = /\b(convocad|equipo|plantel|prelista|inscript|seleccion\))/.test(norm((b.partes || []).filter((p) => !p.href).map((p) => p.t).join(""))) ? "nombres" : false; continue; }
      if (afuera || lista === true) continue;
      if (lista === "nombres" && !LOGRO.test(norm(crudo(b)))) continue; // los nombres que siguen a un link "(Convocados)"
      const t = pasado(crudo(b));
      if (sobra(t)) { lista = /:$/.test(t.trim()); continue; } // "Equipo confirmado:" → tampoco los nombres que siguen
      const limpia = limpiar(t); if (!limpia || !/\p{L}{2}/u.test(limpia)) continue;
      const [primera, ...mas] = oraciones(limpia);
      const r = separar(primera, metal);
      if (r && r.filas.every((f) => f[0] && f[1]) && completo(primera, r.filas.flat().join(" "), r.saca)) {
        for (const f of r.filas) g.filas.push({ f: f.filter(Boolean), r, o: primera, g });
        if (mas.length) g.filas.push({ p: mas.join(". "), o: "", g });
      } else g.filas.push({ p: /^\p{Ll}\p{Lu}/u.test(limpia) ? limpia : Cap(limpia), o: primera, g });
    }
    const conAlgo = grupos.filter((x) => x.filas.length);
    const html = conAlgo.map((x) => (x.t ? `<h3>${esc(x.t)}</h3>` : "") + x.filas.map((f) => `<p>${esc(f.f ? f.f.join(" | ") : f.p)}</p>`).join("")).join("\n");
    return { html, principal: principal(conAlgo.flatMap((x) => x.filas)), filas: conAlgo.flatMap((x) => x.filas).filter((f) => f.f).length, enteras: conAlgo.flatMap((x) => x.filas).filter((f) => f.p).length };
  }

  // ---------- "Lo principal": título o medalla, después clasificación, récord, puesto, instancia y al final un partido ----------
  function puntos(l) {
    const t = norm(l); if (!t) return 0;
    if (/^olimpia de oro:/.test(t)) return 1000;
    if (/\b(vigente|defensor)\b/.test(t) || /^campeon\w*( por equipos)?: (?!argentin)/.test(t) || /^(brasil|francia|espana|estados unidos|paraguay|uruguay|chile|mexico|italia|australia|alemania|japon|china|colombia|peru|gran bretana|canada|portugal|sudafrica)\b/.test(t)) return 0; // de otro país
    const baja = /\b(perdi|cayo|cayeron|elimin|no pudo|no pudieron|no larg)/.test(t);
    if (/\bsub ?campeon/.test(t) || /\bperdi\w* (en )?la final\b/.test(t) || /\bmedallas? (de plata|platead)/.test(t)) return 850;
    if (/\b(consagr\w*|sali\w*|fue|fueron|es|son|quedo|quedaron|se corono|se coronaron)\s+(\w+\s+){0,2}(bi|tri|tetra|penta)?campeon/.test(t) || (!baja && /\bgan\w* (el|la|su|sus) (\w+ )?(titulo|torneo|medalla|oro|final)\b/.test(t)) || /\bmedallas? (de oro|dorad)/.test(t)) return 900 + (/argentina/.test(t) ? 10 : 0);
    if (/\bmedallas? (de )?bronce/.test(t) || (/\b(podio|tercer puesto)\b/.test(t) && !/(fuera|puertas|cerca|\d) del podio|sin podio/.test(t))) return 800;
    if (/\bclasific(?:o|aron) (a|al|para) (\w+ ){0,3}(mundial|juegos|panamericanos|copa del mundo|olimpic\w+)/.test(t) && !/no (se )?clasific/.test(t)) return 780;
    if (/\brecord\b/.test(t) && !/record (de )?\d/.test(t)) return 700 + (/mundial/.test(t) ? 40 : /sudamericano|panamericano/.test(t) ? 30 : /absoluto/.test(t) ? 20 : 0);
    const puesto = [...t.matchAll(/\b(\d{1,3})\s?[°ºª](?!\s*(preclasificad|del grupo|en (el|su) grupo|en (la|su) (bateria|serie|eliminatorias)|en (el|su) heat|del ranking|puesto del grupo))/g)].map((m) => Number(m[1])).filter(Boolean);
    const instancia = /\bfinal\b/.test(t) ? 8 : /\bsemi/.test(t) ? 7 : /\b(4tos|cuartos)\b/.test(t) ? 6 : /\b(8vos|octavos)\b/.test(t) ? 5 : /\b16avos\b/.test(t) ? 4 : 0;
    if (puesto.length && !baja) return 600 - Math.min(...puesto) / 2;
    if (instancia && !/no (pudo|pudieron)/.test(t)) return 500 + instancia;
    if (puesto.length) return 480 - Math.min(...puesto) / 4;
    if (/\b(gano|ganaron)\b/.test(t)) return 300;
    return /\b(empat|perdi|elimin)/.test(t) ? 200 : 0;
  }
  const METAL_TXT = { Dorada: "medalla dorada", Plateada: "medalla plateada", Bronce: "medalla de bronce" };
  function principal(filas) {
    let mejor = null;
    for (const f of filas) {
      const p = f.r?.metal ? { Dorada: 900, Plateada: 850, Bronce: 800 }[f.r.metal] + (f.r.gano ? 5 : 0) : puntos(f.o);
      if (p > (mejor?.p || 0)) mejor = { p, f };
    }
    if (!mejor) return "";
    const { f, p } = mejor, grupo = f.g.t.replace(/\s*\([^()]*\)/g, "").split(":")[0].trim();
    const esPrueba = grupo && !METAL_GRUPO.test(norm(grupo)) && !/^(lunes|martes|miercoles|jueves|viernes|sabado|domingo|dia\b|resultado|mas resultado|records?\b|copa|final|semi|4tos|8vos|vs\b|grupo|argentina|clasificacion|medalla)|\bvs\b|puesto/.test(norm(grupo));
    const minus = (t) => t.replace(/\b\p{Lu}\p{Ll}+(?=\s|$)/gu, (w) => w.toLowerCase());
    if (f.r?.metal && !f.r.gano && f.r.quien) {
      const prueba = f.r.prueba || (esPrueba ? minus(grupo) : "");
      return `${f.r.quien}, ${METAL_TXT[f.r.metal]}${prueba ? ` en ${prueba.trim()}` : ""}`;
    }
    if (f.f?.[0] === "Récord") return `${f.f[1]}: ${f.f[2].replace(/\s*\([^()]*\)/g, "")}`;
    let txt = f.o.replace(/\s*\((?=[^()]{12,}\))[^()]*\)/g, "").replace(/\s+/g, " ").trim(); // sin los paréntesis largos (goleadores, marca anterior)
    if (esPrueba && p < 700 && !norm(txt).includes(norm(grupo))) txt = `${grupo}: ${Cap(txt)}`;
    return txt;
  }

  // "MUNDIAL DE PILETA CORTA EN BEIJING, CHINA" → "Mundial de Pileta Corta, Beijing"
  function corto(evento) {
    const t = lindo(String(evento || "").replace(/\s*\((fechas?|a confirmar)[^()]*\)/gi, "").trim()).replace(/^Campeonato (Mundial|Sudamericano|Panamericano|Argentino|Europeo)\b/, "$1");
    const m = t.match(/^(.+)\sen\s+(?:(?:el|la|los|las)\s+(?=\p{Ll}))?([^,()]+)(?:,[^()]*)?(\s*\([^()]*\))?$/u);
    return m ? `${m[1].replace(/,$/, "")}, ${m[2].trim()}${m[3] || ""}` : t;
  }
  window.DetalleWeb = { armar, corto, limpiar, crudo };
})();
