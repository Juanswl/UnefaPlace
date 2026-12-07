/**
 * PostDetail.jsx
 * Vista de detalle de una publicación.
 * Muestra el post completo, Optimistic UI en likes, enlaces a perfiles,
 * eliminación de post y comentarios propios, y campo para comentar.
 */
import { useState, useEffect } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Send, Heart, Trash2, FileText, ExternalLink } from 'lucide-react';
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
} from '../services/postService';
import { categoriaBadge, formatSemester, formatRelativeTime } from '../lib/constants';
import { isPdfUrl, extractPdfName } from '../utils/fileOptimizer';
import PostSkeleton from '../components/PostSkeleton';

export default function PostDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { isUserOnline } = usePresence();
  const navigate = useNavigate();

  const [post, setPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [isLiked, setIsLiked] = useState(false);

  const [confirmDeletePost, setConfirmDeletePost] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState(null);

  /** Cargar el post y sus comentarios */
  useEffect(() => {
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
        console.error('Error cargando detalle del post:', err);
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
            console.error('Error cargando comentario en tiempo real:', err);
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
          setComments((prev) => prev.filter((c) => c.id !== deletedId));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  /** Optimistic UI en likes */
  const handleLike = async () => {
    if (!user || !post) return;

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
      console.error('Error al dar like:', err);
      setIsLiked(prevLiked);
      setLikesCount(prevCount);
    }
  };

  /** Eliminar el post actual */
  const handleDeletePost = async () => {
    if (deletingPost || !post) return;
    setDeletingPost(true);
    try {
      await deletePost(post.id);
      navigate('/', { replace: true });
    } catch (err) {
      console.error('Error eliminando post:', err);
      setDeletingPost(false);
      setConfirmDeletePost(false);
    }
  };

  /** Enviar un nuevo comentario */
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
      });
      setComments((prev) => [...prev, comment]);
      setNewComment('');
    } catch (err) {
      console.error('Error al comentar:', err);
    } finally {
      setSending(false);
    }
  };

  /** Eliminar un comentario propio */
  const handleDeleteComment = async (commentId) => {
    try {
      await deleteComment(commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setConfirmDeleteCommentId(null);
    } catch (err) {
      console.error('Error eliminando comentario:', err);
    }
  };

  if (loading) {
    return <PostSkeleton count={1} />;
  }

  if (!post) {
    return (
      <div className="py-16 text-center">
        <p className="text-slate-500 dark:text-zinc-400">Publicación no encontrada</p>
        <button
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
    <div className="pb-20 lg:pb-6">
      {/* Barra superior de volver */}
      <div className="border-b border-slate-200/80 px-4 py-3 dark:border-zinc-800/80 sm:px-5">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-zinc-100"
        >
          <ArrowLeft size={16} />
          Volver
        </button>
      </div>

      {/* Post completo */}
      <article className="border-b border-slate-200/80 bg-white px-4 py-4 dark:border-zinc-800/80 dark:bg-[#101010] sm:px-5">
        {/* Cabecera del autor */}
        <div className="flex items-start gap-3">
          <Link to={authorUrl} className="relative shrink-0">
            <img
              src={post.author?.avatar_url}
              alt={post.author?.full_name}
              className="h-11 w-11 rounded-full bg-slate-200 object-cover dark:bg-zinc-800"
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
                onClick={() => setConfirmDeletePost(true)}
                className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500 dark:text-zinc-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                aria-label="Eliminar publicación"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </div>

        {/* Confirmación rápida de borrado de post */}
        {canDeletePost && confirmDeletePost && (
          <div className="mt-3 flex items-center justify-between rounded-xl bg-red-50 px-3 py-2 text-xs dark:bg-red-950/50">
            <span className="font-medium text-red-700 dark:text-red-300">
              {isPostOwner ? '¿Eliminar esta publicación?' : '¿Eliminar esta publicación como admin?'}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setConfirmDeletePost(false)}
                disabled={deletingPost}
                className="rounded-lg px-2 py-1 font-medium text-slate-600 hover:bg-white dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancelar
              </button>
              <button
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
                    <FileText size={20} />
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
                  className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0B2545] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <span>Ver PDF</span>
                  <ExternalLink size={13} />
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

        {/* Like */}
        <div className="mt-3 flex items-center gap-4">
          <button
            onClick={handleLike}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 py-1 text-sm transition-colors ${
              isLiked
                ? 'font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40'
                : 'text-slate-500 hover:bg-slate-100 hover:text-red-500 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-red-400'
            }`}
          >
            <Heart size={18} fill={isLiked ? 'currentColor' : 'none'} />
            <span>
              {likesCount} {likesCount === 1 ? 'like' : 'likes'}
            </span>
          </button>
        </div>
      </article>

      {/* Sección de comentarios */}
      <div className="bg-white dark:bg-[#101010]">
        <h3 className="border-b border-slate-200/80 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-zinc-800/80 dark:text-zinc-400 sm:px-5">
          Comentarios ({comments.length})
        </h3>

        {/* Lista de comentarios */}
        {comments.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-400 dark:text-zinc-500 sm:px-5">
            Sé el primero en comentar
          </p>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-zinc-800/80">
            {comments.map((comment) => {
              const isCommentOwner = user && user.id === comment.user_id;
              const commentAuthorUrl = comment.author?.username
                ? `/profile/${comment.author.username}`
                : '/profile';

              return (
                <div key={comment.id} className="flex gap-3 px-4 py-3.5 sm:px-5">
                  <Link to={commentAuthorUrl} className="shrink-0">
                    <img
                      src={comment.author?.avatar_url}
                      alt={comment.author?.full_name}
                      className="h-8 w-8 rounded-full bg-slate-200 object-cover dark:bg-zinc-800"
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Link
                          to={commentAuthorUrl}
                          className="truncate text-sm font-semibold text-slate-900 hover:underline dark:text-zinc-100"
                        >
                          {comment.author?.full_name}
                        </Link>
                        <span className="shrink-0 text-xs text-slate-400 dark:text-zinc-500">
                          {formatRelativeTime(comment.created_at)}
                        </span>
                      </div>

                      {isCommentOwner && confirmDeleteCommentId !== comment.id && (
                        <button
                          onClick={() => setConfirmDeleteCommentId(comment.id)}
                          className="rounded-full p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500 dark:text-zinc-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          aria-label="Eliminar comentario"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>

                    {isCommentOwner && confirmDeleteCommentId === comment.id ? (
                      <div className="mt-1.5 flex items-center gap-2 text-xs">
                        <span className="text-red-600 dark:text-red-400">¿Borrar comentario?</span>
                        <button
                          onClick={() => handleDeleteComment(comment.id)}
                          className="rounded-lg bg-red-600 px-2 py-0.5 font-semibold text-white hover:bg-red-700"
                        >
                          Sí
                        </button>
                        <button
                          onClick={() => setConfirmDeleteCommentId(null)}
                          className="rounded-lg bg-slate-100 px-2 py-0.5 font-medium text-slate-600 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <p className="mt-0.5 text-sm text-slate-700 dark:text-zinc-300">{comment.content}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Input para nuevo comentario - sin <form> para evitar sugerencias de contraseña en Android/Gboard */}
      <div className="fixed bottom-16 left-0 right-0 z-40 border-t border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#0A0A0A]/95 lg:static lg:border-t lg:bg-white lg:px-5 dark:lg:bg-[#101010]">
        <div className="mx-auto flex max-w-lg items-center gap-2 lg:max-w-none">
          <textarea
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
            placeholder="Escribe un comentario..."
            className="flex-1 resize-none rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500 dark:focus:border-blue-500 dark:focus:ring-blue-950"
          />
          <button
            type="button"
            onClick={handleSendComment}
            disabled={!newComment.trim() || sending}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B2545] text-white transition-colors hover:bg-blue-900 disabled:opacity-40 dark:bg-blue-600 dark:hover:bg-blue-500"
            aria-label="Enviar comentario"
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
