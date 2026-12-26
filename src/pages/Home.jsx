/**
- Home.jsx
- Página principal con el feed de publicaciones.
- Incluye caja rápida de publicación en escritorio (lg:block), buscador en tiempo real,
- filtro por categorías y carrera, paginación, skeletons y estados vacíos.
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
  SearchX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePresence } from '../context/PresenceContext';
import CategoryFilter from '../components/CategoryFilter';
import InstallPWAButton from '../components/InstallPWAButton';
import PostCard from '../components/PostCard';
import PostSkeleton from '../components/PostSkeleton';
import Avatar from '../components/Avatar';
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
      if (import.meta.env.DEV) {
        console.error('Error cargando feed:', err);
      }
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
      if (import.meta.env.DEV) {
        console.error('Error cargando más publicaciones:', err);
      }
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
            if (import.meta.env.DEV) {
              console.error('Error procesando nuevo post en tiempo real:', err);
            }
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
            if (import.meta.env.DEV) {
              console.error('Error actualizando likes en tiempo real:', err);
            }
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
    <div>
      {/* Cabecera sticky estilo X con tabs de categorías */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 border-b border-[#EFF3F4] bg-white/80 backdrop-blur-md dark:border-[#2F3336] dark:bg-black/70 lg:top-0">
        <CategoryFilter selected={category} onChange={onCategoryChange} />
      </div>

      {/* Banner discreto de instalación PWA (descartable, solo en Home) */}
      <InstallPWAButton variant="banner" />

      {/* Caja rápida de publicación en escritorio estilo X */}
      {user && (
        <form
          onSubmit={handleQuickSubmit}
          className="hidden border-b border-[#EFF3F4] bg-white px-4 py-3.5 dark:border-[#2F3336] dark:bg-black lg:block"
        >
          <div className="flex gap-3">
            <Avatar
              src={user.avatar_url}
              name={user.full_name}
              sizeClass="h-10 w-10"
              textClass="text-xs"
            />
            <div className="min-w-0 flex-1 space-y-2.5">
              <textarea
                value={quickContent}
                onChange={(e) => setQuickContent(e.target.value)}
                placeholder="¿Qué está pasando en la UNEFA?"
                rows={2}
                className="w-full resize-none border-0 bg-transparent px-0 py-1.5 text-[18px] leading-snug text-[#0F1419] placeholder:text-[#536471] outline-none dark:bg-transparent dark:text-[#E7E9EA] dark:placeholder:text-[#71767B]"
              />

              {quickImageFile && quickIsPdf ? (
                <div className="flex animate-micro-fade-up items-center justify-between gap-3 rounded-2xl border border-[#EFF3F4] bg-[#F7F9F9] p-2.5 dark:border-[#2F3336] dark:bg-[#16181C]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F91880]/10 text-[#F91880]">
                      <FileText size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#0F1419] dark:text-[#E7E9EA]">
                        {quickImageFile.name}
                      </p>
                      <p className="text-[11px] text-[#536471] dark:text-[#71767B]">
                        {formatFileSize(quickImageFile.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveQuickImage}
                    className="touch-manipulation select-none rounded-full p-1.5 text-[#536471] transition-colors active:scale-90 hover:bg-[#0F1419]/[0.08] hover:text-[#0F1419] dark:text-[#71767B] dark:hover:bg-white/[0.1] dark:hover:text-[#E7E9EA]"
                    aria-label="Quitar PDF"
                  >
                    <X size={15} />
                  </button>
                </div>
              ) : (
                quickImagePreview && (
                  <div className="relative animate-micro-fade-up overflow-hidden rounded-2xl border border-[#EFF3F4] dark:border-[#2F3336]">
                    <img
                      src={quickImagePreview}
                      alt="Vista previa"
                      className="max-h-56 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={handleRemoveQuickImage}
                      className="absolute right-2.5 top-2.5 flex touch-manipulation select-none items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm transition-all duration-150 active:scale-95 hover:bg-black"
                    >
                      <Trash2 size={12} />
                      Quitar
                    </button>
                  </div>
                )
              )}

              {quickError && (
                <p className="animate-micro-fade-up text-xs text-[#F91880]">
                  {quickError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFF3F4] pt-2.5 dark:border-[#2F3336]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <label
                    className="flex cursor-pointer touch-manipulation select-none items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-[#1D9BF0] transition-colors active:scale-95 hover:bg-[#1D9BF0]/10"
                    title="Adjuntar imagen o PDF (PDF máx. 5 MB)"
                  >
                    <ImagePlus size={17} />
                    <FileText size={15} />
                    <span className="text-[11px] font-semibold">Foto / PDF</span>
                    <input
                      ref={quickFileRef}
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleQuickFileChange}
                      className="hidden"
                    />
                  </label>

                  <span className="mx-0.5 h-4 w-px bg-[#EFF3F4] dark:bg-[#2F3336]" />

                  {postCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setQuickCategory(cat)}
                      className={`touch-manipulation select-none rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors active:scale-95 ${
                        quickCategory === cat
                          ? 'bg-[#1D9BF0]/15 text-[#1D9BF0]'
                          : 'text-[#536471] hover:bg-[#0F1419]/[0.06] dark:text-[#71767B] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={!quickContent.trim() || quickLoading}
                  className="flex touch-manipulation select-none items-center gap-1.5 rounded-full bg-[#1D9BF0] px-4 py-1.5 text-sm font-bold text-white transition-all duration-150 active:scale-95 hover:bg-[#1A8CD8] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send size={13} />
                  {quickLoading ? quickStatus || 'Publicando...' : 'Publicar'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Buscador móvil/tablet (< xl) y filtro de carrera */}
      <div
        className={`space-y-2.5 border-b border-[#EFF3F4] bg-white px-4 py-2.5 dark:border-[#2F3336] dark:bg-black sm:px-5 ${
          !user?.career ? 'xl:hidden' : ''
        }`}
      >
          <div className="relative xl:hidden">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#536471] dark:text-[#71767B]"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchInput}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar apuntes, dudas o estudiantes"
              className="w-full rounded-full border border-transparent bg-[#EFF3F4] py-2 pl-10 pr-9 text-sm text-[#0F1419] placeholder:text-[#536471] outline-none transition-colors focus:border-[#1D9BF0] focus:bg-white dark:bg-[#202327] dark:text-[#E7E9EA] dark:placeholder:text-[#71767B] dark:focus:border-[#1D9BF0] dark:focus:bg-black"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 touch-manipulation select-none rounded-full bg-[#1D9BF0] p-1 text-white transition-transform active:scale-90"
                aria-label="Limpiar búsqueda"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {user?.career && (
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs text-[#536471] dark:text-[#71767B]">
                {onlyMyCareer ? `Filtrando: ${user.career}` : 'Todas las carreras'}
              </span>
              <button
                type="button"
                onClick={() => setOnlyMyCareer((prev) => !prev)}
                className={`inline-flex shrink-0 touch-manipulation select-none items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors active:scale-95 ${
                  onlyMyCareer
                    ? 'bg-[#1D9BF0] text-white'
                    : 'border border-[#EFF3F4] text-[#0F1419] hover:bg-[#0F1419]/[0.05] dark:border-[#2F3336] dark:text-[#E7E9EA] dark:hover:bg-white/[0.06]'
                }`}
                title={`Filtrar solo publicaciones de ${user.career}`}
              >
                <GraduationCap size={14} />
                <span>Solo mi carrera</span>
              </button>
            </div>
          )}
      </div>

      {/* Error */}
      {error && (
        <div className="mx-4 mt-3 animate-micro-fade-up rounded-2xl border border-[#F91880]/30 bg-[#F91880]/10 p-3 text-center text-sm text-[#F91880] sm:mx-5">
          {error}
        </div>
      )}

      {/* Resultados de estudiantes cuando hay búsqueda */}
      {!loading && hasSearch && students.length > 0 && (
        <section className="animate-micro-fade-up border-b border-[#EFF3F4] bg-white dark:border-[#2F3336] dark:bg-black">
          <div className="flex items-center gap-1.5 px-4 pb-1.5 pt-3 text-xs font-bold uppercase tracking-wider text-[#536471] dark:text-[#71767B] sm:px-5">
            <Users size={14} className="text-[#1D9BF0]" />
            <span>Estudiantes</span>
          </div>
          <div className="divide-y divide-[#EFF3F4] dark:divide-[#2F3336]">
            {students.map((student) => (
              <Link
                key={student.id}
                to={`/profile/${student.username}`}
                className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[#0F1419]/[0.03] dark:hover:bg-white/[0.03] sm:px-5"
              >
                <div className="relative shrink-0">
                  <Avatar
                    src={student.avatar_url}
                    name={student.full_name}
                    sizeClass="h-10 w-10"
                    textClass="text-xs"
                  />
                  {isUserOnline(student.id) && (
                    <span
                      className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-black"
                      title="En línea"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[#0F1419] dark:text-[#E7E9EA]">
                    {student.full_name}
                  </p>
                  <p className="truncate text-xs text-[#536471] dark:text-[#71767B]">
                    @{student.username} · {student.career} · {formatSemester(student.semester)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Lista de posts continua o Skeleton */}
      {loading ? (
        <PostSkeleton count={4} />
      ) : posts.length === 0 ? (
        <div className="animate-micro-fade-up px-6 py-16 text-center">
          <SearchX size={34} className="mx-auto mb-3 text-[#536471]/60 dark:text-[#71767B]/60" />
          <p className="text-[15px] font-bold text-[#0F1419] dark:text-[#E7E9EA]">
            {hasSearch
              ? `Sin resultados para "${debouncedQuery.trim()}"`
              : onlyMyCareer
                ? `Aún no hay publicaciones para ${user?.career}`
                : 'Todavía no hay publicaciones aquí'}
          </p>
          <p className="mt-1 text-xs text-[#536471] dark:text-[#71767B]">
            {hasSearch || onlyMyCareer
              ? 'Prueba ajustando tu búsqueda o cambiando de pestaña.'
              : 'Sé el primero en compartir algo con la comunidad UNEFA.'}
          </p>
          {(hasSearch || onlyMyCareer) && (
            <button
              type="button"
              onClick={() => {
                if (hasSearch) onSearchChange('');
                if (onlyMyCareer) setOnlyMyCareer(false);
              }}
              className="mt-4 inline-flex touch-manipulation select-none items-center rounded-full bg-[#1D9BF0] px-4 py-1.5 text-xs font-bold text-white transition-all duration-150 active:scale-95 hover:bg-[#1A8CD8]"
            >
              Mostrar todas
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-[#EFF3F4] dark:divide-[#2F3336]">
          {posts.map((post) => (
            <div key={post.id} className="animate-micro-fade-up">
              <PostCard
                post={post}
                onLikeUpdate={handleLikeUpdate}
                onSaveUpdate={handleSaveUpdate}
                onDelete={handleDeletePost}
              />
            </div>
          ))}

          {hasMore && (
            <div className="px-4 py-5 text-center sm:px-5">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex touch-manipulation select-none items-center gap-1.5 rounded-full border border-[#EFF3F4] px-5 py-2 text-xs font-bold text-[#1D9BF0] transition-colors active:scale-95 hover:bg-[#1D9BF0]/10 disabled:opacity-50 dark:border-[#2F3336]"
              >
                <ChevronDown size={15} />
                {loadingMore ? 'Cargando más...' : 'Mostrar más publicaciones'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}