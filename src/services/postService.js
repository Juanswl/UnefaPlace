/**
 * postService.js
 * Servicio de publicaciones, comentarios, guardados y reportes con Supabase.
 * Realiza consultas reales a las tablas: posts, profiles, likes, comments, comment_likes, saved_posts, reports.
 */
import supabase from '../lib/supabaseClient';
import { createNotification } from './notificationService';

// ─── Constantes y validaciones ────────────────────────────────

const PROFILE_FIELDS = 'id, full_name, username, career, semester, avatar_url, phone, shift';

const ALLOWED_CATEGORIES = ['Apuntes', 'Avisos', 'Mercado', 'Dudas', 'General'];
const MAX_SEARCH_LENGTH = 100;
const MAX_POST_LENGTH = 2000;
const MAX_COMMENT_LENGTH = 500;
const MAX_REPORT_REASON_LENGTH = 300;
const POST_IMAGES_PUBLIC_SEGMENT = '/storage/v1/object/public/post-images/';

// ─── Helpers ───────────────────────────────────────────────────

/** Obtener el ID del usuario autenticado actualmente (desde la sesión local). */
async function getCurrentUserId() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user?.id || null;
}

/** Exigir sesión activa para operaciones de escritura. */
async function requireUserId() {
  const userId = await getCurrentUserId();
  if (!userId) {
    throw new Error('Debes iniciar sesión para realizar esta acción.');
  }
  return userId;
}

/** Escapar comodines de LIKE/ILIKE y caracteres especiales para evitar búsquedas amplias o ruido. */
function sanitizeSearchTerm(rawTerm) {
  return String(rawTerm || '')
    .trim()
    .slice(0, MAX_SEARCH_LENGTH)
    .replace(/[\\%_]/g, '\\$&');
}

/** Validar que una URL de imagen pertenezca al bucket público `post-images` de este proyecto. */
function validatePostImageUrl(imageUrl) {
  if (!imageUrl) return null;

  const trimmedUrl = String(imageUrl).trim();
  if (!trimmedUrl) return null;

  const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const expectedPrefix = supabaseUrl ? `${supabaseUrl}${POST_IMAGES_PUBLIC_SEGMENT}` : null;

  let parsed;
  try {
    parsed = new URL(trimmedUrl);
  } catch {
    throw new Error('La URL de la imagen no es válida.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Solo se permiten URLs HTTPS para imágenes de publicaciones.');
  }

  if (expectedPrefix) {
    if (!trimmedUrl.startsWith(expectedPrefix)) {
      throw new Error('La imagen debe pertenecer al almacenamiento oficial de UnefaPlace.');
    }
  } else if (!parsed.pathname.includes('/post-images/')) {
    throw new Error('Ruta de imagen no permitida.');
  }

  return trimmedUrl;
}

/** Extraer ruta interna del bucket `post-images` si la URL pertenece al bucket. */
function extractPostImagePath(imageUrl) {
  if (!imageUrl) return null;
  const marker = '/post-images/';
  const idx = String(imageUrl).indexOf(marker);
  if (idx === -1) return null;

  const rawPath = String(imageUrl)
    .slice(idx + marker.length)
    .split('?')[0]
    .split('#')[0];

  if (!rawPath || rawPath.includes('..')) return null;

  try {
    return decodeURIComponent(rawPath);
  } catch {
    return null;
  }
}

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

/**
 * Enriquece un comentario crudo con parent_id normalizado, likesCount e isLiked.
 */
function enrichComment(comment, currentUserId) {
  const likes = Array.isArray(comment.comment_likes) ? comment.comment_likes : [];
  return {
    ...comment,
    parent_id: comment.parent_id || null,
    likesCount: likes.length,
    isLiked: currentUserId ? likes.some((l) => l.user_id === currentUserId) : false,
  };
}

// ─── API pública ───────────────────────────────────────────────

/**
 * Obtener posts paginados, enriquecidos con datos del autor, likes, guardados y conteo de comentarios.
 */
export async function getPosts(category, searchQuery = '', page = 0, pageSize = 15, career = '') {
  const currentUserId = await getCurrentUserId();
  const safePage = Number.isInteger(page) && page >= 0 ? page : 0;
  const safePageSize =
    Number.isInteger(pageSize) && pageSize > 0 ? Math.min(pageSize, 50) : 15;

  const from = safePage * safePageSize;
  const to = from + safePageSize - 1;

  const authorJoin = career
    ? `author:profiles!user_id!inner(${PROFILE_FIELDS})`
    : `author:profiles!user_id(${PROFILE_FIELDS})`;

  let query = supabase
    .from('posts')
    .select(`*, ${authorJoin}, likes(user_id), comments(id), saved_posts(user_id)`)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (category && category !== 'Todos' && ALLOWED_CATEGORIES.includes(category)) {
    query = query.eq('category', category);
  }

  if (career && career.trim()) {
    query = query.eq('author.career', career.trim().slice(0, 80));
  }

  const safeSearch = sanitizeSearchTerm(searchQuery);
  if (safeSearch) {
    query = query.ilike('content', `%${safeSearch}%`);
  }

  const { data, error } = await query;
  if (error) throw error;

  const posts = (data || []).map((post) => enrichPost(post, currentUserId));
  return {
    posts,
    hasMore: posts.length === safePageSize,
  };
}

/**
 * Obtener un post por su ID con datos del autor, likes y guardados.
 */
export async function getPostById(postId) {
  if (!postId) return null;
  const currentUserId = await getCurrentUserId();

  const { data, error } = await supabase
    .from('posts')
    .select(`*, author:profiles!user_id(${PROFILE_FIELDS}), likes(user_id), comments(id), saved_posts(user_id)`)
    .eq('id', postId)
    .single();

  if (error) throw error;
  return data ? enrichPost(data, currentUserId) : null;
}

/**
 * Obtener los posts de un usuario específico.
 */
export async function getPostsByUser(userId) {
  if (!userId) return [];
  const currentUserId = await getCurrentUserId();

  const { data, error } = await supabase
    .from('posts')
    .select(`*, author:profiles!user_id(${PROFILE_FIELDS}), likes(user_id), comments(id), saved_posts(user_id)`)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data || []).map((post) => enrichPost(post, currentUserId));
}

/**
 * Crear una nueva publicación usando siempre el usuario de la sesión activa.
 * @param {object} data - { content, category, imageUrl }
 */
export async function createPost({ content, category, imageUrl }) {
  const userId = await requireUserId();

  const cleanContent = String(content || '').trim();
  if (!cleanContent) {
    throw new Error('El contenido de la publicación no puede estar vacío.');
  }
  if (cleanContent.length > MAX_POST_LENGTH) {
    throw new Error(`La publicación supera el límite de ${MAX_POST_LENGTH} caracteres.`);
  }

  const cleanCategory = String(category || 'General').trim();
  if (!ALLOWED_CATEGORIES.includes(cleanCategory)) {
    throw new Error('La categoría seleccionada no es válida.');
  }

  const validatedImageUrl = validatePostImageUrl(imageUrl);

  const { data, error } = await supabase
    .from('posts')
    .insert({
      user_id: userId,
      content: cleanContent,
      category: cleanCategory,
      image_url: validatedImageUrl,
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
 * Eliminar un post (propio o como admin, validado por RLS) y limpiar su archivo adjunto en Storage si pertenece al usuario.
 */
export async function deletePost(postId, imageUrl = null) {
  const userId = await requireUserId();
  if (!postId) throw new Error('ID de publicación inválido.');

  const { data, error } = await supabase
    .from('posts')
    .delete()
    .eq('id', postId)
    .select('id');

  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error('No tienes permisos para eliminar esta publicación.');
  }

  const filePath = extractPostImagePath(imageUrl);
  if (filePath && filePath.startsWith(`${userId}/`)) {
    try {
      await supabase.storage.from('post-images').remove([filePath]);
    } catch (storageErr) {
      if (import.meta.env.DEV) {
        console.warn('No se pudo eliminar el archivo de Storage:', storageErr);
      }
    }
  }
}

/**
 * Alternar like en un post y generar notificación si aplica.
 */
export async function toggleLike(postId, _userId, postOwnerId) {
  const userId = await requireUserId();
  if (!postId) throw new Error('ID de publicación inválido.');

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
    if (error && error.code !== '23505') throw error;

    if (!error && postOwnerId && postOwnerId !== userId) {
      try {
        await createNotification({
          userId: postOwnerId,
          actorId: userId,
          postId,
          type: 'like',
        });
      } catch {
        // No interrumpir el like si falla la notificación
      }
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
 */
export async function toggleSavePost(postId) {
  const userId = await requireUserId();
  if (!postId) throw new Error('ID de publicación inválido.');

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
    if (error && error.code !== '23505') throw error;
    return { isSaved: true };
  }
}

/**
 * Obtener todas las publicaciones guardadas por un usuario.
 */
export async function getSavedPostsByUser(userId) {
  if (!userId) return [];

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
 */
export async function reportPost({ postId, reason }) {
  const reporterId = await requireUserId();
  if (!postId) throw new Error('ID de publicación inválido.');

  const cleanReason = String(reason || '').trim();
  if (!cleanReason) {
    throw new Error('Debes indicar el motivo del reporte.');
  }
  if (cleanReason.length > MAX_REPORT_REASON_LENGTH) {
    throw new Error(`El motivo no puede superar los ${MAX_REPORT_REASON_LENGTH} caracteres.`);
  }

  const { error } = await supabase.from('reports').insert({
    reporter_id: reporterId,
    post_id: postId,
    reason: cleanReason,
  });

  if (error) throw error;
}

/**
 * Obtener los comentarios de un post con datos del autor, hilo (parent_id) y likes.
 */
export async function getComments(postId) {
  if (!postId) return [];

  const currentUserId = await getCurrentUserId();

  const { data, error } = await supabase
    .from('comments')
    .select(`*, author:profiles!user_id(${PROFILE_FIELDS}), comment_likes(user_id)`)
    .eq('post_id', postId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data || []).map((comment) => enrichComment(comment, currentUserId));
}

/**
 * Agregar un comentario (o respuesta en hilo si se pasa parentId) y generar notificación si aplica.
 */
export async function addComment({ postId, content, postOwnerId, parentId = null }) {
  const userId = await requireUserId();
  if (!postId) throw new Error('ID de publicación inválido.');

  const cleanContent = String(content || '').trim();
  if (!cleanContent) {
    throw new Error('El comentario no puede estar vacío.');
  }
  if (cleanContent.length > MAX_COMMENT_LENGTH) {
    throw new Error(`El comentario supera el límite de ${MAX_COMMENT_LENGTH} caracteres.`);
  }

  const cleanParentId = parentId ? String(parentId).trim() : null;

  const { data, error } = await supabase
    .from('comments')
    .insert({
      post_id: postId,
      user_id: userId,
      content: cleanContent,
      parent_id: cleanParentId,
    })
    .select(`*, author:profiles!user_id(${PROFILE_FIELDS}), comment_likes(user_id)`)
    .single();

  if (error) throw error;

  if (postOwnerId && postOwnerId !== userId) {
    try {
      await createNotification({
        userId: postOwnerId,
        actorId: userId,
        postId,
        type: 'comment',
      });
    } catch {
      // No interrumpir el comentario si falla la notificación
    }
  }

  return enrichComment(data, userId);
}

/**
 * Alternar reacción/like en un comentario de forma idempotente.
 */
export async function toggleCommentLike(commentId) {
  const userId = await requireUserId();
  if (!commentId) throw new Error('ID de comentario inválido.');

  const { data: existing, error: findError } = await supabase
    .from('comment_likes')
    .select('id')
    .eq('comment_id', commentId)
    .eq('user_id', userId)
    .maybeSingle();

  if (findError) throw findError;

  if (existing) {
    const { error } = await supabase.from('comment_likes').delete().eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('comment_likes')
      .insert({ comment_id: commentId, user_id: userId });
    if (error && error.code !== '23505') throw error;
  }

  const { count, error: countError } = await supabase
    .from('comment_likes')
    .select('*', { count: 'exact', head: true })
    .eq('comment_id', commentId);

  if (countError) throw countError;

  return {
    likesCount: count || 0,
    isLiked: !existing,
  };
}

/**
 * Eliminar un comentario (propio o como admin, validado por RLS).
 */
export async function deleteComment(commentId) {
  await requireUserId();
  if (!commentId) throw new Error('ID de comentario inválido.');

  const { data, error } = await supabase
    .from('comments')
    .delete()
    .eq('id', commentId)
    .select('id');

  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error('No tienes permisos para eliminar este comentario.');
  }
}

/**
 * Obtener un comentario por su ID con datos del autor y likes (para Realtime).
 */
export async function getCommentById(commentId) {
  if (!commentId) return null;

  const currentUserId = await getCurrentUserId();

  const { data, error } = await supabase
    .from('comments')
    .select(`*, author:profiles!user_id(${PROFILE_FIELDS}), comment_likes(user_id)`)
    .eq('id', commentId)
    .maybeSingle();

  if (error) throw error;
  return data ? enrichComment(data, currentUserId) : null;
}

/**
 * Obtener el conteo actualizado de likes de un post y si el usuario actual dio like.
 */
export async function getPostLikesSummary(postId) {
  if (!postId) return { likesCount: 0, isLiked: false };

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