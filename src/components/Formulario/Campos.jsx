import { IconoMas, IconoQuitar } from "../Iconos";

/** Campo de plata: el signo $ va dentro y el número se alinea a la derecha. */
export function CampoMonto({ id, value, onChange, onBlur, etiqueta }) {
  return (
    <div className="campo-monto">
      <span aria-hidden="true">$</span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => onBlur(e.target.value)}
        onFocus={(e) => e.target.select()}
        placeholder="0"
        aria-label={etiqueta}
      />
    </div>
  );
}

/**
 * Grupo de filas detalle + monto (gastos, ventas digitales, gastos fijos).
 * Las filas con readOnly (Mercado Pago) muestran el nombre fijo y no se pueden quitar.
 */
export function ListaFilas({
  titulo,
  filas,
  placeholder = "Detalle",
  textoAgregar = "Agregar",
  onCambio,
  onSalir,
  onAgregar,
  onQuitar,
  puedeQuitar = () => true,
}) {
  return (
    <section className="grupo">
      <div className="grupo-cabecera">
        <h3>{titulo}</h3>
        <button type="button" className="btn-agregar" onClick={onAgregar}>
          <IconoMas width={16} height={16} /> {textoAgregar}
        </button>
      </div>
      <ul className="filas">
        {filas.map((item, idx) => {
          const quitable = !item.readOnly && puedeQuitar(item, idx);
          return (
          <li key={idx} className={`fila ${quitable ? '' : 'fila-sin-quitar'}`}>
            {item.readOnly ? (
              <span className="fila-nombre-fijo">{item.n}</span>
            ) : (
              <input
                type="text"
                className="fila-detalle"
                value={item.n}
                onChange={(e) => onCambio(idx, "n", e.target.value)}
                placeholder={placeholder}
                aria-label={`${titulo}: detalle ${idx + 1}`}
              />
            )}
            <CampoMonto
              value={item.v}
              onChange={(v) => onCambio(idx, "v", v)}
              onBlur={(v) => onSalir(idx, v)}
              etiqueta={`${titulo}: monto de ${item.n || `la fila ${idx + 1}`}`}
            />
            {quitable && (
              <button
                type="button"
                className="btn-quitar"
                onClick={() => onQuitar(idx)}
                aria-label={`Quitar ${item.n || `la fila ${idx + 1}`}`}
              >
                <IconoQuitar width={18} height={18} />
              </button>
            )}
          </li>
          );
        })}
      </ul>
    </section>
  );
}
