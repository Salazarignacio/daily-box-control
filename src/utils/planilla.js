import { getNum } from "./format.js";

const GOOGLE_SHEETS_URL = import.meta.env?.VITE_GOOGLE_SHEETS_URL;

/** ¿Hay planilla de Google configurada? */
export const hayPlanilla = () => Boolean(GOOGLE_SHEETS_URL);

/**
 * Ventas y gastos de un día guardado (también los del formato viejo):
 * ventas = efectivo al cerrar + gastos en efectivo + ventas digitales − efectivo al abrir
 */
export function totalesDelDia(day) {
  const suma = (lista) => lista.reduce((acc, curr) => acc + getNum(curr.v), 0);
  const gEfe = day.cashExpenses
    ? suma(day.cashExpenses)
    : ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"].reduce((t, k) => t + getNum(day[k]), 0);
  const gDig = day.digitalExpenses ? suma(day.digitalExpenses) : getNum(day.uno) + getNum(day.dos) + getNum(day.tres);
  const vDig = day.digitalSales ? suma(day.digitalSales) : getNum(day.mp) + getNum(day.bsf);
  return {
    ventas: getNum(day.efFinal) + gEfe + vDig - getNum(day.efInicial),
    gastos: gEfe + gDig,
  };
}

/**
 * Reenvía el mes entero a la planilla: cada día cargado y, si hay, los gastos fijos.
 * La planilla pisa esas filas con lo que tiene la app (los gastos personales no se tocan).
 * Como la planilla no responde a la app (no-cors), solo se sabe si salió o no hubo conexión.
 */
export async function enviarMes({ monthName, year, dias, gastosFijos }) {
  const days = Object.entries(dias)
    .map(([dia, datos]) => ({ dia: Number(dia), ...totalesDelDia(datos) }))
    .sort((a, b) => a.dia - b.dia);
  const body = { type: "month", month: monthName, year, days };
  if (gastosFijos) body.expenses = gastosFijos.filter((g) => getNum(g.v) > 0).map((g) => ({ n: g.n, v: getNum(g.v) }));

  await fetch(GOOGLE_SHEETS_URL, {
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return days.length;
}
