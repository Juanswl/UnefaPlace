/**
 * fileOptimizer.js
 * Utilidades del navegador para compresión de imágenes con <canvas>
 * y helpers para detección/formato de documentos PDF.
 */

const MAX_DIMENSION = 1280;
const JPEG_QUALITY = 0.8;

/**
 * Comprime y redimensiona una imagen proporcionalmente usando <canvas>.
 * - Ancho o alto máximo: 1280px (conserva tamaño si es menor).
 * - Formato de salida: image/jpeg con calidad 0.8.
 * - Si no es una imagen rasterizable (ej. SVG/GIF), devuelve el archivo original.
 * @param {File} file
 * @returns {Promise<File>}
 */
export function compressImage(file) {
  if (!file || !file.type.startsWith('image/')) {
    return Promise.resolve(file);
  }
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return Promise.resolve(file);
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;
      if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
        if (width >= height) {
          height = Math.round((height * MAX_DIMENSION) / width);
          width = MAX_DIMENSION;
        } else {
          width = Math.round((width * MAX_DIMENSION) / height);
          height = MAX_DIMENSION;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^/.]+$/, '') || 'imagen';
          const compressedFile = new File([blob], `${baseName}.jpg`, {
            type: 'image/jpeg',
            lastModified: Date.now(),
          });
          resolve(compressedFile);
        },
        'image/jpeg',
        JPEG_QUALITY
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

/**
 * Formatea bytes a una cadena legible (KB o MB).
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

/**
 * Detecta si una URL corresponde a un archivo PDF.
 * @param {string|null|undefined} url
 * @returns {boolean}
 */
export function isPdfUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const lower = url.toLowerCase();
  return lower.endsWith('.pdf') || lower.includes('.pdf?');
}

/**
 * Extrae un nombre de archivo limpio y legible desde la URL pública de un PDF.
 * Remueve el prefijo `${timestamp}_` si existe.
 * @param {string} url
 * @returns {string}
 */
export function extractPdfName(url) {
  try {
    const cleanPath = url.split('?')[0];
    const rawSegment = cleanPath.split('/').pop() || 'documento.pdf';
    const decoded = decodeURIComponent(rawSegment);
    return decoded.replace(/^\d+_/, '');
  } catch {
    return 'documento.pdf';
  }
}
