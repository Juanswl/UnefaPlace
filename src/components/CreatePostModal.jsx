/**
- CreatePostModal.jsx
- Modal para crear una nueva publicación.
- Soporta texto, categoría, imágenes (con compresión automática) y PDFs (máx. 5 MB).
 */
import { useState, useRef } from 'react';
import { X, ImagePlus, FileText, Send, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { createPost } from '../services/postService';
import { uploadPostAttachment, validatePostAttachment } from '../services/storageService';
import { formatFileSize } from '../utils/fileOptimizer';
import Avatar from './Avatar';

const categorias = ['Apuntes', 'Avisos', 'Mercado', 'Dudas'];
const POST_COOLDOWN_MS = 15000; // 15 segundos entre publicaciones

export default function CreatePostModal({ isOpen, onClose, onPostCreated }) {
  const { user } = useAuth();
  const fileInputRef = useRef(null);

  const [content, setContent] = useState('');
  const [category, setCategory] = useState('Apuntes');
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const isPdf =
    attachmentFile &&
    (attachmentFile.type === 'application/pdf' ||
      attachmentFile.name.toLowerCase().endsWith('.pdf'));

  /** Manejar selección de imagen o PDF */
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    try {
      validatePostAttachment(file);
      if (imagePreview) URL.revokeObjectURL(imagePreview);

      setAttachmentFile(file);
      if (file.type.startsWith('image/')) {
        setImagePreview(URL.createObjectURL(file));
      } else {
        setImagePreview('');
      }
    } catch (err) {
      setError(err.message);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  /** Quitar el archivo seleccionado */
  const handleRemoveAttachment = () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setAttachmentFile(null);
    setImagePreview('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  /** Manejar publicación */
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) {
      setError('Escribe algo para publicar');
      return;
    }

    // Cooldown anti-spam de 15 segundos (compartido con la caja rápida de escritorio)
    const lastPostAt = Number(localStorage.getItem('unefaplace_last_post_at') || 0);
    const elapsed = Date.now() - lastPostAt;
    if (elapsed < POST_COOLDOWN_MS) {
      const waitSec = Math.ceil((POST_COOLDOWN_MS - elapsed) / 1000);
      setError(`Espera ${waitSec}s antes de volver a publicar.`);
      return;
    }

    setLoading(true);
    setError('');
    setStatusText(
      attachmentFile
        ? isPdf
          ? 'Subiendo PDF...'
          : 'Optimizando y subiendo...'
        : 'Publicando...'
    );

    try {
      let imageUrl = null;
      if (attachmentFile) {
        imageUrl = await uploadPostAttachment(attachmentFile, user.id);
      }

      const newPost = await createPost({
        userId: user.id,
        content: content.trim(),
        category,
        imageUrl,
      });

      localStorage.setItem('unefaplace_last_post_at', String(Date.now()));
      setContent('');
      setCategory('Apuntes');
      handleRemoveAttachment();
      onPostCreated(newPost);
      onClose();
    } catch (err) {
      setError(err.message || 'Error al publicar');
    } finally {
      setLoading(false);
      setStatusText('');
    }
  };

  return (
    <div className="fixed inset-0 z-60 flex items-end justify-center sm:items-start sm:pt-16 sm:px-4">
      {/* Overlay estilo X */}
      <div
        className="absolute inset-0 bg-[#5B7083]/40 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Panel composer estilo X */}
      <div className="relative max-h-[90vh] w-full animate-micro-fade-up overflow-y-auto rounded-t-2xl border border-[#EFF3F4] bg-white dark:border-[#2F3336] dark:bg-black sm:max-w-xl sm:rounded-2xl">
        {/* Cabecera minimalista */}
        <div className="flex items-center justify-between border-b border-[#EFF3F4] px-3 py-2.5 dark:border-[#2F3336]">
          <button
            type="button"
            onClick={onClose}
            className="touch-manipulation select-none rounded-full p-2 text-[#0F1419] transition-colors duration-150 active:scale-90 hover:bg-[#0F1419]/[0.08] dark:text-[#E7E9EA] dark:hover:bg-[#E7E9EA]/[0.1]"
            aria-label="Cerrar"
          >
            <X size={19} />
          </button>
          <span className="text-xs font-bold uppercase tracking-wider text-[#536471] dark:text-[#71767B]">
            Nueva publicación
          </span>
          <span className="w-9" aria-hidden="true" />
        </div>

        <form onSubmit={handleSubmit} className="p-4">
          <div className="flex items-start gap-3">
            {/* Avatar a la izquierda */}
            <Avatar
              src={user?.avatar_url}
              name={user?.full_name}
              sizeClass="h-10 w-10"
              textClass="text-xs"
            />

            <div className="min-w-0 flex-1 space-y-3">
              {/* Textarea sin bordes rígidos */}
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="¿Qué está pasando en la UNEFA?"
                rows={4}
                className="w-full resize-none border-0 bg-transparent px-0 py-1 text-[18px] leading-snug text-[#0F1419] placeholder:text-[#536471] outline-none dark:bg-transparent dark:text-[#E7E9EA] dark:placeholder:text-[#71767B]"
              />

              {/* Selector de categoría compacto */}
              <div className="flex flex-wrap items-center gap-1.5">
                {categorias.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`touch-manipulation select-none rounded-full px-3 py-1 text-xs font-semibold transition-colors active:scale-95 ${
                      category === cat
                        ? 'bg-[#1D9BF0]/15 text-[#1D9BF0]'
                        : 'border border-[#EFF3F4] text-[#536471] hover:bg-[#0F1419]/[0.05] dark:border-[#2F3336] dark:text-[#71767B] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Vista previa de PDF o Imagen */}
              {attachmentFile && isPdf ? (
                <div className="flex animate-micro-fade-up items-center justify-between gap-3 rounded-2xl border border-[#EFF3F4] bg-[#F7F9F9] p-3 dark:border-[#2F3336] dark:bg-[#16181C]">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F91880]/10 text-[#F91880]">
                      <FileText size={20} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#0F1419] dark:text-[#E7E9EA]">
                        {attachmentFile.name}
                      </p>
                      <p className="text-xs text-[#536471] dark:text-[#71767B]">
                        {formatFileSize(attachmentFile.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveAttachment}
                    className="touch-manipulation select-none rounded-full p-1.5 text-[#536471] transition-colors active:scale-90 hover:bg-[#0F1419]/[0.08] hover:text-[#0F1419] dark:text-[#71767B] dark:hover:bg-white/[0.1] dark:hover:text-[#E7E9EA]"
                    aria-label="Quitar archivo"
                  >
                    <X size={16} />
                  </button>
                </div>
              ) : (
                imagePreview && (
                  <div className="relative animate-micro-fade-up overflow-hidden rounded-2xl border border-[#EFF3F4] dark:border-[#2F3336]">
                    <img
                      src={imagePreview}
                      alt="Vista previa"
                      className="max-h-64 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={handleRemoveAttachment}
                      className="absolute right-2.5 top-2.5 flex touch-manipulation select-none items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm transition-all duration-150 active:scale-95 hover:bg-black"
                      aria-label="Quitar imagen"
                    >
                      <Trash2 size={13} />
                      Quitar
                    </button>
                  </div>
                )
              )}

              {/* Error */}
              {error && (
                <p className="animate-micro-fade-up text-xs font-medium text-[#F91880]">
                  {error}
                </p>
              )}

              {/* Barra inferior: Adjunto a la izquierda + Pill azul Publicar a la derecha */}
              <div className="flex items-center justify-between gap-2 border-t border-[#EFF3F4] pt-3 dark:border-[#2F3336]">
                <label
                  className="inline-flex cursor-pointer touch-manipulation select-none items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#1D9BF0] transition-colors active:scale-95 hover:bg-[#1D9BF0]/10"
                  title="Adjuntar imagen o PDF (PDF máx. 5 MB)"
                >
                  <ImagePlus size={18} />
                  <FileText size={16} />
                  <span>Foto / PDF</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                <button
                  type="submit"
                  disabled={!content.trim() || loading}
                  className="inline-flex touch-manipulation select-none items-center justify-center gap-1.5 rounded-full bg-[#1D9BF0] px-5 py-2 text-sm font-bold text-white transition-all duration-150 active:scale-95 hover:bg-[#1A8CD8] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send size={15} />
                  {loading ? statusText || 'Publicando...' : 'Publicar'}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}