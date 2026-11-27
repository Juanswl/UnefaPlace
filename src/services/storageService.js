/**
 * storageService.js
 * Servicio para subir imágenes (con compresión automática) y PDFs
 * a los buckets de Supabase Storage (`post-images` y `avatars`).
 */
import supabase from '../lib/supabaseClient';
import { compressImage } from '../utils/fileOptimizer';

const MAX_PDF_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_AVATAR_SIZE = 5 * 1024 * 1024; // 5MB

/**
 * Sanitiza el nombre base de un archivo para usar en rutas de Storage.
 */
function sanitizeFileName(name) {
  return name
    .replace(/\.[^/.]+$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'archivo';
}

/**
 * Valida que el archivo sea una imagen válida y no supere 5MB (para avatares).
 * @param {File} file
 */
export function validateImageFile(file) {
  if (!file) throw new Error('No se seleccionó ningún archivo');
  if (!file.type.startsWith('image/')) {
    throw new Error('El archivo debe ser una imagen válida');
  }
  if (file.size > MAX_AVATAR_SIZE) {
    throw new Error('La imagen no puede superar los 5 MB');
  }
}

/**
 * Valida archivos adjuntos para publicaciones (imagen o PDF).
 * Para PDFs exige un máximo de 5 MB.
 * @param {File} file
 */
export function validatePostAttachment(file) {
  if (!file) throw new Error('No se seleccionó ningún archivo');
  const isImage = file.type.startsWith('image/');
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (!isImage && !isPdf) {
    throw new Error('Solo se permiten imágenes o documentos PDF');
  }
  if (isPdf && file.size > MAX_PDF_SIZE) {
    throw new Error('El documento PDF no puede superar los 5 MB');
  }
}

/**
 * Sube un archivo adjunto de publicación (imagen comprimida o PDF) al bucket `post-images`.
 * Conserva el nombre sanitizado en PDFs para que la URL termine en `.pdf`.
 * @param {File} file
 * @param {string} userId
 * @returns {Promise<string>} publicUrl
 */
export async function uploadPostAttachment(file, userId) {
  validatePostAttachment(file);

  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  let fileToUpload = file;
  let filePath;

  if (isPdf) {
    const cleanName = sanitizeFileName(file.name);
    filePath = `${userId}/${Date.now()}_${cleanName}.pdf`;
  } else {
    fileToUpload = await compressImage(file);
    const ext = fileToUpload.name.split('.').pop()?.toLowerCase() || 'jpg';
    const uniqueId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    filePath = `${userId}/${Date.now()}-${uniqueId}.${ext}`;
  }

  const { error: uploadError } = await supabase.storage
    .from('post-images')
    .upload(filePath, fileToUpload, {
      cacheControl: '3600',
      contentType: fileToUpload.type || (isPdf ? 'application/pdf' : 'image/jpeg'),
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from('post-images').getPublicUrl(filePath);
  return data.publicUrl;
}

/** Alias compatible para subir imágenes de publicaciones. */
export function uploadPostImage(file, userId) {
  return uploadPostAttachment(file, userId);
}

/**
 * Sube un avatar de perfil (comprimido) al bucket `avatars`.
 * @param {File} file
 * @param {string} userId
 * @returns {Promise<string>} publicUrl
 */
export async function uploadAvatar(file, userId) {
  validateImageFile(file);
  const compressed = await compressImage(file);

  const ext = compressed.name.split('.').pop()?.toLowerCase() || 'jpg';
  const uniqueId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const filePath = `${userId}/${Date.now()}-${uniqueId}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(filePath, compressed, {
      cacheControl: '3600',
      contentType: compressed.type || 'image/jpeg',
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
  return data.publicUrl;
}
