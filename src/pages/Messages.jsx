/**
 * Messages.jsx
 * Bandeja de entrada de Mensajes Directos (/messages).
 * Muestra conversaciones ordenadas por actividad reciente, indicador de presencia,
 * conteo de no leídos en tiempo real y búsqueda rápida para iniciar nuevos chats.
 */
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageCircle, Search, X, AlertCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePresence } from '../context/PresenceContext';
import { searchProfiles } from '../services/authService';
import {
  getConversations,
  getOrCreateConversation,
  subscribeToInbox,
  DM_UPDATED_EVENT,
} from '../services/dmService';
import { formatRelativeTime, formatSemester } from '../lib/constants';
import Avatar from '../components/Avatar';

export default function Messages() {
  const { user } = useAuth();
  const { isUserOnline } = usePresence();
  const navigate = useNavigate();

  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [startingUserId, setStartingUserId] = useState(null);

  const startingRef = useRef(false);
  const refreshTimerRef = useRef(null);

  const fetchConversations = useCallback(async ({ silent = false } = {}) => {
    if (!user?.id) return;
    if (!silent) setLoading(true);
    setError('');
    try {
      const data = await getConversations();
      setConversations(data);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error cargando conversaciones:', err);
      }
      if (!silent) {
        setError('No pudimos cargar tus mensajes. Intenta de nuevo.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user?.id]);

  // Carga inicial
  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // Suscripción en tiempo real a conversaciones y mensajes
  useEffect(() => {
    if (!user?.id) return;

    const scheduleRefresh = () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
      refreshTimerRef.current = setTimeout(() => {
        fetchConversations({ silent: true });
      }, 180);
    };

    const unsubscribe = subscribeToInbox(user.id, scheduleRefresh);
    window.addEventListener(DM_UPDATED_EVENT, scheduleRefresh);

    return () => {
      unsubscribe();
      window.removeEventListener(DM_UPDATED_EVENT, scheduleRefresh);
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, [user?.id, fetchConversations]);

  // Búsqueda con debounce para iniciar un chat nuevo con otro estudiante
  useEffect(() => {
    const cleanTerm = searchQuery.trim();
    if (cleanTerm.length < 2) {
      setSearchResults([]);
      setSearchingUsers(false);
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      setSearchingUsers(true);
      try {
        const profiles = await searchProfiles(cleanTerm);
        if (!active) return;
        const filtered = profiles.filter((p) => p.id !== user?.id);
        setSearchResults(filtered);
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Error buscando estudiantes para DM:', err);
        }
        if (active) setSearchResults([]);
      } finally {
        if (active) setSearchingUsers(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery, user?.id]);

  const handleOpenOrStartChat = async (targetUserId) => {
    if (!targetUserId || targetUserId === user?.id || startingRef.current) return;
    startingRef.current = true;
    setStartingUserId(targetUserId);
    setError('');
    try {
      const conversation = await getOrCreateConversation(targetUserId);
      navigate(`/messages/${conversation.id}`);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error abriendo conversación:', err);
      }
      setError(err?.message || 'No se pudo iniciar la conversación.');
    } finally {
      startingRef.current = false;
      setStartingUserId(null);
    }
  };

  // Filtrado local de conversaciones existentes según el término de búsqueda
  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;

    return conversations.filter((conv) => {
      const name = conv.otherUser?.full_name?.toLowerCase() || '';
      const username = conv.otherUser?.username?.toLowerCase() || '';
      const preview = conv.last_message_preview?.toLowerCase() || '';
      return name.includes(q) || username.includes(q) || preview.includes(q);
    });
  }, [conversations, searchQuery]);

  // Estudiantes encontrados que aún no tienen conversación abierta en la lista
  const newChatSuggestions = useMemo(() => {
    if (searchResults.length === 0) return [];
    const existingIds = new Set(conversations.map((c) => c.otherUserId));
    return searchResults.filter((profile) => !existingIds.has(profile.id));
  }, [searchResults, conversations]);

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [conversations]
  );

  return (
    <div className="bg-white dark:bg-black">
      {/* Cabecera sticky estilo X */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 flex items-center justify-between border-b border-[#EFF3F4] bg-white/80 px-4 py-3.5 backdrop-blur-md dark:border-[#2F3336] dark:bg-black/70 lg:top-0 sm:px-5">
        <div className="flex items-center gap-2">
          <MessageCircle size={19} className="text-[#0F1419] dark:text-[#E7E9EA]" />
          <h2 className="text-[17px] font-bold text-[#0F1419] dark:text-[#E7E9EA]">Mensajes</h2>
          {totalUnread > 0 && (
            <span
              key={totalUnread}
              className="animate-micro-pop rounded-full bg-[#1D9BF0] px-2 py-0.5 text-[11px] font-bold text-white"
            >
              {totalUnread}
            </span>
          )}
        </div>
      </div>

      {/* Buscador pill de conversaciones y nuevos destinatarios */}
      <div className="border-b border-[#EFF3F4] px-4 py-2.5 dark:border-[#2F3336] sm:px-5">
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#536471] dark:text-[#71767B]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar Mensajes Directos"
            className="w-full rounded-full border border-transparent bg-[#EFF3F4] py-2 pl-10 pr-9 text-sm text-[#0F1419] placeholder:text-[#536471] outline-none transition-colors focus:border-[#1D9BF0] focus:bg-white dark:bg-[#202327] dark:text-[#E7E9EA] dark:placeholder:text-[#71767B] dark:focus:border-[#1D9BF0] dark:focus:bg-black"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 touch-manipulation select-none rounded-full bg-[#1D9BF0] p-1 text-white transition-opacity hover:opacity-90"
              aria-label="Limpiar búsqueda"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Error inline */}
      {error && (
        <div className="flex animate-micro-fade-up items-center justify-between gap-3 border-b border-[#F91880]/30 bg-[#F91880]/10 px-4 py-2.5 text-xs text-[#F91880] sm:px-5">
          <span className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => fetchConversations()}
            className="inline-flex shrink-0 touch-manipulation select-none items-center gap-1 rounded-full bg-[#F91880] px-2.5 py-1 font-bold text-white transition-transform active:scale-95"
          >
            <RefreshCw size={12} />
            Reintentar
          </button>
        </div>
      )}

      {/* Resultados de estudiantes para iniciar un chat nuevo */}
      {searchQuery.trim().length >= 2 && (searchingUsers || newChatSuggestions.length > 0) && (
        <div className="border-b border-[#EFF3F4] bg-[#F7F9F9]/70 dark:border-[#2F3336] dark:bg-[#16181C]/40">
          <p className="px-4 pb-1.5 pt-2.5 text-[11px] font-bold uppercase tracking-wider text-[#536471] dark:text-[#71767B] sm:px-5">
            Iniciar conversación
          </p>
          {searchingUsers ? (
            <div className="px-4 py-3 text-xs text-[#536471] dark:text-[#71767B] sm:px-5">
              Buscando estudiantes...
            </div>
          ) : (
            <div className="divide-y divide-[#EFF3F4] dark:divide-[#2F3336]">
              {newChatSuggestions.map((student) => {
                const online = isUserOnline(student.id);
                const isStarting = startingUserId === student.id;
                return (
                  <button
                    key={student.id}
                    type="button"
                    disabled={Boolean(startingUserId)}
                    onClick={() => handleOpenOrStartChat(student.id)}
                    className="flex w-full touch-manipulation select-none items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[#0F1419]/[0.03] disabled:opacity-60 dark:hover:bg-white/[0.03] sm:px-5"
                  >
                    <div className="relative shrink-0">
                      <Avatar
                        src={student.avatar_url}
                        name={student.full_name}
                        sizeClass="h-10 w-10"
                        textClass="text-xs"
                      />
                      {online && (
                        <span
                          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-black"
                          title="En línea"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#0F1419] dark:text-[#E7E9EA]">
                        {student.full_name}
                      </p>
                      <p className="truncate text-xs text-[#536471] dark:text-[#71767B]">
                        @{student.username} · {student.career} · {formatSemester(student.semester)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-[#CFD9DE] px-3 py-1 text-[11px] font-bold text-[#1D9BF0] dark:border-[#2F3336]">
                      {isStarting ? 'Abriendo...' : 'Chatear'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Lista de conversaciones */}
      {loading ? (
        <div className="divide-y divide-[#EFF3F4] dark:divide-[#2F3336]">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex animate-pulse items-center gap-3 px-4 py-3.5 sm:px-5">
              <div className="h-11 w-11 shrink-0 rounded-full bg-[#EFF3F4] dark:bg-[#2F3336]" />
              <div className="flex-1 space-y-2">
                <div className="flex items-center justify-between gap-4">
                  <div className="h-3.5 w-1/3 rounded-full bg-[#EFF3F4] dark:bg-[#2F3336]" />
                  <div className="h-2.5 w-12 rounded-full bg-[#EFF3F4]/80 dark:bg-[#16181C]" />
                </div>
                <div className="h-3 w-3/4 rounded-full bg-[#EFF3F4]/80 dark:bg-[#16181C]" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredConversations.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <MessageCircle size={32} className="mx-auto mb-2.5 text-[#536471]/60 dark:text-[#71767B]/60" />
          <p className="text-[15px] font-bold text-[#0F1419] dark:text-[#E7E9EA]">
            {searchQuery.trim()
              ? 'No hay conversaciones que coincidan'
              : 'Te damos la bienvenida a tus mensajes'}
          </p>
          <p className="mt-1 text-xs text-[#536471] dark:text-[#71767B]">
            {searchQuery.trim()
              ? 'Prueba buscando otro nombre o @usuario arriba.'
              : 'Busca a un compañero arriba o pulsa "Enviar mensaje" desde un perfil o publicación.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#EFF3F4] bg-white dark:divide-[#2F3336] dark:bg-black">
          {filteredConversations.map((conv) => {
            const other = conv.otherUser;
            const online = isUserOnline(conv.otherUserId);
            const hasUnread = conv.unreadCount > 0;
            const timestamp = formatRelativeTime(conv.last_message_at || conv.created_at);

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => navigate(`/messages/${conv.id}`)}
                className={`flex w-full animate-micro-fade-up touch-manipulation select-none items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#0F1419]/[0.03] dark:hover:bg-white/[0.03] sm:px-5 ${
                  hasUnread ? 'bg-[#1D9BF0]/[0.05]' : ''
                }`}
              >
                <div className="relative shrink-0">
                  <Avatar
                    src={other?.avatar_url}
                    name={other?.full_name}
                    sizeClass="h-11 w-11"
                    textClass="text-sm"
                  />
                  {online && (
                    <span
                      className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-black"
                      title="En línea"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex min-w-0 items-baseline gap-1.5">
                      <p className="truncate text-[15px] font-bold text-[#0F1419] dark:text-[#E7E9EA]">
                        {other?.full_name || 'Estudiante UNEFA'}
                      </p>
                      {other?.username && (
                        <span className="hidden truncate text-xs text-[#536471] dark:text-[#71767B] sm:inline">
                          @{other.username}
                        </span>
                      )}
                    </div>
                    <span
                      className={`shrink-0 text-xs ${
                        hasUnread
                          ? 'font-semibold text-[#1D9BF0]'
                          : 'text-[#536471] dark:text-[#71767B]'
                      }`}
                    >
                      {timestamp}
                    </span>
                  </div>

                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <p
                      className={`truncate text-sm ${
                        hasUnread
                          ? 'font-semibold text-[#0F1419] dark:text-[#E7E9EA]'
                          : 'text-[#536471] dark:text-[#71767B]'
                      }`}
                    >
                      {conv.last_message_preview || 'Conversación iniciada'}
                    </p>

                    {hasUnread && (
                      <span
                        key={conv.unreadCount}
                        className="inline-flex h-5 min-w-5 shrink-0 animate-micro-pop items-center justify-center rounded-full bg-[#1D9BF0] px-1.5 text-[11px] font-bold text-white"
                      >
                        {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
