/**
 * Pure Custom WebGL2 3D Engine (ZERO Three.js, ZERO external libraries!)
 * - Real hardware Z-buffer (DEPTH_TEST) & perspective camera (mat4)
 * - Dynamic directional sun/moon lighting + up to 6 real 3D point lights
 *   (headlights, amber streetlamps, flashing red/blue police strobes, taillights)
 * - Procedural GPU materials: wet asphalt rain sheen, concrete panel buildings
 *   with crisp lit apartment windows, sidewalk tiles, road stripes, chrome/glass
 * - Billboard sprite pass with black-key extraction for horror monster renders
 */

export type Vec3 = [number, number, number];
export type Mat4 = Float32Array;

export function mat4Identity(): Mat4 {
  const m = new Float32Array(16);
  m[0] = 1; m[5] = 1; m[10] = 1; m[15] = 1;
  return m;
}

export function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / Math.max(0.1, aspect);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4LookAt(eye: Vec3, center: Vec3, up: Vec3): Mat4 {
  let zx = eye[0] - center[0];
  let zy = eye[1] - center[1];
  let zz = eye[2] - center[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  const out = new Float32Array(16);
  out[0] = xx; out[4] = xy; out[8] = xz;  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[1] = yx; out[5] = yy; out[9] = yz;  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[2] = zx; out[6] = zy; out[10] = zz; out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[3] = 0;  out[7] = 0;  out[11] = 0;  out[15] = 1;
  return out;
}

export function mat4Multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
    out[i * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    out[i * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    out[i * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[i * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function mat4Model(
  tx: number,
  ty: number,
  tz: number,
  yaw: number,
  pitch: number,
  roll: number,
  sx = 1,
  sy = 1,
  sz = 1
): Mat4 {
  // Rotation order: Y (yaw) * X (pitch) * Z (roll)
  const cy = Math.cos(yaw), syw = Math.sin(yaw);
  const cx = Math.cos(pitch), sxp = Math.sin(pitch);
  const cz = Math.cos(roll), szr = Math.sin(roll);

  const m = new Float32Array(16);
  m[0] = (cy * cz + syw * sxp * szr) * sx;
  m[1] = (cx * szr) * sx;
  m[2] = (-syw * cz + cy * sxp * szr) * sx;
  m[3] = 0;

  m[4] = (cy * -szr + syw * sxp * cz) * sy;
  m[5] = (cx * cz) * sy;
  m[6] = (-syw * -szr + cy * sxp * cz) * sy;
  m[7] = 0;

  m[8] = (syw * cx) * sz;
  m[9] = (-sxp) * sz;
  m[10] = (cy * cx) * sz;
  m[11] = 0;

  m[12] = tx;
  m[13] = ty;
  m[14] = tz;
  m[15] = 1;
  return m;
}

/**
 * Interleaved vertex format (12 floats per vertex):
 * pos(3), normal(3), uv(2), color(3), matId(1)
 * matId:
 *   0 = Matte painted
 *   1 = Wet asphalt
 *   2 = Building panel wall w/ procedural lit windows
 *   3 = Concrete sidewalk tiles
 *   4 = Road markings / zebra / curbs
 *   5 = Emissive (lights, signs, flames, sirens)
 *   6 = Chrome / Glass glossy specular
 */
export const FLOATS_PER_VERT = 12;

export class MeshBuilder {
  public data: number[] = [];

  public addTri(
    p0: Vec3, p1: Vec3, p2: Vec3,
    uv0: [number, number], uv1: [number, number], uv2: [number, number],
    color: Vec3,
    matId = 0,
    normal?: Vec3
  ): void {
    let nx = 0, ny = 1, nz = 0;
    if (normal) {
      [nx, ny, nz] = normal;
    } else {
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
      nx = uy * vz - uz * vy;
      ny = uz * vx - ux * vz;
      nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
    }
    this.data.push(
      p0[0], p0[1], p0[2], nx, ny, nz, uv0[0], uv0[1], color[0], color[1], color[2], matId,
      p1[0], p1[1], p1[2], nx, ny, nz, uv1[0], uv1[1], color[0], color[1], color[2], matId,
      p2[0], p2[1], p2[2], nx, ny, nz, uv2[0], uv2[1], color[0], color[1], color[2], matId
    );
  }

  public addQuad(
    p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3,
    color: Vec3,
    matId = 0,
    uMax = 1,
    vMax = 1,
    normal?: Vec3
  ): void {
    this.addTri(p0, p1, p2, [0, 0], [uMax, 0], [uMax, vMax], color, matId, normal);
    this.addTri(p0, p2, p3, [0, 0], [uMax, vMax], [0, vMax], color, matId, normal);
  }

  public addGroundQuad(
    minX: number, maxX: number,
    minZ: number, maxZ: number,
    y: number,
    color: Vec3,
    matId = 1,
    tileScale = 6
  ): void {
    const uMax = Math.max(1, (maxX - minX) / tileScale);
    const vMax = Math.max(1, (maxZ - minZ) / tileScale);
    this.addQuad(
      [minX, y, maxZ],
      [maxX, y, maxZ],
      [maxX, y, minZ],
      [minX, y, minZ],
      color,
      matId,
      uMax,
      vMax,
      [0, 1, 0]
    );
  }

  public addBox(
    cx: number, cy: number, cz: number,
    w: number, h: number, d: number,
    color: Vec3,
    matId = 0,
    uvScale = 0
  ): void {
    const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
    const x0 = cx - hw, x1 = cx + hw;
    const y0 = cy - hh, y1 = cy + hh;
    const z0 = cz - hd, z1 = cz + hd;
    const uw = uvScale > 0 ? Math.max(1, w / uvScale) : 1;
    const ud = uvScale > 0 ? Math.max(1, d / uvScale) : 1;
    const uh = uvScale > 0 ? Math.max(1, h / uvScale) : 1;

    // Front (+Z)
    this.addQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, matId, uw, uh, [0, 0, 1]);
    // Back (-Z)
    this.addQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, matId, uw, uh, [0, 0, -1]);
    // Left (-X)
    this.addQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, matId, ud, uh, [-1, 0, 0]);
    // Right (+X)
    this.addQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, matId, ud, uh, [1, 0, 0]);
    // Top (+Y)
    this.addQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color, matId === 2 ? 0 : matId, uw, ud, [0, 1, 0]);
    // Bottom (-Y)
    this.addQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color, 0, uw, ud, [0, -1, 0]);
  }

  public addBuilding(
    cx: number, cz: number,
    w: number, h: number, d: number,
    facadeColor: Vec3,
    shopColor?: Vec3
  ): void {
    // Main concrete panel building with procedural glowing apartment windows!
    this.addBox(cx, h * 0.5, cz, w, h, d, facadeColor, 2, 4.2);
    // Dark rooftop parapet rim
    this.addBox(cx, h + 0.35, cz, w + 0.4, 0.7, d + 0.4, [0.06, 0.07, 0.09], 0);
    // Optional glowing ground-floor storefront awning strip
    if (shopColor) {
      this.addBox(cx, 2.2, cz, w + 0.25, 0.55, d + 0.25, shopColor, 5);
      this.addBox(cx, 1.1, cz, w + 0.12, 1.7, d + 0.12, [shopColor[0] * 0.35, shopColor[1] * 0.35, shopColor[2] * 0.35], 5);
    }
  }

  /**
   * Builds a true 3D Soviet GAZ-24-10 "Volga" sedan (front faces -Z!).
   * Centered at bottom y=0 (tires sit solidly on asphalt y=0).
   */
  public addVolgaMesh(options: {
    bodyColor: Vec3;
    roofColor?: Vec3;
    isPolice?: boolean;
    brakeGlow?: boolean;
    sirenBlue?: boolean;
    scale?: number;
  }): void {
    const s = options.scale ?? 1;
    const bc = options.bodyColor;
    const rc = options.roofColor ?? (options.isPolice ? [0.85, 0.84, 0.78] : bc);
    const chrome: Vec3 = [0.82, 0.85, 0.9];
    const glass: Vec3 = [0.06, 0.09, 0.14];
    const tire: Vec3 = [0.05, 0.05, 0.06];
    const rim: Vec3 = [0.65, 0.68, 0.72];

    // 4 blocky tires sitting at y=0
    const wheels: [number, number][] = [
      [-0.82, -1.35],
      [0.82, -1.35],
      [-0.82, 1.32],
      [0.82, 1.32],
    ];
    for (const [wx, wz] of wheels) {
      this.addBox(wx * s, 0.33 * s, wz * s, 0.28 * s, 0.66 * s, 0.68 * s, tire, 0);
      this.addBox((wx + (wx < 0 ? -0.15 : 0.15)) * s, 0.33 * s, wz * s, 0.04 * s, 0.34 * s, 0.34 * s, rim, 6);
    }

    // Lower chassis (classic long wide GAZ-24-10 silhouette: 1.8m wide x 4.7m long)
    this.addBox(0, 0.64 * s, 0, 1.84 * s, 0.64 * s, 4.65 * s, bc, 6);

    // Side chrome trim strips
    this.addBox(-0.93 * s, 0.70 * s, 0, 0.04 * s, 0.06 * s, 4.5 * s, chrome, 6);
    this.addBox(0.93 * s, 0.70 * s, 0, 0.04 * s, 0.06 * s, 4.5 * s, chrome, 6);

    // Hood (-Z front) & Trunk (+Z rear) subtle decks
    this.addBox(0, 0.96 * s, -1.45 * s, 1.78 * s, 0.06 * s, 1.65 * s, rc, 6);
    this.addBox(0, 0.96 * s, 1.65 * s, 1.78 * s, 0.06 * s, 1.25 * s, rc, 6);

    // Roof slab
    this.addBox(0, 1.46 * s, 0.12 * s, 1.48 * s, 0.08 * s, 1.65 * s, rc, 6);

    // Blue police stripe around flanks
    if (options.isPolice) {
      this.addBox(-0.935 * s, 0.62 * s, 0, 0.04 * s, 0.24 * s, 4.58 * s, [0.1, 0.32, 0.85], 0);
      this.addBox(0.935 * s, 0.62 * s, 0, 0.04 * s, 0.24 * s, 4.58 * s, [0.1, 0.32, 0.85], 0);
    }

    // Sloped Front Windshield (-Z facing forward)
    this.addQuad(
      [0.82 * s, 0.95 * s, -1.08 * s],
      [-0.82 * s, 0.95 * s, -1.08 * s],
      [-0.72 * s, 1.44 * s, -0.68 * s],
      [0.72 * s, 1.44 * s, -0.68 * s],
      glass, 6
    );
    // Sloped Rear Windshield (+Z facing chase camera!)
    this.addQuad(
      [-0.82 * s, 0.95 * s, 1.24 * s],
      [0.82 * s, 0.95 * s, 1.24 * s],
      [0.72 * s, 1.44 * s, 0.90 * s],
      [-0.72 * s, 1.44 * s, 0.90 * s],
      glass, 6
    );
    // Left (-X) & Right (+X) side windows
    this.addQuad(
      [-0.84 * s, 0.95 * s, -1.04 * s],
      [-0.84 * s, 0.95 * s, 1.20 * s],
      [-0.72 * s, 1.44 * s, 0.88 * s],
      [-0.72 * s, 1.44 * s, -0.66 * s],
      glass, 6
    );
    this.addQuad(
      [0.84 * s, 0.95 * s, 1.20 * s],
      [0.84 * s, 0.95 * s, -1.04 * s],
      [0.72 * s, 1.44 * s, -0.66 * s],
      [0.72 * s, 1.44 * s, 0.88 * s],
      glass, 6
    );

    // Classic Chrome Front & Rear Bumpers with rubber overriders!
    this.addBox(0, 0.42 * s, -2.38 * s, 1.92 * s, 0.14 * s, 0.16 * s, chrome, 6);
    this.addBox(0, 0.42 * s, 2.38 * s, 1.92 * s, 0.14 * s, 0.16 * s, chrome, 6);
    this.addBox(-0.48 * s, 0.44 * s, 2.46 * s, 0.10 * s, 0.24 * s, 0.10 * s, tire, 0);
    this.addBox(0.48 * s, 0.44 * s, 2.46 * s, 0.10 * s, 0.24 * s, 0.10 * s, tire, 0);

    // Front headlights (-Z)
    this.addBox(-0.68 * s, 0.68 * s, -2.34 * s, 0.34 * s, 0.22 * s, 0.06 * s, [1.0, 0.95, 0.78], 5);
    this.addBox(0.68 * s, 0.68 * s, -2.34 * s, 0.34 * s, 0.22 * s, 0.06 * s, [1.0, 0.95, 0.78], 5);

    // Classic Rectangular GAZ-24-10 Rear Taillights (+Z)
    const tlCol: Vec3 = options.brakeGlow ? [1.0, 0.08, 0.08] : [0.9, 0.12, 0.12];
    this.addBox(-0.68 * s, 0.68 * s, 2.34 * s, 0.36 * s, 0.22 * s, 0.06 * s, tlCol, 5);
    this.addBox(0.68 * s, 0.68 * s, 2.34 * s, 0.36 * s, 0.22 * s, 0.06 * s, tlCol, 5);
    // Amber turn corners
    this.addBox(-0.84 * s, 0.68 * s, 2.34 * s, 0.12 * s, 0.20 * s, 0.065 * s, [0.95, 0.58, 0.08], 5);
    this.addBox(0.84 * s, 0.68 * s, 2.34 * s, 0.12 * s, 0.20 * s, 0.065 * s, [0.95, 0.58, 0.08], 5);
    // White Soviet license plate recess
    this.addBox(0, 0.64 * s, 2.34 * s, 0.48 * s, 0.16 * s, 0.04 * s, [0.85, 0.84, 0.8], 4);

    // Side mirrors
    this.addBox(-1.02 * s, 0.98 * s, -0.55 * s, 0.18 * s, 0.10 * s, 0.16 * s, chrome, 6);
    this.addBox(1.02 * s, 0.98 * s, -0.55 * s, 0.18 * s, 0.10 * s, 0.16 * s, chrome, 6);

    // Police flashing roof lightbar
    if (options.isPolice) {
      const bLit: Vec3 = options.sirenBlue ? [0.28, 0.62, 1.0] : [0.06, 0.12, 0.35];
      const rLit: Vec3 = !options.sirenBlue ? [1.0, 0.2, 0.18] : [0.35, 0.05, 0.05];
      this.addBox(-0.34 * s, 1.59 * s, 0.08 * s, 0.62 * s, 0.16 * s, 0.26 * s, bLit, 5);
      this.addBox(0.34 * s, 1.59 * s, 0.08 * s, 0.62 * s, 0.16 * s, 0.26 * s, rLit, 5);
    }

    // Twin exhaust tips
    this.addBox(-0.48 * s, 0.24 * s, 2.38 * s, 0.10 * s, 0.08 * s, 0.18 * s, chrome, 6);
    this.addBox(0.48 * s, 0.24 * s, 2.38 * s, 0.10 * s, 0.08 * s, 0.18 * s, chrome, 6);
  }

  public toFloat32(): Float32Array {
    return new Float32Array(this.data);
  }
}

export interface PointLight3D {
  pos: Vec3;
  color: Vec3;
  radius: number;
}

export interface GpuMesh {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  vertCount: number;
}

const VERT_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec3 aColor;
layout(location = 4) in float aMatId;

uniform mat4 uViewProj;
uniform mat4 uModel;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out vec3 vColor;
out float vMatId;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  vUv = aUv;
  vColor = aColor;
  vMatId = aMatId;
  gl_Position = uViewProj * wp;
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in vec3 vColor;
in float vMatId;

uniform vec3 uCamPos;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uAmbient;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uTime;

uniform vec3 uLightPos[6];
uniform vec3 uLightCol[6];
uniform float uLightRad[6];

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 albedo = vColor;
  float specPow = 12.0;
  float specStr = 0.08;
  float emissive = 0.0;

  // Material procedural detailing
  if (vMatId > 0.5 && vMatId < 1.5) {
    // 1: Wet night asphalt with rain grain & subtle sheen
    float g = hash21(floor(vUv * 12.0));
    float puddle = smoothstep(0.58, 0.85, sin(vWorldPos.x * 0.25) * cos(vWorldPos.z * 0.14) * 0.5 + 0.5);
    albedo *= 0.86 + g * 0.22;
    specPow = mix(18.0, 72.0, puddle);
    specStr = mix(0.16, 0.72, puddle);
  } else if (vMatId > 1.5 && vMatId < 2.5) {
    // 2: Soviet panel apartment building with crisp glowing windows!
    vec2 cell = floor(vUv);
    vec2 f = fract(vUv);
    float seam = step(0.04, f.x) * step(0.04, f.y) * step(f.x, 0.96) * step(f.y, 0.96);
    albedo *= mix(0.65, 1.0, seam);

    // Window pane inset
    float inWin = step(0.19, f.x) * step(f.x, 0.81) * step(0.24, f.y) * step(f.y, 0.80);
    if (inWin > 0.5 && vWorldPos.y > 2.6) {
      float rnd = hash21(cell + floor(vWorldPos.xz * 0.05));
      if (rnd > 0.56) {
        vec3 warm = mix(vec3(1.0, 0.76, 0.34), vec3(0.55, 0.80, 1.0), step(0.84, rnd));
        albedo = warm;
        emissive = 0.95;
      } else {
        albedo = vec3(0.04, 0.06, 0.10);
        specPow = 48.0;
        specStr = 0.55;
      }
    }
  } else if (vMatId > 2.5 && vMatId < 3.5) {
    // 3: Sidewalk concrete paving grid
    vec2 f = fract(vUv);
    float line = step(0.06, f.x) * step(0.06, f.y);
    albedo *= mix(0.68, 1.05, line);
    specStr = 0.18;
  } else if (vMatId > 4.5 && vMatId < 5.5) {
    // 5: Emissive lights / neons / sirens / signs
    emissive = 1.35;
  } else if (vMatId > 5.5) {
    // 6: Glossy car paint / chrome / glass
    specPow = 58.0;
    specStr = 0.82;
  }

  vec3 lit = albedo * (emissive > 0.01 ? emissive : 1.0);
  if (emissive < 0.5) {
    float ndl = max(dot(N, normalize(uSunDir)), 0.0);
    vec3 H = normalize(normalize(uSunDir) + V);
    float sp = pow(max(dot(N, H), 0.0), specPow) * specStr;
    vec3 accum = albedo * (uAmbient + uSunColor * ndl) + uSunColor * sp;

    for (int i = 0; i < 6; i++) {
      if (uLightRad[i] <= 0.1) continue;
      vec3 Lvec = uLightPos[i] - vWorldPos;
      float dist = length(Lvec);
      if (dist < uLightRad[i]) {
        vec3 L = Lvec / max(0.001, dist);
        float att = pow(1.0 - dist / uLightRad[i], 2.0);
        float lDiff = max(dot(N, L), 0.0);
        vec3 lH = normalize(L + V);
        float lSpec = pow(max(dot(N, lH), 0.0), specPow) * specStr;
        accum += (albedo * lDiff + lSpec) * uLightCol[i] * att;
      }
    }
    lit = accum;
  }

  // Real exponential distance fog matching sky horizon!
  float d = length(uCamPos - vWorldPos);
  float fogF = clamp(exp(-uFogDensity * d * d), 0.0, 1.0);
  vec3 outCol = mix(uFogColor, lit, fogF);

  fragColor = vec4(outCol, 1.0);
}
`;

const SPRITE_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aQuad;
uniform mat4 uViewProj;
uniform vec3 uWorldPos;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec2 uSize;
out vec2 vUv;
void main() {
  vec3 wp = uWorldPos + uRight * (aQuad.x * uSize.x) + uUp * (aQuad.y * uSize.y);
  vUv = vec2(aQuad.x + 0.5, 0.5 - aQuad.y);
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

const SPRITE_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uAlpha;
uniform vec3 uTint;
out vec4 fragColor;
void main() {
  vec3 col = texture(uTex, vUv).rgb;
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  float alpha = smoothstep(0.06, 0.24, luma) * uAlpha;
  if (alpha < 0.02) discard;
  fragColor = vec4(col * uTint, alpha);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error('Failed to create shader');
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error('Shader error: ' + gl.getShaderInfoLog(s));
  }
  return s;
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const p = gl.createProgram();
  if (!p) throw new Error('Failed to create program');
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error('Program link error: ' + gl.getProgramInfoLog(p));
  }
  return p;
}

export class WebGL3DWorld {
  public gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private spriteProg: WebGLProgram;
  private spriteVao: WebGLVertexArrayObject;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private sLoc: Record<string, WebGLUniformLocation | null> = {};

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;

    this.prog = linkProgram(gl, VERT_SRC, FRAG_SRC);
    this.spriteProg = linkProgram(gl, SPRITE_VERT, SPRITE_FRAG);

    const names = [
      'uViewProj', 'uModel', 'uCamPos', 'uFogColor', 'uFogDensity',
      'uAmbient', 'uSunDir', 'uSunColor', 'uTime',
      'uLightPos', 'uLightCol', 'uLightRad',
    ];
    for (const n of names) {
      this.loc[n] = gl.getUniformLocation(this.prog, n);
    }

    const sNames = ['uViewProj', 'uWorldPos', 'uRight', 'uUp', 'uSize', 'uTex', 'uAlpha', 'uTint'];
    for (const n of sNames) {
      this.sLoc[n] = gl.getUniformLocation(this.spriteProg, n);
    }

    // Create billboard quad VAO
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.spriteVao = vao;

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
  }

  public createMesh(data: Float32Array): GpuMesh {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const stride = FLOATS_PER_VERT * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, stride, 32);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 44);
    gl.bindVertexArray(null);
    return { vao, vbo, vertCount: data.length / FLOATS_PER_VERT };
  }

  public loadTexture(url: string): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    };
    img.src = url;
    return tex;
  }

  public beginFrame(
    skyColor: Vec3,
    fogDensity: number,
    camPos: Vec3,
    viewProj: Mat4,
    ambient: Vec3,
    sunDir: Vec3,
    sunColor: Vec3,
    lights: PointLight3D[],
    time: number
  ): void {
    const gl = this.gl;
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.clearColor(skyColor[0], skyColor[1], skyColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);

    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.loc.uViewProj, false, viewProj);
    gl.uniform3fv(this.loc.uCamPos, camPos);
    gl.uniform3fv(this.loc.uFogColor, skyColor);
    gl.uniform1f(this.loc.uFogDensity, fogDensity);
    gl.uniform3fv(this.loc.uAmbient, ambient);
    gl.uniform3fv(this.loc.uSunDir, sunDir);
    gl.uniform3fv(this.loc.uSunColor, sunColor);
    gl.uniform1f(this.loc.uTime, time);

    const posArr = new Float32Array(18);
    const colArr = new Float32Array(18);
    const radArr = new Float32Array(6);
    for (let i = 0; i < Math.min(6, lights.length); i++) {
      posArr[i * 3] = lights[i].pos[0];
      posArr[i * 3 + 1] = lights[i].pos[1];
      posArr[i * 3 + 2] = lights[i].pos[2];
      colArr[i * 3] = lights[i].color[0];
      colArr[i * 3 + 1] = lights[i].color[1];
      colArr[i * 3 + 2] = lights[i].color[2];
      radArr[i] = lights[i].radius;
    }
    gl.uniform3fv(this.loc.uLightPos, posArr);
    gl.uniform3fv(this.loc.uLightCol, colArr);
    gl.uniform1fv(this.loc.uLightRad, radArr);
  }

  public drawMesh(mesh: GpuMesh, model: Mat4): void {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.loc.uModel, false, model);
    gl.bindVertexArray(mesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.vertCount);
  }

  public drawSprite(
    tex: WebGLTexture,
    viewProj: Mat4,
    worldPos: Vec3,
    camRight: Vec3,
    size: [number, number],
    alpha = 0.95,
    tint: Vec3 = [1, 1, 1]
  ): void {
    const gl = this.gl;
    gl.useProgram(this.spriteProg);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);

    gl.uniformMatrix4fv(this.sLoc.uViewProj, false, viewProj);
    gl.uniform3fv(this.sLoc.uWorldPos, worldPos);
    gl.uniform3fv(this.sLoc.uRight, camRight);
    gl.uniform3f(this.sLoc.uUp, 0, 1, 0);
    gl.uniform2f(this.sLoc.uSize, size[0], size[1]);
    gl.uniform1f(this.sLoc.uAlpha, alpha);
    gl.uniform3fv(this.sLoc.uTint, tint);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(this.sLoc.uTex, 0);

    gl.bindVertexArray(this.spriteVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
  }

  public disposeMesh(mesh: GpuMesh): void {
    this.gl.deleteBuffer(mesh.vbo);
    this.gl.deleteVertexArray(mesh.vao);
  }

  public dispose(): void {
    this.gl.deleteProgram(this.prog);
    this.gl.deleteProgram(this.spriteProg);
    this.gl.deleteVertexArray(this.spriteVao);
  }
}
