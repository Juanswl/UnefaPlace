/**
 * Profile.jsx
 * Página de perfil público y propio (/profile y /profile/:username).
 * Muestra cabecera, bio, estadísticas (publicaciones y likes recibidos),
 * botón de Editar Perfil si pertenece al usuario logueado, sus publicaciones y sus guardados.
 */
import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  GraduationCap,
  Mail,
  Edit3,
  ArrowLeft,
  Clock,
  MessageSquare,
  MessageCircle,
  Bookmark,
  LayoutGrid,
  Sun,
  Moon,
  FileText,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { usePresence } from '../context/PresenceContext';
import { getProfileByUsername } from '../services/authService';
import { getPostsByUser, getSavedPostsByUser } from '../services/postService';
import { getOrCreateConversation } from '../services/dmService';
import { formatSemester, formatWhatsAppUrl } from '../lib/constants';
import PostCard from '../components/PostCard';
import PostSkeleton from '../components/PostSkeleton';
import EditProfileModal from '../components/EditProfileModal';
import Avatar from '../components/Avatar';
import InstallPWAButton from '../components/InstallPWAButton';

export default function Profile() {
  const { username } = useParams();
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { isUserOnline } = usePresence();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [savedPosts, setSavedPosts] = useState([]);
  const [activeTab, setActiveTab] = useState('posts'); // 'posts' | 'saved'
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [startingDm, setStartingDm] = useState(false);
  const [dmError, setDmError] = useState('');
  const startingDmRef = useRef(false);

  const isOwnProfile = !username || (user && username === user.username);

  // Resetear pestaña y error de DM al cambiar de perfil
  useEffect(() => {
    setActiveTab('posts');
    setDmError('');
  }, [username]);

  // Cargar datos del perfil (propio o ajeno)
  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      setLoadingProfile(true);
      try {
        if (isOwnProfile) {
          if (active) setProfile(user);
        } else {
          const data = await getProfileByUsername(username);
          if (active) setProfile(data);
        }
      } catch (err) {
        console.error('Error cargando perfil:', err);
        if (active) setProfile(null);
      } finally {
        if (active) setLoadingProfile(false);
      }
    };

    loadProfile();
    return () => {
      active = false;
    };
  }, [username, user, isOwnProfile]);

  // Cargar publicaciones del perfil
  useEffect(() => {
    if (!profile?.id) {
      setLoadingPosts(false);
      return;
    }

    let active = true;
    const fetchPosts = async () => {
      setLoadingPosts(true);
      try {
        const data = await getPostsByUser(profile.id);
        if (active) setPosts(data);
      } catch (err) {
        console.error('Error cargando posts del perfil:', err);
      } finally {
        if (active) setLoadingPosts(false);
      }
    };

    fetchPosts();
    return () => {
      active = false;
    };
  }, [profile?.id]);

  // Cargar guardados solo cuando es perfil propio y se abre esa pestaña
  useEffect(() => {
    if (!isOwnProfile || activeTab !== 'saved' || !user?.id) return;

    let active = true;
    const fetchSaved = async () => {
      setLoadingSaved(true);
      try {
        const data = await getSavedPostsByUser(user.id);
        if (active) setSavedPosts(data);
      } catch (err) {
        console.error('Error cargando guardados:', err);
      } finally {
        if (active) setLoadingSaved(false);
      }
    };

    fetchSaved();
    return () => {
      active = false;
    };
  }, [isOwnProfile, activeTab, user?.id]);

  /** Actualizar likes localmente en ambas listas */
  const handleLikeUpdate = (postId, likesCount, isLiked) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, likesCount, isLiked } : p))
    );
    setSavedPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, likesCount, isLiked } : p))
    );
  };

  /** Actualizar estado de guardado (si se desmarca en 'saved', quitarlo de la lista) */
  const handleSaveUpdate = (postId, isSaved) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, isSaved } : p))
    );
    if (!isSaved) {
      setSavedPosts((prev) => prev.filter((p) => p.id !== postId));
    }
  };

  /** Remover post eliminado */
  const handleDeletePost = (postId) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    setSavedPosts((prev) => prev.filter((p) => p.id !== postId));
  };

  /** Actualizar perfil tras editar */
  const handleProfileUpdated = (updated) => {
    setProfile((prev) => ({ ...prev, ...updated }));
    setPosts((prev) =>
      prev.map((p) => ({
        ...p,
        author: p.author ? { ...p.author, ...updated } : p.author,
      }))
    );
  };

  /** Abrir o crear conversación directa con este usuario */
  const handleSendMessage = async () => {
    if (!user || !profile?.id || profile.id === user.id || startingDmRef.current) return;
    startingDmRef.current = true;
    setStartingDm(true);
    setDmError('');
    try {
      const conversation = await getOrCreateConversation(profile.id);
      navigate(`/messages/${conversation.id}`);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error abriendo conversación:', err);
      }
      setDmError(err?.message || 'No se pudo abrir el chat. Intenta de nuevo.');
    } finally {
      startingDmRef.current = false;
      setStartingDm(false);
    }
  };

  if (loadingProfile) {
    return (
      <div className="bg-white dark:bg-black">
        <div className="animate-pulse border-b border-[#EFF3F4] dark:border-[#2F3336]">
          <div className="h-28 w-full bg-[#EFF3F4] dark:bg-[#16181C] sm:h-36" />
          <div className="px-4 pb-5 sm:px-5">
            <div className="-mt-10 h-20 w-20 rounded-full bg-[#EFF3F4] ring-4 ring-white dark:bg-[#2F3336] dark:ring-black sm:-mt-12 sm:h-24 sm:w-24" />
            <div className="mt-3 space-y-2">
              <div className="h-4 w-44 rounded-full bg-[#EFF3F4] dark:bg-[#2F3336]" />
              <div className="h-3 w-28 rounded-full bg-[#EFF3F4]/80 dark:bg-[#16181C]" />
              <div className="h-3 w-2/3 rounded-full bg-[#EFF3F4]/80 dark:bg-[#16181C]" />
            </div>
          </div>
        </div>
        <PostSkeleton count={2} />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="px-6 py-16 text-center">
        <p className="text-[15px] font-bold text-[#0F1419] dark:text-[#E7E9EA]">
          Estudiante no encontrado
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-4 inline-flex rounded-full bg-[#1D9BF0] px-4 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#1A8CD8]"
        >
          Volver al inicio
        </button>
      </div>
    );
  }

  const totalLikesReceived = posts.reduce((sum, p) => sum + (p.likesCount || 0), 0);
  const whatsappUrl = formatWhatsAppUrl(profile.phone);
  const online = isUserOnline(profile.id);

  return (
    <div className="bg-white dark:bg-black">
      {/* Cabecera sticky estilo X */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 flex items-center gap-3 border-b border-[#EFF3F4] bg-white/80 px-4 py-2.5 backdrop-blur-md dark:border-[#2F3336] dark:bg-black/70 lg:top-0 sm:px-5">
        {!isOwnProfile && (
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex h-8 w-8 shrink-0 touch-manipulation select-none items-center justify-center rounded-full text-[#0F1419] transition-colors active:scale-90 hover:bg-[#0F1419]/[0.08] dark:text-[#E7E9EA] dark:hover:bg-[#E7E9EA]/[0.1]"
            aria-label="Volver"
          >
            <ArrowLeft size={19} />
          </button>
        )}
        <div className="min-w-0">
          <h2 className="truncate text-[17px] font-bold leading-tight text-[#0F1419] dark:text-[#E7E9EA]">
            {profile.full_name}
          </h2>
          <p className="text-xs text-[#536471] dark:text-[#71767B]">
            {posts.length} {posts.length === 1 ? 'publicación' : 'publicaciones'}
          </p>
        </div>
      </div>

      {/* Banner superior estilo X */}
      <div className="h-28 w-full bg-[#CFD9DE]/70 dark:bg-[#16181C] sm:h-36" />

      {/* Cabecera del perfil con avatar solapado */}
      <div className="border-b border-[#EFF3F4] bg-white px-4 pb-4 dark:border-[#2F3336] dark:bg-black sm:px-5">
        <div className="flex items-end justify-between gap-3">
          <div className="relative -mt-10 shrink-0 sm:-mt-12">
            <Avatar
              src={profile.avatar_url}
              name={profile.full_name}
              sizeClass="h-20 w-20 sm:h-24 sm:w-24"
              textClass="text-xl"
              className="ring-4 ring-white dark:ring-black"
            />
            {online && (
              <span
                className="absolute bottom-1 right-1 h-4 w-4 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-black"
                title="En línea"
              />
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2 pt-3">
            {isOwnProfile ? (
              <>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="touch-manipulation select-none rounded-full border border-[#CFD9DE] p-2 text-[#0F1419] transition-colors active:scale-90 hover:bg-[#0F1419]/[0.08] dark:border-[#536471] dark:text-[#E7E9EA] dark:hover:bg-[#E7E9EA]/[0.1]"
                  aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                  title={isDark ? 'Modo claro' : 'Modo oscuro'}
                >
                  {isDark ? <Sun size={16} /> : <Moon size={16} />}
                </button>
                <button
                  type="button"
                  onClick={() => setShowEditModal(true)}
                  className="flex touch-manipulation select-none items-center gap-1.5 rounded-full border border-[#CFD9DE] px-4 py-1.5 text-sm font-bold text-[#0F1419] transition-colors active:scale-95 hover:bg-[#0F1419]/[0.08] dark:border-[#536471] dark:text-[#E7E9EA] dark:hover:bg-[#E7E9EA]/[0.1]"
                >
                  <Edit3 size={14} />
                  Editar perfil
                </button>
              </>
            ) : (
              user &&
              profile.id !== user.id && (
                <button
                  type="button"
                  onClick={handleSendMessage}
                  disabled={startingDm}
                  className="flex shrink-0 touch-manipulation select-none items-center gap-1.5 rounded-full bg-[#1D9BF0] px-4 py-2 text-xs font-bold text-white transition-all duration-150 active:scale-95 hover:bg-[#1A8CD8] disabled:opacity-50"
                >
                  <MessageCircle size={15} />
                  <span>{startingDm ? 'Abriendo...' : 'Enviar mensaje'}</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Nombre, @usuario y estado */}
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-xl font-extrabold leading-tight text-[#0F1419] dark:text-[#E7E9EA]">
              {profile.full_name}
            </h1>
            {online && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                En línea
              </span>
            )}
          </div>
          <p className="text-sm text-[#536471] dark:text-[#71767B]">@{profile.username}</p>
        </div>

        {dmError && (
          <p className="mt-2.5 animate-micro-fade-up rounded-xl border border-[#F91880]/30 bg-[#F91880]/10 px-3 py-2 text-xs text-[#F91880]">
            {dmError}
          </p>
        )}

        {/* Biografía */}
        {profile.bio && (
          <p className="mt-3 text-[15px] leading-relaxed text-[#0F1419] dark:text-[#E7E9EA]">
            {profile.bio}
          </p>
        )}

        {/* Detalles del estudiante */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-[#536471] dark:text-[#71767B]">
          <span className="flex items-center gap-1.5">
            <BookOpen size={14} className="shrink-0 text-[#536471] dark:text-[#71767B]" />
            <span>{profile.career}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <GraduationCap size={14} className="shrink-0 text-[#536471] dark:text-[#71767B]" />
            <span>{formatSemester(profile.semester)}</span>
          </span>
          {profile.shift && (
            <span className="flex items-center gap-1.5">
              <Clock size={14} className="shrink-0 text-[#536471] dark:text-[#71767B]" />
              <span>Turno {profile.shift}</span>
            </span>
          )}
          {isOwnProfile && user?.email && (
            <span className="flex min-w-0 items-center gap-1.5">
              <Mail size={14} className="shrink-0 text-[#536471] dark:text-[#71767B]" />
              <span className="truncate">{user.email}</span>
            </span>
          )}
        </div>

        {/* Opción fija para instalar la PWA desde el perfil propio */}
        {isOwnProfile && <InstallPWAButton variant="profile" className="mt-3.5" />}

        {/* Botón de WhatsApp si tiene teléfono registrado */}
        {whatsappUrl && (
          <div className="mt-3.5">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-bold text-emerald-600 transition-colors hover:bg-emerald-500/20 dark:text-emerald-400"
            >
              <MessageSquare size={14} />
              <span>Contactar por WhatsApp</span>
            </a>
          </div>
        )}

        {/* Estadísticas estilo X */}
        <div className="mt-3.5 flex items-center gap-5 text-sm">
          <div className="flex items-baseline gap-1">
            <span className="font-bold text-[#0F1419] dark:text-[#E7E9EA]">{posts.length}</span>
            <span className="text-[#536471] dark:text-[#71767B]">
              {posts.length === 1 ? 'publicación' : 'publicaciones'}
            </span>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="font-bold text-[#0F1419] dark:text-[#E7E9EA]">
              {totalLikesReceived}
            </span>
            <span className="text-[#536471] dark:text-[#71767B]">
              {totalLikesReceived === 1 ? 'like recibido' : 'likes recibidos'}
            </span>
          </div>
        </div>
      </div>

      {/* Pestañas estilo X con indicador azul inferior */}
      {isOwnProfile ? (
        <div className="grid grid-cols-2 border-b border-[#EFF3F4] bg-white dark:border-[#2F3336] dark:bg-black">
          <button
            type="button"
            onClick={() => setActiveTab('posts')}
            className="relative flex touch-manipulation select-none items-center justify-center gap-1.5 py-3.5 text-sm transition-colors hover:bg-[#0F1419]/[0.05] dark:hover:bg-white/[0.06]"
          >
            <LayoutGrid
              size={15}
              className={
                activeTab === 'posts'
                  ? 'text-[#0F1419] dark:text-[#E7E9EA]'
                  : 'text-[#536471] dark:text-[#71767B]'
              }
            />
            <span
              className={
                activeTab === 'posts'
                  ? 'font-bold text-[#0F1419] dark:text-[#E7E9EA]'
                  : 'font-medium text-[#536471] dark:text-[#71767B]'
              }
            >
              Publicaciones
            </span>
            {activeTab === 'posts' && (
              <span className="absolute bottom-0 left-1/2 h-[3px] w-16 -translate-x-1/2 rounded-full bg-[#1D9BF0]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            className="relative flex touch-manipulation select-none items-center justify-center gap-1.5 py-3.5 text-sm transition-colors hover:bg-[#0F1419]/[0.05] dark:hover:bg-white/[0.06]"
          >
            <Bookmark
              size={15}
              className={
                activeTab === 'saved'
                  ? 'text-[#0F1419] dark:text-[#E7E9EA]'
                  : 'text-[#536471] dark:text-[#71767B]'
              }
            />
            <span
              className={
                activeTab === 'saved'
                  ? 'font-bold text-[#0F1419] dark:text-[#E7E9EA]'
                  : 'font-medium text-[#536471] dark:text-[#71767B]'
              }
            >
              Guardados
            </span>
            {activeTab === 'saved' && (
              <span className="absolute bottom-0 left-1/2 h-[3px] w-16 -translate-x-1/2 rounded-full bg-[#1D9BF0]" />
            )}
          </button>
        </div>
      ) : (
        <div className="border-b border-[#EFF3F4] px-4 py-3 dark:border-[#2F3336] sm:px-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#536471] dark:text-[#71767B]">
            Publicaciones de {profile.full_name}
          </h3>
        </div>
      )}

      {/* Contenido de la pestaña activa */}
      {activeTab === 'saved' && isOwnProfile ? (
        loadingSaved ? (
          <PostSkeleton count={2} />
        ) : savedPosts.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Bookmark size={30} className="mx-auto mb-2.5 text-[#536471]/60 dark:text-[#71767B]/60" />
            <p className="text-sm font-bold text-[#0F1419] dark:text-[#E7E9EA]">
              Sin elementos guardados
            </p>
            <p className="mt-1 text-xs text-[#536471] dark:text-[#71767B]">
              Guarda apuntes o publicaciones para tenerlos siempre a mano.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EFF3F4] dark:divide-[#2F3336]">
            {savedPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onLikeUpdate={handleLikeUpdate}
                onSaveUpdate={handleSaveUpdate}
                onDelete={handleDeletePost}
              />
            ))}
          </div>
        )
      ) : loadingPosts ? (
        <PostSkeleton count={2} />
      ) : posts.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <FileText size={30} className="mx-auto mb-2.5 text-[#536471]/60 dark:text-[#71767B]/60" />
          <p className="text-sm font-bold text-[#0F1419] dark:text-[#E7E9EA]">
            {isOwnProfile ? 'Aún no has publicado nada' : 'Sin publicaciones todavía'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#EFF3F4] dark:divide-[#2F3336]">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onLikeUpdate={handleLikeUpdate}
              onSaveUpdate={handleSaveUpdate}
              onDelete={handleDeletePost}
            />
          ))}
        </div>
      )}

      {/* Modal de edición de perfil */}
      {isOwnProfile && (
        <EditProfileModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          onProfileUpdated={handleProfileUpdated}
        />
      )}
    </div>
  );
}