import { useEffect, useState } from "react";

// Muestra los avisos que se piden con avisar() (utils/aviso.js)
export default function Aviso() {
  const [aviso, setAviso] = useState(null);

  useEffect(() => {
    const mostrar = (e) => setAviso(e.detail);
    window.addEventListener("aviso", mostrar);
    return () => window.removeEventListener("aviso", mostrar);
  }, []);

  useEffect(() => {
    if (!aviso) return;
    // Los errores quedan más tiempo para poder leerlos
    const t = setTimeout(() => setAviso(null), aviso.tipo === "error" ? 6000 : 2600);
    return () => clearTimeout(t);
  }, [aviso]);

  return (
    <div className="aviso-zona" role="status" aria-live="polite">
      {aviso && (
        <div key={aviso.id} className={`aviso aviso-${aviso.tipo}`} onClick={() => setAviso(null)}>
          {aviso.texto}
        </div>
      )}
    </div>
  );
}
