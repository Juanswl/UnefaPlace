/**
- AppLogo.jsx
- Logotipo oficial minimalista de UnefaPlace.
- Monograma geométrico "UP" aireado dentro de un recuadro con esquinas
- redondeadas, borde sutil y sombra suave, adaptado a modo claro y oscuro.
 *
- Variantes:
- - variant="icon" (solo isotipo)
- - variant="full" (isotipo + tipografía "UnefaPlace" espaciada)
- - theme="light" | "dark"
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
      className={`inline-flex shrink-0 touch-manipulation select-none items-center justify-center rounded-xl border p-1 shadow-sm transition-colors ${
        isDark
          ? 'border-zinc-700/80 bg-zinc-900'
          : 'border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
      }`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 100 100"
        className="h-full w-full overflow-visible"
        fill="none"
        aria-label="UnefaPlace"
      >
        {/* Sombra sutil de relieve detrás del monograma */}
        <path
          d="M23 26V55C23 67 31.5 76 42 76C47 76 51.5 74 55 70.6"
          className={
            isDark
              ? 'stroke-blue-950/80'
              : 'stroke-slate-200/90 dark:stroke-blue-950/80'
          }
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Trazo "U" limpio y centrado */}
        <path
          d="M19 21V54C19 66.5 29 76.5 41.5 76.5C47.5 76.5 53 74 57 69.8"
          className={
            isDark
              ? 'stroke-white'
              : 'stroke-[#0B2545] dark:stroke-white'
          }
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Trazo "P" separado con respiro visual */}
        <path
          d="M49 76.5V21H67C77.5 21 86 29.5 86 40C86 50.5 77.5 59 67 59H49"
          className={
            isDark
              ? 'stroke-amber-400'
              : 'stroke-[#D97706] dark:stroke-amber-400'
          }
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );

  if (variant === 'icon') {
    return (
      <span className={`inline-flex shrink-0 touch-manipulation select-none items-center ${className}`}>
        {icon}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 touch-manipulation select-none items-center gap-2.5 whitespace-nowrap ${className}`}
    >
      {icon}
      <span
        className={`text-lg leading-none sm:text-xl ${
          isDark ? 'text-white' : 'text-[#0B2545] dark:text-zinc-100'
        }`}
      >
        <span className="font-extrabold tracking-[0.03em]">Unefa</span>
        <span
          className={`ml-0.5 font-semibold tracking-[0.05em] ${
            isDark ? 'text-amber-400' : 'text-amber-600 dark:text-amber-400'
          }`}
        >
          Place
        </span>
      </span>
    </span>
  );
}