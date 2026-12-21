import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// ============================================================================
// CONFIGURATION & DETERMINISTIC UTILITIES
// ============================================================================
const DURATION = 18.0;
const params = new URLSearchParams(window.location.search);
const RENDER_MODE = params.get('render') === '1';
if (RENDER_MODE) {
  document.body.classList.add('render-mode');
}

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
function easeOutBack(t) {
  t = clamp01(t);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

// ============================================================================
// RENDERER, SCENE & CAMERA
// ============================================================================
const container = document.getElementById('canvas-container');
const width = RENDER_MODE ? 1920 : window.innerWidth;
const height = RENDER_MODE ? 1080 : window.innerHeight;
const RENDER_SCALE = RENDER_MODE ? 0.72 : Math.min(window.devicePixelRatio, 2);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setSize(width, height, false);
renderer.setPixelRatio(RENDER_SCALE);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xe6a89c, 0.0022);

const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 550);
camera.position.set(16, 4.2, 20);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 4.5, 0);
controls.enabled = false;

// ============================================================================
// 1. MAKOTO SHINKAI GOLDEN-HOUR ANIME SKY DOME (Custom GLSL Shader)
// ============================================================================
const SUN_DIR = new THREE.Vector3(-0.58, 0.23, -0.78).normalize();

const skyUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: SUN_DIR.clone() },
};

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: skyUniforms,
  vertexShader: `
    varying vec3 vWorldDir;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldDir = normalize(wp.xyz);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    precision highp float;
    varying vec3 vWorldDir;
    uniform float uTime;
    uniform vec3 uSunDir;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }
    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = p * 2.04 + vec2(11.3, 4.7);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec3 dir = normalize(vWorldDir);
      float y = dir.y;

      // Iconic Makoto Shinkai twilight-to-golden-hour gradient
      vec3 cZenith   = vec3(0.11, 0.21, 0.48); // Deep anime cobalt blue
      vec3 cMidSky   = vec3(0.32, 0.43, 0.72); // Dreamy periwinkle
      vec3 cRose     = vec3(0.92, 0.56, 0.62); // Sakura twilight rose
      vec3 cHorizon  = vec3(1.00, 0.78, 0.56); // Warm apricot gold
      vec3 cBelow    = vec3(0.76, 0.54, 0.62); // Cloud-sea rose haze

      vec3 col = mix(cHorizon, cRose, smoothstep(0.0, 0.17, y));
      col = mix(col, cMidSky, smoothstep(0.15, 0.44, y));
      col = mix(col, cZenith, smoothstep(0.42, 0.86, y));
      col = mix(cBelow, col, smoothstep(-0.22, 0.04, y));

      // Painted high-altitude cirrus cloud wisps
      if (y > -0.05) {
        vec2 uv = dir.xz / (max(y, 0.08) + 0.18);
        float wisp = fbm(uv * 1.45 + vec2(uTime * 0.018, -uTime * 0.01));
        float wispMask = smoothstep(0.44, 0.80, wisp) * smoothstep(-0.02, 0.20, y) * (1.0 - smoothstep(0.55, 0.92, y));
        vec3 wispCol = mix(vec3(1.0, 0.84, 0.76), vec3(1.0, 0.95, 0.86), pow(max(dot(dir, uSunDir), 0.0), 2.0));
        col = mix(col, wispCol, wispMask * 0.42);
      }

      // Luminous anime sun disk & golden atmospheric scattering (balanced apricot-gold, zero whiteout!)
      float sunDot = max(dot(dir, uSunDir), 0.0);
      float sunHalo = pow(sunDot, 7.0) * 0.28 + pow(sunDot, 42.0) * 0.36;
      float sunDisk = smoothstep(0.9974, 0.9990, sunDot) * 1.15;
      col += vec3(1.0, 0.72, 0.42) * sunHalo;
      col += vec3(1.0, 0.94, 0.80) * sunDisk;

      // Subtle twilight stars sparkling near the deep blue zenith!
      if (y > 0.25) {
        vec2 suv = floor(dir.xz / (y + 0.2) * 140.0);
        float sh = hash(suv);
        if (sh > 0.992) {
          float tw = 0.6 + 0.4 * sin(uTime * 2.4 + sh * 100.0);
          col += vec3(0.95, 0.97, 1.0) * smoothstep(0.25, 0.65, y) * tw * 0.85;
        }
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
});

const skyDome = new THREE.Mesh(new THREE.SphereGeometry(420, 48, 32), skyMat);
scene.add(skyDome);

// ============================================================================
// LIGHTING RIG (Warm Coral-Gold Key + Lavender/Mint Anime Fill — ZERO Muddy Shadows!)
// ============================================================================
const hemiLight = new THREE.HemisphereLight(0xa6c4ff, 0xf2a28c, 1.25);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffd6a5, 2.35);
sunLight.position.copy(SUN_DIR).multiplyScalar(75);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 15;
sunLight.shadow.camera.far = 160;
const d = 32;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// Dreamy cool-mint rim fill on the shadow side (Monument Valley signature palette!)
const rimLight = new THREE.DirectionalLight(0x8be0dc, 0.95);
rimLight.position.set(42, 18, 36);
scene.add(rimLight);

const warmBounce = new THREE.PointLight(0xffa97a, 32, 65, 1.3);
warmBounce.position.set(-10, -8, 12);
scene.add(warmBounce);

// ============================================================================
// STYLIZED ANIME / MONUMENT VALLEY PALETTE MATERIALS (Soft Matte Pastel + Rim)
// ============================================================================
function createPastelTexture(baseHex, accentHex, seed = 42) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const rng = mulberry32(seed);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, baseHex);
  grad.addColorStop(1, accentHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Delicate architectural plaster / watercolor paper grain
  for (let i = 0; i < 600; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const r = 1 + rng() * 3.5;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(40,30,60,0.035)';
    ctx.fillRect(x, y, r, r);
  }
  // Subtle Monument Valley stone block joints
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  for (let y = 32; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const ivoryMat = new THREE.MeshStandardMaterial({
  map: createPastelTexture('#fff7ec', '#f2e1cf', 11),
  roughness: 0.72,
  metalness: 0.04,
});
const coralMat = new THREE.MeshStandardMaterial({
  map: createPastelTexture('#f6937e', '#df6d66', 22),
  roughness: 0.68,
  metalness: 0.05,
});
const mintStoneMat = new THREE.MeshStandardMaterial({
  map: createPastelTexture('#6ec6bd', '#44989a', 33),
  roughness: 0.62,
  metalness: 0.06,
});
const lavenderMat = new THREE.MeshStandardMaterial({
  map: createPastelTexture('#a99bd4', '#796da8', 44),
  roughness: 0.70,
  metalness: 0.05,
});
const goldAccentMat = new THREE.MeshStandardMaterial({
  color: 0xffd07a,
  roughness: 0.28,
  metalness: 0.78,
  emissive: 0x6b3e0a,
  emissiveIntensity: 0.35,
});
const cliffMat = new THREE.MeshStandardMaterial({
  color: 0x5c6278,
  roughness: 0.88,
  metalness: 0.02,
  flatShading: true,
});
const cliffWarmMat = new THREE.MeshStandardMaterial({
  color: 0x7b6a7a,
  roughness: 0.86,
  metalness: 0.02,
  flatShading: true,
});
const meadowMat = new THREE.MeshStandardMaterial({
  color: 0x53a87b,
  roughness: 0.84,
  metalness: 0.02,
  flatShading: true,
});
const redRoofMat = new THREE.MeshStandardMaterial({
  color: 0xd9564e,
  roughness: 0.64,
  metalness: 0.05,
});
const sailClothMat = new THREE.MeshStandardMaterial({
  color: 0xfff5e4,
  roughness: 0.78,
  side: THREE.DoubleSide,
});
const warmLanternMat = new THREE.MeshBasicMaterial({
  color: new THREE.Color(2.0, 1.55, 0.85),
});
const spiritGlowMat = new THREE.MeshBasicMaterial({
  color: new THREE.Color(1.4, 2.1, 2.2),
});

// ============================================================================
// 2. FLOATING SKY ISLAND (Main Island + 4 Satellite Islets)
// ============================================================================
const islandRoot = new THREE.Group();
scene.add(islandRoot);

function createFloatingIslandMesh(radius, depth, seed) {
  const rng = mulberry32(seed);
  const group = new THREE.Group();

  // Faceted inverted rock cone (Ghibli Laputa / stylized anime cliff silhouette)
  const rockGeo = new THREE.ConeGeometry(radius, depth, 14, 5);
  rockGeo.rotateX(Math.PI);
  const pos = rockGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const topFactor = smoothstep(-depth * 0.5, depth * 0.48, y);
    if (r > 0.1) {
      const ang = Math.atan2(z, x);
      const crag = 1.0 + 0.14 * Math.sin(ang * 3.0 + seed) + 0.09 * Math.cos(ang * 5.0 - y * 0.35) + (rng() - 0.5) * 0.08 * (1.0 - topFactor * 0.5);
      pos.setX(i, x * crag);
      pos.setZ(i, z * crag);
    }
    // Gently undulate top rim
    if (y > depth * 0.42) {
      pos.setY(i, y + Math.sin(x * 0.25 + z * 0.2) * 0.35);
    }
  }
  rockGeo.computeVertexNormals();
  const rock = new THREE.Mesh(rockGeo, seed % 2 === 0 ? cliffMat : cliffWarmMat);
  rock.position.y = -depth * 0.5;
  rock.castShadow = true;
  rock.receiveShadow = true;
  group.add(rock);

  // Lush tiered emerald-green anime meadow cap
  const capGeo = new THREE.CylinderGeometry(radius * 1.03, radius * 0.96, 1.35, 16, 2);
  const cpos = capGeo.attributes.position;
  for (let i = 0; i < cpos.count; i++) {
    const x = cpos.getX(i);
    const y = cpos.getY(i);
    const z = cpos.getZ(i);
    const ang = Math.atan2(z, x);
    const wobble = 1.0 + 0.11 * Math.sin(ang * 3.0 + seed) + 0.06 * Math.cos(ang * 5.0);
    cpos.setX(i, x * wobble);
    cpos.setZ(i, z * wobble);
    if (y > 0) {
      // Gentle rolling meadow hills around the central flat courtyard
      const dist = Math.hypot(x, z);
      const hill = dist > 5.5 ? Math.sin(x * 0.28) * Math.cos(z * 0.28) * 0.55 : 0.0;
      cpos.setY(i, y + hill);
    }
  }
  capGeo.computeVertexNormals();
  const cap = new THREE.Mesh(capGeo, meadowMat);
  cap.position.y = 0.25;
  cap.receiveShadow = true;
  cap.castShadow = true;
  group.add(cap);

  return group;
}

const mainIsland = createFloatingIslandMesh(16.5, 17.5, 102);
islandRoot.add(mainIsland);

// 5 Smaller Satellite Floating Rocks & Mini-Shrines (Classic Ghibli Laputa depth!)
const satellites = [];
const satConfigs = [
  { x: -24, y: 3.5, z: -12, r: 4.6, d: 6.5, seed: 201, hasObelisk: true },
  { x: 25, y: 1.8, z: -9, r: 5.2, d: 7.4, seed: 202, hasObelisk: true },
  { x: -19, y: -3.0, z: 16, r: 3.5, d: 5.2, seed: 203, hasObelisk: false },
  { x: 21, y: 6.5, z: 13, r: 3.8, d: 5.8, seed: 204, hasObelisk: true },
  { x: -6, y: 8.5, z: -27, r: 6.4, d: 9.0, seed: 205, hasObelisk: true },
];
satConfigs.forEach((sc, idx) => {
  const g = createFloatingIslandMesh(sc.r, sc.d, sc.seed);
  g.position.set(sc.x, sc.y, sc.z);
  if (sc.hasObelisk) {
    // Mini Monument Valley pastel arch / spire on each satellite rock
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.6, 1.1), idx % 2 === 0 ? ivoryMat : coralMat);
    pillar.position.y = 2.4;
    pillar.castShadow = true;
    g.add(pillar);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), goldAccentMat);
    tip.position.y = 5.1;
    g.add(tip);
    g.userData.tip = tip;
  }
  islandRoot.add(g);
  satellites.push({ group: g, baseY: sc.y, phase: idx * 1.4 });
});

// ============================================================================
// 3. MONUMENT VALLEY PASTEL SANCTUARY (Kinetic Rising Towers, Arches & Stairs!)
// ============================================================================
const sanctuary = new THREE.Group();
sanctuary.position.y = 0.92;
islandRoot.add(sanctuary);

// Luminous Mint Reflection Pool with Animated Concentric Ripples (Custom Shader)
const waterUniforms = { uTime: { value: 0 }, uSpiritPos: { value: new THREE.Vector3(0, 1, 0) } };
const waterMat = new THREE.ShaderMaterial({
  uniforms: waterUniforms,
  transparent: true,
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vWorldPos;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    precision highp float;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    uniform float uTime;
    uniform vec3 uSpiritPos;

    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      // Monument Valley crystal turquoise-mint base + sunset golden sky shimmer
      vec3 cMint = vec3(0.32, 0.78, 0.78);
      vec3 cDeep = vec3(0.18, 0.56, 0.66);
      vec3 cGold = vec3(1.00, 0.82, 0.62);

      vec3 col = mix(cMint, cDeep, smoothstep(0.1, 0.95, r));
      // Gentle water ripples radiating from center & spirit
      float rip1 = sin(r * 28.0 - uTime * 3.4) * 0.5 + 0.5;
      float dSpirit = length(vWorldPos.xz - uSpiritPos.xz);
      float rip2 = sin(dSpirit * 4.5 - uTime * 5.2) * exp(-dSpirit * 0.25);

      float shimmer = smoothstep(0.72, 0.98, rip1) * 0.28 + max(rip2, 0.0) * 0.55;
      col = mix(col, cGold, shimmer * 0.68);
      // Specular sunset band
      float spec = exp(-pow(p.x + p.y * 0.6 + 0.25, 2.0) * 5.5) * 0.35;
      col += cGold * spec;

      gl_FragColor = vec4(col, 0.92);
    }
  `,
});

// Raised Pastel Octagonal Courtyard Base & Reflection Pool
const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 9.2, 0.85, 8), ivoryMat);
basePlinth.position.y = 0.35;
basePlinth.receiveShadow = true;
basePlinth.castShadow = true;
sanctuary.add(basePlinth);

const poolMesh = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 0.12, 8), waterMat);
poolMesh.position.y = 0.78;
sanctuary.add(poolMesh);

// Helper: Monument Valley Arched Portal Frame
function createArchFrame(w, h, d, mat) {
  const g = new THREE.Group();
  const postW = w * 0.22;
  const left = new THREE.Mesh(new THREE.BoxGeometry(postW, h, d), mat);
  left.position.set(-w * 0.5 + postW * 0.5, h * 0.5, 0);
  left.castShadow = left.receiveShadow = true;
  g.add(left);

  const right = new THREE.Mesh(new THREE.BoxGeometry(postW, h, d), mat);
  right.position.set(w * 0.5 - postW * 0.5, h * 0.5, 0);
  right.castShadow = right.receiveShadow = true;
  g.add(right);

  const top = new THREE.Mesh(new THREE.BoxGeometry(w, postW * 1.15, d), mat);
  top.position.set(0, h + postW * 0.4, 0);
  top.castShadow = top.receiveShadow = true;
  g.add(top);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.24, d + 0.28), coralMat);
  cap.position.set(0, h + postW * 1.1, 0);
  cap.castShadow = true;
  g.add(cap);
  return g;
}

// Helper: Stepped Monument Valley Staircase Block
function createStaircase(steps, widthStair, rise, run, mat) {
  const g = new THREE.Group();
  for (let i = 0; i < steps; i++) {
    const h = (i + 1) * rise;
    const step = new THREE.Mesh(new THREE.BoxGeometry(widthStair, h, run), mat);
    step.position.set(0, h * 0.5, i * run);
    step.castShadow = step.receiveShadow = true;
    g.add(step);
  }
  return g;
}

// 4 Outer Monument Valley Pastel Arched Gateways around the Pool
for (let i = 0; i < 4; i++) {
  const a = (i * Math.PI) / 2 + Math.PI / 4;
  const gate = createArchFrame(3.4, 3.6, 0.9, i % 2 === 0 ? ivoryMat : mintStoneMat);
  gate.position.set(Math.cos(a) * 6.8, 0.72, Math.sin(a) * 6.8);
  gate.rotation.y = -a + Math.PI / 2;
  sanctuary.add(gate);
}

// Kinetic Central Monument Valley Rotatable Sanctuary Tower (3 Articulated Tiers!)
const towerTier1 = new THREE.Group();
const t1Core = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.4, 4.2), ivoryMat);
t1Core.position.y = 2.2;
t1Core.castShadow = t1Core.receiveShadow = true;
towerTier1.add(t1Core);

// Iconic Monument Valley 4-way rotating wheel dial on Tier 1!
const dialHub = new THREE.Group();
dialHub.position.set(0, 2.3, 2.25);
const dialRing = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.14, 12, 24), goldAccentMat);
dialHub.add(dialRing);
for (let k = 0; k < 4; k++) {
  const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.35, 10), coralMat);
  spoke.rotation.z = (k * Math.PI) / 4;
  dialHub.add(spoke);
}
towerTier1.add(dialHub);

// 2 Kinetic Stair Bridges Extending Outward from Tier 1
const stairWingA = new THREE.Group();
stairWingA.position.set(2.1, 0.8, 0);
const stA = createStaircase(8, 1.5, 0.34, 0.48, coralMat);
stA.rotation.y = Math.PI / 2;
stairWingA.add(stA);
towerTier1.add(stairWingA);

const stairWingB = new THREE.Group();
stairWingB.position.set(-2.1, 0.8, 0);
const stB = createStaircase(8, 1.5, 0.34, 0.48, mintStoneMat);
stB.rotation.y = -Math.PI / 2;
stairWingB.add(stB);
towerTier1.add(stairWingB);
sanctuary.add(towerTier1);

// Tier 2: Pastel Coral & Lavender Pavilion (Rises & Rotates 90° during Act II!)
const towerTier2 = new THREE.Group();
towerTier2.position.y = 4.4;
const t2Base = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.65, 3.5), coralMat);
t2Base.castShadow = t2Base.receiveShadow = true;
towerTier2.add(t2Base);

for (let i = 0; i < 4; i++) {
  const a = (i * Math.PI) / 2;
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.3, 12), ivoryMat);
  col.position.set(Math.cos(a + Math.PI / 4) * 1.45, 1.9, Math.sin(a + Math.PI / 4) * 1.45);
  col.castShadow = true;
  towerTier2.add(col);
}
const t2Core = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.2, 2.1), lavenderMat);
t2Core.position.y = 1.9;
t2Core.castShadow = true;
towerTier2.add(t2Core);

// Glowing Sanctuary Lantern Windows inside Tier 2
const t2Glow = new THREE.Mesh(new THREE.BoxGeometry(2.22, 1.4, 0.65), warmLanternMat);
t2Glow.position.y = 2.0;
towerTier2.add(t2Glow);
const t2Glow2 = t2Glow.clone();
t2Glow2.rotation.y = Math.PI / 2;
towerTier2.add(t2Glow2);

// Cantilevered Floating Escher Bridge on Tier 2
const escherBridge = new THREE.Group();
const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.38, 1.45), ivoryMat);
bridgeDeck.position.set(3.4, 3.55, 0);
bridgeDeck.castShadow = true;
escherBridge.add(bridgeDeck);
const bridgeArch = createArchFrame(1.75, 2.2, 0.55, coralMat);
bridgeArch.position.set(5.8, 3.74, 0);
bridgeArch.rotation.y = Math.PI / 2;
escherBridge.add(bridgeArch);
towerTier2.add(escherBridge);
sanctuary.add(towerTier2);

// Tier 3: Iconic Pointed Spire + Floating Golden Astrolabe Crown!
const towerTier3 = new THREE.Group();
towerTier3.position.y = 8.1;
const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.1, 0.9, 8), mintStoneMat);
domeBase.castShadow = true;
towerTier3.add(domeBase);

const spire = new THREE.Mesh(new THREE.ConeGeometry(1.65, 4.6, 8), coralMat);
spire.position.y = 2.75;
spire.castShadow = true;
towerTier3.add(spire);

const crownRing1 = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.09, 12, 48), goldAccentMat);
crownRing1.position.y = 4.6;
towerTier3.add(crownRing1);

const crownRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.08, 12, 48), goldAccentMat);
crownRing2.position.y = 4.6;
crownRing2.rotation.x = Math.PI / 3;
towerTier3.add(crownRing2);

const beaconCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), warmLanternMat);
beaconCrystal.position.y = 6.1;
towerTier3.add(beaconCrystal);
sanctuary.add(towerTier3);

// ============================================================================
// 4. GHIBLI RED-AND-CREAM WINDMILL ON THE WESTERN MEADOW RIDGE
// ============================================================================
const windmillGroup = new THREE.Group();
windmillGroup.position.set(-10.8, 0.75, 4.6);
windmillGroup.rotation.y = 0.65;
islandRoot.add(windmillGroup);

const wmTower = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.65, 5.2, 12), ivoryMat);
wmTower.position.y = 2.6;
wmTower.castShadow = wmTower.receiveShadow = true;
windmillGroup.add(wmTower);

const wmRoof = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.9, 12), redRoofMat);
wmRoof.position.y = 6.0;
wmRoof.castShadow = true;
windmillGroup.add(wmRoof);

const wmWindow = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.25), warmLanternMat);
wmWindow.position.set(0, 3.0, 1.25);
windmillGroup.add(wmWindow);

const wmBlades = new THREE.Group();
wmBlades.position.set(0, 4.6, 1.28);
const wmHub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.55, 10), coralMat);
wmHub.rotation.x = Math.PI / 2;
wmBlades.add(wmHub);

for (let i = 0; i < 4; i++) {
  const bHolder = new THREE.Group();
  bHolder.rotation.z = (i * Math.PI) / 2;
  const spar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.7, 0.12), coralMat);
  spar.position.y = 1.85;
  bHolder.add(spar);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.85), sailClothMat);
  sail.position.set(0.48, 2.15, 0.04);
  sail.rotation.y = 0.14;
  bHolder.add(sail);
  wmBlades.add(bHolder);
}
windmillGroup.add(wmBlades);

// ============================================================================
// 5. STYLIZED GHIBLI TREES (Fluffy Pastel Emerald & Sakura Blossom Canopies)
// ============================================================================
const treeRng = mulberry32(555);
const sakuraCanopyMat = new THREE.MeshStandardMaterial({ color: 0xffb3c1, roughness: 0.78, flatShading: true });
const emeraldCanopyMat = new THREE.MeshStandardMaterial({ color: 0x3b8f68, roughness: 0.80, flatShading: true });
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f504a, roughness: 0.88 });

const treeSpots = [
  [-9.5, -6.8, true, 1.25], [-12.2, -2.5, false, 1.05], [-6.8, 10.6, true, 1.15],
  [10.2, 7.6, true, 1.35], [12.4, 1.8, false, 1.1], [9.8, -8.5, true, 1.2],
  [4.5, -11.8, false, 0.95], [-11.5, 9.2, false, 0.9], [13.2, -3.5, true, 1.05],
];
treeSpots.forEach(([tx, tz, isSakura, sc]) => {
  const tg = new THREE.Group();
  tg.position.set(tx, 0.95, tz);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sc, 0.34 * sc, 2.2 * sc, 7), trunkMat);
  trunk.position.y = 1.1 * sc;
  trunk.castShadow = true;
  tg.add(trunk);

  const cMat = isSakura ? sakuraCanopyMat : emeraldCanopyMat;
  const puffOffsets = [[0, 2.7, 0, 1.45], [0.8, 2.25, 0.4, 1.05], [-0.75, 2.3, -0.35, 1.1], [0.1, 3.3, -0.3, 0.95]];
  puffOffsets.forEach(([px, py, pz, pr]) => {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(pr * sc, 1), cMat);
    puff.position.set(px * sc, py * sc, pz * sc);
    puff.rotation.set(treeRng() * 3, treeRng() * 3, treeRng() * 3);
    puff.castShadow = puff.receiveShadow = true;
    tg.add(puff);
  });
  islandRoot.add(tg);
});

// ============================================================================
// 6. 4,500 WIND-SWEPT ANIME GRASS BLADES (InstancedMesh + Wind Wave Shader!)
// ============================================================================
const grassUniforms = { uTime: { value: 0 } };
function createWindGrass() {
  const count = 4500;
  const rng = mulberry32(8080);
  const bladeGeo = new THREE.ConeGeometry(0.11, 1.15, 3);
  bladeGeo.translate(0, 0.55, 0);

  const grassMat = new THREE.ShaderMaterial({
    uniforms: grassUniforms,
    vertexShader: `
      uniform float uTime;
      varying float vHeight;
      varying float vWave;
      void main() {
        vHeight = clamp(position.y / 1.15, 0.0, 1.0);
        vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        // Sweeping Ghibli wind gusts across the meadow!
        float gust = sin(worldBase.x * 0.28 + worldBase.z * 0.18 - uTime * 2.1) * 0.5
                   + sin(worldBase.x * 0.65 - uTime * 3.4) * 0.22;
        vWave = gust * 0.5 + 0.5;
        vec3 p = position;
        float bend = vHeight * vHeight;
        p.x += (0.28 + gust * 0.42) * bend;
        p.z += (0.14 + gust * 0.22) * bend;

        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      precision highp float;
      varying float vHeight;
      varying float vWave;
      void main() {
        vec3 rootCol = vec3(0.16, 0.46, 0.36);
        vec3 midCol  = vec3(0.34, 0.72, 0.48);
        vec3 tipGold = vec3(0.95, 0.86, 0.52); // Warm sunset backlit grass tips!
        vec3 col = mix(rootCol, midCol, smoothstep(0.0, 0.65, vHeight));
        col = mix(col, tipGold, smoothstep(0.55, 1.0, vHeight) * (0.45 + 0.55 * vWave));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(bladeGeo, grassMat, count);
  const dummy = new THREE.Object3D();
  let placed = 0;
  while (placed < count) {
    const a = rng() * Math.PI * 2;
    const rad = 8.4 + Math.sqrt(rng()) * 7.6; // Meadow ring around central courtyard
    const gx = Math.cos(a) * rad;
    const gz = Math.sin(a) * rad;
    // Skip windmill footprint & waterfall notch
    if (Math.hypot(gx + 10.8, gz - 4.6) < 2.6) continue;
    if (gx > 8.5 && Math.abs(gz - 8.5) < 3.0) continue;

    const hill = Math.sin(gx * 0.28) * Math.cos(gz * 0.28) * 0.45;
    dummy.position.set(gx, 0.85 + hill, gz);
    dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
    const s = 0.75 + rng() * 0.95;
    dummy.scale.set(s, s * (0.8 + rng() * 0.7), s);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}
islandRoot.add(createWindGrass());

// ============================================================================
// 7. LUMINOUS CASCADING SKY WATERFALL (Plunging into the Cloud Sea!)
// ============================================================================
const waterfallUniforms = { uTime: { value: 0 } };
const waterfallMat = new THREE.ShaderMaterial({
  uniforms: waterfallUniforms,
  transparent: true,
  side: THREE.DoubleSide,
  depthWrite: false,
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    precision highp float;
    varying vec2 vUv;
    uniform float uTime;
    void main() {
      float flow = fract(vUv.y * 4.5 + uTime * 0.95);
      float streak1 = sin(vUv.x * 22.0 + sin(vUv.y * 10.0 + uTime * 3.0)) * 0.5 + 0.5;
      float foam = smoothstep(0.35, 0.95, streak1) * (0.55 + 0.45 * sin(flow * 6.28318));
      vec3 cWater = vec3(0.52, 0.92, 0.95);
      vec3 cFoam  = vec3(1.00, 0.95, 0.88);
      vec3 col = mix(cWater, cFoam, foam * 0.72);
      float edgeFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
      float bottomFade = smoothstep(0.0, 0.28, vUv.y);
      gl_FragColor = vec4(col * 1.15, edgeFade * bottomFade * 0.85);
    }
  `,
});

const waterfallRibbon = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 26, 8, 24), waterfallMat);
waterfallRibbon.position.set(10.6, -12.2, 10.2);
waterfallRibbon.rotation.y = Math.PI * 0.25;
islandRoot.add(waterfallRibbon);

// ============================================================================
// 8. VAST SEA OF PAINTERLY SUNSET CLOUDS (Smooth Multi-Puff Cumulus Clusters!)
// ============================================================================
const CLOUD_CLUSTERS = 75;
const PUFFS_PER_CLUSTER = 5;
const CLOUD_COUNT = CLOUD_CLUSTERS * PUFFS_PER_CLUSTER;
const cloudGeo = new THREE.SphereGeometry(1, 16, 12);
const cloudMat = new THREE.MeshStandardMaterial({
  color: 0xffece2,
  emissive: 0xa45e6a,
  emissiveIntensity: 0.34,
  roughness: 0.96,
  metalness: 0.0,
  flatShading: false,
});
const cloudMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, CLOUD_COUNT);
scene.add(cloudMesh);

const cloudRng = mulberry32(3030);
const cloudData = [];
for (let c = 0; c < CLOUD_CLUSTERS; c++) {
  const isHorizonBank = c < 22; // Soft Makoto Shinkai cumulus banks on the far horizon (never floating eggs!)
  const ang = cloudRng() * Math.PI * 2;
  const dist = isHorizonBank ? 125 + cloudRng() * 95 : 18 + cloudRng() * 115;
  const baseX = Math.cos(ang) * dist;
  const baseY = isHorizonBank ? -14 + cloudRng() * 8 : -23 - cloudRng() * 11;
  const baseZ = Math.sin(ang) * dist;
  const drift = 0.38 + cloudRng() * 0.65;

  for (let p = 0; p < PUFFS_PER_CLUSTER; p++) {
    const ox = (p - 2) * (isHorizonBank ? 9.5 : 6.0) + (cloudRng() - 0.5) * 4.5;
    const oy = (p === 2 ? 2.4 : (p === 1 || p === 3 ? 1.1 : 0.0)) * (isHorizonBank ? 1.45 : 0.75);
    const oz = (cloudRng() - 0.5) * (isHorizonBank ? 10.0 : 8.0);
    const scaleBase = isHorizonBank ? 11 + cloudRng() * 8 : 7.5 + cloudRng() * 7.5;
    cloudData.push({
      x: baseX + ox,
      y: baseY + oy,
      z: baseZ + oz,
      sx: scaleBase * (1.25 + cloudRng() * 0.45),
      sy: scaleBase * (p === 2 ? 0.52 : 0.36), // Graceful flat-bottomed anime cloud proportions!
      sz: scaleBase * (1.1 + cloudRng() * 0.4),
      drift,
      rotY: cloudRng() * Math.PI * 2,
    });
  }
}

// ============================================================================
// 9. GEOMETRIC LIGHT SPIRIT (Monument Valley Companion Gliding Up the Sanctuary!)
// ============================================================================
const spiritGroup = new THREE.Group();
const spiritCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), spiritGlowMat);
spiritGroup.add(spiritCore);
const spiritHalo = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.045, 10, 32), warmLanternMat);
spiritGroup.add(spiritHalo);
const spiritLight = new THREE.PointLight(0x8ff7f0, 18, 18, 1.5);
spiritGroup.add(spiritLight);
islandRoot.add(spiritGroup);

// ============================================================================
// 10. SAKURA PETALS & GOLDEN EVENING FIREFLIES (2,200 Animated Particles)
// ============================================================================
function createAnimeParticles() {
  const count = 880;
  const rng = mulberry32(9999);
  const pos = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);

  const cSakura = new THREE.Color(1.0, 0.72, 0.82);
  const cGold = new THREE.Color(1.0, 0.86, 0.46);
  const cMint = new THREE.Color(0.62, 1.0, 0.92);

  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const r = 4 + rng() * 38;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = -6 + rng() * 28;
    pos[i * 3 + 2] = Math.sin(a) * r;

    const p = rng();
    const c = p < 0.50 ? cSakura : p < 0.85 ? cGold : cMint;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    sizes[i] = 1.0 + Math.pow(rng(), 2.2) * 2.4;
    seeds[i] = rng() * 100.0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const mat = new THREE.ShaderMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      attribute float aSize;
      attribute float aSeed;
      varying vec3 vColor;
      varying float vSparkle;
      uniform float uTime;
      void main() {
        vColor = color;
        vec3 p = position;
        // Graceful breeze carrying sakura petals & fireflies upward across the island
        p.x = mod(p.x + uTime * (1.35 + 0.35 * sin(aSeed)) + 45.0, 90.0) - 45.0;
        p.y += sin(uTime * 0.9 + aSeed) * 1.4 + uTime * 0.18;
        p.z += cos(uTime * 0.7 + aSeed * 1.3) * 1.2;
        vSparkle = 0.68 + 0.32 * sin(uTime * 3.2 + aSeed * 4.0);

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * (155.0 / max(-mvPosition.z, 1.0));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vSparkle;
      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float glow = exp(-d * d * 18.0);
        gl_FragColor = vec4(vColor * glow * 1.25 * vSparkle, glow * 0.92);
      }
    `,
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return { pts, mat };
}

const animeParticles = createAnimeParticles();
scene.add(animeParticles.pts);

// ============================================================================
// 11. POST-PROCESSING: SILKY MAKOTO SHINKAI BLOOM & GOLDEN-HOUR CINEMA PASS
// ============================================================================
const composer = new EffectComposer(renderer);
composer.setPixelRatio(RENDER_SCALE);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.round(width * 0.5), Math.round(height * 0.5)),
  0.26, // Silky anime sun-halation with rich pastel saturation
  0.48,
  0.90
);
composer.addPass(bloomPass);

const AnimeCinemaShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uFade: { value: 1.0 },
    uWarmth: { value: 1.0 },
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
    uniform float uFade;
    uniform float uWarmth;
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

      // Ultra-clean Makoto Shinkai warm golden-hour color grade
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      col *= 1.06;
      col = acesFilm(col);

      // Gentle pastel highlight bloom warmth & luminous shadow lift (keeps shadows dreamy lavender, never muddy black!)
      col = mix(col, col * vec3(1.04, 0.99, 0.97) + vec3(0.015, 0.012, 0.028), 0.35 * uWarmth);

      // Soft warm corner vignette
      float vig = smoothstep(1.05, 0.40, dist);
      col *= mix(0.80, 1.0, vig);

      // Delicate anime cel film texture
      float grain = (rand(vUv * 1000.0 + vec2(fract(uTime * 11.3), fract(uTime * 19.7))) - 0.5) * 0.012;
      col += grain;
      col *= uFade;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

const cinemaPass = new ShaderPass(AnimeCinemaShader);
composer.addPass(cinemaPass);

// ============================================================================
// 12. DETERMINISTIC 4-ACT ANIME CHOREOGRAPHY (0s -> 18s)
// ============================================================================
const dummyCloud = new THREE.Object3D();
const openingSubEl = document.getElementById('opening-subtitle');
const titleCardEl = document.getElementById('title-card');

let autoCamera = true;

function updateCameraChoreography(t) {
  // Act I   (0.0 - 4.5s): Intimate Ghibli meadow glide past swaying grass & windmill toward pastel sanctuary
  // Act II  (4.5 - 10.0s): Monument Valley kinetic showcase — smooth orbit around the rising, rotating sanctuary tower!
  // Act III (10.0 - 15.0s): Epic Ghibli/Shinkai crane-out & high-angle sweep revealing the entire floating island, waterfall & sunset cloud sea!
  // Act IV  (15.0 - 18.0s): Poetic wide establishing silhouette with golden sun behind spire + SKYWARD MONUMENT title card

  const p1 = smootherstep(0.0, 4.5, t);
  const p2 = smootherstep(4.5, 10.0, t);
  const p3 = smootherstep(10.0, 15.0, t);
  const p4 = smootherstep(15.0, 18.0, t);

  // Smooth orbital polar coordinates around the floating island:
  // Ends on the SE/East hero side looking slightly UPWARD across the inverted cliff, luminous waterfall & spire against the golden sunset sky!
  const angle = 0.72 - p1 * 0.42 - p2 * 1.10 + p3 * 0.95 + p4 * 0.25;
  const radius = 19.5 - p1 * 2.2 + p2 * 3.5 + p3 * 22.0 + p4 * 5.0;
  const heightY = 3.2 + p1 * 3.4 + p2 * 3.8 - p3 * 4.2 - p4 * 0.8;

  camera.position.set(
    Math.sin(angle) * radius,
    heightY + Math.sin(t * 0.85) * 0.22,
    Math.cos(angle) * radius
  );

  // Look target smoothly frames courtyard -> rising Tier 2 pavilion -> full Laputa floating island + spire + waterfall!
  const lookY = 2.8 + p1 * 2.4 + p2 * 2.6 - p3 * 5.2 - p4 * 0.8;
  const lookX = -p1 * 1.0 + p2 * 0.8;
  camera.lookAt(lookX, lookY, 0);

  // Gentle anime FOV breath: 45° intimate -> 40° architectural focus -> 48° epic floating island vista
  const targetFov = 45.0 - 5.0 * Math.sin(smoothstep(3.5, 10.5, t) * Math.PI) + 3.5 * p3;
  if (Math.abs(camera.fov - targetFov) > 0.001) {
    camera.fov = targetFov;
    camera.updateProjectionMatrix();
  }
}

function updateScene(t) {
  skyUniforms.uTime.value = t;
  grassUniforms.uTime.value = t;
  waterUniforms.uTime.value = t;
  waterfallUniforms.uTime.value = t;
  animeParticles.mat.uniforms.uTime.value = t;

  // Gentle floating bob of the entire sky island
  islandRoot.position.y = Math.sin(t * 0.62) * 0.38;

  // Satellite floating islets bob independently & spin golden crystals
  satellites.forEach((s) => {
    s.group.position.y = s.baseY + Math.sin(t * 0.75 + s.phase) * 0.65;
    if (s.group.userData.tip) {
      s.group.userData.tip.rotation.y = t * 1.2 + s.phase;
    }
  });

  // Ghibli windmill steady warm breeze spin
  wmBlades.rotation.z = -t * 1.05;

  // Monument Valley Kinetic Sanctuary Animation (Act II Transformation!)
  const mechPhase1 = easeOutBack(clamp01((t - 3.6) / 2.6));
  const mechPhase2 = smootherstep(5.4, 9.2, t);
  const mechPhase3 = easeOutBack(clamp01((t - 8.2) / 2.8));

  // Dial wheel turns first, unlocking the tower!
  dialHub.rotation.z = -smootherstep(2.8, 6.4, t) * Math.PI * 1.5;

  // Tier 1 staircase wings smoothly fold up into place
  stairWingA.rotation.z = (1.0 - mechPhase1) * -0.45;
  stairWingB.rotation.z = (1.0 - mechPhase1) * 0.45;

  // Tier 2 rises majestically and rotates 90° like a classic Monument Valley puzzle!
  towerTier2.position.y = 3.8 + mechPhase2 * 1.45;
  towerTier2.rotation.y = mechPhase2 * (Math.PI * 0.5);

  // Tier 3 spire rises & unfolds astrolabe rings!
  towerTier3.position.y = 7.4 + mechPhase2 * 1.65 + mechPhase3 * 0.95;
  crownRing1.rotation.y = t * 0.65;
  crownRing1.rotation.x = 0.25 + Math.sin(t * 0.7) * 0.22;
  crownRing2.rotation.z = -t * 0.85;
  crownRing2.rotation.y = t * 0.45;
  beaconCrystal.position.y = 5.9 + Math.sin(t * 2.2) * 0.25;
  beaconCrystal.rotation.y = t * 1.4;

  // Geometric Light Spirit spirals gracefully from the mint pool up the unlocking sanctuary to the golden beacon!
  const spProg = smootherstep(1.2, 13.5, t);
  const spAng = 0.4 + spProg * Math.PI * 3.2 + t * 0.15;
  const spRad = (1.0 - spProg) * 6.0 + 1.45 * Math.sin(spProg * Math.PI) + 0.6;
  const spY = 2.0 + spProg * 14.8 + Math.sin(t * 3.0) * 0.28;
  spiritGroup.position.set(Math.cos(spAng) * spRad, spY, Math.sin(spAng) * spRad);
  spiritCore.rotation.y = t * 2.4;
  spiritCore.rotation.x = t * 1.5;
  spiritHalo.rotation.x = t * 1.8;
  spiritHalo.rotation.y = -t * 1.2;
  waterUniforms.uSpiritPos.value.copy(spiritGroup.position);

  // Drift the painterly cloud sea slowly beneath the floating island
  for (let i = 0; i < CLOUD_COUNT; i++) {
    const c = cloudData[i];
    const cx = ((c.x + t * c.drift + 180) % 360) - 180;
    dummyCloud.position.set(cx, c.y + Math.sin(t * 0.35 + i) * 0.45, c.z);
    dummyCloud.rotation.set(0, c.rotY, 0);
    dummyCloud.scale.set(c.sx, c.sy, c.sz);
    dummyCloud.updateMatrix();
    cloudMesh.setMatrixAt(i, dummyCloud.matrix);
  }
  cloudMesh.instanceMatrix.needsUpdate = true;

  if (autoCamera) {
    updateCameraChoreography(t);
  } else {
    controls.update();
  }

  // Post-processing & Title Overlays
  cinemaPass.uniforms.uTime.value = t;
  const fadeIn = smoothstep(0.0, 0.9, t);
  const fadeOut = 1.0 - smoothstep(17.1, 17.98, t);
  cinemaPass.uniforms.uFade.value = fadeIn * fadeOut;

  const openAlpha = smoothstep(0.7, 1.6, t) * (1.0 - smoothstep(3.6, 4.4, t));
  openingSubEl.style.opacity = openAlpha.toFixed(4);

  const titleAlpha = smoothstep(14.0, 15.2, t) * (1.0 - smoothstep(17.15, 17.95, t));
  const titleY = 12 * (1.0 - smoothstep(14.0, 15.4, t));
  titleCardEl.style.opacity = titleAlpha.toFixed(4);
  titleCardEl.style.transform = `translateY(${titleY.toFixed(2)}px)`;
}

// ============================================================================
// 13. INTERACTIVE HUD & DETERMINISTIC RENDER API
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
  if (t < 4.5) actBadge.textContent = 'ACT I · 暮光草原';
  else if (t < 10.0) actBadge.textContent = 'ACT II · 聖殿機關';
  else if (t < 15.0) actBadge.textContent = 'ACT III · 雲海全景';
  else actBadge.textContent = 'ACT IV · 夕陽終幕';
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
    btnCamera.textContent = autoCamera ? '🎥 動畫運鏡' : '🖱 自由視角';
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
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    mediaRecorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 14_000_000 });
    recordedChunks = [];
    mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.push(e.data); };
    mediaRecorder.onstop = () => {
      const blob = new Blob(recordedChunks, { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'SkywardMonument_Anime3D.webm';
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
