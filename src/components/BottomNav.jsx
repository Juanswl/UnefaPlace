/**
- BottomNav.jsx
- Barra de navegación inferior fija estilo app nativa (Threads-inspired).
- 4 botones: Inicio (/), Mensajes (/messages), Publicar (abre modal), Perfil (/profile).
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Home, MessageCircle, Plus, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getTotalUnreadCount,
  subscribeToInbox,
  DM_UPDATED_EVENT,
} from '../services/dmService';

export default function BottomNav({ onCreatePost }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [unreadDmCount, setUnreadDmCount] = useState(0);
  const dmRefreshTimerRef = useRef(null);

  const fetchUnreadDms = useCallback(async () => {
    if (!user?.id) {
      setUnreadDmCount(0);
      return;
    }
    try {
      const count = await getTotalUnreadCount();
      setUnreadDmCount(count);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error consultando mensajes no leídos:', err);
      }
    }
  }, [user?.id]);

  useEffect(() => {
    fetchUnreadDms();
  }, [fetchUnreadDms, location.pathname]);

  useEffect(() => {
    if (!user?.id) return;

    const scheduleRefresh = () => {
      if (dmRefreshTimerRef.current) clearTimeout(dmRefreshTimerRef.current);
      dmRefreshTimerRef.current = setTimeout(() => {
        fetchUnreadDms();
      }, 200);
    };

    const unsubscribe = subscribeToInbox(user.id, scheduleRefresh);
    window.addEventListener(DM_UPDATED_EVENT, scheduleRefresh);

    return () => {
      unsubscribe();
      window.removeEventListener(DM_UPDATED_EVENT, scheduleRefresh);
      if (dmRefreshTimerRef.current) clearTimeout(dmRefreshTimerRef.current);
    };
  }, [user?.id, fetchUnreadDms]);

  const isActive = (path) => location.pathname === path;
  const isMessagesActive = location.pathname.startsWith('/messages');

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#0A0A0A]/90 lg:hidden">
      <div className="mx-auto flex h-16 max-w-lg items-center justify-around px-2 sm:px-4">
        {/* Inicio */}
        <button
          type="button"
          onClick={() => navigate('/')}
          className={`flex min-w-14.5 touch-manipulation select-none flex-col items-center justify-center gap-0.5 py-1 transition-all duration-150 active:scale-95 ${
            isActive('/')
              ? 'text-[#0B2545] dark:text-zinc-100'
              : 'text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200'
          }`}
          aria-label="Inicio"
        >
          <Home
            key={isActive('/') ? 'home-active' : 'home-inactive'}
            size={21}
            strokeWidth={isActive('/') ? 2.4 : 1.8}
            className={isActive('/') ? 'animate-micro-pop' : ''}
          />
          <span className="whitespace-nowrap text-[10px] font-semibold">Inicio</span>
        </button>

        {/* Mensajes */}
        <button
          type="button"
          onClick={() => navigate('/messages')}
          className={`flex min-w-14.5 touch-manipulation select-none flex-col items-center justify-center gap-0.5 py-1 transition-all duration-150 active:scale-95 ${
            isMessagesActive
              ? 'text-[#0B2545] dark:text-zinc-100'
              : 'text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200'
          }`}
          aria-label="Mensajes"
        >
          <span className="relative inline-flex">
            <MessageCircle
              key={isMessagesActive ? 'dm-active' : 'dm-inactive'}
              size={21}
              strokeWidth={isMessagesActive ? 2.4 : 1.8}
              className={isMessagesActive ? 'animate-micro-pop' : ''}
            />
            {unreadDmCount > 0 && (
              <span
                key={unreadDmCount}
                className="absolute -right-2 -top-1.5 flex h-4 min-w-4 animate-micro-pop items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white ring-2 ring-white dark:ring-[#0A0A0A]"
              >
                {unreadDmCount > 9 ? '9+' : unreadDmCount}
              </span>
            )}
          </span>
          <span className="whitespace-nowrap text-[10px] font-semibold">Mensajes</span>
        </button>

        {/* Botón Publicar sobrio y moderno */}
        <button
          type="button"
          onClick={onCreatePost}
          className="flex touch-manipulation select-none items-center justify-center gap-1 rounded-full bg-[#0B2545] px-4 py-2 text-white transition-all duration-150 hover:bg-blue-900 active:scale-95 dark:bg-blue-600 dark:hover:bg-blue-500"
          aria-label="Publicar"
        >
          <Plus size={18} strokeWidth={2.5} className="text-amber-400" />
          <span className="whitespace-nowrap text-xs font-semibold">Publicar</span>
        </button>

        {/* Perfil */}
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className={`flex min-w-14.5 touch-manipulation select-none flex-col items-center justify-center gap-0.5 py-1 transition-all duration-150 active:scale-95 ${
            isActive('/profile')
              ? 'text-[#0B2545] dark:text-zinc-100'
              : 'text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200'
          }`}
          aria-label="Perfil"
        >
          <User
            key={isActive('/profile') ? 'profile-active' : 'profile-inactive'}
            size={21}
            strokeWidth={isActive('/profile') ? 2.4 : 1.8}
            className={isActive('/profile') ? 'animate-micro-pop' : ''}
          />
          <span className="whitespace-nowrap text-[10px] font-semibold">Perfil</span>
        </button>
      </div>
    </nav>
  );
}