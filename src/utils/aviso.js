// Aviso corto abajo de la pantalla, en lugar de alert().
// avisar("Día guardado") o avisar("No se pudo guardar...", "error"). Lo muestra <Aviso />.
export function avisar(texto, tipo = "ok") {
  window.dispatchEvent(new CustomEvent("aviso", { detail: { texto, tipo, id: Date.now() } }));
}
