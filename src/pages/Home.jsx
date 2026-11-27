/**
 * Home.jsx
 * Página principal con el feed de publicaciones.
 * Incluye caja rápida de publicación en escritorio (lg:block), buscador en tiempo real,
 * filtro por categorías y carrera, paginación, skeletons y estados vacíos.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  X,
  Users,
  ImagePlus,
  FileText,
  Send,
  Trash2,
  GraduationCap,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePresence } from '../context/PresenceContext';
import CategoryFilter from '../components/CategoryFilter';
import PostCard from '../components/PostCard';
import PostSkeleton from '../components/PostSkeleton';
import supabase from '../lib/supabaseClient';
import { getPosts, getPostById, getPostLikesSummary, createPost } from '../services/postService';
import { searchProfiles } from '../services/authService';
import { uploadPostAttachment, validatePostAttachment } from '../services/storageService';
import { formatSemester } from '../lib/constants';
import { formatFileSize } from '../utils/fileOptimizer';

const postCategories = ['Apuntes', 'Avisos', 'Mercado', 'Dudas'];
const PAGE_SIZE = 15;
const POST_COOLDOWN_MS = 15000; // 15 segundos entre publicaciones

export default function Home({
  newPost,
  category,
  onCategoryChange,
  searchInput,
  onSearchChange,
  searchInputRef,
  onPostCreated,
}) {
  const { user } = useAuth();
  const { isUserOnline } = usePresence();
  const [posts, setPosts] = useState([]);
  const [students, setStudents] = useState([]);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [onlyMyCareer, setOnlyMyCareer] = useState(false);

  // Paginación
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  // Estado de la caja rápida de publicación en escritorio
  const quickFileRef = useRef(null);
  const [quickContent, setQuickContent] = useState('');
  const [quickCategory, setQuickCategory] = useState('Apuntes');
  const [quickImageFile, setQuickImageFile] = useState(null);
  const [quickImagePreview, setQuickImagePreview] = useState('');
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickStatus, setQuickStatus] = useState('');
  const [quickError, setQuickError] = useState('');

  // Debounce del buscador (250ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const activeCareer = onlyMyCareer && user?.career ? user.career : '';

  /** Cargar primera página de posts y estudiantes según filtros activos */
  const fetchFeed = useCallback(async () => {
    setLoading(true);
    setError('');
    setPage(0);
    try {
      const trimmed = debouncedQuery.trim();
      const [feedResult, studentsData] = await Promise.all([
        getPosts(category, trimmed, 0, PAGE_SIZE, activeCareer),
        trimmed ? searchProfiles(trimmed) : Promise.resolve([]),
      ]);
      setPosts(feedResult.posts);
      setHasMore(feedResult.hasMore);
      setStudents(studentsData);
    } catch (err) {
      console.error('Error cargando feed:', err);
      setError('Error al cargar las publicaciones. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }, [category, debouncedQuery, activeCareer]);

  useEffect(() => {
    fetchFeed();
  }, [fetchFeed]);

  /** Cargar siguiente página de publicaciones */
  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const trimmed = debouncedQuery.trim();
      const { posts: morePosts, hasMore: moreAvailable } = await getPosts(
        category,
        trimmed,
        nextPage,
        PAGE_SIZE,
        activeCareer
      );
      setPosts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const uniqueNew = morePosts.filter((p) => !existingIds.has(p.id));
        return [...prev, ...uniqueNew];
      });
      setPage(nextPage);
      setHasMore(moreAvailable);
    } catch (err) {
      console.error('Error cargando más publicaciones:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  // Suscripción en tiempo real a posts (INSERT/DELETE) y likes (INSERT/DELETE)
  useEffect(() => {
    const channel = supabase
      .channel('public:posts')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'posts' },
        async (payload) => {
          try {
            const incoming = await getPostById(payload.new.id);
            if (!incoming) return;

            // Respetar filtro de categoría, carrera y búsqueda activos
            if (category && category !== 'Todos' && incoming.category !== category) {
              return;
            }
            if (activeCareer && incoming.author?.career !== activeCareer) {
              return;
            }
            const trimmed = debouncedQuery.trim().toLowerCase();
            if (trimmed && !incoming.content?.toLowerCase().includes(trimmed)) {
              return;
            }

            setPosts((prev) => {
              if (prev.some((p) => p.id === incoming.id)) return prev;
              return [incoming, ...prev];
            });
          } catch (err) {
            console.error('Error procesando nuevo post en tiempo real:', err);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'posts' },
        (payload) => {
          const deletedId = payload.old?.id;
          if (!deletedId) return;
          setPosts((prev) => prev.filter((p) => p.id !== deletedId));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'likes' },
        async (payload) => {
          if (payload.eventType !== 'INSERT' && payload.eventType !== 'DELETE') return;
          const postId = payload.new?.post_id || payload.old?.post_id;
          if (!postId) return;

          try {
            const summary = await getPostLikesSummary(postId);
            setPosts((prev) =>
              prev.map((p) =>
                p.id === postId
                  ? { ...p, likesCount: summary.likesCount, isLiked: summary.isLiked }
                  : p
              )
            );
          } catch (err) {
            console.error('Error actualizando likes en tiempo real:', err);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [category, debouncedQuery, activeCareer]);

  // Cuando llega un nuevo post creado desde el modal o la caja rápida, insertarlo al inicio
  useEffect(() => {
    if (newPost) {
      setPosts((prev) => {
        if (prev.find((p) => p.id === newPost.id)) return prev;
        return [newPost, ...prev];
      });
    }
  }, [newPost]);

  const quickIsPdf =
    quickImageFile &&
    (quickImageFile.type === 'application/pdf' ||
      quickImageFile.name.toLowerCase().endsWith('.pdf'));

  const handleQuickFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQuickError('');
    try {
      validatePostAttachment(file);
      if (quickImagePreview) URL.revokeObjectURL(quickImagePreview);
      setQuickImageFile(file);
      if (file.type.startsWith('image/')) {
        setQuickImagePreview(URL.createObjectURL(file));
      } else {
        setQuickImagePreview('');
      }
    } catch (err) {
      setQuickError(err.message);
      if (quickFileRef.current) quickFileRef.current.value = '';
    }
  };

  const handleRemoveQuickImage = () => {
    if (quickImagePreview) URL.revokeObjectURL(quickImagePreview);
    setQuickImageFile(null);
    setQuickImagePreview('');
    if (quickFileRef.current) quickFileRef.current.value = '';
  };

  const handleQuickSubmit = async (e) => {
    e.preventDefault();
    if (!quickContent.trim() || quickLoading) return;

    // Cooldown anti-spam de 15 segundos
    const lastPostAt = Number(localStorage.getItem('unefaplace_last_post_at') || 0);
    const elapsed = Date.now() - lastPostAt;
    if (elapsed < POST_COOLDOWN_MS) {
      const waitSec = Math.ceil((POST_COOLDOWN_MS - elapsed) / 1000);
      setQuickError(`Espera ${waitSec}s antes de volver a publicar.`);
      return;
    }

    setQuickLoading(true);
    setQuickError('');
    setQuickStatus(
      quickImageFile
        ? quickIsPdf
          ? 'Subiendo PDF...'
          : 'Optimizando y subiendo...'
        : 'Publicando...'
    );
    try {
      let imageUrl = null;
      if (quickImageFile) {
        imageUrl = await uploadPostAttachment(quickImageFile, user.id);
      }
      const created = await createPost({
        userId: user.id,
        content: quickContent.trim(),
        category: quickCategory,
        imageUrl,
      });
      localStorage.setItem('unefaplace_last_post_at', String(Date.now()));
      setQuickContent('');
      setQuickCategory('Apuntes');
      handleRemoveQuickImage();
      setPosts((prev) => [created, ...prev]);
      if (onPostCreated) onPostCreated(created);
    } catch (err) {
      setQuickError(err.message || 'Error al publicar');
    } finally {
      setQuickLoading(false);
      setQuickStatus('');
    }
  };

  /** Actualizar los likes localmente */
  const handleLikeUpdate = (postId, likesCount, isLiked) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, likesCount, isLiked } : p))
    );
  };

  /** Actualizar estado de guardado localmente */
  const handleSaveUpdate = (postId, isSaved) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, isSaved } : p))
    );
  };

  /** Remover post eliminado del estado local */
  const handleDeletePost = (postId) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  };

  const hasSearch = debouncedQuery.trim().length > 0;

  return (
    <div className="space-y-4">
      {/* Título de sección en escritorio */}
      <div className="hidden lg:flex items-center justify-between">
        <h2 className="text-xl font-extrabold tracking-tight text-slate-900">Inicio</h2>
      </div>

      {/* Caja rápida de publicación en escritorio */}
      {user && (
        <form
          onSubmit={handleQuickSubmit}
          className="hidden lg:block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="flex gap-3">
            <img
              src={user.avatar_url}
              alt={user.full_name}
              className="h-10 w-10 shrink-0 rounded-full bg-slate-200 object-cover"
            />
            <div className="min-w-0 flex-1 space-y-3">
              <textarea
                value={quickContent}
                onChange={(e) => setQuickContent(e.target.value)}
                placeholder="¿Qué quieres compartir hoy con la UNEFA?"
                rows={2}
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 outline-none transition-colors focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100"
              />

              {quickImageFile && quickIsPdf ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-600">
                      <FileText size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-800">
                        {quickImageFile.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatFileSize(quickImageFile.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveQuickImage}
                    className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                    aria-label="Quitar PDF"
                  >
                    <X size={15} />
                  </button>
                </div>
              ) : (
                quickImagePreview && (
                  <div className="relative overflow-hidden rounded-xl border border-slate-200">
                    <img
                      src={quickImagePreview}
                      alt="Vista previa"
                      className="max-h-48 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={handleRemoveQuickImage}
                      className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-white hover:bg-black"
                    >
                      <Trash2 size={12} />
                      Quitar
                    </button>
                  </div>
                )
              )}

              {quickError && <p className="text-xs text-red-500">{quickError}</p>}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {postCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setQuickCategory(cat)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        quickCategory === cat
                          ? 'bg-blue-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}

                  <label
                    className="ml-1 flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-blue-50 hover:text-blue-700"
                    title="Adjuntar imagen o PDF (PDF máx. 5 MB)"
                  >
                    <ImagePlus size={15} />
                    <FileText size={14} />
                    <span className="text-[11px]">Foto / PDF</span>
                    <input
                      ref={quickFileRef}
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleQuickFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={!quickContent.trim() || quickLoading}
                  className="flex items-center gap-1.5 rounded-xl bg-blue-900 px-4 py-1.5 text-xs font-bold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send size={13} />
                  {quickLoading ? quickStatus || 'Publicando...' : 'Publicar'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Buscador en tiempo real (visible en < xl; en xl está en RightPanel) */}
      <div className="relative xl:hidden">
        <Search
          size={17}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <input
          ref={searchInputRef}
          type="text"
          value={searchInput}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Buscar apuntes, dudas, estudiantes o @usuario..."
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-9 text-sm text-slate-800 placeholder-slate-400 shadow-sm outline-none transition-colors focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
        />
        {searchInput && (
          <button
            onClick={() => onSearchChange('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Limpiar búsqueda"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {/* Filtro de categorías + Toggle Solo mi carrera */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <CategoryFilter selected={category} onChange={onCategoryChange} />
        </div>

        {user?.career && (
          <button
            type="button"
            onClick={() => setOnlyMyCareer((prev) => !prev)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
              onlyMyCareer
                ? 'border-blue-900 bg-blue-900 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
            title={`Filtrar solo publicaciones de ${user.career}`}
          >
            <GraduationCap size={14} />
            <span>Solo mi carrera</span>
          </button>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg bg-red-50 p-3 text-center text-sm text-red-600">
          {error}
        </div>
      )}

      {/* Resultados de estudiantes cuando hay búsqueda */}
      {!loading && hasSearch && students.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Users size={14} className="text-blue-700" />
            <span>Estudiantes encontrados</span>
          </div>
          <div className="divide-y divide-slate-100">
            {students.map((student) => (
              <Link
                key={student.id}
                to={`/profile/${student.username}`}
                className="flex items-center gap-3 rounded-lg px-1 py-2 transition-colors hover:bg-slate-50"
              >
                <div className="relative shrink-0">
                  <img
                    src={student.avatar_url}
                    alt={student.full_name}
                    className="h-9 w-9 rounded-full bg-slate-200 object-cover"
                  />
                  {isUserOnline(student.id) && (
                    <span
                      className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                      title="En línea"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {student.full_name}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    @{student.username} · {student.career} • {formatSemester(student.semester)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Lista de posts o Skeleton */}
      {loading ? (
        <PostSkeleton count={3} />
      ) : posts.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-12 text-center shadow-sm">
          <p className="text-sm font-medium text-slate-500">
            {hasSearch
              ? `No encontramos publicaciones para "${debouncedQuery.trim()}"`
              : onlyMyCareer
              ? `Aún no hay publicaciones en esta categoría para ${user?.career}`
              : 'No hay publicaciones en esta categoría todavía'}
          </p>
          {(hasSearch || onlyMyCareer) && (
            <button
              onClick={() => {
                if (hasSearch) onSearchChange('');
                if (onlyMyCareer) setOnlyMyCareer(false);
              }}
              className="mt-2 text-xs font-semibold text-blue-700 hover:underline"
            >
              Mostrar todas las publicaciones
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onLikeUpdate={handleLikeUpdate}
              onSaveUpdate={handleSaveUpdate}
              onDelete={handleDeletePost}
            />
          ))}

          {hasMore && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                <ChevronDown size={15} />
                {loadingMore ? 'Cargando más...' : 'Cargar más publicaciones'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}