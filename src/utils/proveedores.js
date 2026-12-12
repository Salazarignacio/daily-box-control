import { useCallback, useEffect, useState } from "react";
import { doc, getDoc, setDoc, arrayUnion, arrayRemove } from "firebase/firestore";
import { db } from "../components/SendData/fbConfig";
import { claveNombre } from "./nombres.js";

// Proveedores guardados, compartidos entre todos los celulares:
// - diarios: los que se pagan en el día (panadería, Coca-Cola, Arcor...)
// - mensuales: impuestos y servicios de los gastos fijos (luz, gas...)
// Se guardan en un documento aparte de la misma colección que los días.
const DB_FIRE = import.meta.env.VITE_DB_FIRE;
const DOC_ID = "_proveedores";

export const INICIALES = {
  diarios: ["Panadería", "Coca-Cola", "Arcor"],
  mensuales: ["Luz", "Gas", "Impuestos"],
};


// Una sola copia en memoria para toda la app: abrir un día no vuelve a leer la lista
let cache = null; // { diarios, mensuales, campos: Set de campos que ya existen en Firestore }
let cargando = null;
const oyentes = new Set();
const avisarCambio = () => oyentes.forEach((f) => f());

function cargar() {
  if (cargando) return cargando;
  cargando = (async () => {
    try {
      const snap = DB_FIRE ? await getDoc(doc(db, DB_FIRE, DOC_ID)) : null;
      const datos = snap && snap.exists() ? snap.data() : {};
      cache = {
        diarios: datos.diarios ?? INICIALES.diarios,
        mensuales: datos.mensuales ?? INICIALES.mensuales,
        campos: new Set(Object.keys(datos)),
      };
    } catch {
      cache = { ...INICIALES, campos: new Set() };
    }
    avisarCambio();
  })();
  return cargando;
}

// Si el campo todavía no existe se escribe la lista entera (con los iniciales);
// si existe, se suma o se saca solo ese nombre, así dos celulares no se pisan
function escribir(tipo, lista, cambio) {
  if (!DB_FIRE) return;
  const valor = cache.campos.has(tipo) ? cambio : lista;
  cache.campos.add(tipo);
  // Sin señal queda en la cola de Firestore y se sube después
  setDoc(doc(db, DB_FIRE, DOC_ID), { [tipo]: valor }, { merge: true }).catch(() => {});
}

export function useProveedores(tipo) {
  const [lista, setLista] = useState(cache ? cache[tipo] : INICIALES[tipo]);

  useEffect(() => {
    const actualizar = () => cache && setLista(cache[tipo]);
    oyentes.add(actualizar);
    if (cache) actualizar();
    else cargar();
    return () => oyentes.delete(actualizar);
  }, [tipo]);

  /** Suma a la lista los nombres que todavía no están. */
  const agregar = useCallback(
    async (nombres) => {
      await cargar();
      const conocidos = new Set(cache[tipo].map(claveNombre));
      const nuevos = [];
      nombres.forEach((n) => {
        const limpio = (n || "").trim();
        const k = claveNombre(limpio);
        if (limpio && !conocidos.has(k)) {
          conocidos.add(k);
          nuevos.push(limpio);
        }
      });
      if (nuevos.length === 0) return;
      const nueva = [...cache[tipo], ...nuevos];
      cache = { ...cache, [tipo]: nueva };
      escribir(tipo, nueva, arrayUnion(...nuevos));
      avisarCambio();
    },
    [tipo]
  );

  const quitar = useCallback(
    async (nombre) => {
      await cargar();
      const nueva = cache[tipo].filter((n) => n !== nombre);
      cache = { ...cache, [tipo]: nueva };
      escribir(tipo, nueva, arrayRemove(nombre));
      avisarCambio();
    },
    [tipo]
  );

  return { lista, agregar, quitar };
}
