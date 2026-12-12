import { useEffect, useRef, useState } from "react";
import { PALETAS, paletaActual, aplicarPaleta } from "../../utils/tema";
import { IconoSol, IconoLuna } from "../Iconos";
import "./ControlesTema.css";

/**
 * Botones de modo oscuro y paleta, iguales a los del POS.
 * Solo se muestran con la app abierta directo (dentro del POS manda el POS).
 */
export default function ControlesTema({ isDarkMode, onCambiarTema }) {
  const [paleta, setPaleta] = useState(paletaActual);
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);

  // Marca para que el CSS deje lugar a los botones (en celular se angosta el selector de vista)
  useEffect(() => {
    document.body.classList.add("con-controles-tema");
    return () => document.body.classList.remove("con-controles-tema");
  }, []);

  useEffect(() => {
    if (!abierto) return;
    const alClickear = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setAbierto(false);
    };
    const alTeclear = (e) => {
      if (e.key === "Escape") setAbierto(false);
    };
    document.addEventListener("mousedown", alClickear);
    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("mousedown", alClickear);
      document.removeEventListener("keydown", alTeclear);
    };
  }, [abierto]);

  const elegir = (id) => {
    aplicarPaleta(id, { recordar: true });
    setPaleta(id);
    setAbierto(false);
  };

  return (
    <div className="controles-tema">
      <button
        type="button"
        className="control-tema-btn"
        onClick={onCambiarTema}
        title={isDarkMode ? "Modo claro" : "Modo oscuro"}
        aria-label={isDarkMode ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      >
        {isDarkMode ? <IconoSol /> : <IconoLuna />}
      </button>

      <div className="paleta-selector" ref={ref}>
        <button
          type="button"
          className="control-tema-btn paleta-btn"
          title="Cambiar colores"
          aria-label="Cambiar colores"
          aria-haspopup="true"
          aria-expanded={abierto}
          onClick={() => setAbierto((a) => !a)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 3a9 9 0 0 0 0 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z" />
          </svg>
        </button>

        {abierto && (
          <div className="paleta-menu" role="radiogroup" aria-label="Paleta de colores">
            <span className="paleta-menu-titulo">Colores</span>
            {PALETAS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={paleta === p.id}
                className="paleta-opcion"
                onClick={() => elegir(p.id)}
              >
                <span className="paleta-muestras" aria-hidden="true">
                  {p.muestras.map((c, i) => (
                    <i key={i} style={{ background: c }}></i>
                  ))}
                </span>
                {p.nombre}
                {paleta === p.id && <span className="paleta-check" aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
