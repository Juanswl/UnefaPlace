/**
 * CategoryFilter.jsx
 * Filtro horizontal deslizable por categorías.
 * Permite filtrar el feed por: Todos, Apuntes, Avisos, Mercado, Dudas.
 */
import { categorias } from '../lib/constants';

export default function CategoryFilter({ selected, onChange }) {
  return (
    <div className="scrollbar-hide flex gap-2 overflow-x-auto pb-1">
      {categorias.map((cat) => (
        <button
          key={cat}
          onClick={() => onChange(cat)}
          className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            selected === cat
              ? 'bg-blue-900 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          {cat}
        </button>
      ))}
    </div>
  );
}
