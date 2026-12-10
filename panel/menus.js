// Menú de la izquierda (diseño 2026): grupos "Redes" y "Web" con las mismas pestañas [data-tab] que maneja app.js.
// Las de la Web comparten data-tab="web": acá se marca solo la sección elegida (data-web) y se pone el título de la pantalla.
(function () {
  const nav = document.querySelector(".pestanas");
  const titulo = document.getElementById("titulo-pantalla");
  const nombre = (b) => [...b.childNodes].filter((n) => !(n.classList && (n.classList.contains("n") || n.classList.contains("vivo")))).map((n) => n.textContent).join("").trim();

  let ultimo = null;
  function marcar() {
    nav.querySelectorAll("[data-web]").forEach((b) => b.classList.toggle("activa", b.classList.contains("activa") && b.dataset.web === window.Web?.actual()));
    const activo = nav.querySelector("button.activa");
    if (titulo && activo) {
      const t = nombre(activo);
      if (titulo.textContent !== t) titulo.textContent = t;
      document.title = t + " · Panel AD";
    }
    // celu: el menú es una fila que se desliza; la sección elegida queda a la vista
    if (activo && activo !== ultimo && getComputedStyle(nav).flexDirection !== "column") {
      nav.scrollTo({ left: nav.scrollLeft + activo.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - activo.offsetWidth) / 2, behavior: "smooth" });
    }
    ultimo = activo;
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
