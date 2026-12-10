// Menú de la izquierda (diseño 2026): grupos "Redes" y "Web" con las mismas pestañas [data-tab] que maneja app.js.
// Las de la Web comparten data-tab="web": acá se marca solo la sección elegida (data-web) y se pone el título de la pantalla.
(function () {
  const nav = document.querySelector(".pestanas");
  const titulo = document.getElementById("titulo-pantalla");
  const nombre = (b) => [...b.childNodes].filter((n) => !(n.classList && (n.classList.contains("n") || n.classList.contains("vivo")))).map((n) => n.textContent).join("").trim();

  let ultimo = null;
  function marcar() {
    nav.querySelectorAll("[data-web]").forEach((b) => b.classList.toggle("activa", b.classList.contains("activa") && b.dataset.web === window.Web?.actual()));
    const activo = nav.querySelector("button.activa[data-tab]");
    if (titulo && activo) {
      const t = nombre(activo);
      if (titulo.textContent !== t) titulo.textContent = t;
      document.title = t + " · Panel AD";
    }
    // celu: el menú es una fila que se desliza; la sección elegida queda a la vista
    if (activo && activo !== ultimo && getComputedStyle(nav).flexDirection !== "column" && nav.scrollWidth > nav.clientWidth + 4) {
      nav.scrollTo({ left: nav.scrollLeft + activo.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - activo.offsetWidth) / 2, behavior: "smooth" });
    }
    ultimo = activo;
    actualGrupos(activo);
  }

  // Celu: dos botones desplegables, "Redes" y "Web", en vez de una fila larguísima de pestañas.
  let grupo = "";
  for (const el of [...nav.children]) {
    if (el.classList.contains("lateral__grupo")) grupo = el.textContent.trim().toLowerCase();
    else if (grupo && el.matches("button[data-tab], .lateral__sub")) el.dataset.grupo = grupo;
  }
  const grupos = document.createElement("div");
  grupos.className = "grupos-movil";
  grupos.innerHTML = ["redes", "web"].map((g) => `<button type="button" class="grupo-btn" data-abre="${g}" aria-expanded="false">${g === "web" ? "Web" : "Redes"}<span class="grupo-actual"></span><span class="grupo-flecha" aria-hidden="true">▾</span></button>`).join("");
  nav.prepend(grupos);
  function abrir(g) {
    if (g) nav.dataset.abierto = g; else delete nav.dataset.abierto;
    grupos.querySelectorAll(".grupo-btn").forEach((b) => b.setAttribute("aria-expanded", String(b.dataset.abre === g)));
  }
  grupos.addEventListener("click", (ev) => { const b = ev.target.closest(".grupo-btn"); if (b) abrir(nav.dataset.abierto === b.dataset.abre ? "" : b.dataset.abre); });
  nav.addEventListener("click", (ev) => { if (ev.target.closest("button[data-tab]")) abrir(""); });
  document.addEventListener("click", (ev) => { if (nav.dataset.abierto && !nav.contains(ev.target)) abrir(""); });
  function actualGrupos(activo) {
    grupos.querySelectorAll(".grupo-btn").forEach((b) => {
      const es = activo?.dataset.grupo === b.dataset.abre;
      b.classList.toggle("elegido", es);
      const t = es ? nombre(activo) : "", span = b.querySelector(".grupo-actual");
      if (span.textContent !== t) span.textContent = t; // sin esto el observador se llama a sí mismo sin fin
    });
  }

  // Elegir una sección de la Web: avisarle a web.js antes de que app.js dibuje.
  nav.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-web]");
    if (b) window.Web?.irA(b.dataset.web);
    if (ev.target.closest("button[data-tab]")) setTimeout(marcar, 0);
  }, true);

  // Cada vez que el panel redibuja las pestañas (clases "activa"), se actualizan la marca y el título.
  new MutationObserver(marcar).observe(nav, { subtree: true, attributes: true, attributeFilter: ["class"], childList: true });
  marcar();
})();
