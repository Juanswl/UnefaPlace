/**
 * Profile.jsx
 * Página de perfil público y propio (/profile y /profile/:username).
 * Muestra cabecera, bio, estadísticas (publicaciones y likes recibidos),
 * botón de Editar Perfil si pertenece al usuario logueado, sus publicaciones y sus guardados.
 */
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  GraduationCap,
  Mail,
  Edit3,
  ArrowLeft,
  Clock,
  MessageSquare,
  Bookmark,
  LayoutGrid,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePresence } from '../context/PresenceContext';
import { getProfileByUsername } from '../services/authService';
import { getPostsByUser, getSavedPostsByUser } from '../services/postService';
import { formatSemester, formatWhatsAppUrl } from '../lib/constants';
import PostCard from '../components/PostCard';
import PostSkeleton from '../components/PostSkeleton';
import EditProfileModal from '../components/EditProfileModal';

export default function Profile() {
  const { username } = useParams();
  const { user } = useAuth();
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

  const isOwnProfile = !username || (user && username === user.username);

  // Resetear pestaña al cambiar de perfil
  useEffect(() => {
    setActiveTab('posts');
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

  if (loadingProfile) {
    return (
      <div className="space-y-4">
        <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-full bg-slate-200" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/2 rounded bg-slate-200" />
              <div className="h-3 w-1/3 rounded bg-slate-100" />
            </div>
          </div>
          <div className="mt-4 space-y-2">
            <div className="h-3 w-2/3 rounded bg-slate-100" />
            <div className="h-3 w-1/2 rounded bg-slate-100" />
          </div>
        </div>
        <PostSkeleton count={2} />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="py-16 text-center">
        <p className="text-slate-500">Estudiante no encontrado</p>
        <button
          onClick={() => navigate('/')}
          className="mt-4 text-sm font-semibold text-blue-700 hover:underline"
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
    <div className="space-y-4">
      {!isOwnProfile && (
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline"
        >
          <ArrowLeft size={16} />
          Volver
        </button>
      )}

      {/* Cabecera del perfil */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-4">
            <div className="relative shrink-0">
              <img
                src={profile.avatar_url}
                alt={profile.full_name}
                className="h-16 w-16 rounded-full border border-slate-200 bg-slate-200 object-cover"
              />
              {online && (
                <span
                  className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-white"
                  title="En línea"
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-bold text-slate-900">
                  {profile.full_name}
                </h2>
                {online && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    En línea
                  </span>
                )}
              </div>
              <p className="truncate text-sm text-slate-500">@{profile.username}</p>
            </div>
          </div>

          {isOwnProfile && (
            <button
              onClick={() => setShowEditModal(true)}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
            >
              <Edit3 size={14} />
              Editar Perfil
            </button>
          )}
        </div>

        {/* Biografía */}
        {profile.bio && (
          <p className="mt-3 text-sm leading-relaxed text-slate-700">{profile.bio}</p>
        )}

        {/* Detalles del estudiante */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <BookOpen size={15} className="shrink-0 text-blue-700" />
            <span>{profile.career}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
            <span className="flex items-center gap-2">
              <GraduationCap size={15} className="shrink-0 text-blue-700" />
              <span>{formatSemester(profile.semester)}</span>
            </span>
            {profile.shift && (
              <span className="flex items-center gap-1.5 text-slate-600">
                <Clock size={14} className="shrink-0 text-amber-500" />
                <span>Turno {profile.shift}</span>
              </span>
            )}
          </div>
          {isOwnProfile && user?.email && (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Mail size={15} className="shrink-0 text-blue-700" />
              <span className="truncate">{user.email}</span>
            </div>
          )}
        </div>

        {/* Botón de WhatsApp si tiene teléfono registrado */}
        {whatsappUrl && (
          <div className="mt-4">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700"
            >
              <MessageSquare size={15} />
              <span>Contactar por WhatsApp</span>
            </a>
          </div>
        )}

        {/* Estadísticas: Publicaciones y Likes recibidos */}
        <div className="mt-4 flex items-center gap-6 border-t border-slate-100 pt-3">
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-bold text-blue-900">{posts.length}</span>
            <span className="text-xs text-slate-500">
              {posts.length === 1 ? 'publicación' : 'publicaciones'}
            </span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-bold text-amber-500">{totalLikesReceived}</span>
            <span className="text-xs text-slate-500">
              {totalLikesReceived === 1 ? 'like recibido' : 'likes recibidos'}
            </span>
          </div>
        </div>
      </div>

      {/* Pestañas si es perfil propio, o título simple si es perfil ajeno */}
      {isOwnProfile ? (
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('posts')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              activeTab === 'posts'
                ? 'bg-blue-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <LayoutGrid size={14} />
            <span>Mis publicaciones</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              activeTab === 'saved'
                ? 'bg-blue-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Bookmark size={14} />
            <span>Guardados</span>
          </button>
        </div>
      ) : (
        <h3 className="text-sm font-semibold text-slate-500">
          Publicaciones de {profile.full_name}
        </h3>
      )}

      {/* Contenido de la pestaña activa */}
      {activeTab === 'saved' && isOwnProfile ? (
        loadingSaved ? (
          <PostSkeleton count={2} />
        ) : savedPosts.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center shadow-sm">
            <p className="text-sm text-slate-400">
              Aún no has guardado ninguna publicación o apunte.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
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
        <div className="rounded-xl border border-slate-200 bg-white py-10 text-center shadow-sm">
          <p className="text-sm text-slate-400">
            {isOwnProfile ? 'Aún no has publicado nada' : 'Este estudiante aún no tiene publicaciones'}
          </p>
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