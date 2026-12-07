/**
 * Login.jsx
 * Página de inicio de sesión con presentación responsive:
 * tarjeta compacta en móvil y pantalla dividida elegante con branding en escritorio.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, Mail, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AppLogo from '../components/AppLogo';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(correo, password);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8 dark:bg-[#0A0A0A]">
      <div className="w-full max-w-sm lg:grid lg:max-w-4xl lg:grid-cols-2 lg:overflow-hidden lg:rounded-3xl lg:border lg:border-slate-200 lg:bg-white lg:shadow-xl dark:lg:border-zinc-800 dark:lg:bg-zinc-900">
        {/* Panel izquierdo institucional (solo escritorio) */}
        <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-[#1E3A8A] via-[#13315C] to-[#0B2545] p-10 text-white">
          <AppLogo variant="full" theme="dark" size={44} />

          <div className="space-y-4">
            <h2 className="text-3xl font-extrabold leading-tight">
              Tu comunidad universitaria conectada.
            </h2>
            <p className="text-sm leading-relaxed text-blue-100">
              Comparte apuntes, entérate de los avisos académicos, resuelve dudas y conecta con estudiantes de tu carrera.
            </p>
          </div>

          <p className="text-xs text-blue-200/80">
            UNEFA · Red Social Universitaria
          </p>
        </div>

        {/* Panel derecho: Formulario */}
        <div className="lg:p-10">
          {/* Logo y título (móvil) */}
          <div className="mb-8 flex flex-col items-center text-center lg:hidden">
            <AppLogo variant="icon" size={60} className="mb-3 rounded-2xl shadow-md" />
            <h1 className="text-3xl font-extrabold tracking-tight text-[#0B2545] dark:text-zinc-100">
              Unefa<span className="font-semibold text-amber-600 dark:text-amber-400">Place</span>
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">Tu comunidad universitaria</p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 lg:border-0 lg:p-0 lg:shadow-none"
          >
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-zinc-100">Iniciar Sesión</h2>
              <p className="mt-0.5 hidden text-xs text-slate-500 dark:text-zinc-400 lg:block">
                Ingresa con tu correo institucional para continuar
              </p>
            </div>

            {/* Correo */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300">
                Correo institucional
              </label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                <input
                  type="email"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  placeholder="tu.correo@unefa.edu.ve"
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition-colors focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500 dark:focus:border-blue-500 dark:focus:bg-zinc-800 dark:focus:ring-blue-950"
                />
              </div>
            </div>

            {/* Contraseña */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300">
                Contraseña
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition-colors focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500 dark:focus:border-blue-500 dark:focus:bg-zinc-800 dark:focus:ring-blue-950"
                />
              </div>
            </div>

            {error && <p className="text-sm text-red-500 dark:text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0B2545] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <LogIn size={16} />
              {loading ? 'Ingresando...' : 'Ingresar'}
            </button>

            <p className="text-center text-xs text-slate-500 dark:text-zinc-400">
              ¿No tienes cuenta?{' '}
              <Link to="/register" className="font-semibold text-blue-700 hover:underline dark:text-blue-400">
                Regístrate aquí
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
