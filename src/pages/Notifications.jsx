/**
 * Notifications.jsx
 * Vista de notificaciones (/notifications).
 * Muestra interacciones (likes y comentarios) en publicaciones propias,
 * con enlace directo al post, tiempo relativo y botón para marcar todas como leídas.
 */
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Heart, MessageCircle, CheckCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import supabase from '../lib/supabaseClient';
import {
  getNotifications,
  getNotificationById,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../services/notificationService';
import { formatRelativeTime } from '../lib/constants';

export default function Notifications() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;

    const loadNotifications = async () => {
      setLoading(true);
      try {
        const data = await getNotifications(user.id);
        if (active) setNotifications(data);
      } catch (err) {
        console.error('Error cargando notificaciones:', err);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadNotifications();
    return () => {
      active = false;
    };
  }, [user]);

  // Suscripción en tiempo real a notificaciones entrantes
  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel(`page-notifications-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        async (payload) => {
          try {
            const incoming = await getNotificationById(payload.new.id);
            if (!incoming) return;
            setNotifications((prev) => {
              if (prev.some((n) => n.id === incoming.id)) return prev;
              return [incoming, ...prev];
            });
          } catch (err) {
            console.error('Error cargando notificación en tiempo real:', err);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  const handleMarkAllRead = async () => {
    if (!user || markingAll) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsAsRead(user.id);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      window.dispatchEvent(new Event('notifications-updated'));
    } catch (err) {
      console.error('Error marcando notificaciones:', err);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleNotificationClick = async (notification) => {
    if (!notification.is_read) {
      try {
        await markNotificationAsRead(notification.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === notification.id ? { ...n, is_read: true } : n))
        );
        window.dispatchEvent(new Event('notifications-updated'));
      } catch (err) {
        console.error('Error marcando notificación:', err);
      }
    }
    navigate(`/post/${notification.post_id}`);
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div>
      {/* Cabecera */}
      <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3.5 dark:border-zinc-800/80 sm:px-5">
        <div className="flex items-center gap-2">
          <Bell size={19} className="text-[#0B2545] dark:text-zinc-100" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100">Notificaciones</h2>
        </div>

        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllRead}
            disabled={markingAll}
            className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200/70 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <CheckCheck size={14} />
            {markingAll ? 'Marcando...' : 'Marcar todas'}
          </button>
        )}
      </div>

      {/* Lista o Skeleton */}
      {loading ? (
        <div className="divide-y divide-slate-200/80 dark:divide-zinc-800/80">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex animate-pulse items-center gap-3 px-4 py-4 sm:px-5"
            >
              <div className="h-10 w-10 rounded-full bg-slate-200 dark:bg-zinc-800" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-2/3 rounded bg-slate-200 dark:bg-zinc-800" />
                <div className="h-2.5 w-1/3 rounded bg-slate-100 dark:bg-zinc-800/60" />
              </div>
            </div>
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className="px-4 py-14 text-center sm:px-5">
          <Bell size={32} className="mx-auto mb-2 text-slate-300 dark:text-zinc-600" />
          <p className="text-sm font-medium text-slate-500 dark:text-zinc-400">
            No tienes notificaciones todavía
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-zinc-500">
            Cuando alguien dé like o comente tus publicaciones aparecerá aquí.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80 bg-white dark:divide-zinc-800/80 dark:bg-[#101010]">
          {notifications.map((n) => {
            const isLike = n.type === 'like';
            const actor = n.actor;
            const actorUrl = actor?.username ? `/profile/${actor.username}` : '/profile';

            return (
              <div
                key={n.id}
                onClick={() => handleNotificationClick(n)}
                className={`flex cursor-pointer items-start gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50 dark:hover:bg-zinc-900/60 sm:px-5 ${
                  !n.is_read ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                }`}
              >
                {/* Avatar con icono de tipo */}
                <div className="relative shrink-0">
                  <Link
                    to={actorUrl}
                    onClick={(e) => e.stopPropagation()}
                    className="block"
                  >
                    <img
                      src={actor?.avatar_url}
                      alt={actor?.full_name}
                      className="h-10 w-10 rounded-full bg-slate-200 object-cover dark:bg-zinc-800"
                    />
                  </Link>
                  <span
                    className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-white dark:ring-[#101010] ${
                      isLike ? 'bg-red-500 text-white' : 'bg-blue-700 text-white'
                    }`}
                  >
                    {isLike ? <Heart size={10} fill="currentColor" /> : <MessageCircle size={10} />}
                  </span>
                </div>

                {/* Texto */}
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-700 dark:text-zinc-300">
                    <Link
                      to={actorUrl}
                      onClick={(e) => e.stopPropagation()}
                      className="font-semibold text-slate-900 hover:underline dark:text-zinc-100"
                    >
                      {actor?.full_name || 'Un estudiante'}
                    </Link>{' '}
                    {isLike ? 'le gustó tu publicación' : 'comentó tu publicación'}
                  </p>
                  {n.post?.content && (
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-zinc-400">
                      "{n.post.content}"
                    </p>
                  )}
                  <p className="mt-1 text-[11px] font-medium text-slate-400 dark:text-zinc-500">
                    {formatRelativeTime(n.created_at)}
                  </p>
                </div>

                {/* Punto de no leída */}
                {!n.is_read && (
                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400" />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
