/**
 * AppLogo.jsx
 * Logotipo oficial de UnefaPlace.
 * Monograma minimalista "UP" sin adornos dentro de un recuadro con esquinas
 * redondeadas, borde sutil y sombra suave en relieve, adaptado a modo claro y oscuro.
 *
 * Variantes:
 * - variant="icon" (solo isotipo)
 * - variant="full" (isotipo + tipografía "UnefaPlace")
 * - theme="light" | "dark"
 */
export default function AppLogo({
  size = 36,
  variant = 'icon',
  theme = 'light',
  className = '',
}) {
  const isDark = theme === 'dark';

  const icon = (
    <span
      style={{ width: size, height: size }}
      className={`inline-flex shrink-0 items-center justify-center rounded-xl border p-1.5 shadow-sm ${
        isDark
          ? 'border-zinc-700/80 bg-zinc-900'
          : 'border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
      }`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 100 100"
        className="h-full w-full"
        fill="none"
        aria-label="UnefaPlace"
      >
        {/* Trazo "U" en azul marino UNEFA (claro) o blanco (oscuro) */}
        <path
          d="M18 22V56C18 69.25 28.75 80 42 80C48.8 80 54.9 77.15 59.3 72.6"
          className={
            isDark
              ? 'stroke-white'
              : 'stroke-[#0B2545] dark:stroke-white'
          }
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Trazo "P" entrelazado en dorado académico */}
        <path
          d="M46 78V22H67C78.05 22 87 30.95 87 42C87 53.05 78.05 62 67 62H46"
          className={
            isDark
              ? 'stroke-amber-400'
              : 'stroke-[#D97706] dark:stroke-amber-400'
          }
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );

  if (variant === 'icon') {
    return <span className={`inline-flex items-center ${className}`}>{icon}</span>;
  }

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {icon}
      <span
        className={`text-xl tracking-tight ${
          isDark ? 'text-white' : 'text-[#0B2545] dark:text-zinc-100'
        }`}
      >
        <span className="font-extrabold">Unefa</span>
        <span
          className={`font-semibold ${
            isDark ? 'text-amber-400' : 'text-amber-600 dark:text-amber-400'
          }`}
        >
          Place
        </span>
      </span>
    </span>
  );
}
