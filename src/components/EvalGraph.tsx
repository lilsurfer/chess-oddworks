import { AnalyzedMove } from '../types';

interface EvalGraphProps {
  moves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

export function EvalGraph({ moves, currentPly, onSelectPly }: EvalGraphProps) {
  if (moves.length === 0) {
    return (
      <div className="h-20 rounded bg-[#21201D] border border-[#3A3733] flex items-center justify-center text-xs text-[#8B8987]">
        Evaluation chart appears once moves are played
      </div>
    );
  }

  const width = 400;
  const height = 84;
  const midY = height / 2;

  const points = [
    { ply: 0, whitePct: 50 },
    ...moves.map((m) => ({ ply: m.ply, whitePct: m.winPercentAfter })),
  ];

  const coords = points.map((pt, idx) => {
    const x = points.length === 1 ? 0 : (idx / (points.length - 1)) * width;
    // whitePct 100 -> y=2 (top), whitePct 0 -> y=height-2 (bottom)
    const y = ((100 - pt.whitePct) / 100) * (height - 4) + 2;
    return { x, y, ply: pt.ply };
  });

  const areaPath = [
    `M 0 ${midY}`,
    ...coords.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`),
    `L ${width} ${midY} Z`,
  ].join(' ');

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const activeCoord = coords[Math.min(currentPly, coords.length - 1)];

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetPly = Math.round(ratio * moves.length);
    onSelectPly(targetPly);
  };

  return (
    <div className="bg-[#21201D] rounded border border-[#3A3733] p-1.5">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-20 cursor-pointer block rounded-sm overflow-hidden bg-[#3D3A35]"
        onClick={handleClick}
        preserveAspectRatio="none"
      >
        <line x1={0} y1={midY} x2={width} y2={midY} stroke="#5B5751" strokeWidth="1" strokeDasharray="3 3" />
        <path d={areaPath} fill="#F2F2F2" fillOpacity="0.9" />
        <path d={linePath} fill="none" stroke="#96BC4B" strokeWidth="1.5" />
        {activeCoord && (
          <>
            <line
              x1={activeCoord.x}
              y1={0}
              x2={activeCoord.x}
              y2={height}
              stroke="#81B64C"
              strokeWidth="2"
            />
            <circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r="3.2"
              fill="#81B64C"
              stroke="#21201D"
              strokeWidth="1.2"
            />
          </>
        )}
      </svg>
    </div>
  );
}
