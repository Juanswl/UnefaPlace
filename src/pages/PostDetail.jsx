/**
- PostDetail.jsx
- Vista de detalle de una publicación.
- Muestra el post completo, Optimistic UI en likes y comentarios,
- comentarios planos tipo hilo de 1 nivel, enlaces a perfiles y eliminación propia o de admin.
 */
import { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Send,
  Heart,
  Trash2,
  FileText,
  ExternalLink,
  CornerDownRight,
  X,
  MessageCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePresence } from '../context/PresenceContext';
import supabase from '../lib/supabaseClient';
import {
  getPostById,
  toggleLike,
  deletePost,
  getComments,
  getCommentById,
  addComment,
  deleteComment,
  toggleCommentLike,
} from '../services/postService';
import { getOrCreateConversation } from '../services/dmService';
import { categoriaBadge, formatSemester, formatRelativeTime } from '../lib/constants';
import { isPdfUrl, extractPdfName } from '../utils/fileOptimizer';
import PostSkeleton from '../components/PostSkeleton';
import Avatar from '../components/Avatar';

export default function PostDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { isUserOnline } = usePresence();
  const navigate = useNavigate();

  const [post, setPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [replyingTo, setReplyingTo] = useState(null); // { rootId, authorName }
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [isLiked, setIsLiked] = useState(false);

  const [confirmDeletePost, setConfirmDeletePost] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState(null);
  const [startingDm, setStartingDm] = useState(false);
  const [dmError, setDmError] = useState('');

  const commentInputRef = useRef(null);
  const postLikeInFlightRef = useRef(false);
  const commentLikeInFlightRef = useRef(new Set());
  const startingDmRef = useRef(false);

  /** Cargar el post y sus comentarios */
  useEffect(() => {
    setDmError('');
    const fetchData = async () => {
      setLoading(true);
      try {
        const [postData, commentsData] = await Promise.all([
          getPostById(id),
          getComments(id),
        ]);
        setPost(postData);
        setLikesCount(postData?.likesCount || 0);
        setIsLiked(postData?.isLiked || false);
        setComments(commentsData);
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Error cargando detalle del post:', {
            message: err?.message,
            code: err?.code,
            details: err?.details,
            hint: err?.hint,
            raw: err,
          });
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id]);

  // Suscripción en tiempo real a comentarios de este post
  useEffect(() => {
    if (!id) return;

    const channel = supabase
      .channel(`post-${id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'comments',
          filter: `post_id=eq.${id}`,
        },
        async (payload) => {
          try {
            const incoming = await getCommentById(payload.new.id);
            if (!incoming) return;
            setComments((prev) => {
              if (prev.some((c) => c.id === incoming.id)) return prev;
              return [...prev, incoming];
            });
          } catch (err) {
            if (import.meta.env.DEV) {
              console.error('Error cargando comentario en tiempo real:', err);
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'comments',
          filter: `post_id=eq.${id}`,
        },
        (payload) => {
          const deletedId = payload.old?.id;
          if (!deletedId) return;
          setComments((prev) =>
            prev.filter((c) => c.id !== deletedId && c.parent_id !== deletedId)
          );
          setReplyingTo((prev) => (prev?.rootId === deletedId ? null : prev));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  /** Agrupar comentarios en hilos de 1 nivel (raíz + respuestas) */
  const threadedComments = useMemo(() => {
    const byId = new Map(comments.map((c) => [c.id, c]));
    const roots = [];
    const repliesMap = new Map();

    for (const comment of comments) {
      if (!comment.parent_id) {
        roots.push(comment);
      } else {
        const parent = byId.get(comment.parent_id);
        const rootId = parent?.parent_id ? parent.parent_id : comment.parent_id;
        if (!repliesMap.has(rootId)) repliesMap.set(rootId, []);
        repliesMap.get(rootId).push(comment);
      }
    }

    return roots.map((root) => ({
      ...root,
      replies: repliesMap.get(root.id) || [],
    }));
  }, [comments]);

  /** Optimistic UI en likes del post */
  const handleLike = async () => {
    if (!user || !post || postLikeInFlightRef.current) return;

    postLikeInFlightRef.current = true;
    const prevLiked = isLiked;
    const prevCount = likesCount;
    const nextLiked = !prevLiked;
    const nextCount = nextLiked ? prevCount + 1 : Math.max(0, prevCount - 1);

    setIsLiked(nextLiked);
    setLikesCount(nextCount);

    try {
      const result = await toggleLike(post.id, user.id, post.user_id);
      setLikesCount(result.likesCount);
      setIsLiked(result.isLiked);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error al dar like:', err);
      }
      setIsLiked(prevLiked);
      setLikesCount(prevCount);
    } finally {
      postLikeInFlightRef.current = false;
    }
  };

  /** Optimistic UI en likes de comentarios */
  const handleCommentLike = async (comment) => {
    if (!user || !comment?.id) return;
    if (commentLikeInFlightRef.current.has(comment.id)) return;

    commentLikeInFlightRef.current.add(comment.id);

    const prevLiked = Boolean(comment.isLiked);
    const prevCount = Number(comment.likesCount) || 0;
    const nextLiked = !prevLiked;
    const nextCount = nextLiked ? prevCount + 1 : Math.max(0, prevCount - 1);

    setComments((prev) =>
      prev.map((c) =>
        c.id === comment.id ? { ...c, isLiked: nextLiked, likesCount: nextCount } : c
      )
    );

    try {
      const result = await toggleCommentLike(comment.id);
      setComments((prev) =>
        prev.map((c) =>
          c.id === comment.id
            ? { ...c, isLiked: result.isLiked, likesCount: result.likesCount }
            : c
        )
      );
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error al reaccionar al comentario:', err);
      }
      setComments((prev) =>
        prev.map((c) =>
          c.id === comment.id ? { ...c, isLiked: prevLiked, likesCount: prevCount } : c
        )
      );
    } finally {
      commentLikeInFlightRef.current.delete(comment.id);
    }
  };

  /** Activar modo respuesta apuntando siempre al comentario raíz del hilo */
  const handleStartReply = (targetComment, rootId) => {
    if (!user) return;
    const authorName = targetComment.author?.full_name || 'Usuario UNEFA';
    setReplyingTo({
      rootId: rootId || targetComment.parent_id || targetComment.id,
      authorName,
    });
    requestAnimationFrame(() => {
      commentInputRef.current?.focus();
    });
  };

  /** Abrir o crear conversación directa con el autor del post */
  const handleMessageAuthor = async () => {
    if (!user || !post?.user_id || post.user_id === user.id || startingDmRef.current) return;
    startingDmRef.current = true;
    setStartingDm(true);
    setDmError('');
    try {
      const conversation = await getOrCreateConversation(post.user_id);
      navigate(`/messages/${conversation.id}`);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error abriendo conversación desde publicación:', err);
      }
      setDmError(err?.message || 'No se pudo abrir el chat. Intenta de nuevo.');
    } finally {
      startingDmRef.current = false;
      setStartingDm(false);
    }
  };

  /** Eliminar el post actual */
  const handleDeletePost = async () => {
    if (deletingPost || !post) return;
    setDeletingPost(true);
    try {
      await deletePost(post.id, post.image_url);
      navigate('/', { replace: true });
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error eliminando post:', err);
      }
      setDeletingPost(false);
      setConfirmDeletePost(false);
    }
  };

  /** Enviar un nuevo comentario o respuesta */
  const handleSendComment = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!newComment.trim() || sending || !post) return;

    setSending(true);
    try {
      const comment = await addComment({
        postId: id,
        userId: user.id,
        content: newComment.trim(),
        postOwnerId: post.user_id,
        parentId: replyingTo?.rootId || null,
      });
      setComments((prev) => {
        if (prev.some((c) => c.id === comment.id)) return prev;
        return [...prev, comment];
      });
      setNewComment('');
      setReplyingTo(null);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error al comentar:', err);
      }
    } finally {
      setSending(false);
    }
  };

  /** Eliminar un comentario propio o como admin (y sus respuestas en estado local) */
  const handleDeleteComment = async (commentId) => {
    try {
      await deleteComment(commentId);
      setComments((prev) =>
        prev.filter((c) => c.id !== commentId && c.parent_id !== commentId)
      );
      setConfirmDeleteCommentId(null);
      setReplyingTo((prev) => (prev?.rootId === commentId ? null : prev));
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error eliminando comentario:', err);
      }
    }
  };

  /** Renderizar comentario individual o respuesta en estilo plano tipo Threads/X */
  const renderCommentItem = (comment, { isReply = false, rootId = null } = {}) => {
    const isCommentOwner = user && user.id === comment.user_id;
    const canDeleteComment = Boolean(isCommentOwner || user?.is_admin);
    const commentAuthorUrl = comment.author?.username
      ? `/profile/${comment.author.username}`
      : '/profile';
    const commentLikesCount = Number(comment.likesCount) || 0;

    return (
      <div
        key={comment.id}
        className="group flex animate-micro-fade-up items-start gap-2.5"
      >
        <Link to={commentAuthorUrl} className="mt-0.5 shrink-0">
          <Avatar
            src={comment.author?.avatar_url}
            name={comment.author?.full_name}
            sizeClass={isReply ? 'h-7 w-7' : 'h-8 w-8'}
            textClass={isReply ? 'text-[11px]' : 'text-xs'}
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <Link
              to={commentAuthorUrl}
              className="truncate text-[13px] font-semibold text-slate-900 hover:underline dark:text-zinc-100"
            >
              {comment.author?.full_name || 'Usuario UNEFA'}
            </Link>
            <span className="text-[11px] text-slate-400 dark:text-zinc-500">
              {formatRelativeTime(comment.created_at)}
            </span>
          </div>

          {canDeleteComment && confirmDeleteCommentId === comment.id ? (
            <div className="mt-1.5 inline-flex animate-micro-fade-up items-center gap-2 rounded-xl bg-red-50 px-2.5 py-1 text-xs dark:bg-red-950/50">
              <span className="font-medium text-red-600 dark:text-red-400">
                {isCommentOwner ? '¿Borrar comentario?' : '¿Borrar como admin?'}
              </span>
              <button
                type="button"
                onClick={() => handleDeleteComment(comment.id)}
                className="rounded-lg bg-red-600 px-2 py-0.5 font-semibold text-white hover:bg-red-700"
              >
                Sí
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteCommentId(null)}
                className="rounded-lg bg-white px-2 py-0.5 font-medium text-slate-600 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              >
                No
              </button>
            </div>
          ) : (
            <p className="mt-0.5 whitespace-pre-line wrap-break-word text-sm leading-relaxed text-slate-800 dark:text-zinc-200">
              {comment.content}
            </p>
          )}

          {/* Barra de acciones alineada al ras: Me gusta · Responder · Eliminar */}
          {confirmDeleteCommentId !== comment.id && (
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleCommentLike(comment)}
                className={`inline-flex min-h-7 touch-manipulation select-none items-center gap-1.5 rounded-full py-0.5 pr-1.5 text-xs font-medium transition-all duration-150 active:scale-95 ${
                  comment.isLiked
                    ? 'text-red-500 dark:text-red-400'
                    : 'text-slate-500 hover:text-red-500 dark:text-zinc-400 dark:hover:text-red-400'
                }`}
              >
                <Heart
                  key={comment.isLiked ? 'c-liked' : 'c-unliked'}
                  size={15}
                  fill={comment.isLiked ? 'currentColor' : 'none'}
                  className={comment.isLiked ? 'animate-micro-pop' : ''}
                />
                <span>{commentLikesCount > 0 ? commentLikesCount : 'Me gusta'}</span>
              </button>

              {user && (
                <button
                  type="button"
                  onClick={() => handleStartReply(comment, rootId || comment.id)}
                  className="inline-flex min-h-7 touch-manipulation select-none items-center rounded-full px-1.5 py-0.5 text-xs font-medium text-slate-500 transition-all duration-150 active:scale-95 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                >
                  Responder
                </button>
              )}

              {canDeleteComment && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteCommentId(comment.id)}
                  className="inline-flex min-h-7 touch-manipulation select-none items-center gap-1 rounded-full px-1.5 py-0.5 text-xs font-medium text-slate-400 transition-all duration-150 active:scale-95 hover:text-red-500 dark:text-zinc-500 dark:hover:text-red-400"
                >
                  <Trash2 size={14} />
                  Eliminar
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  if (loading) {
    return <PostSkeleton count={1} />;
  }

  if (!post) {
    return (
      <div className="py-16 text-center">
        <p className="text-slate-500 dark:text-zinc-400">Publicación no encontrada</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-4 text-sm font-semibold text-blue-700 hover:underline dark:text-blue-400"
        >
          Volver al inicio
        </button>
      </div>
    );
  }

  const badgeClass = categoriaBadge[post.category] || 'bg-slate-100 text-slate-600';
  const isPostOwner = user && user.id === post.user_id;
  const canDeletePost = Boolean(isPostOwner || user?.is_admin);
  const authorUrl = post.author?.username ? `/profile/${post.author.username}` : '/profile';

  return (
    <div className="pb-28 lg:pb-8">
      {/* Barra superior de volver */}
      <div className="border-b border-slate-200/80 px-4 py-3 dark:border-zinc-800/80 sm:px-5">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="flex touch-manipulation select-none items-center gap-1.5 text-sm font-medium text-slate-700 transition-all duration-150 active:scale-95 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-zinc-100"
        >
          <ArrowLeft size={17} />
          Volver
        </button>
      </div>

      {/* Post completo */}
      <article className="border-b border-slate-200/80 bg-white px-4 py-4 dark:border-zinc-800/80 dark:bg-[#101010] sm:px-5">
        {/* Cabecera del autor */}
        <div className="flex items-start gap-3">
          <Link to={authorUrl} className="relative shrink-0">
            <Avatar
              src={post.author?.avatar_url}
              name={post.author?.full_name}
              sizeClass="h-11 w-11"
              textClass="text-sm"
            />
            {isUserOnline(post.user_id) && (
              <span
                className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#101010]"
                title="En línea"
              />
            )}
          </Link>
          <div className="min-w-0 flex-1">
            <Link
              to={authorUrl}
              className="block truncate text-sm font-semibold text-slate-900 hover:underline dark:text-zinc-100"
            >
              {post.author?.full_name}
            </Link>
            <p className="truncate text-xs text-slate-500 dark:text-zinc-400">
              <Link to={authorUrl} className="hover:underline">
                @{post.author?.username}
              </Link>{' '}
              · {post.author?.career} · {formatSemester(post.author?.semester)}
            </p>
            <p className="mt-0.5 text-xs text-slate-400 dark:text-zinc-500">
              {formatRelativeTime(post.created_at)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
              {post.category}
            </span>
            {canDeletePost && !confirmDeletePost && (
              <button
                type="button"
                onClick={() => setConfirmDeletePost(true)}
                className="touch-manipulation select-none rounded-full p-2 text-slate-400 transition-all duration-150 active:scale-90 hover:bg-red-50 hover:text-red-500 dark:text-zinc-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                aria-label="Eliminar publicación"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Confirmación rápida de borrado de post */}
        {canDeletePost && confirmDeletePost && (
          <div className="mt-3 flex animate-micro-fade-up items-center justify-between rounded-xl bg-red-50 px-3 py-2 text-xs dark:bg-red-950/50">
            <span className="font-medium text-red-700 dark:text-red-300">
              {isPostOwner ? '¿Eliminar esta publicación?' : '¿Eliminar esta publicación como admin?'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeletePost(false)}
                disabled={deletingPost}
                className="rounded-lg px-2 py-1 font-medium text-slate-600 hover:bg-white dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeletePost}
                disabled={deletingPost}
                className="rounded-lg bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deletingPost ? 'Borrando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        )}

        {/* Contenido */}
        <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-slate-800 dark:text-zinc-100">
          {post.content}
        </p>

        {/* Imagen o PDF adjunto */}
        {post.image_url && (
          <div className="mt-3">
            {isPdfUrl(post.image_url) ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-950/70 dark:text-red-400">
                    <FileText size={21} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800 dark:text-zinc-100">
                      {extractPdfName(post.image_url)}
                    </p>
                    <p className="text-[11px] font-medium uppercase text-slate-400 dark:text-zinc-500">
                      Documento PDF
                    </p>
                  </div>
                </div>
                <a
                  href={post.image_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0B2545] px-3 py-1.5 text-xs font-semibold text-white transition-all duration-150 active:scale-95 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <span>Ver PDF</span>
                  <ExternalLink size={14} />
                </a>
              </div>
            ) : (
              <img
                src={post.image_url}
                alt="Imagen del post"
                className="max-h-110 w-full rounded-2xl border border-slate-200/70 object-cover dark:border-zinc-800"
                loading="lazy"
              />
            )}
          </div>
        )}

        {/* Like y Mensaje directo */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleLike}
            className={`inline-flex min-h-9 touch-manipulation select-none items-center gap-1.5 rounded-full px-2.5 py-1 text-sm transition-all duration-150 active:scale-95 ${
              isLiked
                ? 'font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40'
                : 'text-slate-500 hover:bg-slate-100 hover:text-red-500 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-red-400'
            }`}
          >
            <Heart
              key={isLiked ? 'post-liked' : 'post-unliked'}
              size={19}
              fill={isLiked ? 'currentColor' : 'none'}
              className={isLiked ? 'animate-micro-pop' : ''}
            />
            <span>
              {likesCount} {likesCount === 1 ? 'like' : 'likes'}
            </span>
          </button>

          {user && !isPostOwner && post.user_id && (
            <button
              type="button"
              onClick={handleMessageAuthor}
              disabled={startingDm}
              className={`inline-flex min-h-9 touch-manipulation select-none items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 active:scale-95 disabled:opacity-50 ${
                post.category === 'Mercado'
                  ? 'bg-[#0B2545] text-white hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
              }`}
            >
              <MessageCircle size={15} />
              <span>{startingDm ? 'Abriendo...' : 'Enviar mensaje'}</span>
            </button>
          )}
        </div>

        {dmError && (
          <p className="mt-2 animate-micro-fade-up rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {dmError}
          </p>
        )}
      </article>

      {/* Sección de comentarios planos con hilos de 1 nivel */}
      <div className="bg-white px-4 py-4 dark:bg-[#101010] sm:px-5">
        <div className="mb-3.5 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Comentarios ({comments.length})
          </h3>
        </div>

        {/* Lista de comentarios agrupados por hilo */}
        {threadedComments.length === 0 ? (
          <div className="rounded-2xl bg-slate-50/80 px-4 py-8 text-center dark:bg-zinc-900/50">
            <p className="text-sm text-slate-500 dark:text-zinc-400">
              Sé el primero en comentar este hilo.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-zinc-800/70">
            {threadedComments.map((rootComment) => (
              <div key={rootComment.id} className="py-3.5 first:pt-0 last:pb-0">
                {renderCommentItem(rootComment, { isReply: false, rootId: rootComment.id })}

                {rootComment.replies.length > 0 && (
                  <div className="ml-8 mt-3 space-y-3 border-l-2 border-slate-200/80 pl-3.5 dark:border-zinc-800 sm:ml-10">
                    {rootComment.replies.map((reply) =>
                      renderCommentItem(reply, { isReply: true, rootId: rootComment.id })
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Input para nuevo comentario o respuesta - sin <form> para evitar sugerencias de contraseña en Android/Gboard */}
      <div className="fixed bottom-16 left-0 right-0 z-40 border-t border-slate-200/80 bg-white/95 px-4 py-2.5 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#0A0A0A]/95 lg:static lg:border-t lg:bg-white lg:px-5 dark:lg:bg-[#101010]">
        {replyingTo && (
          <div className="mx-auto mb-2 flex max-w-lg animate-micro-fade-up items-center justify-between rounded-xl bg-slate-100 px-3 py-1.5 text-xs text-slate-600 dark:bg-zinc-900 dark:text-zinc-300 lg:max-w-none">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <CornerDownRight size={15} className="shrink-0 text-blue-600 dark:text-blue-400" />
              <span className="truncate">
                Respondiendo a <strong className="font-semibold">{replyingTo.authorName}</strong>
              </span>
            </span>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              className="ml-2 rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              aria-label="Cancelar respuesta"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="mx-auto flex max-w-lg items-center gap-2 lg:max-w-none">
          <textarea
            ref={commentInputRef}
            rows={1}
            name="comment"
            id="new-comment"
            autoComplete="off"
            autoCapitalize="sentences"
            enterKeyHint="send"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendComment(e);
              }
            }}
            placeholder={
              replyingTo
                ? `Responder a ${replyingTo.authorName}...`
                : 'Escribe un comentario...'
            }
            className="flex-1 resize-none rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500 dark:focus:border-blue-500 dark:focus:ring-blue-950"
          />
          <button
            type="button"
            onClick={handleSendComment}
            disabled={!newComment.trim() || sending}
            className="flex h-10 w-10 shrink-0 touch-manipulation select-none items-center justify-center rounded-full bg-[#0B2545] text-white transition-all duration-150 active:scale-95 hover:bg-blue-900 disabled:opacity-40 dark:bg-blue-600 dark:hover:bg-blue-500"
            aria-label="Enviar comentario"
          >
            <Send size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}