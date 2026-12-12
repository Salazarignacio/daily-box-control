import { useState, useEffect } from "react";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { db } from "../SendData/fbConfig";
import { formatNumber, parseNumber, getNum } from "../../utils/format";
import Hoja from "../Formulario/Hoja";
import { ListaFilas } from "../Formulario/Campos";
import { avisar } from "../../utils/aviso";

const DB_FIRE = import.meta.env.VITE_DB_FIRE;
const GOOGLE_SHEETS_URL = import.meta.env.VITE_GOOGLE_SHEETS_URL;

export default function MonthlyExpenses({ monthName, year, onClose, onRefresh }) {
  const [expenses, setExpenses] = useState([{ n: '', v: '' }]);
  const [loading, setLoading] = useState(false);
  const docId = `${monthName} ${year}_FIXED`;

  useEffect(() => {
    if (DB_FIRE) {
      const ref = doc(db, DB_FIRE, docId);
      getDoc(ref).then((snap) => {
        if (snap.exists()) {
          const data = snap.data().expenses || [{ n: '', v: '' }];
          const formattedData = data.map(item => ({
            ...item,
            v: item.v ? formatNumber(item.v) : ''
          }));
          setExpenses(formattedData);
        }
      });
    }
  }, [docId]);

  const addRow = () => setExpenses([...expenses, { n: '', v: '' }]);
  
  const removeRow = (index) => {
    if (expenses.length <= 1) return;
    setExpenses(expenses.filter((_, i) => i !== index));
  };

  const handleChange = (index, field, value) => {
    setExpenses((lista) => lista.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  };

  const handleBlur = (index, value) => {
    const num = parseNumber(value);
    handleChange(index, 'v', num !== 0 ? formatNumber(num) : '');
  };

  const totalFixed = expenses.reduce((acc, curr) => acc + getNum(curr.v), 0);

  const saveMonthly = async () => {
    setLoading(true);
    try {
      const cleanExpenses = expenses
        .filter(i => i.n || getNum(i.v) > 0)
        .map(i => ({ ...i, v: getNum(i.v) }));

      if (DB_FIRE) {
        await setDoc(doc(db, DB_FIRE, docId), { expenses: cleanExpenses });
      }

      if (GOOGLE_SHEETS_URL) {
        const data = { 
            type: 'monthly_fixed',
            month: monthName, 
            year: year, 
            expenses: cleanExpenses,
            total: expenses.reduce((acc, curr) => acc + getNum(curr.v), 0)
        };
        await fetch(GOOGLE_SHEETS_URL, { method: "POST", mode: "no-cors", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      }

      avisar("Gastos fijos guardados");
      if (onRefresh) onRefresh();
      onClose();
    } catch (e) {
      avisar(`No se pudieron guardar los gastos fijos (${e.message}). Revisá la conexión y probá de nuevo.`, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Hoja
      titulo={`Gastos fijos de ${monthName.toLowerCase()}`}
      subtitulo={`Alquiler, servicios e impuestos de ${year}. Se restan del neto del mes.`}
      onCerrar={onClose}
      pie={
        <>
          <div className="pie-total">
            <span>Total del mes</span>
            <strong>${formatNumber(totalFixed) || 0}</strong>
          </div>
          <button onClick={saveMonthly} className="btn-guardar" disabled={loading}>
            {loading ? "Guardando…" : "Guardar gastos fijos"}
          </button>
        </>
      }
    >
      <ListaFilas
        titulo="Gastos fijos"
        filas={expenses}
        placeholder="Ej.: luz, alquiler"
        onCambio={handleChange}
        onSalir={handleBlur}
        onAgregar={addRow}
        onQuitar={removeRow}
        puedeQuitar={() => expenses.length > 1}
      />
    </Hoja>
  );
}
