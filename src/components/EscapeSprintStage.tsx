import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Zap } from 'lucide-react';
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
} from '../engine/webgl3dWorld';
import { buildEscapeSprintWorld, isInsideAnyBox } from '../game/cityMap';
import { CHARACTERS } from '../game/encounters';

interface EscapeSprintStageProps {
  onReachedCar: (elapsedSec: number, staminaLeft: number) => void;
  onSkip: () => void;
}

interface Chaser {
  x: number;
  z: number;
  speed: number;
  texKey: 'mimic_tall' | 'mimic_photo' | 'mimic_hands';
  phase: number;
  width: number;
  height: number;
}

export const EscapeSprintStage: React.FC<EscapeSprintStageProps> = ({
  onReachedCar,
  onSkip,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [distLeft, setDistLeft] = useState(52);
  const [monsterGap, setMonsterGap] = useState(14);
  const [stamina, setStamina] = useState(100);
  const [elapsedUi, setElapsedUi] = useState(0);
  const [inCourtyard, setInCourtyard] = useState(false);
  const [sprintingUi, setSprintingUi] = useState(false);
  const [caught, setCaught] = useState(false);
  const [reached, setReached] = useState(false);
  const [runSeed, setRunSeed] = useState(0);
  const [glError, setGlError] = useState('');

  const inputRef = useRef({
    forward: false,
    backward: false,
    left: false,
    right: false,
    turnLeft: false,
    turnRight: false,
    sprint: false,
  });
  const lookYawOffsetRef = useRef(0);
  const pointerDownRef = useRef<{ x: number; yaw: number } | null>(null);
  const lookModeRef = useRef(false);
  const lastLookXRef = useRef<number | null>(null);

  const resetSprint = () => {
    setCaught(false);
    setReached(false);
    setStamina(100);
    setElapsedUi(0);
    setInCourtyard(false);
    inputRef.current = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      turnLeft: false,
      turnRight: false,
      sprint: false,
    };
    setRunSeed((s) => s + 1);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'ц' || e.key === 'ArrowUp') {
        e.preventDefault();
        inputRef.current.forward = true;
      }
      if (k === 's' || k === 'ы' || e.key === 'ArrowDown') {
        e.preventDefault();
        inputRef.current.backward = true;
      }
      if (k === 'a' || k === 'ф') inputRef.current.left = true;
      if (k === 'd' || k === 'в') inputRef.current.right = true;
      if (k === 'q' || k === 'й' || e.key === 'ArrowLeft') inputRef.current.turnLeft = true;
      if (k === 'e' || k === 'у' || e.key === 'ArrowRight') inputRef.current.turnRight = true;
      if (e.key === 'Shift') inputRef.current.sprint = true;
      if (e.key === 'Escape') onSkip();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'ц' || e.key === 'ArrowUp') inputRef.current.forward = false;
      if (k === 's' || k === 'ы' || e.key === 'ArrowDown') inputRef.current.backward = false;
      if (k === 'a' || k === 'ф') inputRef.current.left = false;
      if (k === 'd' || k === 'в') inputRef.current.right = false;
      if (k === 'q' || k === 'й' || e.key === 'ArrowLeft') inputRef.current.turnLeft = false;
      if (k === 'e' || k === 'у' || e.key === 'ArrowRight') inputRef.current.turnRight = false;
      if (e.key === 'Shift') inputRef.current.sprint = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [onSkip]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let world: WebGL3DWorld;
    try {
      world = new WebGL3DWorld(canvas);
    } catch {
      setGlError('WebGL2 недоступен в этом браузере. Нажмите «Сразу к Волге».');
      return;
    }

    const escData = buildEscapeSprintWorld();
    const envMesh = world.createMesh(escData.mesh);

    // Build idling black GAZ-24-10 Volga parked in the rainy courtyard
    const volgaMb = new MeshBuilder();
    volgaMb.addVolgaMesh({ bodyColor: [0.06, 0.07, 0.1], brakeGlow: true });
    const volgaMesh = world.createMesh(volgaMb.toFloat32());

    const texMap: Record<Chaser['texKey'], WebGLTexture> = {
      mimic_tall: world.loadTexture(CHARACTERS.mimic_tall.src),
      mimic_photo: world.loadTexture(CHARACTERS.mimic_photo.src),
      mimic_hands: world.loadTexture(CHARACTERS.mimic_hands.src),
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    };
    resize();
    window.addEventListener('resize', resize);

    let px = escData.startPos[0];
    let pz = escData.startPos[2];
    const eyeHeight = escData.startPos[1];
    let yaw = 0; // 0 looks North (-Z) straight through lobby doorway to Volga!
    let staminaVal = 100;
    let exhausted = false;
    let bobPhase = 0;
    let stepAccum = 0;
    let stepSide = -0.35;
    let elapsed = 0;
    let done = false;
    let isCaught = false;
    let lastUi = 0;

    // 3 real 3D horror monsters emerging from the stairwell behind the player
    const chasers: Chaser[] = [
      { x: -1.1, z: 14.5, speed: 5.55, texKey: 'mimic_tall', phase: 0, width: 1.9, height: 3.15 },
      { x: 1.2, z: 16.5, speed: 5.3, texKey: 'mimic_photo', phase: 1.8, width: 1.75, height: 2.65 },
      { x: 0.0, z: 18.2, speed: 5.15, texKey: 'mimic_hands', phase: 3.6, width: 1.85, height: 2.75 },
    ];

    const identity = mat4Identity();
    const volgaPos = escData.volgaPos;
    const volgaModel = mat4Model(volgaPos[0], volgaPos[1], volgaPos[2], 0.08, 0, 0);

    let rafId = 0;
    let lastNow = performance.now();

    const frame = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - lastNow) * 0.001));
      lastNow = now;
      const tSec = now * 0.001;

      const inp = inputRef.current;

      if (!done && !isCaught) {
        elapsed += dt;
        horrorAudio.unlock();

        // Smooth keyboard turning (Q/E or Left/Right arrows)
        if (inp.turnLeft) yaw += dt * 2.1;
        if (inp.turnRight) yaw -= dt * 2.1;

        const viewYaw = yaw + lookYawOffsetRef.current;

        // Forward (-Z when yaw=0) and Right (+X when yaw=0)
        const fwdX = -Math.sin(viewYaw);
        const fwdZ = -Math.cos(viewYaw);
        const rgtX = Math.cos(viewYaw);
        const rgtZ = -Math.sin(viewYaw);

        let moveX = 0;
        let moveZ = 0;
        if (inp.forward) { moveX += fwdX; moveZ += fwdZ; }
        if (inp.backward) { moveX -= fwdX; moveZ -= fwdZ; }
        if (inp.right) { moveX += rgtX; moveZ += rgtZ; }
        if (inp.left) { moveX -= rgtX; moveZ -= rgtZ; }

        const moveMag = Math.hypot(moveX, moveZ);
        const wantsMove = moveMag > 0.01;
        const canSprint = !exhausted && staminaVal > 2;
        const sprinting = wantsMove && inp.sprint && canSprint;

        if (sprinting) {
          staminaVal = Math.max(0, staminaVal - dt * 24);
          if (staminaVal <= 1) exhausted = true;
        } else {
          staminaVal = Math.min(100, staminaVal + dt * (wantsMove ? 7 : 18));
          if (exhausted && staminaVal >= 22) exhausted = false;
        }

        const speed = sprinting ? 9.6 : wantsMove ? 6.1 : 0;
        if (wantsMove) {
          const nx = moveX / moveMag;
          const nz = moveZ / moveMag;
          const nextX = px + nx * speed * dt;
          const nextZ = pz + nz * speed * dt;

          // Real AABB sliding collision against walls, pillars, and courtyard crates!
          if (!isInsideAnyBox(nextX, pz, escData.colliders, 0.45)) {
            px = nextX;
          }
          if (!isInsideAnyBox(px, nextZ, escData.colliders, 0.45)) {
            pz = nextZ;
          }

          bobPhase += dt * (sprinting ? 14.5 : 10.2);
          stepAccum += speed * dt;
          if (stepAccum >= (sprinting ? 3.2 : 2.5)) {
            stepAccum = 0;
            stepSide = -stepSide;
            horrorAudio.playFootstep(stepSide, pz < -18);
          }
        } else {
          bobPhase += dt * 1.4;
        }

        // Update chasing 3D monsters steering directly toward the player
        let minGap = 999;
        for (const ch of chasers) {
          const dx = px - ch.x;
          const dz = pz - ch.z;
          const d = Math.hypot(dx, dz) || 1;
          const chaseSpeed = ch.speed + Math.max(0, elapsed - 3) * 0.11;
          ch.x += (dx / d) * chaseSpeed * dt;
          ch.z += (dz / d) * chaseSpeed * dt;
          const newD = Math.hypot(px - ch.x, pz - ch.z);
          if (newD < minGap) minGap = newD;
        }

        const distToVolga = Math.hypot(px - volgaPos[0], pz - volgaPos[2]);

        // Win: physically reached the idling black Volga!
        if (distToVolga <= 4.9) {
          done = true;
          setReached(true);
          horrorAudio.playMetalThud(0, 0.78, 0);
          window.setTimeout(() => {
            onReachedCar(Math.round(elapsed * 10) / 10, Math.round(staminaVal));
          }, 520);
        } else if (minGap <= 1.65) {
          // Caught by monsters!
          isCaught = true;
          horrorAudio.playHorrorStinger(0.95);
          setCaught(true);
        }

        if (now - lastUi > 60) {
          setDistLeft(Math.max(0, Math.round(distToVolga - 3.5)));
          setMonsterGap(Math.max(0, Math.round(minGap)));
          setStamina(Math.round(staminaVal));
          setElapsedUi(Math.round(elapsed * 10) / 10);
          setInCourtyard(pz < -18);
          setSprintingUi(sprinting);
          lastUi = now;
        }
      }

      // Compute camera matrices (pure real 3D WebGL2!)
      const activeYaw = yaw + lookYawOffsetRef.current;
      const fwdX = -Math.sin(activeYaw);
      const fwdZ = -Math.cos(activeYaw);
      const camRight: Vec3 = [Math.cos(activeYaw), 0, -Math.sin(activeYaw)];
      const bobY = Math.sin(bobPhase) * (inp.forward || inp.backward || inp.left || inp.right ? 0.09 : 0.015);
      const bobX = Math.cos(bobPhase * 0.5) * 0.04;
      const camPos: Vec3 = [px + camRight[0] * bobX, eyeHeight + bobY, pz + camRight[2] * bobX];
      const lookTarget: Vec3 = [camPos[0] + fwdX * 8, eyeHeight + bobY * 0.45 - 0.12, camPos[2] + fwdZ * 8];

      const aspect = canvas.width / Math.max(1, canvas.height);
      const proj = mat4Perspective(1.12, aspect, 0.2, 160);
      const view = mat4LookAt(camPos, lookTarget, [0, 1, 0]);
      const viewProj = mat4Multiply(proj, view);

      // Real dynamic point lights (flashlight + hallway lamps + red Volga taillights + courtyard lamps)
      const lights: PointLight3D[] = [
        { pos: [camPos[0] + fwdX * 2.5, camPos[1] - 0.1, camPos[2] + fwdZ * 2.5], color: [0.95, 0.92, 0.82], radius: 18 },
        { pos: [volgaPos[0] - 0.7, 0.75, volgaPos[2] + 3.2], color: [1.3, 0.14, 0.12], radius: 15 },
        { pos: [volgaPos[0] + 0.7, 0.75, volgaPos[2] + 3.2], color: [1.3, 0.14, 0.12], radius: 15 },
        { pos: [0, 3.3, -17.6], color: [0.22, 1.0, 0.52], radius: 14 },
        { pos: escData.lampLights[2] ?? [-7.4, 6.6, -28], color: [1.0, 0.78, 0.44], radius: 24 },
        { pos: escData.lampLights[3] ?? [7.4, 6.6, -42], color: [1.0, 0.78, 0.44], radius: 24 },
      ];

      // Subtle atmospheric indoor->outdoor sky shift
      const outdoorBlend = Math.max(0, Math.min(1, (-pz - 14) / 14));
      const sky: Vec3 = [0.02 + outdoorBlend * 0.02, 0.025 + outdoorBlend * 0.035, 0.04 + outdoorBlend * 0.06];
      const fogDensity = 0.00052 - outdoorBlend * 0.00024;

      world.beginFrame(
        sky,
        fogDensity,
        camPos,
        viewProj,
        [0.16, 0.18, 0.24],
        [0.3, 0.8, 0.5],
        [0.24, 0.28, 0.4],
        lights,
        tSec
      );

      // Draw static 3D hallway + courtyard + buildings + trees + crates
      world.drawMesh(envMesh, identity);

      // Draw idling black 3D Volga with glowing red taillights!
      world.drawMesh(volgaMesh, volgaModel);

      // Draw chasing 3D billboard horror monsters (sort far-to-near)
      const sorted = [...chasers].sort(
        (a, b) => Math.hypot(b.x - camPos[0], b.z - camPos[2]) - Math.hypot(a.x - camPos[0], a.z - camPos[2])
      );
      for (const ch of sorted) {
        const sway = Math.sin(tSec * 4.5 + ch.phase) * 0.14;
        const hop = Math.abs(Math.sin(tSec * 6.5 + ch.phase)) * 0.16;
        world.drawSprite(
          texMap[ch.texKey],
          viewProj,
          [ch.x + sway, ch.height * 0.5 + hop, ch.z],
          camRight,
          [ch.width, ch.height],
          0.96,
          [0.95, 0.88, 0.9]
        );
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      world.disposeMesh(envMesh);
      world.disposeMesh(volgaMesh);
      world.dispose();
    };
  }, [runSeed, onReachedCar]);

  const setBtn = (key: keyof typeof inputRef.current, val: boolean) => {
    inputRef.current[key] = val;
  };

  const danger = Math.max(0, Math.min(1, 1 - monsterGap / 11));

  return (
    <div
      className="fixed inset-0 z-40 overflow-hidden bg-black select-none touch-none"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        if (e.button === 2) {
          e.preventDefault();
          lookModeRef.current = !lookModeRef.current;
          lastLookXRef.current = lookModeRef.current ? e.clientX : null;
          pointerDownRef.current = null;
          return;
        }
        if (e.button !== 0) return;
        pointerDownRef.current = { x: e.clientX, yaw: lookYawOffsetRef.current };
      }}
      onPointerMove={(e) => {
        if (lookModeRef.current) {
          if (lastLookXRef.current !== null) {
            const dx = e.clientX - lastLookXRef.current;
            lookYawOffsetRef.current = Math.max(-1.4, Math.min(1.4, lookYawOffsetRef.current - dx * 0.0045));
          }
          lastLookXRef.current = e.clientX;
          return;
        }
        if (!pointerDownRef.current) return;
        const dx = e.clientX - pointerDownRef.current.x;
        lookYawOffsetRef.current = Math.max(-1.4, Math.min(1.4, pointerDownRef.current.yaw - dx * 0.0045));
      }}
      onPointerUp={() => {
        pointerDownRef.current = null;
      }}
      onPointerCancel={() => {
        pointerDownRef.current = null;
        lastLookXRef.current = null;
      }}
      onPointerLeave={() => {
        lastLookXRef.current = null;
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Danger crimson vignette when monsters close in */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          boxShadow: danger > 0.15 ? `inset 0 0 130px rgba(220,25,25,${danger * 0.72})` : undefined,
        }}
      />

      {/* Top HUD */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between px-5 py-4">
        <div className="flex flex-wrap items-center gap-5 rounded-md border border-white/15 bg-black/65 px-4 py-2.5 backdrop-blur-sm">
          <div>
            <div className="text-[10px] font-semibold tracking-[0.18em] text-amber-300">
              {inCourtyard ? 'ДВОР · ДОБЕГИ ДО ВОЛГИ' : 'ВЫХОД ИЗ ЗДАНИЯ · НАЙДИ ДВЕРЬ'}
            </div>
            <div className="font-mono-tech text-2xl font-bold text-neutral-100">
              {distLeft} м <span className="text-xs font-normal text-neutral-400">до Волги</span>
            </div>
          </div>
          <div className="border-l border-white/15 pl-4">
            <div className="text-[10px] text-neutral-400">Твари сзади</div>
            <div className={`font-mono-tech text-xl font-bold ${monsterGap <= 7 ? 'text-red-400 animate-pulse' : 'text-neutral-200'}`}>
              {monsterGap} м
            </div>
          </div>
          <div className="border-l border-white/15 pl-4">
            <div className="text-[10px] text-neutral-400">Время</div>
            <div className="font-mono-tech text-xl font-bold text-sky-300">{elapsedUi.toFixed(1)} с</div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="pointer-events-auto rounded-md border border-white/25 bg-black/65 px-4 py-2 text-xs font-semibold text-neutral-200 hover:border-amber-300 hover:text-white"
        >
          Сразу к Волге [Esc]
        </button>
      </div>

      {/* Bottom Stamina & Controls Hint */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2.5 px-5 pb-6">
        <div className="text-center text-xs font-medium text-neutral-200 drop-shadow">
          {reached
            ? 'ПРЫГАЕШЬ В ЗАВЕДЁННУЮ ВОЛГУ!'
            : 'WASD / Стрелки — бежать в 3D · Shift — рывок · Q/E, ЛКМ или переключаемый ПКМ — обзор'}
        </div>

        {/* Real Stamina Bar */}
        <div className="flex w-full max-w-sm items-center gap-2.5 rounded-md border border-white/15 bg-black/70 px-3 py-2 backdrop-blur-sm">
          <span className="text-[11px] font-semibold text-neutral-300">Силы</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/15">
            <div
              className={`h-full transition-all duration-75 ${
                stamina < 22
                  ? 'bg-red-500'
                  : sprintingUi
                  ? 'bg-gradient-to-r from-amber-300 to-sky-300'
                  : 'bg-emerald-400'
              }`}
              style={{ width: `${stamina}%` }}
            />
          </div>
          <span className="font-mono-tech w-9 text-right text-xs font-bold text-neutral-100">{stamina}%</span>
        </div>

        {/* Compact Touch Controls for mobile/tablet */}
        <div className="pointer-events-auto flex items-center gap-2 sm:hidden">
          <button
            type="button"
            onPointerDown={() => setBtn('left', true)}
            onPointerUp={() => setBtn('left', false)}
            onPointerLeave={() => setBtn('left', false)}
            className="flex h-12 w-12 items-center justify-center rounded-md border border-white/25 bg-black/70 text-white active:bg-white/20"
            aria-label="Влево"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => setBtn('forward', true)}
            onPointerUp={() => setBtn('forward', false)}
            onPointerLeave={() => setBtn('forward', false)}
            className="flex h-12 w-12 items-center justify-center rounded-md border border-emerald-400/70 bg-emerald-600/30 text-emerald-100 active:bg-emerald-500/50"
            aria-label="Вперёд"
          >
            <ArrowUp className="h-5 w-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => setBtn('backward', true)}
            onPointerUp={() => setBtn('backward', false)}
            onPointerLeave={() => setBtn('backward', false)}
            className="flex h-12 w-12 items-center justify-center rounded-md border border-white/25 bg-black/70 text-white active:bg-white/20"
            aria-label="Назад"
          >
            <ArrowDown className="h-5 w-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => setBtn('right', true)}
            onPointerUp={() => setBtn('right', false)}
            onPointerLeave={() => setBtn('right', false)}
            className="flex h-12 w-12 items-center justify-center rounded-md border border-white/25 bg-black/70 text-white active:bg-white/20"
            aria-label="Вправо"
          >
            <ArrowRight className="h-5 w-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => setBtn('sprint', true)}
            onPointerUp={() => setBtn('sprint', false)}
            onPointerLeave={() => setBtn('sprint', false)}
            className="flex h-12 items-center gap-1 rounded-md border border-amber-400/75 bg-amber-500/30 px-3 text-xs font-bold text-amber-100 active:bg-amber-500/50"
          >
            <Zap className="h-4 w-4" />
            <span>Бег</span>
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
              onClick={onSkip}
              className="mt-4 rounded-md border border-amber-400 bg-amber-500/20 px-5 py-2 text-xs font-bold text-amber-100"
            >
              Сразу к Волге
            </button>
          </div>
        </div>
      )}

      {/* Caught Retry Overlay */}
      {caught && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 px-6 backdrop-blur-sm">
          <div className="w-full max-w-md border border-red-500/45 bg-[#0b0d10] p-7 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-bold text-red-400">
              Твари догнали во дворе!
            </h2>
            <p className="mt-2 text-sm text-neutral-300">
              Держи Shift для рывка мимо колонн и ящиков прямо к горящим фарам чёрной Волги!
            </p>
            <button
              type="button"
              onClick={resetSprint}
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-md border border-amber-400/80 bg-amber-500/20 px-6 text-sm font-semibold text-amber-100 hover:bg-amber-500/30"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Бежать снова</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
