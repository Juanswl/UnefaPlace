/**
 * AuthContext.jsx
 * Contexto de autenticación para UnefaPlace.
 * Mantiene la sesión sincronizada con Supabase Auth y carga
 * los datos del perfil desde la tabla `profiles`.
 */
import { createContext, useContext, useState, useEffect } from 'react';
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

  /**
   * Carga el perfil del usuario desde la tabla `profiles`
   * y lo fusiona con el email del auth user.
   */
  async function loadUserProfile(authUser) {
    if (!authUser) {
      setUser(null);
      return;
    }
    try {
      const profile = await getProfile(authUser.id);
      setUser({ ...profile, email: authUser.email });
    } catch (err) {
      console.error('Error cargando perfil:', err);
      setUser(null);
    }
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        loadUserProfile(session.user).then(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        loadUserProfile(session.user).then(() => setLoading(false));
      } else {
        setUser(null);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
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
