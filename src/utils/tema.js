// Tema (claro/oscuro) y paleta de colores.
// - Dentro del POS (iframe o con ?theme=), el POS decide y no se guarda nada.
// - Abierta directo, la elección se guarda en este dispositivo.

export const PALETAS = [
  { id: "actual", nombre: "Ámbar", muestras: ["#f59e0b", "#1e293b", "#f59e0b"] },
  { id: "tostado", nombre: "Naranja tostado", muestras: ["#c2410c", "#292524", "#fb923c"] },
  { id: "esmeralda", nombre: "Verde caja", muestras: ["#047857", "#15211d", "#34d399"] },
  { id: "tinta", nombre: "Azul tinta", muestras: ["#1d4ed8", "#141c30", "#7aa2ff"] },
  { id: "ciruela", nombre: "Ciruela", muestras: ["#8a2c63", "#22151e", "#e48ac0"] },
];

const params = () => new URLSearchParams(window.location.search);

export function dentroDelPos() {
  let enIframe = false;
  try {
    enIframe = window.self !== window.top;
  } catch {
    enIframe = true;
  }
  return enIframe || params().has("theme") || params().has("paleta");
}

function leer(clave) {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function guardar(clave, valor) {
  if (dentroDelPos()) return;
  try {
    localStorage.setItem(clave, valor);
  } catch {
    /* sin almacenamiento: dura hasta recargar */
  }
}

/** true = oscuro. Orden: lo que manda el POS, lo guardado, el modo del sistema. */
export function temaInicial() {
  const t = params().get("theme");
  if (t === "dark") return true;
  if (t === "light") return false;
  if (!dentroDelPos()) {
    const guardado = leer("dark");
    if (guardado === "true") return true;
    if (guardado === "false") return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** ¿El usuario eligió el tema a mano? Si no, se sigue el modo del sistema. */
export function temaElegido() {
  return dentroDelPos() || leer("dark") !== null;
}

export function guardarTema(oscuro) {
  guardar("dark", oscuro ? "true" : "false");
}

export function paletaActual() {
  return document.documentElement.dataset.paleta || "actual";
}

export function aplicarPaleta(id, { recordar = false } = {}) {
  if (!PALETAS.some((p) => p.id === id)) return;
  document.documentElement.dataset.paleta = id;
  if (recordar) guardar("paleta", id);
}
