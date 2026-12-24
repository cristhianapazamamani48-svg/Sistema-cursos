import React, { useMemo } from 'react';
import {
  ArrowLeft,
  FileText,
  ShieldCheck,
  RotateCcw,
  Calendar,
  Tag,
} from 'lucide-react';
import legalRawMarkdown from '../../borradores_legales.md?raw';

export type LegalDocKey = 'terminos' | 'privacidad' | 'reembolsos';

interface LegalPageViewProps {
  docKey: LegalDocKey;
  onNavigateLegal: (key: LegalDocKey) => void;
  onBack: () => void;
}

function extractLegalMeta(raw: string) {
  const versionMatch = raw.match(/^\s*Versi[oó]n:\s*(.+)$/im);
  const updatedMatch = raw.match(/^\s*[UÚ]ltima actualizaci[oó]n:\s*(.+)$/im);
  return {
    version: versionMatch ? versionMatch[1].trim() : '2026.1',
    updatedAt: updatedMatch ? updatedMatch[1].trim() : '2026',
  };
}

function extractLegalSection(raw: string, key: LegalDocKey): string {
  const marker = `<!-- SECTION:${key} -->`;
  const startIdx = raw.indexOf(marker);
  if (startIdx === -1) return '';
  const afterMarker = raw.slice(startIdx + marker.length);
  const nextMarkerIdx = afterMarker.search(/<!--\s*SECTION:[a-z]+\s*-->/i);
  const section = nextMarkerIdx === -1 ? afterMarker : afterMarker.slice(0, nextMarkerIdx);
  return section.trim();
}

export const LEGAL_VERSION = extractLegalMeta(legalRawMarkdown).version;

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-[#2B2D33]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#F4F5F7] border border-[#E4E6EA] text-[#2B2D33] font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function LegalMarkdownRenderer({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/);
  const nodes: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    nodes.push(
      <ul key={`${keyPrefix}-ul`} className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-[#555861] leading-relaxed">
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInlineMarkdown(item)}</li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`line-${index}`);
      return;
    }

    if (line.startsWith('# ')) {
      flushList(`line-${index}`);
      nodes.push(
        <h1 key={`h1-${index}`} className="text-2xl sm:text-3xl font-black text-[#2B2D33] tracking-tight">
          {line.slice(2)}
        </h1>,
      );
    } else if (line.startsWith('## ')) {
      flushList(`line-${index}`);
      nodes.push(
        <h2 key={`h2-${index}`} className="text-base sm:text-lg font-black text-[#2B2D33] pt-3">
          {line.slice(3)}
        </h2>,
      );
    } else if (line.startsWith('- ')) {
      listItems.push(line.slice(2));
    } else {
      flushList(`line-${index}`);
      nodes.push(
        <p key={`p-${index}`} className="text-xs sm:text-sm text-[#555861] leading-relaxed">
          {renderInlineMarkdown(line)}
        </p>,
      );
    }
  });

  flushList('end');
  return <div className="space-y-3">{nodes}</div>;
}

const DOC_TABS: { key: LegalDocKey; path: string; label: string; icon: typeof FileText }[] = [
  { key: 'terminos', path: '/terminos', label: 'Términos de Uso', icon: FileText },
  { key: 'privacidad', path: '/privacidad', label: 'Política de Privacidad', icon: ShieldCheck },
  { key: 'reembolsos', path: '/reembolsos', label: 'Política de Reembolsos', icon: RotateCcw },
];

export default function LegalPageView({
  docKey,
  onNavigateLegal,
  onBack,
}: LegalPageViewProps) {
  const meta = useMemo(() => extractLegalMeta(legalRawMarkdown), []);
  const markdown = useMemo(() => extractLegalSection(legalRawMarkdown, docKey), [docKey]);

  return (
    <div className="max-w-4xl mx-auto w-full py-6 sm:py-10 px-4 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-bold text-[#555861] hover:text-[#F2412C] transition cursor-pointer self-start"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#555861]">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#D1D5DB]">
            <Tag className="w-3.5 h-3.5 text-[#F2412C]" />
            Versión {meta.version}
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#D1D5DB]">
            <Calendar className="w-3.5 h-3.5 text-[#555861]" />
            {meta.updatedAt}
          </span>
        </div>
      </div>

      {/* Selector rápido entre páginas legales */}
      <div className="bg-white border border-[#D1D5DB] rounded-2xl p-1.5 flex flex-wrap gap-1 shadow-xs">
        {DOC_TABS.map(({ key, path, label, icon: Icon }) => {
          const active = docKey === key;
          return (
            <a
              key={key}
              href={path}
              onClick={(e) => {
                e.preventDefault();
                onNavigateLegal(key);
              }}
              className={`flex-1 min-w-[160px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                active
                  ? 'bg-[#2B2D33] text-white shadow-xs'
                  : 'text-[#555861] hover:text-[#2B2D33] hover:bg-[#F4F5F7]'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#F2412C]' : ''}`} />
              <span>{label}</span>
            </a>
          );
        })}
      </div>

      {/* Contenido del documento */}
      <article className="bg-white border border-[#D1D5DB] rounded-3xl p-6 sm:p-10 shadow-sm">
        {markdown ? (
          <LegalMarkdownRenderer markdown={markdown} />
        ) : (
          <p className="text-xs text-[#555861]">
            Contenido legal no encontrado en el archivo de borradores.
          </p>
        )}
      </article>
    </div>
  );
}
