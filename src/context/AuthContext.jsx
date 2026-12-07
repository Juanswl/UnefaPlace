/**
 * AuthContext.jsx
 * Contexto de autenticación para UnefaPlace.
 * Mantiene la sesión sincronizada con Supabase Auth y carga
 * los datos del perfil desde la tabla `profiles`.
 */
import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import supabase from '../lib/supabaseClient';
import {
  login as loginService,
  register as registerService,
  logout as logoutService,
  getProfile,
  updateProfile as updateProfileService,
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null); // Perfil completo (profiles + email)
  const [loading, setLoading] = useState(true);
  const activeRequestRef = useRef(0);

  /**
   * Carga el perfil del usuario desde la tabla `profiles`
   * y lo fusiona con los datos base de Supabase Auth.
   */
  const loadUserProfile = useCallback(async (authUser) => {
    if (!authUser) {
      setUser(null);
      return;
    }

    const requestId = ++activeRequestRef.current;

    try {
      const profile = await getProfile(authUser.id);
      if (requestId !== activeRequestRef.current) return;

      setUser((prev) => ({
        ...(profile || {}),
        id: authUser.id,
        email: authUser.email,
        // Conserva is_admin previo si el perfil no lo incluye o viene nulo
        is_admin:
          typeof profile?.is_admin === 'boolean'
            ? profile.is_admin
            : Boolean(prev?.id === authUser.id ? prev.is_admin : false),
      }));
    } catch {
      if (requestId !== activeRequestRef.current) return;

      // Si falla la consulta a `profiles` (ej. error temporal de red o latencia del trigger),
      // conservamos el perfil previo o los datos mínimos de Auth para no sacar al usuario.
      setUser((prev) =>
        prev?.id === authUser.id
          ? { ...prev, email: authUser.email ?? prev.email }
          : {
              id: authUser.id,
              email: authUser.email,
              full_name: authUser.user_metadata?.full_name || 'Estudiante UNEFA',
              username: authUser.user_metadata?.username || `user_${authUser.id.slice(0, 6)}`,
              career: authUser.user_metadata?.career || 'Ing. de Sistemas',
              semester: authUser.user_metadata?.semester || 1,
              bio: '',
              avatar_url: null,
              is_admin: false,
            }
      );
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return;

      if (session?.user) {
        // Si solo se refrescó el token, sincronizamos el email si cambió pero no recargamos todo el perfil
        if (event === 'TOKEN_REFRESHED') {
          setUser((prev) =>
            prev?.id === session.user.id
              ? { ...prev, email: session.user.email ?? prev.email }
              : prev
          );
          if (isMounted) setLoading(false);
          return;
        }

        try {
          await loadUserProfile(session.user);
        } finally {
          if (isMounted) setLoading(false);
        }
      } else {
        activeRequestRef.current += 1;
        setUser(null);
        if (isMounted) setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [loadUserProfile]);

  /** Iniciar sesión con correo y contraseña (onAuthStateChange dispara SIGNED_IN y carga el perfil) */
  const login = async (email, password) => {
    setLoading(true);
    try {
      await loginService(email, password);
    } catch (err) {
      setLoading(false);
      throw err;
    }
  };

  /** Registrar un nuevo usuario */
  const register = async (userData) => {
    await registerService(userData);
  };

  /** Actualizar el perfil del usuario logueado y refrescar el contexto */
  const updateUserProfile = async (updates) => {
    if (!user?.id) throw new Error('No hay sesión activa');
    const updated = await updateProfileService(user.id, updates);

    setUser((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ...(updated || {}),
        // Evitamos que un objeto inesperado pise identidad, correo o rol en memoria
        id: prev.id,
        email: prev.email,
        is_admin: prev.is_admin,
      };
    });

    return updated;
  };

  /** Cerrar sesión */
  const logout = async () => {
    await logoutService();
    activeRequestRef.current += 1;
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, updateUserProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/** Hook para acceder al contexto de autenticación */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider');
  }
  return context;
}