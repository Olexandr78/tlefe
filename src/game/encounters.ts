import type { FloorAtmosphereMode } from '../engine/webglHorrorRenderer';

export type GameModeId = 'story' | 'full50' | 'endless' | 'volga';

export type CharacterKey =
  | 'worker'
  | 'girl'
  | 'guard'
  | 'mimic_tall'
  | 'mimic_photo'
  | 'mimic_hands';

export type EncounterKind = 'human' | 'mimic' | 'chase' | 'empty' | 'shapeshifter';

export type EndingId = 'all_saved' | 'escaped_alone' | 'caught';

export interface CharacterAsset {
  key: CharacterKey;
  src: string;
  keyThreshold: number;
  label: string;
}

export const CHARACTERS: Record<CharacterKey, CharacterAsset> = {
  worker: {
    key: 'worker',
    src: `${import.meta.env.BASE_URL}src/assets/images/char_human_worker_1798710727142.jpg`,
    keyThreshold: 0.045,
    label: 'Сотрудник с портфелем',
  },
  girl: {
    key: 'girl',
    src: `${import.meta.env.BASE_URL}src/assets/images/char_human_girl_1798710727029.jpg`,
    keyThreshold: 0.045,
    label: 'Жительница дома',
  },
  guard: {
    key: 'guard',
    src: `${import.meta.env.BASE_URL}src/assets/images/char_human_guard_1798710729713.jpg`,
    keyThreshold: 0.045,
    label: 'Ночной охранник',
  },
  mimic_tall: {
    key: 'mimic_tall',
    src: `${import.meta.env.BASE_URL}src/assets/images/char_mimic_tall_1798710728951.jpg`,
    keyThreshold: 0.05,
    label: 'Длинный двойник',
  },
  mimic_photo: {
    key: 'mimic_photo',
    src: `${import.meta.env.BASE_URL}src/assets/images/char_mimic_photo_1798710728618.jpg`,
    keyThreshold: 0.135,
    label: 'Двойник с фото-маской',
  },
  mimic_hands: {
    key: 'mimic_hands',
    src: `${import.meta.env.BASE_URL}src/assets/images/char_mimic_hands_1798710729261.jpg`,
    keyThreshold: 0.055,
    label: 'Тень с лишними руками',
  },
};

export interface FloorBackground {
  mode: FloorAtmosphereMode;
  src: string;
  label: string;
}

export const BACKGROUNDS: Record<FloorAtmosphereMode, FloorBackground> = {
  lobby: {
    mode: 'lobby',
    src: `${import.meta.env.BASE_URL}src/assets/images/floor_12_lobby_1798710426503.jpg`,
    label: 'Офисный коридор',
  },
  archive: {
    mode: 'archive',
    src: `${import.meta.env.BASE_URL}src/assets/images/floor_07_archive_1798710427003.jpg`,
    label: 'Архив кассет',
  },
  garage: {
    mode: 'garage',
    src: `${import.meta.env.BASE_URL}src/assets/images/floor_04_garage_1798710429611.jpg`,
    label: 'Затопленный уровень',
  },
  mirrors: {
    mode: 'mirrors',
    src: `${import.meta.env.BASE_URL}src/assets/images/floor_01_mirrors_1798710427932.jpg`,
    label: 'Больничное крыло',
  },
  machinery: {
    mode: 'machinery',
    src: `${import.meta.env.BASE_URL}src/assets/images/floor_b3_machinery_1798710428081.jpg`,
    label: 'Технический этаж',
  },
  void: {
    mode: 'void',
    src: `${import.meta.env.BASE_URL}src/assets/images/floor_void_finale_1798710428671.jpg`,
    label: 'Нижний переход',
  },
};

export interface FloorEncounter {
  floor: number; // positive for 50..01, 0 or negative for B01, B02... in endless
  kind: EncounterKind;
  bg: FloorAtmosphereMode;
  character?: CharacterKey;
  morphInto?: CharacterKey; // for late-reveal shapeshifter mimics!
  chaser?: CharacterKey;
  approachDurationMs: number;
  chaserDelayMs?: number;
  line: string;
  savedLine?: string;
  closedOnHumanLine?: string;
  closedOnMimicLine?: string;
  audioHint: 'footstep' | 'whisper' | 'wet' | 'creak';
  flipX?: boolean;
  shadowOnly?: boolean;
  blackoutMidway?: boolean;
  tintMode?: number;
  radioTwist?: string;
}

const HUMAN_KEYS: CharacterKey[] = ['worker', 'girl', 'guard'];
const MIMIC_KEYS: CharacterKey[] = ['mimic_tall', 'mimic_photo', 'mimic_hands'];
const ALL_BGS: FloorAtmosphereMode[] = [
  'lobby',
  'archive',
  'garage',
  'mirrors',
  'machinery',
  'void',
];

const HUMAN_LINES: string[] = [
  '«Пожалуйста, не закрывайте! Я настоящий… Посветите на лицо!»',
  '«Слава богу, лифт остановился! Возьмите меня вниз!»',
  '«Держите створку! На этом этаже выбило пробки!»',
  '«Я с третьего кабинета… Пожалуйста, не оставляйте меня здесь!»',
  '«Проверь мои руки — я живой! Только не жми ЗАКР!»',
  '«На лестнице кто-то дышит… Мне нужно на первый!»',
  '«Я слышал звонок лифта сквозь стены. Пожалуйста, впусти!»',
  '«У меня нет никакой маски! Это я, ночная смена!»',
];

const MIMIC_LINES: string[] = [
  '«Пр…ивет. Открой… лифт. Мне нужно… вниз…»',
  '«Я ваш коллега. Видите, я улыбаюсь. Впустите меня.»',
  '«Мне… очень холодно… Дай мне одну руку…»',
  '«Эвакуация отменена. Просто оставь двери открытыми.»',
  '«Мы уже приехали. Выходи… я подержу двери…»',
  '«Зачем ты держишь палец на кнопке? Я же такой… как ты…»',
  '«Не свети мне в глаза… мне не нравится свет…»',
  '«Я потерял… своё лицо… можно я возьму… твоё?»',
];

const SHAPESHIFTER_LINES: string[] = [
  '«Держи двери, я человек! Подожди… почему лампы мигают?..»',
  '«Эй, открой быстрее! У меня… просто… странный голос сегодня…»',
  '«Я настоящий… да… точно настоящий… не нажимай звонок…»',
  '«Спаси меня, я с верхнего этажа… НЕ СВЕТИ НА ШЕЮ!»',
];

const CHASE_LINES: string[] = [
  'ПОГОНЯ! «ДЕРЖИ ДВЕРИ!! ОН ПРЯМО ЗА МНОЙ!!» — впусти и ЖМИ ЗАКР!',
  'ПОГОНЯ! «БЫСТРЕЕ!! ВПУСТИ МЕНЯ И СРАЗУ ЗАКРЫВАЙ!!»',
  'ПОГОНЯ! «НЕ ОСТАВЛЯЙ МЕНЯ! ОНО УЖЕ У ПОРОГА!!»',
];

const RADIO_TWISTS: Record<number, string> = {
  40: 'РАЦИЯ [40]: «Внимание всем кабинам: на 40-м этаже связь с охраной прервана. Не доверяйте тем, кто не моргает.»',
  30: 'РАЦИЯ [30]: «Помехи… это архив VHS. Кто-то включил перезапись плёнки 1994 года. Вы не первый лифтёр!»',
  20: 'РАЦИЯ [20]: «В здании больше 15 голосов… но реальных людей осталось меньше. Кто-то копирует ваших пассажиров.»',
  10: 'РАЦИЯ [10]: «ПОВОРОТ: в шахте пропал сигнал сверху. Этажи 50–11 больше не существуют — вы едете сквозь память.»',
  5: 'РАЦИЯ [05]: «Последний рывок! Почти у земли… Если хоть один двойник зайдёт, двери снова откроются на 50-м.»',
};

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Story Mode (Compact 14 curated stops from 50 -> 01, 8 humans)
 */
export function buildStoryRun(): FloorEncounter[] {
  return [
    {
      floor: 48,
      kind: 'human',
      bg: 'lobby',
      character: 'worker',
      approachDurationMs: 5600,
      line: '«Пожалуйста, не закрывайте! Я настоящий… Проверяй лицо и руки фонариком!»',
      savedLine: 'Сотрудник забежал внутрь: «Спасибо! Говорят, в здании ходят двойники…»',
      closedOnHumanLine: 'Глухой стук в стальную дверь: «Эй! Я же человек! Не оставляй меня здесь!»',
      audioHint: 'footstep',
    },
    {
      floor: 44,
      kind: 'mimic',
      bg: 'lobby',
      character: 'mimic_tall',
      approachDurationMs: 5400,
      line: '«Пр…ивет. Открой… лифт. Мне нужно… вниз…»',
      closedOnMimicLine: 'БАМ! Что-то длинное с грохотом врезалось в закрытые двери!',
      audioHint: 'creak',
    },
    {
      floor: 39,
      kind: 'human',
      bg: 'mirrors',
      character: 'girl',
      approachDurationMs: 5200,
      line: '«Слава богу, лифт остановился! Можно с вами до первого этажа?»',
      savedLine: 'Девушка перевела дыхание: «Я слышала шаги с этажа выше…»',
      closedOnHumanLine: 'Тихий крик за дверью оборвался вместе с эхом шагов.',
      audioHint: 'footstep',
    },
    {
      floor: 34,
      kind: 'mimic',
      bg: 'archive',
      character: 'mimic_photo',
      approachDurationMs: 5000,
      line: '«Я ваш коллега. Видите, я улыбаюсь. Пожалуйста, впустите меня.»',
      closedOnMimicLine: 'Снаружи послышался сухой треск бумаги и резкий удар по стеклу!',
      audioHint: 'whisper',
    },
    {
      floor: 29,
      kind: 'human',
      bg: 'lobby',
      character: 'guard',
      approachDurationMs: 4900,
      line: '«Держи двери, парень! Рация только что сама поймала какой-то странный сигнал!»',
      savedLine: 'Охранник вытер лоб: «Не верь тем, кто прячет лицо! И нажимай звонок, если сомневаешься!»',
      closedOnHumanLine: 'По рации сквозь помехи раздалось: «Зря ты меня бросил…»',
      audioHint: 'footstep',
    },
    {
      floor: 24,
      kind: 'chase',
      bg: 'lobby',
      character: 'girl',
      chaser: 'mimic_tall',
      approachDurationMs: 3600,
      chaserDelayMs: 1450,
      line: 'ПОГОНЯ! «ДЕРЖИ ДВЕРИ!! ОН ПРЯМО ЗА МНОЙ!!» — впусти её и ЖМИ ЗАКР!',
      savedLine: 'Ты успел захлопнуть двери прямо перед лицом твари! Девушка в безопасности!',
      closedOnHumanLine: 'Ты закрыл двери слишком рано… Девушка не успела!',
      closedOnMimicLine: 'Сталь задрожала от бешеного удара снаружи!',
      audioHint: 'footstep',
    },
    {
      floor: 19,
      kind: 'empty',
      bg: 'garage',
      approachDurationMs: 4400,
      line: 'На этаже никого нет… но по чёрной воде кто-то бежит прямо к лифту!',
      closedOnMimicLine: 'Хорошая реакция — тяжёлый всплеск врезался в закрытую створку.',
      audioHint: 'wet',
    },
    {
      floor: 15,
      kind: 'shapeshifter',
      bg: 'archive',
      character: 'worker',
      morphInto: 'mimic_hands',
      approachDurationMs: 5200,
      line: '«Держи двери, я настоящий!.. Подожди… не нажимай звонок…»',
      closedOnMimicLine: 'ПОВОРОТ! Это был перевёртыш — он сбросил облик прямо перед дверью!',
      audioHint: 'whisper',
    },
    {
      floor: 12,
      kind: 'human',
      bg: 'mirrors',
      character: 'worker',
      approachDurationMs: 4800,
      line: '«Подождите! Там погасли все лампы! Посветите мне на лицо, я живой!»',
      savedLine: '«Слышите? Диспетчер сказал, что эвакуация закончилась ещё вчера…»',
      closedOnHumanLine: 'Он колотил в двери, пока свет в коридоре не погас навсегда.',
      audioHint: 'footstep',
    },
    {
      floor: 8,
      kind: 'mimic',
      bg: 'garage',
      character: 'mimic_photo',
      shadowOnly: true,
      blackoutMidway: true,
      approachDurationMs: 4500,
      line: '«Всё в порядке. Эвакуация отменена. Просто оставь двери открытыми.»',
      closedOnMimicLine: 'Мокрый рывок сотряс всю кабину! Свет мигнул красным.',
      audioHint: 'wet',
    },
    {
      floor: 5,
      kind: 'human',
      bg: 'machinery',
      character: 'guard',
      approachDurationMs: 4700,
      line: '«ПОСЛЕДНИЙ ТРОС! Поворот: это не эвакуация — лифт проверяет, кого выпустить наружу!»',
      savedLine: '«Осталось всего несколько этажей. Держи палец на кнопке!»',
      closedOnHumanLine: 'Из машинного отделения донёсся крик, перекрытый грохотом шестерён.',
      audioHint: 'creak',
    },
    {
      floor: 3,
      kind: 'chase',
      bg: 'archive',
      character: 'worker',
      chaser: 'mimic_hands',
      approachDurationMs: 3400,
      chaserDelayMs: 1350,
      line: 'ПОГОНЯ! «БЫСТРЕЕ!! ВПУСТИ МЕНЯ И СРАЗУ ЗАКРЫВАЙ!!»',
      savedLine: 'ВСПЫШКА! Ты захлопнул двери за долю секунды до когтей!',
      closedOnHumanLine: 'Твоя рука дрогнула — он не успел добежать до порога.',
      closedOnMimicLine: 'Кабина дёрнулась вниз — тварь осталась в темноте!',
      audioHint: 'whisper',
    },
    {
      floor: 2,
      kind: 'mimic',
      bg: 'mirrors',
      character: 'mimic_tall',
      flipX: true,
      tintMode: 1,
      approachDurationMs: 4200,
      line: '«Мы уже… приехали. Выходи… я подержу двери…»',
      closedOnMimicLine: 'Тварь врезалась в створку! Снизу уже виден первый этаж!',
      audioHint: 'creak',
    },
    {
      floor: 1,
      kind: 'human',
      bg: 'void',
      character: 'girl',
      approachDurationMs: 5200,
      line: '«Пожалуйста… это первый этаж! Впереди свет! Не закрывай дверь перед выходом!»',
      savedLine: 'Она улыбнулась и показала на тёплый выход. Вы доехали до конца!',
      closedOnHumanLine: 'Двери захлопнулись на самом последнем этаже…',
      audioHint: 'footstep',
    },
  ];
}

/**
 * FULL 50-FLOOR CAMPAIGN (Every major stop from 50 down to 01 — 50 total floors, 15 humans,
 * chases, shapeshifters, blackout mimics, mirror twins, empty fake-outs & radio twists!)
 */
export function buildFull50Run(): FloorEncounter[] {
  const encounters: FloorEncounter[] = [];
  // Choose 15 guaranteed human floors spread across 50 -> 1
  const humanFloors = new Set([49, 46, 42, 38, 35, 31, 27, 24, 20, 16, 13, 9, 6, 3, 1]);
  const chaseFloors = new Set([38, 24, 13, 3]);
  const emptyFloors = new Set([44, 33, 22, 11]);
  const shifterFloors = new Set([36, 26, 18, 10, 4]);

  for (let floor = 50; floor >= 1; floor -= 1) {
    // Give 50 a calm dramatic opening, and make 36 stops across 50 -> 1 (every floor clicks past!)
    const isMajor =
      humanFloors.has(floor) ||
      emptyFloors.has(floor) ||
      shifterFloors.has(floor) ||
      floor in RADIO_TWISTS ||
      floor % 2 === 0 ||
      floor <= 7;

    if (!isMajor) continue;

    const bg = ALL_BGS[(50 - floor) % ALL_BGS.length];
    const progress = (50 - floor) / 49; // 0..1 gets faster & scarier!
    const speedFactor = 1 - progress * 0.28;
    const radioTwist = RADIO_TWISTS[floor];

    if (chaseFloors.has(floor)) {
      encounters.push({
        floor,
        kind: 'chase',
        bg,
        character: pick(HUMAN_KEYS),
        chaser: pick(MIMIC_KEYS),
        approachDurationMs: Math.round(3700 * speedFactor),
        chaserDelayMs: Math.round(1500 - progress * 250),
        line: radioTwist ?? pick(CHASE_LINES),
        savedLine: 'Успел захлопнуть двери прямо перед лицом преследователя!',
        closedOnHumanLine: 'Ты закрыл слишком рано — человек не успел забежать!',
        closedOnMimicLine: 'Удар сотряс всю кабину, но сталь выдержала!',
        audioHint: bg === 'garage' ? 'wet' : 'footstep',
        blackoutMidway: floor <= 13,
      });
    } else if (humanFloors.has(floor)) {
      encounters.push({
        floor,
        kind: 'human',
        bg: floor === 1 ? 'void' : bg,
        character: floor === 1 ? 'girl' : pick(HUMAN_KEYS),
        approachDurationMs: Math.round(5200 * speedFactor),
        line:
          floor === 1
            ? '«ПОСЛЕДНИЙ ЭТАЖ! Это рассвет… Не закрывай дверь перед выходом!»'
            : radioTwist ?? pick(HUMAN_LINES),
        savedLine:
          floor === 1
            ? 'Вы спасли всех, кто был на этом этаже!'
            : 'Пассажир забежал в лифт и тяжело вздохнул.',
        closedOnHumanLine: 'Дверь захлопнулась прямо перед живым человеком…',
        audioHint: bg === 'garage' ? 'wet' : 'footstep',
      });
    } else if (shifterFloors.has(floor)) {
      encounters.push({
        floor,
        kind: 'shapeshifter',
        bg,
        character: pick(HUMAN_KEYS),
        morphInto: pick(MIMIC_KEYS),
        approachDurationMs: Math.round(5100 * speedFactor),
        line: radioTwist ?? pick(SHAPESHIFTER_LINES),
        closedOnMimicLine: 'ПЕРЁВЁРТЫШ! Он сбросил человеческое лицо прямо перед захлопыванием!',
        audioHint: 'whisper',
        tintMode: 1,
        blackoutMidway: true,
      });
    } else if (emptyFloors.has(floor)) {
      encounters.push({
        floor,
        kind: 'empty',
        bg,
        approachDurationMs: Math.round(4200 * speedFactor),
        line:
          radioTwist ??
          'Коридор пуст… но в темноте раздаются стремительные шаги прямо к лифту!',
        closedOnMimicLine: 'Сильный глухой удар снаружи. Хорошо, что перестраховался!',
        audioHint: bg === 'garage' ? 'wet' : 'creak',
      });
    } else {
      const mKey = pick(MIMIC_KEYS);
      encounters.push({
        floor,
        kind: 'mimic',
        bg,
        character: mKey,
        approachDurationMs: Math.round(4800 * speedFactor),
        line: radioTwist ?? pick(MIMIC_LINES),
        closedOnMimicLine: 'БАМ! Двойник врезался в закрытую створку и растворился в шахте!',
        audioHint: bg === 'garage' ? 'wet' : mKey === 'mimic_tall' ? 'creak' : 'whisper',
        flipX: Math.random() < 0.45,
        shadowOnly: Math.random() < 0.35,
        blackoutMidway: floor <= 25 && Math.random() < 0.4,
        tintMode: Math.random() < 0.4 ? (Math.random() < 0.5 ? 1 : 2) : 0,
      });
    }
  }

  return encounters;
}

/**
 * Generate a single escalating random encounter for Endless Abyss mode (never stops!)
 */
export function generateEndlessEncounter(stepIndex: number): FloorEncounter {
  const floor = 50 - stepIndex; // smoothly goes 50..1, then 0, -1, -2...
  const bg = ALL_BGS[stepIndex % ALL_BGS.length];
  const diff = Math.min(1, stepIndex / 45);
  const speed = 1 - diff * 0.42;

  const roll = Math.random();
  if (roll < 0.36) {
    return {
      floor,
      kind: 'human',
      bg,
      character: pick(HUMAN_KEYS),
      approachDurationMs: Math.max(2500, Math.round(4900 * speed)),
      line: pick(HUMAN_LINES),
      savedLine: 'Выжил! Едем глубже…',
      closedOnHumanLine: 'Ты закрыл дверь перед человеком…',
      audioHint: bg === 'garage' ? 'wet' : 'footstep',
    };
  }
  if (roll < 0.56) {
    return {
      floor,
      kind: 'chase',
      bg,
      character: pick(HUMAN_KEYS),
      chaser: pick(MIMIC_KEYS),
      approachDurationMs: Math.max(2200, Math.round(3500 * speed)),
      chaserDelayMs: Math.max(850, Math.round(1450 * speed)),
      line: pick(CHASE_LINES),
      savedLine: 'Почти зацепило! Дверь успела закрыться!',
      closedOnHumanLine: 'Слишком рано! Беглец остался снаружи!',
      closedOnMimicLine: 'Успел!',
      audioHint: 'footstep',
      blackoutMidway: stepIndex > 8 && Math.random() < 0.4,
    };
  }
  if (roll < 0.72) {
    return {
      floor,
      kind: 'shapeshifter',
      bg,
      character: pick(HUMAN_KEYS),
      morphInto: pick(MIMIC_KEYS),
      approachDurationMs: Math.max(2600, Math.round(4900 * speed)),
      line: pick(SHAPESHIFTER_LINES),
      closedOnMimicLine: 'Раскусил перевёртыша!',
      audioHint: 'whisper',
      tintMode: 1,
      blackoutMidway: true,
    };
  }
  return {
    floor,
    kind: 'mimic',
    bg,
    character: pick(MIMIC_KEYS),
    approachDurationMs: Math.max(2400, Math.round(4600 * speed)),
    line: pick(MIMIC_LINES),
    closedOnMimicLine: 'Двойник остановлен!',
    audioHint: bg === 'garage' ? 'wet' : 'creak',
    flipX: Math.random() < 0.5,
    shadowOnly: Math.random() < 0.35,
    tintMode: Math.random() < 0.5 ? 2 : 0,
  };
}

export interface EndingInfo {
  id: EndingId;
  title: string;
  tag: string;
  summary: string;
  twist: string;
}

export const ENDINGS: Record<EndingId, EndingInfo> = {
  all_saved: {
    id: 'all_saved',
    title: 'Все спасены',
    tag: 'Истинный финал',
    summary:
      'На табло загорелось «01». Стальные двери открылись навстречу холодному рассветному воздуху, и все выжившие вышли наружу целыми и невредимыми.',
    twist:
      'Уже на улице вы обернулись: старая рация в лифте тихо щёлкнула, и на кнопке «50» зажглась лампочка. Смена перешла кому-то другому…',
  },
  escaped_alone: {
    id: 'escaped_alone',
    title: 'Ты спас только себя',
    tag: 'Мрачный финал',
    summary:
      'Лифт благополучно доехал до первого этажа. Вы остались живы — но страх заставил вас захлопнуть двери перед живыми людьми.',
    twist:
      'В тишине холла сквозь закрытую шахту всё ещё слышен глухой стук и чьи-то голоса, зовущие лифт обратно наверх…',
  },
  caught: {
    id: 'caught',
    title: 'Ошибка на этаже',
    tag: 'Лифт захвачен',
    summary:
      'Двери не успели закрыться. Двойник переступил порог кабины — свет мгновенно погас, и счётчик этажей бешено побежал обратно к 50-му.',
    twist:
      'Внимательно смотри в лицо и на руки каждого, кто подходит из темноты — перевёртыши умеют притворяться людьми и меняют облик прямо на ходу!',
  },
};
