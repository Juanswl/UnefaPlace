/**
 * RightPanel.jsx
 * Panel lateral derecho informativo para pantallas grandes (xl:block).
 * Incluye barra de búsqueda integrada, categorías rápidas y estudiantes activos.
 */
import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Search, X, Sparkles, Users } from 'lucide-react';
import { categorias, formatSemester } from '../lib/constants';
import { getRecentProfiles } from '../services/authService';
import { usePresence } from '../context/PresenceContext';

export default function RightPanel({
  searchInput,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isUserOnline } = usePresence();
  const [recentUsers, setRecentUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);

  useEffect(() => {
    let active = true;
    getRecentProfiles(5)
      .then((data) => {
        if (active) setRecentUsers(data);
      })
      .catch((err) => console.error('Error cargando estudiantes activos:', err))
      .finally(() => {
        if (active) setLoadingUsers(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSearchInput = (value) => {
    onSearchChange(value);
    if (location.pathname !== '/' && value.trim()) {
      navigate('/');
    }
  };

  const handleCategoryClick = (cat) => {
    onCategoryChange(cat);
    if (location.pathname !== '/') {
      navigate('/');
    }
  };

  return (
    <aside className="hidden xl:block w-80 shrink-0 sticky top-0 h-screen overflow-y-auto p-4 space-y-4">
      {/* Barra de búsqueda integrada */}
      <div className="relative">
        <Search
          size={16}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500"
        />
        <input
          type="text"
          value={searchInput}
          onChange={(e) => handleSearchInput(e.target.value)}
          placeholder="Buscar apuntes, avisos o estudiantes..."
          className="w-full rounded-xl border border-slate-200/80 bg-white py-2.5 pl-9 pr-8 text-sm text-slate-800 placeholder-slate-400 shadow-sm outline-none transition-colors focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-zinc-800/90 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder-zinc-500 dark:focus:border-blue-500 dark:focus:ring-blue-950"
        />
        {searchInput && (
          <button
            onClick={() => onSearchChange('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            aria-label="Limpiar búsqueda"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Categorías Rápidas / Temas en la UNEFA */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-zinc-800/90 dark:bg-zinc-900">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles size={16} className="text-amber-500 dark:text-amber-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">Temas en la UNEFA</h3>
        </div>
        <div className="flex flex-wrap gap-2">
          {categorias.map((cat) => {
            const active = selectedCategory === cat && location.pathname === '/';
            return (
              <button
                key={cat}
                onClick={() => handleCategoryClick(cat)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#0B2545] text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700/80'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Estudiantes Activos */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-zinc-800/90 dark:bg-zinc-900">
        <div className="mb-3 flex items-center gap-2">
          <Users size={16} className="text-blue-800 dark:text-blue-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">Estudiantes Activos</h3>
        </div>

        {loadingUsers ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex animate-pulse items-center gap-2.5">
                <div className="h-9 w-9 rounded-full bg-slate-200 dark:bg-zinc-800" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-2/3 rounded bg-slate-200 dark:bg-zinc-800" />
                  <div className="h-2.5 w-1/2 rounded bg-slate-100 dark:bg-zinc-800/60" />
                </div>
              </div>
            ))}
          </div>
        ) : recentUsers.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-zinc-500">Aún no hay estudiantes registrados.</p>
        ) : (
          <div className="space-y-1">
            {[...recentUsers]
              .sort((a, b) => Number(isUserOnline(b.id)) - Number(isUserOnline(a.id)))
              .map((student) => {
                const online = isUserOnline(student.id);
                return (
                  <Link
                    key={student.id}
                    to={`/profile/${student.username}`}
                    className="flex items-center gap-2.5 rounded-xl p-1.5 transition-colors hover:bg-slate-50 dark:hover:bg-zinc-800/70"
                  >
                    <div className="relative shrink-0">
                      <img
                        src={student.avatar_url}
                        alt={student.full_name}
                        className="h-9 w-9 rounded-full bg-slate-200 object-cover dark:bg-zinc-800"
                      />
                      {online && (
                        <span
                          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-zinc-900"
                          title="En línea"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-zinc-100">
                        {student.full_name}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                        @{student.username} · {student.career} • {formatSemester(student.semester)}
                      </p>
                    </div>
                  </Link>
                );
              })}
          </div>
        )}
      </div>
    </aside>
  );
}
