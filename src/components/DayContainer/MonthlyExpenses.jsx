import { useState, useEffect } from "react";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { db } from "../SendData/fbConfig";
import { formatNumber, parseNumber, getNum } from "../../utils/format";
import Hoja from "../Formulario/Hoja";
import { ListaFilas } from "../Formulario/Campos";
import { avisar } from "../../utils/aviso";
import { guardarConEspera } from "../../utils/guardar";
import { useProveedores } from "../../utils/proveedores";
import { sinMarca } from "../../utils/nombres";

const DB_FIRE = import.meta.env.VITE_DB_FIRE;
const GOOGLE_SHEETS_URL = import.meta.env.VITE_GOOGLE_SHEETS_URL;

export default function MonthlyExpenses({ monthName, year, onClose, onRefresh }) {
  const [expenses, setExpenses] = useState([{ n: '', v: '' }]);
  const [loading, setLoading] = useState(false);
  const [editado, setEditado] = useState(false);
  const servicios = useProveedores("mensuales");
  const [confirmacion, setConfirmacion] = useState(null);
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

  const addRow = () => {
    setEditado(true);
    setExpenses([...expenses, { n: '', v: '' }]);
  };
  
  const removeRow = (index) => {
    if (expenses.length <= 1) return;
    setEditado(true);
    setExpenses(expenses.filter((_, i) => i !== index));
  };

  // field puede ser un nombre de campo o un objeto con varios campos a cambiar
  const cambiar = (index, field, value) => {
    const cambio = typeof field === 'object' ? field : { [field]: value };
    setExpenses((lista) => lista.map((item, i) => (i === index ? { ...item, ...cambio } : item)));
  };

  const handleChange = (index, field, value) => {
    setEditado(true);
    cambiar(index, field, value);
  };

  // Al salir del campo solo se da formato al número: no cuenta como cambio
  const handleBlur = (index, value) => {
    const num = parseNumber(value);
    cambiar(index, 'v', num !== 0 ? formatNumber(num) : '');
  };

  const pedirCerrar = () => {
    if (!editado) return onClose();
    setConfirmacion({
      titulo: 'Tenés cambios sin guardar. Si salís, se pierden.',
      textoNo: 'Seguir cargando',
      textoSi: 'Salir sin guardar',
      peligro: true,
      onNo: () => setConfirmacion(null),
      onSi: onClose,
    });
  };

  const totalFixed = expenses.reduce((acc, curr) => acc + getNum(curr.v), 0);

  const saveMonthly = async () => {
    setLoading(true);
    try {
      const cleanExpenses = expenses
        .filter(i => i.n || getNum(i.v) > 0)
        .map(i => ({ ...sinMarca(i), v: getNum(i.v) }));

      let donde = 'servidor';
      let planillaOk = true;
      if (DB_FIRE) {
        donde = await guardarConEspera(setDoc(doc(db, DB_FIRE, docId), { expenses: cleanExpenses }));
      }
      servicios.agregar(cleanExpenses.map((i) => i.n));

      if (donde === 'local') {
        avisar('Sin conexión: los gastos fijos quedaron guardados en este celu y se suben solos cuando vuelva la señal.');
      } else if (GOOGLE_SHEETS_URL) {
        const data = { 
            type: 'monthly_fixed',
            month: monthName, 
            year: year, 
            expenses: cleanExpenses,
            total: expenses.reduce((acc, curr) => acc + getNum(curr.v), 0)
        };
        // La planilla es una copia: si falla, los gastos ya están guardados igual
        try {
          await fetch(GOOGLE_SHEETS_URL, { method: "POST", mode: "no-cors", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
        } catch {
          planillaOk = false;
        }
      }

      if (donde === 'servidor') {
        avisar(planillaOk ? "Gastos fijos guardados" : "Gastos fijos guardados. La planilla de Google no se pudo actualizar: guardalos de nuevo más tarde.");
      }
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
      onCerrar={pedirCerrar}
      confirmacion={confirmacion}
      pie={
        <>
          <div className="pie-total">
            <span>Total del mes</span>
            <strong>${formatNumber(totalFixed) || 0}</strong>
          </div>
          <button onClick={saveMonthly} className="btn-guardar" disabled={loading}>
            {loading ? "Guardando…" : "Guardar"}
          </button>
        </>
      }
    >
      <ListaFilas
        titulo="Gastos fijos"
        grupo="fijos"
        filas={expenses}
        proveedores={servicios.lista}
        textoElegir="Servicio"
        textoNuevo="+ Nuevo servicio o impuesto"
        onOlvidar={servicios.quitar}
        onCambio={handleChange}
        onSalir={handleBlur}
        onAgregar={addRow}
        onQuitar={removeRow}
        puedeQuitar={() => expenses.length > 1}
      />
    </Hoja>
  );
}
