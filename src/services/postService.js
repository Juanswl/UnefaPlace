/**
 * postService.js
 * Servicio de publicaciones y comentarios con Supabase.
 * Realiza consultas reales a las tablas: posts, profiles, likes, comments.
 */
import supabase from '../lib/supabaseClient';
import { createNotification } from './notificationService';

// ─── Helpers ───────────────────────────────────────────────────

/** Obtener el ID del usuario autenticado actualmente (desde la sesión local). */
async function getCurrentUserId() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user?.id || null;
}

/** Cadena de columnas para el join con profiles. */
const PROFILE_FIELDS = 'id, full_name, username, career, semester, avatar_url, phone, shift';

/**
 * Enriquece un post crudo (con joins) con likesCount, isLiked y commentsCount.
 */
function enrichPost(post, currentUserId) {
  return {
    ...post,
    likesCount: post.likes?.length || 0,
    isLiked: currentUserId
      ? (post.likes || []).some((l) => l.user_id === currentUserId)
      : false,
    commentsCount: post.comments?.length || 0,
  };
}

// ─── API pública ───────────────────────────────────────────────

/**
 * Obtener todos los posts, enriquecidos con datos del autor, likes y conteo de comentarios.
 * @param {string} [category] - filtrar por categoría (omitir o 'Todos' para todos)
 * @param {string} [searchQuery] - filtrar por palabras clave en el contenido
 * @returns {Promise<Array>}
 */
export async function getPosts(category, searchQuery = '') {
  const currentUserId = await getCurrentUserId();

  let query = supabase
    .from('posts')
    .select(
      `*, author:profiles!user_id(${PROFILE_FIELDS}), likes(user_id), comments(id)`
    )
    .order('created_at', { ascending: false });

  if (category && category !== 'Todos') {
    query = query.eq('category', category);
  }

  const trimmed = searchQuery.trim();
  if (trimmed) {
    query = query.ilike('content', `%${trimmed}%`);
  }

  const { data, error } = await query;
  if (error) throw error;

  return (data || []).map((post) => enrichPost(post, currentUserId));
}

/**
 * Obtener un post por su ID con datos del autor y likes.
 * @param {string} postId
 * @returns {Promise<object|null>}
 */
export async function getPostById(postId) {
  const currentUserId = await getCurrentUserId();

  const { data, error } = await supabase
    .from('posts')
    .select(
      `*, author:profiles!user_id(${PROFILE_FIELDS}), likes(user_id), comments(id)`
    )
    .eq('id', postId)
    .single();

  if (error) throw error;
  return data ? enrichPost(data, currentUserId) : null;
}

/**
 * Obtener los posts de un usuario específico.
 * @param {string} userId
 * @returns {Promise<Array>}
 */
export async function getPostsByUser(userId) {
  const currentUserId = await getCurrentUserId();

  const { data, error } = await supabase
    .from('posts')
    .select(
      `*, author:profiles!user_id(${PROFILE_FIELDS}), likes(user_id), comments(id)`
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data || []).map((post) => enrichPost(post, currentUserId));
}

/**
 * Crear una nueva publicación.
 * @param {object} data - { userId, content, category, imageUrl }
 * @returns {Promise<object>} el post creado
 */
export async function createPost({ userId, content, category, imageUrl }) {
  const { data, error } = await supabase
    .from('posts')
    .insert({
      user_id: userId,
      content,
      category,
      image_url: imageUrl || null,
    })
    .select(`*, author:profiles!user_id(${PROFILE_FIELDS})`)
    .single();

  if (error) throw error;

  return { ...data, likes: [], comments: [], likesCount: 0, isLiked: false, commentsCount: 0 };
}

/**
 * Eliminar un post (solo si pertenece al usuario autenticado).
 * @param {string} postId
 */
export async function deletePost(postId) {
  const { error } = await supabase.from('posts').delete().eq('id', postId);
  if (error) throw error;
}

/**
 * Alternar like en un post y generar notificación si aplica.
 * @param {string} postId
 * @param {string} userId
 * @param {string} [postOwnerId] - ID del dueño del post para notificar
 * @returns {Promise<{ likesCount: number, isLiked: boolean }>}
 */
export async function toggleLike(postId, userId, postOwnerId) {
  const { data: existing, error: findError } = await supabase
    .from('likes')
    .select('id')
    .eq('post_id', postId)
    .eq('user_id', userId)
    .maybeSingle();

  if (findError) throw findError;

  if (existing) {
    const { error } = await supabase.from('likes').delete().eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('likes')
      .insert({ post_id: postId, user_id: userId });
    if (error) throw error;

    // Notificar al dueño del post si no es el mismo usuario
    if (postOwnerId && postOwnerId !== userId) {
      await createNotification({
        userId: postOwnerId,
        actorId: userId,
        postId,
        type: 'like',
      });
    }
  }

  const { count, error: countError } = await supabase
    .from('likes')
    .select('*', { count: 'exact', head: true })
    .eq('post_id', postId);

  if (countError) throw countError;

  return {
    likesCount: count || 0,
    isLiked: !existing,
  };
}

/**
 * Obtener los comentarios de un post con datos del autor.
 * @param {string} postId
 * @returns {Promise<Array>}
 */
export async function getComments(postId) {
  const { data, error } = await supabase
    .from('comments')
    .select(`*, author:profiles!user_id(${PROFILE_FIELDS})`)
    .eq('post_id', postId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data || [];
}

/**
 * Agregar un comentario a un post y generar notificación si aplica.
 * @param {object} data - { postId, userId, content, postOwnerId }
 * @returns {Promise<object>} el comentario creado con datos del autor
 */
export async function addComment({ postId, userId, content, postOwnerId }) {
  const { data, error } = await supabase
    .from('comments')
    .insert({ post_id: postId, user_id: userId, content })
    .select(`*, author:profiles!user_id(${PROFILE_FIELDS})`)
    .single();

  if (error) throw error;

  if (postOwnerId && postOwnerId !== userId) {
    await createNotification({
      userId: postOwnerId,
      actorId: userId,
      postId,
      type: 'comment',
    });
  }

  return data;
}

/**
 * Eliminar un comentario propio.
 * @param {string} commentId
 */
export async function deleteComment(commentId) {
  const { error } = await supabase.from('comments').delete().eq('id', commentId);
  if (error) throw error;
}

/**
 * Obtener un comentario por su ID con datos del autor (para Realtime).
 * @param {string} commentId
 * @returns {Promise<object|null>}
 */
export async function getCommentById(commentId) {
  const { data, error } = await supabase
    .from('comments')
    .select(`*, author:profiles!user_id(${PROFILE_FIELDS})`)
    .eq('id', commentId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Obtener el conteo actualizado de likes de un post y si el usuario actual dio like.
 * @param {string} postId
 * @returns {Promise<{ likesCount: number, isLiked: boolean }>}
 */
export async function getPostLikesSummary(postId) {
  const currentUserId = await getCurrentUserId();
  const { data, error } = await supabase
    .from('likes')
    .select('user_id')
    .eq('post_id', postId);

  if (error) throw error;
  const rows = data || [];
  return {
    likesCount: rows.length,
    isLiked: currentUserId ? rows.some((l) => l.user_id === currentUserId) : false,
  };
}
