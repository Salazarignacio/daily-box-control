import { useState, useEffect, useContext } from "react";
import { DateTime } from "luxon";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { db } from "../SendData/fbConfig";
import { formatNumber, parseNumber, getNum } from "../../utils/format";
import { ThemeContext } from "../../App";
import { useAuth } from "../../context/useAuth";
import Hoja from "../Formulario/Hoja";
import { CampoMonto, ListaFilas } from "../Formulario/Campos";
import { avisar } from "../../utils/aviso";

const DB_FIRE = import.meta.env.VITE_DB_FIRE;
const GOOGLE_SHEETS_URL = import.meta.env.VITE_GOOGLE_SHEETS_URL;

export default function Day({
  month,
  day,
  year,
  inputs,
  setInputs,
  setOn,
  onRefresh,
}) {
  const [loading, setLoading] = useState(false);
  const { setIsModalOpen } = useContext(ThemeContext);
  const { canSeeAll } = useAuth();

  useEffect(() => {
    setIsModalOpen(true);
    return () => setIsModalOpen(false);
  }, [setIsModalOpen]);

  // Traspaso de saldo inteligente
  useEffect(() => {
    if (getNum(inputs.efInicial) === 0 && DB_FIRE) {
      const yesterday = DateTime.local(year, month, day).minus({ days: 1 }).toLocaleString(DateTime.DATE_FULL);
      const ref = doc(db, DB_FIRE, yesterday);
      getDoc(ref).then((snap) => {
        if (snap.exists()) {
          const yesterdayData = snap.data();
          if (yesterdayData.efFinal) {
            setInputs(prev => ({ ...prev, efInicial: formatNumber(yesterdayData.efFinal) }));
          }
        }
      });
    }
    // Solo al abrir el día: después el efectivo inicial lo edita el usuario
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- LÓGICA DE LISTAS MINIMALISTAS ---
  // Si no hay datos, empezamos con 1 fila vacía para gastos y 0 extras para ventas
  const cashList = inputs.cashExpenses || [{ n: '', v: '' }];
  const digitalExpList = inputs.digitalExpenses || [{ n: '', v: '' }];
  const digitalSalesList = inputs.digitalSales || [
    { n: 'Mercado Pago', v: inputs.mp || '', readOnly: true }
  ];

  const updateState = (key, newList) => {
    setInputs(prev => ({ ...prev, [key]: newList }));
  };

  const addRow = (key, list, defaultItem = { n: '', v: '' }) => {
    updateState(key, [...list, defaultItem]);
  };

  const removeRow = (key, list, index) => {
    if (list.length <= 1 && key !== 'digitalSales') return; // Mantener al menos uno en gastos
    const newList = list.filter((_, i) => i !== index);
    updateState(key, newList);
  };

  // Se copia la fila antes de cambiarla: así no se modifica el estado anterior
  const handleDynamicChange = (key, list, index, field, value) => {
    const newList = list.map((item, i) => (i === index ? { ...item, [field]: value } : item));
    updateState(key, newList);
  };

  const handleBlur = (key, list, index, value) => {
    const num = parseNumber(value);
    handleDynamicChange(key, list, index, 'v', num !== 0 ? formatNumber(num) : '');
  };

  const handleInputChange = (field, value) => {
    setInputs({ ...inputs, [field]: value });
  };

  const handleInputBlur = (field, value) => {
    const num = parseNumber(value);
    setInputs({ ...inputs, [field]: num !== 0 ? formatNumber(num) : '' });
  };

  // --- CÁLCULOS ---
  const sub1 = cashList.reduce((acc, curr) => acc + getNum(curr.v), 0);
  const sub2 = digitalExpList.reduce((acc, curr) => acc + getNum(curr.v), 0);
  const subSales = digitalSalesList.reduce((acc, curr) => acc + getNum(curr.v), 0);

  const total = {
    ventas: (getNum(inputs.efFinal) + sub1 + subSales) - getNum(inputs.efInicial),
    gastos: sub1 + sub2,
  };

  const dt = DateTime.local(year, month, day);
  const today = dt.toLocaleString(DateTime.DATE_FULL);

  const sendDay = async () => {
    setLoading(true);
    // Filtramos filas totalmente vacías antes de guardar y convertimos a número para la DB
    const cleanCash = cashList.filter(i => i.n || getNum(i.v) > 0).map(i => ({...i, v: getNum(i.v)}));
    const cleanDigExp = digitalExpList.filter(i => i.n || getNum(i.v) > 0).map(i => ({...i, v: getNum(i.v)}));
    const cleanSales = digitalSalesList.filter(i => i.n || getNum(i.v) > 0).map(i => ({...i, v: getNum(i.v)}));

    const finalData = { 
        ...inputs, 
        efInicial: getNum(inputs.efInicial),
        efFinal: getNum(inputs.efFinal),
        cashExpenses: cleanCash, 
        digitalExpenses: cleanDigExp, 
        digitalSales: cleanSales 
    };

    try {
      if (DB_FIRE) {
        await setDoc(doc(db, DB_FIRE, today), finalData);
        if (onRefresh) onRefresh(day);
      }
      
      const monthName = dt.monthLong.charAt(0).toUpperCase() + dt.monthLong.slice(1);
      const sheetData = { 
        fecha: today, 
        month: monthName, 
        year: year, 
        efInicial: getNum(inputs.efInicial), 
        efFinal: getNum(inputs.efFinal), 
        ventas: total.ventas, 
        gastos: total.gastos 
      };
      
      if (GOOGLE_SHEETS_URL) await fetch(GOOGLE_SHEETS_URL, { method: "POST", mode: "no-cors", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sheetData) });
      
      avisar("Día guardado");
      setOn(false);
    } catch (error) {
      avisar(`No se pudo guardar el día (${error.message}). Revisá la conexión y probá de nuevo.`, "error");
    } finally {
      setLoading(false);
    }
  };

  const lista = (key, list, titulo, puedeQuitar) => (
    <ListaFilas
      titulo={titulo}
      filas={list}
      onCambio={(idx, campo, valor) => handleDynamicChange(key, list, idx, campo, valor)}
      onSalir={(idx, valor) => handleBlur(key, list, idx, valor)}
      onAgregar={() => addRow(key, list)}
      onQuitar={(idx) => removeRow(key, list, idx)}
      puedeQuitar={puedeQuitar}
    />
  );

  const titulo = dt.toFormat("cccc d 'de' LLLL");

  return (
    <Hoja
      titulo={titulo.charAt(0).toUpperCase() + titulo.slice(1)}
      subtitulo={`Caja del día, ${year}`}
      onCerrar={() => setOn(false)}
      pie={
        <>
          {canSeeAll && (
            <div className="pie-total">
              <span>Ventas del día</span>
              <strong>${formatNumber(total.ventas) || 0}</strong>
            </div>
          )}
          <button onClick={sendDay} className="btn-guardar" disabled={loading}>
            {loading ? "Guardando…" : "Guardar el día"}
          </button>
        </>
      }
    >
      <section className="grupo">
        <div className="grupo-cabecera">
          <h3>Efectivo en caja</h3>
        </div>
        <div className="efectivo">
          <label className="efectivo-campo" htmlFor="ef-inicial">
            <span>Al abrir</span>
            <CampoMonto
              id="ef-inicial"
              value={inputs.efInicial}
              onChange={(v) => handleInputChange('efInicial', v)}
              onBlur={(v) => handleInputBlur('efInicial', v)}
            />
          </label>
          <label className="efectivo-campo" htmlFor="ef-final">
            <span>Al cerrar</span>
            <CampoMonto
              id="ef-final"
              value={inputs.efFinal}
              onChange={(v) => handleInputChange('efFinal', v)}
              onBlur={(v) => handleInputBlur('efFinal', v)}
            />
          </label>
        </div>
      </section>

      {lista('cashExpenses', cashList, 'Gastos en efectivo', () => cashList.length > 1)}
      {lista('digitalExpenses', digitalExpList, 'Gastos digitales', () => digitalExpList.length > 1)}
      {lista('digitalSales', digitalSalesList, 'Ventas digitales')}

      {canSeeAll && (
        <section className="cuenta" aria-label="Cómo se calculan las ventas">
          <p className="cuenta-titulo">Cuenta del día</p>
          <dl>
            <div><dt>Efectivo al cerrar</dt><dd>${formatNumber(getNum(inputs.efFinal)) || 0}</dd></div>
            <div><dt>+ Gastos en efectivo</dt><dd>${formatNumber(sub1) || 0}</dd></div>
            <div><dt>+ Ventas digitales</dt><dd>${formatNumber(subSales) || 0}</dd></div>
            <div><dt>− Efectivo al abrir</dt><dd>${formatNumber(getNum(inputs.efInicial)) || 0}</dd></div>
            <div className="cuenta-total"><dt>Ventas</dt><dd>${formatNumber(total.ventas) || 0}</dd></div>
            <div className="cuenta-gastos"><dt>Gastos (efectivo y digitales)</dt><dd>${formatNumber(total.gastos) || 0}</dd></div>
          </dl>
        </section>
      )}
    </Hoja>
  );
}
