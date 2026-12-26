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
          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <Link
              to={commentAuthorUrl}
              className="truncate text-[14px] font-bold text-[#0F1419] hover:underline dark:text-[#E7E9EA]"
            >
              {comment.author?.full_name || 'Usuario UNEFA'}
            </Link>
            <span className="text-xs text-[#536471] dark:text-[#71767B]">
              · {formatRelativeTime(comment.created_at)}
            </span>
          </div>

          {canDeleteComment && confirmDeleteCommentId === comment.id ? (
            <div className="mt-1.5 inline-flex animate-micro-fade-up items-center gap-2 rounded-xl border border-[#F91880]/30 bg-[#F91880]/10 px-2.5 py-1 text-xs">
              <span className="font-medium text-[#F91880]">
                {isCommentOwner ? '¿Borrar comentario?' : '¿Borrar como admin?'}
              </span>
              <button
                type="button"
                onClick={() => handleDeleteComment(comment.id)}
                className="rounded-full bg-[#F91880] px-2.5 py-0.5 font-bold text-white hover:opacity-90"
              >
                Sí
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteCommentId(null)}
                className="rounded-full bg-white px-2.5 py-0.5 font-medium text-[#536471] hover:bg-[#EFF3F4] dark:bg-[#16181C] dark:text-[#E7E9EA] dark:hover:bg-[#2F3336]"
              >
                No
              </button>
            </div>
          ) : (
            <p className="mt-0.5 whitespace-pre-line wrap-break-word text-[14px] leading-relaxed text-[#0F1419] dark:text-[#E7E9EA]">
              {comment.content}
            </p>
          )}

          {/* Barra de acciones alineada al ras: Me gusta · Responder · Eliminar */}
          {confirmDeleteCommentId !== comment.id && (
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleCommentLike(comment)}
                className={`inline-flex min-h-7 touch-manipulation select-none items-center gap-1.5 rounded-full py-0.5 pr-1.5 text-xs font-medium transition-colors duration-150 active:scale-95 ${
                  comment.isLiked
                    ? 'text-[#F91880]'
                    : 'text-[#536471] hover:text-[#F91880] dark:text-[#71767B] dark:hover:text-[#F91880]'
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
                  className="inline-flex min-h-7 touch-manipulation select-none items-center rounded-full px-1.5 py-0.5 text-xs font-medium text-[#536471] transition-colors duration-150 active:scale-95 hover:text-[#1D9BF0] dark:text-[#71767B] dark:hover:text-[#1D9BF0]"
                >
                  Responder
                </button>
              )}

              {canDeleteComment && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteCommentId(comment.id)}
                  className="inline-flex min-h-7 touch-manipulation select-none items-center gap-1 rounded-full px-1.5 py-0.5 text-xs font-medium text-[#536471] transition-colors duration-150 active:scale-95 hover:text-[#F91880] dark:text-[#71767B] dark:hover:text-[#F91880]"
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
      {/* Barra superior sticky estilo X */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 flex items-center gap-3 border-b border-[#EFF3F4] bg-white/80 px-4 py-3 backdrop-blur-md dark:border-[#2F3336] dark:bg-black/70 lg:top-0 sm:px-5">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="flex h-8 w-8 touch-manipulation select-none items-center justify-center rounded-full text-[#0F1419] transition-colors active:scale-90 hover:bg-[#0F1419]/[0.08] dark:text-[#E7E9EA] dark:hover:bg-[#E7E9EA]/[0.1]"
          aria-label="Volver"
        >
          <ArrowLeft size={19} />
        </button>
        <h2 className="text-[17px] font-bold text-[#0F1419] dark:text-[#E7E9EA]">Publicación</h2>
      </div>

      {/* Post completo */}
      <article className="border-b border-[#EFF3F4] bg-white px-4 py-4 dark:border-[#2F3336] dark:bg-black sm:px-5">
        {/* Cabecera del autor */}
        <div className="flex items-start gap-3">
          <Link to={authorUrl} className="relative shrink-0">
            <Avatar
              src={post.author?.avatar_url}
              name={post.author?.full_name}
              sizeClass="h-10 w-10"
              textClass="text-xs"
            />
            {isUserOnline(post.user_id) && (
              <span
                className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-black"
                title="En línea"
              />
            )}
          </Link>
          <div className="min-w-0 flex-1">
            <Link
              to={authorUrl}
              className="block truncate text-[15px] font-bold text-[#0F1419] hover:underline dark:text-[#E7E9EA]"
            >
              {post.author?.full_name}
            </Link>
            <p className="truncate text-xs text-[#536471] dark:text-[#71767B]">
              <Link to={authorUrl} className="hover:underline">
                @{post.author?.username}
              </Link>{' '}
              · {post.author?.career} · {formatSemester(post.author?.semester)}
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
                className="touch-manipulation select-none rounded-full p-2 text-[#536471] transition-colors duration-150 active:scale-90 hover:bg-[#F91880]/10 hover:text-[#F91880] dark:text-[#71767B] dark:hover:bg-[#F91880]/15 dark:hover:text-[#F91880]"
                aria-label="Eliminar publicación"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Confirmación rápida de borrado de post */}
        {canDeletePost && confirmDeletePost && (
          <div className="mt-3 flex animate-micro-fade-up items-center justify-between rounded-xl border border-[#F91880]/30 bg-[#F91880]/10 px-3 py-2 text-xs">
            <span className="font-medium text-[#F91880]">
              {isPostOwner ? '¿Eliminar esta publicación?' : '¿Eliminar esta publicación como admin?'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeletePost(false)}
                disabled={deletingPost}
                className="rounded-full px-2.5 py-1 font-medium text-[#536471] hover:bg-white/70 dark:text-[#E7E9EA] dark:hover:bg-white/10"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeletePost}
                disabled={deletingPost}
                className="rounded-full bg-[#F91880] px-3 py-1 font-bold text-white hover:opacity-90 disabled:opacity-50"
              >
                {deletingPost ? 'Borrando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        )}

        {/* Contenido */}
        <p className="mt-3 whitespace-pre-line text-[16px] leading-relaxed text-[#0F1419] dark:text-[#E7E9EA]">
          {post.content}
        </p>

        {/* Imagen o PDF adjunto */}
        {post.image_url && (
          <div className="mt-3">
            {isPdfUrl(post.image_url) ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#EFF3F4] bg-[#F7F9F9] p-3 dark:border-[#2F3336] dark:bg-[#16181C]">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F91880]/10 text-[#F91880]">
                    <FileText size={20} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#0F1419] dark:text-[#E7E9EA]">
                      {extractPdfName(post.image_url)}
                    </p>
                    <p className="text-[11px] font-medium uppercase text-[#536471] dark:text-[#71767B]">
                      Documento PDF
                    </p>
                  </div>
                </div>
                <a
                  href={post.image_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#1D9BF0] px-3.5 py-1.5 text-xs font-bold text-white transition-all duration-150 active:scale-95 hover:bg-[#1A8CD8]"
                >
                  <span>Ver PDF</span>
                  <ExternalLink size={13} />
                </a>
              </div>
            ) : (
              <img
                src={post.image_url}
                alt="Imagen del post"
                className="max-h-110 w-full rounded-2xl border border-[#EFF3F4] object-cover dark:border-[#2F3336]"
                loading="lazy"
              />
            )}
          </div>
        )}

        <p className="mt-3 text-xs text-[#536471] dark:text-[#71767B]">
          {formatRelativeTime(post.created_at)}
        </p>

        {/* Like y Mensaje directo */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFF3F4] pt-2.5 dark:border-[#2F3336]">
          <button
            type="button"
            onClick={handleLike}
            className={`group inline-flex min-h-9 touch-manipulation select-none items-center gap-1.5 rounded-full pr-2.5 text-sm transition-colors duration-150 active:scale-95 ${
              isLiked
                ? 'font-semibold text-[#F91880]'
                : 'text-[#536471] hover:text-[#F91880] dark:text-[#71767B] dark:hover:text-[#F91880]'
            }`}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full transition-colors group-hover:bg-[#F91880]/10">
              <Heart
                key={isLiked ? 'post-liked' : 'post-unliked'}
                size={19}
                fill={isLiked ? 'currentColor' : 'none'}
                className={isLiked ? 'animate-micro-pop' : ''}
              />
            </span>
            <span>
              {likesCount} {likesCount === 1 ? 'like' : 'likes'}
            </span>
          </button>

          {user && !isPostOwner && post.user_id && (
            <button
              type="button"
              onClick={handleMessageAuthor}
              disabled={startingDm}
              className={`inline-flex min-h-9 touch-manipulation select-none items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-150 active:scale-95 disabled:opacity-50 ${
                post.category === 'Mercado'
                  ? 'bg-[#1D9BF0] text-white hover:bg-[#1A8CD8]'
                  : 'border border-[#CFD9DE] bg-transparent text-[#0F1419] hover:bg-[#0F1419]/[0.06] dark:border-[#536471] dark:text-[#E7E9EA] dark:hover:bg-white/[0.08]'
              }`}
            >
              <MessageCircle size={15} />
              <span>{startingDm ? 'Abriendo...' : 'Enviar mensaje'}</span>
            </button>
          )}
        </div>

        {dmError && (
          <p className="mt-2 animate-micro-fade-up rounded-xl border border-[#F91880]/30 bg-[#F91880]/10 px-3 py-2 text-xs text-[#F91880]">
            {dmError}
          </p>
        )}
      </article>

      {/* Sección de comentarios planos con hilos de 1 nivel */}
      <div className="bg-white px-4 py-4 dark:bg-black sm:px-5">
        <div className="mb-3.5 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#536471] dark:text-[#71767B]">
            Respuestas ({comments.length})
          </h3>
        </div>

        {/* Lista de comentarios agrupados por hilo */}
        {threadedComments.length === 0 ? (
          <div className="rounded-2xl border border-[#EFF3F4] bg-[#F7F9F9] px-4 py-8 text-center dark:border-[#2F3336] dark:bg-[#16181C]/60">
            <p className="text-sm text-[#536471] dark:text-[#71767B]">
              Sé el primero en responder este hilo.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EFF3F4] dark:divide-[#2F3336]">
            {threadedComments.map((rootComment) => (
              <div key={rootComment.id} className="py-3.5 first:pt-0 last:pb-0">
                {renderCommentItem(rootComment, { isReply: false, rootId: rootComment.id })}

                {rootComment.replies.length > 0 && (
                  <div className="ml-8 mt-3 space-y-3 border-l-2 border-[#EFF3F4] pl-3.5 dark:border-[#2F3336] sm:ml-10">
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
      <div className="fixed bottom-16 left-0 right-0 z-40 border-t border-[#EFF3F4] bg-white/90 px-4 py-2.5 backdrop-blur-md dark:border-[#2F3336] dark:bg-black/90 lg:static lg:border-t lg:bg-white lg:px-5 dark:lg:bg-black">
        {replyingTo && (
          <div className="mx-auto mb-2 flex max-w-lg animate-micro-fade-up items-center justify-between rounded-xl bg-[#EFF3F4] px-3 py-1.5 text-xs text-[#536471] dark:bg-[#16181C] dark:text-[#E7E9EA] lg:max-w-none">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <CornerDownRight size={15} className="shrink-0 text-[#1D9BF0]" />
              <span className="truncate">
                Respondiendo a <strong className="font-semibold">{replyingTo.authorName}</strong>
              </span>
            </span>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              className="ml-2 rounded-full p-1 text-[#536471] hover:bg-black/5 hover:text-[#0F1419] dark:text-[#71767B] dark:hover:bg-white/10 dark:hover:text-[#E7E9EA]"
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
                : 'Publica tu respuesta...'
            }
            className="flex-1 resize-none rounded-full border border-transparent bg-[#EFF3F4] px-4 py-2 text-sm text-[#0F1419] placeholder:text-[#536471] outline-none transition-colors focus:border-[#1D9BF0] focus:bg-white dark:bg-[#202327] dark:text-[#E7E9EA] dark:placeholder:text-[#71767B] dark:focus:border-[#1D9BF0] dark:focus:bg-black"
          />
          <button
            type="button"
            onClick={handleSendComment}
            disabled={!newComment.trim() || sending}
            className="flex h-10 w-10 shrink-0 touch-manipulation select-none items-center justify-center rounded-full bg-[#1D9BF0] text-white transition-all duration-150 active:scale-95 hover:bg-[#1A8CD8] disabled:opacity-40"
            aria-label="Enviar comentario"
          >
            <Send size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}