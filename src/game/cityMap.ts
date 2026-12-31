import { MeshBuilder, type Vec3 } from '../engine/webgl3dWorld';

export interface Box2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GpsWaypoint {
  x: number;
  z: number;
  label: string;
  street: string;
  kind: 'street' | 'police' | 'tunnel' | 'bridge' | 'clear_zone' | 'finish';
}

export interface StreetSegment2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  isHighway?: boolean;
}

export interface TrafficSpawn {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  speed: number;
  color: Vec3;
  yaw: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface EscapeWorldData {
  mesh: Float32Array;
  colliders: Box2D[];
  lampLights: Vec3[];
  volgaPos: Vec3;
  startPos: Vec3;
}

export interface CityWorldData {
  mesh: Float32Array;
  roadRects: Box2D[];
  streetSegments: StreetSegment2D[];
  waypoints: GpsWaypoint[];
  lampLights: Vec3[];
  traffic: TrafficSpawn[];
  policePostPos: Vec3;
  clearGateZ: number;
  clearGateX: number;
  finishZ: number;
  startPos: Vec3;
}

const BUILDING_PALETTES: Vec3[] = [
  [0.14, 0.16, 0.21],
  [0.18, 0.17, 0.20],
  [0.13, 0.17, 0.19],
  [0.17, 0.15, 0.18],
  [0.15, 0.18, 0.23],
];

const SHOP_NEONS: Vec3[] = [
  [0.12, 0.85, 0.45], // pharmacy green
  [0.95, 0.62, 0.12], // bakery amber
  [0.92, 0.22, 0.22], // cafe red
  [0.24, 0.72, 0.98], // market cyan
];

function addLamppost(mb: MeshBuilder, x: number, z: number, armDirX: number, armDirZ: number, height = 7.4): Vec3 {
  mb.addBox(x, height * 0.5, z, 0.22, height, 0.22, [0.22, 0.25, 0.3], 0);
  const bx = x + armDirX * 1.4;
  const bz = z + armDirZ * 1.4;
  mb.addBox(x + armDirX * 0.7, height - 0.1, z + armDirZ * 0.7, Math.abs(armDirX) * 1.6 + 0.18, 0.16, Math.abs(armDirZ) * 1.6 + 0.18, [0.25, 0.28, 0.34], 0);
  mb.addBox(bx, height - 0.22, bz, 0.48, 0.18, 0.48, [1.0, 0.86, 0.52], 5);
  return [bx, height - 0.6, bz];
}

function addTree(mb: MeshBuilder, x: number, z: number, seed: number): void {
  const th = 2.6 + (seed % 3) * 0.45;
  mb.addBox(x, th * 0.5, z, 0.35, th, 0.35, [0.2, 0.14, 0.1], 0);
  const cr = 1.6 + (seed % 2) * 0.5;
  mb.addBox(x, th + cr * 0.45, z, cr * 1.6, cr * 1.35, cr * 1.6, [0.07, 0.2, 0.12], 0);
  mb.addBox(x, th + cr * 1.15, z, cr * 1.05, cr * 0.8, cr * 1.05, [0.09, 0.25, 0.14], 0);
}

function addCrosswalkZ(mb: MeshBuilder, cx: number, cz: number, roadW: number, alongZ: boolean): void {
  const count = 6;
  const span = roadW * 0.82;
  const stripeW = span / (count * 2 - 1);
  for (let i = 0; i < count; i++) {
    const off = -span * 0.5 + stripeW * (i * 2 + 0.5);
    if (alongZ) {
      mb.addBox(cx + off, 0.035, cz, stripeW * 0.9, 0.04, 3.2, [0.85, 0.88, 0.92], 4);
    } else {
      mb.addBox(cx, 0.035, cz + off, 3.2, 0.04, stripeW * 0.9, [0.85, 0.88, 0.92], 4);
    }
  }
}

function addTrafficLight(mb: MeshBuilder, x: number, z: number): void {
  mb.addBox(x, 2.6, z, 0.2, 5.2, 0.2, [0.18, 0.2, 0.24], 0);
  mb.addBox(x, 4.7, z, 0.48, 1.25, 0.48, [0.06, 0.06, 0.08], 0);
  mb.addBox(x, 5.05, z, 0.52, 0.25, 0.52, [0.95, 0.16, 0.16], 5);
  mb.addBox(x, 4.7, z, 0.52, 0.22, 0.52, [0.95, 0.65, 0.1], 5);
  mb.addBox(x, 4.35, z, 0.52, 0.25, 0.52, [0.16, 0.95, 0.35], 5);
}

/**
 * REAL 3D First-Person Escape World:
 * Stairwell Lobby -> Exit Doorway -> Rainy Courtyard -> Idling black GAZ-24-10 Volga!
 */
export function buildEscapeSprintWorld(): EscapeWorldData {
  const mb = new MeshBuilder();
  const colliders: Box2D[] = [];
  const lampLights: Vec3[] = [];

  // Hallway / Lobby floor (x: -4..4, z: -18..6)
  mb.addGroundQuad(-4, 4, -18, 6, 0, [0.15, 0.16, 0.18], 3, 2.5);
  // Lobby ceiling
  mb.addQuad([-4, 4.2, -18], [4, 4.2, -18], [4, 4.2, 6], [-4, 4.2, 6], [0.1, 0.11, 0.13], 0, 1, 1, [0, -1, 0]);
  // Lobby side walls & back wall
  mb.addBox(-4.4, 2.1, -6, 0.8, 4.2, 24, [0.16, 0.17, 0.19], 2, 4);
  mb.addBox(4.4, 2.1, -6, 0.8, 4.2, 24, [0.16, 0.17, 0.19], 2, 4);
  mb.addBox(0, 2.1, 6.4, 9.6, 4.2, 0.8, [0.12, 0.13, 0.15], 0);
  colliders.push({ minX: -5, maxX: -3.6, minZ: -18, maxZ: 7 });
  colliders.push({ minX: 3.6, maxX: 5, minZ: -18, maxZ: 7 });
  colliders.push({ minX: -5, maxX: 5, minZ: 5.4, maxZ: 7 });

  // Interior pillars to weave around!
  const pillars: [number, number][] = [
    [-1.6, -5],
    [1.8, -11],
  ];
  for (const [px, pz] of pillars) {
    mb.addBox(px, 2.1, pz, 0.9, 4.2, 0.9, [0.22, 0.23, 0.26], 0);
    colliders.push({ minX: px - 0.65, maxX: px + 0.65, minZ: pz - 0.65, maxZ: pz + 0.65 });
  }

  // Exit doorframe glowing green "ВЫХОД" sign at z = -18
  mb.addBox(-3.0, 2.1, -18, 2.0, 4.2, 0.7, [0.14, 0.15, 0.17], 0);
  mb.addBox(3.0, 2.1, -18, 2.0, 4.2, 0.7, [0.14, 0.15, 0.17], 0);
  mb.addBox(0, 3.65, -18, 4.4, 1.1, 0.7, [0.14, 0.15, 0.17], 0);
  mb.addBox(0, 3.2, -17.6, 1.7, 0.45, 0.12, [0.14, 0.95, 0.42], 5);
  colliders.push({ minX: -4.2, maxX: -2.0, minZ: -18.5, maxZ: -17.5 });
  colliders.push({ minX: 2.0, maxX: 4.2, minZ: -18.5, maxZ: -17.5 });

  // Hallway overhead lamp
  mb.addBox(0, 4.05, -6, 1.8, 0.14, 0.5, [1.0, 0.9, 0.68], 5);
  lampLights.push([0, 3.4, -6]);
  lampLights.push([0, 3.0, -16]);

  // Rainy courtyard asphalt outside (x: -22..22, z: -66..-18)
  mb.addGroundQuad(-24, 24, -68, -18, 0, [0.11, 0.12, 0.15], 1, 6);
  // Courtyard sidewalks
  mb.addBox(-14, 0.12, -43, 8, 0.24, 50, [0.22, 0.24, 0.28], 3, 2);
  mb.addBox(14, 0.12, -43, 8, 0.24, 50, [0.22, 0.24, 0.28], 3, 2);
  // Courtyard perimeter Soviet apartment blocks
  mb.addBuilding(-22, -32, 10, 22, 22, [0.14, 0.16, 0.21], [0.95, 0.62, 0.12]);
  mb.addBuilding(-22, -55, 10, 20, 20, [0.16, 0.17, 0.22]);
  mb.addBuilding(22, -32, 10, 24, 22, [0.15, 0.16, 0.20], [0.12, 0.85, 0.45]);
  mb.addBuilding(22, -55, 10, 19, 20, [0.13, 0.16, 0.21]);
  mb.addBuilding(0, -68, 52, 22, 10, [0.14, 0.15, 0.20]);

  colliders.push({ minX: -28, maxX: -12, minZ: -68, maxZ: -18 });
  colliders.push({ minX: 12, maxX: 28, minZ: -68, maxZ: -18 });
  colliders.push({ minX: -28, maxX: 28, minZ: -68, maxZ: -60 });

  // Courtyard obstacles (barrels & concrete planter) to physically dodge around!
  const crates: [number, number, number, number][] = [
    [-2.5, -28, 1.5, 1.5],
    [2.8, -36, 1.8, 1.4],
  ];
  for (const [cx, cz, cw, cd] of crates) {
    mb.addBox(cx, 0.55, cz, cw, 1.1, cd, [0.65, 0.2, 0.16], 0);
    mb.addBox(cx, 1.16, cz, cw * 0.9, 0.15, cd * 0.9, [0.95, 0.68, 0.12], 5);
    colliders.push({ minX: cx - cw * 0.6, maxX: cx + cw * 0.6, minZ: cz - cd * 0.6, maxZ: cz + cd * 0.6 });
  }

  // Courtyard trees & glowing streetlamps
  addTree(mb, -9.2, -26, 1);
  addTree(mb, 9.2, -31, 2);
  addTree(mb, -9.5, -46, 3);
  addTree(mb, 9.5, -50, 4);

  lampLights.push(addLamppost(mb, -8.8, -28, 1, 0, 7.2));
  lampLights.push(addLamppost(mb, 8.8, -42, -1, 0, 7.2));
  lampLights.push([0, 1.1, -46.5]); // Volga taillight bounce in courtyard!

  // Parked static Lada on side
  mb.addBox(-7.4, 0.72, -38, 1.7, 1.1, 3.8, [0.45, 0.12, 0.12], 6);

  return {
    mesh: mb.toFloat32(),
    colliders,
    lampLights,
    startPos: [0, 1.65, 2.5],
    volgaPos: [0, 0, -49.5],
  };
}

/**
 * REAL Interconnected 3D City Streets Grid + Police Post + Tunnel + Bridge + Quarantine Gate + Dawn Highway!
 * Player physically drives around actual 90-degree street corners flanked by towering 3D panel buildings!
 */
export function buildCityAndHighwayWorld(): CityWorldData {
  const mb = new MeshBuilder();
  const roadRects: Box2D[] = [];
  const streetSegments: StreetSegment2D[] = [];
  const lampLights: Vec3[] = [];
  const traffic: TrafficSpawn[] = [];

  const roadW = 18; // real wide Soviet urban avenue (3 lanes + room for drift!)
  const hw = roadW * 0.5;
  const hwyW = 32.64; // +36% wider highway
  const hhwy = hwyW * 0.5;

  const addStreetZ = (cx: number, minZ: number, maxZ: number, isHwy = false) => {
    const rw = isHwy ? hwyW : roadW;
    const hrw = rw * 0.5;
    mb.addGroundQuad(cx - hrw, cx + hrw, minZ, maxZ, 0, [0.10, 0.11, 0.14], 1, 6);
    roadRects.push({ minX: cx - hrw, maxX: cx + hrw, minZ, maxZ });
    streetSegments.push({ minX: cx - hrw, maxX: cx + hrw, minZ, maxZ, isHighway: isHwy });

    // Double yellow center line
    mb.addBox(cx - 0.16, 0.02, (minZ + maxZ) * 0.5, 0.14, 0.02, maxZ - minZ - 14, [0.92, 0.68, 0.12], 4);
    mb.addBox(cx + 0.16, 0.02, (minZ + maxZ) * 0.5, 0.14, 0.02, maxZ - minZ - 14, [0.92, 0.68, 0.12], 4);

    // Sidewalks & curbs
    const sw = isHwy ? 2.0 : 5.5;
    mb.addBox(cx - hrw - sw * 0.5, 0.14, (minZ + maxZ) * 0.5, sw, 0.28, maxZ - minZ, [0.22, 0.24, 0.29], 3, 2.5);
    mb.addBox(cx + hrw + sw * 0.5, 0.14, (minZ + maxZ) * 0.5, sw, 0.28, maxZ - minZ, [0.22, 0.24, 0.29], 3, 2.5);
  };

  const addStreetX = (cz: number, minX: number, maxX: number) => {
    mb.addGroundQuad(minX, maxX, cz - hw, cz + hw, 0, [0.10, 0.11, 0.14], 1, 6);
    roadRects.push({ minX, maxX, minZ: cz - hw, maxZ: cz + hw });
    streetSegments.push({ minX, maxX, minZ: cz - hw, maxZ: cz + hw });

    // Double yellow center line
    mb.addBox((minX + maxX) * 0.5, 0.02, cz - 0.16, maxX - minX - 14, 0.02, 0.14, [0.92, 0.68, 0.12], 4);
    mb.addBox((minX + maxX) * 0.5, 0.02, cz + 0.16, maxX - minX - 14, 0.02, 0.14, [0.92, 0.68, 0.12], 4);

    // Raised sidewalks
    mb.addBox((minX + maxX) * 0.5, 0.14, cz - hw - 2.75, maxX - minX, 0.28, 5.5, [0.22, 0.24, 0.29], 3, 2.5);
    mb.addBox((minX + maxX) * 0.5, 0.14, cz + hw + 2.75, maxX - minX, 0.28, 5.5, [0.22, 0.24, 0.29], 3, 2.5);
  };

  // Large dark ground base beneath city (so horizon never has empty voids)
  mb.addGroundQuad(-420, 260, -1360, 40, -0.05, [0.05, 0.06, 0.08], 0, 20);

  // ===== REAL INTERCONNECTED CITY STREET GRID! =====
  // Street 1: пр. Мира (North from Courtyard: x=0, z=-48..-179)
  addStreetZ(0, -179, -40);
  // Street 2: ул. Лесная (West 90° left turn: x=-149..9, z=-170)
  addStreetX(-170, -149, 9);
  // Street 3: ул. Заводская (North 90° right turn: x=-140, z=-309..-161)
  addStreetZ(-140, -309, -161);
  // Street 4: проезд к Посту ДПС (East 90° right turn: x=-149..24, z=-300)
  addStreetX(-300, -149, 24);
  // Street 5: Wide Highway North (Tunnel + Bridge + Clear Zone + Dawn: x=12, z=-980..-291)
  addStreetZ(12, -1228, -291, true);

  // Real decorative cross-street stubs so intersections look like a living city!
  mb.addGroundQuad(9, 75, -179, -161, 0, [0.08, 0.09, 0.12], 1, 6);
  mb.addGroundQuad(-149, -220, -179, -161, 0, [0.08, 0.09, 0.12], 1, 6);
  mb.addGroundQuad(-149, -131, -370, -309, 0, [0.08, 0.09, 0.12], 1, 6);

  // Zebra crosswalks & traffic lights at real intersections!
  addCrosswalkZ(mb, 0, -161, roadW, true);
  addCrosswalkZ(mb, -9, -170, roadW, false);
  addTrafficLight(mb, -11, -159);
  addTrafficLight(mb, 11, -181);

  addCrosswalkZ(mb, -131, -170, roadW, false);
  addCrosswalkZ(mb, -140, -179, roadW, true);
  addTrafficLight(mb, -151, -179);

  addCrosswalkZ(mb, -140, -291, roadW, true);
  addCrosswalkZ(mb, -131, -300, roadW, false);
  addTrafficLight(mb, -129, -289);

  // ===== REAL 3D SOVIET PANEL BUILDINGS LINING EVERY CITY STREET! =====
  // Street 1 (пр. Мира, x=0, z=-50..-155)
  let bi = 0;
  for (let z = -64; z >= -146; z -= 26) {
    const colL = BUILDING_PALETTES[bi % BUILDING_PALETTES.length];
    const colR = BUILDING_PALETTES[(bi + 2) % BUILDING_PALETTES.length];
    const shopL = bi % 2 === 0 ? SHOP_NEONS[bi % SHOP_NEONS.length] : undefined;
    const shopR = bi % 2 === 1 ? SHOP_NEONS[(bi + 1) % SHOP_NEONS.length] : undefined;
    mb.addBuilding(-24, z, 18, 18 + (bi % 3) * 6, 20, colL, shopL);
    mb.addBuilding(24, z, 18, 22 + ((bi + 1) % 3) * 5, 20, colR, shopR);
    addTree(mb, -12.5, z + 11, bi);
    addTree(mb, 12.5, z - 11, bi + 3);
    const lpL = addLamppost(mb, -10.5, z, 1, 0);
    if (z === -90 || z === -142) lampLights.push(lpL);
    addLamppost(mb, 10.5, z, -1, 0);
    bi++;
  }
  // Closing block right at the T-junction so you MUST turn LEFT at пр. Мира → ул. Лесная!
  mb.addBuilding(0, -196, 36, 26, 16, [0.16, 0.14, 0.20], [0.95, 0.62, 0.12]);
  // Big glowing turn arrow beacon on the corner wall!
  mb.addBox(-4, 6.5, -187.8, 8, 1.4, 0.3, [0.18, 0.78, 1.0], 5);

  // Street 2 (ул. Лесная, z=-170, x=-18..-122)
  for (let x = -28; x >= -118; x -= 28) {
    const colN = BUILDING_PALETTES[bi % BUILDING_PALETTES.length];
    const colS = BUILDING_PALETTES[(bi + 1) % BUILDING_PALETTES.length];
    mb.addBuilding(x, -194, 22, 20 + (bi % 3) * 5, 18, colN, bi % 2 === 0 ? SHOP_NEONS[0] : undefined);
    mb.addBuilding(x, -146, 22, 16 + ((bi + 2) % 3) * 6, 18, colS, bi % 2 === 1 ? SHOP_NEONS[2] : undefined);
    addTree(mb, x + 10, -158, bi);
    const lp = addLamppost(mb, x, -180.5, 0, 1);
    if (x === -56 || x === -112) lampLights.push(lp);
    addLamppost(mb, x, -159.5, 0, -1);
    bi++;
  }
  // Corner wall guiding RIGHT onto ул. Заводская
  mb.addBuilding(-164, -170, 16, 24, 34, [0.14, 0.17, 0.21], [0.24, 0.72, 0.98]);

  // Street 3 (ул. Заводская, x=-140, z=-188..-284)
  for (let z = -196; z >= -276; z -= 26) {
    mb.addBuilding(-164, z, 18, 24 + (bi % 2) * 6, 20, BUILDING_PALETTES[bi % BUILDING_PALETTES.length], SHOP_NEONS[bi % SHOP_NEONS.length]);
    mb.addBuilding(-116, z, 18, 20 + ((bi + 1) % 3) * 5, 20, BUILDING_PALETTES[(bi + 3) % BUILDING_PALETTES.length]);
    addTree(mb, -128, z + 8, bi);
    addLamppost(mb, -150.5, z, 1, 0);
    addLamppost(mb, -129.5, z, -1, 0);
    bi++;
  }
  // Corner wall guiding RIGHT toward Пост ДПС
  mb.addBuilding(-140, -326, 36, 25, 16, [0.18, 0.15, 0.18], [0.92, 0.22, 0.22]);

  // Street 4 (проезд к Посту ДПС, z=-300, x=-122..-6)
  for (let x = -114; x <= -20; x += 28) {
    mb.addBuilding(x, -324, 22, 18 + (bi % 3) * 4, 18, BUILDING_PALETTES[bi % BUILDING_PALETTES.length]);
    mb.addBuilding(x, -276, 22, 17 + ((bi + 1) % 3) * 5, 18, BUILDING_PALETTES[(bi + 2) % BUILDING_PALETTES.length], SHOP_NEONS[3]);
    addLamppost(mb, x, -310.5, 0, 1);
    addLamppost(mb, x, -289.5, 0, -1);
    bi++;
  }

  // ===== REAL 3D POLICE POST CHECKPOINT ("ПОСТ ДПС" at x=12, z=-300) =====
  mb.addBox(26, 2.2, -300, 4.5, 4.4, 5.5, [0.85, 0.86, 0.88], 0);
  mb.addBox(26, 3.0, -300, 4.7, 1.0, 5.7, [0.12, 0.35, 0.9], 5);
  mb.addBox(12, 7.6, -308, hwyW + 2, 1.2, 1.4, [0.15, 0.35, 0.92], 5);
  mb.addBox(12 - hhwy - 0.5, 3.8, -308, 1.0, 7.6, 1.2, [0.22, 0.25, 0.3], 0);
  mb.addBox(12 + hhwy + 0.5, 3.8, -308, 1.0, 7.6, 1.2, [0.22, 0.25, 0.3], 0);
  mb.addBox(12 - 5, 8.6, -308, 2.8, 0.6, 0.6, [0.2, 0.6, 1.0], 5);
  mb.addBox(12 + 5, 8.6, -308, 2.8, 0.6, 0.6, [1.0, 0.18, 0.18], 5);
  lampLights.push([12, 6.2, -304]);

  // ===== REAL 3D UNDERGROUND HIGHWAY TUNNEL (x=12, z=-395..-535) =====
  mb.addBox(12 - hhwy - 1.2, 4.6, -465, 2.4, 9.2, 140, [0.15, 0.16, 0.18], 3, 6);
  mb.addBox(12 + hhwy + 1.2, 4.6, -465, 2.4, 9.2, 140, [0.15, 0.16, 0.18], 3, 6);
  mb.addBox(12, 9.4, -465, hwyW + 5, 1.2, 140, [0.1, 0.11, 0.13], 0);
  for (let tz = -405; tz >= -525; tz -= 24) {
    mb.addBox(12, 8.65, tz, 4.0, 0.25, 0.9, [1.0, 0.78, 0.35], 5);
    if (tz === -429 || tz === -477) lampLights.push([12, 7.8, tz]);
  }

  // ===== REAL 3D SUSPENSION BRIDGE OVER DARK RIVER (x=12, z=-535..-690) =====
  mb.addGroundQuad(-180, 200, -700, -535, -3.5, [0.03, 0.08, 0.15], 1, 14);
  for (const bz of [-565, -625, -680]) {
    // Twin towering steel bridge pylons
    mb.addBox(12 - hhwy - 1.4, 14, bz, 2.0, 28, 2.2, [0.22, 0.27, 0.34], 0);
    mb.addBox(12 + hhwy + 1.4, 14, bz, 2.0, 28, 2.2, [0.22, 0.27, 0.34], 0);
    // Overhead steel cross-beam
    mb.addBox(12, 23, bz, hwyW + 5, 1.8, 1.8, [0.24, 0.3, 0.38], 0);
    // Red aviation warning beacons
    mb.addBox(12 - hhwy - 1.4, 28.5, bz, 0.8, 0.8, 0.8, [1.0, 0.18, 0.18], 5);
    mb.addBox(12 + hhwy + 1.4, 28.5, bz, 0.8, 0.8, 0.8, [1.0, 0.18, 0.18], 5);
  }
  // Side bridge steel guardrails
  mb.addBox(12 - hhwy - 0.6, 0.9, -612, 0.5, 1.2, 155, [0.45, 0.5, 0.58], 6);
  mb.addBox(12 + hhwy + 0.6, 0.9, -612, 0.5, 1.2, 155, [0.45, 0.5, 0.58], 6);

  // ===== REAL 3D QUARANTINE CLEAR ZONE GATE ("ЗОНА ЗАЧИСТКИ" at z = -755) =====
  const gz = -1110;
  mb.addBox(12 - hhwy - 1.6, 5.2, gz, 3.2, 10.4, 3.2, [0.22, 0.26, 0.3], 0);
  mb.addBox(12 + hhwy + 1.6, 5.2, gz, 3.2, 10.4, 3.2, [0.22, 0.26, 0.3], 0);
  mb.addBox(12, 9.6, gz, hwyW + 6, 2.2, 3.0, [0.1, 0.88, 0.42], 5);
  mb.addBox(12, 8.2, gz + 1.6, hwyW + 2, 0.5, 0.5, [0.95, 0.72, 0.12], 5);
  lampLights.push([12, 7.2, gz + 2]);

  // Highway distant lampposts along Dawn stretch
  for (let dz = -790; dz >= -1190; dz -= 34) {
    addLamppost(mb, 12 - hhwy - 0.8, dz, 1, 0, 8.5);
    addLamppost(mb, 12 + hhwy + 0.8, dz, -1, 0, 8.5);
  }
  // Golden Sunrise Finish Arch at z = -1190
  mb.addBox(12 - hhwy - 1.2, 5.5, -1190, 1.8, 11, 1.8, [0.95, 0.72, 0.22], 5);
  mb.addBox(12 + hhwy + 1.2, 5.5, -1190, 1.8, 11, 1.8, [0.95, 0.72, 0.22], 5);
  mb.addBox(12, 10.4, -1190, hwyW + 4, 1.6, 1.6, [1.0, 0.82, 0.36], 5);

  // ===== MOVING 3D TRAFFIC SEDANS ON REAL STREETS & HIGHWAY =====
  traffic.push(
    { x: 4.0, z: -102, dirX: 0, dirZ: -1, speed: 12, color: [0.65, 0.14, 0.14], yaw: 0, minX: -8, maxX: 8, minZ: -162, maxZ: -52 },
    { x: -72, z: -166, dirX: -1, dirZ: 0, speed: 12, color: [0.78, 0.76, 0.68], yaw: Math.PI * 0.5, minX: -135, maxX: -8, minZ: -178, maxZ: -162 },
    { x: -136, z: -242, dirX: 0, dirZ: -1, speed: 13, color: [0.16, 0.36, 0.72], yaw: 0, minX: -148, maxX: -132, minZ: -292, maxZ: -178 },
    { x: -64, z: -296, dirX: 1, dirZ: 0, speed: 13, color: [0.24, 0.42, 0.18], yaw: -Math.PI * 0.5, minX: -132, maxX: 4, minZ: -308, maxZ: -292 },
    { x: 6.5, z: -435, dirX: 0, dirZ: -1, speed: 18, color: [0.68, 0.42, 0.12], yaw: 0, minX: 2, maxX: 22, minZ: -740, maxZ: -330 },
    { x: 17.5, z: -510, dirX: 0, dirZ: -1, speed: 16, color: [0.76, 0.75, 0.7], yaw: 0, minX: 2, maxX: 22, minZ: -740, maxZ: -330 },
    { x: 7.0, z: -610, dirX: 0, dirZ: -1, speed: 17, color: [0.58, 0.15, 0.15], yaw: 0, minX: 2, maxX: 22, minZ: -740, maxZ: -330 },
    { x: 18.0, z: -685, dirX: 0, dirZ: -1, speed: 19, color: [0.22, 0.34, 0.52], yaw: 0, minX: 2, maxX: 22, minZ: -740, maxZ: -330 }
  );

  const waypoints: GpsWaypoint[] = [
    { x: 0, z: -170, label: 'Налево на ул. Лесную', street: 'ПР. МИРА', kind: 'street' },
    { x: -140, z: -170, label: 'Направо на ул. Заводскую', street: 'УЛ. ЛЕСНАЯ', kind: 'street' },
    { x: -140, z: -300, label: 'Направо к посту ДПС', street: 'УЛ. ЗАВОДСКАЯ', kind: 'street' },
    { x: 12, z: -300, label: 'Пост полиции! Налево на трассу', street: 'ПОСТ ДПС', kind: 'police' },
    { x: 12, z: -465, label: 'Через тоннель с эскортом!', street: 'ТОННЕЛЬ', kind: 'tunnel' },
    { x: 12, z: -615, label: 'По мосту к зачистке!', street: 'МОСТ', kind: 'bridge' },
    { x: 12, z: -1110, label: 'Шлюз зачистки тварей!', street: 'ЗОНА ЗАЧИСТКИ', kind: 'clear_zone' },
    { x: 12, z: -1190, label: 'Длинная чистая трасса к рассвету!', street: 'РАССВЕТ', kind: 'finish' },
  ];

  return {
    mesh: mb.toFloat32(),
    roadRects,
    streetSegments,
    waypoints,
    lampLights,
    traffic,
    policePostPos: [12, 0, -300],
    clearGateX: 12,
    clearGateZ: -1110,
    finishZ: -1190,
    startPos: [0, 0, -52],
  };
}

export function isInsideAnyBox(x: number, z: number, boxes: Box2D[], pad = 0): boolean {
  for (const b of boxes) {
    if (x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad) {
      return true;
    }
  }
  return false;
}

/**
 * Keeps a driving vehicle cleanly on the real city streets / highway.
 * Returns clamped (x, z) plus whether it rubbed a curb/building wall.
 */
export function clampToRoadGrid(
  x: number,
  z: number,
  prevX: number,
  prevZ: number,
  roadRects: Box2D[],
  margin = 1.15
): { x: number; z: number; bumped: boolean } {
  const inside = (px: number, pz: number) =>
    roadRects.some(
      (b) => px >= b.minX + margin && px <= b.maxX - margin && pz >= b.minZ + margin && pz <= b.maxZ - margin
    );

  if (inside(x, z)) return { x, z, bumped: false };
  if (inside(x, prevZ)) return { x, z: prevZ, bumped: true };
  if (inside(prevX, z)) return { x: prevX, z, bumped: true };
  return { x: prevX, z: prevZ, bumped: true };
}
