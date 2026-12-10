import React from 'react';

export type SkeletonVariant = 'cards' | 'dashboard' | 'table' | 'list' | 'profile' | 'detail';

interface LoadingSkeletonProps {
  variant?: SkeletonVariant;
  count?: number;
  className?: string;
}

/**
 * Skeleton reutilizable para representar estados de carga en las vistas de EducaSuite 360.
 */
export default function LoadingSkeleton({
  variant = 'cards',
  count = 3,
  className = '',
}: LoadingSkeletonProps) {
  if (variant === 'dashboard') {
    return (
      <div className={`space-y-6 animate-pulse ${className}`} aria-busy="true" aria-label="Cargando panel">
        {/* Hero / Header skeleton */}
        <div className="bg-white border border-[#E4E6EA] rounded-3xl p-6 sm:p-8 space-y-3 shadow-xs">
          <div className="w-28 h-5 bg-slate-200 rounded-full" />
          <div className="w-64 max-w-full h-8 bg-slate-200 rounded-xl" />
          <div className="w-96 max-w-full h-4 bg-slate-200 rounded-lg" />
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="bg-white border border-[#E4E6EA] rounded-3xl p-5 space-y-3 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <div className="w-24 h-3.5 bg-slate-200 rounded" />
                <div className="w-9 h-9 bg-slate-200 rounded-xl" />
              </div>
              <div className="w-20 h-8 bg-slate-200 rounded-lg" />
              <div className="w-32 h-3 bg-slate-200 rounded" />
            </div>
          ))}
        </div>

        {/* 2-Column Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-[#E4E6EA] rounded-3xl p-6 space-y-4 shadow-xs">
            <div className="w-44 h-5 bg-slate-200 rounded" />
            <div className="h-44 bg-slate-100 rounded-2xl" />
          </div>
          <div className="lg:col-span-5 bg-white border border-[#E4E6EA] rounded-3xl p-6 space-y-3 shadow-xs">
            <div className="w-40 h-5 bg-slate-200 rounded" />
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 bg-slate-100 rounded-2xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'table') {
    const rows = Array.from({ length: count }, (_, idx) => idx);
    return (
      <div
        className={`bg-white border border-[#E4E6EA] rounded-3xl p-5 sm:p-6 space-y-4 animate-pulse shadow-xs ${className}`}
        aria-busy="true"
        aria-label="Cargando tabla"
      >
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#E4E6EA]">
          <div className="w-40 h-4 bg-slate-200 rounded" />
          <div className="w-24 h-6 bg-slate-200 rounded-xl" />
        </div>
        <div className="space-y-3">
          {rows.map((idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-4 py-2.5 border-b border-[#F1F3F5] last:border-b-0"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="w-9 h-9 bg-slate-200 rounded-xl shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="w-48 max-w-full h-3.5 bg-slate-200 rounded" />
                  <div className="w-32 max-w-full h-2.5 bg-slate-100 rounded" />
                </div>
              </div>
              <div className="hidden sm:block w-20 h-6 bg-slate-200 rounded-full" />
              <div className="w-20 h-7 bg-slate-200 rounded-xl shrink-0" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'list') {
    const items = Array.from({ length: count }, (_, idx) => idx);
    return (
      <div className={`space-y-3 animate-pulse ${className}`} aria-busy="true" aria-label="Cargando elementos">
        {items.map((idx) => (
          <div
            key={idx}
            className="bg-white border border-[#E4E6EA] rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 shadow-xs"
          >
            <div className="flex items-center gap-3.5 flex-1 min-w-0">
              <div className="w-11 h-11 bg-slate-200 rounded-2xl shrink-0" />
              <div className="space-y-2 flex-1 min-w-0">
                <div className="w-56 max-w-full h-4 bg-slate-200 rounded" />
                <div className="w-36 max-w-full h-3 bg-slate-100 rounded" />
              </div>
            </div>
            <div className="w-24 h-8 bg-slate-200 rounded-xl shrink-0" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'profile') {
    return (
      <div
        className={`max-w-2xl mx-auto px-4 py-6 space-y-6 animate-pulse ${className}`}
        aria-busy="true"
        aria-label="Cargando perfil"
      >
        <div className="bg-white border border-[#E4E6EA] rounded-3xl p-6 flex flex-col sm:flex-row items-center gap-5 shadow-xs">
          <div className="w-20 h-20 rounded-full bg-slate-200 shrink-0" />
          <div className="flex-1 space-y-2.5 w-full">
            <div className="w-48 h-5 bg-slate-200 rounded mx-auto sm:mx-0" />
            <div className="w-36 h-4 bg-slate-100 rounded mx-auto sm:mx-0" />
            <div className="w-56 h-3 bg-slate-100 rounded mx-auto sm:mx-0" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white border border-[#E4E6EA] rounded-2xl p-4 space-y-2 shadow-xs">
              <div className="w-8 h-8 bg-slate-200 rounded-xl mx-auto" />
              <div className="w-12 h-6 bg-slate-200 rounded mx-auto" />
              <div className="w-20 h-3 bg-slate-100 rounded mx-auto" />
            </div>
          ))}
        </div>
        <div className="bg-white border border-[#E4E6EA] rounded-3xl p-6 space-y-4 shadow-xs">
          <div className="w-40 h-5 bg-slate-200 rounded" />
          <div className="h-10 bg-slate-100 rounded-xl" />
          <div className="h-24 bg-slate-100 rounded-xl" />
          <div className="w-36 h-10 bg-slate-200 rounded-xl" />
        </div>
      </div>
    );
  }

  if (variant === 'detail') {
    return (
      <div className={`space-y-6 animate-pulse ${className}`} aria-busy="true" aria-label="Cargando detalle">
        <div className="bg-white border border-[#E4E6EA] rounded-3xl p-6 space-y-3 shadow-xs">
          <div className="w-32 h-4 bg-slate-200 rounded-full" />
          <div className="w-72 max-w-full h-7 bg-slate-200 rounded-xl" />
          <div className="w-52 h-3.5 bg-slate-100 rounded" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-[#E4E6EA] rounded-2xl p-5 space-y-2 shadow-xs">
              <div className="w-24 h-3 bg-slate-200 rounded" />
              <div className="w-16 h-8 bg-slate-200 rounded-lg" />
              <div className="w-28 h-3 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
        <div className="bg-white border border-[#E4E6EA] rounded-3xl p-6 space-y-3 shadow-xs">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 bg-slate-100 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  // Default: 'cards'
  const cards = Array.from({ length: count }, (_, idx) => idx);
  return (
    <div
      className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 ${className}`}
      aria-busy="true"
      aria-label="Cargando tarjetas"
    >
      {cards.map((idx) => (
        <div
          key={idx}
          className="bg-white border border-[#E4E6EA] rounded-3xl overflow-hidden shadow-xs animate-pulse p-4 space-y-4"
        >
          <div className="w-full h-44 bg-slate-200 rounded-2xl" />
          <div className="space-y-2">
            <div className="w-24 h-4 bg-slate-200 rounded" />
            <div className="w-full h-5 bg-slate-200 rounded" />
            <div className="w-3/4 h-4 bg-slate-100 rounded" />
          </div>
          <div className="flex justify-between items-center pt-2 border-t border-[#F1F3F5]">
            <div className="w-20 h-4 bg-slate-200 rounded" />
            <div className="w-24 h-8 bg-slate-200 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}
