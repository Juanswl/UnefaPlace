/**
 * CategoryFilter.jsx
 * Tabs horizontales estilo X (Twitter) con indicador azul inferior en la categoría activa.
 */
import { categorias } from '../lib/constants';

export default function CategoryFilter({ selected, onChange }) {
  return (
    <div
      role="tablist"
      aria-label="Categorías del feed"
      className="scrollbar-hide flex overflow-x-auto"
    >
      {categorias.map((cat) => {
        const isActive = selected === cat;
        const label = cat === 'Todos' ? 'Para ti' : cat;

        return (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(cat)}
            className="relative flex min-w-fit flex-1 shrink-0 touch-manipulation select-none items-center justify-center whitespace-nowrap px-4 py-3.5 text-[14px] transition-colors hover:bg-[#0F1419]/[0.05] dark:hover:bg-white/[0.06]"
          >
            <span
              className={
                isActive
                  ? 'font-bold text-[#0F1419] dark:text-[#E7E9EA]'
                  : 'font-medium text-[#536471] dark:text-[#71767B]'
              }
            >
              {label}
            </span>
            {isActive && (
              <span className="absolute bottom-0 left-1/2 h-[3px] w-12 -translate-x-1/2 rounded-full bg-[#1D9BF0]" />
            )}
          </button>
        );
      })}
    </div>
  );
}
