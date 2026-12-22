/**
 * usePWAInstall.js
 * Hook reutilizable para gestionar la instalación nativa de la PWA (beforeinstallprompt),
 * detección de modo standalone (ya instalada) e identificación de iOS Safari.
 */
import { useState, useEffect, useCallback, useRef } from 'react';

let sharedDeferredPrompt = null;
let sharedIsInstalled = false;
const subscribers = new Set();

function notifySubscribers() {
  subscribers.forEach((listener) => listener());
}

/** Detecta si la PWA ya se está ejecutando en modo instalado/standalone */
function detectStandalone() {
  if (typeof window === 'undefined') return false;
  const matchesStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const isIOSStandalone =
    typeof navigator !== 'undefined' && navigator.standalone === true;
  return Boolean(matchesStandalone || isIOSStandalone);
}

/** Detecta iOS Safari (iPhone/iPad/iPod) donde no existe beforeinstallprompt */
function detectIOSSafari() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOSDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIOSDevice) return false;

  return /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);
}

export default function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(() => sharedDeferredPrompt);
  const [isInstalled, setIsInstalled] = useState(
    () => sharedIsInstalled || detectStandalone()
  );
  const [isIOS] = useState(() => detectIOSSafari());
  const promptingRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const syncFromShared = () => {
      setDeferredPrompt(sharedDeferredPrompt);
      setIsInstalled(sharedIsInstalled || detectStandalone());
    };

    subscribers.add(syncFromShared);
    syncFromShared();

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      sharedDeferredPrompt = event;
      notifySubscribers();
    };

    const handleAppInstalled = () => {
      sharedDeferredPrompt = null;
      sharedIsInstalled = true;
      notifySubscribers();
    };

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;

    const handleDisplayModeChange = (event) => {
      if (event.matches) {
        sharedDeferredPrompt = null;
        sharedIsInstalled = true;
        notifySubscribers();
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    if (mediaQuery) {
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', handleDisplayModeChange);
      } else if (typeof mediaQuery.addListener === 'function') {
        mediaQuery.addListener(handleDisplayModeChange);
      }
    }

    return () => {
      subscribers.delete(syncFromShared);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);

      if (mediaQuery) {
        if (typeof mediaQuery.removeEventListener === 'function') {
          mediaQuery.removeEventListener('change', handleDisplayModeChange);
        } else if (typeof mediaQuery.removeListener === 'function') {
          mediaQuery.removeListener(handleDisplayModeChange);
        }
      }
    };
  }, []);

  const promptInstall = useCallback(async () => {
    const promptEvent = sharedDeferredPrompt;
    if (!promptEvent || promptingRef.current) {
      return { outcome: 'unavailable' };
    }

    promptingRef.current = true;
    try {
      await promptEvent.prompt();
      const choiceResult = await promptEvent.userChoice;
      sharedDeferredPrompt = null;
      if (choiceResult?.outcome === 'accepted') {
        sharedIsInstalled = true;
      }
      notifySubscribers();
      return choiceResult || { outcome: 'dismissed' };
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error al solicitar instalación PWA:', err);
      }
      return { outcome: 'error' };
    } finally {
      promptingRef.current = false;
    }
  }, []);

  return {
    isInstallable: Boolean(deferredPrompt) && !isInstalled,
    isInstalled,
    isIOS,
    promptInstall,
  };
}
