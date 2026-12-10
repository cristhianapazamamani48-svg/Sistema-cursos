import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              logo_alignment?: 'left' | 'center';
              width?: number | string;
              locale?: string;
            },
          ) => void;
        };
      };
    };
  }
}

interface GoogleAuthButtonProps {
  onCredential: (idToken: string) => Promise<void> | void;
  disabled?: boolean;
  theme?: 'outline' | 'filled_black';
}

const GIS_SCRIPT_ID = 'google-identity-services-script';
const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

/**
 * Botón oficial "Continuar con Google" mediante Google Identity Services (GIS).
 * Lee el Client ID exclusivamente desde VITE_GOOGLE_CLIENT_ID en .env.
 */
export default function GoogleAuthButton({
  onCredential,
  disabled = false,
  theme = 'outline',
}: GoogleAuthButtonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
  const [scriptReady, setScriptReady] = useState<boolean>(() =>
    Boolean(typeof window !== 'undefined' && window.google?.accounts?.id),
  );
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  // Cargar el script oficial de Google Identity Services si aún no está presente
  useEffect(() => {
    if (!clientId) return;

    if (window.google?.accounts?.id) {
      setScriptReady(true);
      return;
    }

    let script = document.getElementById(GIS_SCRIPT_ID) as HTMLScriptElement | null;
    const handleLoad = () => {
      if (window.google?.accounts?.id) {
        setScriptReady(true);
      }
    };

    if (!script) {
      script = document.createElement('script');
      script.id = GIS_SCRIPT_ID;
      script.src = GIS_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.addEventListener('load', handleLoad);
      document.head.appendChild(script);
    } else {
      script.addEventListener('load', handleLoad);
    }

    // Polling breve de respaldo por si el script ya cargó desde index.html
    const interval = window.setInterval(() => {
      if (window.google?.accounts?.id) {
        setScriptReady(true);
        window.clearInterval(interval);
      }
    }, 200);

    return () => {
      script?.removeEventListener('load', handleLoad);
      window.clearInterval(interval);
    };
  }, [clientId]);

  // Inicializar y renderizar el botón oficial de Google cuando GIS esté listo
  useEffect(() => {
    if (!clientId || !scriptReady || !containerRef.current || !window.google?.accounts?.id) {
      return;
    }

    const el = containerRef.current;
    el.innerHTML = '';

    const containerWidth = Math.min(Math.max(el.offsetWidth || 320, 240), 400);

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async (response: { credential?: string }) => {
        if (!response?.credential) return;
        setIsAuthenticating(true);
        try {
          await callbackRef.current(response.credential);
        } finally {
          setIsAuthenticating(false);
        }
      },
      cancel_on_tap_outside: true,
    });

    window.google.accounts.id.renderButton(el, {
      theme,
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      logo_alignment: 'center',
      width: containerWidth,
      locale: 'es',
    });
  }, [clientId, scriptReady, theme]);

  if (!clientId) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="relative flex items-center justify-center">
        <div className="border-t border-[#D1D5DB]/60 w-full" />
        <span className="px-3 text-[11px] font-bold uppercase tracking-wider text-[#9EA3AC] bg-transparent shrink-0">
          o continuar con
        </span>
        <div className="border-t border-[#D1D5DB]/60 w-full" />
      </div>

      <div className="relative flex flex-col items-center justify-center min-h-[44px]">
        {(!scriptReady || isAuthenticating) && (
          <div className="w-full py-2.5 px-4 rounded-xl border border-[#D1D5DB] bg-white text-[#2B2D33] text-xs font-bold flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#F2412C]" />
            <span>
              {isAuthenticating ? 'Verificando cuenta de Google...' : 'Cargando botón de Google...'}
            </span>
          </div>
        )}

        <div
          ref={containerRef}
          className={`w-full flex justify-center ${
            !scriptReady || isAuthenticating || disabled ? 'hidden' : ''
          }`}
        />
      </div>
    </div>
  );
}
