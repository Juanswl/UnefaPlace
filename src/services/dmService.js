/**
 * dmService.js
 * Servicio de Mensajes Directos (DM) conectado a `conversations` y `messages` en Supabase.
 * Obtiene siempre la identidad desde `supabase.auth.getSession()` y consulta perfiles
 * exclusivamente con `PUBLIC_PROFILE_FIELDS`.
 */
import supabase from '../lib/supabaseClient';
import { PUBLIC_PROFILE_FIELDS } from './authService';

export const MAX_MESSAGE_LENGTH = 1000;
export const DM_UPDATED_EVENT = 'dm-updated';

const CONVERSATION_COLUMNS =
  'id, user1_id, user2_id, last_message_at, last_message_preview, created_at';
const MESSAGE_COLUMNS = 'id, conversation_id, sender_id, content, read_at, created_at';
const DEFAULT_MESSAGES_LIMIT = 100;
const MAX_MESSAGES_LIMIT = 200;

let realtimeCounter = 0;

/** Notifica a la navegación (Sidebar / BottomNav) que cambió el conteo de no leídos. */
export function notifyDmUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DM_UPDATED_EVENT));
  }
}

/** Obtiene el ID del usuario autenticado actualmente desde la sesión local. */
async function getCurrentUserId() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user?.id || null;
}

/** Exige sesión activa para operaciones de mensajería. */
async function requireUserId() {
  const userId = await getCurrentUserId();
  if (!userId) {
    throw new Error('Debes iniciar sesión para usar los mensajes directos.');
  }
  return userId;
}

/**
 * Obtiene una conversación existente entre el usuario actual y `otherUserId`,
 * o la crea respetando el orden canónico `user1_id < user2_id`.
 * Si ocurre colisión concurrente (`23505`), re-consulta el registro creado.
 * @param {string} otherUserId
 * @returns {Promise<object>}
 */
export async function getOrCreateConversation(otherUserId) {
  const currentUserId = await requireUserId();
  const cleanOtherId = typeof otherUserId === 'string' ? otherUserId.trim() : '';

  if (!cleanOtherId) {
    throw new Error('Usuario destinatario inválido.');
  }

  if (cleanOtherId === currentUserId) {
    throw new Error('No puedes iniciar una conversación contigo mismo.');
  }

  const [user1Id, user2Id] = [currentUserId, cleanOtherId].sort();

  // 1. Buscar si la conversación ya existe
  const { data: existing, error: selectError } = await supabase
    .from('conversations')
    .select(CONVERSATION_COLUMNS)
    .eq('user1_id', user1Id)
    .eq('user2_id', user2Id)
    .maybeSingle();

  if (selectError) throw selectError;
  if (existing) return existing;

  // 2. Si no existe, insertar y capturar conflicto único (23505) por concurrencia
  const { data: created, error: insertError } = await supabase
    .from('conversations')
    .insert({ user1_id: user1Id, user2_id: user2Id })
    .select(CONVERSATION_COLUMNS)
    .single();

  if (insertError) {
    if (insertError.code === '23505') {
      const { data: conflicted, error: retryError } = await supabase
        .from('conversations')
        .select(CONVERSATION_COLUMNS)
        .eq('user1_id', user1Id)
        .eq('user2_id', user2Id)
        .single();

      if (retryError) throw retryError;
      return conflicted;
    }
    throw insertError;
  }

  return created;
}

/**
 * Obtiene todas las conversaciones del usuario actual ordenadas por `last_message_at DESC`,
 * resolviendo el otro participante con `PUBLIC_PROFILE_FIELDS` y el conteo de no leídos.
 * @returns {Promise<Array>}
 */
export async function getConversations() {
  const currentUserId = await getCurrentUserId();
  if (!currentUserId) return [];

  const { data: conversations, error } = await supabase
    .from('conversations')
    .select(CONVERSATION_COLUMNS)
    .or(`user1_id.eq.${currentUserId},user2_id.eq.${currentUserId}`)
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  if (!conversations || conversations.length === 0) return [];

  const otherUserIds = [
    ...new Set(
      conversations
        .map((c) => (c.user1_id === currentUserId ? c.user2_id : c.user1_id))
        .filter(Boolean)
    ),
  ];
  const conversationIds = conversations.map((c) => c.id);

  const [profilesRes, unreadRes] = await Promise.all([
    otherUserIds.length > 0
      ? supabase.from('profiles').select(PUBLIC_PROFILE_FIELDS).in('id', otherUserIds)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from('messages')
      .select('conversation_id')
      .in('conversation_id', conversationIds)
      .neq('sender_id', currentUserId)
      .is('read_at', null),
  ]);

  if (profilesRes.error) throw profilesRes.error;
  if (unreadRes.error) throw unreadRes.error;

  const profilesMap = new Map((profilesRes.data || []).map((p) => [p.id, p]));
  const unreadMap = new Map();

  for (const row of unreadRes.data || []) {
    unreadMap.set(row.conversation_id, (unreadMap.get(row.conversation_id) || 0) + 1);
  }

  return conversations.map((conv) => {
    const otherUserId = conv.user1_id === currentUserId ? conv.user2_id : conv.user1_id;
    return {
      ...conv,
      otherUserId,
      otherUser: profilesMap.get(otherUserId) || null,
      unreadCount: unreadMap.get(conv.id) || 0,
    };
  });
}

/**
 * Obtiene una conversación individual perteneciente al usuario actual con el perfil público
 * del otro participante.
 * @param {string} conversationId
 * @returns {Promise<object|null>}
 */
export async function getConversationById(conversationId) {
  const currentUserId = await requireUserId();
  const cleanId = typeof conversationId === 'string' ? conversationId.trim() : '';
  if (!cleanId) return null;

  const { data: conv, error } = await supabase
    .from('conversations')
    .select(CONVERSATION_COLUMNS)
    .eq('id', cleanId)
    .maybeSingle();

  if (error) throw error;
  if (!conv) return null;

  if (conv.user1_id !== currentUserId && conv.user2_id !== currentUserId) {
    return null;
  }

  const otherUserId = conv.user1_id === currentUserId ? conv.user2_id : conv.user1_id;

  const { data: otherUser, error: profileError } = await supabase
    .from('profiles')
    .select(PUBLIC_PROFILE_FIELDS)
    .eq('id', otherUserId)
    .maybeSingle();

  if (profileError) throw profileError;

  return {
    ...conv,
    otherUserId,
    otherUser: otherUser || null,
  };
}

/**
 * Obtiene el total de mensajes sin leer del usuario autenticado (para badges de navegación).
 * @returns {Promise<number>}
 */
export async function getTotalUnreadCount() {
  const currentUserId = await getCurrentUserId();
  if (!currentUserId) return 0;

  const { count, error } = await supabase
    .from('messages')
    .select('id', { count: 'exact', head: true })
    .neq('sender_id', currentUserId)
    .is('read_at', null);

  if (error) throw error;
  return count || 0;
}

/**
 * Obtiene los mensajes de una conversación en orden cronológico ascendente.
 * @param {string} conversationId
 * @param {{ limit?: number }} [options]
 * @returns {Promise<Array>}
 */
export async function getMessages(conversationId, { limit = DEFAULT_MESSAGES_LIMIT } = {}) {
  await requireUserId();
  const cleanId = typeof conversationId === 'string' ? conversationId.trim() : '';
  if (!cleanId) return [];

  const safeLimit =
    Number.isInteger(limit) && limit > 0
      ? Math.min(limit, MAX_MESSAGES_LIMIT)
      : DEFAULT_MESSAGES_LIMIT;

  const { data, error } = await supabase
    .from('messages')
    .select(MESSAGE_COLUMNS)
    .eq('conversation_id', cleanId)
    .order('created_at', { ascending: false })
    .limit(safeLimit);

  if (error) throw error;
  return (data || []).reverse();
}

/**
 * Envía un mensaje en una conversación usando el usuario de la sesión activa como `sender_id`.
 * Valida que el contenido limpio tenga entre 1 y 1000 caracteres.
 * @param {string} conversationId
 * @param {string} content
 * @returns {Promise<object>}
 */
export async function sendMessage(conversationId, content) {
  const currentUserId = await requireUserId();
  const cleanId = typeof conversationId === 'string' ? conversationId.trim() : '';

  if (!cleanId) {
    throw new Error('Conversación inválida.');
  }

  const cleanContent = typeof content === 'string' ? content.trim() : '';
  if (!cleanContent) {
    throw new Error('El mensaje no puede estar vacío.');
  }
  if (cleanContent.length > MAX_MESSAGE_LENGTH) {
    throw new Error(`El mensaje no puede superar los ${MAX_MESSAGE_LENGTH} caracteres.`);
  }

  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: cleanId,
      sender_id: currentUserId,
      content: cleanContent,
    })
    .select(MESSAGE_COLUMNS)
    .single();

  if (error) throw error;
  return data;
}

/**
 * Marca como leídos todos los mensajes recibidos (del otro participante) sin leer
 * dentro de una conversación.
 * @param {string} conversationId
 */
export async function markConversationAsRead(conversationId) {
  const currentUserId = await requireUserId();
  const cleanId = typeof conversationId === 'string' ? conversationId.trim() : '';
  if (!cleanId) return;

  const { error } = await supabase
    .from('messages')
    .update({ read_at: new Date().toISOString() })
    .eq('conversation_id', cleanId)
    .neq('sender_id', currentUserId)
    .is('read_at', null);

  if (error) throw error;
  notifyDmUpdated();
}

/**
 * Suscripción Realtime a inserciones y actualizaciones (ej. read_at) de mensajes
 * en una conversación específica.
 * @param {string} conversationId
 * @param {Function|{ onInsert?: Function, onUpdate?: Function }} handlers
 * @returns {Function} función de limpieza para cancelar la suscripción
 */
export function subscribeToConversation(conversationId, handlers) {
  const cleanId = typeof conversationId === 'string' ? conversationId.trim() : '';
  if (!cleanId) return () => {};

  const onInsert = typeof handlers === 'function' ? handlers : handlers?.onInsert;
  const onUpdate = typeof handlers === 'function' ? null : handlers?.onUpdate;

  realtimeCounter += 1;
  const channel = supabase.channel(`dm-conversation-${cleanId}-${realtimeCounter}`);

  if (onInsert) {
    channel.on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${cleanId}`,
      },
      (payload) => {
        if (payload?.new) onInsert(payload.new);
      }
    );
  }

  if (onUpdate) {
    channel.on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${cleanId}`,
      },
      (payload) => {
        if (payload?.new) onUpdate(payload.new);
      }
    );
  }

  channel.subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/**
 * Suscripción Realtime a cambios relevantes para la bandeja de entrada y badges de DM
 * (actualizaciones de conversaciones del usuario y cambios en mensajes).
 * @param {string} userId
 * @param {Function|{ onChange?: Function }} handlers
 * @returns {Function} función de limpieza para cancelar la suscripción
 */
export function subscribeToInbox(userId, handlers) {
  const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
  if (!cleanUserId) return () => {};

  const onChange = typeof handlers === 'function' ? handlers : handlers?.onChange;
  if (!onChange) return () => {};

  realtimeCounter += 1;
  const channel = supabase
    .channel(`dm-inbox-${cleanUserId}-${realtimeCounter}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'conversations',
        filter: `user1_id=eq.${cleanUserId}`,
      },
      (payload) => onChange(payload)
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'conversations',
        filter: `user2_id=eq.${cleanUserId}`,
      },
      (payload) => onChange(payload)
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
      },
      (payload) => onChange(payload)
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'messages',
      },
      (payload) => onChange(payload)
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
