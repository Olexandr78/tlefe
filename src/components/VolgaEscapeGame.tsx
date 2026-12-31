import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, RotateCcw, ArrowLeft, ArrowRight, Flame, Radio, ArrowDown, ArrowUp } from 'lucide-react';
import { horrorAudio } from '../engine/horrorAudio';
import {
  WebGL3DWorld,
  MeshBuilder,
  mat4Identity,
  mat4Model,
  mat4Perspective,
  mat4LookAt,
  mat4Multiply,
  type PointLight3D,
  type Vec3,
  type GpuMesh,
} from '../engine/webgl3dWorld';
import { buildCityAndHighwayWorld, clampToRoadGrid, type TrafficSpawn } from '../game/cityMap';
import { CHARACTERS, BACKGROUNDS } from '../game/encounters';
import { EscapeSprintStage } from './EscapeSprintStage';
import { GpsNavigator, type GpsState } from './GpsNavigator';

interface VolgaEscapeGameProps {
  onMenu: () => void;
  onWin: (stats: { timeSec: number; topSpeed: number; dodged: number }) => void;
  onCaught: (stats: { distanceLeft: number; topSpeed: number; dodged: number }) => void;
}

type VolgaStage = 'CUTSCENE_STAIRS' | 'ESCAPE_RUN' | 'CUTSCENE_CAR' | 'DRIVE';
type PoliceState = 'none' | 'chasing' | 'told' | 'escort' | 'cleared';

interface Pickup3D {
  x: number;
  z: number;
  taken: boolean;
}

interface TrafficState extends TrafficSpawn {
  meshIdx: number;
  nearMissed: boolean;
}

const TOTAL_ROUTE_M = 1338;

export const VolgaEscapeGame: React.FC<VolgaEscapeGameProps> = ({
  onMenu,
  onWin,
  onCaught,
}) => {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const cityDataRef = useRef<ReturnType<typeof buildCityAndHighwayWorld> | null>(null);
  if (!cityDataRef.current) {
    cityDataRef.current = buildCityAndHighwayWorld();
  }
  const cityWorld = cityDataRef.current;

  const [stage, setStage] = useState<VolgaStage>('CUTSCENE_STAIRS');
  const [cutsceneCaption, setCutsceneCaption] = useState(
    'Этаж 01… Двери открылись на лестничную клетку. Наконец-то выход!'
  );
  const [policeState, setPoliceState] = useState<PoliceState>('none');
  const [radioLine, setRadioLine] = useState('');
  const [zoneBanner, setZoneBanner] = useState('');
  const [nearMissBanner, setNearMissBanner] = useState('');
  const [speedUi, setSpeedUi] = useState(0);
  const [gearUi, setGearUi] = useState(1);
  const [rpmUi, setRpmUi] = useState(0.2);
  const [gapUi, setGapUi] = useState(26);
  const [nitroUi, setNitroUi] = useState(100);
  const [comboUi, setComboUi] = useState(0);
  const [streetLabel, setStreetLabel] = useState('ПР. МИРА');
  const [muted, setMuted] = useState(horrorAudio.isMuted());
  const [runSeed, setRunSeed] = useState(0);
  const [glError, setGlError] = useState('');
  const [result, setResult] = useState<{
    won: boolean;
    timeSec: number;
    topSpeed: number;
    dodged: number;
    nearMisses: number;
    distLeft: number;
    policeHelped: boolean;
  } | null>(null);

  const [gpsUi, setGpsUi] = useState<GpsState>({
    playerX: cityWorld.startPos[0],
    playerZ: cityWorld.startPos[2],
    playerYaw: 0,
    monsters: [],
    policeCars: [],
    monstersCleared: false,
    policeEscort: false,
    nextWp: cityWorld.waypoints[0],
    distToNext: 118,
    turnDir: 'straight',
    phaseBadge: 'К ПОЛИЦИИ',
    progressPct: 0,
    currentWpIdx: 0,
  });

  const stageRef = useRef<VolgaStage>('CUTSCENE_STAIRS');
  const policeRef = useRef<PoliceState>('none');
  const finishedRef = useRef(false);
  const cutsceneTimersRef = useRef<number[]>([]);
  const policeTimersRef = useRef<number[]>([]);
  const uiTimersRef = useRef<number[]>([]);
  const keysRef = useRef({
    left: false,
    right: false,
    gas: false,
    brake: false,
    nitro: false,
  });

  const clearCutsceneTimers = () => {
    for (const id of cutsceneTimersRef.current) window.clearTimeout(id);
    cutsceneTimersRef.current = [];
  };
  const clearPoliceTimers = () => {
    for (const id of policeTimersRef.current) window.clearTimeout(id);
    policeTimersRef.current = [];
  };
  const clearUiTimers = () => {
    for (const id of uiTimersRef.current) window.clearTimeout(id);
    uiTimersRef.current = [];
  };

  const flashBanner = (setter: React.Dispatch<React.SetStateAction<string>>, text: string, ms = 2400) => {
    setter(text);
    const id = window.setTimeout(() => {
      setter((cur) => (cur === text ? '' : cur));
    }, ms);
    uiTimersRef.current.push(id);
  };

  const skipCutscene = () => {
    clearCutsceneTimers();
    stageRef.current = 'DRIVE';
    setStage('DRIVE');
    horrorAudio.startEngine();
  };

  const handleTellPolice = () => {
    if (policeRef.current !== 'chasing') return;
    clearPoliceTimers();
    policeRef.current = 'told';
    setPoliceState('told');
    horrorAudio.playRadioSquelch();
    setRadioLine('ТЫ: «НЕ СТРЕЛЯЙТЕ! ЗА МНОЙ ТВАРИ ИЗ ЛИФТА — ВЕДИТЕ К ШЛЮЗУ ЗАЧИСТКИ!»');

    const p1 = window.setTimeout(() => {
      if (finishedRef.current) return;
      policeRef.current = 'escort';
      setPoliceState('escort');
      horrorAudio.playRadioSquelch();
      setRadioLine('ПОЛИЦИЯ: «ВИДИМ ИХ!! ВСТАЁМ ПО БОКАМ — ГОНИМ ВМЕСТЕ ДО ЗОНЫ ЗАЧИСТКИ!»');
      horrorAudio.fadePoliceSiren(0.055);
      const p2 = window.setTimeout(() => {
        if (!finishedRef.current && policeRef.current === 'escort') {
          setRadioLine('');
        }
      }, 4200);
      policeTimersRef.current.push(p2);
    }, 1450);
    policeTimersRef.current.push(p1);
  };

  const restartDrive = () => {
    clearCutsceneTimers();
    clearPoliceTimers();
    clearUiTimers();
    horrorAudio.stopPoliceSiren();
    finishedRef.current = false;
    policeRef.current = 'none';
    setPoliceState('none');
    setRadioLine('');
    setZoneBanner('');
    setNearMissBanner('');
    setComboUi(0);
    setResult(null);
    keysRef.current = { left: false, right: false, gas: false, brake: false, nitro: false };
    stageRef.current = 'DRIVE';
    setStage('DRIVE');
    setRunSeed((s) => s + 1);
  };

  const handleReachedVolga = (elapsedSec: number, staminaLeft: number) => {
    clearCutsceneTimers();
    stageRef.current = 'CUTSCENE_CAR';
    setStage('CUTSCENE_CAR');
    horrorAudio.startEngine();
    horrorAudio.updateEngine(45, false);
    horrorAudio.playGpsChime(true);
    setCutsceneCaption(
      `Добежал за ${elapsedSec.toFixed(1)} с (сил: ${staminaLeft}%)! Включаем 3D GPS — через улицы к посту ДПС!`
    );
    const id = window.setTimeout(() => {
      stageRef.current = 'DRIVE';
      setStage('DRIVE');
    }, 2000);
    cutsceneTimersRef.current.push(id);
  };

  // Initial brief stairwell surge cutscene -> real 3D physical run
  useEffect(() => {
    if (stageRef.current !== 'CUTSCENE_STAIRS') return;
    const t1 = window.setTimeout(() => {
      horrorAudio.playHorrorStinger(0.72);
      setCutsceneCaption('ПО ЛЕСТНИЦЕ ВЫШЛИ ВСЕ ТВАРИ! ВЫБЕГАЙ ИЗ ПОСТРОЙКИ К ВОЛГЕ!');
      horrorAudio.playFootstep(-0.3, false);
      cutsceneTimersRef.current.push(
        window.setTimeout(() => horrorAudio.playFootstep(0.3, false), 220),
        window.setTimeout(() => horrorAudio.playFootstep(-0.1, false), 440)
      );
    }, 1050);
    const t2 = window.setTimeout(() => {
      stageRef.current = 'ESCAPE_RUN';
      setStage('ESCAPE_RUN');
    }, 2800);
    cutsceneTimersRef.current.push(t1, t2);
    return () => {
      clearCutsceneTimers();
      clearPoliceTimers();
      clearUiTimers();
      horrorAudio.stopEngine();
      horrorAudio.stopPoliceSiren();
    };
  }, []);

  // Keyboard controls for driving
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stageRef.current === 'ESCAPE_RUN') return;
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a' || k === 'ф') keysRef.current.left = true;
      if (k === 'arrowright' || k === 'd' || k === 'в') keysRef.current.right = true;
      if (k === 'arrowup' || k === 'w' || k === 'ц') keysRef.current.gas = true;
      if (k === 'arrowdown' || k === 's' || k === 'ы') keysRef.current.brake = true;
      if (e.code === 'Space' || e.key === 'Shift') {
        e.preventDefault();
        if (stageRef.current !== 'DRIVE') skipCutscene();
        else keysRef.current.nitro = true;
      }
      if (k === 'r' || k === 'к') {
        if (policeRef.current === 'chasing') handleTellPolice();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a' || k === 'ф') keysRef.current.left = false;
      if (k === 'arrowright' || k === 'd' || k === 'в') keysRef.current.right = false;
      if (k === 'arrowup' || k === 'w' || k === 'ц') keysRef.current.gas = false;
      if (k === 'arrowdown' || k === 's' || k === 'ы') keysRef.current.brake = false;
      if (e.code === 'Space' || e.key === 'Shift') keysRef.current.nitro = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Main pure WebGL2 3D Driving Engine Loop
  useEffect(() => {
    if (stage !== 'DRIVE') return;
    const glCanvas = glCanvasRef.current;
    const fxCanvas = fxCanvasRef.current;
    if (!glCanvas) return;

    let world: WebGL3DWorld;
    try {
      world = new WebGL3DWorld(glCanvas);
    } catch {
      setGlError('WebGL2 недоступен в этом браузере. Попробуйте Chrome или Edge.');
      return;
    }

    horrorAudio.startEngine();
    finishedRef.current = false;

    // Upload real interconnected 3D city & highway mesh
    const cityMesh = world.createMesh(cityWorld.mesh);

    // Player black GAZ-24-10 Volga (normal + brake glow taillights)
    const volgaNormMb = new MeshBuilder();
    volgaNormMb.addVolgaMesh({ bodyColor: [0.06, 0.07, 0.1], brakeGlow: false });
    const volgaNormMesh = world.createMesh(volgaNormMb.toFloat32());

    const volgaBrakeMb = new MeshBuilder();
    volgaBrakeMb.addVolgaMesh({ bodyColor: [0.06, 0.07, 0.1], brakeGlow: true });
    const volgaBrakeMesh = world.createMesh(volgaBrakeMb.toFloat32());

    // Twin Police Cruiser meshes (blue lit vs red lit strobe phase)
    const polBlueMb = new MeshBuilder();
    polBlueMb.addVolgaMesh({ bodyColor: [0.9, 0.9, 0.86], isPolice: true, sirenBlue: true });
    const polBlueMesh = world.createMesh(polBlueMb.toFloat32());

    const polRedMb = new MeshBuilder();
    polRedMb.addVolgaMesh({ bodyColor: [0.9, 0.9, 0.86], isPolice: true, sirenBlue: false });
    const polRedMesh = world.createMesh(polRedMb.toFloat32());

    // Traffic sedan meshes (one per traffic car color)
    const trafficMeshes: GpuMesh[] = cityWorld.traffic.map((t) => {
      const mb = new MeshBuilder();
      mb.addVolgaMesh({ bodyColor: t.color, brakeGlow: false, scale: 0.96 });
      return world.createMesh(mb.toFloat32());
    });

    // Nitro canister 3D glowing cyan cube
    const nitroMb = new MeshBuilder();
    nitroMb.addBox(0, 0.75, 0, 1.0, 1.3, 1.0, [0.16, 0.86, 1.0], 5);
    nitroMb.addBox(0, 0.75, 0, 1.25, 0.25, 1.25, [0.9, 0.98, 1.0], 5);
    const nitroMesh = world.createMesh(nitroMb.toFloat32());

    // Exhaust nitro flame cones
    const flameMb = new MeshBuilder();
    flameMb.addBox(0, 0, 0, 0.24, 0.24, 1.35, [0.22, 0.78, 1.0], 5);
    flameMb.addBox(0, 0, 0.35, 0.14, 0.14, 0.9, [1.0, 0.96, 0.72], 5);
    const flameMesh = world.createMesh(flameMb.toFloat32());

    // Stylized M3-inspired rescue coupe (game prop).
    const bmwMb = new MeshBuilder();
    bmwMb.addBox(0, 0.62, 0, 4.2, 1.0, 7.6, [0.035, 0.055, 0.10], 0);
    bmwMb.addBox(0, 1.35, -0.15, 3.25, 0.72, 3.35, [0.08, 0.13, 0.20], 0);
    bmwMb.addBox(0, 1.02, -3.72, 3.8, 0.22, 0.18, [0.12, 0.72, 1.0], 5);
    for (const x of [-1.72, 1.72]) {
      bmwMb.addBox(x, 0.48, -2.45, 0.55, 0.68, 1.05, [0.018, 0.02, 0.03], 0);
      bmwMb.addBox(x, 0.48, 2.35, 0.55, 0.68, 1.05, [0.018, 0.02, 0.03], 0);
    }
    const bmwMesh = world.createMesh(bmwMb.toFloat32());

    // Rescue bus, larger and brightly marked.
    const busMb = new MeshBuilder();
    busMb.addBox(0, 1.45, 0, 5.4, 2.8, 13.2, [0.72, 0.76, 0.78], 0);
    busMb.addBox(0, 2.05, -0.2, 5.15, 1.1, 10.8, [0.12, 0.24, 0.34], 0);
    busMb.addBox(0, 0.65, -6.65, 5.25, 0.28, 0.22, [0.95, 0.72, 0.12], 5);
    for (const x of [-2.0, 2.0]) {
      busMb.addBox(x, 0.55, -4.3, 0.65, 0.72, 1.15, [0.02, 0.025, 0.03], 0);
      busMb.addBox(x, 0.55, 4.3, 0.65, 0.72, 1.15, [0.02, 0.025, 0.03], 0);
    }
    const busMesh = world.createMesh(busMb.toFloat32());

    // Steel Quarantine Blast Door wall at z = -755 (slams down when player crosses!)
    const doorMb = new MeshBuilder();
    doorMb.addBox(0, 4.2, 0, 26, 8.4, 2.2, [0.28, 0.32, 0.36], 0);
    doorMb.addBox(0, 2.0, 1.15, 25, 0.8, 0.25, [0.95, 0.72, 0.12], 5);
    doorMb.addBox(0, 6.2, 1.15, 25, 0.8, 0.25, [0.16, 0.95, 0.45], 5);
    const blastDoorMesh = world.createMesh(doorMb.toFloat32());

    // Horror monster billboard textures
    const monTex = [
      world.loadTexture(CHARACTERS.mimic_tall.src),
      world.loadTexture(CHARACTERS.mimic_photo.src),
      world.loadTexture(CHARACTERS.mimic_hands.src),
    ];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      glCanvas.width = w;
      glCanvas.height = h;
      if (fxCanvas) {
        fxCanvas.width = w;
        fxCanvas.height = h;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    // Real 3D vehicle state!
    let carX = cityWorld.startPos[0];
    let carZ = cityWorld.startPos[2];
    let yaw = 0; // 0 = North (-Z), +PI/2 = LEFT/West (-X), -PI/2 = RIGHT/East (+X)
    let camYaw = 0;
    let speed = 0; // stays stopped until the player presses gas
    let topSpeed = 0;
    let steerVel = 0;
    let nitro = 100;
    let boostPrev = false;
    let prevGear = 1;
    let wpIdx = 0;
    let dodged = 0;
    let nearMisses = 0;
    let combo = 0;
    let comboTimer = 0;
    let invuln = 0;
    let elapsed = 0;
    let progressDist = 0;
    let lastZoneName = 'ПР. МИРА';
    let monsterGapM = 28;
    let bmwRescueTriggered = false;
    let bmwRescueAt = 0;
    let busEscortActive = false;
    let secondChaseTriggered = false;
    let monstersDiverted = false;
    let blastDoorY = 12.5; // stays lifted high above highway until player clears z <= -755!
    let surgeTriggered = false;
    let shakeMag = 0;
    let redFlash = 0;
    let nitroFlash = 0;
    let lightning = 0;
    let nextLightning = 6 + Math.random() * 6;
    let lastUi = 0;

    // Breadcrumb trail so monsters chase player around real 90° street corners!
    const trail: { x: number; z: number }[] = [];
    for (let i = 0; i < 40; i++) {
      trail.push({ x: carX, z: carZ + i * 1.4 });
    }

    // Flanking police positions (parked near Пост ДПС until activated!)
    const polCars: { x: number; z: number; yaw: number }[] = [
      { x: 4, z: -294, yaw: 0 },
      { x: 20, z: -294, yaw: 0 },
    ];

    // Live traffic copies
    const traffic: TrafficState[] = cityWorld.traffic.map((t, idx) => ({
      ...t,
      meshIdx: idx,
      nearMissed: false,
    }));

    // Nitro pickups scattered naturally along streets & highway!
    const pickups: Pickup3D[] = [
      { x: -3.5, z: -120, taken: false },
      { x: -82, z: -173, taken: false },
      { x: -143, z: -240, taken: false },
      { x: -55, z: -302, taken: false },
      { x: 12, z: -360, taken: false },
      { x: 16, z: -475, taken: false },
      { x: 8, z: -610, taken: false },
      { x: 12, z: -705, taken: false },
    ];

    // Raindrops for lightweight 2D HUD overlay
    const raindrops = Array.from({ length: 85 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 16 + Math.random() * 20,
      spd: 1.4 + Math.random() * 1.0,
    }));

    const identity = mat4Identity();
    const fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;

    flashBanner(setZoneBanner, 'GPS 3D ВКЛЮЧЁН · ПОВОРАЧИВАЙ ПО УЛИЦАМ К ПОСТУ ДПС!', 2800);

    let rafId = 0;
    let lastNow = performance.now();

    const frame = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - lastNow) * 0.001));
      lastNow = now;
      const tSec = now * 0.001;

      if (!finishedRef.current) {
        elapsed += dt;
        const keys = keysRef.current;

        const boosting = keys.nitro && nitro > 6 && !keys.brake;
        if (boosting && !boostPrev) {
          horrorAudio.playNitroBurst();
          shakeMag = Math.max(shakeMag, 4.5);
          nitroFlash = 0.35;
        }
        boostPrev = boosting;

        if (boosting) nitro = Math.max(0, nitro - dt * 28);
        else nitro = Math.min(100, nitro + dt * 10);

        const targetMax = keys.brake ? 28 : boosting ? 226 : keys.gas ? 182 : 0;
        const accel = keys.brake ? -195 : boosting ? 125 : keys.gas ? 65 : 44;
        if (speed < targetMax) speed = Math.min(targetMax, speed + accel * dt);
        else speed = Math.max(targetMax, speed - (keys.brake ? 190 : 48) * dt);
        if (speed > topSpeed) topSpeed = speed;

        // 5-gear RPM & shift SFX
        const s = Math.max(0, Math.min(230, speed));
        const gear = s < 40 ? 1 : s < 82 ? 2 : s < 126 ? 3 : s < 172 ? 4 : 5;
        if (gear > prevGear) horrorAudio.playGearShift();
        prevGear = gear;
        const gearStart = gear === 1 ? 0 : gear === 2 ? 38 : gear === 3 ? 80 : gear === 4 ? 124 : 170;
        const gearSpan = gear === 1 ? 44 : gear === 2 ? 46 : gear === 3 ? 48 : gear === 4 ? 50 : 68;
        const rpmNorm = Math.min(1, Math.max(0, (s - gearStart) / gearSpan));

        // REAL steering convention: LEFT (+1) increases yaw (CCW toward -X), RIGHT (-1) decreases yaw (CW toward +X)!
        const steerInput = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
        steerVel += (steerInput - steerVel) * Math.min(1, dt * 10.5);
        const speedTurnFactor = Math.max(0.55, Math.min(1.0, speed / 90));
        const turnRate = keys.brake ? 2.45 : 2.12;
        yaw += steerVel * turnRate * speedTurnFactor * dt;

        // Smoothly trail chase camera behind Volga heading
        let dYaw = yaw - camYaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        camYaw += dYaw * Math.min(1, dt * 6.8);

        // Move Volga along heading vector (-sin(yaw), -cos(yaw))
        const mps = speed / 6.8;
        const prevX = carX;
        const prevZ = carZ;
        const fwdX = -Math.sin(yaw);
        const fwdZ = -Math.cos(yaw);
        const nextX = carX + fwdX * mps * dt;
        const nextZ = carZ + fwdZ * mps * dt;

        const clamped = clampToRoadGrid(nextX, nextZ, prevX, prevZ, cityWorld.roadRects, 1.15);
        carX = clamped.x;
        carZ = clamped.z;
        if (clamped.bumped) {
          speed = Math.max(38, speed - 35 * dt * 10);
          shakeMag = Math.max(shakeMag, 4);
        }

        const stepDist = Math.hypot(carX - prevX, carZ - prevZ);
        progressDist += stepDist;

        // Record breadcrumb trail for monsters to follow around 90° street corners
        const head = trail[0];
        if (!head || Math.hypot(carX - head.x, carZ - head.z) >= 1.5) {
          trail.unshift({ x: carX, z: carZ });
          if (trail.length > 65) trail.pop();
        }

        invuln = Math.max(0, invuln - dt);
        if (comboTimer > 0) {
          comboTimer -= dt;
          if (comboTimer <= 0) {
            combo = 0;
            setComboUi(0);
          }
        }

        // Advance GPS waypoints!
        while (wpIdx < cityWorld.waypoints.length - 1) {
          const wp = cityWorld.waypoints[wpIdx];
          if (Math.hypot(carX - wp.x, carZ - wp.z) < (wp.kind === 'street' ? 18 : 22)) {
            wpIdx += 1;
            horrorAudio.playGpsChime(true);
            const nw = cityWorld.waypoints[wpIdx];
            setStreetLabel(nw.street);
            flashBanner(setZoneBanner, `${nw.street} · ${nw.label.toUpperCase()}`, 2400);
          } else {
            break;
          }
        }

        // Current street/zone label
        const curZone =
          carZ <= -1110
            ? 'ЧИСТАЯ ТРАССА · РАССВЕТ'
            : carZ <= -535
            ? 'ПОДВЕСНОЙ МОСТ'
            : carZ <= -395
            ? 'ТОННЕЛЬ'
            : carZ <= -291 && carX >= -10
            ? 'МАГИСТРАЛЬ'
            : cityWorld.waypoints[wpIdx]?.street ?? 'УЛИЦЫ';
        if (curZone !== lastZoneName) {
          lastZoneName = curZone;
          setStreetLabel(curZone);
          if (curZone === 'ПОДВЕСНОЙ МОСТ') {
            horrorAudio.playThunder();
            lightning = 0.85;
          }
        }

        // Police Post activation!
        if (policeRef.current === 'none' && carZ <= -278 && carX >= -48) {
          policeRef.current = 'chasing';
          setPoliceState('chasing');
          horrorAudio.startPoliceSiren();
          horrorAudio.playRadioSquelch();
          setRadioLine('ПОСТ ДПС: «Стой! Кто за тобой?!» — жми [R], чтобы они встали в эскорт!');
        }

        // Auto-escort if player zooms straight into the tunnel
        if (policeRef.current === 'chasing' && carZ <= -392) {
          policeRef.current = 'escort';
          setPoliceState('escort');
          horrorAudio.playRadioSquelch();
          setRadioLine('ПОЛИЦИЯ: «ОНИ ЗА ТОБОЙ!! ВСТАЁМ ПО БОКАМ ДО ЗОНЫ ЗАЧИСТКИ!»');
          horrorAudio.fadePoliceSiren(0.055);
          const id = window.setTimeout(() => {
            if (!finishedRef.current && policeRef.current === 'escort') setRadioLine('');
          }, 4200);
          policeTimersRef.current.push(id);
        }

        // Monster surge approaching Quarantine Gate
        if (!surgeTriggered && carZ <= -640 && policeRef.current !== 'cleared') {
          surgeTriggered = true;
          monsterGapM = Math.max(10, Math.min(monsterGapM, 18));
          horrorAudio.playHorrorStinger(0.6);
          lightning = 0.9;
          flashBanner(setZoneBanner, 'ШЛЮЗ ЗАЧИСТКИ ВПЕРЕДИ! ЖМИ НИТРО!', 2500);
        }

        // Quarantine Clear Zone Gate — SLAM steel blast door down & stop monsters!
        if (carZ <= cityWorld.clearGateZ && policeRef.current !== 'cleared') {
          policeRef.current = 'cleared';
          setPoliceState('cleared');
          monsterGapM = 999;
          shakeMag = Math.max(shakeMag, 14);
          nitroFlash = 0.85;
          horrorAudio.playMetalThud(0, 0.92, 0);
          horrorAudio.playGpsChime(true);
          horrorAudio.playRadioSquelch();
          horrorAudio.fadePoliceSiren(0.02);
          flashBanner(setZoneBanner, 'ШЛЮЗ ЗАКРЫТ! ТВАРИ ОСТАНОВЛЕНЫ!', 3600);
          setRadioLine('ПОЛИЦИЯ: «ТВАРИ ЗАПЕРТЫ ЗА ШЛЮЗОМ! Едем спокойно к рассвету!»');
          const id = window.setTimeout(() => {
            if (!finishedRef.current) {
              setRadioLine('');
              horrorAudio.stopPoliceSiren();
            }
          }, 4600);
          policeTimersRef.current.push(id);
        }

        // Animate steel blast door slamming down behind player
        if (policeRef.current === 'cleared' && blastDoorY > 0.02) {
          blastDoorY = Math.max(0, blastDoorY - dt * 26);
        }

        // Update Flanking 3D Police Cruisers
        const rgtX = Math.cos(yaw);
        const rgtZ = -Math.sin(yaw);
        if (policeRef.current === 'chasing' || policeRef.current === 'told') {
          horrorAudio.fadePoliceSiren(0.09);
          for (let i = 0; i < 2; i++) {
            const side = i === 0 ? -4.2 : 4.2;
            const tx = carX + rgtX * side - fwdX * 11;
            const tz = carZ + rgtZ * side - fwdZ * 11;
            polCars[i].x += (tx - polCars[i].x) * Math.min(1, dt * 3.0);
            polCars[i].z += (tz - polCars[i].z) * Math.min(1, dt * 3.0);
            polCars[i].yaw = yaw;
          }
        } else if (policeRef.current === 'escort' || policeRef.current === 'cleared') {
          for (let i = 0; i < 2; i++) {
            const side = i === 0 ? -5.0 : 5.0;
            const tx = carX + rgtX * side + fwdX * (i === 0 ? 1.5 : -0.8);
            const tz = carZ + rgtZ * side + fwdZ * (i === 0 ? 1.5 : -0.8);
            polCars[i].x += (tx - polCars[i].x) * Math.min(1, dt * 4.2);
            polCars[i].z += (tz - polCars[i].z) * Math.min(1, dt * 4.2);
            polCars[i].yaw = yaw;
          }
        }

        // At 36% the creatures nearly catch up; a rescue coupe arrives.
        if (!bmwRescueTriggered && progressDist >= TOTAL_ROUTE_M * 0.36) {
          bmwRescueTriggered = true;
          bmwRescueAt = elapsed;
          monsterGapM = Math.min(monsterGapM, 7);
          horrorAudio.playRadioSquelch();
          flashBanner(setZoneBanner, 'BMW M3 GTR: «САДИСЬ ЗА АВТОБУС — Я ИХ ОТПУГНУ!»', 4200);
        }
        if (bmwRescueTriggered && !monstersDiverted && elapsed - bmwRescueAt >= 2.2) {
          monstersDiverted = true;
          monsterGapM = 54;
          horrorAudio.playMetalThud(0, 0.72, 0);
          flashBanner(setZoneBanner, 'BMW ВСПЫШКАМИ ФАР ОТПУГНУЛА ТВАРЕЙ!', 3200);
        }
        if (bmwRescueTriggered && !busEscortActive && elapsed - bmwRescueAt >= 4.5) {
          busEscortActive = true;
          flashBanner(setZoneBanner, 'АВТОБУС ПОДЪЕХАЛ! ДЕРЖИ КУРС ПО МАГИСТРАЛИ!', 3400);
        }

        // A second wave catches up later; nitro makes it veer off the road.
        if (!secondChaseTriggered && progressDist >= TOTAL_ROUTE_M * 0.72) {
          secondChaseTriggered = true;
          monstersDiverted = false;
          monsterGapM = 13;
          horrorAudio.playHorrorStinger(0.58);
          flashBanner(setZoneBanner, 'ВТОРАЯ ПОГОНЯ! НИТРО ГОТОВО — ЖМИ ПРОБЕЛ!', 3200);
        }
        if (secondChaseTriggered && !monstersDiverted && boosting) {
          monstersDiverted = true;
          monsterGapM = 999;
          horrorAudio.playNitroBurst();
          flashBanner(setZoneBanner, 'НИТРО! ТВАРИ СВЕРНУЛИ С МАГИСТРАЛИ И НЕ УДЕРЖАЛИ ПОВОРОТ!', 4200);
        }

        // Monster gap dynamics
        if (policeRef.current !== 'cleared' && !monstersDiverted) {
          const monKmh = surgeTriggered
            ? 142
            : policeRef.current === 'escort'
            ? 106
            : 118;
          monsterGapM = Math.max(0, Math.min(54, monsterGapM + (speed - monKmh) * 0.085 * dt));
        }

        // Move real 3D traffic sedans & check collision / near-miss!
        for (const tr of traffic) {
          tr.x += tr.dirX * tr.speed * dt;
          tr.z += tr.dirZ * tr.speed * dt;
          if (tr.z < tr.minZ) tr.z = tr.maxZ;
          if (tr.z > tr.maxZ) tr.z = tr.minZ;
          if (tr.x < tr.minX) tr.x = tr.maxX;
          if (tr.x > tr.maxX) tr.x = tr.minX;

          const dist = Math.hypot(carX - tr.x, carZ - tr.z);
          if (dist < 2.65 && invuln <= 0) {
            invuln = 0.65;
            speed = Math.max(42, speed - 55);
            monsterGapM = Math.max(0, monsterGapM - 5.5);
            combo = 0;
            setComboUi(0);
            shakeMag = Math.max(shakeMag, 18);
            redFlash = 0.68;
            horrorAudio.playCrash();
            // Push gently out of traffic car
            const pushX = (carX - tr.x) / (dist || 1);
            const pushZ = (carZ - tr.z) / (dist || 1);
            carX += pushX * 1.4;
            carZ += pushZ * 1.4;
          } else if (!tr.nearMissed && dist >= 2.65 && dist < 4.5 && speed > 90) {
            tr.nearMissed = true;
            nearMisses += 1;
            dodged += 1;
            combo += 1;
            comboTimer = 4.0;
            nitro = Math.min(100, nitro + 14);
            setComboUi(combo);
            horrorAudio.playNearMiss(combo);
            flashBanner(
              setNearMissBanner,
              combo > 1 ? `ПРОСКОЧИЛ ×${combo} · +14 НИТРО` : 'ПРОСКОЧИЛ · +14 НИТРО',
              1100
            );
          } else if (dist > 14) {
            tr.nearMissed = false;
          }
        }

        // Nitro canisters pickup
        for (const p of pickups) {
          if (p.taken) continue;
          if (Math.hypot(carX - p.x, carZ - p.z) < 3.4) {
            p.taken = true;
            nitro = Math.min(100, nitro + 34);
            speed = Math.min(226, speed + 16);
            nitroFlash = 0.45;
            horrorAudio.playPickup();
            flashBanner(setNearMissBanner, '+34% НИТРО!', 1000);
          }
        }

        // Storm lightning on open bridge
        if (carZ < -535 && carZ > -690) {
          nextLightning -= dt;
          if (nextLightning <= 0) {
            lightning = 0.85;
            horrorAudio.playThunder();
            nextLightning = 5.5 + Math.random() * 5;
          }
        }

        horrorAudio.updateEngine(speed, boosting);

        // Win / Loss conditions
        if (carZ <= cityWorld.finishZ) {
          finishedRef.current = true;
          horrorAudio.stopEngine();
          horrorAudio.stopPoliceSiren();
          horrorAudio.playElevatorChime(0);
          const stats = {
            timeSec: Math.round(elapsed * 10) / 10,
            topSpeed: Math.round(topSpeed),
            dodged,
          };
          setResult({
            won: true,
            ...stats,
            nearMisses,
            distLeft: 0,
            policeHelped: policeRef.current === 'cleared' || policeRef.current === 'escort',
          });
          onWin(stats);
        } else if (monsterGapM <= 0 && policeRef.current !== 'cleared' && !bmwRescueTriggered) {
          finishedRef.current = true;
          horrorAudio.stopEngine();
          horrorAudio.stopPoliceSiren();
          horrorAudio.playHorrorStinger(1.0);
          redFlash = 1.0;
          const distLeft = Math.max(0, Math.round(TOTAL_ROUTE_M - progressDist));
          setResult({
            won: false,
            timeSec: Math.round(elapsed * 10) / 10,
            topSpeed: Math.round(topSpeed),
            dodged,
            nearMisses,
            distLeft,
            policeHelped: policeRef.current === 'escort',
          });
          onCaught({ distanceLeft: distLeft, topSpeed: Math.round(topSpeed), dodged });
        }

        // Update React HUD & real rotated GPS mini-map (~15 Hz)
        if (now - lastUi > 65) {
          setSpeedUi(Math.round(speed));
          setGearUi(gear);
          setRpmUi(rpmNorm);
          setGapUi(policeRef.current === 'cleared' ? 999 : Math.round(monsterGapM));
          setNitroUi(Math.round(nitro));

          const nextWp = cityWorld.waypoints[wpIdx] ?? null;
          const distToNext = nextWp ? Math.hypot(nextWp.x - carX, nextWp.z - carZ) : 0;
          let turnDir: 'left' | 'right' | 'straight' = 'straight';
          if (nextWp) {
            const dx = nextWp.x - carX;
            const dz = nextWp.z - carZ;
            const dotRight = dx * Math.cos(yaw) - dz * Math.sin(yaw);
            if (dotRight > 10) turnDir = 'right';
            else if (dotRight < -10) turnDir = 'left';
          }

          const monTrailIdx = Math.min(trail.length - 1, Math.max(3, Math.round(monsterGapM * 0.72)));
          const mPos = trail[monTrailIdx] ?? { x: carX, z: carZ + 18 };
          const monstersCleared = policeRef.current === 'cleared';
          const escorting = policeRef.current === 'escort';

          setGpsUi({
            playerX: carX,
            playerZ: carZ,
            playerYaw: yaw,
            monsters: monstersCleared ? [] : [[mPos.x - 2, mPos.z], [mPos.x + 2, mPos.z + 1.5]],
            policeCars:
              policeRef.current === 'none'
                ? [[4, -294], [20, -294]]
                : [[polCars[0].x, polCars[0].z], [polCars[1].x, polCars[1].z]],
            monstersCleared,
            policeEscort: escorting || monstersCleared,
            nextWp,
            distToNext,
            turnDir,
            phaseBadge: monstersCleared
              ? 'ЧИСТО'
              : escorting
              ? 'ЭСКОРТ'
              : carZ > -291 && carX < -10
              ? 'К ПОЛИЦИИ'
              : 'УЛИЦЫ',
            progressPct: Math.max(0, Math.min(100, (progressDist / TOTAL_ROUTE_M) * 100)),
            currentWpIdx: wpIdx,
          });
          lastUi = now;
        }
      }

      // Decay screen fx
      shakeMag = Math.max(0, shakeMag - dt * 28);
      redFlash = Math.max(0, redFlash - dt * 1.9);
      nitroFlash = Math.max(0, nitroFlash - dt * 2.2);
      lightning = Math.max(0, lightning - dt * 2.8);

      // ===== PURE WEBGL2 3D RENDER PASS =====
      const boostingNow = keysRef.current.nitro && nitro > 6 && !keysRef.current.brake && !finishedRef.current;
      const brakingNow = keysRef.current.brake && !finishedRef.current;

      const camDist = boostingNow ? 7.8 : 6.8;
      const camH = boostingNow ? 2.55 : 2.75;
      const sx = (Math.random() - 0.5) * shakeMag * 0.04;
      const sy = (Math.random() - 0.5) * shakeMag * 0.04;
      const camPos: Vec3 = [
        carX + Math.sin(camYaw) * camDist + sx,
        camH + sy,
        carZ + Math.cos(camYaw) * camDist,
      ];
      const lookTarget: Vec3 = [
        carX - Math.sin(camYaw) * 14,
        1.32,
        carZ - Math.cos(camYaw) * 14,
      ];
      const camRight: Vec3 = [Math.cos(camYaw), 0, -Math.sin(camYaw)];

      const aspect = glCanvas.width / Math.max(1, glCanvas.height);
      const fov = boostingNow ? 1.18 : 1.04;
      const proj = mat4Perspective(fov, aspect, 0.3, 280);
      const view = mat4LookAt(camPos, lookTarget, [0, 1, 0]);
      const viewProj = mat4Multiply(proj, view);

      // Zone-aware atmospheric sky & fog
      const dawn = Math.max(0, Math.min(1, (-carZ - 1110) / 80));
      const inTunnel = carZ <= -395 && carZ >= -535;
      let sky: Vec3 = [0.04, 0.06, 0.11];
      let fogD = 0.000075;
      let ambient: Vec3 = [0.22, 0.25, 0.34];
      let sunCol: Vec3 = [0.28, 0.34, 0.5];
      if (inTunnel) {
        sky = [0.02, 0.02, 0.03];
        fogD = 0.00024;
        ambient = [0.16, 0.14, 0.12];
      } else if (dawn > 0.02) {
        sky = [0.05 + dawn * 0.72, 0.06 + dawn * 0.42, 0.12 + dawn * 0.14];
        ambient = [0.22 + dawn * 0.32, 0.25 + dawn * 0.22, 0.32 + dawn * 0.08];
        sunCol = [0.4 + dawn * 0.8, 0.38 + dawn * 0.52, 0.35 + dawn * 0.22];
        fogD = 0.00006;
      }
      if (lightning > 0.1) {
        sky = [sky[0] + lightning * 0.35, sky[1] + lightning * 0.4, sky[2] + lightning * 0.5];
      }

      // Dynamic 3D Point Lights!
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const strobePhase = Math.floor(tSec * 6) % 2 === 0;
      const nearestLamps = [...cityWorld.lampLights]
        .sort((a, b) => Math.hypot(a[0] - carX, a[2] - carZ) - Math.hypot(b[0] - carX, b[2] - carZ))
        .slice(0, 2);

      const lights: PointLight3D[] = [
        // Volga halogen headlights pool ahead on wet asphalt!
        { pos: [carX + fwdX * 10, 1.4, carZ + fwdZ * 10], color: [1.35, 1.24, 0.92], radius: 34 },
        // Volga red taillight pool right behind!
        { pos: [carX - fwdX * 3.8, 0.9, carZ - fwdZ * 3.8], color: [1.35, 0.12, 0.12], radius: 13 },
        // Police blue/red strobes casting reflections onto wet streets & buildings!
        {
          pos: [polCars[0].x, 2.2, polCars[0].z],
          color: strobePhase ? [0.25, 0.65, 1.8] : [1.8, 0.2, 0.2],
          radius: 26,
        },
        {
          pos: [polCars[1].x, 2.2, polCars[1].z],
          color: !strobePhase ? [0.25, 0.65, 1.8] : [1.8, 0.2, 0.2],
          radius: 26,
        },
        { pos: nearestLamps[0] ?? [0, 7, -90], color: [1.1, 0.84, 0.45], radius: 32 },
        { pos: nearestLamps[1] ?? [12, 7, -304], color: [1.1, 0.84, 0.45], radius: 32 },
      ];

      world.beginFrame(sky, fogD, camPos, viewProj, ambient, [0.35, 0.72, 0.55], sunCol, lights, tSec);

      // 1) Draw real 3D City Streets + Buildings + Police Post + Tunnel + Bridge + Quarantine Gate!
      world.drawMesh(cityMesh, identity);

      // 2) Draw real 3D Quarantine Steel Blast Door at z = -755
      world.drawMesh(blastDoorMesh, mat4Model(cityWorld.clearGateX, blastDoorY, cityWorld.clearGateZ, 0, 0, 0));

      // 3) Draw player 3D GAZ-24-10 Volga!
      // Positive pitch = nose UP squat on acceleration/nitro! Negative pitch = nose DOWN dive on brake!
      const pitch = brakingNow ? -0.055 : boostingNow ? 0.058 : speed > 22 ? 0.018 : 0;
      const roll = -steerVel * 0.068;
      world.drawMesh(
        brakingNow ? volgaBrakeMesh : volgaNormMesh,
        mat4Model(carX, 0, carZ, yaw, pitch, roll)
      );

      // Twin exhaust nitro flames!
      if (boostingNow) {
        const flick = 0.8 + Math.random() * 0.6;
        const rgtX = Math.cos(yaw);
        const rgtZ = -Math.sin(yaw);
        for (const side of [-0.48, 0.48]) {
          world.drawMesh(
            flameMesh,
            mat4Model(
              carX - fwdX * 2.85 + rgtX * side,
              0.28,
              carZ - fwdZ * 2.85 + rgtZ * side,
              yaw, pitch, 0,
              1, 1, flick
            )
          );
        }
      }

      // Rescue coupe approaches from behind and then cruises alongside.
      const rescueAge = elapsed - bmwRescueAt;
      const rescueRightX = Math.cos(yaw);
      const rescueRightZ = -Math.sin(yaw);
      if (bmwRescueTriggered && rescueAge < 12) {
        const bmwSide = -5.4;
        const bmwBack = 10 + Math.max(0, 2.2 - rescueAge) * 7;
        world.drawMesh(
          bmwMesh,
          mat4Model(
            carX + rescueRightX * bmwSide + fwdX * bmwBack,
            0,
            carZ + rescueRightZ * bmwSide + fwdZ * bmwBack,
            yaw, 0, 0
          )
        );
      }
      if (busEscortActive && !finishedRef.current) {
        world.drawMesh(
          busMesh,
          mat4Model(
            carX + rescueRightX * 8.2 + fwdX * 18,
            0,
            carZ + rescueRightZ * 8.2 + fwdZ * 18,
            yaw, 0, 0
          )
        );
      }

      // 4) Draw twin 3D Police Cruisers!
      world.drawMesh(
        strobePhase ? polBlueMesh : polRedMesh,
        mat4Model(polCars[0].x, 0, polCars[0].z, polCars[0].yaw, 0.01, 0)
      );
      world.drawMesh(
        !strobePhase ? polBlueMesh : polRedMesh,
        mat4Model(polCars[1].x, 0, polCars[1].z, polCars[1].yaw, 0.01, 0)
      );

      // 5) Draw real 3D moving traffic sedans!
      for (const tr of traffic) {
        world.drawMesh(trafficMeshes[tr.meshIdx], mat4Model(tr.x, 0, tr.z, tr.yaw, 0, 0));
      }

      // 6) Draw rotating glowing cyan nitro canisters!
      for (const p of pickups) {
        if (p.taken) continue;
        world.drawMesh(
          nitroMesh,
          mat4Model(p.x, Math.sin(tSec * 3.5 + p.z) * 0.25 + 0.35, p.z, tSec * 2.1, 0, 0)
        );
      }

      // 7) Draw chasing horror monsters along breadcrumb trail (stops when cleared!)
      if (policeRef.current !== 'cleared') {
        const baseIdx = Math.min(trail.length - 1, Math.max(2, Math.round(monsterGapM * 0.72)));
        const offsets = [-1.7, 0, 1.7];
        for (let i = 0; i < 3; i++) {
          const idx = Math.min(trail.length - 1, baseIdx + i * 2);
          const pt = trail[idx];
          if (!pt) continue;
          const sway = Math.sin(tSec * 5 + i * 2.1) * 0.2;
          world.drawSprite(
            monTex[i],
            viewProj,
            [
              pt.x + offsets[i] + sway + (monstersDiverted ? (i === 1 ? 0 : (i === 0 ? -34 : 34)) : 0),
              1.55 + Math.abs(Math.sin(tSec * 6.5 + i)) * 0.2,
              pt.z + (monstersDiverted ? 18 : 0),
            ],
            camRight,
            [2.1, 3.0],
            0.94,
            [0.95, 0.85, 0.88]
          );
        }
      }

      // ===== LIGHTWEIGHT 2D RAIN & FLASH FX OVERLAY =====
      if (fxCtx && fxCanvas) {
        const w = fxCanvas.width;
        const h = fxCanvas.height;
        fxCtx.clearRect(0, 0, w, h);

        if (!inTunnel && dawn < 0.8) {
          fxCtx.strokeStyle = boostingNow ? 'rgba(125,211,252,0.42)' : 'rgba(200,220,255,0.28)';
          fxCtx.lineWidth = boostingNow ? 2.2 : 1.3;
          fxCtx.beginPath();
          for (const d of raindrops) {
            d.y += d.spd * dt * (boostingNow ? 1.7 : 1.0);
            d.x += dt * 0.14;
            if (d.y > 1.1) { d.y = -0.05; d.x = Math.random(); }
            if (d.x > 1.1) d.x -= 1.2;
            const px = d.x * w;
            const py = d.y * h;
            fxCtx.moveTo(px, py);
            fxCtx.lineTo(px - 6, py + d.len * (boostingNow ? 1.6 : 1));
          }
          fxCtx.stroke();
        }

        if (redFlash > 0.02) {
          fxCtx.fillStyle = `rgba(220,38,38,${redFlash * 0.42})`;
          fxCtx.fillRect(0, 0, w, h);
        }
        if (nitroFlash > 0.02) {
          fxCtx.fillStyle = `rgba(56,189,248,${nitroFlash * 0.24})`;
          fxCtx.fillRect(0, 0, w, h);
        }
        // Brief game-only headlight flashes from the rescue coupe.
        if (bmwRescueTriggered && rescueAge < 4 && Math.sin(tSec * 13) > 0.55) {
          fxCtx.fillStyle = 'rgba(220,240,255,0.10)';
          fxCtx.fillRect(0, 0, w, h);
        }
        if (lightning > 0.05) {
          fxCtx.fillStyle = `rgba(225,238,255,${lightning * 0.3})`;
          fxCtx.fillRect(0, 0, w, h);
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      world.disposeMesh(cityMesh);
      world.disposeMesh(volgaNormMesh);
      world.disposeMesh(volgaBrakeMesh);
      world.disposeMesh(polBlueMesh);
      world.disposeMesh(polRedMesh);
      world.disposeMesh(nitroMesh);
      world.disposeMesh(flameMesh);
      world.disposeMesh(bmwMesh);
      world.disposeMesh(busMesh);
      world.disposeMesh(blastDoorMesh);
      for (const m of trafficMeshes) world.disposeMesh(m);
      world.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, runSeed]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    horrorAudio.setMuted(next);
  };

  // ===== CUTSCENE: STAIRWELL =====
  if (stage === 'CUTSCENE_STAIRS') {
    return (
      <div className="fixed inset-0 z-40 flex flex-col items-center justify-end overflow-hidden bg-black">
        <img
          src={BACKGROUNDS.void.src}
          alt=""
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="pointer-events-none absolute inset-0 flex items-end justify-center gap-6 pb-16">
          <img src={CHARACTERS.mimic_tall.src} alt="" className="h-[62vh] object-contain mix-blend-lighten opacity-90" />
          <img src={CHARACTERS.mimic_photo.src} alt="" className="h-[54vh] object-contain mix-blend-lighten opacity-85" />
          <img src={CHARACTERS.mimic_hands.src} alt="" className="h-[58vh] object-contain mix-blend-lighten opacity-85" />
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/35 to-black/75" />
        <div className="relative z-10 flex w-full max-w-2xl flex-col items-center gap-4 px-6 pb-12 text-center">
          <p className="font-display text-xl font-bold text-amber-100 sm:text-2xl drop-shadow">
            {cutsceneCaption}
          </p>
          <button
            type="button"
            onClick={() => {
              clearCutsceneTimers();
              stageRef.current = 'ESCAPE_RUN';
              setStage('ESCAPE_RUN');
            }}
            className="rounded-md border border-white/25 bg-black/65 px-5 py-2 text-xs font-semibold text-neutral-200 hover:border-amber-300"
          >
            Пробежать сейчас
          </button>
        </div>
      </div>
    );
  }

  // ===== REAL 3D FIRST-PERSON RUN OUT OF BUILDING =====
  if (stage === 'ESCAPE_RUN') {
    return (
      <EscapeSprintStage
        onReachedCar={handleReachedVolga}
        onSkip={() => {
          clearCutsceneTimers();
          stageRef.current = 'DRIVE';
          setStage('DRIVE');
          horrorAudio.startEngine();
        }}
      />
    );
  }

  // ===== CUTSCENE: BOARDING IDLING VOLGA =====
  if (stage === 'CUTSCENE_CAR') {
    return (
      <div className="fixed inset-0 z-40 flex flex-col items-center justify-end overflow-hidden bg-black">
        <img
          src="/src/assets/images/volga_2410_rear_1798718160458.jpg"
          alt="ГАЗ-24-10 Волга"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/25 to-black/65" />
        <div className="relative z-10 flex max-w-xl flex-col items-center gap-4 px-6 pb-12 text-center">
          <p className="font-display text-xl font-bold text-emerald-200 sm:text-2xl drop-shadow">
            {cutsceneCaption}
          </p>
          <button
            type="button"
            onClick={skipCutscene}
            className="rounded-md border border-amber-400/70 bg-amber-500/20 px-6 py-2 text-xs font-bold text-amber-100"
          >
            ПОЕХАЛИ!
          </button>
        </div>
      </div>
    );
  }

  // ===== MAIN PURE WEBGL2 3D CITY DRIVING STAGE =====
  return (
    <div className="fixed inset-0 z-30 overflow-hidden bg-black select-none touch-none">
      {/* Real WebGL2 3D City & Highway Canvas */}
      <canvas ref={glCanvasRef} className="block h-full w-full" />
      {/* Lightweight 2D Rain & Impact Flash Overlay */}
      <canvas ref={fxCanvasRef} className="pointer-events-none fixed inset-0 h-full w-full" />

      {/* Top HUD Bar */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between px-4 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-4 rounded-md border border-white/15 bg-black/70 px-4 py-2 backdrop-blur-sm">
          <div>
            <div className="text-[10px] font-bold tracking-[0.16em] text-amber-300">{streetLabel}</div>
            <div className="font-mono-tech text-2xl font-bold text-neutral-100">
              {speedUi} <span className="text-xs font-normal text-neutral-400">км/ч</span>
            </div>
          </div>

          <div className="border-l border-white/15 pl-3">
            <div className="text-[10px] text-neutral-400">Пер.</div>
            <div className="font-mono-tech text-xl font-bold text-sky-300">{gearUi}</div>
          </div>

          <div className="border-l border-white/15 pl-3">
            <div className="text-[10px] text-neutral-400">Твари</div>
            <div
              className={`font-mono-tech text-xl font-bold ${
                policeState === 'cleared'
                  ? 'text-emerald-300'
                  : gapUi <= 12
                  ? 'text-red-400 animate-pulse'
                  : 'text-neutral-100'
              }`}
            >
              {policeState === 'cleared' ? 'ЧИСТО' : `${gapUi} м`}
            </div>
          </div>

          {comboUi > 1 && (
            <div className="rounded bg-amber-500/25 px-2 py-0.5 font-mono-tech text-xs font-bold text-amber-200">
              ×{comboUi}
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/20 bg-black/70 text-neutral-200 hover:border-amber-300"
            aria-label={muted ? 'Включить звук' : 'Выключить звук'}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onMenu}
            className="h-9 rounded-md border border-white/20 bg-black/70 px-3 text-xs font-semibold text-neutral-200 hover:border-amber-300"
          >
            Меню
          </button>
        </div>
      </div>

      {/* Real Rotated Top-Down GPS Mini-Map */}
      <GpsNavigator streets={cityWorld.streetSegments} waypoints={cityWorld.waypoints} gps={gpsUi} />

      {/* Zone / Near-Miss Banners */}
      <div className="pointer-events-none fixed inset-x-0 top-20 z-20 flex flex-col items-center gap-2 px-4">
        {zoneBanner && (
          <div className="rounded-md border border-amber-400/55 bg-black/75 px-4 py-1.5 text-center text-xs font-bold tracking-wider text-amber-200 backdrop-blur-sm">
            {zoneBanner}
          </div>
        )}
        {nearMissBanner && (
          <div className="rounded-md border border-sky-400/60 bg-sky-950/75 px-3 py-1 text-xs font-bold text-sky-200">
            {nearMissBanner}
          </div>
        )}
      </div>

      {/* Police Radio Banner & [R] Call Button */}
      {(radioLine || policeState === 'chasing') && (
        <div className="fixed inset-x-0 bottom-24 z-30 flex flex-col items-center gap-2 px-4">
          {radioLine && (
            <div className="max-w-xl rounded-md border border-blue-400/60 bg-blue-950/85 px-4 py-2 text-center text-xs font-semibold text-blue-100 shadow-lg backdrop-blur-sm sm:text-sm">
              {radioLine}
            </div>
          )}
          {policeState === 'chasing' && (
            <button
              type="button"
              onClick={handleTellPolice}
              className="inline-flex items-center gap-2 rounded-md border-2 border-blue-300 bg-blue-600/85 px-5 py-2 text-xs font-bold tracking-wide text-white shadow-[0_0_24px_rgba(59,130,246,0.6)] hover:bg-blue-500 animate-pulse"
            >
              <Radio className="h-4 w-4" />
              <span>Сказать полиции про тварей [R]</span>
            </button>
          )}
        </div>
      )}

      {/* Bottom Tachometer, Nitro & Touch Controls */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 pb-4 sm:px-6">
        {/* Left Touch Controls */}
        <div className="pointer-events-auto flex items-center gap-2 sm:hidden">
          <button
            type="button"
            onPointerDown={() => (keysRef.current.left = true)}
            onPointerUp={() => (keysRef.current.left = false)}
            onPointerLeave={() => (keysRef.current.left = false)}
            className="flex h-12 w-12 items-center justify-center rounded-md border border-white/25 bg-black/75 text-white active:bg-white/20"
            aria-label="Влево"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => (keysRef.current.right = true)}
            onPointerUp={() => (keysRef.current.right = false)}
            onPointerLeave={() => (keysRef.current.right = false)}
            className="flex h-12 w-12 items-center justify-center rounded-md border border-white/25 bg-black/75 text-white active:bg-white/20"
            aria-label="Вправо"
          >
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>

        {/* Center Compact RPM & Nitro Gauges */}
        <div className="mx-auto flex w-full max-w-sm flex-col gap-1.5 rounded-md border border-white/15 bg-black/75 px-3.5 py-2.5 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <span className="w-10 text-[10px] font-bold text-neutral-400">RPM</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
              <div
                className={`h-full transition-all duration-75 ${
                  rpmUi > 0.85 ? 'bg-red-500' : rpmUi > 0.65 ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.round(rpmUi * 100)}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-10 text-[10px] font-bold text-sky-300">NITRO</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-cyan-200 transition-all duration-75"
                style={{ width: `${nitroUi}%` }}
              />
            </div>
            <span className="font-mono-tech w-8 text-right text-[10px] font-bold text-sky-200">
              {nitroUi}%
            </span>
          </div>
          <div className="hidden text-center text-[10px] text-neutral-400 sm:block">
            W — газ · A/D — руль · S — тормоз · Пробел/Shift — НИТРО · R — рация ДПС
          </div>
        </div>

        {/* Right Touch Controls */}
        <div className="pointer-events-auto flex items-center gap-2 sm:hidden">
          <button
            type="button"
            onPointerDown={() => (keysRef.current.gas = true)}
            onPointerUp={() => (keysRef.current.gas = false)}
            onPointerLeave={() => (keysRef.current.gas = false)}
            className="flex h-12 w-12 items-center justify-center rounded-md border border-emerald-400/60 bg-emerald-950/65 text-emerald-200 active:bg-emerald-600/50"
            aria-label="Газ"
          >
            <ArrowUp className="h-5 w-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => (keysRef.current.brake = true)}
            onPointerUp={() => (keysRef.current.brake = false)}
            onPointerLeave={() => (keysRef.current.brake = false)}
            className="flex h-12 w-12 items-center justify-center rounded-md border border-red-400/50 bg-red-950/65 text-red-200 active:bg-red-600/50"
            aria-label="Тормоз"
          >
            <ArrowDown className="h-5 w-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => (keysRef.current.nitro = true)}
            onPointerUp={() => (keysRef.current.nitro = false)}
            onPointerLeave={() => (keysRef.current.nitro = false)}
            className="flex h-12 w-12 items-center justify-center rounded-md border border-sky-400/75 bg-sky-600/40 text-sky-100 active:bg-sky-500/60"
            aria-label="Нитро"
          >
            <Flame className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* WebGL2 Fallback Notice */}
      {glError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-6 text-center">
          <div className="max-w-md border border-amber-400/40 bg-[#0d1016] p-6">
            <p className="text-sm text-amber-200">{glError}</p>
            <button
              type="button"
              onClick={onMenu}
              className="mt-4 rounded-md border border-white/25 px-5 py-2 text-xs font-bold text-neutral-100"
            >
              В меню
            </button>
          </div>
        </div>
      )}

      {/* Win / Caught Result Modal */}
      {result && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 px-6 backdrop-blur-sm">
          <div
            className={`w-full max-w-md border bg-[#0b0e13] p-7 text-center shadow-2xl ${
              result.won ? 'border-emerald-400/50' : 'border-red-500/50'
            }`}
          >
            <h2
              className={`font-display text-3xl font-bold ${
                result.won ? 'text-emerald-300' : 'text-red-400'
              }`}
            >
              {result.won ? 'ТЫ УШЁЛ НА ВОЛГЕ!' : 'ТВАРИ ДОГНАЛИ!'}
            </h2>
            <p className="mt-2 text-sm text-neutral-300">
              {result.won
                ? result.policeHelped
                  ? 'Полиция провела тебя эскортом, шлюз запер тварей, а ты встретил рассвет на ГАЗ-24-10!'
                  : 'Ты прорвал ночной город, пролетел тоннель и мост и встретил рассвет!'
                : `До финиша оставалось ${result.distLeft} м. Притормаживай на поворотах и собирай нитро!`}
            </p>
            <div className="mt-5 grid grid-cols-3 gap-2 rounded-md border border-white/10 bg-black/50 p-3 text-xs">
              <div>
                <div className="text-neutral-400">Макс. скор.</div>
                <div className="font-mono-tech text-base font-bold text-amber-300">
                  {result.topSpeed}
                </div>
              </div>
              <div>
                <div className="text-neutral-400">Время</div>
                <div className="font-mono-tech text-base font-bold text-sky-300">
                  {result.timeSec} с
                </div>
              </div>
              <div>
                <div className="text-neutral-400">Обгонов</div>
                <div className="font-mono-tech text-base font-bold text-emerald-300">
                  {result.nearMisses}
                </div>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={restartDrive}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-amber-400/80 bg-amber-500/20 px-5 text-xs font-bold text-amber-100 hover:bg-amber-500/30"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Ещё заезд</span>
              </button>
              <button
                type="button"
                onClick={onMenu}
                className="h-10 rounded-md border border-white/25 bg-black/60 px-5 text-xs font-semibold text-neutral-200 hover:border-white/50"
              >
                В меню
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
