import React from 'react';
import { Volume2, Play } from 'lucide-react';
import type { EndingId, GameModeId } from '../game/encounters';

interface TitleScreenProps {
  selectedMode: GameModeId;
  unlockedEndings: EndingId[];
  endlessBest: number;
  onSelectMode: (mode: GameModeId) => void;
  onStart: () => void;
}

const MODES: { id: GameModeId; label: string; meta: string }[] = [
  { id: 'story', label: 'Сюжет', meta: '14 остановок · 8 людей' },
  { id: 'full50', label: 'Полные 50 этажей', meta: '50 → 01 · 15 людей' },
  { id: 'endless', label: 'Бесконечная шахта', meta: 'Без конца · На рекорд' },
  { id: 'volga', label: 'Побег на Волге', meta: 'ГАЗ-24-10 · От всех тварей' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedMode,
  unlockedEndings,
  endlessBest,
  onSelectMode,
  onStart,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-hidden bg-black">
      <img
        src={`${import.meta.env.BASE_URL}src/assets/images/floor_12_lobby_1798710426503.jpg`}
        alt="Коридор перед дверями лифта"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-40 blur-[1px]"
      />
      <img
        src={`${import.meta.env.BASE_URL}src/assets/images/char_mimic_tall_1798710728951.jpg`}
        alt="Тень в глубине коридора"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute bottom-0 left-1/2 h-[74vh] -translate-x-1/2 object-contain opacity-30 mix-blend-lighten"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/62 to-black/82" />

      <div className="relative z-10 flex max-w-2xl flex-col items-center px-6 text-center">
        <div className="mb-3 flex items-center gap-2 text-xs font-medium tracking-[0.22em] text-neutral-400">
          <span>Спуск 50 → 01</span>
          <span aria-hidden="true">·</span>
          <span>Перевёртыши и погони</span>
          <span aria-hidden="true">·</span>
          <span>Побег на Волге</span>
        </div>

        <h1 className="font-display text-balance text-5xl font-bold tracking-[0.06em] text-[#f2eee7] drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)] sm:text-7xl">
          ПОСЛЕДНИЙ ЛИФТ
        </h1>

        <p className="mt-4 max-w-lg text-sm leading-relaxed text-neutral-300 sm:text-base">
          {selectedMode === 'volga'
            ? 'Все двойники вырвались из лифта и несутся следом! Выжми всё из чёрной ГАЗ-24-10, объезжай заграждения и уходи в ночь!'
            : 'Впускай настоящих людей, проверяй лицо и руки фонариком, нажимай звонок против перевёртышей — и успевай захлопывать двери перед двойниками!'}
        </p>

        {/* Clean 2x2 Mode Selector */}
        <div className="mt-6 grid w-full max-w-xl grid-cols-2 gap-2">
          {MODES.map((m) => {
            const active = selectedMode === m.id;
            const isVolga = m.id === 'volga';
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMode(m.id)}
                className={`flex flex-col items-center justify-center rounded-md border px-3 py-2.5 transition-all whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  active
                    ? isVolga
                      ? 'border-red-400/90 bg-red-600/20 text-red-100 shadow-[0_0_22px_rgba(239,68,68,0.28)]'
                      : 'border-amber-400/90 bg-amber-500/18 text-amber-100 shadow-[0_0_20px_rgba(245,158,11,0.22)]'
                    : 'border-white/15 bg-black/55 text-neutral-300 hover:border-white/35 hover:text-white'
                }`}
              >
                <span className="text-xs font-bold tracking-wide">{m.label}</span>
                <span className="mt-0.5 text-[10px] opacity-75">{m.meta}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onStart}
          className="mt-7 flex h-13 items-center justify-center gap-2.5 rounded-md border border-red-400/85 bg-[#2a0909]/90 px-9 text-base font-semibold tracking-wide text-red-50 shadow-[0_0_32px_rgba(239,68,68,0.28)] transition-all duration-150 hover:border-red-200 hover:bg-red-600/30 hover:text-white active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-300"
        >
          <Play className="h-4 w-4 fill-current" />
          <span>Начать спуск</span>
        </button>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-xs text-neutral-400">
          <span className="inline-flex items-center gap-1.5">
            <Volume2 className="h-3.5 w-3.5 text-amber-300/80" />
            В наушниках страшнее
          </span>
          <span aria-hidden="true">·</span>
          <span>Пробел — ЗАКР</span>
          <span aria-hidden="true">·</span>
          <span>E — проверка звонком</span>
        </div>

        <div className="mt-4 flex items-center gap-3 text-xs text-neutral-500">
          {unlockedEndings.length > 0 && (
            <span>Финалов: {unlockedEndings.length}/3</span>
          )}
          {endlessBest > 0 && (
            <>
              {unlockedEndings.length > 0 && <span aria-hidden="true">·</span>}
              <span>Рекорд шахты: {endlessBest} эт.</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
