/**
- App.jsx
- Componente raíz de la aplicación.
- Gestiona el layout responsive (Mobile-First en móvil y 3 columnas en escritorio),
- rutas y estado compartido de filtros/búsqueda/creación.
 */
import { useState, useRef, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import BottomNav from './components/BottomNav';
import Sidebar from './components/Sidebar';
import RightPanel from './components/RightPanel';
import CreatePostModal from './components/CreatePostModal';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import Profile from './pages/Profile';
import PostDetail from './pages/PostDetail';
import Notifications from './pages/Notifications';
import Messages from './pages/Messages';
import ChatView from './pages/ChatView';

/** Wrapper de layout responsive para páginas autenticadas */
function AuthLayout({
  children,
  onCreatePost,
  onExplore,
  searchInput,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
}) {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-[#0A0A0A] dark:text-zinc-100 lg:bg-slate-50/50 dark:lg:bg-[#0A0A0A]">
      {/* Encabezado móvil */}
      <Navbar />

      {/* Contenedor principal: móvil columna única, escritorio 3 columnas */}
      <div className="mx-auto flex min-h-screen max-w-7xl justify-center">
        <Sidebar onCreatePost={onCreatePost} onExplore={onExplore} />

        <main className="mx-auto w-full max-w-lg bg-white pb-20 pt-[4.5rem] dark:bg-[#101010] lg:mx-0 lg:max-w-2xl lg:flex-1 lg:border-x lg:border-slate-200/80 lg:py-0 dark:lg:border-zinc-800/80">
          <div key={location.pathname} className="animate-micro-fade">
            {children}
          </div>
        </main>

        <RightPanel
          searchInput={searchInput}
          onSearchChange={onSearchChange}
          selectedCategory={selectedCategory}
          onCategoryChange={onCategoryChange}
        />
      </div>

      {/* Navegación inferior móvil */}
      <BottomNav onCreatePost={onCreatePost} />
    </div>
  );
}

/** Ruta protegida: redirige a /login si no hay sesión */
function ProtectedRoute({ children, ...layoutProps }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-white dark:bg-[#0A0A0A]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-900 border-t-transparent dark:border-blue-500 dark:border-t-transparent" />
        <span className="animate-pulse text-xs font-medium tracking-wide text-slate-500 dark:text-zinc-400">
          UnefaPlace
        </span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <AuthLayout {...layoutProps}>{children}</AuthLayout>;
}

/** Ruta pública: redirige a / si ya hay sesión */
function PublicRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) return null;
  if (user) return <Navigate to="/" replace />;

  return children;
}

export default function App() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [showModal, setShowModal] = useState(false);
  const [newPost, setNewPost] = useState(null);
  const [category, setCategory] = useState('Todos');
  const [searchInput, setSearchInput] = useState('');

  const searchInputRef = useRef(null);
  const exploreTimeoutRef = useRef(null);

  // Limpiar estado sensible/temporal al cerrar sesión
  useEffect(() => {
    if (!user) {
      setShowModal(false);
      setNewPost(null);
      setCategory('Todos');
      setSearchInput('');
    }
  }, [user]);

  // Limpiar timeout pendiente si el componente se desmonta
  useEffect(() => {
    return () => {
      if (exploreTimeoutRef.current) {
        clearTimeout(exploreTimeoutRef.current);
      }
    };
  }, []);

  const openModal = () => {
    if (!user) return;
    setShowModal(true);
  };

  const closeModal = () => setShowModal(false);

  /** Callback cuando se crea un nuevo post */
  const handlePostCreated = (post) => {
    setNewPost(post);
  };

  /** Al pulsar Explorar en el sidebar, vamos al inicio, reseteamos filtro y enfocamos el buscador */
  const handleExplore = () => {
    setCategory('Todos');
    if (location.pathname !== '/') {
      navigate('/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (exploreTimeoutRef.current) {
      clearTimeout(exploreTimeoutRef.current);
    }
    exploreTimeoutRef.current = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 120);
  };

  const layoutProps = {
    onCreatePost: openModal,
    onExplore: handleExplore,
    searchInput,
    onSearchChange: setSearchInput,
    selectedCategory: category,
    onCategoryChange: setCategory,
  };

  return (
    <>
      <Routes>
        {/* Rutas públicas */}
        <Route
          path="/login"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />
        <Route
          path="/register"
          element={
            <PublicRoute>
              <Register />
            </PublicRoute>
          }
        />

        {/* Rutas protegidas */}
        <Route
          path="/"
          element={
            <ProtectedRoute {...layoutProps}>
              <Home
                newPost={newPost}
                onNewPostConsumed={() => setNewPost(null)}
                category={category}
                onCategoryChange={setCategory}
                searchInput={searchInput}
                onSearchChange={setSearchInput}
                searchInputRef={searchInputRef}
                onPostCreated={handlePostCreated}
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute {...layoutProps}>
              <Profile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile/:username"
          element={
            <ProtectedRoute {...layoutProps}>
              <Profile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/post/:id"
          element={
            <ProtectedRoute {...layoutProps}>
              <PostDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute {...layoutProps}>
              <Notifications />
            </ProtectedRoute>
          }
        />
        <Route
          path="/messages"
          element={
            <ProtectedRoute {...layoutProps}>
              <Messages />
            </ProtectedRoute>
          }
        />
        <Route
          path="/messages/:conversationId"
          element={
            <ProtectedRoute {...layoutProps}>
              <ChatView />
            </ProtectedRoute>
          }
        />

        {/* Ruta catch-all */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {/* Modal de creación de post (solo disponible con sesión activa) */}
      {user && (
        <CreatePostModal
          isOpen={showModal}
          onClose={closeModal}
          onPostCreated={handlePostCreated}
        />
      )}
    </>
  );
}