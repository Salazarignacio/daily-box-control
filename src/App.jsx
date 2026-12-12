import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import MonthsContainer from "./components/MonthContainer/MonthContainer";
import { createContext, useState, useEffect } from "react";
import { DateTime } from "luxon";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/Login/ProtectedRoute";
import Login from "./components/Login/Login";
import ControlesTema from "./components/ControlesTema/ControlesTema";
import Aviso from "./components/Aviso/Aviso";
import { dentroDelPos, temaInicial, temaElegido, guardarTema, aplicarPaleta } from "./utils/tema";

export const ThemeContext = createContext();

function App() {
  // Dentro del POS manda el POS; abierta directo, se usa lo guardado o el modo del sistema
  const [isDarkMode, setIsDarkMode] = useState(temaInicial);
  const [enPos] = useState(dentroDelPos);

  const cambiarTema = () => {
    setIsDarkMode((oscuro) => {
      guardarTema(!oscuro);
      return !oscuro;
    });
  };

  const [isModalOpen, setIsModalOpen] = useState(false);

  // Con un formulario abierto, la página de atrás no se desplaza
  useEffect(() => {
    document.body.classList.toggle("con-hoja", isModalOpen);
  }, [isModalOpen]);

  // Escuchar mensajes del POS para cambiar tema y paleta de colores en el momento
  useEffect(() => {
    const handleMessage = (e) => {
      if (e.data && e.data.type === "THEME_CHANGE") {
        if (e.data.theme) setIsDarkMode(e.data.theme === "dark");
        if (e.data.paleta) aplicarPaleta(e.data.paleta);
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    
    const handleChange = (e) => {
      // Se sigue el modo del sistema solo si nadie eligió el tema a mano
      if (!temaElegido()) {
        setIsDarkMode(e.matches);
      }
    };

    mediaQuery.addEventListener('change', handleChange);

    if (isDarkMode) {
      document.body.classList.add('dark-mode');
      document.body.classList.remove('light-mode');
      document.documentElement.style.colorScheme = 'dark';
    } else {
      document.body.classList.add('light-mode');
      document.body.classList.remove('dark-mode');
      document.documentElement.style.colorScheme = 'light';
    }
    // Barra del navegador del celular del mismo color que el fondo
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', getComputedStyle(document.body).getPropertyValue('--fondo').trim() || '#ffffff');

    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [isDarkMode]);
  
  // Obtenemos el año actual automáticamente
  const currentYear = DateTime.now().year;

  // Variable de entorno para manejar el login (por defecto false si no existe)
  const isAuthEnabled = import.meta.env.VITE_ENABLE_AUTH === 'true';

  const renderProtected = (element) => {
    return isAuthEnabled ? <ProtectedRoute>{element}</ProtectedRoute> : element;
  };

  return (
    <AuthProvider>
      <ThemeContext.Provider value={{ isDarkMode, isModalOpen, setIsModalOpen }}>
        {!enPos && <ControlesTema isDarkMode={isDarkMode} onCambiarTema={cambiarTema} />}
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            
            <Route path="/" element={
              renderProtected(<Navigate to={`/months/${currentYear}`} replace />)
            } />
            
            <Route exact path="/months/:yearId" element={
              renderProtected(<MonthsContainer />)
            } />
          </Routes>
        </BrowserRouter>
        <Aviso />
      </ThemeContext.Provider>
    </AuthProvider>
  );
}

export default App;
