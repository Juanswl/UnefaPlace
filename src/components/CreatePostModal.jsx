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
    <div className="fixed inset-0 z-60 flex items-end justify-center sm:items-center sm:p-4">
      {/* Overlay oscuro */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Panel del modal */}
      <div className="relative max-h-[90vh] w-full animate-micro-fade-up overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl dark:border dark:border-zinc-800 dark:bg-zinc-900 sm:max-w-lg sm:rounded-2xl">
        {/* Cabecera */}
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100">Nueva publicación</h2>
          <button
            type="button"
            onClick={onClose}
            className="touch-manipulation select-none rounded-full p-1.5 text-slate-400 transition-all duration-150 active:scale-90 hover:bg-slate-100 hover:text-slate-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Textarea del contenido */}
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="¿Qué quieres compartir con la comunidad?"
            rows={4}
            className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 placeholder-slate-400 outline-none transition-colors focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500 dark:focus:border-blue-500 dark:focus:ring-blue-950"
          />

          {/* Selector de categoría */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Categoría
            </label>
            <div className="flex flex-wrap gap-2">
              {categorias.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`touch-manipulation select-none rounded-full px-3 py-1 text-xs font-semibold transition-all duration-150 active:scale-95 ${
                    category === cat
                      ? 'bg-[#0B2545] text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Selector de imagen o PDF con vista previa */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Adjuntar imagen o PDF (PDF máx. 5 MB)
            </label>

            {attachmentFile && isPdf ? (
              <div className="flex animate-micro-fade-up items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-zinc-700 dark:bg-zinc-800">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-600 dark:bg-red-950/70 dark:text-red-400">
                    <FileText size={20} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800 dark:text-zinc-100">
                      {attachmentFile.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {formatFileSize(attachmentFile.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveAttachment}
                  className="touch-manipulation select-none rounded-full p-1.5 text-slate-400 transition-all duration-150 active:scale-90 hover:bg-slate-200 hover:text-slate-700 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                  aria-label="Quitar archivo"
                >
                  <X size={16} />
                </button>
              </div>
            ) : imagePreview ? (
              <div className="relative animate-micro-fade-up overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-zinc-700 dark:bg-zinc-800">
                <img
                  src={imagePreview}
                  alt="Vista previa"
                  className="max-h-56 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={handleRemoveAttachment}
                  className="absolute right-2 top-2 flex touch-manipulation select-none items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-white transition-all duration-150 active:scale-95 hover:bg-black"
                  aria-label="Quitar imagen"
                >
                  <Trash2 size={13} />
                  Quitar
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer touch-manipulation select-none items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-4 text-sm font-medium text-slate-500 transition-all duration-150 active:scale-[0.99] hover:border-blue-400 hover:bg-blue-50/40 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-400 dark:hover:border-blue-500 dark:hover:bg-zinc-800 dark:hover:text-blue-400">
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
            )}
          </div>

          {/* Error */}
          {error && (
            <p className="animate-micro-fade-up text-sm text-red-500 dark:text-red-400">
              {error}
            </p>
          )}

          {/* Botón de publicar */}
          <button
            type="submit"
            disabled={loading}
            className="flex w-full touch-manipulation select-none items-center justify-center gap-2 rounded-full bg-[#0B2545] px-4 py-2.5 text-sm font-semibold text-white transition-all duration-150 active:scale-[0.98] hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Send size={16} />
            {loading ? statusText || 'Publicando...' : 'Publicar'}
          </button>
        </form>
      </div>
    </div>
  );
}