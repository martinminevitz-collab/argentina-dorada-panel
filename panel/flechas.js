// Listas que no entran en el celu (menú de secciones y pestañas del perfil de atleta): flechitas a los costados
// para deslizarlas. Van adentro de la lista, fijas a cada borde, y aparecen solo si hay más para ver de ese lado.
(function () {
  const IZQ = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z"/></svg>';
  const DER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 16.6 10 18l6-6-6-6-1.4 1.4 4.6 4.6z"/></svg>';
  function armar(s) {
    if (s.dataset.flechas) return;
    s.dataset.flechas = "1";
    const a = document.createElement("button"), b = document.createElement("button");
    a.type = b.type = "button"; a.tabIndex = b.tabIndex = -1;
    a.className = "flecha-desliza flecha-desliza--izq"; b.className = "flecha-desliza flecha-desliza--der";
    a.innerHTML = IZQ; b.innerHTML = DER;
    a.setAttribute("aria-label", "Ver más a la izquierda"); b.setAttribute("aria-label", "Ver más a la derecha");
    s.prepend(a); s.append(b);
    const ver = () => {
      const sobra = s.scrollWidth - s.clientWidth, horizontal = getComputedStyle(s).flexDirection !== "column";
      a.hidden = !(horizontal && sobra > 2 && s.scrollLeft > 2);
      b.hidden = !(horizontal && sobra > 2 && s.scrollLeft < sobra - 2);
    };
    a.onclick = () => s.scrollBy({ left: -s.clientWidth * 0.7, behavior: "smooth" });
    b.onclick = () => s.scrollBy({ left: s.clientWidth * 0.7, behavior: "smooth" });
    s.addEventListener("scroll", ver, { passive: true });
    addEventListener("resize", ver);
    if (window.ResizeObserver) new ResizeObserver(ver).observe(s);
    ver();
  }
  const buscar = () => document.querySelectorAll(".pestanas, .w-partes").forEach(armar);
  buscar();
  // las pestañas del perfil aparecen al abrir un atleta
  new MutationObserver(buscar).observe(document.getElementById("lista") || document.body, { childList: true, subtree: true });
})();
