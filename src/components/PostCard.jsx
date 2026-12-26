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
    <article className="bg-white px-4 py-3.5 transition-colors hover:bg-[#0F1419]/[0.03] dark:bg-black dark:hover:bg-white/[0.03] sm:px-5">
      <div className="flex items-start gap-3">
        {/* Avatar circular 40px estilo X */}
        <Link to={profileUrl} className="relative shrink-0 pt-0.5 transition-transform duration-150 active:scale-95">
          <Avatar
            src={author?.avatar_url}
            name={author?.full_name}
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

        {/* Columna derecha estilo X */}
        <div className="min-w-0 flex-1">
          {/* Cabecera en una sola línea: Nombre + @username + · tiempo + moderación */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-1.5 text-[15px] leading-5">
                <Link
                  to={profileUrl}
                  className="truncate font-bold text-[#0F1419] hover:underline dark:text-[#E7E9EA]"
                >
                  {author?.full_name}
                </Link>
                <Link
                  to={profileUrl}
                  className="truncate text-[14px] text-[#536471] hover:underline dark:text-[#71767B]"
                >
                  @{author?.username}
                </Link>
                <span className="shrink-0 text-[13px] text-[#536471] dark:text-[#71767B]">
                  · {formatRelativeTime(post.created_at)}
                </span>
              </div>

              {/* Metadata discreta: categoría + carrera/semestre */}
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#536471] dark:text-[#71767B]">
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeClass}`}>
                  {post.category}
                </span>
                {author?.career && (
                  <span className="truncate">
                    {author.career}
                    {author?.semester ? ` · ${formatSemester(author.semester)}` : ''}
                  </span>
                )}
              </div>
            </div>

            {/* Botones discretos de moderación (Eliminar / Reportar) */}
            <div className="flex shrink-0 items-center">
              {canDelete && !confirmDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="touch-manipulation select-none rounded-full p-2 text-[#536471] transition-colors duration-150 active:scale-90 hover:bg-[#F91880]/10 hover:text-[#F91880] dark:text-[#71767B] dark:hover:bg-[#F91880]/15 dark:hover:text-[#F91880]"
                  aria-label="Eliminar publicación"
                  title={isOwner ? 'Eliminar publicación' : 'Eliminar (Moderador)'}
                >
                  <Trash2 size={15} />
                </button>
              )}
              {user && !isOwner && (
                <button
                  type="button"
                  onClick={() => setShowReportBox((prev) => !prev)}
                  className="touch-manipulation select-none rounded-full p-2 text-[#536471] transition-colors duration-150 active:scale-90 hover:bg-amber-500/10 hover:text-amber-500 dark:text-[#71767B] dark:hover:bg-amber-500/15 dark:hover:text-amber-400"
                  aria-label="Reportar publicación"
                  title="Reportar publicación"
                >
                  <Flag size={15} />
                </button>
              )}
            </div>
          </div>

          {/* Confirmación rápida de borrado */}
          {canDelete && confirmDelete && (
            <div className="mt-2 flex animate-micro-fade-up items-center justify-between rounded-xl border border-[#F91880]/30 bg-[#F91880]/10 px-3 py-2 text-xs">
              <span className="font-medium text-[#F91880]">
                {isOwner ? '¿Eliminar esta publicación?' : '¿Eliminar esta publicación como admin?'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                  className="rounded-full px-2.5 py-1 font-medium text-[#536471] hover:bg-white/70 dark:text-[#E7E9EA] dark:hover:bg-white/10"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                  className="rounded-full bg-[#F91880] px-3 py-1 font-bold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {deleting ? 'Borrando...' : 'Eliminar'}
                </button>
              </div>
            </div>
          )}

          {/* Caja rápida de reporte */}
          {showReportBox && (
            <div className="mt-2 flex animate-micro-fade-up flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
              {reportDone ? (
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  ¡Reporte enviado! Gracias por ayudar a mantener limpia la comunidad.
                </span>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-amber-700 dark:text-amber-300">Motivo:</span>
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="rounded-lg border border-[#EFF3F4] bg-white px-2 py-1 text-xs text-[#0F1419] outline-none dark:border-[#2F3336] dark:bg-[#16181C] dark:text-[#E7E9EA]"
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
                      className="rounded-full px-2.5 py-1 font-medium text-[#536471] hover:bg-white/70 dark:text-[#E7E9EA] dark:hover:bg-white/10"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleSendReport}
                      disabled={reporting}
                      className="rounded-full bg-amber-600 px-3 py-1 font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                    >
                      {reporting ? 'Enviando...' : 'Reportar'}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Contenido de texto */}
          <p className="mt-1.5 whitespace-pre-line text-[15px] leading-[1.45] text-[#0F1419] dark:text-[#E7E9EA]">
            {post.content}
          </p>

          {/* Imagen o PDF adjunto opcional */}
          {post.image_url && (
            <div className="mt-2.5">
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

          {/* Barra inferior de acciones minimalista estilo X con hover circular en acento */}
          <div className="-ml-2 mt-2 flex items-center gap-3 sm:gap-5">
            <button
              type="button"
              onClick={() => navigate(`/post/${post.id}`)}
              className="group inline-flex min-h-9 touch-manipulation select-none items-center gap-1 text-xs font-medium text-[#536471] transition-colors duration-150 active:scale-95 hover:text-[#1D9BF0] dark:text-[#71767B] dark:hover:text-[#1D9BF0]"
              aria-label="Ver comentarios"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full transition-colors group-hover:bg-[#1D9BF0]/10">
                <MessageCircle size={18} />
              </span>
              {post.commentsCount > 0 && <span>{post.commentsCount}</span>}
            </button>

            <button
              type="button"
              onClick={handleLike}
              className={`group inline-flex min-h-9 touch-manipulation select-none items-center gap-1 text-xs font-medium transition-colors duration-150 active:scale-95 ${
                isLiked
                  ? 'text-[#F91880]'
                  : 'text-[#536471] hover:text-[#F91880] dark:text-[#71767B] dark:hover:text-[#F91880]'
              }`}
              aria-label={isLiked ? 'Quitar like' : 'Dar like'}
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full transition-colors group-hover:bg-[#F91880]/10">
                <Heart
                  key={isLiked ? 'liked' : 'unliked'}
                  size={18}
                  fill={isLiked ? 'currentColor' : 'none'}
                  className={isLiked ? 'animate-micro-pop' : ''}
                />
              </span>
              {likesCount > 0 && <span>{likesCount}</span>}
            </button>

            {user && (
              <button
                type="button"
                onClick={handleToggleSave}
                className={`group inline-flex min-h-9 touch-manipulation select-none items-center justify-center text-xs transition-colors duration-150 active:scale-95 ${
                  isSaved
                    ? 'text-[#1D9BF0]'
                    : 'text-[#536471] hover:text-[#1D9BF0] dark:text-[#71767B] dark:hover:text-[#1D9BF0]'
                }`}
                aria-label={isSaved ? 'Quitar de guardados' : 'Guardar publicación'}
                title={isSaved ? 'Guardado' : 'Guardar apunte o publicación'}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full transition-colors group-hover:bg-[#1D9BF0]/10">
                  <Bookmark
                    key={isSaved ? 'saved' : 'unsaved'}
                    size={18}
                    fill={isSaved ? 'currentColor' : 'none'}
                    className={isSaved ? 'animate-micro-pop' : ''}
                  />
                </span>
              </button>
            )}

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto inline-flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-600 transition-all duration-150 active:scale-95 hover:bg-emerald-500/20 dark:text-emerald-400"
              >
                <MessageSquare size={14} />
                <span>WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}