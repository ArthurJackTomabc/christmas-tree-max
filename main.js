import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GestureController } from './gesture.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);

const ui = {
  scene: $('scene'),
  intro: $('intro'),
  introGesture: $('intro-gesture'),
  introDemo: $('intro-demo'),
  modelStatus: $('model-status'),
  topGesture: $('top-gesture'),
  topPhoto: $('top-photo'),
  topFullscreen: $('top-fullscreen'),
  topClean: $('top-clean'),
  modeBadge: $('mode-badge'),
  hud: $('hud'),
  hudMode: $('hud-mode'),
  hudBar: $('hud-bar'),
  hudTip: $('hud-tip'),
  hudVideo: $('hud-video'),
  hudOverlay: $('hud-overlay'),
  photoPanel: $('photo-panel'),
  photoClose: $('photo-close'),
  photoInput: $('photo-input'),
  dropzone: $('dropzone'),
  photoList: $('photo-list'),
  photoCount: $('photo-count'),
  photoClear: $('photo-clear'),
  giftViewer: $('gift-viewer'),
  giftViewerBackdrop: $('gift-viewer-backdrop'),
  giftViewerClose: $('gift-viewer-close'),
  giftViewerImg: $('gift-viewer-img'),
  giftViewerCaption: $('gift-viewer-caption'),
  giftViewerPrev: $('gift-viewer-prev'),
  giftViewerNext: $('gift-viewer-next'),
  blessingText: $('blessing-text'),
  postcardBlessing: $('postcard-blessing'),
  toast: $('toast'),
  cleanExit: $('clean-exit'),
  loader: $('loader'),
  loaderBar: $('loader-bar'),
  loaderText: $('loader-text'),
  musicPlayer: $('music-player'),
  musicToggle: $('music-toggle'),
  musicPanel: $('music-panel'),
  musicTitle: $('music-title'),
  musicPlay: $('music-play'),
  musicPrev: $('music-prev'),
  musicNext: $('music-next'),
  musicVolume: $('music-volume'),
  musicAudio: $('music-audio'),
};

const state = {
  started: false,
  spread: 0,
  spreadTarget: 0,
  scale: 1,
  scaleTarget: 1,
  autoRotate: true,
  spinBoost: 0,
  glow: 0,
  clean: false,
};

/* ---------------- 设备与性能档位 ---------------- */
const IS_MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  || (navigator.maxTouchPoints > 1 && window.innerWidth < 1024);
const LOW_END = IS_MOBILE && ((navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 4);
const PERF = {
  particleCount: LOW_END ? 8000 : IS_MOBILE ? 14000 : 28000,
  starCount: LOW_END ? 500 : IS_MOBILE ? 900 : 1600,
  ringBase: LOW_END ? 260 : IS_MOBILE ? 500 : 900,
  ringStep: LOW_END ? 80 : IS_MOBILE ? 140 : 250,
  dpr: LOW_END ? 1 : IS_MOBILE ? 1.5 : 2,
  antialias: !IS_MOBILE,
};

/* ---------------- 基础场景 ---------------- */
const renderer = new THREE.WebGLRenderer({
  canvas: ui.scene,
  antialias: PERF.antialias,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PERF.dpr));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04100e);
scene.fog = new THREE.FogExp2(0x04100e, 0.011);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 300);
camera.position.set(0, 1.4, 23);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 11;
controls.maxDistance = 38;
controls.maxPolarAngle = Math.PI * 0.9;
controls.target.set(0, 0.2, 0);

scene.add(new THREE.AmbientLight(0x9fb8c8, 0.55));
const keyLight = new THREE.PointLight(0xffd6a0, 45, 60);
keyLight.position.set(7, 9, 12);
scene.add(keyLight);
const fillLight = new THREE.PointLight(0x63c8ff, 28, 60);
fillLight.position.set(-9, 2, 8);
scene.add(fillLight);

const treeGroup = new THREE.Group();
scene.add(treeGroup);

const TREE_H = 9.6;
const TREE_BOTTOM = -4.8;
const TREE_R = 4.5;

const coneRadius = (t) => TREE_R * Math.pow(1 - t, 0.86);

function treePoint(t, angle, jitter = 0) {
  const r = coneRadius(t) + jitter;
  return new THREE.Vector3(Math.cos(angle) * r, TREE_BOTTOM + t * TREE_H, Math.sin(angle) * r);
}

function scatterPoint() {
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(2 * Math.random() - 1);
  const r = rand(5.5, 12);
  return new THREE.Vector3(
    Math.sin(phi) * Math.cos(theta) * r,
    Math.cos(phi) * r * 0.7 + rand(-1, 1),
    Math.sin(phi) * Math.sin(theta) * r,
  );
}

/* ---------------- 粒子树（照搬参考实现） ---------------- */
function radialTexture(inner = "rgba(255,255,255,0.95)", mid = "rgba(180,220,255,0.35)", outer = "rgba(120,180,255,0)") {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.3, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 螺旋丝带 + 层叠圆环 + 内部飘散，生成树形坐标 */
function spiralTreePoint(i, total) {
  const rnd = Math.random();
  const t = Math.pow(Math.random(), 0.72);
  const baseR = coneRadius(t);
  let angle, r;
  if (rnd < 0.68) {
    const strands = 6, turns = 7.5;
    const strand = i % strands;
    angle = t * turns * Math.PI * 2 + strand * (Math.PI * 2 / strands) + rand(-0.14, 0.14);
    r = baseR * (0.9 + 0.22 * Math.random());
  } else if (rnd < 0.9) {
    const layers = 13;
    const layer = Math.floor(t * layers) / (layers - 1);
    const lt = clamp(layer);
    angle = Math.random() * Math.PI * 2;
    r = coneRadius(lt) * (0.94 + 0.1 * Math.random());
    return { x: Math.cos(angle) * r, y: TREE_BOTTOM + lt * TREE_H + rand(-0.08, 0.08), z: Math.sin(angle) * r, t: lt };
  } else {
    angle = Math.random() * Math.PI * 2;
    r = baseR * Math.sqrt(Math.random());
  }
  return { x: Math.cos(angle) * r, y: TREE_BOTTOM + t * TREE_H + rand(-0.06, 0.06), z: Math.sin(angle) * r, t };
}

const PARTICLE_COUNT = PERF.particleCount;

const VERT = `
  attribute vec3 aTree;
  attribute vec3 aScatter;
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uSpread;
  uniform float uTime;
  uniform float uDpr;
  uniform float uFade;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 pos = mix(aTree, aScatter, uSpread);
    float w = uSpread * 0.5;
    pos.x += sin(uTime * 0.7 + aPhase) * w;
    pos.y += cos(uTime * 0.55 + aPhase) * w;
    pos.z += sin(uTime * 0.65 + aPhase * 1.4) * w;
    vColor = aColor;
    vAlpha = (0.55 + 0.45 * sin(uTime * 2.2 + aPhase * 2.0)) * uFade;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * uDpr * (72.0 / max(-mv.z, 0.1)) * (1.0 - 0.25 * uSpread);
    gl_Position = projectionMatrix * mv;
  }
`;
const FRAG = `
  precision mediump float;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = smoothstep(0.17, 0.0, d);
    float halo = pow(smoothstep(0.5, 0.0, d), 1.35);
    float glow = core * 0.85 + halo * 0.6;
    vec3 lit = mix(vColor, vec3(1.0), core * 0.35);
    gl_FragColor = vec4(lit, glow * clamp(vAlpha, 0.0, 1.0));
  }
`;

function treeColor(t) {
  const deep = new THREE.Color(0x3d8fd6);
  const cold = new THREE.Color(0x8fd8ff);
  const white = new THREE.Color(0xf6faff);
  const warm = new THREE.Color(0xffc4e0);
  const gold = new THREE.Color(0xffe0c0);
  const c = new THREE.Color();
  if (t < 0.28) c.copy(deep).lerp(cold, smoothstep(0, 0.28, t));
  else if (t < 0.55) c.copy(cold).lerp(white, smoothstep(0.28, 0.55, t));
  else if (t < 0.82) c.copy(white).lerp(warm, smoothstep(0.55, 0.82, t));
  else c.copy(warm).lerp(gold, smoothstep(0.82, 1, t));
  c.offsetHSL(rand(-0.012, 0.012), rand(-0.035, 0.035), rand(-0.05, 0.07));
  return c;
}

let treePoints;
const uniforms = {
  uSpread: { value: 0 },
  uTime: { value: 0 },
  uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
  uFade: { value: 1 },
};

function buildTreeParticles() {
  const geo = new THREE.BufferGeometry();
  const tree = new Float32Array(PARTICLE_COUNT * 3);
  const scatter = new Float32Array(PARTICLE_COUNT * 3);
  const colors = new Float32Array(PARTICLE_COUNT * 3);
  const sizes = new Float32Array(PARTICLE_COUNT);
  const phases = new Float32Array(PARTICLE_COUNT);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const tp = spiralTreePoint(i, PARTICLE_COUNT);
    const sc = scatterPoint();
    tree[i * 3] = tp.x; tree[i * 3 + 1] = tp.y; tree[i * 3 + 2] = tp.z;
    scatter[i * 3] = sc.x; scatter[i * 3 + 1] = sc.y; scatter[i * 3 + 2] = sc.z;
    const c = treeColor(tp.t ?? clamp((tp.y - TREE_BOTTOM) / TREE_H));
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    sizes[i] = Math.random() < 0.08 ? rand(2.2, 3.4) : rand(0.7, 1.7);
    phases[i] = rand(0, Math.PI * 2);
  }

  geo.setAttribute("position", new THREE.BufferAttribute(tree, 3));
  geo.setAttribute("aTree", new THREE.BufferAttribute(tree, 3));
  geo.setAttribute("aScatter", new THREE.BufferAttribute(scatter, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  treePoints = new THREE.Points(geo, mat);
  treePoints.frustumCulled = false;
  treeGroup.add(treePoints);
}

function buildTree() {
  buildTreeParticles();
}

function buildStars() {
  const N = PERF.starCount;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const warm = new THREE.Color(0xffd9b8);
  const cool = new THREE.Color(0xbfe0ff);
  const white = new THREE.Color(0xffffff);
  for (let i = 0; i < N; i++) {
    const r = rand(35, 100);
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = Math.sin(ph) * Math.cos(th) * r;
    pos[i * 3 + 1] = Math.cos(ph) * r;
    pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
    const roll = Math.random();
    const base = roll < 0.12 ? warm : roll < 0.3 ? cool : white;
    const w = rand(0.35, 1);
    col[i * 3] = base.r * w;
    col[i * 3 + 1] = base.g * w;
    col[i * 3 + 2] = base.b * w;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({
    size: 0.62, vertexColors: true, transparent: true, opacity: 0.78,
    sizeAttenuation: true, depthWrite: false, blending: THREE.AdditiveBlending,
    map: radialTexture("rgba(255,255,255,1)", "rgba(255,255,255,0.25)", "rgba(255,255,255,0)"),
  })));
}

const rings = [];
function buildGroundRings() {
  const radii = [2.6, 3.4, 4.3, 5.4];
  const glowTex = radialTexture("rgba(255,255,255,0.95)", "rgba(150,210,255,0.35)", "rgba(120,170,255,0)");
  radii.forEach((radius, ri) => {
    const count = PERF.ringBase + ri * PERF.ringStep;
    const pos = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rand(-0.01, 0.01);
      const r = radius + rand(-0.12, 0.12);
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = TREE_BOTTOM - 0.15 + rand(-0.05, 0.05);
      pos[i * 3 + 2] = Math.sin(a) * r;
      sizes[i] = rand(0.7, 1.5);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    const ringColors = [0xbfe6ff, 0xffd9e8, 0x9ed4ff, 0xffc9de];
    const mat = new THREE.PointsMaterial({
      color: ringColors[ri % ringColors.length],
      size: 0.16, map: glowTex, transparent: true, opacity: 0.7,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    const ring = new THREE.Points(geo, mat);
    ring.userData.speed = (ri % 2 === 0 ? 1 : -1) * (0.03 + ri * 0.012);
    treeGroup.add(ring);
    rings.push(ring);
  });
}
function buildRings() { buildGroundRings(); }

let heartGroup;
let heartLight;
let heartGlow;
function buildTopHeart() {
  heartGroup = new THREE.Group();
  const pts = [];
  for (let i = 0; i < 1400; i++) {
    const t = Math.random() * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push(x * 0.028 + rand(-0.02, 0.02), y * 0.028 + rand(-0.02, 0.02), rand(-0.06, 0.06));
  }
  const pos = new Float32Array(pts);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xff9fc4, size: 0.13,
    map: radialTexture("rgba(255,255,255,1)", "rgba(255,160,200,0.4)", "rgba(255,120,180,0)"),
    transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  heartGroup.add(new THREE.Points(geo, mat));
  heartGroup.position.set(0, TREE_BOTTOM + TREE_H + 0.55, 0);

  heartLight = new THREE.PointLight(0xffb0cf, 3.5, 22, 1.8);
  heartGroup.add(heartLight);

  heartGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture("rgba(255,225,240,0.95)", "rgba(255,150,195,0.4)", "rgba(255,120,180,0)"),
    color: 0xffc8de, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85,
  }));
  heartGlow.scale.set(3.6, 3.6, 1);
  heartGroup.add(heartGlow);

  const heartAura = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture("rgba(255,200,225,0.5)", "rgba(255,140,190,0.18)", "rgba(255,120,180,0)"),
    color: 0xffd0e2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5,
  }));
  heartAura.scale.set(6.2, 6.2, 1);
  heartGroup.add(heartAura);

  treeGroup.add(heartGroup);
}
function buildTopper() { buildTopHeart(); }

/* ---------------- 挂饰与礼物 ---------------- */
const ornaments = [];
const gifts = [];
const GIFT_COLORS = [0xa83345, 0x1b6b4c, 0xc79648, 0x2d5f8b, 0x8e3b6b];

function disposeGroup(group) {
  group.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => m.dispose());
    }
  });
}

function clearDecorations() {
  ornaments.forEach((o) => {
    treeGroup.remove(o);
    disposeGroup(o);
  });
  gifts.forEach((g) => {
    treeGroup.remove(g.group);
    disposeGroup(g.group);
  });
  ornaments.length = 0;
  gifts.length = 0;
}

function buildOrnaments() {
  for (let i = 0; i < 38; i++) {
    const t = 0.12 + Math.random() * 0.78;
    const angle = Math.random() * Math.PI * 2;
    const p = treePoint(t, angle, 0.28);
    const color = [0xffd27a, 0xff7d7d, 0x7fd4ff, 0xf0a6ff][i % 4];
    const material = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.4, roughness: 0.25, metalness: 0.15,
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), material);
    ball.position.copy(p);
    ball.userData = { tree: p, scatter: scatterPoint(), phase: Math.random() * Math.PI * 2 };
    treeGroup.add(ball);
    ornaments.push(ball);
  }
}

function buildGifts() {
  clearDecorations();
  buildOrnaments();

  const giftCount = photos.length ? Math.min(8, Math.max(4, photos.length)) : 6;
  for (let i = 0; i < giftCount; i++) {
    const group = new THREE.Group();
    const color = GIFT_COLORS[i % GIFT_COLORS.length];
    const ribbonColor = i % 2 === 0 ? 0xffe0a0 : 0xf6f0dc;

    const boxMaterial = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.18, roughness: 0.35, metalness: 0.12,
    });
    const ribbonMaterial = new THREE.MeshStandardMaterial({
      color: ribbonColor, emissive: ribbonColor, emissiveIntensity: 0.25, roughness: 0.3,
    });

    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), boxMaterial);
    const ribbonA = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.46), ribbonMaterial);
    const ribbonB = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.46, 0.46), ribbonMaterial);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.028, 8, 16), ribbonMaterial);
    bow.position.y = 0.25;
    bow.rotation.x = Math.PI / 2;
    group.add(box, ribbonA, ribbonB, bow);

    const t = 0.18 + (i / giftCount) * 0.6 + Math.random() * 0.04;
    const angle = i * (Math.PI * 2 / giftCount) + 0.45;
    const treePos = treePoint(t, angle, 0.3);
    group.position.copy(treePos);
    group.userData = {
      tree: treePos,
      scatter: scatterPoint(),
      phase: Math.random() * Math.PI * 2,
      photoIndex: photos.length ? i % photos.length : -1,
      baseRot: Math.random() * Math.PI,
    };

    const pickables = [box, ribbonA, ribbonB, bow];
    pickables.forEach((mesh) => { mesh.userData.giftGroup = group; });
    treeGroup.add(group);
    gifts.push({ group, pickables });
  }
}

let giftRebuildTimer = 0;
function scheduleGiftRebuild() {
  clearTimeout(giftRebuildTimer);
  giftRebuildTimer = setTimeout(buildGifts, 140);
}

/* ---------------- 照片 ---------------- */
let photoId = 0;
const photos = [];
const tempVec = new THREE.Vector3();

function makePhotoTexture(src, caption, blessing = '') {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 640;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#f4ecd8';
      ctx.fillRect(0, 0, 512, 640);

      const iw = img.width;
      const ih = img.height;
      const scale = Math.max(448 / iw, 500 / ih);
      const w = iw * scale;
      const h = ih * scale;
      ctx.drawImage(img, 32 + (448 - w) / 2, 32 + (500 - h) / 2, w, h);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#4a4031';
      ctx.font = '22px "PingFang SC", sans-serif';
      ctx.fillText((caption || 'Merry Christmas').slice(0, 16), 256, 572);

      if (blessing) {
        ctx.fillStyle = '#8a5d3b';
        ctx.font = '18px "Songti SC", serif';
        const text = String(blessing).slice(0, 22);
        ctx.fillText(text, 256, 608);
      }

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      resolve(texture);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function addPhoto(src, name, server = false, blessing = '') {
  const texture = await makePhotoTexture(src, name, blessing);
  if (!texture) return;

  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({
    map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 1.33), material);
  const id = ++photoId;
  mesh.userData.photoId = id;
  group.add(mesh);

  const t = 0.16 + Math.random() * 0.68;
  const angle = Math.random() * Math.PI * 2;
  const treePos = treePoint(t, angle, 0.2);
  group.position.copy(treePos);
  group.userData = {
    tree: treePos,
    scatter: scatterPoint(),
    phase: Math.random() * Math.PI * 2,
  };
  treeGroup.add(group);

  photos.push({ id, src, name: name || '回忆', server, blessing, group, mesh });
  renderPhotoList();
  scheduleGiftRebuild();
}

function removePhoto(id) {
  const index = photos.findIndex((p) => p.id === id);
  if (index < 0) return;
  const photo = photos[index];
  if (photo.server && photo.src.startsWith('/photos/')) {
    fetch(`/api/photo?url=${encodeURIComponent(photo.src)}`, { method: 'DELETE' }).catch(() => {});
  }
  treeGroup.remove(photo.group);
  photo.mesh.geometry.dispose();
  photo.mesh.material.map?.dispose();
  photo.mesh.material.dispose();
  photos.splice(index, 1);
  renderPhotoList();
  scheduleGiftRebuild();
}

function clearPhotos() {
  [...photos].forEach((p) => removePhoto(p.id));
}

function renderPhotoList() {
  ui.photoCount.textContent = `${photos.length} 张照片挂在树上`;
  ui.photoList.innerHTML = '';

  if (!photos.length) {
    const empty = document.createElement('div');
    empty.className = 'photo-empty';
    empty.textContent = '还没有照片，选几张挂上去吧 ✦';
    ui.photoList.appendChild(empty);
    return;
  }

  photos.forEach((photo) => {
    const item = document.createElement('div');
    item.className = 'photo-item';
    const img = document.createElement('img');
    img.src = photo.src;
    img.alt = photo.name;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.title = '移除这张';
    remove.addEventListener('click', () => removePhoto(photo.id));
    item.append(img, remove);
    ui.photoList.appendChild(item);
  });
}

async function loadServerPhotos() {
  let items = [];

  // 本地 Node 服务：走目录接口，返回 /photos/... 绝对路径
  try {
    const response = await fetch('./api/photos');
    if (response.ok) items = (await response.json()).photos || [];
  } catch {
    // 静态托管没有该接口
  }

  // GitHub Pages：读取随仓库一起发布的 photos/manifest.json
  if (!items.length) {
    try {
      const response = await fetch('./photos/manifest.json');
      if (response.ok) items = (await response.json()).photos || [];
    } catch {
      // 没有清单时保持空相册
    }
  }

  for (const item of items) {
    if (photos.some((p) => p.src === item.url)) continue;
    const blessing = item.blessing || defaultBlessingFor(item.name);
    await addPhoto(item.url, item.name, item.url.startsWith('/photos/'), blessing);
  }
}

async function loadFiles(files) {
  const images = [...files].filter((file) => file.type.startsWith('image/'));
  if (!images.length) return;
  toast(`正在把 ${images.length} 张照片挂上树…`);

  let savedToDir = 0;
  for (const file of images) {
    try {
      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      if (!response.ok) throw new Error('upload unavailable');
      const data = await response.json();
      await addPhoto(data.url, data.name, true, defaultBlessingFor(data.name));
      savedToDir++;
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        const name = file.name.replace(/\.[^.]+$/, '');
        addPhoto(reader.result, name, false, defaultBlessingFor(name));
      };
      reader.readAsDataURL(file);
    }
  }

  if (savedToDir === images.length) {
    toast(`已写入 photos/ 目录：${images.length} 张`);
  } else if (savedToDir > 0) {
    toast(`${savedToDir} 张已存入目录，其余仅在本地显示`);
  } else {
    toast('当前为静态托管：上传只在本次页面生效，不会写入仓库', 3200);
  }
}

/* ---------------- 提示 ---------------- */
let toastTimer = 0;
function toast(message, duration = 2200) {
  ui.toast.textContent = message;
  ui.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('is-visible'), duration);
}

function begin() {
  if (state.started) return;
  state.started = true;
  document.body.classList.add('started');
}

function setLoader(progress, text) {
  if (ui.loaderBar) ui.loaderBar.style.width = `${clamp(progress, 0, 100)}%`;
  if (ui.loaderText && text) ui.loaderText.textContent = text;
}

function hideLoader() {
  setLoader(100, '星光已就位');
  window.setTimeout(() => ui.loader?.classList.add('is-hidden'), 260);
}

function showModeBadge(text) {
  ui.modeBadge.textContent = text;
  ui.modeBadge.classList.add('is-visible');
}

/* ---------------- 礼物抓取与照片查看 ---------------- */
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let hoveredGift = null;
let viewerIndex = 0;

function setPointerNormalized(x, y) {
  pointer.x = x * 2 - 1;
  pointer.y = -(y * 2 - 1);
}

/** x/y 为 0..1 的归一化屏幕坐标；鼠标与手势捏合点共用 */
function pickAt(x, y) {
  const pickables = [];
  gifts.forEach((g) => g.pickables.forEach((mesh) => {
    mesh.userData.pickKind = 'gift';
    pickables.push(mesh);
  }));
  photos.forEach((p) => {
    p.mesh.userData.pickKind = 'photo';
    pickables.push(p.mesh);
  });
  if (!pickables.length) return null;

  setPointerNormalized(x, y);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(pickables, false)[0];
  if (!hit) return null;
  if (hit.object.userData.pickKind === 'gift') {
    return { kind: 'gift', group: hit.object.userData.giftGroup };
  }
  return { kind: 'photo', id: hit.object.userData.photoId };
}

function pickGift(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  const target = pickAt(
    (event.clientX - rect.left) / rect.width,
    (event.clientY - rect.top) / rect.height,
  );
  return target && target.kind === 'gift' ? target.group : null;
}

function showGiftViewer(index) {
  if (!photos.length) return;
  viewerIndex = (index + photos.length) % photos.length;
  const photo = photos[viewerIndex];
  ui.giftViewerImg.src = photo.src;
  ui.giftViewerImg.alt = photo.name;
  ui.giftViewerCaption.textContent = `${photo.name} · ${viewerIndex + 1}/${photos.length}`;
  ui.blessingText.textContent = photo.blessing || defaultBlessingFor(photo.name);
  ui.giftViewer.classList.add('is-open');

  // 每次打开/切换照片都重新播放祝福语入场动画
  ui.postcardBlessing.classList.remove('is-reveal');
  void ui.postcardBlessing.offsetWidth;
  ui.postcardBlessing.classList.add('is-reveal');
}

function closeGiftViewer() {
  ui.giftViewer.classList.remove('is-open');
}

function stepGiftViewer(delta) {
  showGiftViewer(viewerIndex + delta);
}

function openTarget(target, source) {
  if (!target) return false;
  if (target.kind === 'gift') {
    const index = target.group.userData.photoIndex;
    if (index < 0 || !photos.length) {
      toast('礼物里还没有照片，先上传几张吧');
      return true;
    }
    showGiftViewer(index);
    toast(`${source}礼物 · 打开照片`);
    return true;
  }
  const index = photos.findIndex((p) => p.id === target.id);
  if (index < 0) return false;
  showGiftViewer(index);
  toast(`${source}照片 · 已放大`);
  return true;
}

const BLESSINGS = [
  '愿这一树星光，照亮你所有的愿望。',
  '岁岁常欢愉，年年皆胜意。',
  '把今天的温柔，留给你和喜欢的人。',
  '愿所有美好，都如约而至。',
  '希望你被这个世界温柔以待。',
  'Merry Christmas · 愿你被爱包围。',
  '愿你的每一天，都有小小的欢喜。',
  '愿你所念皆星河，所行皆坦途。',
  '圣诞快乐，愿你被温柔眷顾。',
  '愿星光不负赶路人，时光不负有心人。',
  '愿你眼里有光，心里有暖。',
  '愿这一刻的璀璨，常驻你的回忆。',
];

function defaultBlessingFor(name = '') {
  const match = String(name).match(/(\d+)$/);
  const number = match ? Number(match[1]) : 1;
  const index = Number.isFinite(number) && number > 0 ? number - 1 : 0;
  return BLESSINGS[index % BLESSINGS.length];
}
renderer.domElement.addEventListener('pointermove', (event) => {
  hoveredGift = pickGift(event);
  renderer.domElement.style.cursor = hoveredGift ? 'pointer' : 'grab';
});
renderer.domElement.addEventListener('pointerdown', (event) => {
  if (!state.started) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const target = pickAt(
    (event.clientX - rect.left) / rect.width,
    (event.clientY - rect.top) / rect.height,
  );
  openTarget(target, '点击');
});

ui.giftViewerClose.addEventListener('click', closeGiftViewer);
ui.giftViewerBackdrop.addEventListener('click', closeGiftViewer);
ui.giftViewerPrev.addEventListener('click', () => stepGiftViewer(-1));
ui.giftViewerNext.addEventListener('click', () => stepGiftViewer(1));

/* ---------------- 按钮控制 ---------------- */
function control(action) {
  switch (action) {
    case 'assemble':
      state.spreadTarget = 0;
      toast('握拳效果 · 粒子聚合成树');
      break;
    case 'disperse':
      state.spreadTarget = 1;
      toast('张开效果 · 星光散落夜空');
      break;
    case 'rotate':
      state.autoRotate = !state.autoRotate;
      toast(state.autoRotate ? '自动旋转已开启' : '自动旋转已暂停');
      break;
    case 'zoom-in':
      state.scaleTarget = clamp(state.scaleTarget + 0.15, 0.6, 1.7);
      toast(`放大到 ${state.scaleTarget.toFixed(2)}×`);
      break;
    case 'zoom-out':
      state.scaleTarget = clamp(state.scaleTarget - 0.15, 0.6, 1.7);
      toast(`缩小到 ${state.scaleTarget.toFixed(2)}×`);
      break;
    case 'sparkle':
      state.glow = 1;
      toast('星光爆发 ✦');
      break;
    case 'reset':
      state.spreadTarget = 0;
      state.scaleTarget = 1;
      state.autoRotate = true;
      state.spinBoost = 0;
      state.glow = 0.7;
      controls.reset();
      toast('已恢复初始状态');
      break;
  }
  document.querySelectorAll('.ctrl').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.action === action && action !== 'reset');
  });
}

document.querySelectorAll('.ctrl').forEach((btn) => {
  btn.addEventListener('click', () => control(btn.dataset.action));
});

/* ---------------- 手势 ---------------- */
const gesture = new GestureController({
  video: ui.hudVideo,
  overlay: ui.hudOverlay,
  onStatus: (message) => { ui.modelStatus.textContent = message; },
  onUpdate: (s) => {
    if (!s.present) {
      ui.hudMode.textContent = '待机';
      ui.hudBar.style.width = '0%';
      ui.hudTip.textContent = '把手伸到摄像头前，试试握拳和张开';
      state.spinBoost = 0;
      return;
    }

    const pinchTarget = pickAt(s.pinchX, s.pinchY);
    hoveredGift = pinchTarget && pinchTarget.kind === 'gift' ? pinchTarget.group : null;

    state.spinBoost = clamp((0.5 - s.palmX) * 2.4, -1.8, 1.8);
    if (s.mode === 'fist') state.spreadTarget = 0;
    if (s.mode === 'open') state.spreadTarget = 1;
    if (s.pinchEdge && !openTarget(pinchTarget, '捏合抓取')) {
      state.glow = 1;
      toast('捏合 · 星光爆发 ✦');
    }

    const labels = { fist: '握拳 · 聚合', open: '张开 · 散开', idle: '调整中…' };
    ui.hudMode.textContent = labels[s.mode] || '识别中';
    ui.hudBar.style.width = `${Math.round(s.openness * 100)}%`;
    ui.hudTip.textContent = '左右移动手掌转动树 · 对准礼物/照片捏合抓取';
  },
  onError: (err) => {
    console.warn('手势不可用，已切换到按钮模式：', err?.name, err?.message || err);
    gesture.stop();
    ui.hud.classList.remove('is-active');
    ui.topGesture.textContent = '开启手势';

    const msg = String(err?.message || '');
    const name = String(err?.name || '');
    let userMsg = '摄像头不可用，已切到按钮模式：功能不受影响';
    if (!window.isSecureContext) {
      userMsg = '摄像头需要 HTTPS 或 localhost，当前为非安全访问，已切按钮模式';
      ui.modelStatus.textContent = '非安全上下文 · 请用 HTTPS/localhost';
    } else if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      userMsg = '摄像头权限被拒绝，请在浏览器设置允许后重试';
      ui.modelStatus.textContent = '摄像头权限被拒绝 · 按钮仍可用';
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || /not found|device/i.test(msg)) {
      userMsg = '未检测到可用摄像头，已切按钮模式';
      ui.modelStatus.textContent = '未检测到摄像头 · 按钮仍可用';
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      userMsg = '摄像头被占用或无法读取，关闭其他相机应用后重试';
      ui.modelStatus.textContent = '摄像头被占用 · 按钮仍可用';
    } else {
      ui.modelStatus.textContent = '手势不可用 · 已切换按钮模式';
    }
    state.spinBoost = 0;
    showModeBadge('无摄像头模式 · 按钮可用');
    toast(userMsg, 3600);
  },
});

async function startGesture() {
  ui.topGesture.textContent = '连接中…';
  ui.modelStatus.textContent = '正在准备手势识别…';
  const ok = await gesture.start();
  begin();
  if (!ok) return;

  ui.hud.classList.add('is-active');
  ui.topGesture.textContent = '关闭手势';
  showModeBadge('手势模式 · 按钮始终可用');
  toast('手势已开启：握拳聚合，张开散开，捏合出星光');
}

function toggleGesture() {
  if (gesture.running) {
    gesture.stop();
    ui.hud.classList.remove('is-active');
    ui.topGesture.textContent = '开启手势';
    ui.modelStatus.textContent = '手势已关闭 · 按钮仍可用';
    state.spinBoost = 0;
    showModeBadge('无摄像头模式 · 按钮可用');
    toast('已关闭手势，可继续用按钮控制');
  } else {
    startGesture();
  }
}

ui.introGesture.addEventListener('click', startGesture);
ui.introDemo.addEventListener('click', () => {
  begin();
  showModeBadge('无摄像头模式 · 按钮可用');
  toast('按钮模式已就绪：所有效果都能用');
});
ui.topGesture.addEventListener('click', toggleGesture);

/* ---------------- 相册 / 全屏 / 净屏 ---------------- */
ui.topPhoto.addEventListener('click', () => ui.photoPanel.classList.add('is-open'));
ui.photoClose.addEventListener('click', () => ui.photoPanel.classList.remove('is-open'));
ui.photoClear.addEventListener('click', () => {
  clearPhotos();
  toast('已清空照片，本地服务会同步删除 photos/ 里的文件');
});
ui.photoInput.addEventListener('change', (event) => {
  loadFiles(event.target.files);
  event.target.value = '';
});
['dragenter', 'dragover'].forEach((type) => {
  ui.dropzone.addEventListener(type, (event) => {
    event.preventDefault();
    ui.dropzone.classList.add('is-dragging');
  });
});
['dragleave', 'drop'].forEach((type) => {
  ui.dropzone.addEventListener(type, (event) => {
    event.preventDefault();
    ui.dropzone.classList.remove('is-dragging');
  });
});
ui.dropzone.addEventListener('drop', (event) => loadFiles(event.dataTransfer.files));

ui.topFullscreen.addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch {
    toast('全屏切换失败');
  }
});

function toggleClean(force) {
  state.clean = typeof force === 'boolean' ? force : !state.clean;
  document.body.classList.toggle('clean', state.clean);
}
ui.topClean.addEventListener('click', () => toggleClean());
ui.cleanExit.addEventListener('click', () => toggleClean(false));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (ui.giftViewer.classList.contains('is-open')) closeGiftViewer();
    else if (ui.photoPanel.classList.contains('is-open')) ui.photoPanel.classList.remove('is-open');
    else if (state.clean) toggleClean(false);
  }
  if (event.key.toLowerCase() === 'p') toggleClean();
});

/* ---------------- 音乐（Audius 免费开放 API） ---------------- */
const AUDIO = {
  appName: 'ChristmasTreeMAX',
  endpoint: 'https://api.audius.co/v1/tracks/trending?time=week&genre=Electronic&app_name=ChristmasTreeMAX&limit=12',
  fallbackEndpoint: 'https://api.audius.co/v1/tracks/search?query=christmas%20instrumental&app_name=ChristmasTreeMAX&limit=12',
};
const music = { tracks: [], index: 0, ready: false, loading: false };

function trackTitle(item) {
  const artist = item?.user?.name || item?.user?.handle || 'Audius';
  return `${item?.title || '未知曲目'} · ${artist}`;
}

async function fetchAudiusTracks() {
  const tryFetch = async (url) => {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Audius ${res.status}`);
    const json = await res.json();
    return (json?.data || []).filter((t) => t?.id && t?.is_streamable !== false);
  };
  let tracks = await tryFetch(AUDIO.endpoint);
  if (!tracks.length) tracks = await tryFetch(AUDIO.fallbackEndpoint);
  if (!tracks.length) throw new Error('no tracks');
  music.tracks = tracks;
  music.ready = true;
}

function syncMusicUI() {
  const track = music.tracks[music.index];
  const playing = ui.musicAudio && !ui.musicAudio.paused;
  ui.musicPlayer?.classList.toggle('is-playing', playing);
  if (ui.musicPlay) ui.musicPlay.textContent = playing ? '❚❚' : '▶';
  if (ui.musicTitle) ui.musicTitle.textContent = track ? trackTitle(track) : '点击播放加载圣诞曲目';
}

async function ensureMusicReady() {
  if (music.ready) return true;
  if (music.loading) return false;
  music.loading = true;
  ui.musicTitle.textContent = '正在连接 Audius 免费音乐…';
  try {
    await fetchAudiusTracks();
    syncMusicUI();
    return true;
  } catch (err) {
    console.warn('Audius 加载失败', err);
    ui.musicTitle.textContent = '音乐加载失败，请检查网络后重试';
    toast('音乐加载失败：Audius 接口不可达', 2800);
    return false;
  } finally {
    music.loading = false;
  }
}

async function playMusic(index = music.index) {
  const ok = await ensureMusicReady();
  if (!ok || !music.tracks.length) return;
  music.index = (index + music.tracks.length) % music.tracks.length;
  const track = music.tracks[music.index];
  const stream = `https://api.audius.co/v1/tracks/${encodeURIComponent(track.id)}/stream?app_name=${AUDIO.appName}`;
  if (ui.musicAudio.src !== stream) ui.musicAudio.src = stream;
  ui.musicAudio.volume = clamp(Number(ui.musicVolume.value) / 100, 0, 1);
  try {
    await ui.musicAudio.play();
    syncMusicUI();
  } catch (err) {
    console.warn('音乐播放失败', err);
    ui.musicTitle.textContent = '播放被浏览器拦截，请再点一次播放';
    toast('浏览器拦截了播放，请点击播放按钮', 2600);
    syncMusicUI();
  }
}

function toggleMusic() {
  if (!music.ready) { playMusic(0); return; }
  if (ui.musicAudio.paused) playMusic(music.index);
  else { ui.musicAudio.pause(); syncMusicUI(); }
}

ui.musicToggle?.addEventListener('click', () => {
  ui.musicPlayer.classList.toggle('is-open');
  if (!music.ready && ui.musicPlayer.classList.contains('is-open')) ensureMusicReady();
});
ui.musicPlay?.addEventListener('click', toggleMusic);
ui.musicNext?.addEventListener('click', () => playMusic(music.index + 1));
ui.musicPrev?.addEventListener('click', () => playMusic(music.index - 1));
ui.musicVolume?.addEventListener('input', () => {
  ui.musicAudio.volume = clamp(Number(ui.musicVolume.value) / 100, 0, 1);
});
ui.musicAudio?.addEventListener('ended', () => playMusic(music.index + 1));
ui.musicAudio?.addEventListener('play', syncMusicUI);
ui.musicAudio?.addEventListener('pause', syncMusicUI);
ui.musicAudio?.addEventListener('error', () => {
  if (music.ready) toast('当前曲目加载失败，尝试下一首', 2200);
  if (music.ready) playMusic(music.index + 1);
});

/* ---------------- 主循环 ---------------- */
async function bootstrap() {
  setLoader(8, '正在初始化场景…');
  await new Promise((r) => requestAnimationFrame(r));
  buildStars();
  setLoader(28, '正在生成星空…');
  await new Promise((r) => requestAnimationFrame(r));
  buildTree();
  setLoader(58, '正在编织圣诞树…');
  await new Promise((r) => requestAnimationFrame(r));
  buildRings();
  buildTopper();
  buildGifts();
  animate();
  setLoader(76, '正在挂起礼物…');
  renderPhotoList();
  setLoader(88, '正在读取回忆照片…');
  await loadServerPhotos();
  setLoader(100, '星光已就位');
  hideLoader();
  if (IS_MOBILE) {
    showModeBadge('移动端性能优化已启用 · 按钮可用');
  }
}

bootstrap().catch((err) => {
  console.error('初始化失败', err);
  setLoader(100, '初始化异常，请刷新重试');
});

const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  state.spread += (state.spreadTarget - state.spread) * (1 - Math.exp(-dt * 4.5));
  state.scale += (state.scaleTarget - state.scale) * (1 - Math.exp(-dt * 4));
  treeGroup.scale.setScalar(state.scale);

  if (state.autoRotate || gesture.running) {
    treeGroup.rotation.y += dt * (0.1 + state.spinBoost + state.spread * 0.08);
  }

  uniforms.uSpread.value = state.spread;
  uniforms.uTime.value = elapsed;
  uniforms.uFade.value = 1;
  state.glow += (0 - state.glow) * (1 - Math.exp(-dt * 2.4));

  treeGroup.position.y = Math.sin(elapsed * 0.7) * 0.1;

  const pulse = 0.85 + 0.15 * Math.sin(elapsed * 2.1);
  heartLight.intensity = (2.8 + pulse * 1.2) * (1 + state.glow * 2);
  heartGlow.material.opacity = Math.min(1, 0.6 + pulse * 0.3 + state.glow * 0.2);
  heartGlow.scale.setScalar(3.0 + pulse * 0.5);
  heartGroup.rotation.z = Math.sin(elapsed * 0.5) * 0.06;

  rings.forEach((ring) => {
    ring.rotation.y += dt * ring.userData.speed * (1 + state.spread);
    ring.material.opacity = Math.min(1, 0.35 + state.spread * 0.4 + state.glow * 0.2);
  });

  for (const photo of photos) {
    const { tree, scatter, phase } = photo.group.userData;
    tempVec.lerpVectors(tree, scatter, state.spread);
    tempVec.y += Math.sin(elapsed * 0.9 + phase) * 0.12;
    photo.group.position.copy(tempVec);
    photo.group.lookAt(camera.position);
  }

  for (const ball of ornaments) {
    const { tree, scatter, phase } = ball.userData;
    tempVec.lerpVectors(tree, scatter, state.spread);
    tempVec.y += Math.sin(elapsed * 1.1 + phase) * 0.08;
    ball.position.copy(tempVec);
  }

  for (const gift of gifts) {
    const { tree, scatter, phase, baseRot } = gift.group.userData;
    tempVec.lerpVectors(tree, scatter, state.spread);
    tempVec.y += Math.sin(elapsed * 0.8 + phase) * 0.09;
    gift.group.position.copy(tempVec);
    gift.group.rotation.y = baseRot + elapsed * 0.35;
    gift.group.rotation.z = Math.sin(elapsed * 0.7 + phase) * 0.08;
    const targetScale = gift.group === hoveredGift ? 1.25 : 1;
    gift.group.scale.setScalar(THREE.MathUtils.lerp(gift.group.scale.x, targetScale, 0.15));
  }

  controls.update();
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  uniforms.uDpr.value = Math.min(window.devicePixelRatio || 1, PERF.dpr);
});
