/**
 * constants.js
 * Constantes de la aplicación: categorías, colores de badges y utilidades.
 */

// ─── Categorías disponibles ────────────────────────────────────
export const categorias = ['Todos', 'Apuntes', 'Avisos', 'Mercado', 'Dudas'];

// ─── Clases Tailwind por categoría ─────────────────────────────
export const categoriaBadge = {
  Apuntes: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300',
  Avisos: 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300',
  Mercado: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  Dudas: 'bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300',
};

// ─── Opciones de carrera para formularios ──────────────────────
export const carreras = [
  'Ing. de Sistemas',
  'Ing. Civil',
  'Ing. Mecánica',
  'Ing. Eléctrica',
  'Ing. Petroquímica',
  'Administración',
  'Contaduría',
  'Enfermería',
  'Educación Integral',
];

// ─── Opciones de semestre (valor entero + etiqueta) ────────────
export const semestres = [
  { value: 1, label: '1er Semestre' },
  { value: 2, label: '2do Semestre' },
  { value: 3, label: '3er Semestre' },
  { value: 4, label: '4to Semestre' },
  { value: 5, label: '5to Semestre' },
  { value: 6, label: '6to Semestre' },
  { value: 7, label: '7mo Semestre' },
  { value: 8, label: '8vo Semestre' },
  { value: 9, label: '9no Semestre' },
  { value: 10, label: '10mo Semestre' },
];

// ─── Turnos disponibles ────────────────────────────────────────
export const turnos = ['Diurno', 'Nocturno'];

/**
 * Convierte un número de teléfono venezolano a URL de WhatsApp (https://wa.me/...).
 * Limpia espacios/guiones y convierte 04... a 584... automáticamente.
 * Retorna null si el número está vacío o es demasiado corto.
 */
export function formatWhatsAppUrl(phone) {
  if (!phone || typeof phone !== 'string') return null;
  let digits = phone.replace(/\D/g, '');
  if (!digits || digits.length < 10) return null;

  if (digits.startsWith('0058')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('04')) {
    digits = '58' + digits.slice(1);
  } else if (digits.startsWith('4') && digits.length === 10) {
    digits = '58' + digits;
  }

  return `https://wa.me/${digits}`;
}

/**
 * Formatea un número de semestre a su etiqueta corta.
 * Ej: 5 → "5to Sem"
 */
export function formatSemester(semester) {
  const labels = {
    1: '1er Sem',
    2: '2do Sem',
    3: '3er Sem',
    4: '4to Sem',
    5: '5to Sem',
    6: '6to Sem',
    7: '7mo Sem',
    8: '8vo Sem',
    9: '9no Sem',
    10: '10mo Sem',
  };
  return labels[semester] || `${semester}° Sem`;
}

/**
 * Formatea una fecha ISO a tiempo relativo amigable.
 * Ej: "Ahora", "Hace 10m", "Hace 3h", "Hace 2d", "27 nov"
 */
export function formatRelativeTime(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Ahora';
  if (diffMins < 60) return `Hace ${diffMins}m`;
  if (diffHours < 24) return `Hace ${diffHours}h`;
  if (diffDays < 7) return `Hace ${diffDays}d`;
  return date.toLocaleDateString('es-VE', { day: 'numeric', month: 'short' });
}
