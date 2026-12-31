import React from 'react';
import { RotateCcw } from 'lucide-react';
import { ENDINGS, type EndingId } from '../game/encounters';

interface EndingModalProps {
  endingId: EndingId;
  unlockedEndings: EndingId[];
  savedCount: number;
  totalHumans: number | null;
  leftBehindCount: number;
  mimicsBlocked: number;
  reachedFloor: number;
  floorsCleared: number;
  onMenu: () => void;
  onRestart: () => void;
}

function fmtFloor(f: number): string {
  if (f >= 1) return String(f).padStart(2, '0');
  return `B${Math.abs(f) + 1}`;
}

export const EndingModal: React.FC<EndingModalProps> = ({
  endingId,
  unlockedEndings,
  savedCount,
  totalHumans,
  leftBehindCount,
  mimicsBlocked,
  reachedFloor,
  floorsCleared,
  onMenu,
  onRestart,
}) => {
  const ending = ENDINGS[endingId];
  const isGood = endingId === 'all_saved';
  const isCaught = endingId === 'caught';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 px-6 backdrop-blur-sm">
      <div className="w-full max-w-xl border border-white/10 bg-[#0b0d10] p-8 shadow-2xl">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium tracking-wider text-neutral-400">
          <span
            className={
              isGood ? 'text-amber-300' : isCaught ? 'text-red-400' : 'text-neutral-300'
            }
          >
            {ending.tag}
          </span>
          <span aria-hidden="true">·</span>
          <span>Этаж {fmtFloor(reachedFloor)}</span>
          <span aria-hidden="true">·</span>
          <span>Пройдено: {floorsCleared}</span>
          <span aria-hidden="true">·</span>
          <span>Финалов: {unlockedEndings.length}/3</span>
        </div>

        <h2 className="font-display mt-3 text-balance text-4xl font-bold tracking-wide text-neutral-100 sm:text-5xl">
          {ending.title}
        </h2>

        <div className="mt-5 grid grid-cols-3 gap-4 border-y border-white/10 py-4 text-center">
          <div>
            <div className="font-mono-tech text-2xl font-bold text-amber-300">
              {totalHumans !== null ? `${savedCount}/${totalHumans}` : savedCount}
            </div>
            <div className="mt-0.5 text-[11px] text-neutral-400">Спасено</div>
          </div>
          <div>
            <div className="font-mono-tech text-2xl font-bold text-neutral-200">
              {mimicsBlocked}
            </div>
            <div className="mt-0.5 text-[11px] text-neutral-400">Остановлено тварей</div>
          </div>
          <div>
            <div
              className={`font-mono-tech text-2xl font-bold ${
                leftBehindCount > 0 ? 'text-red-400' : 'text-neutral-300'
              }`}
            >
              {leftBehindCount}
            </div>
            <div className="mt-0.5 text-[11px] text-neutral-400">Оставлено</div>
          </div>
        </div>

        <p className="mt-5 text-base leading-relaxed text-neutral-300">
          {ending.summary}
        </p>

        <div className="mt-4 text-sm leading-relaxed text-amber-200/90">
          {ending.twist}
        </div>

        <div className="mt-8 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onMenu}
            className="flex h-11 items-center justify-center rounded-md border border-white/15 bg-black/50 px-5 text-sm font-medium text-neutral-300 transition-colors hover:border-white/35 hover:text-white whitespace-nowrap shrink-0"
          >
            Выбор режима
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex h-11 items-center justify-center gap-2 rounded-md border border-red-400/80 bg-red-600/20 px-6 text-sm font-semibold text-red-50 transition-colors hover:border-red-200 hover:bg-red-600/35 whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-300"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Ещё раз</span>
          </button>
        </div>
      </div>
    </div>
  );
};
