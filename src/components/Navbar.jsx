/**
- Navbar.jsx
- Barra de navegación superior fija para móvil (< lg).
- Muestra el logo oficial, botón de tema, campana de notificaciones y cerrar sesión.
 */
import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, LogOut, Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import supabase from '../lib/supabaseClient';
import { getUnreadNotificationsCount } from '../services/notificationService';
import AppLogo from './AppLogo';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);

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

  useEffect(() => {
    fetchUnread();
  }, [fetchUnread, location.pathname]);

  useEffect(() => {
    const handler = () => fetchUnread();
    window.addEventListener('notifications-updated', handler);
    return () => window.removeEventListener('notifications-updated', handler);
  }, [fetchUnread]);

  // Suscripción en tiempo real a nuevas notificaciones
  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel(`navbar-notifications-${user.id}`)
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

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-[#EFF3F4] bg-white/80 text-[#0F1419] backdrop-blur-md dark:border-[#2F3336] dark:bg-black/75 dark:text-[#E7E9EA] lg:hidden">
      <div className="mx-auto flex max-w-lg items-center justify-between px-4 pt-[env(safe-area-inset-top)]">
        <div className="flex h-14 w-full min-w-0 items-center justify-between gap-2">
          {/* Logo oficial + nombre */}
          <Link
            to="/"
            className="flex min-w-0 shrink-0 touch-manipulation select-none items-center transition-transform duration-150 active:scale-95"
          >
            <AppLogo variant="full" theme={isDark ? 'dark' : 'light'} size={28} />
          </Link>

          {/* Acciones: Tema + Notificaciones + Cerrar sesión */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={toggleTheme}
              className="touch-manipulation select-none rounded-full p-2 text-[#536471] transition-colors duration-150 active:scale-90 hover:bg-[#0F1419]/[0.08] hover:text-[#0F1419] dark:text-[#71767B] dark:hover:bg-[#E7E9EA]/[0.1] dark:hover:text-[#E7E9EA]"
              aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              title={isDark ? 'Modo claro' : 'Modo oscuro'}
            >
              <span key={isDark ? 'sun' : 'moon'} className="inline-flex animate-micro-pop">
                {isDark ? <Sun size={19} /> : <Moon size={19} />}
              </span>
            </button>

            <Link
              to="/notifications"
              className="relative touch-manipulation select-none rounded-full p-2 text-[#536471] transition-colors duration-150 active:scale-90 hover:bg-[#0F1419]/[0.08] hover:text-[#0F1419] dark:text-[#71767B] dark:hover:bg-[#E7E9EA]/[0.1] dark:hover:text-[#E7E9EA]"
              aria-label="Notificaciones"
            >
              <Bell size={20} />
              {unreadCount > 0 && (
                <span
                  key={unreadCount}
                  className="absolute right-1.5 top-1.5 h-2.5 w-2.5 animate-micro-pop rounded-full bg-[#1D9BF0] ring-2 ring-white dark:ring-black"
                  title={`${unreadCount} sin leer`}
                />
              )}
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="flex touch-manipulation select-none items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-medium text-[#536471] transition-colors duration-150 active:scale-95 hover:bg-[#0F1419]/[0.08] hover:text-[#0F1419] dark:text-[#71767B] dark:hover:bg-[#E7E9EA]/[0.1] dark:hover:text-[#E7E9EA]"
              aria-label="Cerrar sesión"
            >
              <LogOut size={18} />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}