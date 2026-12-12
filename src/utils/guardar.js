// Con la caché persistente de Firestore, setDoc queda guardado en el dispositivo al instante,
// pero la promesa recién se resuelve cuando el servidor confirma. Sin señal eso puede tardar
// horas: si no confirma enseguida, se da por guardado en el celu (se sube solo después).
export async function guardarConEspera(promesa, ms = 4000) {
  let espera;
  const tiempo = new Promise((resolve) => {
    espera = setTimeout(() => resolve("local"), ms);
  });
  try {
    return await Promise.race([promesa.then(() => "servidor"), tiempo]);
  } finally {
    clearTimeout(espera);
  }
}
