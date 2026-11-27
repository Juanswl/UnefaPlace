/**
 * Navbar.jsx
 * Barra de navegación superior fija para móvil (< lg).
 * Muestra el logo oficial, campana de notificaciones y botón de cerrar sesión.
 */
import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import supabase from '../lib/supabaseClient';
import { getUnreadNotificationsCount } from '../services/notificationService';
import AppLogo from './AppLogo';

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnread = useCallback(async () => {
    if (!user) return;
    try {
      const count = await getUnreadNotificationsCount(user.id);
      setUnreadCount(count);
    } catch (err) {
      console.error('Error consultando notificaciones:', err);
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
      console.error('Error al cerrar sesión:', err);
    }
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-blue-900 text-white shadow-md lg:hidden">
      <div className="mx-auto flex h-14 max-w-lg items-center justify-between px-4">
        {/* Logo oficial + nombre */}
        <Link to="/" className="flex items-center">
          <AppLogo variant="full" theme="dark" size={30} />
        </Link>

        {/* Acciones: Notificaciones + Cerrar sesión */}
        <div className="flex items-center gap-1">
          <Link
            to="/notifications"
            className="relative rounded-lg p-2 text-blue-200 transition-colors hover:bg-blue-800 hover:text-white"
            aria-label="Notificaciones"
          >
            <Bell size={20} />
            {unreadCount > 0 && (
              <span
                className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-blue-900"
                title={`${unreadCount} sin leer`}
              />
            )}
          </Link>

          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-blue-200 transition-colors hover:bg-blue-800 hover:text-white"
            aria-label="Cerrar sesión"
          >
            <LogOut size={18} />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </div>
    </header>
  );
}
