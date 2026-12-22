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
      <div>
        <div className="animate-pulse border-b border-slate-200/80 px-4 py-5 dark:border-zinc-800/80 sm:px-5">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-full bg-slate-200 dark:bg-zinc-800" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/2 rounded bg-slate-200 dark:bg-zinc-800" />
              <div className="h-3 w-1/3 rounded bg-slate-100 dark:bg-zinc-800/60" />
            </div>
          </div>
          <div className="mt-4 space-y-2">
            <div className="h-3 w-2/3 rounded bg-slate-100 dark:bg-zinc-800/60" />
            <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-zinc-800/60" />
          </div>
        </div>
        <PostSkeleton count={2} />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="py-16 text-center">
        <p className="text-slate-500 dark:text-zinc-400">Estudiante no encontrado</p>
        <button
          onClick={() => navigate('/')}
          className="mt-4 text-sm font-semibold text-blue-700 hover:underline dark:text-blue-400"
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
    <div>
      {!isOwnProfile && (
        <div className="border-b border-slate-200/80 px-4 py-3 dark:border-zinc-800/80 sm:px-5">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-zinc-100"
          >
            <ArrowLeft size={16} />
            Volver
          </button>
        </div>
      )}

      {/* Cabecera del perfil */}
      <div className="border-b border-slate-200/80 bg-white px-4 py-5 dark:border-zinc-800/80 dark:bg-[#101010] sm:px-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-4">
            <div className="relative shrink-0">
              <Avatar
                src={profile.avatar_url}
                name={profile.full_name}
                sizeClass="h-16 w-16"
                textClass="text-lg"
                className="border border-slate-200 dark:border-zinc-700"
              />
              {online && (
                <span
                  className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#101010]"
                  title="En línea"
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-bold text-slate-900 dark:text-zinc-100">
                  {profile.full_name}
                </h2>
                {online && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    En línea
                  </span>
                )}
              </div>
              <p className="truncate text-sm text-slate-500 dark:text-zinc-400">@{profile.username}</p>
            </div>
          </div>

          {isOwnProfile ? (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-full border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                title={isDark ? 'Modo claro' : 'Modo oscuro'}
              >
                {isDark ? <Sun size={15} /> : <Moon size={15} />}
              </button>
              <button
                onClick={() => setShowEditModal(true)}
                className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Edit3 size={14} />
                Editar Perfil
              </button>
            </div>
          ) : (
            user &&
            profile.id !== user.id && (
              <button
                type="button"
                onClick={handleSendMessage}
                disabled={startingDm}
                className="flex shrink-0 touch-manipulation select-none items-center gap-1.5 rounded-full bg-[#0B2545] px-3.5 py-2 text-xs font-semibold text-white transition-all duration-150 active:scale-95 hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <MessageCircle size={15} />
                <span>{startingDm ? 'Abriendo...' : 'Enviar mensaje'}</span>
              </button>
            )
          )}
        </div>

        {dmError && (
          <p className="mt-2.5 animate-micro-fade-up rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {dmError}
          </p>
        )}

        {/* Biografía */}
        {profile.bio && (
          <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-zinc-300">{profile.bio}</p>
        )}

        {/* Detalles del estudiante */}
        <div className="mt-4 space-y-1.5">
          <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-zinc-300">
            <BookOpen size={15} className="shrink-0 text-[#0B2545] dark:text-blue-400" />
            <span>{profile.career}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-zinc-300">
            <span className="flex items-center gap-2">
              <GraduationCap size={15} className="shrink-0 text-[#0B2545] dark:text-blue-400" />
              <span>{formatSemester(profile.semester)}</span>
            </span>
            {profile.shift && (
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
                <Clock size={14} className="shrink-0 text-amber-500 dark:text-amber-400" />
                <span>Turno {profile.shift}</span>
              </span>
            )}
          </div>
          {isOwnProfile && user?.email && (
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-zinc-300">
              <Mail size={15} className="shrink-0 text-[#0B2545] dark:text-blue-400" />
              <span className="truncate">{user.email}</span>
            </div>
          )}
        </div>

        {/* Opción fija para instalar la PWA desde el perfil propio */}
        {isOwnProfile && <InstallPWAButton variant="profile" className="mt-4" />}

        {/* Botón de WhatsApp si tiene teléfono registrado */}
        {whatsappUrl && (
          <div className="mt-4">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 dark:border dark:border-emerald-800/50 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
            >
              <MessageSquare size={15} />
              <span>Contactar por WhatsApp</span>
            </a>
          </div>
        )}

        {/* Estadísticas: Publicaciones y Likes recibidos */}
        <div className="mt-4 flex items-center gap-6 border-t border-slate-100 pt-3 dark:border-zinc-800/80">
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold text-[#0B2545] dark:text-zinc-100">{posts.length}</span>
            <span className="text-xs text-slate-500 dark:text-zinc-400">
              {posts.length === 1 ? 'publicación' : 'publicaciones'}
            </span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold text-amber-600 dark:text-amber-400">{totalLikesReceived}</span>
            <span className="text-xs text-slate-500 dark:text-zinc-400">
              {totalLikesReceived === 1 ? 'like recibido' : 'likes recibidos'}
            </span>
          </div>
        </div>
      </div>

      {/* Pestañas si es perfil propio, o título simple si es perfil ajeno */}
      {isOwnProfile ? (
        <div className="grid grid-cols-2 border-b border-slate-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#101010]">
          <button
            type="button"
            onClick={() => setActiveTab('posts')}
            className={`flex items-center justify-center gap-1.5 border-b-2 py-3 text-xs font-semibold transition-colors ${
              activeTab === 'posts'
                ? 'border-[#0B2545] text-[#0B2545] dark:border-zinc-100 dark:text-zinc-100'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <LayoutGrid size={14} />
            <span>Mis publicaciones</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            className={`flex items-center justify-center gap-1.5 border-b-2 py-3 text-xs font-semibold transition-colors ${
              activeTab === 'saved'
                ? 'border-[#0B2545] text-[#0B2545] dark:border-zinc-100 dark:text-zinc-100'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Bookmark size={14} />
            <span>Guardados</span>
          </button>
        </div>
      ) : (
        <h3 className="border-b border-slate-200/80 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-zinc-800/80 dark:text-zinc-400 sm:px-5">
          Publicaciones de {profile.full_name}
        </h3>
      )}

      {/* Contenido de la pestaña activa */}
      {activeTab === 'saved' && isOwnProfile ? (
        loadingSaved ? (
          <PostSkeleton count={2} />
        ) : savedPosts.length === 0 ? (
          <div className="px-4 py-12 text-center sm:px-5">
            <Bookmark size={28} className="mx-auto mb-2 text-slate-300 dark:text-zinc-600" />
            <p className="text-sm text-slate-400 dark:text-zinc-500">
              Aún no has guardado ninguna publicación o apunte.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-zinc-800/80">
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
        <div className="px-4 py-12 text-center sm:px-5">
          <FileText size={28} className="mx-auto mb-2 text-slate-300 dark:text-zinc-600" />
          <p className="text-sm text-slate-400 dark:text-zinc-500">
            {isOwnProfile ? 'Aún no has publicado nada' : 'Este estudiante aún no tiene publicaciones'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80 dark:divide-zinc-800/80">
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