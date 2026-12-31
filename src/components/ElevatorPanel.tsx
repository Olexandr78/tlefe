import React from 'react';
import { Bell, Flashlight, FlashlightOff, User } from 'lucide-react';

interface ElevatorPanelProps {
  floorNumber: number;
  statusLabel: string;
  doorsOpen: boolean;
  canCloseNow: boolean;
  savedCount: number;
  totalHumans: number | null; // null in Endless mode
  leftBehindCount: number;
  flashlightOn: boolean;
  isChase: boolean;
  dread: number;
  onCloseDoors: () => void;
  onToggleFlashlight: () => void;
  onRingBell: () => void;
}

function formatFloorCode(f: number): string {
  if (f >= 1) return String(f).padStart(2, '0');
  return `B${Math.abs(f) + 1}`;
}

export const ElevatorPanel: React.FC<ElevatorPanelProps> = ({
  floorNumber,
  statusLabel,
  canCloseNow,
  savedCount,
  totalHumans,
  leftBehindCount,
  flashlightOn,
  isChase,
  dread,
  onCloseDoors,
  onToggleFlashlight,
  onRingBell,
}) => {
  const formattedFloor = formatFloorCode(floorNumber);
  const dangerHigh = dread >= 0.7 || isChase || floorNumber <= 0;

  const offsets = [4, 2, 0, -2, -4];
  const columnFloors = offsets.map((d) => floorNumber + d).filter((f) => f <= 50);

  return (
    <aside
      aria-label="Панель управления лифтом"
      className="brushed-panel-steel relative z-20 flex h-full w-[126px] sm:w-[144px] shrink-0 flex-col items-center justify-between border-l-2 border-black/90 px-2.5 py-4 shadow-[-16px_0_40px_rgba(0,0,0,0.92),inset_1px_0_0_rgba(255,255,255,0.08)]"
    >
      <div className="flex w-full flex-col items-center gap-3">
        <div className="flex w-full items-center justify-between px-1 text-neutral-100">
          <div className="inline-flex items-center gap-1.5" title="Спасено людей">
            <User className="h-4 w-4 fill-neutral-100 text-neutral-100" />
            <span className="font-mono-tech text-lg font-bold tracking-tight">
              {savedCount}
              {totalHumans !== null && (
                <span className="text-xs font-normal text-neutral-400">/{totalHumans}</span>
              )}
            </span>
          </div>
        </div>

        <div className="w-full rounded-sm border border-neutral-800 bg-[#070503] px-2 py-2 shadow-[inset_0_2px_10px_rgba(0,0,0,0.95)]">
          <div className="flex items-center justify-between text-[9px] font-medium tracking-wider text-neutral-500">
            <span>{statusLabel}</span>
            {leftBehindCount > 0 && (
              <span className="text-red-400">−{leftBehindCount}</span>
            )}
          </div>
          <div
            className={`font-mono-tech mt-0.5 text-center text-4xl font-bold tracking-[0.06em] ${
              dangerHigh
                ? 'text-[#ff453a] drop-shadow-[0_0_12px_rgba(255,69,58,0.75)]'
                : 'text-[#f59e0b] drop-shadow-[0_0_10px_rgba(245,158,11,0.55)]'
            }`}
          >
            {formattedFloor}
          </div>
        </div>

        <div className="flex flex-col items-center gap-2 py-1" aria-hidden="true">
          {columnFloors.map((f) => {
            const isCurrent = f === floorNumber;
            return (
              <div
                key={f}
                className={`flex h-9 w-9 items-center justify-center rounded-full border text-xs font-bold transition-all ${
                  isCurrent
                    ? dangerHigh
                      ? 'border-red-300 bg-gradient-to-b from-[#ef4444] to-[#7f1d1d] text-white shadow-[0_0_16px_rgba(239,68,68,0.75),inset_0_1px_2px_rgba(255,255,255,0.4)]'
                      : 'border-amber-200 bg-gradient-to-b from-[#f59e0b] to-[#92400e] text-[#140a02] shadow-[0_0_16px_rgba(245,158,11,0.7),inset_0_1px_2px_rgba(255,255,255,0.45)]'
                    : 'border-neutral-600/80 bg-gradient-to-b from-[#2c3035] to-[#131518] text-neutral-400 shadow-[inset_0_1px_2px_rgba(255,255,255,0.12)]'
                }`}
              >
                <span className="font-mono-tech">{formatFloorCode(f)}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex w-full flex-col items-center gap-3">
        <button
          type="button"
          disabled={!canCloseNow}
          onClick={onCloseDoors}
          aria-label="Закрыть двери (Пробел)"
          className={`relative flex h-14 w-full flex-col items-center justify-center rounded-[4px] border-2 font-display transition-all duration-100 active:scale-[0.96] focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 ${
            canCloseNow
              ? isChase
                ? 'border-red-200 bg-gradient-to-b from-[#fca5a5] via-[#dc2626] to-[#7f1d1d] text-white shadow-[0_0_28px_rgba(239,68,68,0.8),inset_0_1px_1px_rgba(255,255,255,0.5)] hover:brightness-110'
                : 'border-neutral-200 bg-gradient-to-b from-[#d8dad6] via-[#a6aaa4] to-[#757973] text-[#111315] shadow-[0_4px_18px_rgba(0,0,0,0.75),inset_0_1px_2px_rgba(255,255,255,0.75)] hover:brightness-110'
              : 'cursor-not-allowed border-neutral-700 bg-gradient-to-b from-[#26292d] to-[#16181b] text-neutral-500 shadow-[inset_0_1px_3px_rgba(0,0,0,0.85)]'
          }`}
        >
          <span className="text-lg font-bold tracking-[0.12em]">ЗАКР</span>
          <span className="font-mono-tech -mt-0.5 text-[9px] font-semibold tracking-widest opacity-75">
            ПРОБЕЛ
          </span>
        </button>

        <div className="flex w-full flex-col gap-1.5 border-t border-white/10 pt-2.5">
          <button
            type="button"
            onClick={onToggleFlashlight}
            className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-[3px] border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 ${
              flashlightOn
                ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                : 'border-neutral-700 bg-black/45 text-neutral-300 hover:border-neutral-500'
            }`}
          >
            {flashlightOn ? (
              <Flashlight className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <FlashlightOff className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>Свет [F]</span>
          </button>

          <button
            type="button"
            onClick={onRingBell}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-[3px] border border-neutral-700/80 bg-black/45 text-[11px] font-medium text-neutral-300 transition-colors hover:border-amber-500/60 hover:text-amber-100 whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <Bell className="h-3.5 w-3.5 shrink-0" />
            <span>Звонок [E]</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
