/**
 * Register.jsx
 * Página de registro con campos universitarios y diseño responsive:
 * compacto en móvil y pantalla dividida elegante en escritorio.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, Mail, Lock, User, BookOpen, GraduationCap, AtSign } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { carreras, semestres } from '../lib/constants';
import AppLogo from '../components/AppLogo';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    nombre: '',
    username: '',
    correo: '',
    password: '',
    carrera: '',
    semestre: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.nombre || !form.username || !form.correo || !form.password || !form.carrera || !form.semestre) {
      setError('Todos los campos son obligatorios');
      return;
    }

    setLoading(true);
    try {
      await register(form);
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
        <div className="hidden lg:flex flex-col justify-between bg-linear-to-br from-[#1E3A8A] via-[#13315C] to-[#0B2545] p-10 text-white">
          <AppLogo variant="full" theme="dark" size={44} />

          <div className="space-y-4">
            <h2 className="text-3xl font-extrabold leading-tight">
              Forma parte del campus digital.
            </h2>
            <p className="text-sm leading-relaxed text-blue-100">
              Crea tu perfil estudiantil, comparte material de estudio y mantente al día con tu comunidad universitaria.
            </p>
          </div>

          <p className="text-xs text-blue-200/80">
            UNEFA · Red Social Universitaria
          </p>
        </div>

        {/* Panel derecho: Formulario */}
        <div className="lg:p-8">
          {/* Logo y título (móvil) */}
          <div className="mb-6 flex flex-col items-center text-center lg:hidden">
            <AppLogo variant="icon" size={54} className="mb-2.5 rounded-2xl shadow-md" />
            <h1 className="text-3xl font-extrabold tracking-tight text-[#0B2545] dark:text-zinc-100">
              Unefa<span className="font-semibold text-amber-600 dark:text-amber-400">Place</span>
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">Únete a la comunidad</p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 lg:border-0 lg:p-0 lg:shadow-none"
          >
            <h2 className="text-xl font-bold text-slate-900 dark:text-zinc-100">Crear Cuenta</h2>

            {/* Nombre completo */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300">Nombre completo</label>
              <div className="relative">
                <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                <input
                  type="text"
                  value={form.nombre}
                  onChange={(e) => updateField('nombre', e.target.value)}
                  placeholder="María García"
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-400 dark:focus:border-blue-500 dark:focus:bg-zinc-800 dark:focus:ring-blue-950"
                />
              </div>
            </div>

            {/* Username */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300">Nombre de usuario</label>
              <div className="relative">
                <AtSign size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                <input
                  type="text"
                  value={form.username}
                  onChange={(e) => updateField('username', e.target.value.toLowerCase().replace(/\s/g, ''))}
                  placeholder="mariagarcia"
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-400 dark:focus:border-blue-500 dark:focus:bg-zinc-800 dark:focus:ring-blue-950"
                />
              </div>
            </div>

            {/* Correo */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300">Correo institucional</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                <input
                  type="email"
                  value={form.correo}
                  onChange={(e) => updateField('correo', e.target.value)}
                  placeholder="tu.correo@unefa.edu.ve"
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-400 dark:focus:border-blue-500 dark:focus:bg-zinc-800 dark:focus:ring-blue-950"
                />
              </div>
            </div>

            {/* Contraseña */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300">Contraseña</label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => updateField('password', e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  required
                  minLength={6}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-400 dark:focus:border-blue-500 dark:focus:bg-zinc-800 dark:focus:ring-blue-950"
                />
              </div>
            </div>

            {/* Carrera y Semestre en 2 columnas en sm+ */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300">Carrera</label>
                <div className="relative">
                  <BookOpen size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                  <select
                    value={form.carrera}
                    onChange={(e) => updateField('carrera', e.target.value)}
                    required
                    className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:border-blue-500 dark:focus:bg-zinc-800 dark:focus:ring-blue-950"
                  >
                    <option value="">Carrera</option>
                    {carreras.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300">Semestre</label>
                <div className="relative">
                  <GraduationCap size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                  <select
                    value={form.semestre}
                    onChange={(e) => updateField('semestre', e.target.value)}
                    required
                    className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:border-blue-500 dark:focus:bg-zinc-800 dark:focus:ring-blue-950"
                  >
                    <option value="">Semestre</option>
                    {semestres.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {error && <p className="text-sm text-red-500 dark:text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0B2545] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <UserPlus size={16} />
              {loading ? 'Creando cuenta...' : 'Crear Cuenta'}
            </button>

            <p className="text-center text-xs text-slate-500 dark:text-zinc-400">
              ¿Ya tienes cuenta?{' '}
              <Link to="/login" className="font-semibold text-blue-700 hover:underline dark:text-blue-400">
                Inicia sesión
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
