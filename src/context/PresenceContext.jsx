/**
 * PresenceContext.jsx
 * Contexto global de presencia en tiempo real usando Supabase Realtime Presence.
 * Mantiene un Set (`onlineUserIds`) con los IDs de los usuarios conectados.
 */
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import supabase from '../lib/supabaseClient';
import { useAuth } from './AuthContext';

const PresenceContext = createContext({
  onlineUserIds: new Set(),
  isUserOnline: () => false,
});

export function PresenceProvider({ children }) {
  const { user } = useAuth();
  const [onlineUserIds, setOnlineUserIds] = useState(() => new Set());

  useEffect(() => {
    if (!user?.id) {
      setOnlineUserIds(new Set());
      return;
    }

    const channel = supabase.channel('online-users', {
      config: {
        presence: {
          key: user.id,
        },
      },
    });

    const syncOnlineUsers = () => {
      const state = channel.presenceState();
      const ids = new Set();

      Object.entries(state).forEach(([key, presences]) => {
        if (key) ids.add(key);
        if (Array.isArray(presences)) {
          presences.forEach((p) => {
            if (p?.user_id) ids.add(p.user_id);
          });
        }
      });

      setOnlineUserIds(ids);
    };

    channel
      .on('presence', { event: 'sync' }, syncOnlineUsers)
      .on('presence', { event: 'join' }, syncOnlineUsers)
      .on('presence', { event: 'leave' }, syncOnlineUsers)
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          try {
            await channel.track({
              user_id: user.id,
              online_at: new Date().toISOString(),
            });
          } catch (err) {
            console.error('Error registrando presencia:', err);
          }
        }
      });

    return () => {
      supabase.removeChannel(channel);
      setOnlineUserIds(new Set());
    };
  }, [user?.id]);

  const isUserOnline = useCallback(
    (userId) => Boolean(userId && onlineUserIds.has(userId)),
    [onlineUserIds]
  );

  return (
    <PresenceContext.Provider value={{ onlineUserIds, isUserOnline }}>
      {children}
    </PresenceContext.Provider>
  );
}

/** Hook para consultar usuarios en línea */
export function usePresence() {
  return useContext(PresenceContext);
}
