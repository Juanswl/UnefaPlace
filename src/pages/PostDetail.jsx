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
        <p className="text-slate-500">Publicación no encontrada</p>
        <button
          onClick={() => navigate('/')}
          className="mt-4 text-sm font-semibold text-blue-700 hover:underline"
        >
          Volver al inicio
        </button>
      </div>
    );
  }

  const badgeClass = categoriaBadge[post.category] || 'bg-slate-100 text-slate-600';
  const isPostOwner = user && user.id === post.user_id;
  const authorUrl = post.author?.username ? `/profile/${post.author.username}` : '/profile';

  return (
    <div className="space-y-4 pb-20">
      {/* Botón volver */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline"
      >
        <ArrowLeft size={16} />
        Volver
      </button>

      {/* Post completo */}
      <article className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Cabecera del autor */}
        <div className="flex items-start gap-3 px-4 pt-4">
          <Link to={authorUrl} className="relative shrink-0">
            <img
              src={post.author?.avatar_url}
              alt={post.author?.full_name}
              className="h-11 w-11 rounded-full bg-slate-200 object-cover"
            />
            {isUserOnline(post.user_id) && (
              <span
                className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                title="En línea"
              />
            )}
          </Link>
          <div className="min-w-0 flex-1">
            <Link
              to={authorUrl}
              className="block truncate text-sm font-semibold text-slate-900 hover:text-blue-700 hover:underline"
            >
              {post.author?.full_name}
            </Link>
            <p className="truncate text-xs text-slate-500">
              <Link to={authorUrl} className="hover:underline">
                @{post.author?.username}
              </Link>{' '}
              · {post.author?.career} • {formatSemester(post.author?.semester)}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              {formatRelativeTime(post.created_at)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
              {post.category}
            </span>
            {isPostOwner && !confirmDeletePost && (
              <button
                onClick={() => setConfirmDeletePost(true)}
                className="rounded-full p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
                aria-label="Eliminar publicación"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </div>

        {/* Confirmación rápida de borrado de post */}
        {isPostOwner && confirmDeletePost && (
          <div className="mx-4 mt-2 flex items-center justify-between rounded-lg bg-red-50 px-3 py-2 text-xs">
            <span className="font-medium text-red-700">¿Eliminar esta publicación?</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setConfirmDeletePost(false)}
                disabled={deletingPost}
                className="rounded px-2 py-1 font-medium text-slate-600 hover:bg-white"
              >
                Cancelar
              </button>
              <button
                onClick={handleDeletePost}
                disabled={deletingPost}
                className="rounded bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deletingPost ? 'Borrando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        )}

        {/* Contenido */}
        <p className="whitespace-pre-line px-4 pt-3 text-[15px] leading-relaxed text-slate-800">
          {post.content}
        </p>

        {/* Imagen o PDF adjunto */}
        {post.image_url && (
          <div className="mt-3 px-4">
            {isPdfUrl(post.image_url) ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-600">
                    <FileText size={20} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {extractPdfName(post.image_url)}
                    </p>
                    <p className="text-[11px] font-medium uppercase text-slate-400">
                      Documento PDF
                    </p>
                  </div>
                </div>
                <a
                  href={post.image_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
                >
                  <span>Ver / Descargar PDF</span>
                  <ExternalLink size={13} />
                </a>
              </div>
            ) : (
              <img
                src={post.image_url}
                alt="Imagen del post"
                className="max-h-112.5 w-full rounded-lg object-cover"
                loading="lazy"
              />
            )}
          </div>
        )}

        {/* Like */}
        <div className="flex items-center gap-4 px-4 py-3">
          <button
            onClick={handleLike}
            className={`flex items-center gap-1.5 text-sm transition-colors ${
              isLiked ? 'font-semibold text-red-500' : 'text-slate-400 hover:text-red-400'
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
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <h3 className="border-b border-slate-100 px-4 py-3 text-sm font-bold text-slate-900">
          Comentarios ({comments.length})
        </h3>

        {/* Lista de comentarios */}
        {comments.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-slate-400">
            Sé el primero en comentar
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {comments.map((comment) => {
              const isCommentOwner = user && user.id === comment.user_id;
              const commentAuthorUrl = comment.author?.username
                ? `/profile/${comment.author.username}`
                : '/profile';

              return (
                <div key={comment.id} className="flex gap-3 px-4 py-3">
                  <Link to={commentAuthorUrl} className="shrink-0">
                    <img
                      src={comment.author?.avatar_url}
                      alt={comment.author?.full_name}
                      className="h-8 w-8 rounded-full bg-slate-200 object-cover"
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Link
                          to={commentAuthorUrl}
                          className="truncate text-sm font-semibold text-slate-900 hover:text-blue-700 hover:underline"
                        >
                          {comment.author?.full_name}
                        </Link>
                        <span className="shrink-0 text-xs text-slate-400">
                          {formatRelativeTime(comment.created_at)}
                        </span>
                      </div>

                      {isCommentOwner && confirmDeleteCommentId !== comment.id && (
                        <button
                          onClick={() => setConfirmDeleteCommentId(comment.id)}
                          className="rounded p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
                          aria-label="Eliminar comentario"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>

                    {isCommentOwner && confirmDeleteCommentId === comment.id ? (
                      <div className="mt-1.5 flex items-center gap-2 text-xs">
                        <span className="text-red-600">¿Borrar comentario?</span>
                        <button
                          onClick={() => handleDeleteComment(comment.id)}
                          className="rounded bg-red-600 px-2 py-0.5 font-semibold text-white hover:bg-red-700"
                        >
                          Sí
                        </button>
                        <button
                          onClick={() => setConfirmDeleteCommentId(null)}
                          className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600 hover:bg-slate-200"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <p className="mt-0.5 text-sm text-slate-600">{comment.content}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Input para nuevo comentario - sin <form> para evitar sugerencias de contraseña en Android/Gboard */}
      <div className="fixed bottom-16 left-0 right-0 z-40 border-t border-slate-200 bg-white px-4 py-3 lg:static lg:rounded-2xl lg:border lg:shadow-sm">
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
            className="flex-1 resize-none rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          />
          <button
            type="button"
            onClick={handleSendComment}
            disabled={!newComment.trim() || sending}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-900 text-white transition-colors hover:bg-blue-800 disabled:opacity-40"
            aria-label="Enviar comentario"
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
