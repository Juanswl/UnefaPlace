/**
 * authService.js
 * Servicio de autenticación y perfiles con Supabase.
 * Maneja login, registro, logout, consulta, actualización y búsqueda de perfiles.
 */
import supabase from '../lib/supabaseClient';

/**
 * Iniciar sesión con correo y contraseña.
 * @param {string} email
 * @param {string} password
 * @returns {Promise<object>} datos de la sesión ({ user, session })
 */
export async function login(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  return data;
}

/**
 * Registrar un nuevo usuario.
 * Pasa los datos de perfil (full_name, username, career, semester) en
 * options.data para que el trigger de la BD cree la fila en `profiles`.
 * @param {object} param0 - { nombre, username, correo, password, carrera, semestre }
 * @returns {Promise<object>} datos de la sesión
 */
export async function register({ nombre, username, correo, password, carrera, semestre }) {
  const { data, error } = await supabase.auth.signUp({
    email: correo,
    password,
    options: {
      data: {
        full_name: nombre,
        username,
        career: carrera,
        semester: parseInt(semestre, 10),
      },
    },
  });
  if (error) throw error;
  return data;
}

/**
 * Cerrar sesión.
 */
export async function logout() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

/**
 * Cargar el perfil de un usuario por su UUID desde la tabla `profiles`.
 * @param {string} userId
 * @returns {Promise<object>} datos del perfil
 */
export async function getProfile(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();
  if (error) throw error;
  return data;
}

/**
 * Cargar el perfil público de un usuario por su username.
 * @param {string} username
 * @returns {Promise<object|null>}
 */
export async function getProfileByUsername(username) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('username', username)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Actualizar el perfil del usuario en `profiles`.
 * @param {string} userId
 * @param {{ full_name?: string, career?: string, semester?: number, bio?: string, avatar_url?: string }} updates
 * @returns {Promise<object>} perfil actualizado
 */
export async function updateProfile(userId, updates) {
  const payload = {
    ...updates,
    ...(updates.semester !== undefined ? { semester: parseInt(updates.semester, 10) } : {}),
  };

  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

/**
 * Buscar estudiantes por nombre, username o carrera.
 * @param {string} query
 * @returns {Promise<Array>}
 */
export async function searchProfiles(query) {
  const term = query.trim().replace(/^@/, '');
  if (!term) return [];

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, username, career, semester, avatar_url, bio')
    .or(`full_name.ilike.%${term}%,username.ilike.%${term}%,career.ilike.%${term}%`)
    .limit(10);

  if (error) throw error;
  return data || [];
}

/**
 * Obtener estudiantes recientes para el panel lateral derecho.
 * @param {number} [limit=5]
 * @returns {Promise<Array>}
 */
export async function getRecentProfiles(limit = 5) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, username, career, semester, avatar_url')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}
