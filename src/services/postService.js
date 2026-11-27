/**
 * postService.js
 * Servicio de publicaciones, comentarios, guardados y reportes con Supabase.
 * Realiza consultas reales a las tablas: posts, profiles, likes, comments, saved_posts, reports.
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
 * Enriquece un post crudo (con joins) con likesCount, isLiked, isSaved y commentsCount.
 */
function enrichPost(post, currentUserId) {
  return {
    ...post,
    likesCount: post.likes?.length || 0,
    isLiked: currentUserId
      ? (post.likes || []).some((l) => l.user_id === currentUserId)
      : false,
    isSaved: currentUserId
      ? (post.saved_posts || []).some((s) => s.user_id === currentUserId)
      : false,
    commentsCount: post.comments?.length || 0,
  };
}

// ─── API pública ───────────────────────────────────────────────

/**
 * Obtener posts paginados, enriquecidos con datos del autor, likes, guardados y conteo de comentarios.
 * @param {string} [category] - filtrar por categoría (omitir o 'Todos' para todos)
 * @param {string} [searchQuery] - filtrar por palabras clave en el contenido
 * @param {number} [page=0] - índice de página (empieza en 0)
 * @param {number} [pageSize=15] - cantidad de posts por página
 * @param {string} [career=''] - filtrar por carrera del autor (ej. 'Ing. de Sistemas')
 * @returns {Promise<{ posts: Array, hasMore: boolean }>}
 */
export async function getPosts(category, searchQuery = '', page = 0, pageSize = 15, career = '') {
  const currentUserId = await getCurrentUserId();
  const from = page * pageSize;
  const to = from + pageSize - 1;

  // Si hay filtro por carrera, usamos !inner para filtrar por el perfil del autor
  const authorJoin = career
    ? `author:profiles!user_id!inner(${PROFILE_FIELDS})`
    : `author:profiles!user_id(${PROFILE_FIELDS})`;

  let query = supabase
    .from('posts')
    .select(
      `*, ${authorJoin}, likes(user_id), comments(id), saved_posts(user_id)`
    )
    .order('created_at', { ascending: false })
    .range(from, to);

  if (category && category !== 'Todos') {
    query = query.eq('category', category);
  }

  if (career) {
    query = query.eq('author.career', career);
  }

  const trimmed = searchQuery.trim();
  if (trimmed) {
    query = query.ilike('content', `%${trimmed}%`);
  }

  const { data, error } = await query;
  if (error) throw error;

  const posts = (data || []).map((post) => enrichPost(post, currentUserId));
  return {
    posts,
    hasMore: posts.length === pageSize,
  };
}

/**
 * Obtener un post por su ID con datos del autor, likes y guardados.
 * @param {string} postId
 * @returns {Promise<object|null>}
 */
export async function getPostById(postId) {
  const currentUserId = await getCurrentUserId();

  const { data, error } = await supabase
    .from('posts')
    .select(
      `*, author:profiles!user_id(${PROFILE_FIELDS}), likes(user_id), comments(id), saved_posts(user_id)`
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
      `*, author:profiles!user_id(${PROFILE_FIELDS}), likes(user_id), comments(id), saved_posts(user_id)`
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

  return {
    ...data,
    likes: [],
    comments: [],
    saved_posts: [],
    likesCount: 0,
    isLiked: false,
    isSaved: false,
    commentsCount: 0,
  };
}

/**
 * Eliminar un post y limpiar su archivo adjunto en Storage si existe.
 * @param {string} postId
 * @param {string} [imageUrl] - URL pública del archivo en el bucket 'post-images'
 */
export async function deletePost(postId, imageUrl = null) {
  const { error } = await supabase.from('posts').delete().eq('id', postId);
  if (error) throw error;

  // Limpiar archivo huérfano en Storage si el post tenía imagen o PDF
  if (imageUrl && imageUrl.includes('/post-images/')) {
    try {
      const filePath = imageUrl.split('/post-images/')[1]?.split('?')[0];
      if (filePath) {
        await supabase.storage.from('post-images').remove([decodeURIComponent(filePath)]);
      }
    } catch (storageErr) {
      console.warn('No se pudo eliminar el archivo de Storage:', storageErr);
    }
  }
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
 * Guardar o quitar un post de los marcadores del usuario.
 * @param {string} postId
 * @param {string} userId
 * @returns {Promise<{ isSaved: boolean }>}
 */
export async function toggleSavePost(postId, userId) {
  const { data: existing, error: findError } = await supabase
    .from('saved_posts')
    .select('id')
    .eq('post_id', postId)
    .eq('user_id', userId)
    .maybeSingle();

  if (findError) throw findError;

  if (existing) {
    const { error } = await supabase.from('saved_posts').delete().eq('id', existing.id);
    if (error) throw error;
    return { isSaved: false };
  } else {
    const { error } = await supabase
      .from('saved_posts')
      .insert({ post_id: postId, user_id: userId });
    if (error) throw error;
    return { isSaved: true };
  }
}

/**
 * Obtener todas las publicaciones guardadas por un usuario.
 * @param {string} userId
 * @returns {Promise<Array>}
 */
export async function getSavedPostsByUser(userId) {
  const { data, error } = await supabase
    .from('saved_posts')
    .select(
      `created_at, post:posts!post_id(*, author:profiles!user_id(${PROFILE_FIELDS}), likes(user_id), comments(id), saved_posts(user_id))`
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || [])
    .filter((row) => row.post)
    .map((row) => enrichPost(row.post, userId));
}

/**
 * Reportar una publicación por spam o contenido indebido.
 * @param {object} data - { reporterId, postId, reason }
 */
export async function reportPost({ reporterId, postId, reason }) {
  const { error } = await supabase
    .from('reports')
    .insert({ reporter_id: reporterId, post_id: postId, reason });

  if (error) throw error;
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
 * Eliminar un comentario propio o como administrador.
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