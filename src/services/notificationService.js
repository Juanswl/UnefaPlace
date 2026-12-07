/**
 * notificationService.js
 * Servicio de notificaciones conectado a la tabla `notifications` de Supabase.
 */
import supabase from '../lib/supabaseClient';

const ACTOR_FIELDS = 'id, full_name, username, avatar_url';
const ALLOWED_NOTIFICATION_TYPES = ['like', 'comment'];
const DEFAULT_NOTIFICATIONS_LIMIT = 30;
const MAX_NOTIFICATIONS_LIMIT = 50;

/** Obtener el ID del usuario autenticado actualmente (desde la sesión local). */
async function getCurrentUserId() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user?.id || null;
}

/** Exigir sesión activa para operaciones que requieren identidad verificada. */
async function requireUserId() {
  const userId = await getCurrentUserId();
  if (!userId) {
    throw new Error('Debes iniciar sesión para gestionar notificaciones.');
  }
  return userId;
}

/**
 * Crea una notificación usando siempre el usuario autenticado como `actor_id`.
 * Nunca lanza excepciones hacia el llamador para no interrumpir la acción principal.
 * @param {{ userId: string, actorId?: string, postId: string, type: 'like'|'comment' }} params
 */
export async function createNotification({ userId, postId, type }) {
  try {
    const actorId = await getCurrentUserId();
    if (!actorId || !userId || !postId || userId === actorId) return;

    if (!ALLOWED_NOTIFICATION_TYPES.includes(type)) return;

    const { error } = await supabase.from('notifications').insert({
      user_id: userId,
      actor_id: actorId,
      post_id: postId,
      type,
      is_read: false,
    });

    if (error && import.meta.env.DEV) {
      console.error('Error creando notificación:', error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) {
      console.error('Excepción creando notificación:', err);
    }
  }
}

/**
 * Obtiene las notificaciones del usuario autenticado ordenadas de más reciente a más antigua.
 * @param {string} [_userId]
 * @param {{ limit?: number }} [options]
 * @returns {Promise<Array>}
 */
export async function getNotifications(_userId, { limit = DEFAULT_NOTIFICATIONS_LIMIT } = {}) {
  const currentUserId = await getCurrentUserId();
  if (!currentUserId) return [];

  const safeLimit =
    Number.isInteger(limit) && limit > 0
      ? Math.min(limit, MAX_NOTIFICATIONS_LIMIT)
      : DEFAULT_NOTIFICATIONS_LIMIT;

  const { data, error } = await supabase
    .from('notifications')
    .select(
      `*, actor:profiles!actor_id(${ACTOR_FIELDS}), post:posts!post_id(id, content)`
    )
    .eq('user_id', currentUserId)
    .order('created_at', { ascending: false })
    .limit(safeLimit);

  if (error) throw error;
  return data || [];
}

/**
 * Obtiene la cantidad de notificaciones sin leer del usuario autenticado.
 * @returns {Promise<number>}
 */
export async function getUnreadNotificationsCount() {
  const currentUserId = await getCurrentUserId();
  if (!currentUserId) return 0;

  const { count, error } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', currentUserId)
    .eq('is_read', false);

  if (error) throw error;
  return count || 0;
}

/**
 * Obtiene una notificación individual por ID perteneciente al usuario autenticado (para Realtime).
 * @param {string} notificationId
 * @returns {Promise<object|null>}
 */
export async function getNotificationById(notificationId) {
  const currentUserId = await getCurrentUserId();
  if (!currentUserId || !notificationId) return null;

  const { data, error } = await supabase
    .from('notifications')
    .select(
      `*, actor:profiles!actor_id(${ACTOR_FIELDS}), post:posts!post_id(id, content)`
    )
    .eq('id', notificationId)
    .eq('user_id', currentUserId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Marca todas las notificaciones del usuario autenticado como leídas.
 */
export async function markAllNotificationsAsRead() {
  const currentUserId = await requireUserId();

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', currentUserId)
    .eq('is_read', false);

  if (error) throw error;
}

/**
 * Marca una notificación individual del usuario autenticado como leída.
 * @param {string} notificationId
 */
export async function markNotificationAsRead(notificationId) {
  const currentUserId = await requireUserId();
  if (!notificationId) throw new Error('ID de notificación inválido.');

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('user_id', currentUserId);

  if (error) throw error;
}
