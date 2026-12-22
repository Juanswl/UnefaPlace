/**
- Sidebar.jsx
- Barra lateral izquierda fija para pantallas de escritorio (lg:flex).
- Contiene AppLogo, navegación principal, botón de publicar y tarjeta de usuario.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Compass,
  Bell,
  MessageCircle,
  User,
  PlusCircle,
  LogOut,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import supabase from '../lib/supabaseClient';
import { getUnreadNotificationsCount } from '../services/notificationService';
import {
  getTotalUnreadCount,
  subscribeToInbox,
  DM_UPDATED_EVENT,
} from '../services/dmService';
import AppLogo from './AppLogo';
import InstallPWAButton from './InstallPWAButton';

export default function Sidebar({ onCreatePost, onExplore }) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadDmCount, setUnreadDmCount] = useState(0);
  const dmRefreshTimerRef = useRef(null);

  const fetchUnread = useCallback(async () => {
    if (!user) return;
    try {
      const count = await getUnreadNotificationsCount(user.id);
      setUnreadCount(count);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error consultando notificaciones:', err);
      }
    }
  }, [user]);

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
    fetchUnread();
    fetchUnreadDms();
  }, [fetchUnread, fetchUnreadDms, location.pathname]);

  useEffect(() => {
    const handler = () => fetchUnread();
    window.addEventListener('notifications-updated', handler);
    return () => window.removeEventListener('notifications-updated', handler);
  }, [fetchUnread]);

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

  // Suscripción en tiempo real a nuevas notificaciones
  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel(`sidebar-notifications-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          setUnreadCount((prev) => prev + 1);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error al cerrar sesión:', err);
      }
    }
  };

  const handleExploreClick = () => {
    if (location.pathname !== '/') {
      navigate('/');
    }
    if (onExplore) onExplore();
  };

  const navLinkClass = (active) =>
    `flex touch-manipulation select-none items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-[15px] font-semibold transition-all duration-150 active:scale-[0.98] ${
      active
        ? 'bg-blue-50 text-blue-900 dark:bg-zinc-800/90 dark:text-zinc-100'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100'
    }`;

  const isHomeActive = location.pathname === '/';
  const isMessagesActive = location.pathname.startsWith('/messages');
  const isNotificationsActive = location.pathname === '/notifications';
  const isProfileActive =
    location.pathname === '/profile' ||
    (user && location.pathname === `/profile/${user.username}`);

  return (
    <aside className="hidden h-screen w-64 shrink-0 sticky top-0 flex-col justify-between p-4 lg:flex">
      {/* Parte superior: Logo + Navegación + Botón Publicar */}
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <Link
            to="/"
            className="flex touch-manipulation select-none items-center transition-transform duration-150 active:scale-95"
          >
            <AppLogo variant="full" theme={isDark ? 'dark' : 'light'} size={38} />
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="touch-manipulation select-none rounded-full p-2 text-slate-500 transition-all duration-150 active:scale-90 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={isDark ? 'Modo claro' : 'Modo oscuro'}
          >
            <span key={isDark ? 'sb-sun' : 'sb-moon'} className="inline-flex animate-micro-pop">
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </span>
          </button>
        </div>

        <nav className="space-y-1">
          <Link to="/" className={navLinkClass(isHomeActive)}>
            <Home
              key={isHomeActive ? 'sb-home-active' : 'sb-home-inactive'}
              size={21}
              strokeWidth={isHomeActive ? 2.4 : 1.9}
              className={isHomeActive ? 'animate-micro-pop' : ''}
            />
            <span>Inicio</span>
          </Link>

          <button
            type="button"
            onClick={handleExploreClick}
            className={`w-full text-left ${navLinkClass(false)}`}
          >
            <Compass size={21} strokeWidth={1.9} />
            <span>Explorar</span>
          </button>

          <Link
            to="/messages"
            className={navLinkClass(isMessagesActive)}
          >
            <div className="relative">
              <MessageCircle
                key={isMessagesActive ? 'sb-dm-active' : 'sb-dm-inactive'}
                size={21}
                strokeWidth={isMessagesActive ? 2.4 : 1.9}
                className={isMessagesActive ? 'animate-micro-pop' : ''}
              />
              {unreadDmCount > 0 && (
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white dark:ring-[#0A0A0A]" />
              )}
            </div>
            <span>Mensajes</span>
            {unreadDmCount > 0 && (
              <span
                key={unreadDmCount}
                className="ml-auto animate-micro-pop rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-bold text-white"
              >
                {unreadDmCount > 99 ? '99+' : unreadDmCount}
              </span>
            )}
          </Link>

          <Link
            to="/notifications"
            className={navLinkClass(isNotificationsActive)}
          >
            <div className="relative">
              <Bell
                key={isNotificationsActive ? 'sb-notif-active' : 'sb-notif-inactive'}
                size={21}
                strokeWidth={isNotificationsActive ? 2.4 : 1.9}
                className={isNotificationsActive ? 'animate-micro-pop' : ''}
              />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white dark:ring-[#0A0A0A]" />
              )}
            </div>
            <span>Notificaciones</span>
            {unreadCount > 0 && (
              <span
                key={unreadCount}
                className="ml-auto animate-micro-pop rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-bold text-white"
              >
                {unreadCount}
              </span>
            )}
          </Link>

          <Link
            to="/profile"
            className={navLinkClass(isProfileActive)}
          >
            <User
              key={isProfileActive ? 'sb-profile-active' : 'sb-profile-inactive'}
              size={21}
              strokeWidth={location.pathname.startsWith('/profile') ? 2.4 : 1.9}
              className={isProfileActive ? 'animate-micro-pop' : ''}
            />
            <span>Mi Perfil</span>
          </Link>

          <InstallPWAButton variant="sidebar" />
        </nav>

        <button
          type="button"
          onClick={onCreatePost}
          className="flex w-full touch-manipulation select-none items-center justify-center gap-2 rounded-full bg-[#0B2545] px-4 py-2.5 text-sm font-semibold text-white transition-all duration-150 hover:bg-blue-900 active:scale-[0.98] dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <PlusCircle size={18} className="text-amber-400" />
          <span>Publicar</span>
        </button>
      </div>

      {/* Parte inferior: Tarjeta del usuario + Logout */}
      {user && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white p-2.5 dark:border-zinc-800/90 dark:bg-zinc-900">
          <Link
            to="/profile"
            className="flex min-w-0 flex-1 touch-manipulation select-none items-center gap-2.5 rounded-lg p-1 transition-all duration-150 active:scale-[0.98] hover:bg-slate-50 dark:hover:bg-zinc-800"
          >
            <img
              src={user.avatar_url}
              alt={user.full_name}
              className="h-9 w-9 shrink-0 rounded-full bg-slate-200 object-cover dark:bg-zinc-800"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-900 dark:text-zinc-100">
                {user.full_name}
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                @{user.username}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="touch-manipulation select-none rounded-lg p-2 text-slate-400 transition-all duration-150 active:scale-90 hover:bg-red-50 hover:text-red-600 dark:text-zinc-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <LogOut size={17} />
          </button>
        </div>
      )}
    </aside>
  );
}