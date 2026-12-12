import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { IconoCerrar } from "../Iconos";

/**
 * Hoja de formulario: pantalla completa en el celular, ventana centrada en la compu.
 * El pie (totales y botón de guardar) queda siempre a la vista, abajo.
 */
export default function Hoja({ titulo, subtitulo, onCerrar, pie, children }) {
  const ref = useRef(null);
  // onCerrar cambia en cada render del padre: se guarda aparte para no volver a
  // enfocar la hoja (y sacarle el foco al campo que se está escribiendo)
  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;

  useEffect(() => {
    const alTeclear = (e) => {
      if (e.key === "Escape") cerrarRef.current();
    };
    document.addEventListener("keydown", alTeclear);
    ref.current?.focus();
    return () => document.removeEventListener("keydown", alTeclear);
  }, []);

  return createPortal(
    <div className="hoja-fondo">
      <div className="hoja" role="dialog" aria-modal="true" aria-labelledby="hoja-titulo" tabIndex={-1} ref={ref}>
        <header className="hoja-cabecera">
          <div>
            <h2 id="hoja-titulo">{titulo}</h2>
            {subtitulo && <p>{subtitulo}</p>}
          </div>
          <button type="button" className="btn-cerrar" onClick={onCerrar} aria-label="Cerrar sin guardar">
            <IconoCerrar />
          </button>
        </header>
        <div className="hoja-cuerpo">{children}</div>
        <footer className="hoja-pie">{pie}</footer>
      </div>
    </div>,
    document.body
  );
}
