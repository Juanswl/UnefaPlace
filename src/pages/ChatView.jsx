/**
 * ChatView.jsx
 * Vista de conversación activa de Mensajes Directos (/messages/:conversationId).
 * Layout mobile-first `h-dvh` con ajuste seguro por `visualViewport` para teclado virtual,
 * estilo compacto tipo Telegram (claro/oscuro), agrupación de mensajes, Realtime,
 * lectura automática y candado de concurrencia al enviar.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Send,
  Check,
  CheckCheck,
  AlertCircle,
  X,
  MessageCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePresence } from '../context/PresenceContext';
import {
  MAX_MESSAGE_LENGTH,
  getConversationById,
  getMessages,
  sendMessage,
  markConversationAsRead,
  subscribeToConversation,
} from '../services/dmService';
import { formatSemester } from '../lib/constants';
import Avatar from '../components/Avatar';

/** Formatea la hora corta del mensaje (ej. 12:45 p. m.) */
function formatMessageTime(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleTimeString('es-VE', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/** Clave de día calendario YYYY-M-D para separadores de fecha */
function getDayKey(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Etiqueta amigable para separadores diarios */
function formatDayDivider(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();

  const todayKey = getDayKey(now.toISOString());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getDayKey(yesterday.toISOString());
  const targetKey = getDayKey(dateStr);

  if (targetKey === todayKey) return 'Hoy';
  if (targetKey === yesterdayKey) return 'Ayer';

  return date.toLocaleDateString('es-VE', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

/** Radio asimétrico sutil tipo Telegram según posición dentro de un grupo consecutivo */
function getBubbleRadiusClass(isOwn, isGroupStart, isGroupEnd) {
  if (isOwn) {
    if (isGroupStart && isGroupEnd) return 'rounded-2xl rounded-br-[5px]';
    if (isGroupStart) return 'rounded-2xl rounded-br-md';
    if (isGroupEnd) return 'rounded-2xl rounded-tr-md rounded-br-[5px]';
    return 'rounded-2xl rounded-r-md';
  }
  if (isGroupStart && isGroupEnd) return 'rounded-2xl rounded-bl-[5px]';
  if (isGroupStart) return 'rounded-2xl rounded-bl-md';
  if (isGroupEnd) return 'rounded-2xl rounded-tl-md rounded-bl-[5px]';
  return 'rounded-2xl rounded-l-md';
}

export default function ChatView() {
  const { conversationId } = useParams();
  const { user } = useAuth();
  const { isUserOnline } = usePresence();
  const navigate = useNavigate();

  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  const sendingRef = useRef(false);
  const messagesContainerRef = useRef(null);
  const inputRef = useRef(null);
  const initialScrollDoneRef = useRef(false);
  const freshMessageIdsRef = useRef(new Set());
  const prevKeyboardOffsetRef = useRef(0);

  /** Scroll contenido estrictamente dentro de la lista de mensajes (sin desplazar el viewport) */
  const scrollToBottom = useCallback((behavior = 'smooth') => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior,
    });
  }, []);

  // Ajuste seguro del offset inferior con window.visualViewport cuando se abre el teclado virtual
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;

    const vv = window.visualViewport;
    let rafId = null;

    const syncViewport = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const rawOffset = Math.round(window.innerHeight - vv.height - vv.offsetTop);
        const nextOffset = rawOffset > 24 ? rawOffset : 0;

        if (nextOffset > 0 && vv.offsetTop > 0) {
          window.scrollTo(0, 0);
        }

        const wasClosed = prevKeyboardOffsetRef.current === 0;
        const grew = nextOffset > prevKeyboardOffsetRef.current;
        prevKeyboardOffsetRef.current = nextOffset;
        setKeyboardOffset(nextOffset);

        if ((wasClosed && nextOffset > 0) || grew) {
          requestAnimationFrame(() => scrollToBottom('auto'));
        }
      });
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
    };
  }, [scrollToBottom]);

  // Cargar cabecera de conversación, mensajes iniciales y marcar como leídos
  useEffect(() => {
    if (!conversationId || !user?.id) return;

    let active = true;
    initialScrollDoneRef.current = false;
    freshMessageIdsRef.current.clear();

    const loadChat = async () => {
      setLoading(true);
      setError('');
      setDraft('');
      try {
        const conv = await getConversationById(conversationId);
        if (!active) return;

        if (!conv) {
          setConversation(null);
          setMessages([]);
          return;
        }

        const initialMessages = await getMessages(conversationId);
        if (!active) return;

        setConversation(conv);
        setMessages(initialMessages);

        // Marcar mensajes recibidos como leídos sin bloquear el render
        markConversationAsRead(conversationId).catch((err) => {
          if (import.meta.env.DEV) {
            console.error('Error marcando conversación como leída:', err);
          }
        });
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Error cargando chat:', err);
        }
        if (active) {
          setError('No pudimos cargar esta conversación. Intenta nuevamente.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadChat();

    return () => {
      active = false;
    };
  }, [conversationId, user?.id]);

  // Auto-scroll al último mensaje
  useEffect(() => {
    if (loading || !conversation) return;
    const behavior = initialScrollDoneRef.current ? 'smooth' : 'auto';
    initialScrollDoneRef.current = true;
    const frame = requestAnimationFrame(() => scrollToBottom(behavior));
    return () => cancelAnimationFrame(frame);
  }, [messages.length, loading, conversation, scrollToBottom]);

  // Suscripción en tiempo real a nuevos mensajes y recibos de lectura
  useEffect(() => {
    if (!conversationId || !user?.id) return;

    const unsubscribe = subscribeToConversation(conversationId, {
      onInsert: (incoming) => {
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          freshMessageIdsRef.current.add(incoming.id);
          return [...prev, incoming];
        });

        if (incoming.sender_id !== user.id) {
          markConversationAsRead(conversationId).catch((err) => {
            if (import.meta.env.DEV) {
              console.error('Error actualizando lectura en tiempo real:', err);
            }
          });
        }
      },
      onUpdate: (updated) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
        );
      },
    });

    return () => {
      unsubscribe();
    };
  }, [conversationId, user?.id]);

  // Ajustar altura del textarea automáticamente hasta ~4 líneas (112px)
  const handleDraftChange = (e) => {
    setDraft(e.target.value);
    if (error) setError('');
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  };

  const handleSend = async () => {
    const cleanText = draft.trim();
    if (!cleanText || sendingRef.current || !conversation) return;

    if (cleanText.length > MAX_MESSAGE_LENGTH) {
      setError(`El mensaje no puede superar los ${MAX_MESSAGE_LENGTH} caracteres.`);
      return;
    }

    sendingRef.current = true;
    setSending(true);
    setError('');

    try {
      const created = await sendMessage(conversation.id, cleanText);
      setMessages((prev) => {
        if (prev.some((m) => m.id === created.id)) return prev;
        freshMessageIdsRef.current.add(created.id);
        return [...prev, created];
      });
      setDraft('');
      if (inputRef.current) {
        inputRef.current.style.height = 'auto';
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error enviando mensaje:', err);
      }
      setError(err?.message || 'No se pudo enviar el mensaje. Intenta de nuevo.');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-white dark:bg-[#101010]">
        <div className="flex shrink-0 animate-pulse items-center gap-2.5 border-b border-slate-200/90 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] dark:border-zinc-800/90 lg:pt-2 sm:px-4">
          <div className="h-9 w-9 rounded-full bg-slate-200 dark:bg-zinc-800" />
          <div className="h-9 w-9 rounded-full bg-slate-200 dark:bg-zinc-800" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-zinc-800" />
            <div className="h-2.5 w-20 rounded bg-slate-100 dark:bg-zinc-800/60" />
          </div>
        </div>
        <div className="flex-1 min-h-0 space-y-2.5 overflow-y-auto bg-slate-100/80 px-3.5 py-4 dark:bg-[#0B0B0D] sm:px-4">
          <div className="h-9 w-3/5 animate-pulse rounded-2xl bg-white dark:bg-zinc-800/80" />
          <div className="ml-auto h-9 w-1/2 animate-pulse rounded-2xl bg-slate-200/90 dark:bg-zinc-800" />
          <div className="h-11 w-2/3 animate-pulse rounded-2xl bg-white dark:bg-zinc-800/80" />
        </div>
      </div>
    );
  }

  if (!conversation) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center overflow-hidden bg-white px-4 text-center dark:bg-[#101010] sm:px-5">
        <MessageCircle size={32} className="mb-2 text-slate-300 dark:text-zinc-600" />
        <p className="text-sm font-medium text-slate-600 dark:text-zinc-300">
          {error || 'Conversación no encontrada'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/messages')}
          className="mt-4 touch-manipulation select-none text-sm font-semibold text-blue-700 hover:underline dark:text-blue-400"
        >
          Volver a mensajes
        </button>
      </div>
    );
  }

  const otherUser = conversation.otherUser;
  const online = isUserOnline(conversation.otherUserId);
  const profileUrl = otherUser?.username ? `/profile/${otherUser.username}` : '/messages';
  const trimmedLength = draft.trim().length;
  const isOverLimit = trimmedLength > MAX_MESSAGE_LENGTH;

  return (
    <div
      className="flex h-dvh flex-col overflow-hidden bg-white dark:bg-[#101010]"
      style={keyboardOffset > 0 ? { paddingBottom: `${keyboardOffset}px` } : undefined}
    >
      {/* Cabecera compacta tipo Telegram */}
      <header className="flex shrink-0 items-center gap-2 border-b border-slate-200/90 bg-white px-2.5 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] dark:border-zinc-800/90 dark:bg-[#101010] lg:px-4 lg:pt-2">
        <button
          type="button"
          onClick={() => navigate('/messages')}
          className="flex h-9 w-9 shrink-0 touch-manipulation select-none items-center justify-center rounded-full text-slate-700 transition-all duration-150 active:scale-90 hover:bg-slate-100 hover:text-slate-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          aria-label="Volver a mensajes"
        >
          <ArrowLeft size={19} />
        </button>

        <Link
          to={profileUrl}
          className="flex min-w-0 flex-1 touch-manipulation select-none items-center gap-2.5 rounded-xl py-0.5 pr-1 transition-opacity active:opacity-80"
        >
          <div className="relative shrink-0">
            <Avatar
              src={otherUser?.avatar_url}
              name={otherUser?.full_name}
              sizeClass="h-9 w-9"
              textClass="text-xs"
            />
            {online && (
              <span
                className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#101010]"
                title="En línea"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold leading-tight text-slate-900 dark:text-zinc-100">
              {otherUser?.full_name || 'Estudiante UNEFA'}
            </p>
            <p className="mt-0.5 truncate text-[11px] leading-tight text-slate-500 dark:text-zinc-400">
              {online ? (
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  En línea
                </span>
              ) : otherUser?.username ? (
                `@${otherUser.username}`
              ) : (
                'Mensaje directo'
              )}
              {otherUser?.career ? ` · ${otherUser.career}` : ''}
              {otherUser?.semester ? ` · ${formatSemester(otherUser.semester)}` : ''}
            </p>
          </div>
        </Link>
      </header>

      {/* Lista de mensajes con scroll contenido */}
      <div
        ref={messagesContainerRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain bg-slate-100/80 px-3 py-3 dark:bg-[#0B0B0D] sm:px-4"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-8 text-center">
            <Avatar
              src={otherUser?.avatar_url}
              name={otherUser?.full_name}
              sizeClass="h-14 w-14"
              textClass="text-base"
            />
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-zinc-100">
              {otherUser?.full_name || 'Estudiante UNEFA'}
            </p>
            {otherUser?.username && (
              <p className="text-xs text-slate-500 dark:text-zinc-400">@{otherUser.username}</p>
            )}
            <p className="mx-auto mt-2 max-w-xs text-xs text-slate-600 dark:text-zinc-400">
              Envía el primer mensaje para comenzar la conversación.
            </p>
          </div>
        ) : (
          <div className="flex flex-col">
            {messages.map((msg, idx) => {
              const isOwn = msg.sender_id === user?.id;
              const prevMsg = idx > 0 ? messages[idx - 1] : null;
              const nextMsg = idx < messages.length - 1 ? messages[idx + 1] : null;

              const showDayDivider =
                !prevMsg || getDayKey(prevMsg.created_at) !== getDayKey(msg.created_at);
              const nextShowsDayDivider = Boolean(
                nextMsg && getDayKey(nextMsg.created_at) !== getDayKey(msg.created_at)
              );

              const isSameSenderAsPrev = Boolean(
                prevMsg && !showDayDivider && prevMsg.sender_id === msg.sender_id
              );
              const isSameSenderAsNext = Boolean(
                nextMsg && !nextShowsDayDivider && nextMsg.sender_id === msg.sender_id
              );

              const isGroupStart = !isSameSenderAsPrev;
              const isGroupEnd = !isSameSenderAsNext;
              const isFresh = freshMessageIdsRef.current.has(msg.id);
              const bubbleRadius = getBubbleRadiusClass(isOwn, isGroupStart, isGroupEnd);

              const rowSpacing = showDayDivider
                ? ''
                : idx === 0
                  ? ''
                  : isSameSenderAsPrev
                    ? 'mt-0.5'
                    : 'mt-2.5';

              return (
                <div key={msg.id} className={rowSpacing}>
                  {showDayDivider && (
                    <div className="my-2.5 flex items-center justify-center first:mt-0">
                      <span className="rounded-full border border-slate-200/90 bg-white/95 px-3 py-0.5 text-[11px] font-medium text-slate-600 dark:border-zinc-800 dark:bg-zinc-900/95 dark:text-zinc-300">
                        {formatDayDivider(msg.created_at)}
                      </span>
                    </div>
                  )}

                  <div
                    className={`flex items-end gap-1.5 ${
                      isOwn ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {/* Avatar discreto solo en la última burbuja de cada grupo recibido */}
                    {!isOwn && (
                      <div className="w-7 shrink-0">
                        {isGroupEnd && (
                          <Avatar
                            src={otherUser?.avatar_url}
                            name={otherUser?.full_name}
                            sizeClass="h-7 w-7"
                            textClass="text-[10px]"
                          />
                        )}
                      </div>
                    )}

                    <div
                      className={`flow-root max-w-[78%] px-3.5 py-2 lg:max-w-[65%] ${bubbleRadius} ${
                        isFresh ? 'animate-dm-message-in' : ''
                      } ${
                        isOwn
                          ? 'bg-[#0B2545] text-white dark:bg-blue-600 dark:text-white'
                          : 'border border-slate-200/90 bg-white text-slate-900 dark:border-zinc-700/70 dark:bg-zinc-800/95 dark:text-zinc-100'
                      }`}
                    >
                      <span className="whitespace-pre-wrap wrap-break-word text-[14px] leading-[1.42]">
                        {msg.content}
                      </span>

                      <span
                        className={`float-right ml-2.5 mt-1.5 inline-flex items-center gap-1 whitespace-nowrap text-[10px] leading-none tabular-nums ${
                          isOwn
                            ? 'text-blue-200/85 dark:text-blue-100/85'
                            : 'text-slate-500 dark:text-zinc-400'
                        }`}
                      >
                        <span>{formatMessageTime(msg.created_at)}</span>
                        {isOwn && (
                          <span
                            aria-label={msg.read_at ? 'Leído' : 'Enviado'}
                            title={msg.read_at ? 'Leído' : 'Enviado'}
                            className="inline-flex items-center"
                          >
                            {msg.read_at ? (
                              <CheckCheck
                                size={13}
                                className="text-amber-300 dark:text-sky-200"
                              />
                            ) : (
                              <Check size={13} />
                            )}
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Composer estilo Telegram pegado al borde inferior (sin <form>) */}
      <div
        className={`shrink-0 border-t border-slate-200/90 bg-white px-3 pt-2 dark:border-zinc-800/90 dark:bg-[#101010] sm:px-4 ${
          keyboardOffset > 0
            ? 'pb-2'
            : 'pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:pb-2.5'
        }`}
      >
        {error && (
          <div className="mb-2 flex animate-micro-fade-up items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-1.5 text-xs text-red-700 dark:bg-red-950/50 dark:text-red-300">
            <span className="flex min-w-0 items-center gap-1.5">
              <AlertCircle size={14} className="shrink-0" />
              <span className="truncate">{error}</span>
            </span>
            <button
              type="button"
              onClick={() => setError('')}
              className="shrink-0 rounded-full p-0.5 text-red-500 hover:bg-red-100 dark:hover:bg-red-900/50"
              aria-label="Cerrar aviso"
            >
              <X size={14} />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2">
          <div className="relative flex-1">
            <textarea
              ref={inputRef}
              rows={1}
              name="dm-message"
              id="dm-message-input"
              autoComplete="off"
              autoCapitalize="sentences"
              enterKeyHint="send"
              maxLength={MAX_MESSAGE_LENGTH + 50}
              value={draft}
              onChange={handleDraftChange}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Escribe un mensaje..."
              className="block max-h-28 min-h-10 w-full resize-none overflow-y-auto rounded-2xl border border-slate-300/90 bg-slate-100 px-3.5 py-2.5 text-sm leading-5 text-slate-900 placeholder:text-slate-500 outline-none transition-colors focus:border-[#0B2545] focus:bg-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:border-blue-500 dark:focus:bg-zinc-900 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            />
            {trimmedLength >= 800 && (
              <span
                className={`mt-1 block text-right text-[10px] font-medium ${
                  isOverLimit
                    ? 'text-red-600 dark:text-red-400'
                    : trimmedLength >= 920
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                {trimmedLength}/{MAX_MESSAGE_LENGTH}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleSend}
            disabled={!trimmedLength || isOverLimit || sending}
            className="flex h-10 w-10 shrink-0 touch-manipulation select-none items-center justify-center rounded-full bg-[#0B2545] text-white transition-all duration-150 active:scale-95 hover:bg-blue-900 disabled:bg-slate-200 disabled:text-slate-400 dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500"
            aria-label="Enviar mensaje"
          >
            <Send size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}
