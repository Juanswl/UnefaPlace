/**
 * BottomNav.jsx
 * Barra de navegación inferior fija estilo app nativa (Threads-inspired).
 * 3 botones: Inicio (/), Publicar (abre modal), Perfil (/profile).
 */
import { useLocation, useNavigate } from 'react-router-dom';
import { Home, Plus, User } from 'lucide-react';

export default function BottomNav({ onCreatePost }) {
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (path) => location.pathname === path;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#0A0A0A]/90 lg:hidden">
      <div className="mx-auto flex h-16 max-w-lg items-center justify-around px-4">
        {/* Inicio */}
        <button
          onClick={() => navigate('/')}
          className={`flex min-w-[64px] flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
            isActive('/')
              ? 'text-[#0B2545] dark:text-zinc-100'
              : 'text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200'
          }`}
          aria-label="Inicio"
        >
          <Home size={22} strokeWidth={isActive('/') ? 2.4 : 1.8} />
          <span className="whitespace-nowrap text-[10px] font-semibold">Inicio</span>
        </button>

        {/* Botón central Publicar sobrio y moderno */}
        <button
          onClick={onCreatePost}
          className="flex items-center justify-center gap-1 rounded-full bg-[#0B2545] px-5 py-2 text-white shadow-sm transition-all hover:bg-blue-900 active:scale-95 dark:bg-blue-600 dark:hover:bg-blue-500"
          aria-label="Publicar"
        >
          <Plus size={19} strokeWidth={2.5} className="text-amber-400" />
          <span className="whitespace-nowrap text-xs font-semibold">Publicar</span>
        </button>

        {/* Perfil */}
        <button
          onClick={() => navigate('/profile')}
          className={`flex min-w-[64px] flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
            isActive('/profile')
              ? 'text-[#0B2545] dark:text-zinc-100'
              : 'text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200'
          }`}
          aria-label="Perfil"
        >
          <User size={22} strokeWidth={isActive('/profile') ? 2.4 : 1.8} />
          <span className="whitespace-nowrap text-[10px] font-semibold">Perfil</span>
        </button>
      </div>
    </nav>
  );
}
