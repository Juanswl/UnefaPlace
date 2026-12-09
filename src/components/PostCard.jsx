/**
- PostCard.jsx
- Tarjeta de publicación para el feed.
- Incluye Optimistic UI en likes y guardados, enlaces al perfil del autor,
- fechas relativas, reporte comunitario y eliminación (propia o de admin).
 */
import { useState, useEffect, useRef } from 'react';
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
import Avatar from '../components/Avatar';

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

  // Candados síncronos y anti-rebote táctil para evitar doble disparo en móvil
  const likeInFlightRef = useRef(false);
  const saveInFlightRef = useRef(false);
  const lastLikeTimeRef = useRef(0);

  // Estado de reporte
  const [showReportBox, setShowReportBox] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reporting, setReporting] = useState(false);
  const [reportDone, setReportDone] = useState(false);

  // Sincronizar con actualizaciones en tiempo real desde el padre solo si no hay acción en vuelo
  useEffect(() => {
    if (!likeInFlightRef.current) {
      setLikesCount(post.likesCount || 0);
      setIsLiked(post.isLiked || false);
    }
    if (!saveInFlightRef.current) {
      setIsSaved(post.isSaved || false);
    }
  }, [post.likesCount, post.isLiked, post.isSaved]);

  const author = post.author;
  const isOwner = user && user.id === post.user_id;
  const canDelete = Boolean(isOwner || user?.is_admin);
  const badgeClass = categoriaBadge[post.category] || 'bg-slate-100 text-slate-600';
  const profileUrl = author?.username ? `/profile/${author.username}` : '/profile';
  const whatsappUrl = post.category === 'Mercado' ? formatWhatsAppUrl(author?.phone) : null;

  /** Optimistic UI para likes: bloquea rebotes táctiles, peticiones paralelas y pisado Realtime */
  const handleLike = async (e) => {
    e?.preventDefault();
    const now = Date.now();
    if (!user || likeInFlightRef.current || now - lastLikeTimeRef.current < 400) return;

    likeInFlightRef.current = true;
    lastLikeTimeRef.current = now;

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
      if (import.meta.env.DEV) {
        console.error('Error al dar like:', err);
      }
      setIsLiked(prevLiked);
      setLikesCount(prevCount);
      if (onLikeUpdate) onLikeUpdate(post.id, prevCount, prevLiked);
    } finally {
      likeInFlightRef.current = false;
    }
  };

  /** Optimistic UI para guardar publicación en marcadores */
  const handleToggleSave = async (e) => {
    e?.preventDefault();
    if (!user || saveInFlightRef.current) return;
    saveInFlightRef.current = true;

    const prevSaved = isSaved;
    const nextSaved = !prevSaved;

    setIsSaved(nextSaved);
    if (onSaveUpdate) onSaveUpdate(post.id, nextSaved);

    try {
      const result = await toggleSavePost(post.id);
      setIsSaved(result.isSaved);
      if (onSaveUpdate) onSaveUpdate(post.id, result.isSaved);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error al guardar post:', err);
      }
      setIsSaved(prevSaved);
      if (onSaveUpdate) onSaveUpdate(post.id, prevSaved);
    } finally {
      saveInFlightRef.current = false;
    }
  };

  /** Enviar reporte de publicación */
  const handleSendReport = async () => {
    if (!user || reporting) return;
    setReporting(true);
    try {
      await reportPost({
        postId: post.id,
        reason: reportReason,
      });
      setReportDone(true);
      setTimeout(() => {
        setShowReportBox(false);
        setReportDone(false);
      }, 1500);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error al reportar post:', err);
      }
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
      if (import.meta.env.DEV) {
        console.error('Error eliminando post:', err);
      }
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <article className="bg-white px-4 py-4 transition-colors hover:bg-slate-50/40 dark:bg-[#101010] dark:hover:bg-zinc-900/40 sm:px-5">
      <div className="flex items-start gap-3">
        {/* Avatar */}
        <Link to={profileUrl} className="relative shrink-0 pt-0.5 transition-transform duration-150 active:scale-95">
          <Avatar
            src={author?.avatar_url}
            name={author?.full_name}
            sizeClass="h-10 w-10"
            textClass="text-xs"
          />
          {isUserOnline(post.user_id) && (
            <span
              className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#101010]"
              title="En línea"
            />
          )}
        </Link>

        {/* Columna de contenido tipo hilo */}
        <div className="min-w-0 flex-1">
          {/* Cabecera: Autor + Metadata + Categoría + Moderación */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <Link
                  to={profileUrl}
                  className="truncate text-sm font-semibold text-slate-900 hover:underline dark:text-zinc-100"
                >
                  {author?.full_name}
                </Link>
                <span className="shrink-0 text-xs text-slate-400 dark:text-zinc-500">
                  · {formatRelativeTime(post.created_at)}
                </span>
              </div>
              <p className="truncate text-xs text-slate-500 dark:text-zinc-400">
                <Link to={profileUrl} className="hover:underline">
                  @{author?.username}
                </Link>{' '}
                · {author?.career} · {formatSemester(author?.semester)}
              </p>
            </div>

            {/* Badge de categoría y botones de moderación (Eliminar / Reportar) */}
            <div className="flex shrink-0 items-center gap-1">
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
                {post.category}
              </span>
              {canDelete && !confirmDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="touch-manipulation select-none rounded-full p-2 text-slate-400 transition-all duration-150 active:scale-90 hover:bg-red-50 hover:text-red-500 dark:text-zinc-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                  aria-label="Eliminar publicación"
                  title={isOwner ? 'Eliminar publicación' : 'Eliminar (Moderador)'}
                >
                  <Trash2 size={16} />
                </button>
              )}
              {user && !isOwner && (
                <button
                  type="button"
                  onClick={() => setShowReportBox((prev) => !prev)}
                  className="touch-manipulation select-none rounded-full p-2 text-slate-400 transition-all duration-150 active:scale-90 hover:bg-amber-50 hover:text-amber-600 dark:text-zinc-500 dark:hover:bg-amber-950/50 dark:hover:text-amber-400"
                  aria-label="Reportar publicación"
                  title="Reportar publicación"
                >
                  <Flag size={16} />
                </button>
              )}
            </div>
          </div>

          {/* Confirmación rápida de borrado */}
          {canDelete && confirmDelete && (
            <div className="mt-2.5 flex animate-micro-fade-up items-center justify-between rounded-xl bg-red-50 px-3 py-2 text-xs dark:bg-red-950/50">
              <span className="font-medium text-red-700 dark:text-red-300">
                {isOwner ? '¿Eliminar esta publicación?' : '¿Eliminar esta publicación como admin?'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                  className="rounded-lg px-2 py-1 font-medium text-slate-600 hover:bg-white dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                  className="rounded-lg bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {deleting ? 'Borrando...' : 'Eliminar'}
                </button>
              </div>
            </div>
          )}

          {/* Caja rápida de reporte */}
          {showReportBox && (
            <div className="mt-2.5 flex animate-micro-fade-up flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs dark:bg-amber-950/40">
              {reportDone ? (
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                  ¡Reporte enviado! Gracias por ayudar a mantener limpia la comunidad.
                </span>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-amber-800 dark:text-amber-300">Motivo:</span>
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs text-slate-700 outline-none dark:border-amber-800/60 dark:bg-zinc-900 dark:text-zinc-200"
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
                      type="button"
                      onClick={() => setShowReportBox(false)}
                      disabled={reporting}
                      className="rounded-lg px-2 py-1 font-medium text-slate-600 hover:bg-white dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleSendReport}
                      disabled={reporting}
                      className="rounded-lg bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                    >
                      {reporting ? 'Enviando...' : 'Reportar'}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Contenido de texto */}
          <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-slate-800 dark:text-zinc-100">
            {post.content}
          </p>

          {/* Imagen o PDF adjunto opcional */}
          {post.image_url && (
            <div className="mt-2.5">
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

          {/* Barra de acciones equilibrada en una sola línea */}
          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleLike}
              className={`inline-flex min-h-9 touch-manipulation select-none items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-all duration-150 active:scale-95 ${
                isLiked
                  ? 'text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-red-500 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-red-400'
              }`}
              aria-label={isLiked ? 'Quitar like' : 'Dar like'}
            >
              <Heart
                key={isLiked ? 'liked' : 'unliked'}
                size={19}
                fill={isLiked ? 'currentColor' : 'none'}
                className={isLiked ? 'animate-micro-pop' : ''}
              />
              <span>{likesCount}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate(`/post/${post.id}`)}
              className="inline-flex min-h-9 touch-manipulation select-none items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-slate-500 transition-all duration-150 active:scale-95 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              aria-label="Ver comentarios"
            >
              <MessageCircle size={19} />
              <span>{post.commentsCount > 0 ? post.commentsCount : 'Comentar'}</span>
            </button>

            {user && (
              <button
                type="button"
                onClick={handleToggleSave}
                className={`inline-flex min-h-9 touch-manipulation select-none items-center justify-center rounded-full px-2.5 py-1.5 text-xs transition-all duration-150 active:scale-95 ${
                  isSaved
                    ? 'text-[#0B2545] hover:bg-slate-100 dark:text-amber-400 dark:hover:bg-zinc-800'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                }`}
                aria-label={isSaved ? 'Quitar de guardados' : 'Guardar publicación'}
                title={isSaved ? 'Guardado' : 'Guardar apunte o publicación'}
              >
                <Bookmark
                  key={isSaved ? 'saved' : 'unsaved'}
                  size={18}
                  fill={isSaved ? 'currentColor' : 'none'}
                  className={isSaved ? 'animate-micro-pop' : ''}
                />
              </button>
            )}

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-200/70 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 transition-all duration-150 active:scale-95 hover:bg-emerald-100 dark:border-emerald-800/50 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
              >
                <MessageSquare size={15} />
                <span>WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}