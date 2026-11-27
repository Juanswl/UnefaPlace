/**
 * BottomNav.jsx
 * Barra de navegación inferior fija estilo app nativa.
 * 3 botones: Inicio (/), Crear Post (abre modal), Perfil (/profile).
 */
import { useLocation, useNavigate } from 'react-router-dom';
import { Home, PlusCircle, User } from 'lucide-react';

export default function BottomNav({ onCreatePost }) {
  const location = useLocation();
  const navigate = useNavigate();

  // Determinar la pestaña activa
  const isActive = (path) => location.pathname === path;

  const navItems = [
    {
      label: 'Inicio',
      icon: Home,
      path: '/',
      onClick: () => navigate('/'),
    },
    {
      label: 'Publicar',
      icon: PlusCircle,
      path: null,
      onClick: onCreatePost,
      isCreate: true,
    },
    {
      label: 'Perfil',
      icon: User,
      path: '/profile',
      onClick: () => navigate('/profile'),
    },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200 bg-white lg:hidden">
      <div className="mx-auto flex h-16 max-w-lg items-center justify-around">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.path && isActive(item.path);

          return (
            <button
              key={item.label}
              onClick={item.onClick}
              className={`flex flex-col items-center gap-0.5 px-4 py-1 transition-colors ${
                item.isCreate
                  ? 'text-amber-500 hover:text-amber-600'
                  : active
                    ? 'text-blue-900'
                    : 'text-slate-400 hover:text-slate-600'
              }`}
              aria-label={item.label}
            >
              <Icon size={item.isCreate ? 28 : 22} strokeWidth={active || item.isCreate ? 2.5 : 1.8} />
              <span className={`text-[10px] font-medium ${active ? 'text-blue-900' : ''}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
