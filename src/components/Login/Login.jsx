import { useState } from 'react';
import { auth } from '../../components/SendData/fbConfig';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await signInWithEmailAndPassword(auth, email, password);
      navigate('/');
    } catch (err) {
      setError('No se pudo entrar. Revisá el email, la contraseña y la conexión.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login">
      <div className="login-tarjeta">
        <h1>Caja diaria</h1>
        <p className="login-sub">Entrá con la cuenta del comercio.</p>

        <form onSubmit={handleLogin} className="login-form">
          <label className="login-campo">
            <span>Email</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="nombre@correo.com"
            />
          </label>

          <label className="login-campo">
            <span>Contraseña</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>

          {error && <p className="login-error" role="alert">{error}</p>}

          <button className="btn-guardar" type="submit" disabled={loading}>
            {loading ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </div>
    </main>
  );
}
