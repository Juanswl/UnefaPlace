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
        className="w-full max-w-sm animate-micro-fade-up rounded-2xl border border-[#EFF3F4] bg-white p-5 text-[#0F1419] dark:border-[#2F3336] dark:bg-black dark:text-[#E7E9EA]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1D9BF0]/10 text-[#1D9BF0]">
              <Smartphone size={18} />
            </span>
            <div>
              <h3
                id="ios-pwa-install-title"
                className="text-sm font-bold text-[#0F1419] dark:text-[#E7E9EA]"
              >
                Instalar UnefaPlace en iOS
              </h3>
              <p className="text-xs text-[#536471] dark:text-[#71767B]">
                Agrégala a tu pantalla de inicio en 2 pasos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowIOSModal(false)}
            className="touch-manipulation select-none rounded-full p-1.5 text-[#536471] transition-colors hover:bg-[#0F1419]/[0.08] hover:text-[#0F1419] dark:text-[#71767B] dark:hover:bg-[#E7E9EA]/[0.1] dark:hover:text-[#E7E9EA]"
            aria-label="Cerrar instrucciones"
          >
            <X size={16} />
          </button>
        </div>

        <ol className="mt-4 space-y-2.5 text-xs text-[#0F1419] dark:text-[#E7E9EA]">
          <li className="flex items-center gap-2.5 rounded-xl border border-[#EFF3F4] bg-[#F7F9F9] px-3 py-2.5 dark:border-[#2F3336] dark:bg-[#16181C]">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1D9BF0] text-[11px] font-bold text-white">
              1
            </span>
            <span className="flex items-center gap-1.5">
              Toca el botón <strong className="font-semibold">Compartir</strong>
              <Share size={14} className="inline shrink-0 text-[#1D9BF0]" />
              en Safari.
            </span>
          </li>
          <li className="flex items-center gap-2.5 rounded-xl border border-[#EFF3F4] bg-[#F7F9F9] px-3 py-2.5 dark:border-[#2F3336] dark:bg-[#16181C]">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1D9BF0] text-[11px] font-bold text-white">
              2
            </span>
            <span className="flex items-center gap-1.5">
              Elige <strong className="font-semibold">Agregar a pantalla de inicio</strong>
              <PlusSquare size={14} className="inline shrink-0 text-[#1D9BF0]" />.
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={() => setShowIOSModal(false)}
          className="mt-4 w-full touch-manipulation select-none rounded-full bg-[#1D9BF0] px-4 py-2 text-xs font-bold text-white transition-all duration-150 active:scale-[0.98] hover:bg-[#1A8CD8]"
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
          className={`inline-flex w-fit max-w-full touch-manipulation select-none items-center gap-4 rounded-full px-4 py-3 text-left text-[18px] leading-none font-normal text-[#0F1419] transition-colors duration-150 active:scale-[0.98] hover:bg-[#0F1419]/[0.08] disabled:opacity-50 dark:text-[#E7E9EA] dark:hover:bg-[#E7E9EA]/[0.1] ${className}`}
        >
          <Download size={23} strokeWidth={1.8} />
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
          className={`inline-flex touch-manipulation select-none items-center gap-1.5 rounded-full border border-[#CFD9DE] bg-transparent px-3.5 py-1.5 text-xs font-bold text-[#0F1419] transition-colors duration-150 active:scale-95 hover:bg-[#0F1419]/[0.08] disabled:opacity-50 dark:border-[#536471] dark:text-[#E7E9EA] dark:hover:bg-[#E7E9EA]/[0.1] ${className}`}
        >
          <Download size={14} className="text-[#1D9BF0]" />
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
        className={`flex animate-micro-fade-up items-center justify-between gap-2.5 border-b border-[#EFF3F4] bg-[#F7F9F9] px-4 py-2.5 dark:border-[#2F3336] dark:bg-[#16181C]/70 sm:px-5 ${className}`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1D9BF0]/10 text-[#1D9BF0]">
            <Smartphone size={16} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#0F1419] dark:text-[#E7E9EA]">
              Instala UnefaPlace
            </p>
            <p className="truncate text-[11px] text-[#536471] dark:text-[#71767B]">
              Ábrela más rápido desde tu pantalla de inicio
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={handleInstallClick}
            disabled={installing}
            className="inline-flex touch-manipulation select-none items-center gap-1.5 whitespace-nowrap rounded-full bg-[#1D9BF0] px-3.5 py-1.5 text-xs font-bold text-white transition-all duration-150 active:scale-95 hover:bg-[#1A8CD8] disabled:opacity-50"
          >
            <Download size={13} />
            <span>{installing ? 'Instalando...' : 'Instalar app'}</span>
          </button>
          <button
            type="button"
            onClick={handleDismissBanner}
            className="touch-manipulation select-none rounded-full p-1.5 text-[#536471] transition-colors hover:bg-[#0F1419]/[0.08] hover:text-[#0F1419] dark:text-[#71767B] dark:hover:bg-[#E7E9EA]/[0.1] dark:hover:text-[#E7E9EA]"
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
