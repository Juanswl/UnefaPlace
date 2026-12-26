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
import Avatar from './Avatar';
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
    `inline-flex w-fit max-w-full touch-manipulation select-none items-center gap-4 rounded-full px-4 py-3 text-[18px] leading-none transition-colors duration-150 active:scale-[0.98] hover:bg-[#0F1419]/[0.08] dark:hover:bg-[#E7E9EA]/[0.1] ${
      active
        ? 'font-bold text-[#0F1419] dark:text-[#E7E9EA]'
        : 'font-normal text-[#0F1419] dark:text-[#E7E9EA]'
    }`;

  const isHomeActive = location.pathname === '/';
  const isMessagesActive = location.pathname.startsWith('/messages');
  const isNotificationsActive = location.pathname === '/notifications';
  const isProfileActive =
    location.pathname === '/profile' ||
    (user && location.pathname === `/profile/${user.username}`);

  return (
    <aside className="hidden h-screen w-64 shrink-0 sticky top-0 flex-col justify-between px-3 py-3 lg:flex">
      {/* Parte superior: Logo + Navegación + Botón Publicar */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-2">
          <Link
            to="/"
            className="flex touch-manipulation select-none items-center rounded-full p-2 transition-colors duration-150 hover:bg-[#0F1419]/[0.08] active:scale-95 dark:hover:bg-[#E7E9EA]/[0.1]"
          >
            <AppLogo variant="full" theme={isDark ? 'dark' : 'light'} size={34} />
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="touch-manipulation select-none rounded-full p-2.5 text-[#536471] transition-colors duration-150 active:scale-90 hover:bg-[#0F1419]/[0.08] hover:text-[#0F1419] dark:text-[#71767B] dark:hover:bg-[#E7E9EA]/[0.1] dark:hover:text-[#E7E9EA]"
            aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={isDark ? 'Modo claro' : 'Modo oscuro'}
          >
            <span key={isDark ? 'sb-sun' : 'sb-moon'} className="inline-flex animate-micro-pop">
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </span>
          </button>
        </div>

        <nav className="flex flex-col space-y-1">
          <Link to="/" className={navLinkClass(isHomeActive)}>
            <Home
              key={isHomeActive ? 'sb-home-active' : 'sb-home-inactive'}
              size={24}
              strokeWidth={isHomeActive ? 2.5 : 1.8}
              className={isHomeActive ? 'animate-micro-pop' : ''}
            />
            <span>Inicio</span>
          </Link>

          <button
            type="button"
            onClick={handleExploreClick}
            className={`text-left ${navLinkClass(false)}`}
          >
            <Compass size={24} strokeWidth={1.8} />
            <span>Explorar</span>
          </button>

          <Link
            to="/messages"
            className={navLinkClass(isMessagesActive)}
          >
            <div className="relative">
              <MessageCircle
                key={isMessagesActive ? 'sb-dm-active' : 'sb-dm-inactive'}
                size={24}
                strokeWidth={isMessagesActive ? 2.5 : 1.8}
                className={isMessagesActive ? 'animate-micro-pop' : ''}
              />
              {unreadDmCount > 0 && (
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[#1D9BF0] ring-2 ring-white dark:ring-black" />
              )}
            </div>
            <span>Mensajes</span>
            {unreadDmCount > 0 && (
              <span
                key={unreadDmCount}
                className="animate-micro-pop rounded-full bg-[#1D9BF0] px-2 py-0.5 text-[11px] font-bold text-white"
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
                size={24}
                strokeWidth={isNotificationsActive ? 2.5 : 1.8}
                className={isNotificationsActive ? 'animate-micro-pop' : ''}
              />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[#1D9BF0] ring-2 ring-white dark:ring-black" />
              )}
            </div>
            <span>Notificaciones</span>
            {unreadCount > 0 && (
              <span
                key={unreadCount}
                className="animate-micro-pop rounded-full bg-[#1D9BF0] px-2 py-0.5 text-[11px] font-bold text-white"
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
              size={24}
              strokeWidth={location.pathname.startsWith('/profile') ? 2.5 : 1.8}
              className={isProfileActive ? 'animate-micro-pop' : ''}
            />
            <span>Perfil</span>
          </Link>

          <InstallPWAButton variant="sidebar" />
        </nav>

        <div className="px-1 pt-2">
          <button
            type="button"
            onClick={onCreatePost}
            className="flex w-full touch-manipulation select-none items-center justify-center gap-2 rounded-full bg-[#1D9BF0] px-5 py-3 text-[15px] font-bold text-white transition-all duration-150 hover:bg-[#1A8CD8] active:scale-[0.98]"
          >
            <PlusCircle size={19} />
            <span>Publicar</span>
          </button>
        </div>
      </div>

      {/* Parte inferior: Tarjeta de usuario estilo X + Logout */}
      {user && (
        <div className="flex items-center gap-2 rounded-full p-2 transition-colors hover:bg-[#0F1419]/[0.06] dark:hover:bg-[#E7E9EA]/[0.08]">
          <Link
            to="/profile"
            className="flex min-w-0 flex-1 touch-manipulation select-none items-center gap-2.5 rounded-full p-0.5 transition-opacity active:opacity-80"
          >
            <Avatar
              src={user.avatar_url}
              name={user.full_name}
              sizeClass="h-10 w-10"
              textClass="text-xs"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#0F1419] dark:text-[#E7E9EA]">
                {user.full_name}
              </p>
              <p className="truncate text-xs text-[#536471] dark:text-[#71767B]">
                @{user.username}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="touch-manipulation select-none rounded-full p-2 text-[#536471] transition-colors duration-150 active:scale-90 hover:bg-[#F91880]/10 hover:text-[#F91880] dark:text-[#71767B] dark:hover:bg-[#F91880]/15 dark:hover:text-[#F91880]"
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