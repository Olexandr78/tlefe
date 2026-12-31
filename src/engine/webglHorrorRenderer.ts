/**
 * Custom WebGL2 Horror Lighting & Dual-Character Compositor Engine
 * Pure GLSL shaders (ZERO Three.js):
 * - Composites photorealistic corridor background + up to TWO dynamic characters
 *   (approaching survivor/mimic + optional chasing pursuer behind them!)
 * - Soft luminance black-key alpha extraction so characters stand inside the dark hallway
 *   with ZERO rectangular borders
 * - Real-time normal-relief shading from the player's mouse-aimed volumetric flashlight cone
 * - In darkness, only subtle rim light & eerie eyes betray mimics until you shine your beam!
 * - Animated walking step bob, perspective scale (0.28 -> 1.15), glitch tears & jumpscare lunge
 */

export type FloorAtmosphereMode =
  | 'lobby'
  | 'archive'
  | 'garage'
  | 'mirrors'
  | 'machinery'
  | 'void';

export interface CharacterRenderState {
  active: boolean;
  progress: number; // 0 = far down hall, 1 = threshold (boarding/attacking)
  offsetX: number; // -0.5..0.5 horizontal shift
  walkPhase: number; // seconds for step bob
  isMimic: boolean;
  revealGlitch: number; // 0..1 distortion when exposed or lunging
  lungeScale: number; // 0..1 jumpscare zoom
  keyThreshold: number; // tuned per image background blackness
  flipX?: boolean; // mirror twin mutation
  shadowOnly?: boolean; // pitch-dark lurker mutation until beam hits close
  tintMode?: number; // 0 = normal, 1 = sickly green, 2 = crimson, 3 = cold pale
}

export interface RenderUniformState {
  pointerX: number;
  pointerY: number;
  flashlightOn: boolean;
  flashlightPower: number;
  dread: number;
  glitchSpike: number;
  blackout: number;
  shakeX: number;
  shakeY: number;
  mode: FloorAtmosphereMode;
  doorOpen: number;
  ripplePulse: number;
  reducedMotion: boolean;
  primaryChar: CharacterRenderState;
  chaserChar: CharacterRenderState;
}

const VERTEX_SHADER = `#version 300 es
precision highp float;

const vec2 positions[4] = vec2[4](
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0),
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0)
);

out vec2 vUv;

void main() {
  vec2 pos = positions[gl_VertexID];
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexture;
uniform sampler2D uCharTex;
uniform sampler2D uChaserTex;

uniform vec2 uResolution;
uniform vec2 uPointer;
uniform vec2 uParallax;
uniform float uTime;
uniform float uFlashlight;
uniform float uFlashlightPower;
uniform float uDread;
uniform float uGlitch;
uniform float uBlackout;
uniform float uDoorOpen;
uniform int uMode;
uniform float uRipplePulse;
uniform float uReducedMotion;

// Primary approaching character uniforms
uniform float uCharActive;
uniform float uCharProgress;
uniform float uCharOffsetX;
uniform float uCharWalk;
uniform float uCharMimic;
uniform float uCharGlitch;
uniform float uCharLunge;
uniform float uCharKey;
uniform float uCharFlipX;
uniform float uCharShadow;
uniform int uCharTint;

// Secondary chasing monster uniforms (for chase events!)
uniform float uChaserActive;
uniform float uChaserProgress;
uniform float uChaserOffsetX;
uniform float uChaserWalk;
uniform float uChaserGlitch;
uniform float uChaserKey;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    value += amp * noise(p);
    p *= 2.05;
    amp *= 0.5;
  }
  return value;
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec2 coverUv(vec2 uv, vec2 res, float imgAspect) {
  float viewAspect = res.x / max(res.y, 1.0);
  vec2 scale = vec2(1.0);
  if (viewAspect > imgAspect) {
    scale.y = imgAspect / viewAspect;
  } else {
    scale.x = viewAspect / imgAspect;
  }
  return (uv - 0.5) * scale + 0.5;
}

vec2 barrelDistort(vec2 uv, float strength) {
  vec2 c = uv - 0.5;
  float r2 = dot(c, c);
  return uv + c * r2 * strength;
}

// Sample an approaching character sprite standing in 3D hallway perspective
vec4 sampleHallCharacter(
  sampler2D tex,
  vec2 screenUv,
  float progress,
  float offsetX,
  float walkPhase,
  float isMimic,
  float glitchAmt,
  float lungeAmt,
  float keyFloor,
  float viewAspect,
  float motionScale
) {
  // Perspective scale: far down corridor -> looming right in doorway
  float depth = clamp(progress, 0.0, 1.25);
  float charHeight = mix(0.28, 0.96, pow(depth, 1.18)) + lungeAmt * 0.72;
  float charWidth = charHeight * (0.75 / max(viewAspect, 0.6));

  // Feet sit lower as character walks closer toward elevator threshold
  float footY = mix(0.37, 0.01, pow(depth, 1.12)) - lungeAmt * 0.34;
  float bobY = abs(sin(walkPhase * 4.4)) * mix(0.004, 0.018, depth) * motionScale;
  float swayX = sin(walkPhase * 2.2) * mix(0.002, 0.012, depth) * motionScale;

  // Mimic subtle jerky twitch
  float twitch = 0.0;
  if (isMimic > 0.5) {
    float spike = step(0.92, noise(vec2(uTime * 11.0, 3.7)));
    twitch = spike * (noise(vec2(uTime * 27.0, 1.1)) - 0.5) * 0.022 * motionScale;
  }

  vec2 center = vec2(0.5 + offsetX + swayX + twitch, footY + charHeight * 0.5 + bobY);
  vec2 local = (screenUv - center) / vec2(max(charWidth, 0.001), max(charHeight, 0.001)) + 0.5;

  if (local.x < 0.0 || local.x > 1.0 || local.y < 0.0 || local.y > 1.0) {
    return vec4(0.0);
  }

  // Flip Y for top-down image texture (+ optional mirror flip for mirror-twin mimics!)
  vec2 texUv = vec2(mix(local.x, 1.0 - local.x, step(0.5, uCharFlipX) * isMimic), 1.0 - local.y);

  // Analog horizontal slice distortion during mimic reveal / lunge
  if (glitchAmt > 0.02) {
    float band = noise(vec2(floor(texUv.y * 22.0), uTime * 34.0)) - 0.5;
    texUv.x = clamp(texUv.x + band * glitchAmt * 0.14, 0.002, 0.998);
  }

  // Slight RGB split on mimic when terrified/revealed
  float split = glitchAmt * 0.018 + (isMimic * uDread * 0.005);
  vec3 col;
  col.r = texture(tex, clamp(texUv + vec2(split, 0.0), 0.002, 0.998)).r;
  col.g = texture(tex, texUv).g;
  col.b = texture(tex, clamp(texUv - vec2(split, 0.0), 0.002, 0.998)).b;

  // Soft black-key cutout + smooth side/top/bottom vignette feathering
  float lum = luma(col);
  float bgKey = smoothstep(keyFloor, keyFloor + 0.095, lum);
  // Boost solidity inside central torso/head area so dark jackets never turn translucent!
  float coreX = 1.0 - smoothstep(0.28, 0.49, abs(local.x - 0.5));
  float coreY = smoothstep(0.02, 0.12, local.y) * (1.0 - smoothstep(0.86, 0.99, local.y));
  float edgeFeather = smoothstep(0.0, 0.10, local.x) * smoothstep(1.0, 0.90, local.x)
                    * smoothstep(0.0, 0.07, local.y) * smoothstep(1.0, 0.94, local.y);

  float alpha = clamp(bgKey + (coreX * coreY * step(keyFloor * 0.52, lum) * 0.72), 0.0, 1.0) * edgeFeather;

  // Distance fog fade so characters emerge eerily out of hallway darkness
  float distanceVis = smoothstep(0.02, 0.25, depth);
  alpha *= distanceVis;

  return vec4(col, alpha);
}

void main() {
  float motionScale = mix(1.0, 0.15, uReducedMotion);
  float t = uTime;
  float viewAspect = uResolution.x / max(uResolution.y, 1.0);

  vec2 uv = barrelDistort(vUv, 0.06 + uDread * 0.045 + uGlitch * 0.10);
  uv = (uv - 0.5) * (0.935 - uDread * 0.02) + 0.5;
  uv += uParallax * 0.024 * motionScale;

  // Horizontal VHS tear glitch
  if (uMode == 1 || uGlitch > 0.02) {
    float tearBand = step(0.91, noise(vec2(floor(uv.y * 28.0), t * 11.0)));
    float tearAmt = (uGlitch * 0.05 + (uMode == 1 ? 0.004 : 0.0)) * motionScale;
    uv.x += (noise(vec2(t * 25.0, uv.y * 60.0)) - 0.5) * tearAmt * (tearBand + uGlitch);
  }

  // Flooded garage animated water ripples
  if (uMode == 2 && uv.y < 0.48) {
    float depthFade = smoothstep(0.48, 0.12, uv.y);
    float d = length((uv - vec2(0.48, 0.24)) * vec2(1.5, 1.0));
    float ring = sin(d * 46.0 - t * 6.5) * exp(-d * 3.6) * (0.004 + uRipplePulse * 0.015);
    uv.x += ring * depthFade * motionScale;
    uv.y += ring * 0.32 * depthFade * motionScale;
  }

  vec2 texUv = coverUv(uv, uResolution, 16.0 / 9.0);
  texUv.y = 1.0 - texUv.y;
  texUv = clamp(texUv, 0.002, 0.998);

  float ca = (0.0014 + uDread * 0.0046 + uGlitch * 0.018) * length(vUv - 0.5) * 1.8;
  vec3 raw;
  raw.r = texture(uTexture, clamp(texUv + vec2(ca, 0.0), 0.002, 0.998)).r;
  raw.g = texture(uTexture, texUv).g;
  raw.b = texture(uTexture, clamp(texUv - vec2(ca, 0.0), 0.002, 0.998)).b;

  // Derived surface normal for corridor relief
  vec2 px = vec2(1.5 / max(uResolution.x, 1.0), 1.5 / max(uResolution.y, 1.0));
  float hL = luma(texture(uTexture, clamp(texUv - vec2(px.x, 0.0), 0.002, 0.998)).rgb);
  float hR = luma(texture(uTexture, clamp(texUv + vec2(px.x, 0.0), 0.002, 0.998)).rgb);
  float hD = luma(texture(uTexture, clamp(texUv - vec2(0.0, px.y), 0.002, 0.998)).rgb);
  float hU = luma(texture(uTexture, clamp(texUv + vec2(0.0, px.y), 0.002, 0.998)).rgb);
  vec3 normal = normalize(vec3((hL - hR) * 4.8, (hD - hU) * 4.8, 1.0));

  // Mouse-aimed flashlight cone
  vec2 aspect = vec2(viewAspect, 1.0);
  vec2 toLight = (uPointer - vUv) * aspect;
  float lightDist = length(toLight);
  vec3 lightDir = normalize(vec3(toLight, 0.25));

  float bulbJitter = 1.0;
  if (uFlashlightPower < 0.35 || uDread > 0.72) {
    bulbJitter = smoothstep(0.16, 0.34, noise(vec2(t * 18.0, 2.3))) * 0.25 + 0.75;
  }

  float coneCore = exp(-lightDist * lightDist * 14.5);
  float coneSpill = exp(-lightDist * lightDist * 3.6);
  float flashlightBeam = (coneCore * 1.48 + coneSpill * 0.62) * uFlashlight * uFlashlightPower * bulbJitter;

  float diff = max(dot(normal, lightDir), 0.0);
  vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(normal, halfVec), 0.0), 22.0) * (uMode == 2 ? 0.8 : 0.28);

  // Per-floor ambient lighting profile
  float ambientLevel = 0.26;
  vec3 ambientTint = vec3(0.76, 0.88, 0.78);
  vec3 practicalLight = vec3(0.0);

  if (uMode == 0) {
    float flick = smoothstep(0.12, 0.28, noise(vec2(t * 9.0, 1.2)));
    ambientLevel = mix(0.14, 0.36, flick);
    ambientTint = vec3(0.80, 0.90, 0.74);
    float lampDist = length((vUv - vec2(0.5, 0.79)) * aspect);
    practicalLight += vec3(0.85, 0.95, 0.72) * exp(-lampDist * 5.0) * 0.26 * flick;
  } else if (uMode == 1) {
    float crtFlick = 0.84 + 0.16 * noise(vec2(t * 19.0, 4.1));
    ambientLevel = 0.28 * crtFlick;
    ambientTint = vec3(0.58, 0.76, 0.96);
    float crtDist = length((vUv - vec2(0.52, 0.50)) * aspect);
    practicalLight += vec3(0.42, 0.68, 1.0) * exp(-crtDist * 4.2) * 0.32 * crtFlick;
  } else if (uMode == 2) {
    float beacon = 0.65 + 0.35 * sin(t * 2.5);
    ambientLevel = 0.16;
    ambientTint = vec3(0.55, 0.60, 0.68);
    float exitDist = length((vUv - vec2(0.44, 0.61)) * aspect);
    practicalLight += vec3(1.0, 0.16, 0.14) * exp(-exitDist * 7.5) * 0.58 * beacon;
  } else if (uMode == 3) {
    ambientLevel = 0.30;
    ambientTint = vec3(0.64, 0.84, 0.90);
    float winDist = length((vUv - vec2(0.50, 0.60)) * aspect);
    practicalLight += vec3(0.58, 0.88, 1.0) * exp(-winDist * 4.2) * 0.28;
  } else if (uMode == 4) {
    float strobe = pow(max(sin(t * 2.9), 0.0), 4.0);
    ambientLevel = 0.20 + strobe * 0.14;
    ambientTint = vec3(0.86, 0.70, 0.50);
    float lampDist = length((vUv - vec2(0.34, 0.70)) * aspect);
    practicalLight += vec3(1.0, 0.60, 0.16) * exp(-lampDist * 3.8) * (0.34 + strobe * 0.75);
  } else {
    ambientLevel = 0.22;
    ambientTint = vec3(0.76, 0.68, 0.72);
    float doorDist = length((vUv - vec2(0.50, 0.56)) * aspect);
    practicalLight += vec3(1.0, 0.78, 0.48) * exp(-doorDist * 5.2) * 0.48;
  }

  vec3 warmHalogen = vec3(1.0, 0.92, 0.78);
  vec3 litColor = raw * ambientLevel * ambientTint * (1.0 - uBlackout * 0.92);
  litColor += raw * practicalLight * (1.0 - uBlackout * 0.85);
  litColor += raw * warmHalogen * flashlightBeam * (0.50 + 0.88 * diff);
  litColor += warmHalogen * flashlightBeam * spec * 0.35;

  // --- COMPOSITE CHASER (BACK) FIRST, THEN PRIMARY CHARACTER (FRONT) ---
  if (uChaserActive > 0.5) {
    vec4 chaser = sampleHallCharacter(
      uChaserTex, uv, uChaserProgress, uChaserOffsetX, uChaserWalk,
      1.0, uChaserGlitch, 0.0, uChaserKey, viewAspect, motionScale
    );
    if (chaser.a > 0.01) {
      float depthDim = mix(0.28, 0.92, clamp(uChaserProgress, 0.0, 1.0));
      vec3 chaserLit = chaser.rgb * (ambientLevel * 0.75 * ambientTint + vec3(0.18, 0.04, 0.04) + warmHalogen * flashlightBeam * 1.15);
      chaserLit *= depthDim * (1.0 - uBlackout * 0.75);
      // Slight contact shadow at bottom edge
      litColor = mix(litColor, chaserLit, chaser.a);
    }
  }

  if (uCharActive > 0.5) {
    vec4 chr = sampleHallCharacter(
      uCharTex, uv, uCharProgress, uCharOffsetX, uCharWalk,
      uCharMimic, uCharGlitch, uCharLunge, uCharKey, viewAspect, motionScale
    );
    if (chr.a > 0.01) {
      float depthDim = mix(0.32, 1.0, clamp(uCharProgress, 0.0, 1.0));
      // Subtle rim glow so approaching humans & mimics stay eerily readable even in low light
      vec3 charAmbient = vec3(0.28, 0.30, 0.32) * ambientTint + ambientLevel * 0.65 * ambientTint;
      if (uCharShadow > 0.5) {
        // Shadow lurker stays almost pitch black until flashlight cone illuminates it close!
        charAmbient *= 0.14;
      }
      vec3 tintMul = vec3(1.0);
      if (uCharTint == 1) tintMul = vec3(0.76, 1.12, 0.80); // sickly eerie green
      else if (uCharTint == 2) tintMul = vec3(1.16, 0.72, 0.72); // ominous crimson
      else if (uCharTint == 3) tintMul = vec3(0.78, 0.94, 1.18); // cold pale

      // Intense crisp reveal when your flashlight hits them!
      vec3 charLit = chr.rgb * tintMul * (charAmbient + warmHalogen * flashlightBeam * (uCharShadow > 0.5 ? 1.85 : 1.45) + practicalLight * 0.45);
      charLit *= depthDim * (1.0 - uBlackout * 0.70);
      // During jumpscare lunge brighten face harshly for maximum shock
      charLit += chr.rgb * uCharLunge * vec3(1.1, 0.35, 0.30) * 0.9;
      litColor = mix(litColor, charLit, chr.a);
    }
  }

  // Subtle volumetric dust / haze inside flashlight beam
  float fogNoise = fbm(vUv * 4.5 + vec2(t * 0.04 * motionScale, -t * 0.025 * motionScale));
  litColor += (warmHalogen * flashlightBeam * 0.12 + practicalLight * 0.18) * fogNoise * (uMode == 4 ? 0.20 : 0.09);

  // Subtle CRT scanlines on glitches / archive
  if (uMode == 1 || uGlitch > 0.06) {
    float scan = sin(vUv.y * uResolution.y * 1.15) * 0.5 + 0.5;
    litColor *= 1.0 - scan * ((uMode == 1 ? 0.065 : 0.0) + uGlitch * 0.18);
  }

  if (uGlitch > 0.02) {
    float s = hash(vUv * 380.0 + t * 90.0);
    litColor = mix(litColor, vec3(s * 0.95, s * 0.12, s * 0.10), uGlitch * 0.38);
  }

  // Tightening vignette + red heartbeat pulse with dread
  float heartbeat = pow(max(sin(t * (2.8 + uDread * 5.2)), 0.0), 8.0) * uDread;
  vec2 vigVec = (vUv - 0.5) * 1.42;
  float vig = 1.0 - smoothstep(0.46 - uDread * 0.12, 1.38, dot(vigVec, vigVec));
  litColor *= mix(0.20, 1.0, vig);
  litColor += vec3(0.32, 0.02, 0.02) * heartbeat * (1.0 - vig) * 0.72;

  // Filmic tone mapping + grain
  litColor = max(litColor, vec3(0.0));
  litColor = (litColor * (2.51 * litColor + 0.03)) / (litColor * (2.43 * litColor + 0.59) + 0.14);
  float grain = (hash(vUv * uResolution + fract(t * 13.7)) - 0.5) * (0.044 + uDread * 0.03);
  litColor += grain;
  litColor *= mix(0.22, 1.0, uDoorOpen);

  fragColor = vec4(clamp(litColor, 0.0, 1.0), 1.0);
}
`;

export class WebGLHorrorRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private bgTexture: WebGLTexture | null = null;
  private charTexture: WebGLTexture | null = null;
  private chaserTexture: WebGLTexture | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private startTime = performance.now();
  private smoothPointerX = 0.5;
  private smoothPointerY = 0.5;
  private smoothParallaxX = 0;
  private smoothParallaxY = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.initContext();
  }

  private createPlaceholderTexture(gl: WebGL2RenderingContext): WebGLTexture | null {
    const tex = gl.createTexture();
    if (!tex) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 255])
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  private initContext(): void {
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) return;
    this.gl = gl;

    const vert = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const frag = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vert || !frag) {
      this.gl = null;
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      this.gl = null;
      return;
    }

    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('WebGL shader link failed:', gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      this.gl = null;
      return;
    }

    gl.deleteShader(vert);
    gl.deleteShader(frag);
    this.program = program;
    gl.useProgram(program);

    const names = [
      'uTexture',
      'uCharTex',
      'uChaserTex',
      'uResolution',
      'uPointer',
      'uParallax',
      'uTime',
      'uFlashlight',
      'uFlashlightPower',
      'uDread',
      'uGlitch',
      'uBlackout',
      'uDoorOpen',
      'uMode',
      'uRipplePulse',
      'uReducedMotion',
      'uCharActive',
      'uCharProgress',
      'uCharOffsetX',
      'uCharWalk',
      'uCharMimic',
      'uCharGlitch',
      'uCharLunge',
      'uCharKey',
      'uCharFlipX',
      'uCharShadow',
      'uCharTint',
      'uChaserActive',
      'uChaserProgress',
      'uChaserOffsetX',
      'uChaserWalk',
      'uChaserGlitch',
      'uChaserKey',
    ];
    for (const name of names) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }

    this.bgTexture = this.createPlaceholderTexture(gl);
    this.charTexture = this.createPlaceholderTexture(gl);
    this.chaserTexture = this.createPlaceholderTexture(gl);
  }

  private compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  private uploadImage(tex: WebGLTexture | null, img: HTMLImageElement): void {
    if (this.disposed || !this.gl || !tex) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  public setBackgroundImage(img: HTMLImageElement): void {
    this.uploadImage(this.bgTexture, img);
  }

  public setPrimaryCharacterImage(img: HTMLImageElement): void {
    this.uploadImage(this.charTexture, img);
  }

  public setChaserCharacterImage(img: HTMLImageElement): void {
    this.uploadImage(this.chaserTexture, img);
  }

  public resize(width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.max(1, Math.floor(width * dpr));
    const h = Math.max(1, Math.floor(height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    if (this.gl) {
      this.gl.viewport(0, 0, w, h);
    }
  }

  public render(state: RenderUniformState): void {
    if (this.disposed || !this.gl || !this.program) return;
    const gl = this.gl;
    const time = (performance.now() - this.startTime) * 0.001;

    this.smoothPointerX += (state.pointerX - this.smoothPointerX) * 0.16;
    this.smoothPointerY += (state.pointerY - this.smoothPointerY) * 0.16;
    this.smoothParallaxX += (((state.pointerX - 0.5) * 2.0 + state.shakeX * 0.9) - this.smoothParallaxX) * 0.09;
    this.smoothParallaxY += (((state.pointerY - 0.5) * 2.0 + state.shakeY * 0.9) - this.smoothParallaxY) * 0.09;

    const breatheY = state.reducedMotion ? 0 : Math.sin(time * 1.45) * 0.11;
    const breatheX = state.reducedMotion ? 0 : Math.cos(time * 0.72) * 0.05;

    const modeMap: Record<FloorAtmosphereMode, number> = {
      lobby: 0,
      archive: 1,
      garage: 2,
      mirrors: 3,
      machinery: 4,
      void: 5,
    };

    gl.useProgram(this.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.bgTexture);
    gl.uniform1i(this.uniforms.uTexture, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.charTexture);
    gl.uniform1i(this.uniforms.uCharTex, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.chaserTexture);
    gl.uniform1i(this.uniforms.uChaserTex, 2);

    gl.uniform2f(this.uniforms.uResolution, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.uniforms.uPointer, this.smoothPointerX, 1.0 - this.smoothPointerY);
    gl.uniform2f(
      this.uniforms.uParallax,
      this.smoothParallaxX + breatheX,
      -(this.smoothParallaxY + breatheY)
    );
    gl.uniform1f(this.uniforms.uTime, time);
    gl.uniform1f(this.uniforms.uFlashlight, state.flashlightOn ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uFlashlightPower, state.flashlightPower);
    gl.uniform1f(this.uniforms.uDread, state.dread);
    gl.uniform1f(this.uniforms.uGlitch, state.glitchSpike);
    gl.uniform1f(this.uniforms.uBlackout, state.blackout);
    gl.uniform1f(this.uniforms.uDoorOpen, state.doorOpen);
    gl.uniform1i(this.uniforms.uMode, modeMap[state.mode]);
    gl.uniform1f(this.uniforms.uRipplePulse, state.ripplePulse);
    gl.uniform1f(this.uniforms.uReducedMotion, state.reducedMotion ? 1.0 : 0.0);

    const p = state.primaryChar;
    gl.uniform1f(this.uniforms.uCharActive, p.active ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uCharProgress, p.progress);
    gl.uniform1f(this.uniforms.uCharOffsetX, p.offsetX);
    gl.uniform1f(this.uniforms.uCharWalk, p.walkPhase);
    gl.uniform1f(this.uniforms.uCharMimic, p.isMimic ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uCharGlitch, p.revealGlitch);
    gl.uniform1f(this.uniforms.uCharLunge, p.lungeScale);
    gl.uniform1f(this.uniforms.uCharKey, p.keyThreshold);
    gl.uniform1f(this.uniforms.uCharFlipX, p.flipX ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uCharShadow, p.shadowOnly ? 1.0 : 0.0);
    gl.uniform1i(this.uniforms.uCharTint, p.tintMode ?? 0);

    const c = state.chaserChar;
    gl.uniform1f(this.uniforms.uChaserActive, c.active ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uChaserProgress, c.progress);
    gl.uniform1f(this.uniforms.uChaserOffsetX, c.offsetX);
    gl.uniform1f(this.uniforms.uChaserWalk, c.walkPhase);
    gl.uniform1f(this.uniforms.uChaserGlitch, c.revealGlitch);
    gl.uniform1f(this.uniforms.uChaserKey, c.keyThreshold);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.gl) {
      if (this.bgTexture) this.gl.deleteTexture(this.bgTexture);
      if (this.charTexture) this.gl.deleteTexture(this.charTexture);
      if (this.chaserTexture) this.gl.deleteTexture(this.chaserTexture);
      if (this.program) this.gl.deleteProgram(this.program);
    }
  }
}
