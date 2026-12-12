import { useState, useEffect } from "react";
import { DateTime } from "luxon";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { db } from "../SendData/fbConfig";
import { formatNumber, parseNumber, getNum } from "../../utils/format";
import Hoja from "../Formulario/Hoja";
import { ListaFilas } from "../Formulario/Campos";
import { avisar } from "../../utils/aviso";
import { guardarConEspera } from "../../utils/guardar";
import { useProveedores, useFijos } from "../../utils/proveedores";
import { sinMarca, mesClave, fijosDelMes } from "../../utils/nombres";

const DB_FIRE = import.meta.env.VITE_DB_FIRE;
const GOOGLE_SHEETS_URL = import.meta.env.VITE_GOOGLE_SHEETS_URL;

const FRECUENCIAS = [
  { id: "mensual", texto: "Todos los meses" },
  { id: "bimestral", texto: "Cada 2 meses" },
  { id: "unica", texto: "Solo este mes" },
];

const filaVacia = () => ({ n: '', v: '', f: 'mensual' });

export default function MonthlyExpenses({ monthName, month, year, onClose, onRefresh }) {
  const [expenses, setExpenses] = useState([filaVacia()]);
  const clave = mesClave(year, month);
  const { fijos, listo, guardarFijos } = useFijos();
  // La lista inicial se arma una sola vez, cuando ya se sabe qué gastos se repiten
  const [armado, setArmado] = useState(false);
  const [sugeridos, setSugeridos] = useState(false);
  const [loading, setLoading] = useState(false);
  const [editado, setEditado] = useState(false);
  const servicios = useProveedores("mensuales");
  const [confirmacion, setConfirmacion] = useState(null);
  const docId = `${monthName} ${year}_FIXED`;

  useEffect(() => {
    if (!listo || armado) return;
    let cancelado = false;
    const frecuenciaDe = (item) => item.f || fijos[item.n]?.frecuencia || 'mensual';
    const aFilas = (data) => data.map((item) => ({ ...item, v: item.v ? formatNumber(item.v) : '', f: frecuenciaDe(item) }));

    (async () => {
      let filas = null;
      let sugerido = false;
      if (DB_FIRE) {
        const snap = await getDoc(doc(db, DB_FIRE, docId)).catch(() => null);
        if (snap && snap.exists()) filas = aFilas(snap.data().expenses || []);
      }
      // Mes sin cargar: se proponen los gastos que se repiten, con el monto vacío
      if (!filas) {
        let tocan = fijosDelMes(fijos, servicios.lista, clave);
        // Primera vez (todavía no hay frecuencias guardadas): se usan los del mes anterior
        if (Object.keys(fijos).length === 0 && DB_FIRE) {
          const anterior = DateTime.local(year, month, 1).minus({ months: 1 });
          const nombreAnterior = anterior.monthLong.charAt(0).toUpperCase() + anterior.monthLong.slice(1);
          const snap = await getDoc(doc(db, DB_FIRE, `${nombreAnterior} ${anterior.year}_FIXED`)).catch(() => null);
          if (snap && snap.exists()) {
            tocan = (snap.data().expenses || []).filter((i) => i.n).map((i) => ({ n: i.n, f: i.f || 'mensual' }));
          }
        }
        sugerido = tocan.length > 0;
        filas = tocan.map(({ n, f }) => ({ n, v: '', f }));
      }
      if (cancelado) return;
      setExpenses(filas.length > 0 ? filas : [filaVacia()]);
      setSugeridos(sugerido);
      setArmado(true);
    })();
    return () => { cancelado = true; };
    // Solo al abrir (cuando las frecuencias están listas): después la lista la edita la persona
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo]);

  const addRow = () => {
    setEditado(true);
    setExpenses([...expenses, filaVacia()]);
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
      // Se guardan los que tienen monto: los que quedan vacíos no se pagaron este mes
      const cleanExpenses = expenses
        .filter(i => getNum(i.v) > 0)
        .map(i => ({ ...sinMarca(i), v: getNum(i.v) }));

      // Cada cuánto se paga cada uno, para proponerlos los meses que vienen
      const cambios = {};
      expenses.forEach((i) => {
        const n = (i.n || '').trim();
        if (!n) return;
        cambios[n] = { frecuencia: i.f || 'mensual' };
        if (i.f === 'bimestral' && getNum(i.v) > 0) cambios[n].ultimoMes = clave;
      });
      guardarFijos(cambios);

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

  // Debajo de cada fila: cada cuánto se paga
  const frecuencia = (item, idx) => {
    const vuelve = DateTime.local(year, month, 1).plus({ months: 2 }).monthLong;
    return (
      <>
        <select
          className="frecuencia"
          value={item.f || 'mensual'}
          onChange={(e) => handleChange(idx, 'f', e.target.value)}
          aria-label={`Cada cuánto se paga ${item.n || `la fila ${idx + 1}`}`}
        >
          {FRECUENCIAS.map((f) => <option key={f.id} value={f.id}>{f.texto}</option>)}
        </select>
        {item.f === 'bimestral' && <span className="frecuencia-nota">Vuelve en {vuelve}</span>}
        {item.f === 'unica' && <span className="frecuencia-nota">No se repite</span>}
      </>
    );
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
      {sugeridos && (
        <p className="nota">
          Estos son los gastos que se repiten este mes. Completá los montos: los que queden vacíos no se guardan.
        </p>
      )}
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
        renderExtra={frecuencia}
      />
    </Hoja>
  );
}
