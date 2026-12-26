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
import Avatar from '../components/Avatar';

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
    <div className="bg-white dark:bg-black">
      {/* Cabecera sticky estilo X */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 flex items-center justify-between border-b border-[#EFF3F4] bg-white/80 px-4 py-3.5 backdrop-blur-md dark:border-[#2F3336] dark:bg-black/70 lg:top-0 sm:px-5">
        <div className="flex items-center gap-2">
          <Bell size={19} className="text-[#0F1419] dark:text-[#E7E9EA]" />
          <h2 className="text-[17px] font-bold text-[#0F1419] dark:text-[#E7E9EA]">
            Notificaciones
          </h2>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={markingAll}
            className="flex touch-manipulation select-none items-center gap-1.5 rounded-full border border-[#EFF3F4] px-3 py-1 text-xs font-bold text-[#1D9BF0] transition-colors active:scale-95 hover:bg-[#1D9BF0]/10 disabled:opacity-50 dark:border-[#2F3336]"
          >
            <CheckCheck size={14} />
            {markingAll ? 'Marcando...' : 'Marcar todas'}
          </button>
        )}
      </div>

      {/* Lista o Skeleton */}
      {loading ? (
        <div className="divide-y divide-[#EFF3F4] dark:divide-[#2F3336]">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="flex animate-pulse items-center gap-3 px-4 py-3.5 sm:px-5"
            >
              <div className="h-10 w-10 shrink-0 rounded-full bg-[#EFF3F4] dark:bg-[#2F3336]" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-2/3 rounded-full bg-[#EFF3F4] dark:bg-[#2F3336]" />
                <div className="h-2.5 w-1/3 rounded-full bg-[#EFF3F4]/80 dark:bg-[#16181C]" />
              </div>
            </div>
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <Bell size={32} className="mx-auto mb-2.5 text-[#536471]/60 dark:text-[#71767B]/60" />
          <p className="text-[15px] font-bold text-[#0F1419] dark:text-[#E7E9EA]">
            No tienes notificaciones todavía
          </p>
          <p className="mt-1 text-xs text-[#536471] dark:text-[#71767B]">
            Cuando alguien dé like o comente tus publicaciones aparecerá aquí.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#EFF3F4] bg-white dark:divide-[#2F3336] dark:bg-black">
          {notifications.map((n) => {
            const isLike = n.type === 'like';
            const actor = n.actor;
            const actorUrl = actor?.username ? `/profile/${actor.username}` : '/profile';

            return (
              <div
                key={n.id}
                onClick={() => handleNotificationClick(n)}
                className={`flex cursor-pointer items-start gap-3 px-4 py-3.5 transition-colors hover:bg-[#0F1419]/[0.03] dark:hover:bg-white/[0.03] sm:px-5 ${
                  !n.is_read ? 'bg-[#1D9BF0]/[0.05]' : ''
                }`}
              >
                {/* Avatar con icono de tipo */}
                <div className="relative shrink-0">
                  <Link
                    to={actorUrl}
                    onClick={(e) => e.stopPropagation()}
                    className="block"
                  >
                    <Avatar
                      src={actor?.avatar_url}
                      name={actor?.full_name}
                      sizeClass="h-10 w-10"
                      textClass="text-xs"
                    />
                  </Link>
                  <span
                    className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-white dark:ring-black ${
                      isLike ? 'bg-[#F91880] text-white' : 'bg-[#1D9BF0] text-white'
                    }`}
                  >
                    {isLike ? <Heart size={10} fill="currentColor" /> : <MessageCircle size={10} />}
                  </span>
                </div>

                {/* Texto */}
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] text-[#0F1419] dark:text-[#E7E9EA]">
                    <Link
                      to={actorUrl}
                      onClick={(e) => e.stopPropagation()}
                      className="font-bold hover:underline"
                    >
                      {actor?.full_name || 'Un estudiante'}
                    </Link>{' '}
                    <span className="text-[#536471] dark:text-[#71767B]">
                      {isLike ? 'le gustó tu publicación' : 'comentó tu publicación'}
                    </span>
                  </p>
                  {n.post?.content && (
                    <p className="mt-0.5 truncate text-xs text-[#536471] dark:text-[#71767B]">
                      "{n.post.content}"
                    </p>
                  )}
                  <p className="mt-1 text-[11px] text-[#536471] dark:text-[#71767B]">
                    {formatRelativeTime(n.created_at)}
                  </p>
                </div>

                {/* Punto de no leída */}
                {!n.is_read && (
                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#1D9BF0]" />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
