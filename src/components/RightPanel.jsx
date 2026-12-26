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
import Avatar from './Avatar';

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
    <aside className="hidden xl:block w-[340px] shrink-0 sticky top-0 h-screen overflow-y-auto px-5 py-3 space-y-4">
      {/* Barra de búsqueda pill estilo X */}
      <div className="relative">
        <Search
          size={16}
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#536471] dark:text-[#71767B]"
        />
        <input
          type="text"
          value={searchInput}
          onChange={(e) => handleSearchInput(e.target.value)}
          placeholder="Buscar en UnefaPlace"
          className="w-full rounded-full border border-transparent bg-[#EFF3F4] py-2.5 pl-11 pr-9 text-sm text-[#0F1419] placeholder:text-[#536471] outline-none transition-colors focus:border-[#1D9BF0] focus:bg-white dark:bg-[#202327] dark:text-[#E7E9EA] dark:placeholder:text-[#71767B] dark:focus:border-[#1D9BF0] dark:focus:bg-black"
        />
        {searchInput && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-[#1D9BF0] p-1 text-white transition-opacity hover:opacity-90"
            aria-label="Limpiar búsqueda"
          >
            <X size={12} />
          </button>
        )}
      </div>

      {/* Categorías Rápidas / Temas en la UNEFA */}
      <div className="rounded-2xl border border-[#EFF3F4] bg-[#F7F9F9] p-4 dark:border-[#2F3336] dark:bg-[#16181C]">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles size={16} className="text-[#1D9BF0]" />
          <h3 className="text-[15px] font-bold text-[#0F1419] dark:text-[#E7E9EA]">
            Temas en la UNEFA
          </h3>
        </div>
        <div className="flex flex-wrap gap-2">
          {categorias.map((cat) => {
            const active = selectedCategory === cat && location.pathname === '/';
            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryClick(cat)}
                className={`touch-manipulation select-none rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#1D9BF0] text-white'
                    : 'bg-white text-[#0F1419] ring-1 ring-[#EFF3F4] hover:bg-[#0F1419]/[0.05] dark:bg-black/60 dark:text-[#E7E9EA] dark:ring-[#2F3336] dark:hover:bg-white/[0.06]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Estudiantes Activos */}
      <div className="overflow-hidden rounded-2xl border border-[#EFF3F4] bg-[#F7F9F9] dark:border-[#2F3336] dark:bg-[#16181C]">
        <div className="flex items-center gap-2 px-4 pb-2 pt-3.5">
          <Users size={16} className="text-[#1D9BF0]" />
          <h3 className="text-[15px] font-bold text-[#0F1419] dark:text-[#E7E9EA]">
            Estudiantes Activos
          </h3>
        </div>

        {loadingUsers ? (
          <div className="space-y-3 p-4 pt-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex animate-pulse items-center gap-2.5">
                <div className="h-10 w-10 rounded-full bg-[#EFF3F4] dark:bg-[#2F3336]" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-2/3 rounded bg-[#EFF3F4] dark:bg-[#2F3336]" />
                  <div className="h-2.5 w-1/2 rounded bg-[#EFF3F4]/70 dark:bg-[#2F3336]/70" />
                </div>
              </div>
            ))}
          </div>
        ) : recentUsers.length === 0 ? (
          <p className="px-4 pb-4 pt-1 text-xs text-[#536471] dark:text-[#71767B]">
            Aún no hay estudiantes registrados.
          </p>
        ) : (
          <div className="pb-1.5">
            {[...recentUsers]
              .sort((a, b) => Number(isUserOnline(b.id)) - Number(isUserOnline(a.id)))
              .map((student) => {
                const online = isUserOnline(student.id);
                return (
                  <Link
                    key={student.id}
                    to={`/profile/${student.username}`}
                    className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[#0F1419]/[0.03] dark:hover:bg-white/[0.03]"
                  >
                    <div className="relative shrink-0">
                      <Avatar
                        src={student.avatar_url}
                        name={student.full_name}
                        sizeClass="h-10 w-10"
                        textClass="text-xs"
                      />
                      {online && (
                        <span
                          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-[#F7F9F9] dark:ring-[#16181C]"
                          title="En línea"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#0F1419] dark:text-[#E7E9EA]">
                        {student.full_name}
                      </p>
                      <p className="truncate text-xs text-[#536471] dark:text-[#71767B]">
                        @{student.username} · {formatSemester(student.semester)}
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
