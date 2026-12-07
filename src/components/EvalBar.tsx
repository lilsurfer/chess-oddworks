interface EvalBarProps {
  evalCp: number | null;
  mateIn: number | null;
  flipped?: boolean;
}

export function formatEvalLabel(evalCp: number | null, mateIn: number | null): string {
  if (mateIn !== null) {
    return `M${Math.abs(mateIn)}`;
  }
  const cp = evalCp ?? 0;
  const pawns = Math.abs(cp) / 100;
  if (pawns >= 10) return `${cp >= 0 ? '+' : '-'}${pawns.toFixed(0)}`;
  return `${cp > 0 ? '+' : cp < 0 ? '-' : ''}${pawns.toFixed(1)}`;
}

export function EvalBar({ evalCp, mateIn, flipped = false }: EvalBarProps) {
  let whitePercent = 50;
  if (mateIn !== null) {
    whitePercent = mateIn > 0 ? 100 : 0;
  } else {
    const cp = Math.max(-1000, Math.min(1000, evalCp ?? 0));
    whitePercent = 50 + 50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1);
  }

  const clampedWhite = Math.max(4, Math.min(96, whitePercent));
  const whiteWinning = mateIn !== null ? mateIn > 0 : (evalCp ?? 0) >= 0;
  const label = formatEvalLabel(evalCp, mateIn);

  // When not flipped: White is at bottom, Black at top.
  // When flipped: Black is at bottom, White at top.
  const whiteIsOnBottom = !flipped;

  return (
    <div
      className="relative w-7 sm:w-8 h-full rounded overflow-hidden border border-[#21201D] bg-[#262421] flex flex-col select-none shrink-0"
      title={`Evaluation: ${label}`}
    >
      {whiteIsOnBottom ? (
        <>
          <div
            className="w-full bg-[#403D39] transition-all duration-300 ease-out"
            style={{ height: `${100 - clampedWhite}%` }}
          />
          <div
            className="w-full bg-[#F2F2F2] transition-all duration-300 ease-out"
            style={{ height: `${clampedWhite}%` }}
          />
        </>
      ) : (
        <>
          <div
            className="w-full bg-[#F2F2F2] transition-all duration-300 ease-out"
            style={{ height: `${clampedWhite}%` }}
          />
          <div
            className="w-full bg-[#403D39] transition-all duration-300 ease-out"
            style={{ height: `${100 - clampedWhite}%` }}
          />
        </>
      )}

      {/* Readout positioned on the winning side */}
      <span
        className={`absolute left-0 right-0 text-center font-display font-bold text-[10px] leading-none px-0.5 ${
          whiteWinning
            ? whiteIsOnBottom
              ? 'bottom-1.5 text-[#262421]'
              : 'top-1.5 text-[#262421]'
            : whiteIsOnBottom
              ? 'top-1.5 text-white'
              : 'bottom-1.5 text-white'
        }`}
      >
        {label}
      </span>
    </div>
  );
}
