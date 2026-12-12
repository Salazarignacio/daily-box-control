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
import { guardarConEspera } from "../../utils/guardar";
import { useProveedores } from "../../utils/proveedores";
import { sinMarca } from "../../utils/nombres";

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
  onGuardado,
}) {
  const [loading, setLoading] = useState(false);
  // Hubo cambios hechos por la persona (el traspaso automático del efectivo no cuenta)
  const [editado, setEditado] = useState(false);
  const [confirmacion, setConfirmacion] = useState(null);
  // Cómo estaba el día al abrirlo, para volver atrás si se sale sin guardar
  const [original] = useState(inputs);
  const { setIsModalOpen } = useContext(ThemeContext);
  const { canSeeAll } = useAuth();
  const proveedores = useProveedores("diarios");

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
    setEditado(true);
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
  // field puede ser un nombre de campo o un objeto con varios campos a cambiar
  const handleDynamicChange = (key, list, index, field, value) => {
    const cambio = typeof field === 'object' ? field : { [field]: value };
    const newList = list.map((item, i) => (i === index ? { ...item, ...cambio } : item));
    updateState(key, newList);
  };

  // Al salir del campo solo se da formato al número: no cuenta como cambio
  const handleBlur = (key, list, index, value) => {
    const num = parseNumber(value);
    const newList = list.map((item, i) => (i === index ? { ...item, v: num !== 0 ? formatNumber(num) : '' } : item));
    setInputs(prev => ({ ...prev, [key]: newList }));
  };

  const handleInputChange = (field, value) => {
    setEditado(true);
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

  // Cerrar con la ✕ (o Escape): si hay cambios, se pregunta antes de perderlos
  const pedirCerrar = () => {
    if (!editado) return setOn(false);
    setConfirmacion({
      titulo: 'Tenés cambios sin guardar. Si salís, se pierden.',
      textoNo: 'Seguir cargando',
      textoSi: 'Salir sin guardar',
      peligro: true,
      onNo: () => setConfirmacion(null),
      onSi: () => {
        setInputs(original);
        setOn(false);
      },
    });
  };

  // Antes de guardar se revisan los casos raros, que suelen ser un olvido o un número mal tipeado
  const revisarYGuardar = () => {
    const avisos = [];
    if (getNum(inputs.efFinal) === 0) avisos.push('No cargaste el efectivo al cerrar.');
    else if (total.ventas < 0) {
      avisos.push(canSeeAll
        ? `Las ventas dan negativas ($${formatNumber(total.ventas)}). Revisá el efectivo al abrir y al cerrar.`
        : 'Las ventas dan negativas. Revisá el efectivo al abrir y al cerrar.');
    }
    if (avisos.length === 0) return sendDay();
    setConfirmacion({
      titulo: 'Revisá antes de guardar',
      items: avisos,
      textoNo: 'Volver',
      textoSi: 'Guardar igual',
      onNo: () => setConfirmacion(null),
      onSi: () => {
        setConfirmacion(null);
        sendDay();
      },
    });
  };

  const sendDay = async () => {
    setLoading(true);
    // Filtramos filas totalmente vacías antes de guardar y convertimos a número para la DB
    // sinMarca: _nuevo es solo para la pantalla (fila escribiendo un proveedor nuevo)
    const limpiar = (lista) => lista.filter(i => i.n || getNum(i.v) > 0).map(i => ({ ...sinMarca(i), v: getNum(i.v) }));
    const cleanCash = limpiar(cashList);
    const cleanDigExp = limpiar(digitalExpList);
    const cleanSales = limpiar(digitalSalesList);

    const finalData = { 
        ...inputs, 
        efInicial: getNum(inputs.efInicial),
        efFinal: getNum(inputs.efFinal),
        cashExpenses: cleanCash, 
        digitalExpenses: cleanDigExp, 
        digitalSales: cleanSales 
    };

    try {
      let donde = 'servidor';
      if (DB_FIRE) {
        donde = await guardarConEspera(setDoc(doc(db, DB_FIRE, today), finalData));
        if (onRefresh) onRefresh(day);
      }
      // Los proveedores nuevos que se escribieron quedan en la lista para la próxima
      proveedores.agregar([...cleanCash, ...cleanDigExp].map((i) => i.n));

      // Sin conexión el día queda en el celu y se sube solo; la planilla no se puede avisar
      if (donde === 'local') {
        avisar('Sin conexión: el día quedó guardado en este celu y se sube solo cuando vuelva la señal. La planilla de Google se actualiza la próxima vez que lo guardes con conexión.');
        if (onGuardado) onGuardado();
        setOn(false);
        return;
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
      
      // La planilla es una copia: si falla, el día ya está guardado igual
      let planillaOk = true;
      if (GOOGLE_SHEETS_URL) {
        try {
          await fetch(GOOGLE_SHEETS_URL, { method: "POST", mode: "no-cors", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sheetData) });
        } catch {
          planillaOk = false;
        }
      }

      avisar(planillaOk ? "Día guardado" : "Día guardado. La planilla de Google no se pudo actualizar: guardalo de nuevo más tarde.");
      if (onGuardado) onGuardado();
      setOn(false);
    } catch (error) {
      avisar(`No se pudo guardar el día (${error.message}). Revisá la conexión y probá de nuevo.`, "error");
    } finally {
      setLoading(false);
    }
  };

  const lista = (key, list, titulo, puedeQuitar, conProveedores) => (
    <ListaFilas
      titulo={titulo}
      grupo={key}
      filas={list}
      proveedores={conProveedores ? proveedores.lista : undefined}
      onOlvidar={proveedores.quitar}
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
      onCerrar={pedirCerrar}
      confirmacion={confirmacion}
      pie={
        <>
          {canSeeAll && (
            <div className="pie-total">
              <span>Ventas del día</span>
              <strong>${formatNumber(total.ventas) || 0}</strong>
            </div>
          )}
          <button onClick={revisarYGuardar} className="btn-guardar" disabled={loading}>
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

      {lista('cashExpenses', cashList, 'Gastos en efectivo', () => cashList.length > 1, true)}
      {lista('digitalExpenses', digitalExpList, 'Gastos digitales', () => digitalExpList.length > 1, true)}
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
