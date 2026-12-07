/**
 * Avatar.jsx
 * Componente reutilizable de avatar con fallback automático a iniciales
 * si no hay imagen o si falla su carga.
 */
import { useState, useEffect } from 'react';

function getInitials(name) {
  if (!name || typeof name !== 'string') return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function Avatar({
  src,
  name,
  sizeClass = 'h-8 w-8',
  textClass = 'text-xs',
  className = '',
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (!src || imgFailed) {
    return (
      <span
        role="img"
        aria-label={name || 'Usuario'}
        className={`inline-flex ${sizeClass} shrink-0 items-center justify-center rounded-full bg-slate-200 font-semibold text-slate-700 select-none dark:bg-zinc-800 dark:text-zinc-200 ${textClass} ${className}`}
      >
        {getInitials(name)}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={name || 'Avatar'}
      onError={() => setImgFailed(true)}
      loading="lazy"
      className={`${sizeClass} shrink-0 rounded-full bg-slate-200 object-cover dark:bg-zinc-800 ${className}`}
    />
  );
}