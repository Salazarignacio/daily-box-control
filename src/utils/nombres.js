import { getNum } from "./format.js";

/** Clave para comparar nombres sin importar mayúsculas, tildes ni espacios. */
export const claveNombre = (n) =>
  (n || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Copia de la fila sin las marcas que son solo de la pantalla (_nuevo). */
export const sinMarca = (fila) => {
  const copia = { ...fila };
  delete copia._nuevo;
  return copia;
};

// Gastos de un día como lista { n, v }, también para los días cargados con el formato viejo
const gastosDelDia = (d) => {
  const efectivo = d.cashExpenses
    || ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"].map((k) => ({ n: d["n" + k.toUpperCase()], v: d[k] }));
  const digitales = d.digitalExpenses
    || [["uno", "nUno"], ["dos", "nDos"], ["tres", "nTres"]].map(([k, n]) => ({ n: d[n], v: d[k] }));
  return [...efectivo, ...digitales];
};

/**
 * Cuánto se le pagó a cada proveedor en los días dados, de mayor a menor.
 * Junta los nombres aunque cambien mayúsculas o tildes ("coca-cola" y "Coca-Cola").
 */
export function totalesPorProveedor(dias) {
  const mapa = new Map();
  dias.forEach((d) => {
    gastosDelDia(d).forEach(({ n, v }) => {
      const monto = getNum(v);
      if (!monto) return;
      const nombre = (n || "").trim() || "Sin detalle";
      const k = claveNombre(nombre);
      const actual = mapa.get(k) || { nombre, total: 0, veces: 0 };
      actual.total += monto;
      actual.veces += 1;
      mapa.set(k, actual);
    });
  });
  return [...mapa.values()].sort((a, b) => b.total - a.total);
}
