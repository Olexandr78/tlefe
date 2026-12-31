import React from 'react';
import { CornerUpLeft, CornerUpRight, ArrowUp, Navigation, ShieldCheck } from 'lucide-react';
import type { GpsWaypoint, StreetSegment2D } from '../game/cityMap';

export interface GpsState {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  monsters: [number, number][];
  policeCars: [number, number][];
  monstersCleared: boolean;
  policeEscort: boolean;
  nextWp: GpsWaypoint | null;
  distToNext: number;
  turnDir: 'left' | 'right' | 'straight';
  phaseBadge: 'УЛИЦЫ' | 'К ПОЛИЦИИ' | 'ЭСКОРТ' | 'ЧИСТО';
  progressPct: number;
  currentWpIdx: number;
}

interface GpsNavigatorProps {
  streets: StreetSegment2D[];
  waypoints: GpsWaypoint[];
  gps: GpsState;
}

export const GpsNavigator: React.FC<GpsNavigatorProps> = ({ streets, waypoints, gps }) => {
  const {
    playerX,
    playerZ,
    playerYaw,
    monsters,
    policeCars,
    monstersCleared,
    policeEscort,
    nextWp,
    distToNext,
    turnDir,
    phaseBadge,
    progressPct,
    currentWpIdx,
  } = gps;

  // Map center = player slightly below center so we see plenty of streets ahead!
  const cx = 68;
  const cy = 84;
  const scale = 0.44; // pixels per world meter (~260m ahead visible!)

  // Transform world (wx, wz) into player-oriented mini-map coords (forward = UP!)
  // Forward vector at yaw=0 is (0, -1). At yaw=+PI/2 (left/west), forward is (-1, 0).
  // Right vector is (cos(yaw), -sin(yaw)).
  const cosY = Math.cos(playerYaw);
  const sinY = Math.sin(playerYaw);
  const toMap = (wx: number, wz: number): [number, number] => {
    const dx = wx - playerX;
    const dz = wz - playerZ;
    // Project onto player's right and forward axes
    const localRight = dx * cosY - dz * sinY;
    const localForward = -dx * sinY - dz * cosY;
    return [cx + localRight * scale, cy - localForward * scale];
  };

  // Build highlighted route polyline from player through all remaining waypoints
  const routePts: string[] = [`${cx.toFixed(1)},${cy.toFixed(1)}`];
  for (let i = Math.max(0, currentWpIdx); i < waypoints.length; i++) {
    const [mx, my] = toMap(waypoints[i].x, waypoints[i].z);
    routePts.push(`${mx.toFixed(1)},${my.toFixed(1)}`);
  }

  const TurnIcon = monstersCleared
    ? ShieldCheck
    : turnDir === 'left'
    ? CornerUpLeft
    : turnDir === 'right'
    ? CornerUpRight
    : ArrowUp;

  const badgeColor =
    phaseBadge === 'ЧИСТО'
      ? 'text-emerald-300'
      : phaseBadge === 'ЭСКОРТ'
      ? 'text-blue-300'
      : 'text-amber-300';

  const routeColor = monstersCleared ? '#34d399' : policeEscort ? '#60a5fa' : '#fbbf24';

  return (
    <div className="pointer-events-none fixed left-4 top-20 z-20 flex flex-col gap-1.5 sm:left-5">
      <div className="w-[162px] overflow-hidden rounded-lg border border-sky-400/45 bg-black/85 shadow-[0_0_24px_rgba(14,165,233,0.3)] backdrop-blur-sm">
        {/* GPS Top Bar */}
        <div className="flex items-center justify-between border-b border-white/10 bg-sky-950/75 px-2.5 py-1">
          <div className="flex items-center gap-1 text-[10px] font-bold tracking-wider text-sky-300">
            <Navigation className="h-3 w-3" />
            <span>GPS 3D</span>
          </div>
          <span className={`font-mono-tech text-[9px] font-bold ${badgeColor}`}>
            {phaseBadge}
          </span>
        </div>

        {/* Real Rotated Top-Down 2D City Streets Mini-Map */}
        <svg viewBox="0 0 136 128" className="block h-[120px] w-full bg-[#050b14]">
          {/* Subtle radar rings */}
          <circle cx={cx} cy={cy} r="32" fill="none" stroke="rgba(56,189,248,0.12)" strokeWidth="0.8" />
          <circle cx={cx} cy={cy} r="62" fill="none" stroke="rgba(56,189,248,0.09)" strokeWidth="0.8" />

          {/* Real 3D Street & Highway Geometry rotated around the player! */}
          {streets.map((seg, idx) => {
            const p0 = toMap(seg.minX, seg.minZ);
            const p1 = toMap(seg.maxX, seg.minZ);
            const p2 = toMap(seg.maxX, seg.maxZ);
            const p3 = toMap(seg.minX, seg.maxZ);
            const pts = `${p0[0].toFixed(1)},${p0[1].toFixed(1)} ${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)} ${p3[0].toFixed(1)},${p3[1].toFixed(1)}`;
            return (
              <polygon
                key={idx}
                points={pts}
                fill={seg.isHighway ? '#1f2937' : '#263042'}
                stroke={seg.isHighway ? 'rgba(251,191,36,0.35)' : 'rgba(148,163,184,0.35)'}
                strokeWidth="0.7"
              />
            );
          })}

          {/* Highlighted remaining GPS route polyline */}
          <polyline
            points={routePts.join(' ')}
            fill="none"
            stroke={routeColor}
            strokeWidth="2.8"
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray={monstersCleared ? undefined : '5 3'}
            opacity="0.92"
          />

          {/* Key Landmark Waypoint Pins */}
          {waypoints.map((wp, idx) => {
            const [mx, my] = toMap(wp.x, wp.z);
            if (mx < -12 || mx > 148 || my < -12 || my > 140) return null;
            if (wp.kind === 'police') {
              return (
                <circle key={idx} cx={mx} cy={my} r="4.8" fill="#3b82f6" stroke="#fff" strokeWidth="1">
                  <animate attributeName="fill" values="#3b82f6;#ef4444;#3b82f6" dur="0.5s" repeatCount="indefinite" />
                </circle>
              );
            }
            if (wp.kind === 'clear_zone') {
              return (
                <rect key={idx} x={mx - 5} y={my - 3.5} width="10" height="7" rx="1.5" fill="#22c55e" stroke="#dcfce7" strokeWidth="0.9" />
              );
            }
            if (wp.kind === 'finish') {
              return <circle key={idx} cx={mx} cy={my} r="4.8" fill="#fde047" stroke="#fef9c3" strokeWidth="1" />;
            }
            return idx >= currentWpIdx ? (
              <circle key={idx} cx={mx} cy={my} r="2.2" fill="#38bdf8" />
            ) : null;
          })}

          {/* Flanking Live Police Escort Dots */}
          {policeCars.map(([px, pz], idx) => {
            const [mx, my] = toMap(px, pz);
            return (
              <circle key={`pol-${idx}`} cx={mx} cy={my} r="3.4" fill={idx === 0 ? '#3b82f6' : '#ef4444'}>
                <animate
                  attributeName="fill"
                  values={idx === 0 ? '#3b82f6;#ef4444;#3b82f6' : '#ef4444;#3b82f6;#ef4444'}
                  dur="0.4s"
                  repeatCount="indefinite"
                />
              </circle>
            );
          })}

          {/* Live Chasing Monster Red Dots (vanish once cleared at Quarantine Gate!) */}
          {!monstersCleared &&
            monsters.map(([mxW, mzW], idx) => {
              const [mx, my] = toMap(mxW, mzW);
              return <circle key={`mon-${idx}`} cx={mx} cy={my} r="2.9" fill="#ef4444" stroke="#7f1d1d" strokeWidth="0.6" />;
            })}

          {/* Player GAZ-24-10 Volga Chevron (always centered pointing UP!) */}
          <polygon
            points={`${cx},${cy - 7} ${cx - 5.5},${cy + 5.5} ${cx},${cy + 2.5} ${cx + 5.5},${cy + 5.5}`}
            fill="#f59e0b"
            stroke="#fef3c7"
            strokeWidth="1.2"
          />
        </svg>

        {/* Bottom GPS Turn Guidance Bar */}
        <div
          className={`flex items-center gap-1.5 border-t border-white/10 px-2 py-1.5 ${
            monstersCleared
              ? 'bg-emerald-500/20'
              : turnDir !== 'straight'
              ? 'bg-sky-500/20'
              : 'bg-black/60'
          }`}
        >
          <TurnIcon
            className={`h-4 w-4 shrink-0 ${
              monstersCleared
                ? 'text-emerald-300'
                : turnDir !== 'straight'
                ? 'text-sky-300 animate-pulse'
                : 'text-amber-300'
            }`}
          />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[10px] font-bold text-neutral-100">
              {nextWp ? nextWp.label : 'Трасса к рассвету!'}
            </div>
            <div className="font-mono-tech text-[9px] text-neutral-400">
              {nextWp ? `${Math.max(0, Math.round(distToNext))} м · ${Math.round(progressPct)}%` : '100%'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
