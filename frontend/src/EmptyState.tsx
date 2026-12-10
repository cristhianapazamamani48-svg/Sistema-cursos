import React from 'react';
import { Inbox } from 'lucide-react';

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
  icon?: React.ReactNode;
  variant?: 'primary' | 'secondary';
}

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  tone?: 'neutral' | 'accent' | 'amber' | 'emerald';
  compact?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<EmptyStateProps['tone']>, string> = {
  neutral: 'bg-[#E4E6EA] text-[#555861] border-[#D1D5DB]',
  accent: 'bg-red-50 text-[#F2412C] border-red-200',
  amber: 'bg-amber-50 text-amber-600 border-amber-200',
  emerald: 'bg-emerald-50 text-emerald-600 border-emerald-200',
};

/**
 * Componente reutilizable de estado vacío con ícono, mensaje claro y acción útil.
 */
export default function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  tone = 'neutral',
  compact = false,
  className = '',
}: EmptyStateProps) {
  const iconBoxSize = compact ? 'w-12 h-12 rounded-2xl' : 'w-16 h-16 rounded-2xl';
  const paddingClass = compact ? 'p-6 sm:p-8' : 'p-10 sm:p-14 max-w-lg mx-auto';

  return (
    <div
      className={`bg-white border border-[#D1D5DB] rounded-3xl text-center space-y-4 shadow-xs ${paddingClass} ${className}`}
    >
      <div
        className={`${iconBoxSize} border flex items-center justify-center mx-auto ${TONE_CLASSES[tone]}`}
      >
        {icon || <Inbox className={compact ? 'w-6 h-6' : 'w-8 h-8'} />}
      </div>

      <div className="space-y-1.5">
        <h3 className={`${compact ? 'text-sm sm:text-base' : 'text-lg'} font-black text-[#2B2D33]`}>
          {title}
        </h3>
        {description && (
          <p className="text-xs text-[#555861] leading-relaxed max-w-sm mx-auto">{description}</p>
        )}
      </div>

      {(action || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {action && (
            <button
              type="button"
              onClick={action.onClick}
              className={`inline-flex items-center gap-2 text-xs font-bold py-2.5 px-5 rounded-xl transition cursor-pointer ${
                action.variant === 'secondary'
                  ? 'bg-[#2B2D33] hover:bg-[#1E2024] text-white shadow-xs'
                  : 'bg-[#F2412C] hover:bg-[#D93522] text-white shadow-md shadow-[#F2412C]/20'
              }`}
            >
              {action.icon}
              <span>{action.label}</span>
            </button>
          )}
          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              className="inline-flex items-center gap-2 bg-[#F8F9FA] hover:bg-slate-100 text-[#2B2D33] border border-[#D1D5DB] text-xs font-bold py-2.5 px-5 rounded-xl transition cursor-pointer"
            >
              {secondaryAction.icon}
              <span>{secondaryAction.label}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
