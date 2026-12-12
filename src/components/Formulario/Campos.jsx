import { useState } from "react";
import { flushSync } from "react-dom";
import { IconoCerrar, IconoMas, IconoQuitar } from "../Iconos";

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

const NUEVO = "__nuevo__";
const EDITAR = "__editar__";

/**
 * Nombre de la fila cuando hay lista de proveedores: un desplegable con los guardados,
 * "+ Nuevo..." (pasa a un campo para escribir) y "Editar la lista...".
 * El nombre que tenga la fila aunque no esté en la lista (días viejos) se muestra igual.
 */
function SelectorNombre({ item, idx, titulo, proveedores, textoElegir, textoNuevo, onCambio, onEditarLista }) {
  const elegir = (e) => {
    const valor = e.target.value;
    const fila = e.target.closest(".fila");
    if (valor === EDITAR) return onEditarLista();
    // flushSync: la fila se actualiza ya, para poder enfocar el campo siguiente dentro del
    // mismo toque (si no, el celular no abre el teclado)
    if (valor === NUEVO) {
      flushSync(() => onCambio(idx, { n: "", _nuevo: true }));
      fila?.querySelector(".fila-detalle")?.focus();
    } else {
      flushSync(() => onCambio(idx, "n", valor));
      if (valor) fila?.querySelector(".campo-monto input")?.focus();
    }
  };

  if (item._nuevo) {
    return (
      <input
        type="text"
        className="fila-detalle"
        value={item.n}
        onChange={(e) => onCambio(idx, "n", e.target.value)}
        // Si se deja vacío, vuelve al desplegable
        onBlur={(e) => !e.target.value.trim() && onCambio(idx, { n: "", _nuevo: false })}
        placeholder="Nombre"
        aria-label={`${titulo}: nombre nuevo`}
      />
    );
  }

  const opciones = item.n && !proveedores.includes(item.n) ? [item.n, ...proveedores] : proveedores;
  return (
    <select
      className={`fila-detalle fila-select ${item.n ? "" : "vacio"}`}
      value={item.n || ""}
      onChange={elegir}
      aria-label={`${titulo}: proveedor de la fila ${idx + 1}`}
    >
      <option value="" disabled>{textoElegir}</option>
      {opciones.map((n) => <option key={n} value={n}>{n}</option>)}
      <option value={NUEVO}>{textoNuevo}</option>
      {proveedores.length > 0 && <option value={EDITAR}>Editar la lista…</option>}
    </select>
  );
}

/**
 * Grupo de filas detalle + monto (gastos, ventas digitales, gastos fijos).
 * Las filas con readOnly (Mercado Pago) muestran el nombre fijo y no se pueden quitar.
 * Con `proveedores`, el nombre de cada fila se elige de un desplegable (ver SelectorNombre)
 * y "Editar la lista..." muestra los guardados para sacar los que sobran (onOlvidar).
 * onCambio(idx, campo, valor) o onCambio(idx, { campo: valor, ... }).
 * renderExtra(item, idx): una línea más debajo de la fila (la frecuencia de los gastos fijos).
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
  grupo,
  proveedores,
  textoElegir = "Proveedor",
  textoNuevo = "+ Nuevo proveedor o gasto",
  onOlvidar,
  renderExtra,
}) {
  const [editando, setEditando] = useState(false);

  return (
    <section className="grupo" data-grupo={grupo}>
      <div className="grupo-cabecera">
        <h3>{titulo}</h3>
        <button type="button" className="btn-agregar" onClick={onAgregar}>
          <IconoMas width={16} height={16} /> {textoAgregar}
        </button>
      </div>
      {proveedores && editando && (
        <div className="editar-lista">
          <p>Tocá los que quieras sacar de la lista. Los días ya guardados no cambian.</p>
          <div className="editar-lista-nombres">
            {proveedores.map((n) => (
              <button key={n} type="button" className="chip chip-borrar" onClick={() => onOlvidar(n)} aria-label={`Sacar ${n} de la lista`}>
                {n} <IconoCerrar width={14} height={14} />
              </button>
            ))}
            {proveedores.length === 0 && <span className="editar-lista-vacia">La lista está vacía.</span>}
          </div>
          <button type="button" className="btn-secundario" onClick={() => setEditando(false)}>Listo</button>
        </div>
      )}
      <ul className="filas">
        {filas.map((item, idx) => {
          const quitable = !item.readOnly && puedeQuitar(item, idx);
          return (
          <li key={idx} className={`fila ${quitable ? '' : 'fila-sin-quitar'}`}>
            {item.readOnly ? (
              <span className="fila-nombre-fijo">{item.n}</span>
            ) : proveedores ? (
              <SelectorNombre
                item={item}
                idx={idx}
                titulo={titulo}
                proveedores={proveedores}
                textoElegir={textoElegir}
                textoNuevo={textoNuevo}
                onCambio={onCambio}
                onEditarLista={() => setEditando(true)}
              />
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
            {renderExtra && <div className="fila-extra">{renderExtra(item, idx)}</div>}
          </li>
          );
        })}
      </ul>
    </section>
  );
}
