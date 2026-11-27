/**
 * PostCard.jsx
 * Tarjeta de publicación para el feed.
 * Incluye Optimistic UI en likes y guardados, enlaces al perfil del autor,
 * fechas relativas, reporte comunitario y eliminación (propia o de admin).
 */
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Heart,
  MessageCircle,
  Trash2,
  MessageSquare,
  FileText,
  ExternalLink,
  Bookmark,
  Flag,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePresence } from '../context/PresenceContext';
import { toggleLike, toggleSavePost, reportPost, deletePost } from '../services/postService';
import { categoriaBadge, formatSemester, formatRelativeTime, formatWhatsAppUrl } from '../lib/constants';
import { isPdfUrl, extractPdfName } from '../utils/fileOptimizer';

const REPORT_REASONS = ['Spam o publicidad', 'Contenido ofensivo', 'Información falsa'];

export default function PostCard({ post, onLikeUpdate, onSaveUpdate, onDelete }) {
  const { user } = useAuth();
  const { isUserOnline } = usePresence();
  const navigate = useNavigate();

  const [likesCount, setLikesCount] = useState(post.likesCount || 0);
  const [isLiked, setIsLiked] = useState(post.isLiked || false);
  const [isSaved, setIsSaved] = useState(post.isSaved || false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Estado de reporte
  const [showReportBox, setShowReportBox] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reporting, setReporting] = useState(false);
  const [reportDone, setReportDone] = useState(false);

  // Sincronizar con actualizaciones en tiempo real desde el padre
  useEffect(() => {
    setLikesCount(post.likesCount || 0);
    setIsLiked(post.isLiked || false);
    setIsSaved(post.isSaved || false);
  }, [post.likesCount, post.isLiked, post.isSaved]);

  const author = post.author;
  const isOwner = user && user.id === post.user_id;
  const canDelete = Boolean(isOwner || user?.is_admin);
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
      setIsLiked(prevLiked);
      setLikesCount(prevCount);
      if (onLikeUpdate) onLikeUpdate(post.id, prevCount, prevLiked);
    }
  };

  /** Optimistic UI para guardar publicación en marcadores */
  const handleToggleSave = async () => {
    if (!user) return;

    const prevSaved = isSaved;
    const nextSaved = !prevSaved;

    setIsSaved(nextSaved);
    if (onSaveUpdate) onSaveUpdate(post.id, nextSaved);

    try {
      const result = await toggleSavePost(post.id, user.id);
      setIsSaved(result.isSaved);
      if (onSaveUpdate) onSaveUpdate(post.id, result.isSaved);
    } catch (err) {
      console.error('Error al guardar post:', err);
      setIsSaved(prevSaved);
      if (onSaveUpdate) onSaveUpdate(post.id, prevSaved);
    }
  };

  /** Enviar reporte de publicación */
  const handleSendReport = async () => {
    if (!user || reporting) return;
    setReporting(true);
    try {
      await reportPost({
        reporterId: user.id,
        postId: post.id,
        reason: reportReason,
      });
      setReportDone(true);
      setTimeout(() => {
        setShowReportBox(false);
        setReportDone(false);
      }, 1500);
    } catch (err) {
      console.error('Error al reportar post:', err);
    } finally {
      setReporting(false);
    }
  };

  /** Eliminar post (propio o como admin) y limpiar Storage */
  const handleConfirmDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deletePost(post.id, post.image_url);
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

        {/* Badge de categoría y botones de moderación (Eliminar / Reportar) */}
        <div className="flex shrink-0 items-center gap-1.5">
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
            {post.category}
          </span>
          {canDelete && !confirmDelete && (
            <button
              onClick={() => setConfirmDelete(true)}
              className="rounded-full p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
              aria-label="Eliminar publicación"
              title={isOwner ? 'Eliminar publicación' : 'Eliminar (Moderador)'}
            >
              <Trash2 size={15} />
            </button>
          )}
          {user && !isOwner && (
            <button
              onClick={() => setShowReportBox((prev) => !prev)}
              className="rounded-full p-1 text-slate-400 transition-colors hover:bg-amber-50 hover:text-amber-600"
              aria-label="Reportar publicación"
              title="Reportar publicación"
            >
              <Flag size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Confirmación rápida de borrado */}
      {canDelete && confirmDelete && (
        <div className="mx-4 mt-2 flex items-center justify-between rounded-lg bg-red-50 px-3 py-2 text-xs">
          <span className="font-medium text-red-700">
            {isOwner ? '¿Eliminar esta publicación?' : '¿Eliminar esta publicación como admin?'}
          </span>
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

      {/* Caja rápida de reporte */}
      {showReportBox && (
        <div className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs">
          {reportDone ? (
            <span className="font-semibold text-emerald-700">
              ¡Reporte enviado! Gracias por ayudar a mantener limpia la comunidad.
            </span>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <span className="font-medium text-amber-800">Motivo:</span>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="rounded border border-amber-200 bg-white px-2 py-1 text-xs text-slate-700 outline-none"
                >
                  {REPORT_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setShowReportBox(false)}
                  disabled={reporting}
                  className="rounded px-2 py-1 font-medium text-slate-600 hover:bg-white"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSendReport}
                  disabled={reporting}
                  className="rounded bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {reporting ? 'Enviando...' : 'Reportar'}
                </button>
              </div>
            </>
          )}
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
              className="max-h-112.5 w-full rounded-lg object-cover"
              loading="lazy"
            />
          )}
        </div>
      )}

      {/* Acciones: Like, Comentarios, Guardar y WhatsApp */}
      <div className="flex items-center gap-3 px-4 py-2.5">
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

        {user && (
          <button
            onClick={handleToggleSave}
            className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm transition-colors ${
              isSaved
                ? 'font-semibold text-blue-800 hover:bg-blue-50'
                : 'text-slate-400 hover:bg-blue-50 hover:text-blue-700'
            }`}
            aria-label={isSaved ? 'Quitar de guardados' : 'Guardar publicación'}
            title={isSaved ? 'Guardado' : 'Guardar apunte o publicación'}
          >
            <Bookmark size={17} fill={isSaved ? 'currentColor' : 'none'} />
          </button>
        )}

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