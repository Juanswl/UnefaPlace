/**
 * notificationService.js
 * Servicio de notificaciones conectado a la tabla `notifications` de Supabase.
 */
import supabase from '../lib/supabaseClient';

const ACTOR_FIELDS = 'id, full_name, username, avatar_url';

/**
 * Crea una notificación si el actor es distinto al dueño del post.
 * @param {{ userId: string, actorId: string, postId: string, type: 'like'|'comment' }} params
 */
export async function createNotification({ userId, actorId, postId, type }) {
  if (!userId || !actorId || userId === actorId) return;

  const { error } = await supabase.from('notifications').insert({
    user_id: userId,
    actor_id: actorId,
    post_id: postId,
    type,
    is_read: false,
  });

  if (error) {
    // No bloquear la interacción principal si falla la notificación
    console.error('Error creando notificación:', error);
  }
}

/**
 * Obtiene las notificaciones del usuario ordenadas de más reciente a más antigua.
 * @param {string} userId
 * @returns {Promise<Array>}
 */
export async function getNotifications(userId) {
  const { data, error } = await supabase
    .from('notifications')
    .select(
      `*, actor:profiles!actor_id(${ACTOR_FIELDS}), post:posts!post_id(id, content)`
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

/**
 * Obtiene la cantidad de notificaciones sin leer.
 * @param {string} userId
 * @returns {Promise<number>}
 */
export async function getUnreadNotificationsCount(userId) {
  const { count, error } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_read', false);

  if (error) throw error;
  return count || 0;
}

/**
 * Obtiene una notificación individual por ID (para Realtime).
 * @param {string} notificationId
 * @returns {Promise<object|null>}
 */
export async function getNotificationById(notificationId) {
  const { data, error } = await supabase
    .from('notifications')
    .select(
      `*, actor:profiles!actor_id(${ACTOR_FIELDS}), post:posts!post_id(id, content)`
    )
    .eq('id', notificationId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Marca todas las notificaciones del usuario como leídas.
 * @param {string} userId
 */
export async function markAllNotificationsAsRead(userId) {
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false);

  if (error) throw error;
}

/**
 * Marca una notificación individual como leída.
 * @param {string} notificationId
 */
export async function markNotificationAsRead(notificationId) {
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId);

  if (error) throw error;
}
