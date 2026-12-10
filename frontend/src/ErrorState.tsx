import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry: () => void;
  retryLabel?: string;
  retrying?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Componente reutilizable de error con mensaje claro y botón "Reintentar".
 */
export default function ErrorState({
  title = 'No se pudo cargar la información',
  message = 'Ocurrió un inconveniente al comunicarnos con el servidor. Verifica tu conexión e inténtalo nuevamente.',
  onRetry,
  retryLabel = 'Reintentar',
  retrying = false,
  compact = false,
  className = '',
}: ErrorStateProps) {
  const paddingClass = compact ? 'p-6 sm:p-8' : 'p-10 sm:p-12 max-w-lg mx-auto';

  return (
    <div
      role="alert"
      className={`bg-white border border-rose-200 rounded-3xl text-center space-y-4 shadow-xs ${paddingClass} ${className}`}
    >
      <div
        className={`${
          compact ? 'w-12 h-12' : 'w-14 h-14'
        } rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto`}
      >
        <AlertCircle className={compact ? 'w-6 h-6' : 'w-7 h-7'} />
      </div>

      <div className="space-y-1.5">
        <h3 className={`${compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'} font-black text-[#2B2D33]`}>
          {title}
        </h3>
        <p className="text-xs text-[#555861] leading-relaxed max-w-sm mx-auto">{message}</p>
      </div>

      <div className="pt-1">
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F2412C] hover:bg-[#D93522] text-white text-xs font-bold shadow-md shadow-[#F2412C]/20 transition cursor-pointer disabled:opacity-60"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
          <span>{retrying ? 'Reintentando...' : retryLabel}</span>
        </button>
      </div>
    </div>
  );
}
