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

// ---------- Gastos fijos que se repiten ----------

/** "AAAA-MM" de un mes (month de 1 a 12). */
export const mesClave = (year, month) => `${year}-${String(month).padStart(2, "0")}`;

/** Meses entre dos claves "AAAA-MM" (b - a). */
export const mesesEntre = (a, b) => {
  const [ya, ma] = a.split("-").map(Number);
  const [yb, mb] = b.split("-").map(Number);
  return (yb * 12 + mb) - (ya * 12 + ma);
};

/** ¿Toca pagar este gasto en el mes dado? */
export const tocaEsteMes = (fijo, clave) => {
  if (!fijo) return false;
  if (fijo.frecuencia === "mensual") return true;
  if (fijo.frecuencia === "bimestral") {
    // Sin pago anterior se sugiere hasta que se pague; después, cada 2 meses
    if (!fijo.ultimoMes) return true;
    return Math.abs(mesesEntre(fijo.ultimoMes, clave)) % 2 === 0;
  }
  return false;
};

/**
 * Gastos fijos que tocan en el mes, en el orden de la lista de servicios
 * (los que no estén en la lista van al final): [{ n, f }]
 */
export const fijosDelMes = (fijos, orden, clave) => {
  const nombres = Object.keys(fijos).filter((n) => tocaEsteMes(fijos[n], clave));
  const posicion = (n) => {
    const i = orden.indexOf(n);
    return i === -1 ? Infinity : i;
  };
  return nombres
    .sort((a, b) => posicion(a) - posicion(b))
    .map((n) => ({ n, f: fijos[n].frecuencia }));
};
