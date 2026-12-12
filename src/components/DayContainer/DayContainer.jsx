import { useState, useEffect, useCallback, useMemo } from "react";
import { DateTime } from "luxon";
import DayList from "./DayList";
import MonthlyExpenses from "./MonthlyExpenses";
import { componentsQuantity } from "../../utils/dias";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../SendData/fbConfig";
import { formatNumber, getNum } from "../../utils/format";
import { useAuth } from "../../context/useAuth";
import { IconoAnterior, IconoSiguiente, IconoPlanilla, IconoActualizar } from "../Iconos";
import { totalesPorProveedor } from "../../utils/nombres";
import { hayPlanilla, totalesDelDia, enviarMes } from "../../utils/planilla";
import { avisar } from "../../utils/aviso";

const DB_FIRE = import.meta.env.VITE_DB_FIRE;

const MAX_PROVEEDORES = 8;
const SHEET_URL = import.meta.env.VITE_SHEET_URL;

/**
 * Un mes del calendario.
 * - variante "mes": calendario grande con flechas, resumen del mes y gastos fijos.
 * - variante "mini": cuadritos para la vista Año; tocarlo abre ese mes (onElegir).
 */
export default function DayContainer({ month, year, autoOpenToday, variante = "mes", onAnterior, onSiguiente, onElegir }) {
  const { canSeeAll } = useAuth();

  const [monthlyTotals, setMonthlyTotals] = useState({ ventas: 0, gastos: 0 });
  const [daysData, setDaysData] = useState({});
  const [fixedExpenses, setFixedExpenses] = useState(0);
  // Gastos fijos tal como están guardados (null si el mes no tiene), para reenviarlos a la planilla
  const [listaFijos, setListaFijos] = useState(null);
  const [actualizando, setActualizando] = useState(false);
  const [showFixedModal, setShowFixedModal] = useState(false);
  const [showTotals, setShowTotals] = useState(false);
  const [animatedTotals, setAnimatedTotals] = useState({ ventas: 0, gastos: 0 });
  const today = DateTime.now();

  // RESET DE DATOS AL CAMBIAR DE MES/AÑO
  // Este fix es crucial para que no se mezclen datos de distintos años o meses al navegar
  useEffect(() => {
    setDaysData({});
    setMonthlyTotals({ ventas: 0, gastos: 0 });
    setFixedExpenses(0);
    setListaFijos(null);
    setAnimatedTotals({ ventas: 0, gastos: 0 });
  }, [month, year]);

  // Audio effects using Web Audio API (No external files needed)
  const playPop = () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(400, audioCtx.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);

      gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);

      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.1);
    } catch (e) {
      console.log('Audio API not supported');
    }
  };

  // Animación de contadores
  useEffect(() => {
    if (showTotals) {
      const duration = 800;
      const startTime = performance.now();
      const startV = animatedTotals.ventas;
      const startG = animatedTotals.gastos;

      const animate = (currentTime) => {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const ease = 1 - Math.pow(1 - progress, 3);

        setAnimatedTotals({
          ventas: Math.floor(startV + (monthlyTotals.ventas - startV) * ease),
          gastos: Math.floor(startG + (monthlyTotals.gastos - startG) * ease)
        });

        if (progress < 1) requestAnimationFrame(animate);
      };
      requestAnimationFrame(animate);
    }
    // La animación arranca desde el valor que se ve en pantalla: si animatedTotals fuera
    // dependencia, cada cuadro reiniciaría la animación
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTotals, monthlyTotals]);

  const monthNumber = DateTime.local(year, month);
  const monthName = DateTime.local(year, month, 1).monthLong.charAt(0).toUpperCase() + DateTime.local(year, month, 1).monthLong.slice(1);
  const fullMonthName = `${monthName} ${year}`;

  const loadFixedExpenses = useCallback(() => {
    if (DB_FIRE) {
      const ref = doc(db, DB_FIRE, `${fullMonthName}_FIXED`);
      getDoc(ref).then((snap) => {
        if (snap.exists()) {
          const lista = snap.data().expenses || [];
          setFixedExpenses(lista.reduce((acc, curr) => acc + getNum(curr.v), 0));
          setListaFijos(lista);
        } else {
          setFixedExpenses(0);
          setListaFijos(null);
        }
      });
    }
  }, [fullMonthName]);

  useEffect(() => {
    loadFixedExpenses();
  }, [loadFixedExpenses]);

  const handleDataLoaded = useCallback((day, data) => {
    setDaysData(prev => {
      if (JSON.stringify(prev[day]) === JSON.stringify(data)) return prev;
      return { ...prev, [day]: data };
    });
  }, []);

  useEffect(() => {
    let v = 0; let g = 0;

    Object.values(daysData).forEach(day => {
      const t = totalesDelDia(day);
      v += t.ventas;
      g += t.gastos;
    });
    setMonthlyTotals({ ventas: v, gastos: g });
  }, [daysData]);

  const refreshDay = useCallback((dayNumber) => {
    const todayStr = DateTime.local(year, month, dayNumber).toLocaleString(DateTime.DATE_FULL);
    getDoc(doc(db, DB_FIRE, todayStr)).then((snap) => {
      if (snap.exists()) setDaysData(prev => ({ ...prev, [dayNumber]: snap.data() }));
    });
  }, [year, month]);

  // Lunes primero: cuántos lugares vacíos van antes del día 1
  const vacios = DateTime.local(year, month, 1).weekday - 1;
  const diasCargados = Object.keys(daysData).length;

  const renderDias = (mini) => {
    const items = [];
    for (let i = 0; i < vacios; i++) items.push(<span key={`vacio-${i}`} className="dia vacio" aria-hidden="true" />);
    componentsQuantity(monthNumber.daysInMonth).forEach((d) => {
      const fecha = DateTime.local(year, month, d);
      const isToday = fecha.hasSame(today, 'day');
      items.push(
        <DayList
          key={`day-${d}`}
          day={d}
          month={month}
          year={year}
          data={daysData[d]}
          onDataLoaded={handleDataLoaded}
          onRefresh={refreshDay}
          autoOpen={isToday ? autoOpenToday : false}
          mini={mini}
          esHoy={isToday}
          futuro={fecha > today}
        />
      );
    });
    return items;
  };

  // Cuánto se le pagó a cada proveedor en el mes
  // Reenvía a la planilla todo lo que la app tiene de este mes (corrige días que faltan o están mal)
  const actualizarPlanilla = async () => {
    setActualizando(true);
    try {
      const n = await enviarMes({ monthName, year, dias: daysData, gastosFijos: listaFijos });
      const que = `${n} ${n === 1 ? 'día' : 'días'}${listaFijos ? ' y los gastos fijos' : ''}`;
      avisar(`Planilla de ${monthName.toLowerCase()} enviada: ${que}.`);
    } catch {
      avisar('No se pudo enviar a la planilla. Revisá la conexión y probá de nuevo.', 'error');
    } finally {
      setActualizando(false);
    }
  };

  const porProveedor = useMemo(() => totalesPorProveedor(Object.values(daysData)), [daysData]);
  const proveedoresVisibles = porProveedor.slice(0, MAX_PROVEEDORES);
  const otros = porProveedor.slice(MAX_PROVEEDORES);

  const rendimientoNeto = animatedTotals.ventas - animatedTotals.gastos - fixedExpenses;
  const gastoPorcentaje = monthlyTotals.ventas > 0 ? Math.min((monthlyTotals.gastos / monthlyTotals.ventas) * 100, 100) : 0;
  const textoCargados = diasCargados === 0
    ? 'Ningún día cargado'
    : `${diasCargados} ${diasCargados === 1 ? 'día cargado' : 'días cargados'} de ${monthNumber.daysInMonth}`;

  if (variante === 'mini') {
    return (
      <button type="button" className="mes-mini" onClick={() => onElegir && onElegir(month)} aria-label={`${monthName}: ${textoCargados}. Abrir el mes`}>
        <span className="mes-mini-nombre">{monthName}</span>
        <span className="mes-mini-cuenta">{diasCargados > 0 ? `${diasCargados} días` : 'Sin cargar'}</span>
        <span className="mes-mini-grilla">{renderDias(true)}</span>
      </button>
    );
  }

  return (
    <section className="mes" aria-labelledby={`mes-${month}-${year}`}>
      <div className="mes-cabecera">
        <div>
          <h2 id={`mes-${month}-${year}`}>{fullMonthName}</h2>
          <p className="mes-cargados">{textoCargados}</p>
        </div>
        <div className="mes-flechas">
          <button type="button" className="btn-flecha" onClick={onAnterior} aria-label="Mes anterior">
            <IconoAnterior />
          </button>
          <button type="button" className="btn-flecha" onClick={onSiguiente} aria-label="Mes siguiente">
            <IconoSiguiente />
          </button>
        </div>
      </div>

      <div className="calendario">
        {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
          <span key={i} className="dia-semana" aria-hidden="true">{d}</span>
        ))}
        {renderDias(false)}
      </div>

      {canSeeAll && (
        <div className="resumen">
          <button
            type="button"
            className="resumen-toggle"
            aria-expanded={showTotals}
            onClick={() => { playPop(); setShowTotals(!showTotals); }}
          >
            {showTotals ? 'Ocultar el resumen' : `Ver el resumen de ${monthName.toLowerCase()}`}
          </button>

          {showTotals && (
            <div className="cuenta resumen-cuenta">
              <dl>
                <div><dt>Ventas</dt><dd className="positivo">${formatNumber(animatedTotals.ventas) || 0}</dd></div>
                <div><dt>− Gastos de los días</dt><dd>${formatNumber(animatedTotals.gastos) || 0}</dd></div>
                <div>
                  <dt>
                    − Gastos fijos
                    <button type="button" className="btn-texto" onClick={() => { playPop(); setShowFixedModal(true); }}>
                      Editar
                    </button>
                  </dt>
                  <dd>${formatNumber(fixedExpenses) || 0}</dd>
                </div>
                <div className="cuenta-total">
                  <dt>Neto</dt>
                  <dd className={rendimientoNeto >= 0 ? 'positivo' : 'negativo'}>${formatNumber(rendimientoNeto) || 0}</dd>
                </div>
              </dl>
              <div className="barra-gasto" role="img" aria-label={`Los gastos de los días son el ${gastoPorcentaje.toFixed(0)} % de las ventas`}>
                <div className={gastoPorcentaje > 80 ? 'alto' : ''} style={{ width: `${gastoPorcentaje}%` }} />
              </div>
              <p className="barra-gasto-texto">
                {monthlyTotals.ventas > 0
                  ? `Los gastos de los días son el ${gastoPorcentaje.toFixed(0)} % de las ventas`
                  : 'Todavía no hay ventas cargadas este mes'}
              </p>
              {porProveedor.length > 0 && (
                <div className="por-proveedor">
                  <p className="cuenta-titulo">Gastos por proveedor</p>
                  <dl>
                    {proveedoresVisibles.map((p) => (
                      <div key={p.nombre}>
                        <dt>
                          {p.nombre}
                          <span className="veces">{p.veces === 1 ? '1 vez' : `${p.veces} veces`}</span>
                        </dt>
                        <dd>${formatNumber(p.total)}</dd>
                      </div>
                    ))}
                    {otros.length > 0 && (
                      <div>
                        <dt>
                          Otros
                          <span className="veces">{otros.length} proveedores</span>
                        </dt>
                        <dd>${formatNumber(otros.reduce((a, p) => a + p.total, 0))}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}
              {hayPlanilla() && (
                <button type="button" className="btn-secundario" onClick={actualizarPlanilla} disabled={actualizando}>
                  <IconoActualizar width={18} height={18} /> {actualizando ? "Enviando…" : "Actualizar la planilla"}
                </button>
              )}
              {SHEET_URL && (
                <button type="button" className="btn-secundario" onClick={() => { playPop(); window.open(SHEET_URL, '_blank'); }}>
                  <IconoPlanilla width={18} height={18} /> Abrir la planilla de Google
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {showFixedModal && (
        <MonthlyExpenses
          monthName={monthName}
          month={month}
          year={year}
          onClose={() => setShowFixedModal(false)}
          onRefresh={loadFixedExpenses}
        />
      )}
    </section>
  );
}
