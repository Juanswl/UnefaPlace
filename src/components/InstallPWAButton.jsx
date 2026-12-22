/**
 * InstallPWAButton.jsx
 * Botón/banner discreto y reutilizable para instalar UnefaPlace como PWA.
 * Soporta prompt nativo (Android/Chrome/Edge/Brave) e instrucciones compactas
 * de 2 pasos para iOS Safari, con estilos planos para modo claro y oscuro.
 */
import { useState, useEffect } from 'react';
import { Download, Smartphone, Share, PlusSquare, X } from 'lucide-react';
import usePWAInstall from '../hooks/usePWAInstall';

const DISMISS_STORAGE_KEY = 'unefaplace_install_banner_dismissed';

function isBannerDismissed() {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(DISMISS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export default function InstallPWAButton({ variant = 'banner', className = '' }) {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [dismissed, setDismissed] = useState(() =>
    variant === 'banner' ? isBannerDismissed() : false
  );
  const [installing, setInstalling] = useState(false);
  const [showIOSModal, setShowIOSModal] = useState(false);

  // Cerrar el modal de instrucciones de iOS con Escape
  useEffect(() => {
    if (!showIOSModal) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowIOSModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showIOSModal]);

  if (isInstalled) return null;
  if (!isInstallable && !isIOS) return null;
  if (variant === 'banner' && dismissed) return null;

  const handleDismissBanner = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, 'true');
    } catch {
      // Ignorar errores de almacenamiento (modo privado / cuota)
    }
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      if (installing) return;
      setInstalling(true);
      try {
        await promptInstall();
      } finally {
        setInstalling(false);
      }
      return;
    }

    if (isIOS) {
      setShowIOSModal(true);
    }
  };

  const iosInstructionsModal = showIOSModal && (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ios-pwa-install-title"
      onClick={() => setShowIOSModal(false)}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm animate-micro-fade-up rounded-2xl border border-slate-200/90 bg-white p-5 text-slate-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#0B2545] dark:bg-blue-950/60 dark:text-blue-400">
              <Smartphone size={18} />
            </span>
            <div>
              <h3
                id="ios-pwa-install-title"
                className="text-sm font-bold text-slate-900 dark:text-zinc-100"
              >
                Instalar UnefaPlace en iOS
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Agrégala a tu pantalla de inicio en 2 pasos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowIOSModal(false)}
            className="touch-manipulation select-none rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            aria-label="Cerrar instrucciones"
          >
            <X size={16} />
          </button>
        </div>

        <ol className="mt-4 space-y-2.5 text-xs text-slate-700 dark:text-zinc-300">
          <li className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0B2545] text-[11px] font-bold text-white dark:bg-blue-600">
              1
            </span>
            <span className="flex items-center gap-1.5">
              Toca el botón <strong className="font-semibold">Compartir</strong>
              <Share size={14} className="inline shrink-0 text-[#0B2545] dark:text-blue-400" />
              en Safari.
            </span>
          </li>
          <li className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0B2545] text-[11px] font-bold text-white dark:bg-blue-600">
              2
            </span>
            <span className="flex items-center gap-1.5">
              Elige <strong className="font-semibold">Agregar a pantalla de inicio</strong>
              <PlusSquare size={14} className="inline shrink-0 text-[#0B2545] dark:text-blue-400" />.
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={() => setShowIOSModal(false)}
          className="mt-4 w-full touch-manipulation select-none rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-white transition-all duration-150 active:scale-[0.98] hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          Entendido
        </button>
      </div>
    </div>
  );

  if (variant === 'sidebar') {
    return (
      <>
        <button
          type="button"
          onClick={handleInstallClick}
          disabled={installing}
          className={`flex w-full touch-manipulation select-none items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-left text-[15px] font-semibold text-slate-600 transition-all duration-150 active:scale-[0.98] hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100 ${className}`}
        >
          <Download size={20} strokeWidth={1.9} />
          <span>{installing ? 'Instalando...' : 'Instalar app'}</span>
        </button>
        {iosInstructionsModal}
      </>
    );
  }

  if (variant === 'profile') {
    return (
      <>
        <button
          type="button"
          onClick={handleInstallClick}
          disabled={installing}
          className={`inline-flex touch-manipulation select-none items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-[#0B2545] transition-all duration-150 active:scale-95 hover:bg-slate-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-blue-400 dark:hover:bg-zinc-800 ${className}`}
        >
          <Download size={14} />
          <span>{installing ? 'Instalando...' : 'Instalar app'}</span>
        </button>
        {iosInstructionsModal}
      </>
    );
  }

  // Variante por defecto: 'banner' (discreto y descartable para la parte superior de Home)
  return (
    <>
      <div
        className={`flex animate-micro-fade-up items-center justify-between gap-2.5 border-b border-slate-200/80 bg-slate-50/90 px-4 py-2.5 dark:border-zinc-800/80 dark:bg-zinc-900/70 sm:px-5 ${className}`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#0B2545] dark:bg-blue-950/60 dark:text-blue-400">
            <Smartphone size={16} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-zinc-100">
              Instala UnefaPlace
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
              Ábrela más rápido desde tu pantalla de inicio
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={handleInstallClick}
            disabled={installing}
            className="inline-flex touch-manipulation select-none items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0B2545] px-3 py-1.5 text-xs font-semibold text-white transition-all duration-150 active:scale-95 hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Download size={13} />
            <span>{installing ? 'Instalando...' : 'Instalar app'}</span>
          </button>
          <button
            type="button"
            onClick={handleDismissBanner}
            className="touch-manipulation select-none rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            aria-label="Cerrar aviso de instalación"
            title="Cerrar"
          >
            <X size={15} />
          </button>
        </div>
      </div>
      {iosInstructionsModal}
    </>
  );
}
