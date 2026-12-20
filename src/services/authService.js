/**
 * authService.js
 * Servicio de autenticación y perfiles con Supabase.
 * Maneja login, registro, logout, consulta, actualización y búsqueda de perfiles.
 */
import supabase from '../lib/supabaseClient';

export const PUBLIC_PROFILE_FIELDS = 'id, full_name, username, career, semester, avatar_url, bio';
const ALLOWED_PROFILE_UPDATES = ['full_name', 'career', 'semester', 'bio', 'avatar_url'];

/**
 * Iniciar sesión con correo y contraseña.
 * @param {string} email
 * @param {string} password
 * @returns {Promise<object>} datos de la sesión ({ user, session })
 */
export async function login(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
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
  const cleanEmail = correo.trim().toLowerCase();
  const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const cleanName = nombre.trim();
  const cleanCareer = carrera.trim();

  if (!cleanUsername || cleanUsername.length < 3) {
    throw new Error('El nombre de usuario debe tener al menos 3 caracteres válidos (letras, números o _).');
  }

  const parsedSemester = parseInt(semestre, 10);
  const validSemester = Number.isInteger(parsedSemester) && parsedSemester >= 1 && parsedSemester <= 10
    ? parsedSemester
    : 1;

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: {
        full_name: cleanName,
        username: cleanUsername,
        career: cleanCareer,
        semester: validSemester,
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
  const cleanUsername = username.trim().toLowerCase();
  if (!cleanUsername) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select(PUBLIC_PROFILE_FIELDS)
    .eq('username', cleanUsername)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Actualizar el perfil del usuario en `profiles` filtrando solo campos permitidos.
 * @param {string} userId
 * @param {{ full_name?: string, career?: string, semester?: number, bio?: string, avatar_url?: string }} updates
 * @returns {Promise<object>} perfil actualizado
 */
export async function updateProfile(userId, updates) {
  const payload = {};

  for (const key of ALLOWED_PROFILE_UPDATES) {
    if (updates[key] !== undefined) {
      payload[key] = updates[key];
    }
  }

  if (payload.semester !== undefined) {
    const parsed = parseInt(payload.semester, 10);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10) {
      throw new Error('El semestre debe ser un número entre 1 y 10.');
    }
    payload.semester = parsed;
  }

  if (typeof payload.full_name === 'string') {
    payload.full_name = payload.full_name.trim();
  }

  if (typeof payload.bio === 'string') {
    payload.bio = payload.bio.trim();
  }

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
  // Eliminamos caracteres especiales de PostgREST (, . ( ) % _ \) para evitar ruptura de filtro
  const term = query
    .trim()
    .replace(/^@/, '')
    .replace(/[,().%\\_]/g, '');

  if (!term) return [];

  const { data, error } = await supabase
    .from('profiles')
    .select(PUBLIC_PROFILE_FIELDS)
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