// MEDIDAS Y COLORES DE "CREAR REEL": todo lo que se puede retocar está acá (el dibujo está en reel.js).
// Lienzo de 1080 x 1920. "x" = desde la izquierda, "y" = desde arriba, en píxeles.
window.REEL_MEDIDAS = {
  ancho: 1080, alto: 1920,
  maxSegundos: 90,            // largo máximo del reel
  bitrate: 8e6,               // calidad del video (8 Mbps)
  colores: { azul: "#0C1A2C", dorado: "#D4AE5C", blanco: "#FFFFFF" },
  placa: {
    video: { x: 0, y: 680, w: 1080, h: 1240 },
    placa: { y: 0, h: 680, rombo: 62, tramaOpacidad: 0.045 },
    linea: { x: 100, y: 290, w: 10, h: 275 },
    // el título y la descripción van juntos, centrados contra la línea dorada
    titulo: { x: 145, hasta: 1000, tam: 72, interlineado: 68, lineas: 3 },
    descripcion: { tam: 44, separacion: 32 },
    logo: { x: 960, y: 615, d: 100 },
    subtitulos: { y: 1400 },  // el pedido era 1600: ahí los tapa el nombre de la cuenta en Instagram
  },
  // Lo que tapa Instagram (aproximado). "tapa" = siempre; "riesgo" = si el texto del posteo es largo.
  instagram: {
    tapa: [{ x: 0, y: 0, w: 1080, h: 220 }, { x: 0, y: 1600, w: 1080, h: 320 }, { x: 920, y: 1130, w: 160, h: 470 }],
    riesgo: [{ x: 0, y: 1248, w: 920, h: 352 }],
  },
};
