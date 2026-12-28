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
    filete: { y: 674, h: 6 },               // línea dorada entre la placa y el video
    logo: { x: 540, y: 677, d: 120 },       // montado sobre esa línea, igual que en Imagen
    subtitulos: { y: 1400 },                // en 1600 los tapa el nombre de la cuenta en Instagram
  },
  imagen: {
    video: { x: 0, y: 0, w: 1080, h: 925 },
    franja: { y: 925, h: 72 },
    filete: { y: 997, h: 13 },
    logo: { x: 540, y: 961, d: 120 },
    foto: { x: 0, y: 1010, w: 1080, h: 910 },
    subtitulos: { y: 780 },
  },
  vertical: {
    video: { x: 0, y: 0, w: 1080, h: 1920 },
    degradadoArriba: [[0, 0.6], [520, 0]],                                  // [y, opacidad]
    degradadoAbajo: [[800, 0], [1350, 0.9], [1920, 0.95]],
    barraArriba: { x: 60, y: 0, w: 150, h: 12 },
    etiqueta: { x: 60, y: 250, h: 63, radio: 10, tam: 48, margen: 20 },
    bajada: { x: 60, y: 335, hasta: 850, tam: 42 },                         // sin etiqueta, sube a su lugar
    logo: { x: 952, y: 315, d: 150 },
    titulo: { x: 60, hasta: 920, tam: 100, interlineado: 94, lineas: 3, fin: 1400 }, // "fin" = pie del último renglón; crece para arriba
    barra: { w: 150, h: 10, separacion: 34 },
    subtitulos: { sobreBarra: 70 },
  },
  subtitulos: { tam: 52, contorno: 10, ancho: 920, palabrasMin: 3, palabrasMax: 6, contornoColor: "#000000",
    modelo: "onnx-community/whisper-small_timestamped" }, // la IA que escucha,
  // Lo que tapa Instagram (aproximado). "tapa" = siempre; "riesgo" = si el texto del posteo es largo.
  instagram: {
    tapa: [{ x: 0, y: 0, w: 1080, h: 220 }, { x: 0, y: 1600, w: 1080, h: 320 }, { x: 920, y: 1130, w: 160, h: 470 }],
    riesgo: [{ x: 0, y: 1248, w: 920, h: 352 }],
  },
};
