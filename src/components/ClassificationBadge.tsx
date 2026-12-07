import { MoveClassification } from '../types';

export interface ClassificationMeta {
  label: string;
  symbol: string;
  color: string;
  textColor: string;
}

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: { label: 'Brilliant', symbol: '!!', color: '#1BADA6', textColor: '#FFFFFF' },
  great: { label: 'Great', symbol: '!', color: '#5C8BB0', textColor: '#FFFFFF' },
  best: { label: 'Best', symbol: '★', color: '#96BC4B', textColor: '#FFFFFF' },
  excellent: { label: 'Excellent', symbol: '✓', color: '#96BC4B', textColor: '#FFFFFF' },
  good: { label: 'Good', symbol: '●', color: '#96AF8B', textColor: '#FFFFFF' },
  book: { label: 'Book', symbol: '📖', color: '#A88865', textColor: '#FFFFFF' },
  inaccuracy: { label: 'Inaccuracy', symbol: '?!', color: '#F7C631', textColor: '#1E1C19' },
  mistake: { label: 'Mistake', symbol: '?', color: '#E58F2A', textColor: '#FFFFFF' },
  blunder: { label: 'Blunder', symbol: '??', color: '#CA3431', textColor: '#FFFFFF' },
  miss: { label: 'Miss', symbol: '✕', color: '#FF7769', textColor: '#FFFFFF' },
};

export function ClassificationBadge({
  classification,
  size = 'sm',
  showLabel = false,
}: {
  classification: MoveClassification;
  size?: 'xs' | 'sm' | 'md';
  showLabel?: boolean;
}) {
  const meta = CLASSIFICATION_META[classification] ?? CLASSIFICATION_META.good;
  const dim =
    size === 'xs'
      ? 'w-4 h-4 text-[9px]'
      : size === 'md'
        ? 'w-6 h-6 text-[11px]'
        : 'w-5 h-5 text-[10px]';

  return (
    <span className="inline-flex items-center gap-1.5" title={meta.label}>
      <span
        className={`inline-flex items-center justify-center rounded-full font-display font-extrabold leading-none shadow-md ring-1 ring-black/30 shrink-0 ${dim}`}
        style={{ backgroundColor: meta.color, color: meta.textColor }}
      >
        {classification === 'book' ? (
          <svg viewBox="0 0 16 16" className="w-2.5 h-2.5 fill-current">
            <path d="M2 2.5A1.5 1.5 0 0 1 3.5 1H7v13H3.5A1.5 1.5 0 0 0 2 15V2.5zm7 11.5V1h3.5A1.5 1.5 0 0 1 14 2.5V15a1.5 1.5 0 0 0-1.5-1H9z" />
          </svg>
        ) : (
          meta.symbol
        )}
      </span>
      {showLabel && (
        <span className="text-xs font-medium" style={{ color: meta.color }}>
          {meta.label}
        </span>
      )}
    </span>
  );
}
