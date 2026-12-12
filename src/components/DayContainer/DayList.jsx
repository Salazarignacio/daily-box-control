import Day from "./Day";
import { useState, useEffect } from "react";
import { DateTime } from "luxon";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../SendData/fbConfig";
import { formatNumber } from "../../utils/format";

const DB_FIRE = import.meta.env.VITE_DB_FIRE;

export default function DayList({ month, day, year, data, onDataLoaded, onRefresh, autoOpen, mini = false, esHoy = false, futuro = false }) {
  const [inputs] = useState({
    a: "", b: "", c: "", d: "", e: "", f: "", g: "", h: "", i: "", j: "",
    nA: "", nB: "", nC: "", nD: "", nE: "", nF: "", nG: "", nH: "", nI: "", nJ: "",
    uno: "", dos: "", tres: "", nUno: "", nDos: "", nTres: "",
    bsf: "", mp: "", efInicial: "", efFinal: "",
  });

  const [on, setOn] = useState(false);
  const [getDay, setGetDay] = useState({ ...inputs });
  const [hasData, setHasData] = useState(false);
  // Recién guardado: el cuadradito se llena con un pulso corto, para confirmar qué día quedó
  const [recienGuardado, setRecienGuardado] = useState(false);

  useEffect(() => {
    if (!recienGuardado) return;
    const t = setTimeout(() => setRecienGuardado(false), 900);
    return () => clearTimeout(t);
  }, [recienGuardado]);

  useEffect(() => {
    if (autoOpen) {
      setOn(true);
    }
  }, [autoOpen]);

  const formatInitialData = (raw) => {
    if (!raw) return raw;
    const formatted = { ...raw };
    
    // 1. Mapeo de Efectivo Inicial/Final
    if (raw.efInicial) formatted.efInicial = formatNumber(raw.efInicial);
    else formatted.efInicial = "";

    if (raw.efFinal) formatted.efFinal = formatNumber(raw.efFinal);
    else formatted.efFinal = "";
    
    // 2. Mapeo de Gastos Efectivo (Nuevo -> Nuevo / Viejo -> Nuevo)
    if (raw.cashExpenses) {
      formatted.cashExpenses = raw.cashExpenses.map(item => ({
        ...item,
        v: (item.v !== undefined && item.v !== "") ? formatNumber(item.v) : item.v
      }));
    } else {
      // Compatibilidad con datos viejos (a-j)
      const oldCash = [];
      const keys = ['a','b','c','d','e','f','g','h','i','j'];
      keys.forEach(k => {
        if (raw[k] && raw[k] > 0) {
          oldCash.push({ n: raw['n' + k.toUpperCase()] || 'Gasto', v: formatNumber(raw[k]) });
        }
      });
      if (oldCash.length > 0) formatted.cashExpenses = oldCash;
    }

    // 3. Mapeo de Gastos Digitales (Nuevo -> Nuevo / Viejo -> Nuevo)
    if (raw.digitalExpenses) {
      formatted.digitalExpenses = raw.digitalExpenses.map(item => ({
        ...item,
        v: (item.v !== undefined && item.v !== "") ? formatNumber(item.v) : item.v
      }));
    } else {
      // Compatibilidad con datos viejos (uno-tres)
      const oldDigExp = [];
      const keys = ['uno','dos','tres'];
      keys.forEach(k => {
        if (raw[k] && raw[k] > 0) {
          const names = { uno: raw.nUno, dos: raw.nDos, tres: raw.nTres };
          oldDigExp.push({ n: names[k] || 'Gasto Digital', v: formatNumber(raw[k]) });
        }
      });
      if (oldDigExp.length > 0) formatted.digitalExpenses = oldDigExp;
    }

    // 4. Mapeo de Ventas Digitales
    if (raw.digitalSales) {
      formatted.digitalSales = raw.digitalSales.map(item => ({
        ...item,
        v: (item.v !== undefined && item.v !== "") ? formatNumber(item.v) : item.v
      }));
    } else if (raw.mp || raw.bsf) {
      // Compatibilidad MP / BSF
      formatted.digitalSales = [
        { n: 'Mercado Pago', v: raw.mp ? formatNumber(raw.mp) : '', readOnly: true },
        { n: 'Pago Digital', v: raw.bsf ? formatNumber(raw.bsf) : '', readOnly: true }
      ];
    }

    return formatted;
  };

  // Sincronizar el estado local con la data que viene por props (global)
  useEffect(() => {
    if (data) {
      setGetDay(formatInitialData(data));
      setHasData(true);
    } else {
      setGetDay({ ...inputs });
      setHasData(false);
    }
  }, [data, inputs]);

  // Carga inicial si no hay data (fallback)
  useEffect(() => {
    if (!DB_FIRE || data) return;
    const ref = doc(db, DB_FIRE, DateTime.local(year, month, day).toLocaleString(DateTime.DATE_FULL));
    getDoc(ref).then((snap) => {
      if (snap.exists()) {
        const snapData = snap.data();
        if (onDataLoaded) onDataLoaded(day, snapData);
      }
    });
  }, [year, month, day, data, onDataLoaded]);

  const clases = `dia ${hasData ? 'cargado' : ''} ${esHoy ? 'hoy' : ''} ${futuro ? 'futuro' : ''} ${recienGuardado ? 'recien-guardado' : ''}`;

  // En la vista Año el día es solo un cuadrito: se toca el mes entero
  if (mini) return <span className={clases} aria-hidden="true" />;

  const fecha = DateTime.local(year, month, day).toFormat("cccc d 'de' LLLL");

  return (
    <>
      <button
        type="button"
        onClick={() => { setOn(true); }}
        className={clases}
        aria-label={`${fecha}${esHoy ? ', hoy' : ''}${hasData ? ', cargado' : ', sin cargar'}`}
        aria-current={esHoy ? 'date' : undefined}
      >
        {day}
      </button>

      {on && (
        <Day
          day={day}
          month={month}
          year={year}
          inputs={getDay}
          setInputs={setGetDay}
          on={on}
          setOn={setOn}
          onRefresh={onRefresh}
          onGuardado={() => setRecienGuardado(true)}
        />
      )}
    </>
  );
}
