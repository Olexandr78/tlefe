import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, RotateCcw } from 'lucide-react';
import {
  WebGLHorrorRenderer,
  type CharacterRenderState,
  type FloorAtmosphereMode,
} from './engine/webglHorrorRenderer';
import { horrorAudio } from './engine/horrorAudio';
import {
  BACKGROUNDS,
  CHARACTERS,
  buildFull50Run,
  buildStoryRun,
  generateEndlessEncounter,
  type CharacterKey,
  type EndingId,
  type FloorEncounter,
  type GameModeId,
} from './game/encounters';
import { ElevatorPanel } from './components/ElevatorPanel';
import { TitleScreen } from './components/TitleScreen';
import { EndingModal } from './components/EndingModal';
import { VolgaEscapeGame } from './components/VolgaEscapeGame';

type GamePhase =
  | 'TITLE'
  | 'DESCENDING'
  | 'ENCOUNTER'
  | 'CHASE_GRACE'
  | 'RESOLVING'
  | 'JUMPSCARE'
  | 'ENDING'
  | 'VOLGA';

const STORAGE_KEY_ENDINGS = 'last_elevator_50_endings_v2';
const STORAGE_KEY_ENDLESS_BEST = 'last_elevator_endless_best_v1';

function loadSavedEndings(): EndingId[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_ENDINGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (id): id is EndingId =>
          id === 'all_saved' || id === 'escaped_alone' || id === 'caught'
      );
    }
    return [];
  } catch {
    return [];
  }
}

function loadEndlessBest(): number {
  try {
    const n = Number(window.localStorage.getItem(STORAGE_KEY_ENDLESS_BEST) || '0');
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

function fmtFloor(f: number): string {
  if (f >= 1) return String(f).padStart(2, '0');
  return `B${Math.abs(f) + 1}`;
}

const INACTIVE_CHAR: CharacterRenderState = {
  active: false,
  progress: 0,
  offsetX: 0,
  walkPhase: 0,
  isMimic: false,
  revealGlitch: 0,
  lungeScale: 0,
  keyThreshold: 0.05,
  flipX: false,
  shadowOnly: false,
  tintMode: 0,
};

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('TITLE');
  const [selectedMode, setSelectedMode] = useState<GameModeId>('full50');
  const [floorNumber, setFloorNumber] = useState(50);
  const [floorsCleared, setFloorsCleared] = useState(0);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [totalHumans, setTotalHumans] = useState<number | null>(15);
  const [leftBehindCount, setLeftBehindCount] = useState(0);
  const [mimicsBlocked, setMimicsBlocked] = useState(0);
  const [flashlightOn, setFlashlightOn] = useState(true);
  const [dread, setDread] = useState(0.14);
  const [subtitle, setSubtitle] = useState('');
  const [muted, setMuted] = useState(false);
  const [endingId, setEndingId] = useState<EndingId | null>(null);
  const [unlockedEndings, setUnlockedEndings] = useState<EndingId[]>(() => loadSavedEndings());
  const [endlessBest, setEndlessBest] = useState<number>(() => loadEndlessBest());
  const [approachUiPct, setApproachUiPct] = useState(0);
  const [activeModeLabel, setActiveModeLabel] = useState('Офисный коридор');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<WebGLHorrorRenderer | null>(null);
  const bgCacheRef = useRef<Partial<Record<FloorAtmosphereMode, HTMLImageElement>>>({});
  const charCacheRef = useRef<Partial<Record<CharacterKey, HTMLImageElement>>>({});
  const timersRef = useRef<number[]>([]);
  const stepTimerRef = useRef<number | null>(null);

  const modeRef = useRef<GameModeId>('full50');
  const runEncountersRef = useRef<FloorEncounter[]>([]);
  const phaseRef = useRef<GamePhase>('TITLE');
  const encounterRef = useRef<FloorEncounter | null>(null);
  const encounterIdxRef = useRef(0);
  const morphedRef = useRef(false);
  const blackoutDoneRef = useRef(false);
  const savedRef = useRef(0);
  const totalHumansRef = useRef<number | null>(15);
  const leftBehindRef = useRef(0);
  const mimicsBlockedRef = useRef(0);
  const floorRef = useRef(50);
  const clearedRef = useRef(0);
  const phaseStartTimeRef = useRef(0);
  const graceStartTimeRef = useRef(0);

  const animRef = useRef({
    pointerX: 0.5,
    pointerY: 0.44,
    flashlightOn: true,
    flashlightPower: 1.0,
    dread: 0.14,
    glitchSpike: 0,
    blackout: 0,
    shakeX: 0,
    shakeY: 0,
    shakeMag: 0,
    doorOpenTarget: 0,
    doorOpenCurrent: 0,
    mode: 'lobby' as FloorAtmosphereMode,
    ripplePulse: 0,
    reducedMotion: false,
    primaryChar: { ...INACTIVE_CHAR },
    chaserChar: { ...INACTIVE_CHAR },
  });

  const setSyncedPhase = useCallback((next: GamePhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    if (stepTimerRef.current !== null) {
      window.clearInterval(stepTimerRef.current);
      stepTimerRef.current = null;
    }
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const finishWithEnding = useCallback(
    (id: EndingId) => {
      clearTimers();
      setSyncedPhase('ENDING');
      setEndingId(id);
      setDoorsOpen(false);
      animRef.current.doorOpenTarget = 0;
      animRef.current.primaryChar = { ...INACTIVE_CHAR };
      animRef.current.chaserChar = { ...INACTIVE_CHAR };

      if (modeRef.current === 'endless' && clearedRef.current > endlessBest) {
        setEndlessBest(clearedRef.current);
        try {
          window.localStorage.setItem(STORAGE_KEY_ENDLESS_BEST, String(clearedRef.current));
        } catch {
          // ignore
        }
      }

      setUnlockedEndings((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        try {
          window.localStorage.setItem(STORAGE_KEY_ENDINGS, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [clearTimers, endlessBest, setSyncedPhase]
  );

  // Morph a shapeshifter mimic mid-approach (or instantly on bell ring!)
  const triggerShapeshifterMorph = useCallback((enc: FloorEncounter) => {
    if (morphedRef.current || enc.kind !== 'shapeshifter' || !enc.morphInto) return;
    morphedRef.current = true;
    const morphAsset = CHARACTERS[enc.morphInto];
    const mImg = charCacheRef.current[enc.morphInto];
    if (mImg) rendererRef.current?.setPrimaryCharacterImage(mImg);
    animRef.current.primaryChar = {
      ...animRef.current.primaryChar,
      isMimic: true,
      revealGlitch: 1.0,
      keyThreshold: morphAsset.keyThreshold,
      tintMode: enc.tintMode ?? 1,
      flipX: true,
    };
    animRef.current.glitchSpike = 0.88;
    animRef.current.shakeMag = 0.75;
    horrorAudio.playHorrorStinger(0.65);
    setDread((d) => Math.min(0.95, d + 0.14));
    setSubtitle('ПЕРЕВЁРТЫШ!! ОН СБРОСИЛ ЛИЦО — ЖМИ «ЗАКР» [ПРОБЕЛ]!');
  }, []);

  const triggerCaughtJumpscare = useCallback(
    (killerKey: CharacterKey) => {
      clearTimers();
      setSyncedPhase('JUMPSCARE');
      setSubtitle('');
      horrorAudio.playHorrorStinger(1.0);

      const killerImg = charCacheRef.current[killerKey];
      if (killerImg) {
        rendererRef.current?.setPrimaryCharacterImage(killerImg);
      }
      animRef.current.primaryChar = {
        active: true,
        progress: 1.0,
        offsetX: 0,
        walkPhase: 0,
        isMimic: true,
        revealGlitch: 1.0,
        lungeScale: 0.25,
        keyThreshold: CHARACTERS[killerKey].keyThreshold,
        tintMode: 2,
      };
      animRef.current.chaserChar = { ...INACTIVE_CHAR };
      animRef.current.glitchSpike = 1.0;
      animRef.current.shakeMag = 1.4;
      setDread(1.0);

      let lunge = 0.25;
      const lungeTick = window.setInterval(() => {
        lunge = Math.min(1.15, lunge + 0.12);
        animRef.current.primaryChar.lungeScale = lunge;
        animRef.current.glitchSpike = Math.max(animRef.current.glitchSpike, 0.72);
        animRef.current.shakeMag = 1.3;
      }, 36);
      timersRef.current.push(lungeTick as unknown as number);

      schedule(() => {
        window.clearInterval(lungeTick);
        animRef.current.blackout = 1.0;
        finishWithEnding('caught');
      }, 1050);
    },
    [clearTimers, finishWithEnding, schedule, setSyncedPhase]
  );

  const descendToEncounter = useCallback(
    (targetIdx: number) => {
      clearTimers();
      setApproachUiPct(0);
      morphedRef.current = false;
      blackoutDoneRef.current = false;
      animRef.current.primaryChar = { ...INACTIVE_CHAR };
      animRef.current.chaserChar = { ...INACTIVE_CHAR };

      const isEndless = modeRef.current === 'endless';
      if (!isEndless && targetIdx >= runEncountersRef.current.length) {
        if (modeRef.current === 'volga') {
          horrorAudio.playElevatorChime(0);
          schedule(() => {
            setDoorsOpen(false);
            setSyncedPhase('VOLGA');
          }, 550);
          return;
        }
        const expected = totalHumansRef.current ?? 0;
        const allSaved = leftBehindRef.current === 0 && savedRef.current >= expected;
        horrorAudio.playElevatorChime(0);
        schedule(() => {
          finishWithEnding(allSaved ? 'all_saved' : 'escaped_alone');
        }, 700);
        return;
      }

      const enc = isEndless
        ? generateEndlessEncounter(targetIdx)
        : runEncountersRef.current[targetIdx];

      encounterIdxRef.current = targetIdx;
      encounterRef.current = enc;
      setSyncedPhase('DESCENDING');
      setDoorsOpen(false);
      animRef.current.doorOpenTarget = 0;

      const startFloor = floorRef.current;
      const endFloor = enc.floor;
      const diff = Math.max(1, startFloor - endFloor);
      const totalDescendMs = Math.min(2000, Math.max(1150, diff * 260));
      const stepMs = Math.max(95, Math.floor(totalDescendMs / diff));

      setSubtitle(`Спуск к этажу ${fmtFloor(endFloor)}…`);
      horrorAudio.playCableCreak();

      let current = startFloor;
      const tickFloor = () => {
        current -= 1;
        if (current <= endFloor) {
          floorRef.current = endFloor;
          setFloorNumber(endFloor);

          const bgImg = bgCacheRef.current[enc.bg];
          if (bgImg) rendererRef.current?.setBackgroundImage(bgImg);
          animRef.current.mode = enc.bg;
          setActiveModeLabel(BACKGROUNDS[enc.bg].label);

          if (enc.character) {
            const cImg = charCacheRef.current[enc.character];
            if (cImg) rendererRef.current?.setPrimaryCharacterImage(cImg);
          }
          if (enc.chaser) {
            const chImg = charCacheRef.current[enc.chaser];
            if (chImg) rendererRef.current?.setChaserCharacterImage(chImg);
          }

          const depthFactor = Math.min(1, Math.max(0, (50 - endFloor) / 55));
          horrorAudio.playElevatorChime(depthFactor);

          schedule(() => {
            horrorAudio.playDoorSlide(true);
            setDoorsOpen(true);
            animRef.current.doorOpenTarget = 1;
            setSyncedPhase('ENCOUNTER');
            phaseStartTimeRef.current = performance.now();
            setSubtitle(enc.line);

            if (enc.character) {
              const charAsset = CHARACTERS[enc.character];
              const isMimicInitially = enc.kind === 'mimic';
              animRef.current.primaryChar = {
                active: true,
                progress: 0.08,
                offsetX: enc.kind === 'chase' ? -0.02 : (Math.random() - 0.5) * 0.06,
                walkPhase: 0,
                isMimic: isMimicInitially,
                revealGlitch: 0,
                lungeScale: 0,
                keyThreshold: charAsset.keyThreshold,
                flipX: enc.flipX ?? false,
                shadowOnly: enc.shadowOnly ?? false,
                tintMode: isMimicInitially ? enc.tintMode ?? 0 : 0,
              };
            } else {
              animRef.current.primaryChar = { ...INACTIVE_CHAR };
            }

            if (enc.kind === 'chase' && enc.chaser) {
              const chAsset = CHARACTERS[enc.chaser];
              animRef.current.chaserChar = {
                active: true,
                progress: 0.0,
                offsetX: 0.07,
                walkPhase: 0.6,
                isMimic: true,
                revealGlitch: 0.16,
                lungeScale: 0,
                keyThreshold: chAsset.keyThreshold,
              };
              horrorAudio.playHorrorStinger(0.45);
              setDread((d) => Math.min(0.92, d + 0.14));
            } else {
              animRef.current.chaserChar = { ...INACTIVE_CHAR };
            }

            stepTimerRef.current = window.setInterval(() => {
              if (
                phaseRef.current !== 'ENCOUNTER' &&
                phaseRef.current !== 'CHASE_GRACE'
              ) {
                return;
              }
              const wet = enc.audioHint === 'wet';
              horrorAudio.playFootstep((Math.random() - 0.5) * 0.35, wet);
              if (wet) animRef.current.ripplePulse = 0.85;
              if (enc.audioHint === 'whisper' && Math.random() < 0.35) {
                horrorAudio.playWhisperBurst((Math.random() - 0.5) * 1.1);
              }
            }, enc.kind === 'chase' ? 310 : 590);
          }, 420);
        } else {
          floorRef.current = current;
          setFloorNumber(current);
          schedule(tickFloor, stepMs);
        }
      };

      schedule(tickFloor, stepMs);
    },
    [clearTimers, finishWithEnding, schedule, setSyncedPhase]
  );

  const handleCloseDoors = useCallback(() => {
    const curPhase = phaseRef.current;
    const enc = encounterRef.current;
    if (!enc || (curPhase !== 'ENCOUNTER' && curPhase !== 'CHASE_GRACE')) return;

    horrorAudio.unlock();
    horrorAudio.playButtonClick();
    horrorAudio.playDoorSlide(false);
    clearTimers();
    setDoorsOpen(false);
    animRef.current.doorOpenTarget = 0;
    setSyncedPhase('RESOLVING');

    clearedRef.current += 1;
    setFloorsCleared(clearedRef.current);

    if (curPhase === 'CHASE_GRACE') {
      horrorAudio.playMetalThud(0.28, 0.72, 0);
      animRef.current.shakeMag = 0.95;
      animRef.current.glitchSpike = 0.45;
      mimicsBlockedRef.current += 1;
      setMimicsBlocked(mimicsBlockedRef.current);
      setSubtitle(enc.savedLine ?? 'Успел! Двери захлопнулись прямо перед тварью!');
      setDread((d) => Math.max(0.16, d - 0.08));
      schedule(() => descendToEncounter(encounterIdxRef.current + 1), 1350);
      return;
    }

    if (enc.kind === 'mimic' || enc.kind === 'shapeshifter') {
      horrorAudio.playMetalThud(0.32, 0.76, 0);
      horrorAudio.playHorrorStinger(0.42);
      animRef.current.shakeMag = 0.9;
      animRef.current.glitchSpike = 0.52;
      mimicsBlockedRef.current += 1;
      setMimicsBlocked(mimicsBlockedRef.current);
      setSubtitle(enc.closedOnMimicLine ?? 'Двойник остался за стальными дверями!');
      setDread((d) => Math.max(0.14, d - 0.04));
      schedule(() => descendToEncounter(encounterIdxRef.current + 1), 1400);
      return;
    }

    if (enc.kind === 'empty') {
      horrorAudio.playMetalThud(0.28, 0.65, 0.15);
      animRef.current.shakeMag = 0.65;
      mimicsBlockedRef.current += 1;
      setMimicsBlocked(mimicsBlockedRef.current);
      setSubtitle(enc.closedOnMimicLine ?? 'Тяжёлый удар снаружи! Хорошо, что закрыл.');
      schedule(() => descendToEncounter(encounterIdxRef.current + 1), 1250);
      return;
    }

    horrorAudio.playMetalThud(0.45, 0.58, -0.1);
    horrorAudio.playWhisperBurst(0);
    leftBehindRef.current += 1;
    setLeftBehindCount(leftBehindRef.current);
    setDread((d) => Math.min(0.95, d + 0.14));
    setSubtitle(
      enc.closedOnHumanLine ?? 'Ты закрыл двери слишком рано… живой человек остался снаружи.'
    );
    schedule(() => descendToEncounter(encounterIdxRef.current + 1), 1550);
  }, [clearTimers, descendToEncounter, schedule, setSyncedPhase]);

  const startRun = useCallback(
    (mode: GameModeId) => {
      horrorAudio.unlock();
      horrorAudio.playButtonClick();
      clearTimers();

      modeRef.current = mode;
      setSelectedMode(mode);

      if (mode === 'volga') {
        // Start with 1 quick real elevator round on Floor 02, then stairwell cutscene -> 3D Volga!
        runEncountersRef.current = [
          {
            floor: 2,
            kind: 'human',
            bg: 'lobby',
            character: 'guard',
            approachDurationMs: 4200,
            line: 'Обычный раунд! «Держи двери! Похоже, на первом этаже ВСЕ твари вырвались на лестницу…»',
            savedLine: 'Охранник забежал: «Бежим на первый к твоей Волге! Она уже заведена!»',
            closedOnHumanLine: 'Лифт несётся на первый этаж — пора валить отсюда!',
            audioHint: 'footstep',
          },
        ];
        totalHumansRef.current = 1;
        setTotalHumans(1);
        floorRef.current = 4;
        setFloorNumber(4);
        clearedRef.current = 0;
        setFloorsCleared(0);
        savedRef.current = 0;
        leftBehindRef.current = 0;
        mimicsBlockedRef.current = 0;
        setSavedCount(0);
        setLeftBehindCount(0);
        setMimicsBlocked(0);
        setDread(0.2);
        setFlashlightOn(true);
        setEndingId(null);
        setDoorsOpen(false);
        descendToEncounter(0);
        return;
      }

      if (mode === 'story') {
        const list = buildStoryRun();
        runEncountersRef.current = list;
        const hCount = list.filter((e) => e.kind === 'human' || e.kind === 'chase').length;
        totalHumansRef.current = hCount;
        setTotalHumans(hCount);
      } else if (mode === 'full50') {
        const list = buildFull50Run();
        runEncountersRef.current = list;
        const hCount = list.filter((e) => e.kind === 'human' || e.kind === 'chase').length;
        totalHumansRef.current = hCount;
        setTotalHumans(hCount);
      } else {
        runEncountersRef.current = [];
        totalHumansRef.current = null;
        setTotalHumans(null);
      }

      floorRef.current = 50;
      setFloorNumber(50);
      clearedRef.current = 0;
      setFloorsCleared(0);
      savedRef.current = 0;
      leftBehindRef.current = 0;
      mimicsBlockedRef.current = 0;
      setSavedCount(0);
      setLeftBehindCount(0);
      setMimicsBlocked(0);
      setDread(0.14);
      setFlashlightOn(true);
      setEndingId(null);
      setDoorsOpen(false);
      animRef.current.doorOpenTarget = 0;
      animRef.current.doorOpenCurrent = 0;
      animRef.current.blackout = 0.25;
      animRef.current.glitchSpike = 0.14;

      descendToEncounter(0);
    },
    [clearTimers, descendToEncounter]
  );

  const handleRingBell = useCallback(() => {
    horrorAudio.unlock();
    horrorAudio.playAlarmBell();
    const enc = encounterRef.current;
    if (!enc) return;

    if (enc.kind === 'shapeshifter') {
      triggerShapeshifterMorph(enc);
    } else if (enc.kind === 'mimic' || phaseRef.current === 'CHASE_GRACE') {
      animRef.current.primaryChar.revealGlitch = 0.9;
      animRef.current.glitchSpike = 0.48;
      horrorAudio.playWhisperBurst(0);
      setDread((d) => Math.min(0.94, d + 0.05));
      setSubtitle('От звонка фигура дёрнулась и пошла помехами… ЭТО ДВОЙНИК!');
    } else if (enc.kind === 'human') {
      setSubtitle('Человек вздрогнул и помахал рукой: «Я здесь! Не закрывай!»');
    } else {
      setSubtitle('Звон эхом прошёл по пустому коридору.');
    }
  }, [triggerShapeshifterMorph]);

  const handleToggleFlashlight = useCallback(() => {
    horrorAudio.unlock();
    setFlashlightOn((prev) => {
      const next = !prev;
      horrorAudio.playFlashlightClick(next);
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    horrorAudio.unlock();
    setMuted((prev) => {
      const next = !prev;
      horrorAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleReturnMenu = useCallback(() => {
    clearTimers();
    setDoorsOpen(false);
    setEndingId(null);
    setSyncedPhase('TITLE');
  }, [clearTimers, setSyncedPhase]);

  // Preload all corridor backgrounds & characters
  useEffect(() => {
    Object.values(BACKGROUNDS).forEach((bg) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = bg.src;
      img.onload = () => {
        bgCacheRef.current[bg.mode] = img;
        if (bg.mode === 'lobby') {
          rendererRef.current?.setBackgroundImage(img);
        }
      };
    });
    Object.values(CHARACTERS).forEach((char) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = char.src;
      img.onload = () => {
        charCacheRef.current[char.key] = img;
      };
    });
  }, []);

  useEffect(() => {
    animRef.current.flashlightOn = flashlightOn;
    animRef.current.dread = dread;
    horrorAudio.updateAtmosphere(animRef.current.mode, dread, phase === 'DESCENDING');
  }, [flashlightOn, dread, phase, floorNumber]);

  // 60 FPS WebGL2 render + physics loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    if (!canvas || !viewport) return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    animRef.current.reducedMotion = mq.matches;

    const renderer = new WebGLHorrorRenderer(canvas);
    rendererRef.current = renderer;

    const initBg = bgCacheRef.current.lobby;
    if (initBg) renderer.setBackgroundImage(initBg);

    const resize = () => {
      const rect = viewport.getBoundingClientRect();
      renderer.resize(rect.width, rect.height);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(viewport);

    let rafId = 0;
    let lastTime = performance.now();
    let lastUiUpdate = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) * 0.001);
      lastTime = now;

      const s = animRef.current;
      s.doorOpenCurrent += (s.doorOpenTarget - s.doorOpenCurrent) * Math.min(1, dt * 4.2);
      s.glitchSpike = Math.max(0, s.glitchSpike - dt * 2.1);
      s.blackout = Math.max(0, s.blackout - dt * 1.45);
      s.ripplePulse = Math.max(0, s.ripplePulse - dt * 0.75);

      if (s.primaryChar.revealGlitch > 0) {
        s.primaryChar.revealGlitch = Math.max(0, s.primaryChar.revealGlitch - dt * 0.85);
      }

      if (phaseRef.current === 'DESCENDING') {
        s.shakeMag = Math.max(s.shakeMag, 0.24);
      } else {
        s.shakeMag = Math.max(0, s.shakeMag - dt * 2.4);
      }
      s.shakeX = (Math.random() * 2 - 1) * s.shakeMag;
      s.shakeY = (Math.random() * 2 - 1) * s.shakeMag;

      const enc = encounterRef.current;
      if (enc && phaseRef.current === 'ENCOUNTER') {
        const elapsed = now - phaseStartTimeRef.current;
        const pct = Math.min(1, elapsed / enc.approachDurationMs);

        // Midway blackout power surge
        if (enc.blackoutMidway && !blackoutDoneRef.current && pct > 0.36) {
          blackoutDoneRef.current = true;
          s.blackout = 0.88;
          s.glitchSpike = 0.36;
          horrorAudio.playMetalThud(0, 0.4, 0.3);
        }

        // Shapeshifter late reveal!
        if (enc.kind === 'shapeshifter' && !morphedRef.current && pct > 0.46) {
          triggerShapeshifterMorph(enc);
        }

        if (s.primaryChar.active) {
          s.primaryChar.progress = 0.08 + pct * 0.92;
          s.primaryChar.walkPhase += dt * (enc.kind === 'chase' ? 2.45 : 1.38);
          if ((enc.kind === 'mimic' || morphedRef.current) && s.flashlightOn && pct > 0.28) {
            if (Math.random() < 0.045) s.primaryChar.revealGlitch = 0.42;
          }
        }

        if (enc.kind === 'chase' && s.chaserChar.active) {
          s.chaserChar.progress = Math.max(0, pct * 0.78 - 0.08);
          s.chaserChar.walkPhase += dt * 2.75;
        }

        if (now - lastUiUpdate > 60) {
          setApproachUiPct(Math.round(pct * 100));
          lastUiUpdate = now;
        }

        if (pct >= 1) {
          if (enc.kind === 'human') {
            clearTimers();
            horrorAudio.playButtonClick();
            savedRef.current += 1;
            setSavedCount(savedRef.current);
            clearedRef.current += 1;
            setFloorsCleared(clearedRef.current);
            setDread((d) => Math.max(0.1, d - 0.06));
            s.primaryChar = { ...INACTIVE_CHAR };
            setSubtitle(enc.savedLine ?? 'Человек забежал в лифт!');
            setSyncedPhase('RESOLVING');
            horrorAudio.playDoorSlide(false);
            setDoorsOpen(false);
            s.doorOpenTarget = 0;
            schedule(() => descendToEncounter(encounterIdxRef.current + 1), 1250);
          } else if (enc.kind === 'chase' && enc.chaser) {
            savedRef.current += 1;
            setSavedCount(savedRef.current);
            horrorAudio.playElevatorChime(0.1);
            const chImg = charCacheRef.current[enc.chaser];
            if (chImg) renderer.setPrimaryCharacterImage(chImg);
            s.primaryChar = {
              active: true,
              progress: 0.72,
              offsetX: 0.02,
              walkPhase: 0,
              isMimic: true,
              revealGlitch: 0.55,
              lungeScale: 0,
              keyThreshold: CHARACTERS[enc.chaser].keyThreshold,
            };
            s.chaserChar = { ...INACTIVE_CHAR };
            setSubtitle('ОН ВНУТРИ! ЖМИ «ЗАКР» [ПРОБЕЛ] ПРЯМО СЕЙЧАС!');
            setSyncedPhase('CHASE_GRACE');
            graceStartTimeRef.current = now;
          } else if (enc.kind === 'shapeshifter' && enc.morphInto) {
            triggerCaughtJumpscare(enc.morphInto);
          } else if (enc.kind === 'mimic' && enc.character) {
            triggerCaughtJumpscare(enc.character);
          } else if (enc.kind === 'empty') {
            clearTimers();
            clearedRef.current += 1;
            setFloorsCleared(clearedRef.current);
            horrorAudio.playMetalThud(0.1, 0.55, 0.25);
            s.shakeMag = 0.6;
            setSubtitle('Шаги стихли прямо у порога… двери закрываются.');
            setSyncedPhase('RESOLVING');
            horrorAudio.playDoorSlide(false);
            setDoorsOpen(false);
            s.doorOpenTarget = 0;
            schedule(() => descendToEncounter(encounterIdxRef.current + 1), 1250);
          }
        }
      } else if (enc && phaseRef.current === 'CHASE_GRACE' && enc.chaser) {
        const graceMs = enc.chaserDelayMs ?? 1400;
        const pct = Math.min(1, (now - graceStartTimeRef.current) / graceMs);
        s.primaryChar.progress = 0.72 + pct * 0.28;
        s.primaryChar.walkPhase += dt * 3.4;
        s.primaryChar.revealGlitch = 0.35 + pct * 0.55;
        if (now - lastUiUpdate > 40) {
          setApproachUiPct(Math.round(pct * 100));
          lastUiUpdate = now;
        }
        if (pct >= 1) {
          triggerCaughtJumpscare(enc.chaser);
        }
      }

      renderer.render({
        pointerX: s.pointerX,
        pointerY: s.pointerY,
        flashlightOn: s.flashlightOn,
        flashlightPower: s.flashlightPower,
        dread: s.dread,
        glitchSpike: s.glitchSpike,
        blackout: s.blackout,
        shakeX: s.shakeX,
        shakeY: s.shakeY,
        mode: s.mode,
        doorOpen: s.doorOpenCurrent,
        ripplePulse: s.ripplePulse,
        reducedMotion: s.reducedMotion,
        primaryChar: s.primaryChar,
        chaserChar: s.chaserChar,
      });

      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.dispose();
      rendererRef.current = null;
      clearTimers();
    };
  }, [clearTimers, descendToEncounter, schedule, setSyncedPhase, triggerCaughtJumpscare, triggerShapeshifterMorph]);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(rect.width, 1)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(rect.height, 1)));
    animRef.current.pointerX = nx;
    animRef.current.pointerY = ny;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current === 'TITLE' || phaseRef.current === 'ENDING') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleCloseDoors();
      } else {
        const k = e.key.toLowerCase();
        if (k === 'f' || k === 'а') handleToggleFlashlight();
        else if (k === 'e' || k === 'у') handleRingBell();
        else if (k === 'm' || k === 'ь') handleToggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCloseDoors, handleRingBell, handleToggleFlashlight, handleToggleMute]);

  const isChaseNow =
    phase === 'CHASE_GRACE' ||
    (phase === 'ENCOUNTER' && encounterRef.current?.kind === 'chase');
  const canCloseNow = phase === 'ENCOUNTER' || phase === 'CHASE_GRACE';
  const statusLabel =
    phase === 'DESCENDING'
      ? 'СПУСК'
      : phase === 'CHASE_GRACE'
      ? 'УГРОЗА'
      : doorsOpen
      ? 'ОТКР'
      : 'ЗАКР';

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-[#050607]">
      <div
        ref={viewportRef}
        onPointerMove={handlePointerMove}
        className="relative h-full flex-1 overflow-hidden bg-black cursor-crosshair"
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 block h-full w-full"
          aria-label="Вид из лифта на тёмный коридор"
        />

        {phase === 'DESCENDING' && (
          <div
            aria-hidden="true"
            className="animate-shaft-down pointer-events-none absolute inset-0 z-[5] opacity-35"
            style={{
              backgroundImage:
                'repeating-linear-gradient(180deg, rgba(255,255,255,0.035) 0px, rgba(255,255,255,0.035) 8px, transparent 8px, transparent 70px, rgba(245,158,11,0.10) 70px, rgba(245,158,11,0.10) 74px, transparent 74px, transparent 280px)',
            }}
          />
        )}

        {/* Sliding Steel Doors with Real Riveted Glass Observation Windows */}
        <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden">
          <div
            className={`absolute top-0 left-0 flex h-full w-1/2 flex-col transition-transform ease-[cubic-bezier(0.22,1,0.36,1)] ${
              doorsOpen ? 'duration-[850ms]' : 'duration-[280ms]'
            }`}
            style={{
              transform: doorsOpen ? 'translateX(-96%)' : 'translateX(0%)',
            }}
          >
            <div className="elevator-door-metal-left h-[9%] w-full shrink-0 border-r-2 border-black/90" />
            <div className="flex h-[54%] w-full shrink-0">
              <div className="elevator-door-metal-left h-full w-[22%] shrink-0" />
              <div className="relative h-full flex-1 border-[6px] border-[#111316] shadow-[inset_0_0_24px_rgba(0,0,0,0.92),0_0_0_1px_rgba(255,255,255,0.08)]">
                <div className="absolute inset-0 bg-[#0d1014]/25" />
                {phase === 'DESCENDING' && (
                  <div
                    className="animate-shaft-down absolute inset-0 opacity-75"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(180deg, rgba(16,18,22,0.88) 0px, rgba(16,18,22,0.88) 44%, rgba(165,172,180,0.16) 44%, rgba(165,172,180,0.16) 47%, transparent 47%, transparent 94%, rgba(0,0,0,0.85) 94%, rgba(0,0,0,0.85) 100%)',
                      backgroundSize: '100% 260px',
                    }}
                  />
                )}
                <div className="absolute inset-0 bg-[linear-gradient(128deg,rgba(255,255,255,0.06)_0%,transparent_28%,transparent_64%,rgba(255,255,255,0.03)_76%,transparent_100%)]" />
                <span className="absolute top-1 left-1 h-1 w-1 rounded-full bg-neutral-500/60" />
                <span className="absolute top-1 right-1 h-1 w-1 rounded-full bg-neutral-500/60" />
                <span className="absolute bottom-1 left-1 h-1 w-1 rounded-full bg-neutral-500/60" />
                <span className="absolute bottom-1 right-1 h-1 w-1 rounded-full bg-neutral-500/60" />
              </div>
              <div className="elevator-door-metal-left h-full w-[14%] shrink-0 border-r-[3px] border-black/95 shadow-[inset_-14px_0_24px_rgba(0,0,0,0.75)]" />
            </div>
            <div className="elevator-door-metal-left flex-1 w-full border-r-[3px] border-black/95 shadow-[inset_-18px_0_32px_rgba(0,0,0,0.72),inset_0_2px_0_rgba(255,255,255,0.05)]" />
          </div>

          <div
            className={`absolute top-0 right-0 flex h-full w-1/2 flex-col transition-transform ease-[cubic-bezier(0.22,1,0.36,1)] ${
              doorsOpen ? 'duration-[850ms]' : 'duration-[280ms]'
            }`}
            style={{
              transform: doorsOpen ? 'translateX(96%)' : 'translateX(0%)',
            }}
          >
            <div className="elevator-door-metal-right h-[9%] w-full shrink-0 border-l-2 border-black/90" />
            <div className="flex h-[54%] w-full shrink-0">
              <div className="elevator-door-metal-right h-full w-[14%] shrink-0 border-l-[3px] border-black/95 shadow-[inset_14px_0_24px_rgba(0,0,0,0.75)]" />
              <div className="relative h-full flex-1 border-[6px] border-[#111316] shadow-[inset_0_0_24px_rgba(0,0,0,0.92),0_0_0_1px_rgba(255,255,255,0.08)]">
                <div className="absolute inset-0 bg-[#0d1014]/25" />
                {phase === 'DESCENDING' && (
                  <div
                    className="animate-shaft-down absolute inset-0 opacity-75"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(180deg, rgba(16,18,22,0.88) 0px, rgba(16,18,22,0.88) 44%, rgba(165,172,180,0.16) 44%, rgba(165,172,180,0.16) 47%, transparent 47%, transparent 94%, rgba(0,0,0,0.85) 94%, rgba(0,0,0,0.85) 100%)',
                      backgroundSize: '100% 260px',
                    }}
                  />
                )}
                <div className="absolute inset-0 bg-[linear-gradient(128deg,rgba(255,255,255,0.05)_0%,transparent_32%,transparent_66%,rgba(255,255,255,0.035)_78%,transparent_100%)]" />
                <span className="absolute top-1 left-1 h-1 w-1 rounded-full bg-neutral-500/60" />
                <span className="absolute top-1 right-1 h-1 w-1 rounded-full bg-neutral-500/60" />
                <span className="absolute bottom-1 left-1 h-1 w-1 rounded-full bg-neutral-500/60" />
                <span className="absolute bottom-1 right-1 h-1 w-1 rounded-full bg-neutral-500/60" />
              </div>
              <div className="elevator-door-metal-right h-full w-[22%] shrink-0" />
            </div>
            <div className="elevator-door-metal-right flex-1 w-full border-l-[3px] border-black/95 shadow-[inset_18px_0_32px_rgba(0,0,0,0.72),inset_0_2px_0_rgba(255,255,255,0.05)]" />
          </div>

          <div className="absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-black via-[#121417]/90 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-black via-[#121417]/90 to-transparent" />
        </div>

        {phase !== 'TITLE' && phase !== 'ENDING' && phase !== 'VOLGA' && (
          <header className="pointer-events-auto absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-4 bg-gradient-to-b from-black/80 via-black/35 to-transparent px-5 py-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium text-neutral-400">
                <span className="font-mono-tech text-amber-300/90">
                  Этаж {fmtFloor(floorNumber)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{activeModeLabel}</span>
                {selectedMode === 'endless' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tech text-neutral-300">
                      Пройдено: {floorsCleared}
                    </span>
                  </>
                )}
              </div>
              <div className="font-display text-lg font-semibold tracking-wide text-neutral-100">
                Последний Лифт
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Включить звук' : 'Выключить звук'}
                className="flex h-10 w-10 items-center justify-center rounded-md border border-white/10 bg-black/55 text-neutral-200 transition-colors hover:border-white/30 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleReturnMenu}
                aria-label="Вернуться к выбору режима"
                className="flex h-10 w-10 items-center justify-center rounded-md border border-white/10 bg-black/55 text-neutral-200 transition-colors hover:border-white/30 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </header>
        )}

        {phase !== 'TITLE' && phase !== 'ENDING' && phase !== 'JUMPSCARE' && phase !== 'VOLGA' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-3 bg-gradient-to-t from-black/92 via-black/55 to-transparent px-6 pb-6 pt-14">
            {canCloseNow && (
              <div className="h-1 w-full max-w-sm overflow-hidden rounded-full bg-white/15">
                <div
                  className={`h-full transition-all duration-75 ${
                    phase === 'CHASE_GRACE'
                      ? 'bg-red-500'
                      : approachUiPct > 72
                      ? 'bg-amber-400'
                      : 'bg-neutral-200/85'
                  }`}
                  style={{ width: `${approachUiPct}%` }}
                />
              </div>
            )}

            {subtitle && (
              <p
                className={`max-w-2xl text-center text-sm font-medium leading-relaxed drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] sm:text-base ${
                  phase === 'CHASE_GRACE' ? 'text-red-200 font-semibold' : 'text-[#f2efe8]'
                }`}
              >
                {subtitle}
              </p>
            )}
          </div>
        )}
      </div>

      {phase !== 'TITLE' && phase !== 'ENDING' && phase !== 'VOLGA' && (
        <ElevatorPanel
          floorNumber={floorNumber}
          statusLabel={statusLabel}
          doorsOpen={doorsOpen}
          canCloseNow={canCloseNow}
          savedCount={savedCount}
          totalHumans={totalHumans}
          leftBehindCount={leftBehindCount}
          flashlightOn={flashlightOn}
          isChase={isChaseNow}
          dread={dread}
          onCloseDoors={handleCloseDoors}
          onToggleFlashlight={handleToggleFlashlight}
          onRingBell={handleRingBell}
        />
      )}

      {phase === 'VOLGA' && (
        <VolgaEscapeGame
          onMenu={handleReturnMenu}
          onWin={() => {
            setUnlockedEndings((prev) =>
              prev.includes('all_saved') ? prev : [...prev, 'all_saved']
            );
          }}
          onCaught={() => {}}
        />
      )}

      {phase === 'TITLE' && (
        <TitleScreen
          selectedMode={selectedMode}
          unlockedEndings={unlockedEndings}
          endlessBest={endlessBest}
          onSelectMode={setSelectedMode}
          onStart={() => startRun(selectedMode)}
        />
      )}

      {phase === 'ENDING' && endingId && (
        <EndingModal
          endingId={endingId}
          unlockedEndings={unlockedEndings}
          savedCount={savedCount}
          totalHumans={totalHumans}
          leftBehindCount={leftBehindCount}
          mimicsBlocked={mimicsBlocked}
          reachedFloor={floorNumber}
          floorsCleared={floorsCleared}
          onMenu={handleReturnMenu}
          onRestart={() => startRun(selectedMode)}
        />
      )}
    </div>
  );
}
