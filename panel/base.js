// Base compartida (Supabase): login por mail y "Publicado" sincronizado entre todos.
// Si config.js no tiene los datos, no hace nada y el panel sigue guardando en el dispositivo.
(function () {
  const cfg = window.AD_CONFIG || {};
  const $ = (s) => document.querySelector(s);
  let cliente = null, sesion = null, miembro = false, canal = null;

  const Base = {
    configurada: () => Boolean(cfg.supabaseUrl && cfg.supabaseKey && window.supabase),
    activa: () => Boolean(cliente && sesion && miembro),
    mail: () => sesion?.user?.email || null,

    async iniciar() {
      const caja = $("#cuenta");
      if (!Base.configurada()) { caja.hidden = true; return; }
      caja.hidden = false;
      cliente = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
      $("#form-entrar").onsubmit = entrar;
      $("#form-codigo").onsubmit = confirmarCodigo;
      $("#otro-mail").onclick = () => { $("#form-codigo").hidden = true; $("#form-entrar").hidden = false; $("#cuenta-msj").textContent = ""; };
      $("#salir").onclick = async () => { await cliente.auth.signOut(); };
      cliente.auth.onAuthStateChange((_ev, s) => { sesion = s; refrescar(); });
      const { data } = await cliente.auth.getSession();
      sesion = data.session; refrescar();
    },

    async marcar(e) {
      const { error } = await cliente.from("publicados").upsert({
        evento_id: e.id, version: e.version, titulo: e.titulo, marcado_por: Base.mail(), marcado_en: new Date().toISOString(),
      });
      if (error) throw error;
    },
    async desmarcar(e) {
      const { error } = await cliente.from("publicados").delete().eq("evento_id", e.id);
      if (error) throw error;
    },

    // publicaciones programadas (📅 Programar en IG / pestaña 📅 Programados; tabla programados + carpeta programados)
    urlProgramado: (ruta) => `${cfg.supabaseUrl}/storage/v1/object/public/programados/${ruta}`,
    async subirProgramado(ruta, archivo) {
      const { error } = await cliente.storage.from("programados").upload(ruta, archivo, { contentType: archivo.type, upsert: false });
      if (error) throw error;
    },
    async programar(fila) { const { error } = await cliente.from("programados").insert(fila); if (error) throw error; },
    // "Publicar ahora": despierta al bot Publicador al toque (función publicar_ya en Supabase). Devuelve false si falta el SQL.
    async publicarYa() { const { error } = await cliente.rpc("publicar_ya"); if (error) { console.warn(error); return false; } return true; },
    async programados() {
      const { data, error } = await cliente.from("programados").select("*").order("cuando", { ascending: false }).limit(80);
      if (error) throw error; return data;
    },
    async cambiarProgramado(id, d) {
      const { error } = await cliente.from("programados").update({ ...d, actualizado_en: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    async borrarArchivosProgramado(fila) {
      const rutas = (fila.archivos || []).map((a) => a.ruta);
      if (rutas.length) await cliente.storage.from("programados").remove(rutas);
    },
    async borrarProgramado(fila) {
      await Base.borrarArchivosProgramado(fila).catch(() => {});
      const { error } = await cliente.from("programados").delete().eq("id", fila.id);
      if (error) throw error;
    },

    // eventos cargados a mano desde el panel ("+ Crear evento")
    async crearManual(datos) {
      const { error } = await cliente.from("eventos_manuales").insert(datos);
      if (error) throw error;
      await traerManuales();
    },
    // datos agregados a un evento ("+ Agregar dato")
    async agregarDato(datos) {
      const { error } = await cliente.from("eventos_agregados").insert(datos);
      if (error) throw error;
      await traerAgregados();
    },
    async borrarDato(id) {
      const { error } = await cliente.from("eventos_agregados").delete().eq("id", id);
      if (error) throw error;
      await traerAgregados();
    },
    // gráficas a medio hacer, compartidas por el equipo hasta tocar "Publicado" (tabla graficas_equipo)
    async graficas() { const { data, error } = await cliente.from("graficas_equipo").select("evento_id, version, guardado_por, actualizado_en"); if (error) { console.warn(error); return null; } return data; },
    async traerGrafica(id) { const { data, error } = await cliente.from("graficas_equipo").select("*").eq("evento_id", id).maybeSingle(); if (error) throw error; return data; },
    // antes = versión que tenía quien guarda (null: es nueva). Devuelve false si mientras tanto la cambió otro o ya no está.
    async guardarGrafica(id, fila, antes) {
      const d = { ...fila, guardado_por: Base.mail(), actualizado_en: new Date().toISOString() };
      if (!antes) { const { error } = await cliente.from("graficas_equipo").insert({ evento_id: id, ...d }); if (error?.code === "23505") return false; if (error) throw error; return true; }
      const { data, error } = await cliente.from("graficas_equipo").update(d).eq("evento_id", id).eq("version", antes).select("evento_id"); if (error) throw error; return data.length > 0;
    },
    async borrarGraficas(ids) { const { error } = await cliente.from("graficas_equipo").delete().in("evento_id", ids); if (error) throw error; },
    nombreDe: (mail) => (window.__miembros || []).find((x) => (x.email || "").toLowerCase() === (mail || "").toLowerCase())?.nombre || (mail || "").split("@")[0],
    // ideas de investigaciones (Web → Investigaciones → 💡 Ideas; tabla ideas_investigacion, solo el equipo)
    async ideas() { const { data, error } = await cliente.from("ideas_investigacion").select("*").order("actualizado_en", { ascending: false }); if (error) throw error; return data; },
    async crearIdea(d) { const { error } = await cliente.from("ideas_investigacion").insert(d); if (error) throw error; },
    async cambiarIdea(id, d) { const { error } = await cliente.from("ideas_investigacion").update({ ...d, actualizado_en: new Date().toISOString() }).eq("id", id); if (error) throw error; },
    async borrarIdea(id) { const { error } = await cliente.from("ideas_investigacion").delete().eq("id", id); if (error) throw error; },
    // acreditaciones (pestaña Bs. As.)
    async crearAcred(datos) {
      const { error } = await cliente.from("acreditaciones").insert(datos);
      if (error) throw error;
      await traerAcreditaciones();
    },
    async cambiarAcred(id, cambios) {
      const { error } = await cliente.from("acreditaciones").update({ ...cambios, actualizado_en: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
      await traerAcreditaciones();
    },
    async borrarAcred(id) {
      const { error } = await cliente.from("acreditaciones").delete().eq("id", id);
      if (error) throw error;
      await traerAcreditaciones();
    },
    async guardarContacto(evento_id, evento_titulo, contacto) {
      const { error } = await cliente.from("acreditacion_contactos").upsert({ evento_id, evento_titulo, contacto, cargado_por: Base.mail(), cargado_en: new Date().toISOString() });
      if (error) throw error;
      await traerContactos();
    },
    async borrarContacto(evento_id) {
      const { error } = await cliente.from("acreditacion_contactos").delete().eq("evento_id", evento_id);
      if (error) throw error;
      await traerContactos();
    },
    nombre: () => {
      const m = (window.__miembros || []).find((x) => (x.email || "").toLowerCase() === (Base.mail() || "").toLowerCase());
      return m?.nombre || (Base.mail() || "").split("@")[0];
    },
    async borrarManual(id) {
      const { error } = await cliente.from("eventos_manuales").delete().eq("id", id);
      if (error) throw error;
      await traerManuales();
    },
  };

  async function entrar(ev) {
    ev.preventDefault();
    const mail = $("#mail").value.trim();
    if (!mail) return;
    $("#form-entrar button").disabled = true;
    const { error } = await cliente.auth.signInWithOtp({
      email: mail, options: { emailRedirectTo: location.origin + location.pathname },
    });
    $("#form-entrar button").disabled = false;
    if (error) { $("#cuenta-msj").textContent = /rate|seconds/i.test(error.message || "") ? "Esperá un minuto antes de pedir otro mail." : "No se pudo mandar el mail. Probá en un rato."; return; }
    // con el código no hace falta abrir el link: sirve también en la app instalada en el celu
    $("#form-entrar").hidden = true; $("#form-codigo").hidden = false; $("#codigo").value = ""; $("#codigo").focus();
    $("#cuenta-msj").textContent = "Te mandamos un mail a " + mail + " (mirá también en spam).";
  }

  async function confirmarCodigo(ev) {
    ev.preventDefault();
    const token = $("#codigo").value.replace(/\D/g, "");
    if (token.length < 6) return;
    $("#form-codigo button").disabled = true;
    const { error } = await cliente.auth.verifyOtp({ email: $("#mail").value.trim(), token, type: "email" });
    $("#form-codigo button").disabled = false;
    if (error) { $("#cuenta-msj").textContent = "Código incorrecto o vencido. Pedí uno nuevo con \"Usar otro mail\"."; return; }
    $("#form-codigo").hidden = true; $("#form-entrar").hidden = false; $("#cuenta-msj").textContent = "";
  }

  async function refrescar() {
    miembro = false;
    if (canal) { cliente.removeChannel(canal); canal = null; }
    if (!sesion) { mostrar("fuera"); window.alCambiarPublicados?.(null); window.alCambiarManuales?.(null); window.alCambiarAgregados?.(null); window.alCambiarAcred?.(null); return; }
    const { data, error } = await cliente.from("miembros").select("email").limit(1);
    miembro = !error && data.length > 0;
    if (!miembro) { mostrar("sin-permiso"); window.alCambiarPublicados?.(null); window.alCambiarManuales?.(null); window.alCambiarAgregados?.(null); window.alCambiarAcred?.(null); return; }
    mostrar("dentro"); window.alEntrar?.();
    const m = await cliente.from("miembros").select("email, nombre");
    window.__miembros = m.data || [];
    await Promise.all([traerPublicados(), traerManuales(), traerAgregados(), traerAcreditaciones(), traerContactos()]);
    canal = cliente.channel("publicados")
      .on("postgres_changes", { event: "*", schema: "public", table: "publicados" }, traerPublicados)
      .on("postgres_changes", { event: "*", schema: "public", table: "eventos_manuales" }, traerManuales)
      .on("postgres_changes", { event: "*", schema: "public", table: "eventos_agregados" }, traerAgregados)
      .on("postgres_changes", { event: "*", schema: "public", table: "acreditaciones" }, traerAcreditaciones)
      .on("postgres_changes", { event: "*", schema: "public", table: "acreditacion_contactos" }, traerContactos)
      .subscribe();
  }

  async function traerPublicados() {
    const { data, error } = await cliente.from("publicados").select("evento_id, version, marcado_por, marcado_en");
    if (error) return;
    const mapa = {};
    for (const f of data) mapa[f.evento_id] = { v: f.version, por: f.marcado_por, en: f.marcado_en };
    window.alCambiarPublicados?.(mapa);
  }

  async function traerAgregados() {
    const { data, error } = await cliente.from("eventos_agregados").select("id, evento_id, evento_titulo, tipo, texto, creado_en").order("creado_en");
    if (error) return; // si la tabla todavía no existe, el panel usa la copia del bot
    window.alCambiarAgregados?.(data);
  }

  async function traerAcreditaciones() {
    const { data, error } = await cliente.from("acreditaciones").select("*").order("creado_en");
    if (error) { window.alCambiarAcred?.(false); return; } // false = la tabla todavía no existe (falta correr el SQL)
    window.alCambiarAcred?.(data);
  }

  async function traerContactos() {
    const { data, error } = await cliente.from("acreditacion_contactos").select("evento_id, contacto");
    if (error) return;
    window.alCambiarContactos?.(Object.fromEntries(data.map((f) => [f.evento_id, f.contacto])));
  }

  async function traerManuales() {
    const { data, error } = await cliente.from("eventos_manuales").select("*").order("creado_en", { ascending: false });
    if (error) return; // si la tabla todavía no existe, el panel usa la copia del bot
    window.alCambiarManuales?.(data);
  }

  function mostrar(modo) {
    $("#form-entrar").hidden = modo !== "fuera";
    $("#sesion").hidden = modo === "fuera";
    $("#cuenta-msj").textContent = "";
    if (modo === "dentro") $("#sesion-txt").innerHTML = `<span class="ok">●</span> Conectado: <b>${Base.mail()}</b><br>"Publicado" lo ven todos`;
    if (modo === "sin-permiso") $("#sesion-txt").innerHTML = `<span class="mal">●</span> ${Base.mail()} todavía no está habilitado. Pedile a Martín que lo agregue.`;
  }

  window.Base = Base;
})();
