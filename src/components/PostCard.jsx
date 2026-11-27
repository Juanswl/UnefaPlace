/**
 * PostCard.jsx
 * Tarjeta de publicación para el feed.
 * Incluye Optimistic UI en likes, enlaces al perfil del autor,
 * fechas relativas y eliminación de posts propios con confirmación rápida.
 */
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, MessageCircle, Trash2, MessageSquare, FileText, ExternalLink } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePresence } from '../context/PresenceContext';
import { toggleLike, deletePost } from '../services/postService';
import { categoriaBadge, formatSemester, formatRelativeTime, formatWhatsAppUrl } from '../lib/constants';
import { isPdfUrl, extractPdfName } from '../utils/fileOptimizer';

export default function PostCard({ post, onLikeUpdate, onDelete }) {
  const { user } = useAuth();
  const { isUserOnline } = usePresence();
  const navigate = useNavigate();

  const [likesCount, setLikesCount] = useState(post.likesCount || 0);
  const [isLiked, setIsLiked] = useState(post.isLiked || false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Sincronizar con actualizaciones en tiempo real desde el padre
  useEffect(() => {
    setLikesCount(post.likesCount || 0);
    setIsLiked(post.isLiked || false);
  }, [post.likesCount, post.isLiked]);

  const author = post.author;
  const isOwner = user && user.id === post.user_id;
  const badgeClass = categoriaBadge[post.category] || 'bg-slate-100 text-slate-600';
  const profileUrl = author?.username ? `/profile/${author.username}` : '/profile';
  const whatsappUrl = post.category === 'Mercado' ? formatWhatsAppUrl(author?.phone) : null;

  /** Optimistic UI para likes: actualiza al instante y revierte solo si hay error */
  const handleLike = async () => {
    if (!user) return;

    const prevLiked = isLiked;
    const prevCount = likesCount;
    const nextLiked = !prevLiked;
    const nextCount = nextLiked ? prevCount + 1 : Math.max(0, prevCount - 1);

    setIsLiked(nextLiked);
    setLikesCount(nextCount);
    if (onLikeUpdate) onLikeUpdate(post.id, nextCount, nextLiked);

    try {
      const result = await toggleLike(post.id, user.id, post.user_id);
      setLikesCount(result.likesCount);
      setIsLiked(result.isLiked);
      if (onLikeUpdate) onLikeUpdate(post.id, result.likesCount, result.isLiked);
    } catch (err) {
      console.error('Error al dar like:', err);
      // Revertir en caso de error
      setIsLiked(prevLiked);
      setLikesCount(prevCount);
      if (onLikeUpdate) onLikeUpdate(post.id, prevCount, prevLiked);
    }
  };

  /** Eliminar post propio tras confirmación */
  const handleConfirmDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deletePost(post.id);
      if (onDelete) onDelete(post.id);
    } catch (err) {
      console.error('Error eliminando post:', err);
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <article className="rounded-xl border border-slate-200 bg-white shadow-sm transition-colors hover:border-slate-300">
      {/* Cabecera: Avatar + Info del autor */}
      <div className="flex items-start gap-3 px-4 pt-4">
        <Link to={profileUrl} className="relative shrink-0">
          <img
            src={author?.avatar_url}
            alt={author?.full_name}
            className="h-10 w-10 rounded-full bg-slate-200 object-cover"
          />
          {isUserOnline(post.user_id) && (
            <span
              className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
              title="En línea"
            />
          )}
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Link
              to={profileUrl}
              className="truncate text-sm font-semibold text-slate-900 hover:text-blue-700 hover:underline"
            >
              {author?.full_name}
            </Link>
            <span className="shrink-0 text-xs text-slate-400">
              · {formatRelativeTime(post.created_at)}
            </span>
          </div>
          <p className="truncate text-xs text-slate-500">
            <Link to={profileUrl} className="hover:underline">
              @{author?.username}
            </Link>{' '}
            · {author?.career} • {formatSemester(author?.semester)}
          </p>
        </div>

        {/* Badge de categoría y botón de eliminar si es propio */}
        <div className="flex shrink-0 items-center gap-1.5">
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
            {post.category}
          </span>
          {isOwner && !confirmDelete && (
            <button
              onClick={() => setConfirmDelete(true)}
              className="rounded-full p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
              aria-label="Eliminar publicación"
              title="Eliminar publicación"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Confirmación rápida de borrado */}
      {isOwner && confirmDelete && (
        <div className="mx-4 mt-2 flex items-center justify-between rounded-lg bg-red-50 px-3 py-2 text-xs">
          <span className="font-medium text-red-700">¿Eliminar esta publicación?</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setConfirmDelete(false)}
              disabled={deleting}
              className="rounded px-2 py-1 font-medium text-slate-600 hover:bg-white"
            >
              Cancelar
            </button>
            <button
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="rounded bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {deleting ? 'Borrando...' : 'Eliminar'}
            </button>
          </div>
        </div>
      )}

      {/* Contenido de texto */}
      <p className="whitespace-pre-line px-4 pt-3 text-sm leading-relaxed text-slate-700">
        {post.content}
      </p>

      {/* Imagen o PDF adjunto opcional */}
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
              className="max-h-[450px] w-full rounded-lg object-cover"
              loading="lazy"
            />
          )}
        </div>
      )}

      {/* Acciones: Like y Comentarios */}
      <div className="flex items-center gap-4 px-4 py-2.5">
        <button
          onClick={handleLike}
          className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm transition-colors ${
            isLiked
              ? 'font-semibold text-red-500 hover:bg-red-50'
              : 'text-slate-400 hover:bg-red-50 hover:text-red-500'
          }`}
          aria-label={isLiked ? 'Quitar like' : 'Dar like'}
        >
          <Heart size={18} fill={isLiked ? 'currentColor' : 'none'} />
          <span>{likesCount}</span>
        </button>

        <button
          onClick={() => navigate(`/post/${post.id}`)}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-slate-400 transition-colors hover:bg-blue-50 hover:text-blue-600"
          aria-label="Ver comentarios"
        >
          <MessageCircle size={18} />
          <span>
            {post.commentsCount > 0 ? `${post.commentsCount} ` : ''}Comentar
          </span>
        </button>

        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
          >
            <MessageSquare size={14} />
            <span>Escribir al WhatsApp</span>
          </a>
        )}
      </div>
    </article>
  );
}
