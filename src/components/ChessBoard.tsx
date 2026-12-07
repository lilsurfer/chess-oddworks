import { useMemo, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { MoveClassification } from '../types';
import { ChessPieceSvg } from './ChessPieces';
import { ClassificationBadge } from './ClassificationBadge';

interface ChessBoardProps {
  fen: string;
  lastMove?: { from: string; to: string } | null;
  classification?: MoveClassification | null;
  bestMoveUci?: string | null;
  showBestMoveArrow?: boolean;
  flipped?: boolean;
  interactive?: boolean;
  onUserMove?: (uci: string) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToCoords(square: string, flipped: boolean): { x: number; y: number } {
  const fileIdx = FILES.indexOf(square[0]);
  const rankIdx = RANKS.indexOf(square[1]);
  const col = flipped ? 7 - fileIdx : fileIdx;
  const row = flipped ? 7 - rankIdx : rankIdx;
  return { x: col * 12.5 + 6.25, y: row * 12.5 + 6.25 };
}

export function ChessBoard({
  fen,
  lastMove = null,
  classification = null,
  bestMoveUci = null,
  showBestMoveArrow = false,
  flipped = false,
  interactive = false,
  onUserMove,
}: ChessBoardProps) {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const board = chess.board();
  const inCheckColor = chess.inCheck() ? chess.turn() : null;

  const legalTargets = useMemo(() => {
    if (!interactive || !selectedSquare) return new Map<string, boolean>();
    const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
    const map = new Map<string, boolean>();
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, interactive, selectedSquare]);

  const displayRanks = flipped ? [...RANKS].reverse() : RANKS;
  const displayFiles = flipped ? [...FILES].reverse() : FILES;

  const handleSquareClick = (sq: string) => {
    if (!interactive || !onUserMove) return;

    if (selectedSquare && legalTargets.has(sq)) {
      const piece = chess.get(selectedSquare as Square);
      const isPromo =
        piece?.type === 'p' &&
        ((piece.color === 'w' && sq[1] === '8') || (piece.color === 'b' && sq[1] === '1'));
      onUserMove(`${selectedSquare}${sq}${isPromo ? 'q' : ''}`);
      setSelectedSquare(null);
      return;
    }

    const pieceAtSq = chess.get(sq as Square);
    if (pieceAtSq && pieceAtSq.color === chess.turn()) {
      setSelectedSquare(sq === selectedSquare ? null : sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const arrowCoords = useMemo(() => {
    if (!showBestMoveArrow || !bestMoveUci || bestMoveUci.length < 4) return null;
    const from = bestMoveUci.slice(0, 2);
    const to = bestMoveUci.slice(2, 4);
    if (lastMove && lastMove.from === from && lastMove.to === to) return null;
    const p1 = squareToCoords(from, flipped);
    const p2 = squareToCoords(to, flipped);
    // Shorten tip slightly so arrowhead sits cleanly inside target square
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const tipX = p2.x - (dx / len) * 2.2;
    const tipY = p2.y - (dy / len) * 2.2;
    return { x1: p1.x, y1: p1.y, x2: tipX, y2: tipY };
  }, [showBestMoveArrow, bestMoveUci, lastMove, flipped]);

  return (
    <div className="relative w-full aspect-square rounded-[4px] overflow-hidden shadow-2xl border border-[#21201D] select-none">
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const sq = `${file}${rank}`;
            const origRankIdx = RANKS.indexOf(rank);
            const origFileIdx = FILES.indexOf(file);
            const isLight = (origRankIdx + origFileIdx) % 2 === 0;
            const piece = board[origRankIdx]?.[origFileIdx] ?? null;
            const isLastMoveSquare = lastMove?.from === sq || lastMove?.to === sq;
            const isSelected = selectedSquare === sq;
            const isKingInCheck =
              inCheckColor !== null && piece?.type === 'k' && piece.color === inCheckColor;
            const isLegalDest = legalTargets.has(sq);
            const isLegalCapture = legalTargets.get(sq) === true;

            let bgColor = isLight ? '#EBECD0' : '#739552';
            if (isLastMoveSquare || isSelected) {
              bgColor = isLight ? '#F5F682' : '#B9CA43';
            }

            const coordColor = isLight ? '#739552' : '#EBECD0';
            const showRankLabel = fIdx === 0;
            const showFileLabel = rIdx === 7;

            return (
              <div
                key={sq}
                onClick={() => handleSquareClick(sq)}
                className={`relative flex items-center justify-center ${
                  interactive ? 'cursor-pointer' : ''
                }`}
                style={{ backgroundColor: bgColor }}
              >
                {isKingInCheck && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(224,40,40,0.9) 0%, rgba(200,30,30,0.45) 55%, rgba(200,30,30,0) 75%)',
                    }}
                  />
                )}

                {showRankLabel && (
                  <span
                    className="absolute top-0.5 left-1 font-display font-bold text-[10px] sm:text-[11px] leading-none pointer-events-none"
                    style={{ color: coordColor }}
                  >
                    {rank}
                  </span>
                )}

                {showFileLabel && (
                  <span
                    className="absolute bottom-0.5 right-1 font-display font-bold text-[10px] sm:text-[11px] leading-none pointer-events-none"
                    style={{ color: coordColor }}
                  >
                    {file}
                  </span>
                )}

                {piece && (
                  <div className="w-[86%] h-[86%] z-10 transition-transform duration-150">
                    <ChessPieceSvg piece={`${piece.color}${piece.type.toUpperCase()}`} />
                  </div>
                )}

                {/* Legal move dot or capture ring */}
                {isLegalDest && !isLegalCapture && (
                  <span className="absolute w-[28%] h-[28%] rounded-full bg-black/20 z-20 pointer-events-none" />
                )}
                {isLegalDest && isLegalCapture && (
                  <span className="absolute inset-[6%] rounded-full border-[4px] border-black/20 z-20 pointer-events-none" />
                )}

                {/* Move classification badge on destination square */}
                {classification && lastMove?.to === sq && (
                  <div className="absolute -top-1 -right-1 sm:top-0.5 sm:right-0.5 z-30 pointer-events-none">
                    <ClassificationBadge classification={classification} size="sm" />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Best move SVG hint arrow */}
      {arrowCoords && (
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
        >
          <defs>
            <marker
              id="best-move-arrowhead"
              markerWidth="4"
              markerHeight="4"
              refX="2.2"
              refY="2"
              orient="auto"
            >
              <polygon points="0 0, 4 2, 0 4" fill="rgba(129, 182, 76, 0.88)" />
            </marker>
          </defs>
          <line
            x1={arrowCoords.x1}
            y1={arrowCoords.y1}
            x2={arrowCoords.x2}
            y2={arrowCoords.y2}
            stroke="rgba(129, 182, 76, 0.85)"
            strokeWidth="1.9"
            strokeLinecap="round"
            markerEnd="url(#best-move-arrowhead)"
          />
        </svg>
      )}
    </div>
  );
}
