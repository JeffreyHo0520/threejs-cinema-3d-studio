import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// ============================================================================
// CONFIGURATION & RENDER MODE
// ============================================================================
const DURATION = 18.0;
const params = new URLSearchParams(window.location.search);
const RENDER_MODE = params.get('render') === '1';
if (RENDER_MODE) {
  document.body.classList.add('render-mode');
}

const BH_POS = new THREE.Vector3(0, 0, -72);
const BH_TILT = new THREE.Euler(
  THREE.MathUtils.degToRad(14),
  THREE.MathUtils.degToRad(5),
  THREE.MathUtils.degToRad(-11),
  'XYZ'
);
const BH_INV_ROT = new THREE.Matrix3().setFromMatrix4(
  new THREE.Matrix4().makeRotationFromEuler(BH_TILT).invert()
);

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(x) { return Math.max(0, Math.min(1, x)); }
function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}
function smootherstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}
function easeInOutQuart(t) {
  t = clamp01(t);
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}
function easeOutBack(t) {
  t = clamp01(t);
  const c1 = 1.15;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

// ============================================================================
// RENDERER, SCENE, CAMERA & POST-PROCESSING
// ============================================================================
const container = document.getElementById('canvas-container');
const width = RENDER_MODE ? 1920 : window.innerWidth;
const height = RENDER_MODE ? 1080 : window.innerHeight;

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
const RENDER_SCALE = RENDER_MODE ? 0.67 : Math.min(window.devicePixelRatio, 2);
renderer.setSize(width, height, false);
renderer.setPixelRatio(RENDER_SCALE);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020308);
scene.fog = new THREE.FogExp2(0x050812, 0.0052);

const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 450);
camera.position.set(0, 0, 32);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(0, 0, -45);
controls.enabled = false;

// ============================================================================
// PROCEDURAL ENVIRONMENT MAP (High-Contrast Golden Singularity + Cool Steel)
// ============================================================================
function buildStudioEnvironment() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x070d1c);

  // Golden accretion reflection source in -Z
  const sunDisk = new THREE.Mesh(
    new THREE.CircleGeometry(24, 48),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.55, 0.45), side: THREE.DoubleSide })
  );
  sunDisk.position.set(0, 1, -42);
  envScene.add(sunDisk);

  const haloRing = new THREE.Mesh(
    new THREE.RingGeometry(24, 44, 48),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.42, 0.10), side: THREE.DoubleSide })
  );
  haloRing.position.set(0, 1, -43);
  envScene.add(haloRing);

  // Sculptural cool steel-blue studio panels on all 4 sides so dark Brutalist architecture gleams!
  const sideMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.95, 1.85), side: THREE.DoubleSide });
  [
    [[-34, 8, 4], [0, Math.PI / 2, 0]],
    [[34, -8, 4], [0, -Math.PI / 2, 0]],
    [[0, 34, 0], [Math.PI / 2, 0, 0]],
    [[0, -34, 0], [-Math.PI / 2, 0, 0]],
  ].forEach(([pos, rot]) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(58, 12), sideMat);
    p.position.set(...pos);
    p.rotation.set(...rot);
    envScene.add(p);
  });

  const envRT = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  return envRT.texture;
}

scene.environment = buildStudioEnvironment();

// ============================================================================
// PROCEDURAL BRUTALIST ARCHITECTURAL TEXTURES (Canvas PBR Maps)
// ============================================================================
function createBrutalistTextures() {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const rng = mulberry32(9001);

  // Sculpted slate-obsidian titanium base (visible architectural tone under rim lighting!)
  cCtx.fillStyle = '#252c3b';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#5a5a5a';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 18 + rng() * 140;
    const h = 1 + rng() * 3;
    const v = Math.floor(32 + rng() * 26);
    cCtx.fillStyle = `rgba(${v}, ${v + 6}, ${v + 16}, 0.28)`;
    cCtx.fillRect(x, y, w, h);

    const rv = Math.floor(45 + rng() * 68);
    rCtx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.22)`;
    rCtx.fillRect(x, y, w, h);
  }

  // Brutalist panel grids & beveled architectural seams
  const panels = [
    [0, 0, 256, 256], [256, 0, 256, 128], [256, 128, 256, 128],
    [0, 256, 128, 256], [128, 256, 384, 128], [128, 384, 384, 128],
  ];
  panels.forEach(([x, y, w, h], idx) => {
    const tone = 30 + (idx % 3) * 8;
    cCtx.fillStyle = `rgb(${tone}, ${tone + 6}, ${tone + 16})`;
    cCtx.fillRect(x + 4, y + 4, w - 8, h - 8);

    // Subtle metallic highlight border
    cCtx.strokeStyle = 'rgba(130, 165, 220, 0.20)';
    cCtx.lineWidth = 2;
    cCtx.strokeRect(x + 6, y + 6, w - 12, h - 12);

    bCtx.strokeStyle = '#101010';
    bCtx.lineWidth = 6;
    bCtx.strokeRect(x + 2, y + 2, w - 4, h - 4);

    bCtx.strokeStyle = '#d8d8d8';
    bCtx.lineWidth = 2;
    bCtx.strokeRect(x + 7, y + 7, w - 14, h - 14);

    rCtx.strokeStyle = '#202020';
    rCtx.lineWidth = 4;
    rCtx.strokeRect(x + 6, y + 6, w - 12, h - 12);

    if (idx % 2 === 0) {
      bCtx.fillStyle = '#1e1e1e';
      for (let g = 18; g < Math.min(w - 18, 104); g += 10) {
        bCtx.fillRect(x + g, y + 16, 4, 28);
      }
    }
  });

  const map = new THREE.CanvasTexture(colCanvas);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  [map, bumpMap, roughnessMap].forEach((tex) => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap, roughnessMap };
}

const brutalistTex = createBrutalistTextures();

const obsidianMat = new THREE.MeshStandardMaterial({
  map: brutalistTex.map,
  bumpMap: brutalistTex.bumpMap,
  bumpScale: 0.16,
  roughnessMap: brutalistTex.roughnessMap,
  metalness: 0.74,
  roughness: 0.30,
  envMapIntensity: 1.65,
});

const darkMetalMat = new THREE.MeshStandardMaterial({
  color: 0x1b2333,
  bumpMap: brutalistTex.bumpMap,
  bumpScale: 0.10,
  metalness: 0.86,
  roughness: 0.22,
  envMapIntensity: 1.9,
});

const mirrorMat = new THREE.MeshStandardMaterial({
  color: 0x1a2538,
  metalness: 0.96,
  roughness: 0.055,
  envMapIntensity: 2.35,
});

const goldEmissiveMat = new THREE.MeshBasicMaterial({
  color: new THREE.Color(1.18, 0.68, 0.22),
});

const cyanEmissiveMat = new THREE.MeshBasicMaterial({
  color: new THREE.Color(0.30, 0.86, 1.48),
});

// ============================================================================
// LIGHTING RIG (Sculpted Cathedral Architecture + Dynamic Black Hole Key)
// ============================================================================
const hemiLight = new THREE.HemisphereLight(0x4f7ec8, 0x221208, 1.05);
scene.add(hemiLight);

const bhKeyLight = new THREE.PointLight(0xff9436, 190, 145, 1.35);
bhKeyLight.position.set(0, 0, -45);
scene.add(bhKeyLight);

const bhBackRim = new THREE.DirectionalLight(0xffa448, 1.65);
bhBackRim.position.set(0, 6, -80);
scene.add(bhBackRim);

const coolSideLight = new THREE.DirectionalLight(0x5ea2ff, 1.9);
coolSideLight.position.set(24, 18, 26);
scene.add(coolSideLight);

const coolSideLight2 = new THREE.DirectionalLight(0x3a7be0, 1.45);
coolSideLight2.position.set(-24, -16, 18);
scene.add(coolSideLight2);

const cameraFillLight = new THREE.PointLight(0x7cb6ff, 34, 44, 1.4);
scene.add(cameraFillLight);

const corridorWarmBounce = new THREE.PointLight(0xff9436, 12, 36, 1.6);
corridorWarmBounce.position.set(0, 0, -6);
scene.add(corridorWarmBounce);

// ============================================================================
// 1. DEEP SPACE STARFIELD
// ============================================================================
function createStarfield() {
  const count = 4200;
  const rng = mulberry32(2049);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);

  const palette = [
    new THREE.Color(0xdbe8ff),
    new THREE.Color(0xfff4e2),
    new THREE.Color(0x9ec5ff),
    new THREE.Color(0xffcfa0),
  ];

  for (let i = 0; i < count; i++) {
    const u = rng();
    const v = rng();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = 165 + rng() * 145;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi) - 40;

    const c = palette[Math.floor(rng() * palette.length)];
    const b = 0.45 + rng() * 0.75;
    colors[i * 3] = c.r * b;
    colors[i * 3 + 1] = c.g * b;
    colors[i * 3 + 2] = c.b * b;
    sizes[i] = 0.7 + Math.pow(rng(), 3.2) * 3.0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const mat = new THREE.ShaderMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      attribute float aSize;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uTime;
      void main() {
        vColor = color;
        vTwinkle = 0.80 + 0.20 * sin(uTime * 1.8 + position.x * 0.25 + position.y * 0.37);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (250.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float core = exp(-d * d * 28.0);
        gl_FragColor = vec4(vColor * core * vTwinkle, core);
      }
    `,
  });

  const stars = new THREE.Points(geo, mat);
  stars.renderOrder = 0;
  return { stars, mat };
}

const starfield = createStarfield();
scene.add(starfield.stars);

// ============================================================================
// 2. INTERSTELLAR-GRADE GLSL RAYMARCHED GARGANTUA BLACK HOLE
//    (Jet-black Event Horizon shadow + Razor-thin Photon Ring + High-Contrast Plasma)
// ============================================================================
const blackHoleUniforms = {
  uTime: { value: 0 },
  uBHPos: { value: BH_POS.clone() },
  uBHInvRot: { value: BH_INV_ROT },
  uIntensity: { value: 1.0 },
};

const blackHoleMat = new THREE.ShaderMaterial({
  uniforms: blackHoleUniforms,
  transparent: true,
  depthWrite: false,
  depthTest: true,
  side: THREE.BackSide,
  vertexShader: `
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    precision highp float;
    varying vec3 vWorldPos;

    uniform float uTime;
    uniform vec3 uBHPos;
    uniform mat3 uBHInvRot;
    uniform float uIntensity;

    const float RS = 4.3;
    const float R_IN = 6.3;
    const float R_OUT = 29.5;
    const float R_BOUND = 42.5;

    float hash31(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }

    float noise3(vec3 p) {
      vec3 i = floor(p);
      vec3 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
      float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
      float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
      float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
      float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
      float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
      float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
      float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
      float nx00 = mix(n000, n100, f.x);
      float nx10 = mix(n010, n110, f.x);
      float nx01 = mix(n001, n101, f.x);
      float nx11 = mix(n011, n111, f.x);
      float nxy0 = mix(nx00, nx10, f.y);
      float nxy1 = mix(nx01, nx11, f.y);
      return mix(nxy0, nxy1, f.z);
    }

    float fbm(vec3 p) {
      float v = 0.0;
      float a = 0.52;
      for (int i = 0; i < 3; i++) {
        v += a * noise3(p);
        p = p * 2.15 + vec3(13.1, 7.7, 5.3);
        a *= 0.48;
      }
      return v;
    }

    // High-contrast cinematic Interstellar blackbody palette (deep crimson -> fiery amber -> molten gold -> white-hot)
    vec3 diskPalette(float temp) {
      vec3 cDark = vec3(0.22, 0.025, 0.005);
      vec3 cRed  = vec3(0.86, 0.18, 0.02);
      vec3 cOrg  = vec3(1.00, 0.48, 0.08);
      vec3 cGold = vec3(1.00, 0.78, 0.36);
      vec3 cHot  = vec3(1.00, 0.96, 0.86);
      vec3 c = mix(cDark, cRed, smoothstep(0.0, 0.22, temp));
      c = mix(c, cOrg,  smoothstep(0.20, 0.48, temp));
      c = mix(c, cGold, smoothstep(0.45, 0.76, temp));
      c = mix(c, cHot,  smoothstep(0.74, 1.12, temp));
      return c;
    }

    vec4 sampleDisk(vec3 p, vec3 vel) {
      float r = length(p.xz);
      if (r < R_IN * 0.92 || r > R_OUT) return vec4(0.0);

      float radialNorm = clamp((r - R_IN) / (R_OUT - R_IN), 0.0, 1.0);
      float innerEdge = smoothstep(R_IN * 0.92, R_IN * 1.12, r);
      float outerEdge = 1.0 - smoothstep(0.45, 1.0, radialNorm);
      float profile = innerEdge * outerEdge * pow(1.0 - radialNorm * 0.72, 1.45);

      // Differential Keplerian spin: inner orbits blaze around faster
      float ang = atan(p.z, p.x);
      float keplerOmega = 2.4 / pow(max(r / R_IN, 0.7), 0.75);
      float swirlAng = ang + uTime * keplerOmega - log(r * 0.22 + 1.0) * 5.4;

      // Razor-detailed concentric & spiral turbulent plasma lanes (with dark dust gaps!)
      vec3 sp = vec3(cos(swirlAng) * r * 0.28, p.y * 2.0, sin(swirlAng) * r * 0.28);
      float n1 = fbm(sp * 1.45 + vec3(0.0, uTime * 0.18, 0.0));
      float n2 = fbm(vec3(r * 1.30 - uTime * 0.45, swirlAng * 2.4, p.y * 2.0));
      float fineRings = pow(0.5 + 0.5 * sin(r * 3.4 - uTime * 1.2 + n1 * 5.4), 1.45);
      float filaments = smoothstep(0.18, 0.88, n1 * 0.58 + n2 * 0.42) * (0.36 + 0.96 * fineRings);

      // Relativistic Doppler beaming (approaching side hotter & brighter, receding side deeper fiery amber)
      vec3 tangent = normalize(vec3(-p.z, 0.0, p.x));
      float doppler = dot(tangent, -vel);
      float beaming = pow(clamp(1.0 + 0.48 * doppler, 0.42, 1.72), 1.65);

      float temp = (1.02 - radialNorm * 0.74) * (0.62 + 0.62 * filaments) * (0.86 + 0.24 * doppler);
      vec3 col = diskPalette(temp);

      float iscoGlow = exp(-pow((r - R_IN * 1.10) / 1.15, 2.0)) * 1.25;
      float density = profile * (0.38 + 1.35 * filaments) + iscoGlow * 0.42;

      // Lush, rich volumetric HDR energy without blowing out the pitch-black shadow!
      vec3 emission = col * (0.88 + iscoGlow * 0.78) * beaming * density;
      return vec4(emission, density);
    }

    vec3 lensedStars(vec3 dir, float bendAmount) {
      vec3 p = dir * 88.0;
      vec3 cell = floor(p);
      vec3 f = fract(p) - 0.5;
      float h = hash31(cell);
      if (h < 0.978) return vec3(0.0);
      float d = length(f);
      float s = exp(-d * d * 52.0) * smoothstep(0.978, 1.0, h);
      vec3 sc = mix(vec3(0.80, 0.90, 1.0), vec3(1.0, 0.86, 0.68), fract(h * 73.1));
      return sc * s * (0.65 + 1.5 * bendAmount);
    }

    void main() {
      vec3 roW = cameraPosition - uBHPos;
      vec3 rdW = normalize(vWorldPos - cameraPosition);
      vec3 ro = uBHInvRot * roW;
      vec3 rd = normalize(uBHInvRot * rdW);

      // Early impact-parameter reject for huge GPU speedup on outer empty sky pixels
      float b = dot(ro, rd);
      float c = dot(ro, ro) - R_BOUND * R_BOUND;
      float disc = b * b - c;
      if (disc < 0.0) discard;
      float impactApprox = length(cross(ro, rd));
      if (impactApprox > R_OUT + 6.5) discard;

      float sqrtDisc = sqrt(disc);
      float tNear = max(0.0, -b - sqrtDisc);
      float tFar = -b + sqrtDisc;
      if (tFar <= 0.0) discard;

      vec3 pos = ro + rd * tNear;
      vec3 vel = rd;

      vec3 accumCol = vec3(0.0);
      float transmittance = 1.0;
      float hitHorizon = 0.0;
      float minR = 999.0;

      for (int i = 0; i < 76; i++) {
        float r = length(pos);
        minR = min(minR, r);

        if (r < RS * 1.03) {
          hitHorizon = 1.0;
          break;
        }
        if (r > R_BOUND + 1.5 && i > 4) {
          break;
        }

        // Exact Schwarzschild null geodesic deflection
        vec3 hVec = cross(pos, vel);
        float h2 = dot(hVec, hVec);
        float r2 = r * r;
        float invR5 = 1.0 / (r2 * r2 * r + 1e-4);
        vec3 acc = -1.5 * RS * h2 * pos * invR5;

        float dt = clamp(0.12 * (r - RS * 0.72), 0.19, 1.85);
        vel = normalize(vel + acc * dt);
        vec3 prevPos = pos;
        pos += vel * dt;

        float rCyl = length(pos.xz);
        float diskH = mix(0.26, 1.25, clamp((rCyl - R_IN) / (R_OUT - R_IN), 0.0, 1.0));

        if (prevPos.y * pos.y <= 0.0 && rCyl > R_IN * 0.90 && rCyl < R_OUT) {
          float frac = abs(prevPos.y) / (abs(prevPos.y) + abs(pos.y) + 1e-5);
          vec3 hitP = mix(prevPos, pos, frac);
          vec4 ds = sampleDisk(hitP, vel);
          accumCol += ds.rgb * 0.62 * transmittance;
          transmittance *= exp(-ds.a * 0.52);
        } else if (abs(pos.y) < diskH && rCyl > R_IN * 0.90 && rCyl < R_OUT) {
          float vertFalloff = exp(-pow(pos.y / (diskH * 0.38), 2.0));
          vec4 ds = sampleDisk(pos, vel);
          float w = vertFalloff * dt * 0.28;
          accumCol += ds.rgb * w * transmittance;
          transmittance *= exp(-ds.a * vertFalloff * dt * 0.28);
        }

        if (transmittance < 0.02) break;
      }

      // Razor-sharp Photon Ring ONLY outside the shadow (pure pitch-black interior!)
      float bend = clamp(1.0 - dot(rd, vel), 0.0, 1.0);
      if (hitHorizon < 0.5) {
        float photonRing = exp(-pow((minR - RS * 1.50) / 0.30, 2.0)) * 1.65;
        accumCol += vec3(1.0, 0.85, 0.54) * photonRing * transmittance;

        float corona = exp(-max(minR - RS * 1.55, 0.0) * 0.15) * 0.22;
        accumCol += vec3(1.0, 0.48, 0.12) * corona * transmittance;

        accumCol += lensedStars(vel, bend) * smoothstep(0.05, 0.42, bend) * transmittance;
      }

      accumCol *= uIntensity;
      accumCol = accumCol / (1.0 + accumCol * 0.22);

      float lum = max(accumCol.r, max(accumCol.g, accumCol.b));
      float alpha = clamp(max(hitHorizon, max(1.0 - transmittance, lum * 0.94)), 0.0, 1.0);
      if (alpha < 0.004) discard;

      gl_FragColor = vec4(accumCol, alpha);
    }
  `,
});

const blackHoleMesh = new THREE.Mesh(new THREE.SphereGeometry(43.5, 64, 48), blackHoleMat);
blackHoleMesh.position.copy(BH_POS);
blackHoleMesh.renderOrder = 1;
scene.add(blackHoleMesh);

// ============================================================================
// 3. MIRROR DIMENSION: 16 ARTICULATED FOLDING PORTAL GATES (Symmetric Cathedral)
// ============================================================================
const portalGates = [];
const GATE_COUNT = 16;
const armMainGeo = new THREE.BoxGeometry(6.8, 1.45, 1.25);
const armSideGeo = new THREE.BoxGeometry(1.45, 6.8, 1.25);
const armBevelGeo = new THREE.BoxGeometry(7.0, 0.30, 1.38);
const mirrorBladeGeo = new THREE.BoxGeometry(4.4, 2.1, 0.14);
const goldStripGeo = new THREE.BoxGeometry(6.4, 0.07, 0.07);
const cyanStripGeo = new THREE.BoxGeometry(0.07, 5.8, 0.07);

for (let i = 0; i < GATE_COUNT; i++) {
  const z = 25.5 - i * 3.1;
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, z);

  // Progressive monumental cathedral expansion toward the Event Horizon
  const scaleFactor = i >= GATE_COUNT - 3
    ? 1.15 + (i - (GATE_COUNT - 4)) * 0.24
    : 1.0 + (i / GATE_COUNT) * 0.14;
  gateGroup.scale.setScalar(scaleFactor);

  const quadrants = [];
  for (let q = 0; q < 4; q++) {
    const qPivot = new THREE.Group();
    const angleBase = (q * Math.PI) / 2;

    const armGroup = new THREE.Group();
    // Clean symmetric L-shaped Brutalist architectural corner leaving a crisp 3.4-unit sightline to the Black Hole!
    const horiz = new THREE.Mesh(armMainGeo, obsidianMat);
    horiz.position.set(0.6, 4.15, 0);
    armGroup.add(horiz);

    const vert = new THREE.Mesh(armSideGeo, obsidianMat);
    vert.position.set(4.15, 0.6, 0);
    armGroup.add(vert);

    const bevel = new THREE.Mesh(armBevelGeo, darkMetalMat);
    bevel.position.set(0.6, 3.38, 0.12);
    armGroup.add(bevel);

    // Smoked mirror glass architectural fin (tucked flush on frame edge, fans open dramatically during Act II!)
    const bladePivot = new THREE.Group();
    bladePivot.position.set(3.45, 3.45, 0.46);
    const blade = new THREE.Mesh(mirrorBladeGeo, mirrorMat);
    blade.position.set(-1.1, 0.85, 0);
    bladePivot.add(blade);
    armGroup.add(bladePivot);

    // Crisp dual-tone architectural edge seams (gold inner rim, cyan outer trim)
    const gStrip = new THREE.Mesh(goldStripGeo, goldEmissiveMat);
    gStrip.position.set(0.6, 3.36, 0.68);
    armGroup.add(gStrip);

    const cStrip = new THREE.Mesh(cyanStripGeo, cyanEmissiveMat);
    cStrip.position.set(4.92, 0.6, 0.65);
    armGroup.add(cStrip);

    qPivot.rotation.z = angleBase;
    qPivot.add(armGroup);
    gateGroup.add(qPivot);
    quadrants.push({ qPivot, armGroup, bladePivot, angleBase });
  }

  scene.add(gateGroup);
  portalGates.push({
    group: gateGroup,
    quadrants,
    z,
    index: i,
    spinDir: i % 2 === 0 ? 1 : -1,
    foldStart: 2.4 + i * 0.42,
    foldDur: 2.55,
  });
}

// ============================================================================
// 4. MIRROR DIMENSION: 560 KALEIDOSCOPIC FOLDING MONOLITHS + BREACH TOWERS
//    (Extends into Act III & IV foreground framing the Black Hole!)
// ============================================================================
const MONOLITH_COUNT = 380;
const SHARD_COUNT = 190;

const monoGeo = new THREE.BoxGeometry(1, 1, 1);
const monoMesh = new THREE.InstancedMesh(monoGeo, obsidianMat, MONOLITH_COUNT);
const shardMesh = new THREE.InstancedMesh(monoGeo, mirrorMat, SHARD_COUNT);
scene.add(monoMesh);
scene.add(shardMesh);

const rngMono = mulberry32(1337);
const monolithData = [];
for (let i = 0; i < MONOLITH_COUNT; i++) {
  const isBreachHero = i >= 300; // 80 monumental floating Brutalist towers framing the Black Hole in Act III & IV!
  let baseAngle, z, baseRadius, sx, sy, sz;

  if (isBreachHero) {
    // Frame left, right, top & bottom periphery well outside camera orbital arc (keeps Black Hole 100% unobstructed in Act III-IV!)
    const side = i % 2 === 0 ? 1 : -1;
    baseAngle = (side > 0 ? 0.0 : Math.PI) + (rngMono() - 0.5) * 1.35;
    z = -34 - rngMono() * 24;
    baseRadius = 21.5 + rngMono() * 14.0;
    sx = 1.2 + rngMono() * 2.2;
    sy = 4.2 + rngMono() * 9.5;
    sz = 1.2 + rngMono() * 2.8;
  } else {
    const ringSlot = i % 4;
    baseAngle = (ringSlot * Math.PI) / 2 + (rngMono() - 0.5) * 0.85;
    z = 32 - rngMono() * 58;
    baseRadius = 7.4 + rngMono() * 13.5;
    const isLongBeam = rngMono() > 0.52;
    sx = isLongBeam ? 0.65 + rngMono() * 1.15 : 1.1 + rngMono() * 2.3;
    sy = isLongBeam ? 3.5 + rngMono() * 9.0 : 1.2 + rngMono() * 3.8;
    sz = 0.85 + rngMono() * 2.8;
  }

  monolithData.push({
    baseAngle,
    baseRadius,
    z,
    sx, sy, sz,
    isBreachHero,
    foldDelay: isBreachHero ? 7.8 + rngMono() * 3.2 : 1.6 + ((32 - z) / 58) * 7.8 + rngMono() * 1.1,
    foldAxis: Math.floor(rngMono() * 3),
    foldSign: rngMono() > 0.5 ? 1 : -1,
    radialPush: isBreachHero ? 2.2 + rngMono() * 4.5 : 2.8 + rngMono() * 7.2,
    orbitSpeed: (0.05 + rngMono() * 0.12) * (rngMono() > 0.5 ? 1 : -1),
    breachWeight: isBreachHero ? 1.0 : smoothstep(-10, -28, z),
    phase: rngMono() * Math.PI * 2,
  });
}

const shardData = [];
for (let i = 0; i < SHARD_COUNT; i++) {
  const isBreachShard = i >= 130;
  const baseAngle = rngMono() * Math.PI * 2;
  const z = isBreachShard ? -34 - rngMono() * 24 : 26 - rngMono() * 50;
  const baseRadius = isBreachShard ? 20.5 + rngMono() * 13.0 : 6.4 + rngMono() * 10.5;
  shardData.push({
    baseAngle,
    baseRadius,
    z,
    sx: 1.5 + rngMono() * 4.2,
    sy: 0.09 + rngMono() * 0.14,
    sz: 1.4 + rngMono() * 3.6,
    foldDelay: isBreachShard ? 8.2 + rngMono() * 3.0 : 2.0 + ((26 - z) / 52) * 7.4 + rngMono() * 1.0,
    foldSign: rngMono() > 0.5 ? 1 : -1,
    radialPush: 2.8 + rngMono() * 6.0,
    orbitSpeed: (0.08 + rngMono() * 0.18) * (rngMono() > 0.5 ? 1 : -1),
    breachWeight: isBreachShard ? 1.0 : smoothstep(-10, -26, z),
    phase: rngMono() * Math.PI * 2,
  });
}

// ============================================================================
// 5. GYROSCOPIC TESSERACT BREACH RINGS (Monumental Outer Frames Around Gargantua)
// ============================================================================
const gyroRings = [];
const ringConfigs = [
  { z: -28, radius: 15.0, segs: 16, speed: 0.20, tilt: 0.22 },
  { z: -36, radius: 19.5, segs: 20, speed: -0.15, tilt: -0.26 },
  { z: -44, radius: 24.5, segs: 24, speed: 0.11, tilt: 0.18 },
];
const segGeo = new THREE.BoxGeometry(3.0, 0.85, 1.55);
const segLightGeo = new THREE.BoxGeometry(2.7, 0.08, 0.08);

ringConfigs.forEach((cfg, rIdx) => {
  const rGroup = new THREE.Group();
  rGroup.position.set(0, 0, cfg.z);
  const segs = [];
  for (let s = 0; s < cfg.segs; s++) {
    const a = (s / cfg.segs) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.rotation.z = a;

    const block = new THREE.Mesh(segGeo, s % 3 === 0 ? mirrorMat : obsidianMat);
    block.position.set(0, cfg.radius, 0);
    holder.add(block);

    const light = new THREE.Mesh(segLightGeo, s % 2 === 0 ? goldEmissiveMat : cyanEmissiveMat);
    light.position.set(0, cfg.radius - 0.48, 0.72);
    holder.add(light);

    rGroup.add(holder);
    segs.push({ holder, block, light, baseR: cfg.radius, idx: s });
  }
  scene.add(rGroup);
  gyroRings.push({ group: rGroup, segs, cfg, rIdx });
});

// ============================================================================
// 6. GRAVITATIONAL ACCRETION STREAMS (2,400 Spiraling Gold & Cyan Motes)
// ============================================================================
function createGravitationalStreams() {
  const count = 2400;
  const rng = mulberry32(7777);
  const baseAngles = new Float32Array(count);
  const baseRadii = new Float32Array(count);
  const baseZ = new Float32Array(count);
  const speeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const dummyPos = new Float32Array(count * 3);

  const cGold = new THREE.Color(1.0, 0.68, 0.24);
  const cWhite = new THREE.Color(1.0, 0.94, 0.82);
  const cCyan = new THREE.Color(0.42, 0.82, 1.0);

  for (let i = 0; i < count; i++) {
    baseAngles[i] = rng() * Math.PI * 2;
    baseRadii[i] = 3.5 + rng() * 20.0;
    baseZ[i] = rng();
    speeds[i] = 0.042 + rng() * 0.075;
    sizes[i] = 0.75 + Math.pow(rng(), 2.4) * 3.2;

    const pick = rng();
    const c = pick < 0.58 ? cGold : pick < 0.80 ? cWhite : cCyan;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
  geo.setAttribute('aAngle', new THREE.BufferAttribute(baseAngles, 1));
  geo.setAttribute('aRadius', new THREE.BufferAttribute(baseRadii, 1));
  geo.setAttribute('aZProg', new THREE.BufferAttribute(baseZ, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.ShaderMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: `
      attribute float aAngle;
      attribute float aRadius;
      attribute float aZProg;
      attribute float aSpeed;
      attribute float aSize;
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uTime;
      uniform float uIntensity;

      void main() {
        vColor = color;
        float prog = fract(aZProg + uTime * aSpeed);
        float z = mix(24.0, -68.0, prog);
        float funnel = mix(1.0, 1.45, sin(prog * 3.14159)) * (1.0 - 0.30 * smoothstep(0.75, 1.0, prog));
        float r = aRadius * funnel;
        float theta = aAngle + uTime * (0.26 + prog * 1.1) + prog * 4.8;

        vec3 p = vec3(cos(theta) * r, sin(theta) * r * (1.0 - 0.50 * smoothstep(0.72, 1.0, prog)), z);
        vAlpha = smoothstep(0.0, 0.14, prog) * (1.0 - smoothstep(0.86, 1.0, prog)) * uIntensity;

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * (155.0 / max(-mvPosition.z, 1.0));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = exp(-d * d * 24.0);
        gl_FragColor = vec4(vColor * glow * 1.1, glow * vAlpha);
      }
    `,
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 2;
  return { pts, mat };
}

const gravStreams = createGravitationalStreams();
scene.add(gravStreams.pts);

// ============================================================================
// 7. POST-PROCESSING: CONTROLLED CINEMA BLOOM + ANAMORPHIC & ACES FILM PASS
// ============================================================================
const composer = new EffectComposer(renderer);
composer.setPixelRatio(RENDER_SCALE);
composer.addPass(new RenderPass(scene, camera));

// Carefully tuned threshold (0.86) & strength (0.34) so photon ring & gold trims glow silkily WITHOUT washing out the pitch-black shadow!
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.round(width * 0.5), Math.round(height * 0.5)),
  0.34,
  0.46,
  0.86
);
composer.addPass(bloomPass);

const CinematicFinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uExposure: { value: 1.06 },
    uChromatic: { value: 0.0014 },
    uAnamorphic: { value: 0.16 },
    uFade: { value: 1.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uExposure;
    uniform float uChromatic;
    uniform float uAnamorphic;
    uniform float uFade;
    varying vec2 vUv;

    vec3 acesFilm(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      vec2 caOffset = centered * dist * uChromatic;
      float r = texture2D(tDiffuse, vUv + caOffset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - caOffset).b;
      vec3 col = vec3(r, g, b);

      // Subtle Anamorphic Horizontal Lens Flare (9-tap fast cinema streak)
      vec3 streak = vec3(0.0);
      for (int i = -4; i <= 4; i++) {
        float fi = float(i);
        vec2 uvOff = vec2(vUv.x + fi * 0.011, vUv.y);
        vec3 s = texture2D(tDiffuse, clamp(uvOff, 0.0, 1.0)).rgb;
        float bright = max(0.0, max(s.r, max(s.g, s.b)) - 0.96);
        float w = exp(-abs(fi) * 0.42);
        streak += s * bright * w;
      }
      col += streak * vec3(1.0, 0.76, 0.52) * uAnamorphic * 0.045;

      col *= uExposure;
      col = acesFilm(col);
      col = pow(col, vec3(0.98, 0.99, 1.015));

      float vig = smoothstep(0.98, 0.36, dist);
      col *= mix(0.68, 1.0, vig);

      float grain = (rand(vUv * 1200.0 + vec2(fract(uTime * 13.7), fract(uTime * 29.3))) - 0.5) * 0.018;
      col += grain;
      col *= uFade;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

const cinemaPass = new ShaderPass(CinematicFinishShader);
composer.addPass(cinemaPass);

// ============================================================================
// 8. DETERMINISTIC 4-ACT CINEMA CHOREOGRAPHY (0s -> 18s)
// ============================================================================
const dummyObj = new THREE.Object3D();
const openingSubEl = document.getElementById('opening-subtitle');
const titleCardEl = document.getElementById('title-card');

let autoCamera = true;

function updateCameraChoreography(t) {
  const p1 = smootherstep(0.0, 4.5, t);
  const p2 = smootherstep(4.5, 10.0, t);
  const p3 = smootherstep(10.0, 15.0, t);
  const p4 = smootherstep(15.0, 18.0, t);

  // Smooth continuous flight through the Mirror Cathedral (z: +31 -> -20 -> -24)
  const camZ = 31.0 - p1 * 15.5 - p2 * 26.5 - p3 * 7.5 - p4 * 2.5;

  const weaveX = Math.sin(t * 0.72) * 0.45 * (1.0 - p3);
  const weaveY = Math.cos(t * 0.58) * 0.36 * (1.0 - p3);
  // Hero orbital sweep in Act III-IV: keeps clear sightline to Gargantua framed by distant Breach towers!
  const orbitX = p3 * 6.4 + p4 * 1.4;
  const orbitY = p3 * 2.0 + p4 * 0.5;

  const shakeAmp = 0.035 + 0.07 * smoothstep(4.2, 8.8, t) * (1.0 - smoothstep(9.8, 11.8, t));
  const sx = Math.sin(t * 7.3) * shakeAmp + Math.cos(t * 13.1) * shakeAmp * 0.4;
  const sy = Math.cos(t * 6.1) * shakeAmp + Math.sin(t * 11.7) * shakeAmp * 0.4;

  camera.position.set(weaveX + orbitX + sx, weaveY + orbitY + sy, camZ);

  // Look smoothly toward the Black Hole center
  const lookX = -p3 * 1.8 - p4 * 0.4;
  const lookY = p3 * 0.25;
  camera.lookAt(lookX, lookY, -72.0);

  // Act I subtle Dutch tilt -> Act II majestic 360° Mirror Barrel Roll -> Act III calm cosmic sweep
  const dutch = -0.10 * smoothstep(0.4, 4.2, t) * (1.0 - smoothstep(4.5, 6.0, t));
  const barrelRoll = smootherstep(4.4, 10.2, t) * Math.PI * 2.0;
  const heroBank = -0.07 * smoothstep(10.0, 13.5, t) * (1.0 - 0.5 * p4);
  camera.rotateZ(dutch + barrelRoll + heroBank);

  // Dynamic FOV breathing (50° -> 58° tunnel surge -> 43° epic IMAX scale showing full disk + Breach monoliths!)
  const rushFov = 8.0 * Math.sin(smoothstep(4.0, 10.4, t) * Math.PI);
  const epicTele = -7.0 * smootherstep(9.8, 15.0, t);
  const targetFov = 50.0 + rushFov + epicTele;
  if (Math.abs(camera.fov - targetFov) > 0.001) {
    camera.fov = targetFov;
    camera.updateProjectionMatrix();
  }

  cameraFillLight.position.set(camera.position.x, camera.position.y + 1.8, camera.position.z + 3.5);
}

function updateScene(t) {
  blackHoleUniforms.uTime.value = t;
  blackHoleUniforms.uIntensity.value = 0.96 + 0.16 * smoothstep(8.5, 11.5, t);

  starfield.mat.uniforms.uTime.value = t;
  gravStreams.mat.uniforms.uTime.value = t;
  gravStreams.mat.uniforms.uIntensity.value = 0.48 + 0.55 * smoothstep(4.0, 10.5, t);

  const gateOpenFactor = smoothstep(4.0, 10.8, t);
  bhKeyLight.intensity = 175 + 240 * gateOpenFactor;
  bhBackRim.intensity = 1.6 + 1.8 * gateOpenFactor;
  bloomPass.strength = 0.30 + 0.10 * smoothstep(8.8, 11.5, t);

  // Animate 16 Articulated Mirror Dimension Portal Gates
  for (let i = 0; i < portalGates.length; i++) {
    const g = portalGates[i];
    const rawF = clamp01((t - g.foldStart) / g.foldDur);
    const fold = easeInOutQuart(rawF);
    const snap = easeOutBack(clamp01((t - g.foldStart) / (g.foldDur * 0.85)));

    const baseSpin = g.spinDir * (fold * Math.PI * 0.5 + smoothstep(8.0, 18.0, t) * 0.22);
    g.group.rotation.z = baseSpin;

    const extraSpread = i >= GATE_COUNT - 3 ? 5.2 : 0.0;

    for (let q = 0; q < 4; q++) {
      const quad = g.quadrants[q];
      const radialShift = fold * (4.6 + extraSpread);
      const zShift = Math.sin(fold * Math.PI) * 1.15 * g.spinDir;
      quad.armGroup.position.set(radialShift, radialShift, zShift);
      quad.armGroup.rotation.z = fold * (Math.PI * 0.5) * g.spinDir;
      quad.armGroup.rotation.x = fold * 0.52 * (q % 2 === 0 ? 1 : -1);

      quad.bladePivot.rotation.y = snap * 1.38 * g.spinDir;
      quad.bladePivot.rotation.x = fold * 0.42;
    }
  }

  // Animate 380 Brutalist Folding Monoliths & Breach Towers
  for (let i = 0; i < MONOLITH_COUNT; i++) {
    const m = monolithData[i];
    const f = easeInOutQuart(clamp01((t - m.foldDelay) / 2.8));
    const angle = m.baseAngle + m.breachWeight * t * m.orbitSpeed + f * 0.28 * m.foldSign;
    const rad = m.baseRadius + f * m.radialPush + Math.sin(t * 0.55 + m.phase) * 0.4 * m.breachWeight;

    const x = Math.cos(angle) * rad;
    const y = Math.sin(angle) * rad;
    const z = m.z + Math.sin(f * Math.PI) * 1.3 * m.foldSign - (m.isBreachHero ? t * 0.15 : m.breachWeight * t * 0.35);

    dummyObj.position.set(x, y, z);
    const orthoFold = f * (Math.PI * 0.5) * m.foldSign;
    dummyObj.rotation.set(
      m.foldAxis === 0 ? orthoFold : m.breachWeight * Math.sin(t * 0.35 + m.phase) * 0.45,
      m.foldAxis === 1 ? orthoFold : m.breachWeight * Math.cos(t * 0.30 + m.phase) * 0.45,
      angle + (m.foldAxis === 2 ? orthoFold : 0)
    );
    dummyObj.scale.set(m.sx, m.sy, m.sz);
    dummyObj.updateMatrix();
    monoMesh.setMatrixAt(i, dummyObj.matrix);
  }
  monoMesh.instanceMatrix.needsUpdate = true;

  // Animate 190 Mirror Glass Shards
  for (let i = 0; i < SHARD_COUNT; i++) {
    const s = shardData[i];
    const f = easeInOutQuart(clamp01((t - s.foldDelay) / 2.4));
    const angle = s.baseAngle + t * s.orbitSpeed * (0.25 + 0.75 * s.breachWeight) + f * 0.45 * s.foldSign;
    const rad = s.baseRadius + f * s.radialPush;

    dummyObj.position.set(Math.cos(angle) * rad, Math.sin(angle) * rad, s.z);
    dummyObj.rotation.set(
      f * Math.PI * 0.72 * s.foldSign + s.phase * 0.2,
      t * 0.24 * s.foldSign + f * 1.05,
      angle + Math.PI * 0.25
    );
    dummyObj.scale.set(s.sx, s.sy, s.sz);
    dummyObj.updateMatrix();
    shardMesh.setMatrixAt(i, dummyObj.matrix);
  }
  shardMesh.instanceMatrix.needsUpdate = true;

  // Animate 3 Gyroscopic Tesseract Breach Rings (expand wide to frame Gargantua cleanly in Act III-IV!)
  const ringExpand = smootherstep(7.8, 12.2, t);
  for (let r = 0; r < gyroRings.length; r++) {
    const gr = gyroRings[r];
    gr.group.rotation.z = t * gr.cfg.speed;
    gr.group.rotation.x = Math.sin(t * 0.35 + r) * gr.cfg.tilt * 0.65;
    gr.group.rotation.y = Math.cos(t * 0.28 + r * 1.3) * gr.cfg.tilt * 0.65;
    for (let s = 0; s < gr.segs.length; s++) {
      const seg = gr.segs[s];
      const breathe = ringExpand * (7.2 + r * 2.2) + Math.sin(t * 1.3 + s * 0.5) * 0.35;
      seg.block.position.y = seg.baseR + breathe;
      seg.light.position.y = seg.baseR + breathe - 0.48;
      seg.block.rotation.x = ringExpand * (Math.PI * 0.5) * (s % 2 === 0 ? 1 : -1);
    }
  }

  if (autoCamera) {
    updateCameraChoreography(t);
  } else {
    controls.update();
  }

  cinemaPass.uniforms.uTime.value = t;
  const caSurge = smoothstep(5.5, 9.8, t) * (1.0 - smoothstep(10.8, 13.5, t));
  cinemaPass.uniforms.uChromatic.value = 0.0012 + caSurge * 0.0036;
  cinemaPass.uniforms.uAnamorphic.value = 0.14 + 0.18 * smoothstep(8.5, 11.2, t);
  cinemaPass.uniforms.uExposure.value = 1.04 + 0.08 * smoothstep(9.0, 12.0, t);

  const fadeIn = smoothstep(0.0, 0.85, t);
  const fadeOut = 1.0 - smoothstep(17.15, 17.98, t);
  cinemaPass.uniforms.uFade.value = fadeIn * fadeOut;

  const openAlpha = smoothstep(0.6, 1.5, t) * (1.0 - smoothstep(3.4, 4.3, t));
  openingSubEl.style.opacity = openAlpha.toFixed(4);

  const titleAlpha = smoothstep(14.6, 15.6, t) * (1.0 - smoothstep(17.2, 17.95, t));
  const titleScale = 1.035 - 0.035 * smoothstep(14.6, 17.5, t);
  titleCardEl.style.opacity = titleAlpha.toFixed(4);
  titleCardEl.style.transform = `scale(${titleScale.toFixed(4)})`;
}

// ============================================================================
// 9. INTERACTIVE HUD, TIMELINE & DETERMINISTIC RENDER API
// ============================================================================
let currentTime = 0;
let isPlaying = !RENDER_MODE;
let lastPerf = performance.now();

const btnPlay = document.getElementById('btn-play');
const scrubber = document.getElementById('scrubber');
const timeDisplay = document.getElementById('time-display');
const actBadge = document.getElementById('act-badge');
const btnCamera = document.getElementById('btn-camera');
const btnLetterbox = document.getElementById('btn-letterbox');
const btnRecord = document.getElementById('btn-record');

function updateHUD(t) {
  if (RENDER_MODE) return;
  scrubber.value = t.toFixed(2);
  timeDisplay.textContent = `${t.toFixed(2).padStart(5, '0')} / ${DURATION.toFixed(2)}`;
  if (t < 4.5) actBadge.textContent = 'ACT I · 鏡像覺醒';
  else if (t < 10.0) actBadge.textContent = 'ACT II · 空間摺疊';
  else if (t < 15.0) actBadge.textContent = 'ACT III · 事件視界';
  else actBadge.textContent = 'ACT IV · 奇點終幕';
}

function renderFrameAt(t) {
  currentTime = t;
  updateScene(t);
  composer.render();
  updateHUD(t);
}

window.setTime = (t) => { renderFrameAt(t); };
window.getDuration = () => DURATION;
window.isReady = () => true;

if (!RENDER_MODE) {
  btnPlay.addEventListener('click', () => {
    isPlaying = !isPlaying;
    btnPlay.textContent = isPlaying ? '⏸ 暫停' : '▶ 播放';
    lastPerf = performance.now();
  });

  scrubber.addEventListener('input', (e) => {
    currentTime = parseFloat(e.target.value);
    renderFrameAt(currentTime);
  });

  btnCamera.addEventListener('click', () => {
    autoCamera = !autoCamera;
    controls.enabled = !autoCamera;
    btnCamera.textContent = autoCamera ? '🎥 電影運鏡' : '🖱 自由視角';
    btnCamera.classList.toggle('active', !autoCamera);
  });

  btnLetterbox.addEventListener('click', () => {
    document.body.classList.toggle('no-letterbox');
    btnLetterbox.classList.toggle('active');
  });

  let mediaRecorder = null;
  let recordedChunks = [];
  btnRecord.addEventListener('click', () => {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
      return;
    }
    const stream = renderer.domElement.captureStream(60);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    mediaRecorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 14_000_000 });
    recordedChunks = [];
    mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.push(e.data); };
    mediaRecorder.onstop = () => {
      const blob = new Blob(recordedChunks, { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'EventHorizon_MirrorDimension_ThreeJS.webm';
      a.click();
      URL.revokeObjectURL(url);
      btnRecord.textContent = '⏺ 錄製 WebM';
      btnRecord.classList.remove('active');
    };
    currentTime = 0;
    isPlaying = true;
    autoCamera = true;
    controls.enabled = false;
    btnPlay.textContent = '⏸ 暫停';
    mediaRecorder.start();
    btnRecord.textContent = '⏹ 錄製中 (18s)...';
    btnRecord.classList.add('active');
    setTimeout(() => {
      if (mediaRecorder && mediaRecorder.state === 'recording') mediaRecorder.stop();
    }, DURATION * 1000 + 150);
  });

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
  });

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min((now - lastPerf) / 1000, 0.1);
    lastPerf = now;
    if (isPlaying) {
      currentTime = (currentTime + dt) % DURATION;
    }
    renderFrameAt(currentTime);
  }
  requestAnimationFrame(animate);
} else {
  renderFrameAt(0.0);
}
