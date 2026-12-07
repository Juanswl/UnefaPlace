/**
 * AuthContext.jsx
 * Contexto de autenticación para UnefaPlace.
 * Mantiene la sesión sincronizada con Supabase Auth y carga
 * los datos del perfil desde la tabla `profiles`.
 */
import { createContext, useContext, useState, useEffect, useRef } from 'react';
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
  async function loadUserProfile(authUser) {
    if (!authUser) {
      setUser(null);
      return;
    }

    const requestId = ++activeRequestRef.current;

    try {
      const profile = await getProfile(authUser.id);
      if (requestId !== activeRequestRef.current) return;

      setUser({
        ...profile,
        id: authUser.id,
        email: authUser.email,
      });
    } catch {
      if (requestId !== activeRequestRef.current) return;

      // Si falla la consulta a `profiles` (ej. error temporal de red),
      // conservamos los datos mínimos de Auth para no tumbar la sesión activa.
      setUser((prev) =>
        prev?.id === authUser.id
          ? prev
          : {
              id: authUser.id,
              email: authUser.email,
              full_name: authUser.user_metadata?.full_name || 'Estudiante UNEFA',
              username: authUser.user_metadata?.username || `user_${authUser.id.slice(0, 6)}`,
              career: authUser.user_metadata?.career || 'Ing. de Sistemas',
              semester: authUser.user_metadata?.semester || 1,
              avatar_url: null,
              is_admin: false,
            }
      );
    }
  }

  useEffect(() => {
    let isMounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return;

      if (session?.user) {
        // Evitamos recargar el perfil innecesariamente cuando solo se refresca el token
        if (event === 'TOKEN_REFRESHED') return;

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
  }, []);

  /** Iniciar sesión con correo y contraseña */
  const login = async (email, password) => {
    const data = await loginService(email, password);
    await loadUserProfile(data.user);
  };

  /** Registrar un nuevo usuario */
  const register = async (userData) => {
    await registerService(userData);
  };

  /** Actualizar el perfil del usuario logueado y refrescar el contexto */
  const updateUserProfile = async (updates) => {
    if (!user) throw new Error('No hay sesión activa');
    const updated = await updateProfileService(user.id, updates);
    setUser((prev) => ({ ...prev, ...updated }));
    return updated;
  };

  /** Cerrar sesión */
  const logout = async () => {
    await logoutService();
    activeRequestRef.current += 1;
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUserProfile }}>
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