/**
 * CategoryFilter.jsx
 * Filtro horizontal deslizable por categorías con estética limpia tipo Threads.
 */
import { categorias } from '../lib/constants';

export default function CategoryFilter({ selected, onChange }) {
  return (
    <div className="scrollbar-hide flex gap-2 overflow-x-auto py-0.5">
      {categorias.map((cat) => (
        <button
          key={cat}
          onClick={() => onChange(cat)}
          className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            selected === cat
              ? 'bg-[#0B2545] text-white dark:bg-zinc-100 dark:text-zinc-900'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700/80'
          }`}
        >
          {cat}
        </button>
      ))}
    </div>
  );
}
