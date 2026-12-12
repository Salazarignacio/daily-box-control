import { useState, useContext, useEffect, useCallback } from 'react';
import DayContainer from '../DayContainer/DayContainer'
import { useParams, useNavigate } from 'react-router-dom';
import { DateTime } from 'luxon';
import { ThemeContext } from '../../App';
import { motion } from 'framer-motion';
import { useAuth } from '../../context/useAuth';
import { componentsQuantity } from '../../utils/dias';
import { IconoAnterior, IconoSiguiente } from '../Iconos';

// Audio effects using Web Audio API (No external files needed)
const playClick = () => {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(600, audioCtx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.05);

    gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.05);

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.start();
    oscillator.stop(audioCtx.currentTime + 0.05);
  } catch (e) {
    console.log('Audio API not supported');
  }
};

export default function MonthsContainer() {
  const { logout, user, isAuthEnabled } = useAuth();
  const { yearId } = useParams();
  const navigate = useNavigate();
  const [activeView, setActiveView] = useState('day'); 
  const currentYear = parseInt(yearId);
  const { isModalOpen } = useContext(ThemeContext);

  const [navDate, setNavDate] = useState(DateTime.now());
  const today = DateTime.now();
  const [autoOpenToday, setAutoOpenToday] = useState(false);
  const [touchStart, setTouchStart] = useState(null);
  const [touchEnd, setTouchEnd] = useState(null);
  const [animationClass, setAnimationClass] = useState('');


  const handleOpenToday = useCallback(() => {
    playClick();
    setActiveView('day');
    setNavDate(DateTime.now());
    setAutoOpenToday(true);
    setTimeout(() => setAutoOpenToday(false), 100);
  }, []);

  const irAlAnio = (y) => navigate(`/months/${y}`);

  // Desde la vista Año, tocar un mes lo abre en la vista Mes
  const abrirMes = (mes) => {
    playClick();
    setNavDate(DateTime.local(currentYear, mes, 1));
    setActiveView('day');
    window.scrollTo(0, 0);
  };

  // Forma funcional de setNavDate: dos flechas seguidas avanzan dos meses
  // (antes las dos partían del mismo navDate y se avanzaba uno solo)
  const nextMonth = useCallback(() => {
    if (isModalOpen) return;
    playClick();
    setAnimationClass('slide-left');
    setTimeout(() => {
      setNavDate((d) => d.plus({ months: 1 }));
      setAnimationClass('slide-in-right');
    }, 200);
  }, [isModalOpen]);

  const prevMonth = useCallback(() => {
    if (isModalOpen) return;
    playClick();
    setAnimationClass('slide-right');
    setTimeout(() => {
      setNavDate((d) => d.minus({ months: 1 }));
      setAnimationClass('slide-in-left');
    }, 200);
  }, [isModalOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (isModalOpen) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const key = e.key.toLowerCase();
      if (key === 'd') { handleOpenToday(); }
      if (key === 'm') { playClick(); setActiveView('day'); }
      if (key === 'a') { playClick(); setActiveView('year'); }
      if (activeView === 'day') {
        if (e.key === 'ArrowLeft') prevMonth();
        if (e.key === 'ArrowRight') nextMonth();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeView, isModalOpen, handleOpenToday, nextMonth, prevMonth]);

  // La vista Año usa una columna más ancha en la compu (ver index.css)
  useEffect(() => {
    document.body.classList.toggle('vista-anio', activeView === 'year');
    return () => document.body.classList.remove('vista-anio');
  }, [activeView]);

  const minSwipeDistance = 50;

  const onTouchStart = (e) => {
    if (isModalOpen) return;
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e) => {
    if (isModalOpen) return;
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (isModalOpen) return;
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;
    if (isLeftSwipe) nextMonth();
    if (isRightSwipe) prevMonth();
  };

  const renderActiveView = () => {
    if (activeView === 'year') {
      return (
        <section className="anio" aria-labelledby="anio-titulo">
          <div className="mes-cabecera">
            <h2 id="anio-titulo">{currentYear}</h2>
            <div className="mes-flechas">
              <button type="button" className="btn-flecha" onClick={() => irAlAnio(currentYear - 1)} aria-label="Año anterior">
                <IconoAnterior />
              </button>
              <button type="button" className="btn-flecha" onClick={() => irAlAnio(currentYear + 1)} aria-label="Año siguiente">
                <IconoSiguiente />
              </button>
            </div>
          </div>
          <div className="anio-grilla">
            {componentsQuantity(12).map((mes) => (
              <DayContainer key={`${mes}-${currentYear}`} month={mes} year={currentYear} variante="mini" onElegir={abrirMes} />
            ))}
          </div>
        </section>
      );
    }

    return (
      <div
        className={`vista-mes ${animationClass}`}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <DayContainer
          key={`${navDate.month}-${navDate.year}`}
          month={navDate.month}
          year={navDate.year}
          autoOpenToday={navDate.month === today.month && navDate.year === today.year ? autoOpenToday : false}
          onAnterior={prevMonth}
          onSiguiente={nextMonth}
        />
      </div>
    );
  };

  const pestania = (vista, texto) => (
    <button
      type="button"
      role="tab"
      aria-selected={activeView === vista}
      onClick={() => { playClick(); setActiveView(vista); }}
      className={`pestania ${activeView === vista ? 'activa' : ''}`}
    >
      {activeView === vista && (
        <motion.span
          layoutId="pestania-activa"
          className="pestania-fondo"
          transition={{ type: "spring", stiffness: 500, damping: 38 }}
        />
      )}
      <span className="pestania-texto">{texto}</span>
    </button>
  );

  const hoyTexto = today.toFormat("cccc d 'de' LLLL");

  return (
    <div className="app">
      <header className="barra">
        <span className="marca">Caja diaria</span>
        {isAuthEnabled && user && (
          <div className="sesion">
            <span className="sesion-nombre">{user.email?.split('@')[0]}</span>
            <button type="button" onClick={logout} className="btn-texto">Salir</button>
          </div>
        )}
      </header>

      <nav className="pestanias" role="tablist" aria-label="Vista">
        {pestania('day', 'Mes')}
        {pestania('year', 'Año')}
      </nav>

      <main className={activeView === 'year' ? 'contenido contenido-anio' : 'contenido'}>
        {renderActiveView()}
      </main>

      <div className="accion-hoy">
        <button type="button" className="btn-hoy" onClick={handleOpenToday}>
          <span className="btn-hoy-texto">Cargar el día de hoy</span>
          <span className="btn-hoy-fecha">{hoyTexto}</span>
        </button>
      </div>
    </div>
  );
}
