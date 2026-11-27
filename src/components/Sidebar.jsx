/**
 * Sidebar.jsx
 * Barra lateral izquierda fija para pantallas de escritorio (lg:flex).
 * Contiene AppLogo, navegación principal, botón de publicar y tarjeta de usuario.
 */
import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Home, Compass, Bell, User, PlusCircle, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import supabase from '../lib/supabaseClient';
import { getUnreadNotificationsCount } from '../services/notificationService';
import AppLogo from './AppLogo';

export default function Sidebar({ onCreatePost, onExplore }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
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
      console.error('Error al cerrar sesión:', err);
    }
  };

  const handleExploreClick = () => {
    if (location.pathname !== '/') {
      navigate('/');
    }
    if (onExplore) onExplore();
  };

  const navLinkClass = (active) =>
    `flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-[15px] font-semibold transition-colors ${
      active
        ? 'bg-blue-50 text-blue-900'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <aside className="hidden lg:flex w-64 shrink-0 sticky top-0 h-screen flex-col justify-between p-4">
      {/* Parte superior: Logo + Navegación + Botón Publicar */}
      <div className="space-y-6">
        <Link to="/" className="flex items-center px-2">
          <AppLogo variant="full" theme="light" size={38} />
        </Link>

        <nav className="space-y-1">
          <Link to="/" className={navLinkClass(location.pathname === '/')}>
            <Home size={21} strokeWidth={location.pathname === '/' ? 2.4 : 1.9} />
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
            to="/notifications"
            className={navLinkClass(location.pathname === '/notifications')}
          >
            <div className="relative">
              <Bell
                size={21}
                strokeWidth={location.pathname === '/notifications' ? 2.4 : 1.9}
              />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" />
              )}
            </div>
            <span>Notificaciones</span>
            {unreadCount > 0 && (
              <span className="ml-auto rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </Link>

          <Link
            to="/profile"
            className={navLinkClass(
              location.pathname === '/profile' ||
                (user && location.pathname === `/profile/${user.username}`)
            )}
          >
            <User
              size={21}
              strokeWidth={location.pathname.startsWith('/profile') ? 2.4 : 1.9}
            />
            <span>Mi Perfil</span>
          </Link>
        </nav>

        <button
          onClick={onCreatePost}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-900 px-4 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-blue-800 hover:shadow active:scale-[0.99]"
        >
          <PlusCircle size={19} className="text-amber-400" />
          <span>Publicar</span>
        </button>
      </div>

      {/* Parte inferior: Tarjeta del usuario + Logout */}
      {user && (
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
          <Link to="/profile" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 transition-colors hover:bg-slate-50">
            <img
              src={user.avatar_url}
              alt={user.full_name}
              className="h-9 w-9 shrink-0 rounded-full bg-slate-200 object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-900">
                {user.full_name}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                @{user.username}
              </p>
            </div>
          </Link>
          <button
            onClick={handleLogout}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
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
