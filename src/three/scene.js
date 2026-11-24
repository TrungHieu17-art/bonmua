/* =====================================================================
 *  TRUNG THU 3D — Đảo hoa anh đào dưới trăng rằm
 *  Three.js module (import * as THREE) + OrbitControls
 *
 *  Cấu trúc file (đọc từ trên xuống):
 *   1. Core        : renderer, camera, controls, lights, helpers
 *   2. Sky         : bầu trời gradient, sao lấp lánh, mặt trăng, mây
 *   3. Island      : thân đảo, mặt đất, cỏ, thảm cánh hoa, hồ, torii, đèn đá...
 *   4. Tree        : cây anh đào (thân thuôn, rễ, tán hạt)
 *   5. Rabbits     : thỏ chân thật + "AI" hành vi (nhảy, gặm cỏ, đứng ngó)
 *   6. Lanterns    : lồng đèn lụa bay + lời chúc
 *   7. Effects     : cánh hoa rơi, đom đóm, thác nước, pháo hoa, trái tim
 *   8. Interaction : raycast, modal (qua callback React), audio, intro
 *   9. Loop        : vòng lặp animate + resize
 *
 *  Toàn bộ code bên dưới chạy bên trong createScene(container, handlers) —
 *  handlers là các callback để báo cho lớp UI React biết khi nào mở/đóng lời
 *  chúc, khi nào intro xong, trạng thái nhạc... thay vì thao tác DOM trực tiếp.
 * ===================================================================== */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

// Ba.js bản mới (>=0.152) bật color management theo mặc định, khiến mọi màu hex
// bị diễn giải lại thành sRGB → toàn bộ bảng màu đã tinh chỉnh bằng mắt cho r128
// (bản không có color management) bị tối/lệch màu đi. Tắt để giữ đúng tông màu gốc.
THREE.ColorManagement.enabled = false;

export function createScene(container, handlers = {}) {
  const noop = () => {};
  const onWishOpen = handlers.onWishOpen || noop;
  const onIntroFlightDone = handlers.onIntroFlightDone || noop;
  const onAudioChange = handlers.onAudioChange || noop;
  const onCompanionOpen = handlers.onCompanionOpen || noop;

const isMobile =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent,
  ) || window.innerWidth < 768;

/** Hằng số bố cục đảo — mọi vật thể đặt trên đảo đều dùng hệ toạ độ local của islandGroup */
const ISLAND = {
  radius: 8.4,
  groundY: 3.9,
  pond: { x: 4.3, z: 3.4, r: 1.55, waterY: 3.9 - 0.12 },
  torii: { x: -3.4, z: 6.4 },
};

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x120a24, 0.0075);

const camera = new THREE.PerspectiveCamera(
  isMobile ? 60 : 45,
  window.innerWidth / window.innerHeight,
  0.1,
  1200,
);

// Nâng góc nhìn so với bản cũ để thấy được mặt đảo đã trang trí
const DEFAULT_CAM_POS = isMobile
  ? new THREE.Vector3(0, 19, 46)
  : new THREE.Vector3(0, 16, 38);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 6.5, 0);
const INTRO_CAM_POS = new THREE.Vector3(-18, 42, 95);

camera.position.copy(INTRO_CAM_POS);

const renderer = new THREE.WebGLRenderer({
  antialias: !isMobile,
  alpha: false,
  powerPreference: "high-performance",
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.setClearColor(0x05030f);
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.maxPolarAngle = Math.PI / 2 + 0.05;
controls.minDistance = 8;
controls.maxDistance = 85;
controls.enablePan = false;
controls.target.copy(DEFAULT_CAM_TARGET);

// ── LIGHTS ──────────────────────────────────────────────────────────
// Ánh trăng: đặt phía sau-trên-trái (khớp vị trí mặt trăng ở góc trên trái) → viền sáng (rim light)
scene.add(new THREE.AmbientLight(0x2a1a45, 0.75));
scene.add(new THREE.HemisphereLight(0x7a6bb0, 0x1c2a1c, 0.4));

const moonLight = new THREE.DirectionalLight(0xdfe4ff, 0.75);
moonLight.position.set(-30, 40, -35);
scene.add(moonLight);

const fillLight = new THREE.DirectionalLight(0xffc9a8, 0.25); // ánh lồng đèn hắt từ phía trước
fillLight.position.set(10, 8, 30);
scene.add(fillLight);

const treeLight = new THREE.PointLight(0xffb6c1, 2.2, 40);
treeLight.position.set(0, 10, 0);
scene.add(treeLight);

const warmLight = new THREE.PointLight(0xffaa33, 1.6, 26);
warmLight.position.set(0, 0, 6);
scene.add(warmLight);

// ── HELPERS ─────────────────────────────────────────────────────────
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Nhiễu mượt tất định theo toạ độ (không dùng Math.random để đỉnh trùng nhau không bị xé mesh) */
const noise3 = (x, y, z) =>
  Math.sin(x * 1.7 + y * 0.9) * Math.cos(z * 1.3 - y * 0.7) * 0.5 +
  Math.sin(x * 3.1 - z * 2.3 + y * 1.9) * 0.25 +
  Math.sin(z * 5.3 + x * 4.1) * 0.125;
/** Hash giả ngẫu nhiên 0..1 tất định */
const hash = (x, y = 0, z = 0) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Góc ngắn nhất từ a → b */
const angleDelta = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

function makeCanvas(w, h = w) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}

/** Texture chấm tròn mềm — dùng chung cho glow, hạt, bóng */
function createRadialTexture(stops, size = 64) {
  const [c, ctx] = makeCanvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

const TEX = {
  softDot: createRadialTexture([
    [0, "rgba(255,255,255,0.9)"],
    [0.4, "rgba(240,182,188,0.6)"],
    [1, "rgba(240,182,188,0)"],
  ], 32),
  glow: createRadialTexture([
    [0, "rgba(255,255,255,1)"],
    [0.25, "rgba(255,255,255,0.45)"],
    [1, "rgba(255,255,255,0)"],
  ]),
  shadow: createRadialTexture([
    [0, "rgba(0,0,0,0.55)"],
    [0.6, "rgba(0,0,0,0.2)"],
    [1, "rgba(0,0,0,0)"],
  ]),
};

/**
 * Material hạt dùng chung (sao, đom đóm): kích thước riêng từng hạt + nhấp nháy theo pha.
 * Viết shader riêng vì PointsMaterial r128 không hỗ trợ alpha/size theo từng hạt.
 */
function createSparkleMaterial({ attenuate = false, twinkleSpeed = 1.5, blending = THREE.AdditiveBlending } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uSpeed: { value: twinkleSpeed },
      uAttenuate: { value: attenuate ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;
      uniform float uTime, uPixelRatio, uSpeed, uAttenuate;
      varying float vAlpha;
      varying vec3 vColor;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = sin(uTime * uSpeed + aPhase);
        vAlpha = 0.35 + 0.65 * (0.5 + 0.5 * tw) ;
        vColor = aColor;
        float s = aSize * uPixelRatio;
        gl_PointSize = mix(s, s * (40.0 / -mv.z), uAttenuate);
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = pow(smoothstep(0.5, 0.0, d), 1.8);
        gl_FragColor = vec4(vColor, a * vAlpha);
      }`,
    transparent: true,
    depthWrite: false,
    blending,
  });
}
const sparkleMaterials = []; // cập nhật uTime mỗi frame

// ─────────────────────────────────────────────────────────────────────
// 2. SKY — dome gradient, sao, mặt trăng, mây
// ─────────────────────────────────────────────────────────────────────

/** Bầu trời: sphere mặt trong, gradient theo độ cao. Luôn đặt tâm ở camera → như ở vô cực */
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(900, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x03020b) },
      uMid: { value: new THREE.Color(0x0a0620) },
      uHorizon: { value: new THREE.Color(0x2a1440) },
      uBottom: { value: new THREE.Color(0x070412) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uMid, uHorizon, uBottom;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.18, h));
        col = mix(col, uTop, smoothstep(0.18, 0.7, h));
        col = mix(col, uBottom, smoothstep(0.0, -0.35, h));
        gl_FragColor = vec4(col, 1.0);
      }`,
  }),
);
skyDome.renderOrder = -10;
skyDome.frustumCulled = false;
scene.add(skyDome);

/** Sao lấp lánh trên vỏ cầu bán kính ~600 (xa hơn mặt trăng → bị trăng che đúng) */
const starField = (() => {
  const count = isMobile ? 700 : 1400;
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const phase = new Float32Array(count);
  const color = new Float32Array(count * 3);
  const palette = [new THREE.Color(0xffffff), new THREE.Color(0xfff1d6), new THREE.Color(0xd6e2ff), new THREE.Color(0xffd6e8)];
  for (let i = 0; i < count; i++) {
    // chỉ nửa trên bầu trời, dày hơn ở gần thiên đỉnh
    const u = Math.random() * TAU;
    const v = Math.pow(Math.random(), 0.8) * 0.95 + 0.02;
    const r = 600;
    const cy = v;
    const sy = Math.sqrt(1 - cy * cy);
    pos.set([Math.cos(u) * sy * r, cy * r, Math.sin(u) * sy * r], i * 3);
    size[i] = Math.random() < 0.06 ? rand(3.2, 4.5) : rand(1.0, 2.4);
    phase[i] = Math.random() * TAU;
    const c = palette[(Math.random() * palette.length) | 0];
    color.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  geo.setAttribute("aColor", new THREE.BufferAttribute(color, 3));
  const mat = createSparkleMaterial({ twinkleSpeed: 1.8 });
  sparkleMaterials.push(mat);
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = -9;
  scene.add(pts);
  return pts;
})();

// ── MẶT TRĂNG ───────────────────────────────────────────────────────
/** Texture equirect: nền ngà, "biển" tối (maria), hố va chạm có viền sáng */
function createMoonTexture() {
  const W = 1024, H = 512;
  const [c, ctx] = makeCanvas(W, H);
  ctx.fillStyle = "#efe3c4";
  ctx.fillRect(0, 0, W, H);

  // hạt sần mịn
  for (let i = 0; i < 9000; i++) {
    const l = 200 + Math.random() * 55;
    ctx.fillStyle = `rgba(${l},${l - 8},${l - 30},${Math.random() * 0.25})`;
    ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }

  // helper vẽ vệt mềm, có wrap theo chiều ngang cho liền mạch
  const blob = (x, y, r, rgba) => {
    [-W, 0, W].forEach((ox) => {
      const g = ctx.createRadialGradient(x + ox, y, 0, x + ox, y, r);
      g.addColorStop(0, rgba);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x + ox, y, r, 0, TAU);
      ctx.fill();
    });
  };

  // Maria — nhiều vệt nhỏ chồng lên nhau, bố cục gần giống mặt trăng thật (mặt hướng camera ở u ≈ 0.25)
  const maria = [
    [0.19, 0.33, 46], [0.23, 0.3, 34], [0.28, 0.36, 30], [0.31, 0.44, 34], [0.27, 0.47, 26],
    [0.15, 0.45, 40], [0.13, 0.55, 30], [0.2, 0.58, 22], [0.33, 0.55, 20], [0.36, 0.38, 22],
    [0.7, 0.4, 40], [0.78, 0.55, 30], [0.55, 0.35, 26],
  ];
  maria.forEach(([u, v, r]) => {
    for (let k = 0; k < 9; k++) {
      blob(u * W + rand(-r, r), v * H + rand(-r, r) * 0.7, r * rand(0.35, 0.8), "rgba(130,118,108,0.13)");
    }
  });

  // Hố va chạm
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * W;
    const y = H * 0.1 + Math.random() * H * 0.8;
    const r = Math.random() < 0.08 ? rand(10, 18) : rand(2, 7);
    blob(x, y, r, "rgba(110,100,90,0.35)");
    ctx.strokeStyle = "rgba(255,250,235,0.35)";
    ctx.lineWidth = Math.max(1, r * 0.18);
    ctx.beginPath();
    ctx.arc(x - r * 0.1, y - r * 0.1, r * 0.8, Math.PI * 0.9, Math.PI * 1.9);
    ctx.stroke();
  }
  // Hố Tycho với các tia sáng
  const tx = 0.24 * W, ty = 0.75 * H;
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * TAU, len = rand(40, 120);
    ctx.strokeStyle = "rgba(255,252,240,0.07)";
    ctx.lineWidth = rand(1, 3);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + Math.cos(a) * len, ty + Math.sin(a) * len * 0.6);
    ctx.stroke();
  }
  blob(tx, ty, 7, "rgba(255,255,245,0.6)");

  // ── Bóng "cây đa – chú Cuội" huyền thoại, đặt ở mặt hướng camera (u≈0.25) ──
  // Vẽ dạng silhouette mờ hoà vào maria để gợi liên tưởng chứ không lấn át bề mặt trăng thật.
  (() => {
    const cx = 0.26 * W, cy = 0.4 * H;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(0.62, 0.62);
    ctx.fillStyle = "rgba(95,84,74,0.3)";
    // Gốc + tán cây đa xoè rộng (vài vòng tròn chồng lệch cho dáng tự nhiên)
    const canopy = [[-18, -46, 30], [14, -52, 26], [0, -34, 34], [-32, -30, 22], [30, -26, 20]];
    canopy.forEach(([x, y, r]) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    });
    // Thân cây
    ctx.beginPath();
    ctx.moveTo(-5, -10);
    ctx.lineTo(5, -10);
    ctx.lineTo(3, 34);
    ctx.lineTo(-3, 34);
    ctx.closePath();
    ctx.fill();
    // Dáng người ngồi tựa gốc cây (chú Cuội)
    ctx.beginPath();
    ctx.ellipse(-14, 28, 7, 9, 0, 0, TAU); // đầu+vai gộp giản lược
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-13, 40, 10, 7, 0.15, 0, TAU); // thân ngồi
    ctx.fill();
    ctx.restore();
  })();

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

/**
 * skyRig bám theo camera (vị trí + hướng) → mặt trăng luôn nằm ở góc trên trái màn hình
 * dù người dùng xoay camera. Khoảng cách 400 > mọi vật thể trong scene nên vẫn bị che đúng thứ tự.
 */
const skyRig = new THREE.Group();
scene.add(skyRig);

const MOON_DIST = 400;
const moonAnchor = new THREE.Group();
skyRig.add(moonAnchor);

const moonMesh = new THREE.Mesh(
  new THREE.SphereGeometry(1, 64, 48),
  new THREE.ShaderMaterial({
    uniforms: {
      map: { value: createMoonTexture() },
      uGlow: { value: new THREE.Color(0xffd9a0) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform vec3 uGlow;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec3 tex = texture2D(map, vUv).rgb;
        float ndv = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
        // limb darkening nhẹ + viền ấm → cảm giác khối cầu phát sáng
        float limb = 0.62 + 0.38 * pow(ndv, 0.45);
        vec3 col = tex * limb * 1.12;
        col += uGlow * pow(1.0 - ndv, 2.5) * 0.45;
        gl_FragColor = vec4(col, 1.0);
      }`,
  }),
);
moonMesh.rotation.y = -0.15;
moonAnchor.add(moonMesh);

// Quầng sáng (2 lớp)
[
  { scale: 3.2, color: 0xffe2b0, opacity: 0.55 },
  { scale: 7.5, color: 0xb08cff, opacity: 0.22 },
].forEach(({ scale, color, opacity }) => {
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: TEX.glow, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
  );
  halo.scale.setScalar(scale);
  halo.position.z = -0.5;
  moonAnchor.add(halo);
});

// ── MÂY MỎNG trôi ngang qua trăng ────────────────────────────────────
function createCloudTexture(seed) {
  const [c, ctx] = makeCanvas(256, 128);
  for (let i = 0; i < 26; i++) {
    const x = 40 + hash(seed, i) * 176;
    const y = 50 + (hash(i, seed) - 0.5) * 40;
    const r = 18 + hash(seed * 3, i * 7) * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(200,185,235,0.16)");
    g.addColorStop(1, "rgba(220,205,245,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  return new THREE.CanvasTexture(c);
}

const clouds = [];
for (let i = 0; i < 4; i++) {
  const cloud = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: createCloudTexture(i + 1), transparent: true, opacity: 0.75, depthWrite: false, fog: false }),
  );
  skyRig.add(cloud);
  clouds.push({ sprite: cloud, speed: rand(0.012, 0.025), offset: i / 4, yOff: rand(-0.12, 0.14) });
}

/** Tính lại vị trí/kích thước trăng & mây theo FOV + tỉ lệ màn hình */
const skyLayout = { halfW: 1, halfH: 1, moonX: 0, moonY: 0, moonR: 1 };
function layoutSky() {
  const portrait = camera.aspect < 1;
  const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * MOON_DIST;
  const halfW = halfH * camera.aspect;
  const ndc = portrait ? { x: -0.52, y: 0.74 } : { x: -0.66, y: 0.6 };
  const r = portrait ? halfW * 0.26 : halfH * 0.17;
  Object.assign(skyLayout, { halfW, halfH, moonX: ndc.x * halfW, moonY: ndc.y * halfH, moonR: r });
  moonAnchor.position.set(skyLayout.moonX, skyLayout.moonY, -MOON_DIST);
  // Bù méo phối cảnh: khối cầu lệch khỏi tâm màn hình bị kéo dài theo phương xuyên tâm (≈ 1/cosθ)
  const radial = Math.hypot(skyLayout.moonX, skyLayout.moonY);
  const cosT = Math.cos(Math.atan(radial / MOON_DIST));
  const roll = Math.atan2(skyLayout.moonY, skyLayout.moonX);
  moonAnchor.rotation.z = roll;
  moonAnchor.scale.set(r * cosT, r, r);
  moonMesh.rotation.z = -roll;
  clouds.forEach((c) => c.sprite.scale.set(r * 4.2, r * 2.1, 1));
}
layoutSky();

function updateSky(time) {
  skyDome.position.copy(camera.position);
  starField.position.copy(camera.position);
  skyRig.position.copy(camera.position);
  skyRig.quaternion.copy(camera.quaternion);

  const { moonX, moonY, moonR } = skyLayout;
  clouds.forEach((c) => {
    const t = (time * c.speed + c.offset) % 1; // 0..1 trôi từ phải sang trái qua trăng
    c.sprite.position.set(moonX + (0.5 - t) * moonR * 14, moonY + c.yOff * moonR * 6, -MOON_DIST + 20);
    c.sprite.material.opacity = 0.45 * Math.sin(t * Math.PI); // mờ dần ở 2 đầu
  });
}

/** Hướng thế giới tới mặt trăng (dùng cho phản chiếu trên mặt hồ) */
const _moonWorld = new THREE.Vector3();
function getMoonDirection(target) {
  moonAnchor.getWorldPosition(_moonWorld);
  return target.subVectors(_moonWorld, camera.position).normalize();
}

// ─────────────────────────────────────────────────────────────────────
// 3. ISLAND — đảo bay phong cách vườn hoa anh đào
// ─────────────────────────────────────────────────────────────────────
const islandGroup = new THREE.Group();
scene.add(islandGroup);

const { pond: POND, torii: TORII } = ISLAND;
const R = ISLAND.radius;
// Suối nhỏ từ hồ chảy ra mép đảo (đoạn thẳng A→B)
const STREAM = (() => {
  const d = Math.hypot(POND.x, POND.z);
  const nx = POND.x / d, nz = POND.z / d;
  return {
    ax: POND.x + nx * (POND.r - 0.3), az: POND.z + nz * (POND.r - 0.3),
    bx: nx * (R + 0.1), bz: nz * (R + 0.1),
    nx, nz, halfW: 0.32,
  };
})();

/** Khoảng cách từ điểm tới đoạn thẳng (trả về cả tham số t) */
function distToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz), 0, 1);
  return { d: Math.hypot(px - (ax + vx * t), pz - (az + vz * t)), t };
}

/**
 * Hàm độ cao mặt đất — nguồn sự thật duy nhất cho: mesh đất, cỏ, cánh hoa, thỏ, đá...
 * Nhờ vậy mọi thứ "bám" đúng mặt đất mà không cần raycast.
 */
function groundHeight(x, z) {
  const d = Math.hypot(x, z);
  let h = Math.sin(x * 0.55) * Math.cos(z * 0.5) * 0.12 + Math.sin(x * 1.3 + z * 0.9) * 0.05;
  h += Math.max(0, 1 - d / 2.4) ** 2 * 0.35; // gò đất quanh gốc cây
  h *= 1 - smoothstep(R - 1.5, R, d);
  h -= smoothstep(R - 1.0, R + 0.15, d) * 0.3; // bo mép
  if (d > R) h -= ((d - R) / 0.2) * 0.3; // mép cong xuống che khe hở với thân đảo

  // lòng hồ
  const pd = Math.hypot(x - POND.x, z - POND.z);
  h = lerp(h, -0.4, smoothstep(POND.r + 0.55, POND.r - 0.15, pd));
  // lòng suối
  const s = distToSegment(x, z, STREAM.ax, STREAM.az, STREAM.bx, STREAM.bz);
  h = Math.min(h, lerp(h, -0.32, smoothstep(STREAM.halfW + 0.25, STREAM.halfW - 0.1, s.d)));
  return ISLAND.groundY + h;
}

function isInWater(x, z, margin = 0) {
  if (Math.hypot(x - POND.x, z - POND.z) < POND.r + margin) return true;
  return distToSegment(x, z, STREAM.ax, STREAM.az, STREAM.bx, STREAM.bz).d < STREAM.halfW + margin;
}

// ── THÂN ĐẢO (đá nhiều tầng) ─────────────────────────────────────────
(() => {
  const H = 7.4;
  const geo = new THREE.CylinderGeometry(R - 0.1, 1.4, H, isMobile ? 40 : 64, 14, false);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cTop = new THREE.Color(0x5b3b2a), cMid = new THREE.Color(0x4a3a3e), cBot = new THREE.Color(0x221d2c);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = 1 - (y + H / 2) / H; // 0 = đỉnh, 1 = đáy
    if (t > 0.01) {
      const n = noise3(x * 0.5, y * 0.6, z * 0.5);
      const rScale = 1 + n * 0.22 * Math.min(1, t * 3) + Math.sin(y * 2.2) * 0.03;
      x *= rScale;
      z *= rScale;
      y += noise3(x, y * 0.3, z) * 0.35 * t;
    }
    pos.setXYZ(i, x, y, z);
    // phân tầng địa chất
    const band = Math.sin(y * 4.5 + noise3(x, 0, z) * 2) * 0.5 + 0.5;
    tmp.copy(cTop).lerp(cMid, smoothstep(0.0, 0.45, t)).lerp(cBot, smoothstep(0.45, 1, t));
    tmp.multiplyScalar(0.85 + band * 0.25);
    colors.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true }));
  mesh.position.y = ISLAND.groundY - 0.3 - H / 2;
  islandGroup.add(mesh);
})();

// ── MẶT ĐẤT: cỏ rêu + loang hồng cánh hoa ─────────────────────────────
(() => {
  const geo = new THREE.RingGeometry(0.0001, R + 0.2, isMobile ? 72 : 110, isMobile ? 22 : 34);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const grassA = new THREE.Color(0x1d3822), grassB = new THREE.Color(0x2c4d2a), moss = new THREE.Color(0x15301f);
  const petal = new THREE.Color(0xc4899a), soil = new THREE.Color(0x4a3325), rimSoil = new THREE.Color(0x3a2a22);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, groundHeight(x, z));
    const d = Math.hypot(x, z);
    const n = noise3(x * 0.8, 0, z * 0.8) * 0.5 + 0.5;
    c.copy(grassA).lerp(grassB, n).lerp(moss, smoothstep(0.6, 1, noise3(x * 2.1, 1, z * 2.1) * 0.5 + 0.5));
    // thảm hoa hồng dưới tán cây (dày ở giữa, loang theo nhiễu)
    const petalAmt = (1 - smoothstep(2.0, 7.0, d)) * smoothstep(0.35, 0.8, noise3(x * 1.4, 2, z * 1.4) * 0.5 + 0.5);
    c.lerp(petal, petalAmt * 0.55);
    c.lerp(soil, (1 - smoothstep(0.6, 1.6, d)) * 0.6); // đất quanh gốc
    const pd = Math.hypot(x - POND.x, z - POND.z);
    c.lerp(soil, smoothstep(POND.r + 0.5, POND.r, pd) * 0.8);
    c.lerp(rimSoil, smoothstep(R - 0.2, R + 0.15, d));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  islandGroup.add(mesh);
})();

// ── CỎ (InstancedMesh + đung đưa theo gió bằng onBeforeCompile) ──────
const windUniform = { value: 0 };
function addWindSway(material, strength = 0.06) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <project_vertex>",
        `vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        float sway = sin(uTime * 1.7 + mvPosition.x * 0.9 + mvPosition.z * 0.7) + 0.4 * sin(uTime * 3.1 + mvPosition.z * 2.0);
        mvPosition.x += sway * ${strength.toFixed(3)} * position.y * 3.0;
        mvPosition.z += sway * ${(strength * 0.6).toFixed(3)} * position.y * 3.0;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`,
      );
  };
}

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

/** Đường đá bước (từ cổng torii vào gốc cây) — cần biết trước để cỏ né */
const pathStones = (() => {
  const list = [];
  const len = Math.hypot(TORII.x, TORII.z);
  const dx = -TORII.x / len, dz = -TORII.z / len;
  for (let s = 0.9, k = 0; s < len - 2.1; s += 0.78, k++) {
    const side = (k % 2 ? 1 : -1) * 0.16;
    list.push({ x: TORII.x + dx * s - dz * side, z: TORII.z + dz * s + dx * side, r: rand(0.28, 0.36) });
  }
  return list;
})();
const onPath = (x, z, m = 0) => pathStones.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + m);

(() => {
  const count = isMobile ? 1800 : 3600;
  const blade = new THREE.ConeGeometry(0.022, 0.26, 3, 1);
  blade.translate(0, 0.13, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  addWindSway(mat, 0.06);
  const mesh = new THREE.InstancedMesh(blade, mat, count);
  const col = new THREE.Color();
  let placed = 0, guard = 0;
  while (placed < count && guard++ < count * 6) {
    const a = Math.random() * TAU;
    const d = Math.sqrt(Math.random()) * (R - 0.25);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (d < 1.1 || isInWater(x, z, 0.12) || onPath(x, z, 0.02)) continue;
    // tụm thành bụi: bỏ bớt theo nhiễu
    if (noise3(x * 1.2, 5, z * 1.2) * 0.5 + 0.5 < 0.3 && Math.random() < 0.7) continue;
    _v.set(x, groundHeight(x, z) - 0.02, z);
    _e.set(rand(-0.25, 0.25), Math.random() * TAU, rand(-0.25, 0.25));
    _q.setFromEuler(_e);
    const s = rand(0.6, 1.35);
    _s.set(s, s * rand(0.8, 1.4), s);
    mesh.setMatrixAt(placed, _m4.compose(_v, _q, _s));
    col.setHSL(rand(0.24, 0.33), rand(0.35, 0.55), rand(0.14, 0.26));
    mesh.setColorAt(placed, col);
    placed++;
  }
  mesh.count = placed;
  islandGroup.add(mesh);
})();

// ── THẢM CÁNH HOA RƠI TRÊN ĐẤT (và nổi trên mặt hồ) ───────────────────
function createPetalGeometry(size = 0.13) {
  // Cánh hoa anh đào: hình giọt có khía ở đầu
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.55 * size, 0.25 * size, 0.6 * size, 0.85 * size, 0.18 * size, size);
  s.lineTo(0, 0.86 * size);
  s.lineTo(-0.18 * size, size);
  s.bezierCurveTo(-0.6 * size, 0.85 * size, -0.55 * size, 0.25 * size, 0, 0);
  const g = new THREE.ShapeGeometry(s, 4);
  g.translate(0, -0.5 * size, 0);
  return g;
}
const petalGeometry = createPetalGeometry();
const petalPalette = [0xf7c6d0, 0xf2aebe, 0xfbe1e6, 0xe895aa, 0xfff0f3].map((h) => new THREE.Color(h));

(() => {
  const count = isMobile ? 900 : 2000;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.75, emissive: 0x3a1420, emissiveIntensity: 0.4 });
  const mesh = new THREE.InstancedMesh(petalGeometry, mat, count);
  for (let i = 0; i < count; i++) {
    // mật độ giảm dần theo khoảng cách tới gốc cây
    const a = Math.random() * TAU;
    const d = 0.8 + Math.pow(Math.random(), 1.4) * (R - 1.0);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const y = isInWater(x, z) ? POND.waterY + 0.012 : groundHeight(x, z) + 0.015;
    _v.set(x, y, z);
    _e.set(-Math.PI / 2 + rand(-0.3, 0.3), rand(-0.3, 0.3), Math.random() * TAU, "XYZ");
    _q.setFromEuler(_e);
    const s = rand(0.7, 1.3);
    _s.set(s, s, s);
    mesh.setMatrixAt(i, _m4.compose(_v, _q, _s));
    mesh.setColorAt(i, petalPalette[(Math.random() * petalPalette.length) | 0]);
  }
  islandGroup.add(mesh);
})();

// ── ĐÁ BƯỚC ──────────────────────────────────────────────────────────
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x75727d, roughness: 0.88, flatShading: true });
function createRock(radius, detail = 0, squash = 1, seed = Math.random() * 100) {
  const g = new THREE.DodecahedronGeometry(radius, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + noise3(x * 3 + seed, y * 3, z * 3 - seed) * 0.25;
    p.setXYZ(i, x * k, y * k * squash, z * k);
  }
  g.computeVertexNormals();
  return g;
}
pathStones.forEach((st) => {
  const m = new THREE.Mesh(createRock(st.r, 1, 0.28), stoneMat);
  m.position.set(st.x, groundHeight(st.x, st.z) + 0.02, st.z);
  m.rotation.y = Math.random() * TAU;
  islandGroup.add(m);
});

// ── HỒ NƯỚC: shader có gợn sóng + phản chiếu ánh trăng ─────────────────
const waterUniforms = {
  uTime: { value: 0 },
  uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
  uDeep: { value: new THREE.Color(0x0c1c3a) },
  uSky: { value: new THREE.Color(0x5a4a90) },
  uMoonCol: { value: new THREE.Color(0xfff0c8) },
};
const waterMaterial = new THREE.ShaderMaterial({
  uniforms: waterUniforms,
  transparent: true,
  vertexShader: /* glsl */ `
    varying vec3 vWorld;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vWorld = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform vec3 uMoonDir, uDeep, uSky, uMoonCol;
    varying vec3 vWorld;
    void main() {
      // pháp tuyến nhiễu từ các sóng tròn + sóng chéo
      vec2 p = vWorld.xz;
      float r = length(p - vec2(${POND.x.toFixed(2)}, ${POND.z.toFixed(2)}));
      vec3 n = vec3(0.0, 1.0, 0.0);
      n.x += 0.06 * sin(p.x * 6.0 + uTime * 1.3) + 0.04 * sin((p.x + p.y) * 9.0 - uTime * 2.1);
      n.z += 0.06 * cos(p.y * 7.0 - uTime * 1.1) + 0.03 * sin(r * 14.0 - uTime * 2.4);
      n = normalize(n);
      vec3 V = normalize(cameraPosition - vWorld);
      float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
      vec3 col = mix(uDeep, uSky, 0.25 + 0.75 * fres);
      vec3 Rf = reflect(-V, n);
      float glint = pow(max(dot(Rf, normalize(uMoonDir)), 0.0), 220.0);
      float sheen = pow(max(dot(Rf, normalize(uMoonDir)), 0.0), 18.0);
      col += uMoonCol * (glint * 2.2 + sheen * 0.25);
      gl_FragColor = vec4(col, 0.9);
    }`,
});

// ── SUỐI: shader riêng có dòng chảy thật (gợn trôi theo hướng dòng + bọt ven bờ) ──
// Dùng lại chính các uniform {value} của hồ (uTime, uMoonDir, uDeep, uSky, uMoonCol) bằng cách
// truyền chung tham chiếu object → animate() cập nhật hồ thì suối tự động đồng bộ theo, không cần code thêm.
const streamUniforms = {
  uTime: waterUniforms.uTime,
  uMoonDir: waterUniforms.uMoonDir,
  uDeep: waterUniforms.uDeep,
  uSky: waterUniforms.uSky,
  uMoonCol: waterUniforms.uMoonCol,
  uFlowDir: { value: new THREE.Vector2(STREAM.nx, STREAM.nz) },
  uOrigin: { value: new THREE.Vector2(STREAM.ax, STREAM.az) },
  uHalfW: { value: STREAM.halfW },
};
const streamMaterial = new THREE.ShaderMaterial({
  uniforms: streamUniforms,
  transparent: true,
  vertexShader: waterMaterial.vertexShader,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform vec3 uMoonDir, uDeep, uSky, uMoonCol;
    uniform vec2 uFlowDir, uOrigin;
    uniform float uHalfW;
    varying vec3 vWorld;
    void main() {
      vec2 p = vWorld.xz;
      vec2 rel = p - uOrigin;
      float along = dot(rel, uFlowDir); // toạ độ dọc theo dòng chảy
      float across = dot(rel, vec2(-uFlowDir.y, uFlowDir.x)); // khoảng cách vuông góc tới tim suối

      // Gợn sóng trôi liên tục theo hướng dòng chảy → cảm giác nước đang thật sự chảy
      float flowPhase = along * 5.0 - uTime * 2.6;
      vec3 n = vec3(0.0, 1.0, 0.0);
      n.x += uFlowDir.x * 0.07 * sin(flowPhase) + 0.03 * sin(across * 11.0 + uTime * 1.6);
      n.z += uFlowDir.y * 0.07 * sin(flowPhase) + 0.03 * sin(across * 11.0 + uTime * 1.6);
      n = normalize(n);

      vec3 V = normalize(cameraPosition - vWorld);
      float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
      vec3 col = mix(uDeep * 1.2, uSky, 0.32 + 0.68 * fres);

      vec3 Rf = reflect(-V, n);
      float glint = pow(max(dot(Rf, normalize(uMoonDir)), 0.0), 220.0);
      float sheen = pow(max(dot(Rf, normalize(uMoonDir)), 0.0), 18.0);
      col += uMoonCol * (glint * 1.6 + sheen * 0.22);

      // Bọt trắng lăn tăn dọc 2 bên bờ, trôi theo dòng chảy
      float edge = smoothstep(uHalfW * 0.42, uHalfW * 0.98, abs(across));
      float foamNoise = 0.5 + 0.5 * sin(flowPhase * 1.4) * sin(across * 6.0 - uTime * 0.7);
      col = mix(col, vec3(0.93, 0.97, 1.0), edge * clamp(foamNoise, 0.0, 1.0) * 0.55);

      gl_FragColor = vec4(col, 0.9);
    }`,
});

(() => {
  const water = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 0.3, 48), waterMaterial);
  water.rotation.x = -Math.PI / 2;
  water.position.set(POND.x, POND.waterY, POND.z);
  islandGroup.add(water);

  // mặt nước suối
  const len = Math.hypot(STREAM.bx - STREAM.ax, STREAM.bz - STREAM.az);
  const stream = new THREE.Mesh(new THREE.PlaneGeometry(STREAM.halfW * 2 + 0.3, len + 0.2), streamMaterial);
  stream.rotation.x = -Math.PI / 2;
  stream.rotation.z = Math.atan2(STREAM.bx - STREAM.ax, STREAM.bz - STREAM.az);
  stream.position.set((STREAM.ax + STREAM.bx) / 2, POND.waterY - 0.005, (STREAM.az + STREAM.bz) / 2);
  islandGroup.add(stream);

  // đá bờ hồ
  const bankCount = 22;
  for (let i = 0; i < bankCount; i++) {
    const a = (i / bankCount) * TAU + rand(-0.08, 0.08);
    const x = POND.x + Math.cos(a) * (POND.r + 0.28), z = POND.z + Math.sin(a) * (POND.r + 0.28);
    if (distToSegment(x, z, STREAM.ax, STREAM.az, STREAM.bx, STREAM.bz).d < STREAM.halfW + 0.15) continue;
    const rock = new THREE.Mesh(createRock(rand(0.14, 0.26), 0, 0.6), stoneMat);
    rock.position.set(x, groundHeight(x, z) + 0.06, z);
    rock.rotation.set(Math.random(), Math.random() * TAU, Math.random());
    islandGroup.add(rock);
  }

  // lá sen + hoa sen
  const padMat = new THREE.MeshStandardMaterial({ color: 0x2f5e34, roughness: 0.6, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const a = rand(0, TAU), d = rand(0.2, POND.r - 0.35);
    const pad = new THREE.Mesh(new THREE.CircleGeometry(rand(0.16, 0.26), 20, 0.3, TAU - 0.35), padMat);
    pad.rotation.set(-Math.PI / 2, 0, Math.random() * TAU);
    pad.position.set(POND.x + Math.cos(a) * d, POND.waterY + 0.008, POND.z + Math.sin(a) * d);
    islandGroup.add(pad);
    if (i < 2) islandGroup.add(createLotus(pad.position));
  }
})();

function createLotus(at) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffb3c7, emissive: 0xff6f9a, emissiveIntensity: 0.35, roughness: 0.5 });
  const petalGeo = new THREE.SphereGeometry(1, 10, 8);
  [[8, 0.9, 0.5], [6, 0.65, 0.9]].forEach(([n, len, tilt], layer) => {
    for (let i = 0; i < n; i++) {
      const p = new THREE.Mesh(petalGeo, mat);
      p.scale.set(0.035, 0.018, 0.09 * len);
      const a = (i / n) * TAU + layer * 0.3;
      p.position.set(Math.cos(a) * 0.06, 0.02 + layer * 0.02, Math.sin(a) * 0.06);
      p.rotation.set(0, -a + Math.PI / 2, 0);
      p.rotateX(-tilt);
      g.add(p);
    }
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe28a }));
  core.position.y = 0.05;
  g.add(core);
  g.position.copy(at).add(new THREE.Vector3(0.05, 0.005, 0.03));
  return g;
}

// Cá koi bơi vòng dưới mặt nước
const koiList = [];
(() => {
  const colors = [[0xff7a2a, 0xffffff], [0xffffff, 0xe0452b]];
  colors.forEach(([base, spot], i) => {
    const fish = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial({ color: base, roughness: 0.4, emissive: base, emissiveIntensity: 0.15 }));
    body.scale.set(0.055, 0.045, 0.19);
    fish.add(body);
    const spotM = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: spot, roughness: 0.4 }));
    spotM.scale.set(0.04, 0.03, 0.07);
    spotM.position.set(0, 0.022, 0.04);
    fish.add(spotM);
    const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.1), new THREE.MeshStandardMaterial({ color: base, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
    tail.rotation.set(Math.PI / 2, 0, 0);
    tail.position.z = -0.2;
    fish.add(tail);
    islandGroup.add(fish);
    koiList.push({ fish, tail, radius: 0.55 + i * 0.35, speed: 0.5 - i * 0.18, phase: i * 2.4 });
  });
})();

function updateKoi(time) {
  koiList.forEach((k) => {
    const a = k.phase + time * k.speed;
    const s = Math.sign(k.speed);
    k.fish.position.set(POND.x + Math.cos(a) * k.radius, POND.waterY - 0.05, POND.z + Math.sin(a) * k.radius * 0.8);
    k.fish.rotation.y = Math.atan2(-Math.sin(a) * s, Math.cos(a) * s * 0.8);
    k.tail.rotation.y = Math.sin(time * 9 + k.phase) * 0.5;
  });
}

// ── CỔNG TORII ───────────────────────────────────────────────────────
(() => {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xc23a2b, roughness: 0.55, emissive: 0x3a0804, emissiveIntensity: 0.5 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1b1414, roughness: 0.6 });
  [-1, 1].forEach((s) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.5, 14), red);
    pillar.position.set(s * 1.0, 1.25, 0);
    g.add(pillar);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.22, 14), black);
    foot.position.set(s * 1.0, 0.11, 0);
    g.add(foot);
  });
  // kasagi: dầm trên cong vút 2 đầu
  const bent = (w, h, d, curve) => {
    const geo = new THREE.BoxGeometry(w, h, d, 20, 1, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.pow(p.getX(i) / (w / 2), 2) * curve);
    geo.computeVertexNormals();
    return geo;
  };
  const kasagi = new THREE.Mesh(bent(3.0, 0.1, 0.34, 0.16), black);
  kasagi.position.y = 2.72;
  g.add(kasagi);
  const shimaki = new THREE.Mesh(bent(2.8, 0.14, 0.28, 0.12), red);
  shimaki.position.y = 2.6;
  g.add(shimaki);
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.12, 0.13), red);
  nuki.position.y = 2.12;
  g.add(nuki);
  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.1), red);
  strut.position.y = 2.38;
  g.add(strut);

  g.position.set(TORII.x, groundHeight(TORII.x, TORII.z) - 0.05, TORII.z);
  g.rotation.y = Math.atan2(-TORII.x, -TORII.z);
  g.scale.setScalar(0.95);
  islandGroup.add(g);
})();

// ── ĐÈN ĐÁ (Tōrō) có ánh lửa ấm ──────────────────────────────────────
const toroLights = [];
function createToro(x, z) {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0x8a8791, roughness: 0.9, flatShading: true });
  const add = (geo, y) => {
    const m = new THREE.Mesh(geo, stone);
    m.position.y = y;
    g.add(m);
    return m;
  };
  add(new THREE.CylinderGeometry(0.3, 0.36, 0.14, 6), 0.07);
  add(new THREE.CylinderGeometry(0.1, 0.13, 0.62, 8), 0.45);
  add(new THREE.CylinderGeometry(0.32, 0.26, 0.1, 6), 0.8);
  // khoang lửa: 6 trụ góc + lõi phát sáng
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const post = add(new THREE.BoxGeometry(0.05, 0.3, 0.05), 1.0);
    post.position.x = Math.cos(a) * 0.2;
    post.position.z = Math.sin(a) * 0.2;
  }
  const flame = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.17, 0.26, 6),
    new THREE.MeshStandardMaterial({ color: 0xffd08a, emissive: 0xffa640, emissiveIntensity: 1.6 }),
  );
  flame.position.y = 1.0;
  g.add(flame);
  add(new THREE.ConeGeometry(0.46, 0.3, 6), 1.3);
  add(new THREE.SphereGeometry(0.07, 8, 6), 1.5);

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffa94d, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.setScalar(1.6);
  glow.position.y = 1.0;
  g.add(glow);

  const light = new THREE.PointLight(0xffa640, 1.3, 6, 1.6);
  light.position.y = 1.05;
  g.add(light);
  toroLights.push({ light, glow, flame, seed: Math.random() * 10 });

  g.position.set(x, groundHeight(x, z) - 0.02, z);
  g.rotation.y = Math.random() * TAU;
  islandGroup.add(g);
}
createToro(6.3, 0.6);
createToro(-5.9, -3.2);
if (!isMobile) createToro(-1.3, 6.9);

function updateToro(time) {
  toroLights.forEach((t) => {
    const f = 0.85 + Math.sin(time * 8 + t.seed) * 0.06 + Math.sin(time * 13.7 + t.seed * 2) * 0.05;
    t.light.intensity = 1.3 * f;
    t.glow.material.opacity = 0.5 * f;
    t.flame.material.emissiveIntensity = 1.6 * f;
  });
}

// ── BỤI HOA ĐỖ QUYÊN ven mép đảo ─────────────────────────────────────
const obstacles = []; // vật cản cho thỏ: {x, z, r}

// ── MÂM CỖ TRÔNG TRĂNG: bàn gỗ nhỏ dưới gốc cây, bày bánh + trái cây ──
function createMooncakeTexture() {
  const [c, ctx] = makeCanvas(64);
  ctx.fillStyle = "#d99a4e";
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = "rgba(255,235,190,0.75)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(4, 4, 56, 56);
  ctx.beginPath();
  ctx.arc(32, 32, 13, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    ctx.beginPath();
    ctx.moveTo(32 + Math.cos(a) * 13, 32 + Math.sin(a) * 13);
    ctx.lineTo(32 + Math.cos(a) * 27, 32 + Math.sin(a) * 27);
    ctx.stroke();
  }
  return new THREE.CanvasTexture(c);
}
const mooncakeMat = new THREE.MeshStandardMaterial({ color: 0xd99a4e, map: createMooncakeTexture(), roughness: 0.7 });

function createOfferingTable(x, z) {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5a2e1c, roughness: 0.75 });
  const trayMat = new THREE.MeshStandardMaterial({ color: 0x8a3a2a, roughness: 0.55, metalness: 0.15 });

  const legGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.62, 8);
  [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(lx, 0.31, lz);
    g.add(leg);
  });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.6, 0.07, 16), trayMat);
  top.position.y = 0.65;
  g.add(top);

  // Bưởi + quýt xếp tháp giữa mâm
  const fruitMats = [0x8fae5c, 0xf2a13a, 0xe0553a, 0xf2a13a].map((col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }));
  [
    [-0.2, 0, 0, 0.14], [0.05, 0, 0.05, 0.13], [-0.05, 0, -0.15, 0.12],
    [-0.07, 0.2, -0.02, 0.11], [0.1, 0.36, -0.02, 0.09],
  ].forEach(([fx, fy, fz, fr], i) => {
    const fruit = new THREE.Mesh(new THREE.SphereGeometry(fr, 10, 8), fruitMats[i % fruitMats.length]);
    fruit.position.set(fx, 0.69 + fy, fz);
    g.add(fruit);
  });

  // Bánh trung thu xếp cạnh
  for (let i = 0; i < 3; i++) {
    const cake = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 8), mooncakeMat);
    cake.position.set(0.28 - i * 0.02, 0.72, -0.2 + i * 0.13);
    g.add(cake);
  }

  // Nến nhỏ soi sáng mâm cỗ
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 6), new THREE.MeshStandardMaterial({ color: 0xfff2d6 }));
  candle.position.set(-0.32, 0.77, 0.28);
  g.add(candle);
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.025, 0.06, 6),
    new THREE.MeshStandardMaterial({ color: 0xffd08a, emissive: 0xffa640, emissiveIntensity: 1.4 }),
  );
  flame.position.set(-0.32, 0.87, 0.28);
  g.add(flame);
  const candleLight = new THREE.PointLight(0xffb060, 0.6, 2.4, 2);
  candleLight.position.set(-0.32, 0.88, 0.28);
  g.add(candleLight);

  g.position.set(x, groundHeight(x, z) - 0.02, z);
  g.rotation.y = Math.random() * TAU;
  islandGroup.add(g);
  obstacles.push({ x, z, r: 0.75 });
}
createOfferingTable(-2.6, 2.4);

(() => {
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2a4a2c, roughness: 0.85, flatShading: true });
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xff8fb6, emissive: 0xc2336a, emissiveIntensity: 0.35, roughness: 0.6 });
  const flowerGeo = new THREE.IcosahedronGeometry(0.045, 0);
  const spots = [[-6.6, 3.4], [2.2, -7.2], [-2.8, -7.0], [7.2, -2.6], [-7.4, 0.4], [5.1, -5.6], [0.6, 7.5]];
  spots.forEach(([x, z]) => {
    if (isInWater(x, z, 0.8)) return;
    const g = new THREE.Group();
    const n = 3 + ((Math.random() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const r = rand(0.3, 0.5);
      const b = new THREE.Mesh(createRock(r, 1, 0.75), leafMat);
      b.position.set(rand(-0.4, 0.4), r * 0.5, rand(-0.4, 0.4));
      g.add(b);
      for (let k = 0; k < 14; k++) {
        const f = new THREE.Mesh(flowerGeo, flowerMat);
        _v.set(rand(-1, 1), rand(0.1, 1), rand(-1, 1)).normalize().multiplyScalar(r * 0.95);
        f.position.copy(b.position).add(_v);
        g.add(f);
      }
    }
    g.position.set(x, groundHeight(x, z) - 0.05, z);
    islandGroup.add(g);
    obstacles.push({ x, z, r: 0.95 });
  });
  // torii, đèn đá cũng là vật cản
  const tAng = Math.atan2(-TORII.x, -TORII.z);
  [-1, 1].forEach((s) => obstacles.push({ x: TORII.x + Math.cos(tAng) * s * 0.95, z: TORII.z - Math.sin(tAng) * s * 0.95, r: 0.35 }));
  [[6.3, 0.6], [-5.9, -3.2], [-1.3, 6.9]].forEach(([x, z]) => obstacles.push({ x, z, r: 0.55 }));
})();

// ── ĐÁ BAY lơ lửng quanh đảo ─────────────────────────────────────────
const floatingRocks = [];
(() => {
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x35553a, roughness: 0.9, flatShading: true });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x4d3f40, roughness: 0.9, flatShading: true });
  const n = isMobile ? 5 : 8;
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    const r = rand(0.35, 0.9);
    const rock = new THREE.Mesh(createRock(r, 1, 1), rockMat);
    rock.scale.set(1, 1.3, 1);
    g.add(rock);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.7, r * 0.25, 7), grassMat);
    cap.position.y = r * 0.9;
    g.add(cap);
    const a = (i / n) * TAU + rand(-0.3, 0.3);
    const d = rand(11, 15);
    g.position.set(Math.cos(a) * d, rand(-1, 5), Math.sin(a) * d);
    g.rotation.y = Math.random() * TAU;
    scene.add(g);
    floatingRocks.push({ g, baseY: g.position.y, phase: Math.random() * TAU, spin: rand(-0.1, 0.1) });
  }
})();

function updateFloatingRocks(time, dt) {
  floatingRocks.forEach((f) => {
    f.g.position.y = f.baseY + Math.sin(time * 0.6 + f.phase) * 0.35;
    f.g.rotation.y += f.spin * dt;
  });
}

// ─────────────────────────────────────────────────────────────────────
// 4. TREE — cây anh đào: thân thuôn, cành, rễ nổi, tán hạt
// ─────────────────────────────────────────────────────────────────────
const treeGroup = new THREE.Group();
treeGroup.position.set(0, groundHeight(0, 0) - 0.08, 0);
islandGroup.add(treeGroup);

function createBarkTexture() {
  const [c, ctx] = makeCanvas(512, 128);
  // Nền vỏ cây xám-nâu trầm (không dùng màu hồng/tan phẳng như bản cũ) — pha ánh sáng/tối
  // ngẫu nhiên theo mảng lớn trước để bề mặt có độ gồ ghề tự nhiên thay vì phẳng đều.
  const base = ctx.createLinearGradient(0, 0, 0, 128);
  base.addColorStop(0, "#4a382f");
  base.addColorStop(1, "#2e2019");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 128);

  // Mảng loang lớn (chỗ đậm chỗ nhạt) mô phỏng vỏ cây già không đều màu
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * 512, y = Math.random() * 128, r = rand(20, 55);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const l = rand(-18, 22);
    g.addColorStop(0, `rgba(${74 + l},${56 + l * 0.8},${47 + l * 0.6},0.5)`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 128);
  }

  // vân vỏ chạy dọc thân (trục x của canvas = chiều dài ống)
  for (let i = 0; i < 420; i++) {
    const y = Math.random() * 128;
    ctx.strokeStyle = Math.random() < 0.5 ? `rgba(15,8,6,${rand(0.3, 0.7)})` : `rgba(120,80,62,${rand(0.15, 0.35)})`;
    ctx.lineWidth = rand(0.6, 2.2);
    ctx.beginPath();
    const x = Math.random() * 512;
    ctx.moveTo(x, y);
    ctx.lineTo(x + rand(25, 75), y + rand(-4, 4));
    ctx.stroke();
  }
  // vòng ngang đặc trưng của vỏ anh đào (lenticel)
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = "rgba(165,120,100,0.3)";
    ctx.fillRect(Math.random() * 512, Math.random() * 128, rand(1, 2), rand(6, 16));
  }
  // Đốm rêu/địa y xanh xám nhạt — chi tiết nhỏ nhưng rất "thật" cho cây cổ thụ
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * 512, y = Math.random() * 128, r = rand(6, 16);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(120,130,100,0.28)");
    g.addColorStop(1, "rgba(120,130,100,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const barkTex = createBarkTexture();
// color để trắng, để toàn bộ sắc độ do texture quyết định (tránh bị "nhân màu phẳng" đè lên vân gỗ)
const trunkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: barkTex, bumpMap: barkTex, bumpScale: 0.06, roughness: 0.95 });

/**
 * TubeGeometry có bán kính thay đổi theo chiều dài (three r128 không hỗ trợ sẵn).
 * Tạo ống bán kính 1 rồi co từng vòng quanh tâm đường cong.
 */
function taperedTube(curve, segments, radial, radiusAt) {
  const geo = new THREE.TubeGeometry(curve, segments, 1, radial, false);
  const p = geo.attributes.position;
  const center = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, center);
    const r = radiusAt(t);
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      _v.fromBufferAttribute(p, idx).sub(center).multiplyScalar(r).add(center);
      p.setXYZ(idx, _v.x, _v.y, _v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

const trunkCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, -0.2, 0),
  new THREE.Vector3(0.18, 2.5, -0.1),
  new THREE.Vector3(-0.12, 5.0, 0.12),
  new THREE.Vector3(0.05, 7.6, 0.0),
]);
{
  const trunk = new THREE.Mesh(
    taperedTube(trunkCurve, 40, 12, (t) => 0.2 + 0.2 * (1 - t) + 0.35 * Math.pow(1 - t, 8)),
    trunkMat,
  );
  trunkMat.map.repeat.set(2, 2);
  treeGroup.add(trunk);
}

// Rễ nổi toả ra mặt đất
for (let i = 0; i < 6; i++) {
  const a = (i / 6) * TAU + rand(-0.25, 0.25);
  const len = rand(1.3, 2.0);
  const endX = Math.cos(a) * len, endZ = Math.sin(a) * len;
  const baseY = treeGroup.position.y;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(Math.cos(a) * 0.15, 0.5, Math.sin(a) * 0.15),
    new THREE.Vector3(Math.cos(a) * 0.6, 0.08, Math.sin(a) * 0.6),
    new THREE.Vector3(Math.cos(a + 0.15) * len * 0.75, groundHeight(endX * 0.75, endZ * 0.75) - baseY - 0.02, Math.sin(a + 0.15) * len * 0.75),
    new THREE.Vector3(endX, groundHeight(endX, endZ) - baseY - 0.12, endZ),
  ]);
  treeGroup.add(new THREE.Mesh(taperedTube(curve, 16, 7, (t) => 0.2 * (1 - t) + 0.02), trunkMat));
}

// Cành chính + cành phụ
const branchClusters = [];
const mainBranchCount = 12;
for (let i = 0; i < mainBranchCount; i++) {
  const angle = (i / mainBranchCount) * TAU + Math.random() * 0.3;
  const h = 3.0 + Math.random() * 4.0;
  const startP = trunkCurve.getPointAt(h / 7.8);
  const len = 3.0 + Math.random() * 2.2;
  const endP = new THREE.Vector3(
    startP.x + Math.cos(angle) * len,
    startP.y + 0.8 + Math.random() * 1.0,
    startP.z + Math.sin(angle) * len,
  );
  const midP = new THREE.Vector3().addVectors(startP, endP).multiplyScalar(0.5);
  midP.y += 0.45;
  const bCurve = new THREE.CatmullRomCurve3([startP, midP, endP]);
  const r0 = 0.16 - (h - 3) * 0.015;
  treeGroup.add(new THREE.Mesh(taperedTube(bCurve, 12, 6, (t) => r0 * (1 - t) + 0.025), trunkMat));

  // Cụm hoa giữa cành chính — lấp khoảng hở giữa thân và đầu cành thay vì để tán rời rạc
  const midP2 = bCurve.getPointAt(rand(0.4, 0.55));
  branchClusters.push({ center: midP2, radius: 1.1 + Math.random() * 0.4, dir: midP2.clone().sub(startP).normalize() });

  // 2 cành phụ tách ra từ giữa cành chính
  for (let k = 0; k < 2; k++) {
    const sp = bCurve.getPointAt(rand(0.45, 0.75));
    const sa = angle + (k ? 1 : -1) * rand(0.5, 0.9);
    const sl = rand(1.0, 1.8);
    const se = new THREE.Vector3(sp.x + Math.cos(sa) * sl, sp.y + rand(0.4, 0.9), sp.z + Math.sin(sa) * sl);
    const sc = new THREE.CatmullRomCurve3([sp, sp.clone().lerp(se, 0.5).add(new THREE.Vector3(0, 0.2, 0)), se]);
    treeGroup.add(new THREE.Mesh(taperedTube(sc, 6, 5, (t) => 0.05 * (1 - t) + 0.015), trunkMat));
    branchClusters.push({ center: se, radius: 1.3 + Math.random() * 0.55, dir: se.clone().sub(sp).normalize() });
  }
  branchClusters.push({ center: endP, radius: 1.9 + Math.random() * 0.8, dir: endP.clone().sub(startP).normalize() });
}

// ── TÁN HOA (giữ nguyên ý tưởng hệ hạt của bản gốc) ─────────────────
const particleCount = isMobile ? 22000 : 38000;
const blossomGeo = new THREE.BufferGeometry();
const blossomPos = new Float32Array(particleCount * 3);
const blossomColors = new Float32Array(particleCount * 3);
const blossomSize = new Float32Array(particleCount);
const blossomPhase = new Float32Array(particleCount);

const colorDustyPink = new THREE.Color(0xe8a2a8);
const colorSoftPink = new THREE.Color(0xf0b6bc);
const colorPaleRose = new THREE.Color(0xf7d1d5);
const colorSoftWhite = new THREE.Color(0xfdf0f2);
const colorDeepPink = new THREE.Color(0xd9788f);

// Lõi nhỏ gần đỉnh thân — chỉ để lấp khoảng hở giữa các cành toả ra, không còn 3 quả
// cầu khổng lồ phủ trùm (đó là nguyên nhân chính khiến tán trông như một khối bông
// tròn "đồ chơi"). Hình dáng tán giờ do branchClusters (bám theo khung cành) quyết định.
const clusters = [{ center: new THREE.Vector3(0, 7.6, 0), radius: 1.6 }, ...branchClusters];

for (let i = 0; i < particleCount; i++) {
  const c = clusters[Math.floor(Math.random() * clusters.length)];
  // Lấy mẫu thiên về bề mặt (thay vì đặc ruột) → tán thoáng, nhìn xuyên được vào trong như cây thật
  const r = Math.pow(Math.random(), 0.4) * c.radius;
  const theta = Math.random() * TAU;
  const phi = Math.acos(2 * Math.random() - 1);
  const lx = Math.sin(phi) * Math.cos(theta);
  const ly = Math.sin(phi) * Math.sin(theta) * 0.72; // hơi dẹt theo chiều dọc, giống tán lá thật hơn hình cầu
  const lz = Math.cos(phi);
  let ox = lx, oy = ly, oz = lz;
  if (c.dir) {
    // Kéo dài nhẹ theo hướng cành vươn ra → cụm hoa bám theo khung cành thay vì tròn đều mọi phía
    const along = lx * c.dir.x + ly * c.dir.y + lz * c.dir.z;
    const stretch = along * 0.4;
    ox += c.dir.x * stretch;
    oy += c.dir.y * stretch;
    oz += c.dir.z * stretch;
  }
  const x = c.center.x + ox * r;
  const y = c.center.y + oy * r;
  const z = c.center.z + oz * r;
  blossomPos.set([x, y, z], i * 3);

  const heightFactor = clamp((y - 3) / 7, 0, 1);
  const randC = Math.random();
  let col;
  if (heightFactor < 0.3) col = randC < 0.5 ? colorDustyPink : randC < 0.8 ? colorSoftPink : colorDeepPink;
  else if (heightFactor < 0.7) col = randC < 0.4 ? colorSoftPink : randC < 0.8 ? colorPaleRose : colorDustyPink;
  else col = randC < 0.5 ? colorSoftWhite : colorPaleRose;
  blossomColors.set([col.r, col.g, col.b], i * 3);
  blossomSize[i] = rand(0.6, 1.35); // cỡ hạt lệch nhau → tán hoa bớt "đều tăm tắp", trông tự nhiên hơn
  blossomPhase[i] = Math.random() * TAU;
}
blossomGeo.setAttribute("position", new THREE.BufferAttribute(blossomPos, 3));
blossomGeo.setAttribute("aColor", new THREE.BufferAttribute(blossomColors, 3));
blossomGeo.setAttribute("aSize", new THREE.BufferAttribute(blossomSize, 1));
blossomGeo.setAttribute("aPhase", new THREE.BufferAttribute(blossomPhase, 1));

/** Texture hoa mềm bất đối xứng (vài đốm chồng lệch tâm) — trông như cụm cánh hoa thật thay vì chấm tròn đều */
function createBlossomTexture() {
  const [c, ctx] = makeCanvas(32);
  const cx = 16, cy = 16;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + rand(0, 1);
    const ox = Math.cos(a) * rand(1, 3.2), oy = Math.sin(a) * rand(1, 3.2);
    const r = rand(9, 13);
    const g = ctx.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, r);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.5, "rgba(255,255,255,0.4)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx + ox, cy + oy, r, 0, TAU);
    ctx.fill();
  }
  return new THREE.CanvasTexture(c);
}

const blossomBaseSize = isMobile ? 0.5 : 0.42;
const blossomParticles = new THREE.Points(
  blossomGeo,
  new THREE.ShaderMaterial({
    uniforms: {
      uTime: windUniform, // dùng chung gió với cỏ → cả đảo đung đưa nhất quán
      map: { value: createBlossomTexture() },
      uBaseSize: { value: blossomBaseSize },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;
      uniform float uTime, uBaseSize;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        // Gió nhẹ lay từng cụm hoa theo pha riêng → tán cây "sống", không tĩnh cứng
        float sway = sin(uTime * 0.55 + aPhase) * 0.09 + sin(uTime * 1.15 + aPhase * 1.7) * 0.045;
        p.x += sway;
        p.z += sway * 0.7;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uBaseSize * (260.0 / -mv.z);
        vColor = aColor;
        vAlpha = 0.62 + 0.38 * (0.5 + 0.5 * sin(aPhase * 2.3));
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(map, gl_PointCoord);
        gl_FragColor = vec4(vColor, tex.a * vAlpha * 0.85);
      }`,
    transparent: true,
    depthWrite: false,
  }),
);
treeGroup.add(blossomParticles);

// Lớp "hào quang" hồng mềm tạo cảm giác tán hoa bồng bềnh, phát sáng nhẹ
{
  const n = isMobile ? 260 : 480;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const c = clusters[(Math.random() * clusters.length) | 0];
    _v.set(rand(-1, 1), rand(-0.8, 0.8), rand(-1, 1)).normalize().multiplyScalar(c.radius * rand(0.3, 0.9));
    pos.set([c.center.x + _v.x, c.center.y + _v.y, c.center.z + _v.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  treeGroup.add(
    new THREE.Points(g, new THREE.PointsMaterial({ size: 2.6, map: TEX.glow, color: 0xff9fc0, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false })),
  );
}

// ─────────────────────────────────────────────────────────────────────
// 5. RABBITS — thỏ tỉ lệ thật + máy trạng thái hành vi
//
//   Rig:  root (vị trí mặt đất, hướng)
//           ├─ shadow            (bóng tiếp xúc, co lại khi thỏ bật lên)
//           └─ lift (độ cao nhảy)
//                └─ body (pivot ở hông → cúi/ngẩng/đứng thẳng)
//                     ├─ head (pivot cổ) ─ ears[2], nose, eyes, whiskers
//                     ├─ frontLegs[2] (pivot vai)
//                     ├─ hindLegs[2]  (pivot hông, duỗi khi bật nhảy)
//                     └─ tail
// ─────────────────────────────────────────────────────────────────────

/** Texture lông xám trung tính, tileable — màu thật lấy từ material.color */
const furTexture = (() => {
  const S = 128;
  const [c, ctx] = makeCanvas(S);
  ctx.fillStyle = "rgb(215,215,215)";
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    const len = rand(3, 8), a = Math.PI / 2 + rand(-0.4, 0.4);
    const l = Math.random() < 0.5 ? rand(165, 200) : rand(230, 255);
    ctx.strokeStyle = `rgba(${l},${l},${l},0.55)`;
    ctx.lineWidth = rand(0.6, 1.3);
    // vẽ lặp ở 9 ô để texture liền mạch khi lặp lại
    for (let ox = -S; ox <= S; ox += S)
      for (let oy = -S; oy <= S; oy += S) {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len);
        ctx.stroke();
      }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
})();

const RABBIT_COATS = {
  white: { main: 0xf3eee7, light: 0xffffff, innerEar: 0xe9a6ac, nose: 0xd98c95, eye: 0x2a0d0d },
  agouti: { main: 0x8a6f57, light: 0xdccab3, innerEar: 0xc98f8a, nose: 0x6b4a42, eye: 0x120806 },
  cream: { main: 0xdcbb90, light: 0xf7ecd9, innerEar: 0xe3a09c, nose: 0xb57c70, eye: 0x1a0c08 },
  grey: { main: 0x85818a, light: 0xe8e5ea, innerEar: 0xcf9aa0, nose: 0x5c4b50, eye: 0x100808 },
};

/** Hình học dùng chung giữa các con thỏ (tiết kiệm bộ nhớ GPU) */
const RabbitGeo = (() => {
  const sphere = new THREE.SphereGeometry(1, 20, 16);

  // Thân: sphere biến dạng — mông to tròn, ngực thon, bụng hơi phẳng
  const torso = new THREE.SphereGeometry(1, 28, 20);
  {
    const p = torso.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const rear = Math.max(0, -z);
      x *= 1 + rear * 0.28;
      y *= 1 + rear * 0.22 - Math.max(0, z) * 0.12;
      if (y < -0.55) y = -0.55 + (y + 0.55) * 0.45;
      y += rear * rear * 0.12; // lưng cong lên phía sau
      p.setXYZ(i, x, y, z);
    }
    torso.computeVertexNormals();
  }

  // Tai: dài, gốc hẹp, mặt trước khum phẳng
  const makeEar = (sx, sy, sz, dz) => {
    const g = new THREE.SphereGeometry(1, 18, 14);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const baseNarrow = y < -0.3 ? 1 - (-0.3 - y) * 0.6 : 1;
      const tipRound = y > 0.6 ? 1 - (y - 0.6) * 0.5 : 1;
      x *= baseNarrow * tipRound;
      if (z > 0) z *= 0.25 + Math.abs(x) * 0.6;
      p.setXYZ(i, x, y, z);
    }
    g.scale(sx, sy, sz);
    g.translate(0, sy * 0.95, dz);
    g.computeVertexNormals();
    return g;
  };

  return {
    sphere,
    torso,
    ear: makeEar(0.062, 0.19, 0.03, 0),
    innerEar: makeEar(0.042, 0.155, 0.012, 0.014),
    leg: new THREE.CylinderGeometry(0.045, 0.036, 0.2, 10),
    eye: new THREE.SphereGeometry(1, 16, 12),
    shadow: new THREE.PlaneGeometry(1, 1),
    hit: new THREE.SphereGeometry(0.62, 8, 6),
  };
})();

const shadowMat = new THREE.MeshBasicMaterial({ map: TEX.shadow, transparent: true, depthWrite: false, opacity: 0.85 });
const whiskerMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 });

function buildRabbitRig(coatName) {
  const coat = RABBIT_COATS[coatName];
  const furMain = new THREE.MeshStandardMaterial({ color: coat.main, map: furTexture, bumpMap: furTexture, bumpScale: 0.012, roughness: 0.95 });
  const furLight = new THREE.MeshStandardMaterial({ color: coat.light, map: furTexture, bumpMap: furTexture, bumpScale: 0.012, roughness: 0.95 });
  const innerEarMat = new THREE.MeshStandardMaterial({ color: coat.innerEar, roughness: 0.6, emissive: coat.innerEar, emissiveIntensity: 0.08 });
  const noseMat = new THREE.MeshStandardMaterial({ color: coat.nose, roughness: 0.4 });
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: coat.eye, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  /** Tạo mesh ellipsoid từ sphere dùng chung */
  const blob = (parent, mat, [sx, sy, sz], [x, y, z], geo = RabbitGeo.sphere) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  /** Group đặt tại pivot p (toạ độ theo parent) */
  const pivot = (parent, [x, y, z]) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };

  const root = new THREE.Group();
  const shadow = new THREE.Mesh(RabbitGeo.shadow, shadowMat.clone());
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(0.75, 1.15, 1);
  shadow.position.set(0, 0.012, -0.02);
  root.add(shadow);

  const lift = pivot(root, [0, 0, 0]);
  const HIP = [0, 0.22, -0.2];
  const body = pivot(lift, HIP);
  const off = ([x, y, z]) => [x - HIP[0], y - HIP[1], z - HIP[2]]; // toạ độ root → toạ độ body

  // Thân
  blob(body, furMain, [0.3, 0.28, 0.42], off([0, 0.33, -0.08]), RabbitGeo.torso);
  [-1, 1].forEach((s) => blob(body, furMain, [0.16, 0.2, 0.23], off([s * 0.16, 0.29, -0.22]))); // đùi sau
  blob(body, furMain, [0.2, 0.22, 0.2], off([0, 0.34, 0.19])); // ngực
  blob(body, furLight, [0.17, 0.12, 0.3], off([0, 0.18, 0.02])); // bụng
  blob(body, furMain, [0.14, 0.15, 0.14], off([0, 0.5, 0.26])); // cổ

  // Đầu
  const head = pivot(body, off([0, 0.56, 0.3]));
  blob(head, furMain, [0.15, 0.145, 0.185], [0, 0.05, 0.07]); // sọ
  [-1, 1].forEach((s) => blob(head, furMain, [0.085, 0.085, 0.09], [s * 0.075, -0.005, 0.13])); // má
  blob(head, furLight, [0.08, 0.065, 0.075], [0, -0.025, 0.2]); // mõm
  const nose = blob(head, noseMat, [0.022, 0.015, 0.012], [0, 0.005, 0.27]);
  [-1, 1].forEach((s) => {
    const eye = blob(head, eyeMat, [0.04, 0.042, 0.036], [s * 0.103, 0.075, 0.125], RabbitGeo.eye);
    eye.rotation.y = s * 0.9;
    blob(head, shineMat, [0.011, 0.011, 0.011], [s * 0.128, 0.093, 0.148]);
    blob(head, furLight, [0.03, 0.012, 0.03], [s * 0.1, 0.118, 0.125]); // mí trên sáng màu
  });
  // Ria mép
  {
    const pts = [];
    [-1, 1].forEach((s) => {
      for (let k = 0; k < 4; k++) {
        pts.push(s * 0.05, -0.02, 0.235, s * rand(0.24, 0.3), -0.05 + k * 0.03 + rand(-0.01, 0.01), rand(0.16, 0.26));
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    head.add(new THREE.LineSegments(g, whiskerMat));
  }
  // Tai
  const ears = [-1, 1].map((s) => {
    const ear = pivot(head, [s * 0.055, 0.16, 0.02]);
    ear.add(new THREE.Mesh(RabbitGeo.ear, furMain));
    ear.add(new THREE.Mesh(RabbitGeo.innerEar, innerEarMat));
    ear.userData.side = s;
    return ear;
  });

  // Chân trước
  const frontLegs = [-1, 1].map((s) => {
    const leg = pivot(body, off([s * 0.1, 0.24, 0.25]));
    const l = new THREE.Mesh(RabbitGeo.leg, furMain);
    l.position.y = -0.1;
    leg.add(l);
    blob(leg, furLight, [0.048, 0.032, 0.07], [0, -0.21, 0.03]);
    return leg;
  });
  // Chân sau (bàn chân dài đặc trưng của thỏ)
  const hindLegs = [-1, 1].map((s) => {
    const leg = pivot(body, off([s * 0.17, 0.26, -0.2]));
    blob(leg, furMain, [0.07, 0.1, 0.12], [0, -0.13, -0.02]);
    blob(leg, furLight, [0.055, 0.034, 0.16], [0, -0.225, 0.07]);
    return leg;
  });
  // Đuôi bông
  const tail = pivot(body, off([0, 0.42, -0.47]));
  blob(tail, furLight, [0.085, 0.08, 0.075], [0, 0, 0]);
  blob(tail, furLight, [0.06, 0.06, 0.06], [0.03, 0.035, -0.02]);
  blob(tail, furLight, [0.06, 0.055, 0.06], [-0.03, 0.03, -0.015]);

  // Vùng chạm (invisible)
  const hit = new THREE.Mesh(RabbitGeo.hit, new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.4;
  root.add(hit);

  return { root, shadow, lift, body, head, nose, ears, frontLegs, hindLegs, tail, hit };
}

/** Kiểm tra vị trí hợp lệ cho thỏ trên đảo */
function isWalkable(x, z, margin = 0.3) {
  const d = Math.hypot(x, z);
  if (d < 1.6 || d > R - 0.8) return false;
  if (isInWater(x, z, 0.35 + margin)) return false;
  return obstacles.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + margin);
}

const rabbits = [];

/**
 * Rabbit = rig + máy trạng thái.
 * States: idle → (graze | alert | turn → hop* → idle) ; binky khi được chạm.
 */
class Rabbit {
  constructor(coat, x, z, scale) {
    this.rig = buildRabbitRig(coat);
    this.rig.root.scale.setScalar(scale);
    this.rig.hit.userData.rabbit = this;
    this.scale = scale;
    this.pos = new THREE.Vector2(x, z);
    this.yaw = Math.random() * TAU;
    this.target = null;
    this.hop = null;
    this.state = "idle";
    this.timer = rand(0.5, 2.5);
    this.look = { yaw: 0, pitch: 0, next: 0 };
    this.earTwitch = [0, 0];
    this.pose = { bodyPitch: 0, headPitch: 0, headYaw: 0, stand: 0, lift: 0, kick: 0, reach: 0, earBack: 0, roll: 0 };
    this.seed = Math.random() * 100;
    islandGroup.add(this.rig.root);
  }

  setState(name, duration = 0) {
    this.state = name;
    this.timer = duration;
  }

  /** Chọn điểm đến ngẫu nhiên, đường đi không cắt qua hồ/vật cản, không trùng con khác */
  pickTarget() {
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * TAU, d = rand(1.9, R - 1.0);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const dist = Math.hypot(x - this.pos.x, z - this.pos.y);
      if (dist < 1.2 || dist > 5 || !isWalkable(x, z)) continue;
      let clear = true;
      for (let k = 1; k <= 8 && clear; k++) {
        const t = k / 8;
        clear = isWalkable(lerp(this.pos.x, x, t), lerp(this.pos.y, z, t), 0.1);
      }
      if (!clear) continue;
      const crowded = rabbits.some((r) => r !== this && r.target && Math.hypot(r.target.x - x, r.target.y - z) < 1.2);
      if (crowded) continue;
      return new THREE.Vector2(x, z);
    }
    return null;
  }

  decideNext() {
    const r = Math.random();
    if (r < 0.3) this.setState("graze", rand(2, 4.5));
    else if (r < 0.42) this.setState("alert", rand(1.6, 2.6));
    else {
      this.target = this.pickTarget();
      if (this.target) this.setState("turn");
      else this.setState("idle", rand(0.8, 1.6));
    }
  }

  startHop() {
    const toT = new THREE.Vector2(this.target.x - this.pos.x, this.target.y - this.pos.y);
    const remain = toT.length();
    if (remain < 0.15) return false;
    const len = Math.min(remain, rand(0.42, 0.58) * this.scale);
    // lái nhẹ về hướng mục tiêu mỗi cú nhảy
    const desired = Math.atan2(toT.x, toT.y);
    this.yaw += angleDelta(this.yaw, desired) * 0.7;
    const end = new THREE.Vector2(this.pos.x + Math.sin(this.yaw) * len, this.pos.y + Math.cos(this.yaw) * len);
    if (!isWalkable(end.x, end.y, 0.05)) return false;
    this.hop = { from: this.pos.clone(), to: end, t: 0, dur: rand(0.34, 0.42), height: rand(0.16, 0.24) * this.scale };
    this.setState("hop");
    return true;
  }

  /** Nhảy "binky" vui vẻ khi được chạm vào */
  binky() {
    if (this.state === "binky") return;
    this.hop = { from: this.pos.clone(), to: this.pos.clone(), t: 0, dur: 0.8, height: 0.75 * this.scale, twist: Math.random() < 0.5 ? -1 : 1 };
    this.setState("binky");
    const world = new THREE.Vector3();
    this.rig.head.getWorldPosition(world);
    spawnHearts(world);
  }

  update(dt, time) {
    const P = this.pose;
    const tgt = { bodyPitch: 0, headPitch: 0, headYaw: 0, stand: 0, lift: 0, kick: 0, reach: 0, earBack: 0, roll: 0 };
    let damp = 8;
    this.timer -= dt;

    // Đầu ngó nghiêng tự nhiên
    if (time > this.look.next) {
      this.look.yaw = rand(-0.6, 0.6);
      this.look.pitch = rand(-0.15, 0.15);
      this.look.next = time + rand(0.8, 2.2);
    }

    switch (this.state) {
      case "idle":
        tgt.headYaw = this.look.yaw;
        tgt.headPitch = this.look.pitch;
        if (this.timer <= 0) this.decideNext();
        break;

      case "graze": {
        const chew = Math.sin(time * 16) * 0.035;
        tgt.bodyPitch = 0.12;
        tgt.headPitch = 0.85 + chew;
        tgt.headYaw = Math.sin(time * 0.7 + this.seed) * 0.25;
        if (this.timer <= 0) this.setState("idle", rand(0.6, 1.8));
        break;
      }

      case "alert": // đứng thẳng trên 2 chân sau, dỏng tai
        tgt.stand = 1;
        tgt.bodyPitch = -0.95;
        tgt.headPitch = 0.75;
        tgt.headYaw = Math.sin(time * 1.6 + this.seed) * 0.7;
        tgt.earBack = -0.2;
        damp = 6;
        if (this.timer <= 0) this.setState("idle", rand(0.4, 1.2));
        break;

      case "turn": {
        const desired = Math.atan2(this.target.x - this.pos.x, this.target.y - this.pos.y);
        const dlt = angleDelta(this.yaw, desired);
        const step = Math.sign(dlt) * Math.min(Math.abs(dlt), 3.2 * dt);
        this.yaw += step;
        tgt.headYaw = clamp(dlt, -0.5, 0.5); // đầu quay trước, thân theo sau
        if (Math.abs(dlt) < 0.12 && !this.startHop()) this.setState("idle", rand(0.5, 1.5));
        break;
      }

      case "pause":
        tgt.bodyPitch = 0.05;
        if (this.timer <= 0) {
          if (!this.target || !this.startHop()) {
            this.target = null;
            this.setState("idle", rand(1, 3));
          }
        }
        break;

      case "hop":
      case "binky": {
        const h = this.hop;
        h.t += dt / h.dur;
        const t = Math.min(h.t, 1);
        const e = t * t * (3 - 2 * t);
        this.pos.set(lerp(h.from.x, h.to.x, e), lerp(h.from.y, h.to.y, e));
        const arc = Math.sin(Math.PI * t);
        tgt.lift = arc * h.height;
        tgt.bodyPitch = -0.32 * Math.sin(TAU * t); // bật: ngẩng, đáp: chúc xuống
        tgt.kick = Math.sin(Math.PI * clamp(t * 1.5, 0, 1)) * 1.15; // đạp chân sau
        tgt.reach = arc * 0.9; // duỗi chân trước
        tgt.earBack = arc * 0.45;
        damp = 30;
        if (this.state === "binky") {
          tgt.roll = Math.sin(TAU * t) * 0.5 * h.twist;
          tgt.headYaw = Math.sin(TAU * 2 * t) * 0.6;
          this.yawOffset = Math.sin(Math.PI * t) * 0.8 * h.twist;
        }
        if (h.t >= 1) {
          this.yawOffset = 0;
          if (this.state === "binky") this.setState("idle", rand(0.8, 1.5));
          else if (this.target && this.pos.distanceTo(this.target) > 0.2) this.setState("pause", rand(0.04, 0.16));
          else {
            this.target = null;
            this.setState("idle", rand(1.2, 3.5));
          }
        }
        break;
      }
    }

    // Giảm chấn mượt về tư thế đích
    const k = 1 - Math.exp(-damp * dt);
    for (const key in P) P[key] += (tgt[key] - P[key]) * k;

    this.applyPose(time);
  }

  applyPose(time) {
    const { rig, pose: P } = this;
    const gy = groundHeight(this.pos.x, this.pos.y) + (onPath(this.pos.x, this.pos.y) ? 0.05 : 0);
    rig.root.position.set(this.pos.x, gy, this.pos.y);
    rig.root.rotation.y = this.yaw + (this.yawOffset || 0);

    rig.lift.position.y = P.lift / this.scale + P.stand * 0.05;
    rig.body.rotation.x = P.bodyPitch;
    rig.body.rotation.z = P.roll;
    rig.head.rotation.set(P.headPitch - P.bodyPitch * 0.35, P.headYaw, 0);

    // chân sau bù góc thân để bàn chân vẫn bám đất khi đứng
    rig.hindLegs.forEach((l) => (l.rotation.x = -P.bodyPitch * (0.6 + P.stand * 0.4) + P.kick));
    const standTuck = P.stand * 0.9; // khi đứng: co chân trước trước ngực
    rig.frontLegs.forEach((l) => (l.rotation.x = -P.reach - standTuck - P.bodyPitch * (1 - P.stand) * 0.8));

    // Tai: nghiêng ra sau, co giật ngẫu nhiên từng bên
    rig.ears.forEach((ear, i) => {
      if (Math.random() < 0.004) this.earTwitch[i] = 1;
      this.earTwitch[i] *= 0.9;
      const s = ear.userData.side;
      ear.rotation.set(-0.28 - P.earBack + this.earTwitch[i] * 0.35, s * (0.35 + this.earTwitch[i] * 0.4), -s * 0.12);
    });

    // Mũi phập phồng, đuôi ngoe nguẩy
    const twitch = Math.max(0, Math.sin(time * 18 + this.seed)) * 0.25;
    rig.nose.scale.set(0.022 * (1 + twitch * 0.3), 0.015 * (1 + twitch), 0.012);
    rig.tail.rotation.x = Math.sin(time * 3 + this.seed) * 0.12 + P.kick * 0.3;

    // Bóng tiếp xúc
    const h = P.lift;
    const sh = 1 / (1 + h * 3);
    rig.shadow.scale.set(0.75 * sh, 1.15 * sh, 1);
    rig.shadow.material.opacity = 0.85 * sh;
  }
}

(() => {
  const coats = isMobile ? ["white", "agouti", "white", "cream"] : ["white", "agouti", "white", "cream", "grey"];
  coats.forEach((coat) => {
    let x = 0, z = 0;
    for (let i = 0; i < 50; i++) {
      const a = Math.random() * TAU, d = rand(2.2, 6.5);
      x = Math.cos(a) * d;
      z = Math.sin(a) * d;
      if (isWalkable(x, z) && rabbits.every((r) => r.pos.distanceTo(new THREE.Vector2(x, z)) > 1.3)) break;
    }
    rabbits.push(new Rabbit(coat, x, z, rand(1.3, 1.5)));
  });
})();

const rabbitHitMeshes = rabbits.map((r) => r.rig.hit);

function updateRabbits(dt, time) {
  rabbits.forEach((r) => r.update(dt, time));
}

// ─────────────────────────────────────────────────────────────────────
// 5b. COMPANION — Chú Cuội: nhân vật AI đi qua đi lại gần gốc cây
//   Chạm vào chú → mở hộp thoại (components/CompanionPanel.jsx) hỏi tâm trạng rồi đọc thư.
//   Cầu nối với React: handlers.onCompanionOpen + API companionSetTalking / companionFocusCamera / companionRelease.
// ─────────────────────────────────────────────────────────────────────
const companionNpc = (() => {
  // Tìm một cung tròn đi được quanh gốc cây (tránh hồ, đá, đèn) để chú đi tới đi lui trên đó
  const RADII = [2.8, 3.2, 2.5];
  let arc = null;
  for (const radius of RADII) {
    for (let k = 0; k < 13 && !arc; k++) {
      const pref = Math.PI * 1.1 + k * 0.5;
      const ok = (a) => isWalkable(Math.cos(a) * radius, Math.sin(a) * radius, 0.2);
      if (!ok(pref)) continue;
      let lo = pref, hi = pref;
      while (pref - lo < 0.6 && ok(lo - 0.05)) lo -= 0.05;
      while (hi - pref < 0.6 && ok(hi + 0.05)) hi += 0.05;
      if (hi - lo >= 0.7) arc = { radius, lo, hi };
    }
    if (arc) break;
  }
  if (!arc) return null; // không có chỗ đi: bỏ qua nhân vật, phần còn lại của cảnh không bị ảnh hưởng

  // ── Chú Cuội phong cách hoạt hình: đầu to, má hồng, mắt cười, khăn đóng nâu, áo nâu, thắt lưng đỏ,
  //    quần túm, chân đất, tay trái cầm chiếc lá đa khổng lồ che trên đầu, tay phải vẫy chào.
  //    Viền nâu đậm = "vỏ ngược" (back-face hull) quanh từng khối.
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });
  const soft = (color) => mat(color, { flatShading: false, roughness: 0.7 });
  const skin = soft(0xf6c79b);
  const jacket = mat(0x6e4630);
  const trim = mat(0xd9b08a);
  const pants = mat(0x3d2517);
  const bandMat = mat(0x9a5f3a);
  const hairMat = mat(0x2a170e);
  const sashMat = mat(0xb8302a);
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x3a1209, side: THREE.BackSide });
  const root = new THREE.Group();

  const outline = (mesh, s = 1.07) => {
    const o = new THREE.Mesh(mesh.geometry, inkMat);
    o.scale.setScalar(s);
    mesh.add(o);
    return mesh;
  };
  const cyl = (rt, rb, h, m, seg = 12) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  const ball = (r, m, sx = 1, sy = 1, sz = 1) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m);
    b.scale.set(sx, sy, sz);
    return b;
  };
  const ring = (r, tube, m, y) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 18), m);
    t.rotation.x = Math.PI / 2;
    t.position.y = y;
    return t;
  };

  // Chân: quần túm nâu đậm + gấu quần + cẳng chân + bàn chân trần
  const makeLeg = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.58, 0);
    const pant = outline(cyl(0.15, 0.17, 0.34, pants), 1.09);
    pant.position.y = -0.17;
    pivot.add(pant, ring(0.165, 0.03, bandMat, -0.34));
    const calf = outline(cyl(0.065, 0.06, 0.14, skin), 1.15);
    calf.position.y = -0.41;
    const foot = outline(ball(0.09, skin, 1, 0.55, 1.6), 1.1);
    foot.position.set(0, -0.52, 0.06);
    pivot.add(calf, foot);
    root.add(pivot);
    return pivot;
  };
  const legL = makeLeg(-0.13);
  const legR = makeLeg(0.13);

  // Thân: quần ngoài + áo nâu hở ngực + viền be + thắt lưng đỏ
  const body = new THREE.Group();
  root.add(body);
  const hips = outline(cyl(0.24, 0.27, 0.24, pants), 1.07);
  hips.position.y = 0.66;
  const tunic = outline(cyl(0.22, 0.27, 0.56, jacket), 1.07);
  tunic.position.y = 1.0;
  const neck = cyl(0.07, 0.08, 0.12, skin);
  neck.position.y = 1.32;
  body.add(hips, tunic, neck, ring(0.275, 0.022, trim, 0.73), ring(0.275, 0.055, sashMat, 0.78));
  // Ngực hở hình chữ V: tam giác da + hai viền be dọc mép áo
  const vShape = new THREE.Shape();
  vShape.moveTo(-0.1, 1.28);
  vShape.lineTo(0.1, 1.28);
  vShape.lineTo(0, 0.92);
  vShape.closePath();
  const chest = new THREE.Mesh(new THREE.ShapeGeometry(vShape), skin);
  chest.position.z = 0.243;
  body.add(chest);
  [-1, 1].forEach((side) => {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.38, 0.016), trim);
    lapel.position.set(side * 0.052, 1.1, 0.246);
    lapel.rotation.z = -side * 0.27;
    body.add(lapel);
  });

  // Tay áo ngắn + viền be ở khuỷu + bàn tay. Mỗi tay: shoulder → elbow
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.27, 1.2, 0);
    const pad = outline(ball(0.1, jacket), 1.1);
    const upper = outline(cyl(0.075, 0.07, 0.26, jacket), 1.1);
    upper.position.y = -0.13;
    const elbow = new THREE.Group();
    elbow.position.y = -0.26;
    const fore = outline(cyl(0.055, 0.05, 0.24, skin), 1.12);
    fore.position.y = -0.12;
    const hand = outline(ball(0.075, skin), 1.12);
    hand.position.y = -0.26;
    elbow.add(ring(0.078, 0.022, trim, 0), fore, hand);
    shoulder.add(pad, upper, elbow);
    body.add(shoulder);
    return { shoulder, elbow, hand };
  };

  // Tay trái (bên trái người xem): gập khuỷu cầm cuống lá
  const armL = makeArm(-1);
  armL.shoulder.rotation.z = -0.45;
  armL.elbow.rotation.x = -1.7;

  // Tay phải: giơ lên vẫy, bàn tay xòe 4 ngón + ngón cái
  const armR = makeArm(1);
  armR.shoulder.rotation.z = 1.35;
  armR.elbow.rotation.z = 1.0;
  for (let i = 0; i < 4; i++) {
    const f = outline(cyl(0.017, 0.015, 0.08, skin, 8), 1.25);
    f.position.set(-0.045 + i * 0.03, -0.33 - (i === 1 || i === 2 ? 0.012 : 0), 0);
    f.rotation.z = (i - 1.5) * 0.12;
    armR.elbow.add(f);
  }
  const thumb = outline(cyl(0.017, 0.015, 0.06, skin, 8), 1.25);
  thumb.position.set(0.06, -0.27, 0);
  thumb.rotation.z = -0.9;
  armR.elbow.add(thumb);

  // Lá đa khổng lồ (hình trái tim, đầu nhọn là cuống) + gân lá. leafRig xoay quanh bàn tay cầm.
  const leafRig = new THREE.Group();
  leafRig.position.set(-0.37, 1.0, 0.26); // = vị trí bàn tay trái khi gập khuỷu
  body.add(leafRig);
  const stemTop = new THREE.Vector3(0.09, 0.95, -0.24); // đỉnh cuống, tính từ bàn tay
  const stemLen = stemTop.length();
  const stem = cyl(0.022, 0.03, stemLen, mat(0x8aa14a), 6);
  stem.position.copy(stemTop).multiplyScalar(0.5);
  stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), stemTop.clone().normalize());
  leafRig.add(stem);
  const leafPivot = new THREE.Group();
  leafPivot.position.copy(stemTop);
  leafPivot.rotation.set(0.12, 0, 0.16);
  leafRig.add(leafPivot);
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(-0.12, 0.18, -0.55, 0.35, -0.52, 0.72);
  leafShape.bezierCurveTo(-0.5, 1.05, -0.12, 1.2, 0, 0.98);
  leafShape.bezierCurveTo(0.12, 1.2, 0.5, 1.05, 0.52, 0.72);
  leafShape.bezierCurveTo(0.55, 0.35, 0.12, 0.18, 0, 0);
  const leafGeo = new THREE.ExtrudeGeometry(leafShape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1, curveSegments: 18 });
  const leaf = new THREE.Mesh(leafGeo, soft(0x2e7d46));
  leaf.material.side = THREE.DoubleSide;
  const leafEdge = new THREE.Mesh(leafGeo, new THREE.MeshBasicMaterial({ color: 0x3a1209 }));
  leafEdge.scale.set(1.07, 1.05, 1);
  leafEdge.position.set(0, -0.01, -0.02);
  leafPivot.add(leafEdge, leaf);
  const veinMat = new THREE.MeshBasicMaterial({ color: 0xcfe08a });
  const mid = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.92, 0.006), veinMat);
  mid.position.set(0, 0.5, 0.045);
  leafPivot.add(mid);
  [0.28, 0.48, 0.68].forEach((y) => {
    [-1, 1].forEach((s) => {
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.014, 0.006), veinMat);
      v.position.set(s * 0.14, y + 0.09, 0.045);
      v.rotation.z = s * 0.62;
      leafPivot.add(v);
    });
  });

  // Đầu: to, mắt cười ∩ ∩, lông mày, má hồng, miệng cười há, tai, tóc + búi, khăn đóng có nút buộc
  const head = new THREE.Group();
  head.position.y = 1.62;
  body.add(head);
  head.add(outline(ball(0.3, skin), 1.05));
  const darkLine = new THREE.MeshBasicMaterial({ color: 0x2a120a });
  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 6, 14, Math.PI), darkLine);
    eye.position.set(s * 0.11, 0.04, 0.278);
    eye.rotation.y = s * 0.35;
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.022, 0.02), hairMat);
    brow.position.set(s * 0.115, 0.135, 0.262);
    brow.rotation.set(0, s * 0.35, s * 0.12);
    const cheek = ball(0.075, mat(0xe2634a, { flatShading: false }), 1, 1, 0.3);
    cheek.position.set(s * 0.19, -0.08, 0.213);
    cheek.rotation.y = s * 0.7;
    const ear = outline(ball(0.06, skin, 0.6, 1, 1), 1.12);
    ear.position.set(s * 0.3, 0.0, 0);
    const burn = ball(0.06, hairMat, 0.7, 1.4, 0.7);
    burn.position.set(s * 0.265, 0.02, 0.1);
    head.add(eye, brow, cheek, ear, burn);
  });
  const nose = ball(0.03, skin);
  nose.position.set(0, -0.02, 0.295);
  const mouth = ball(0.07, mat(0x6e1812, { flatShading: false }), 1.1, 0.85, 0.4);
  mouth.position.set(0, -0.11, 0.255);
  const tongue = ball(0.04, mat(0xe8707a, { flatShading: false }), 1.2, 0.6, 0.3);
  tongue.position.set(0, -0.14, 0.275);
  head.add(nose, mouth, tongue);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.315, 16, 10, 0, TAU, 0, Math.PI * 0.52), hairMat);
  hair.rotation.x = -0.45;
  const bun = outline(ball(0.11, hairMat), 1.08);
  bun.position.set(0, 0.36, -0.12);
  const bunTop = ball(0.05, hairMat);
  bunTop.position.set(0, 0.47, -0.12);
  head.add(hair, bun, bunTop);

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.045, 8, 24), bandMat);
  band.rotation.x = Math.PI / 2 - 0.12;
  band.position.y = 0.15;
  head.add(band);
  const bandTails = new THREE.Group(); // nút buộc khăn ở bên phải đầu, hai dải bay phấp phới
  bandTails.position.set(0.28, 0.14, -0.06);
  bandTails.add(ball(0.07, bandMat));
  [[-0.7, 0.28], [-1.05, 0.22]].forEach(([rz, len]) => {
    const tail = new THREE.Group();
    tail.rotation.z = rz;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, len, 0.015), bandMat);
    strip.position.y = -len / 2;
    tail.add(strip);
    bandTails.add(tail);
  });
  head.add(bandTails);

  // Nút thắt lưng đỏ với hai dải rủ xuống bên hông
  const sashTails = new THREE.Group();
  sashTails.position.set(0.1, 0.78, 0.27);
  sashTails.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.05), sashMat));
  [[-0.15, 0.32], [0.22, 0.26]].forEach(([rz, len]) => {
    const tail = new THREE.Group();
    tail.rotation.z = rz;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.07, len, 0.015), sashMat);
    strip.position.y = -len / 2 - 0.03;
    tail.add(strip);
    sashTails.add(tail);
  });
  body.add(sashTails);

  // Ánh sáng ấm nhẹ quanh nhân vật
  const warm = new THREE.PointLight(0xffd9a0, 0.5, 4);
  warm.position.set(0, 1.9, 0.9);
  root.add(warm);

  // Bóng đổ dưới chân
  const [shadowCanvas, sctx] = makeCanvas(64);
  const grd = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, "rgba(0,0,0,0.45)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  sctx.fillStyle = grd;
  sctx.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Bong bóng thoại: gợi ý "chạm vào mình nhé"
  const [bc, bctx] = makeCanvas(128);
  bctx.fillStyle = "rgba(255,255,255,0.95)";
  bctx.beginPath();
  bctx.moveTo(24, 14); bctx.lineTo(104, 14); bctx.quadraticCurveTo(116, 14, 116, 26);
  bctx.lineTo(116, 66); bctx.quadraticCurveTo(116, 78, 104, 78); bctx.lineTo(70, 78);
  bctx.lineTo(56, 100); bctx.lineTo(52, 78); bctx.lineTo(24, 78);
  bctx.quadraticCurveTo(12, 78, 12, 66); bctx.lineTo(12, 26); bctx.quadraticCurveTo(12, 14, 24, 14);
  bctx.fill();
  bctx.fillStyle = "#e0903a";
  [44, 64, 84].forEach((x) => { bctx.beginPath(); bctx.arc(x, 46, 7, 0, TAU); bctx.fill(); });
  const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, depthWrite: false }));
  bubble.scale.set(0.8, 0.8, 1);
  bubble.position.y = 3.35;
  root.add(bubble);

  // Vùng chạm vô hình, to hơn thân người để dễ bấm trên điện thoại
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 3.2, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 1.6;
  root.add(hit);

  root.scale.setScalar(isMobile ? 1.5 : 1.2); // đảo nhìn từ xa khá nhỏ: phóng to để dễ thấy và dễ chạm
  islandGroup.add(root);

  const npc = {
    root, hit, arc, legL, legR, armL, armR, body, head, lantern: leafRig, bandTails, sashTails, bubble, shadow,
    u: 0.5, dir: 1, state: "walk", timer: 0, yaw: 0, phase: 0, moving: 0,
  };
  shadow.scale.setScalar(1.1);
  return npc;
})();

const COMPANION_SPEED = 0.5; // đơn vị / giây dọc cung đi

function updateCompanion(dt, time) {
  const n = companionNpc;
  if (!n) return;
  const { arc } = n;

  let wantYaw = n.yaw;
  let walking = false;

  if (n.state === "walk") {
    const arcLen = arc.radius * (arc.hi - arc.lo);
    n.u += (n.dir * COMPANION_SPEED * dt) / arcLen;
    walking = true;
    if (n.u >= 1 || n.u <= 0) {
      n.u = clamp(n.u, 0, 1);
      n.state = "pause";
      n.timer = rand(1.3, 2.6);
    }
  } else if (n.state === "pause") {
    n.timer -= dt;
    if (n.timer <= 0) {
      n.dir *= -1; // quay lại đi ngược chiều
      n.state = "walk";
    }
  }

  const angle = lerp(arc.lo, arc.hi, n.u);
  const x = Math.cos(angle) * arc.radius;
  const z = Math.sin(angle) * arc.radius;
  n.root.position.set(x, groundHeight(x, z), z);

  if (n.state === "talk") {
    // Quay mặt về phía người chơi
    const w = n.root.getWorldPosition(new THREE.Vector3());
    wantYaw = Math.atan2(camera.position.x - w.x, camera.position.z - w.z) - islandGroup.rotation.y;
  } else if (n.state === "pause") {
    wantYaw = Math.atan2(-x, -z); // ngoảnh nhìn gốc cây
  } else {
    // Hướng đi = tiếp tuyến cung tròn
    wantYaw = Math.atan2(-Math.sin(angle) * n.dir, Math.cos(angle) * n.dir);
  }
  n.yaw += angleDelta(n.yaw, wantYaw) * (1 - Math.exp(-6 * dt));
  n.root.rotation.y = n.yaw;

  // Dáng đi: chân/tay đánh ngược nhau, thân nhún nhẹ; đứng yên thì mềm mại về tư thế nghỉ
  n.moving += ((walking ? 1 : 0) - n.moving) * (1 - Math.exp(-8 * dt));
  n.phase += dt * COMPANION_SPEED * 7.5 * n.moving;
  const swing = Math.sin(n.phase) * 0.6 * n.moving;
  n.legL.rotation.x = swing;
  n.legR.rotation.x = -swing;
  // Tay phải vẫy chào (nhanh hơn khi đang trò chuyện); tay trái giữ lá
  const waveSpeed = n.state === "talk" ? 7 : 4.5;
  n.armR.elbow.rotation.z = 1.0 + Math.sin(time * waveSpeed) * 0.32;
  n.armR.shoulder.rotation.z = 1.35 + Math.sin(time * 1.7) * 0.05;
  n.body.position.y = Math.abs(Math.sin(n.phase)) * 0.05 * n.moving;
  n.head.rotation.z = Math.sin(time * 1.3) * 0.04;
  n.lantern.rotation.z = Math.sin(time * 1.6 + n.phase) * 0.045; // lá đa đung đưa
  n.lantern.rotation.x = Math.sin(time * 1.1) * 0.03;
  n.bandTails.rotation.z = Math.sin(time * 3.2 + n.phase) * 0.18 + n.moving * 0.25; // dải khăn bay
  n.bandTails.rotation.x = Math.sin(time * 2.4) * 0.1;
  n.sashTails.rotation.z = Math.sin(time * 2.6 + 1.3) * 0.12;

  // Bong bóng nhún nhẹ để mời gọi; ẩn khi đang trò chuyện
  n.bubble.visible = n.state !== "talk";
  n.bubble.position.y = 3.35 + Math.sin(time * 2.4) * 0.07;
}

/** Đang trò chuyện: chú đứng lại và quay mặt về phía camera. */
function setCompanionTalking(on) {
  if (!companionNpc) return;
  if (on) {
    companionNpc.state = "talk";
  } else if (companionNpc.state === "talk") {
    companionNpc.state = "pause";
    companionNpc.timer = rand(0.6, 1.2);
  }
}

// ─────────────────────────────────────────────────────────────────────
// 6. LANTERNS — lồng đèn lụa bay mang lời chúc
// ─────────────────────────────────────────────────────────────────────
const lanternsGroup = new THREE.Group();
scene.add(lanternsGroup);

const lanterns = [];
const interactiveObjects = [];

const wishList = [
  {
    text: "Chúc bạn xinh gái, học giỏi và sớm trở thành phiên bản mà mình theo đuổi",
    img: "/assets/1.jpg",
  },
  {
    text: "Hãy sống trọn vẹn mọi khoảnh khắc trong đời vì bạn xứng đáng với hạnh phúc mà mình theo đuổi",
    img: "/assets/2.jpg",
  },
  {
    text: "Sự tiêu cực vô hình là điều không ai tránh khỏi, <strong>Because everyone's mood kept getting worse</strong> có phải bạn nên đi ngủ sớm hơn :))",
    img: "/assets/3.jpg",
  },
  {
    text: "Mong bạn qua những phôi pha<br>Tìm trong gió cũ bài ca yên bình",
    img: "/assets/1.jpg",
  },
  {
    text: "Sau một ngày đẫy việc<br>Chúc bạn giấc lành!<br>Mình vô cùng sung sướng<br>Nếu bạn mơ thấy mình.",
    img: "/assets/2.jpg",
  },
  {
    text: "Mong cuộc đời nhẹ nhàng với bạn, và mong bạn dịu dàng hơn với cuộc đời",
    img: "/assets/3.jpg",
  },
];

/** Texture lụa: gradient, nan tre dọc, viền vàng, hoạ tiết tròn */
function createSilkTexture(top, mid, bottom) {
  const W = 256, H = 128;
  const [c, ctx] = makeCanvas(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(0.5, mid);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // nan dọc
  ctx.strokeStyle = "rgba(90,20,10,0.35)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const x = (i / 12) * W;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  // viền vàng trên/dưới
  ctx.fillStyle = "rgba(255,215,90,0.9)";
  ctx.fillRect(0, 12, W, 5);
  ctx.fillRect(0, H - 17, W, 5);
  // hoạ tiết tròn (mặt trăng / hoa) ở giữa
  ctx.strokeStyle = "rgba(255,225,120,0.85)";
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) {
    const x = (i + 0.5) * (W / 4), y = H / 2;
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, TAU);
    ctx.stroke();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 7, y + Math.sin(a) * 7, 4, 0, TAU);
      ctx.stroke();
    }
  }
  return new THREE.CanvasTexture(c);
}

const LANTERN_VARIANTS = [
  { tex: createSilkTexture("#ff5a4a", "#e02d3c", "#ff9f1c"), emissive: 0xff6a1a, glow: 0xffaa33, weight: 0.65 },
  { tex: createSilkTexture("#ffd166", "#ffb703", "#fb8500"), emissive: 0xffa21a, glow: 0xffd27a, weight: 0.2 },
  { tex: createSilkTexture("#ff9ec4", "#ef5d8f", "#ffb3a7"), emissive: 0xff5c8a, glow: 0xff9fc0, weight: 0.15 },
];
function pickVariant() {
  let r = Math.random();
  for (const v of LANTERN_VARIANTS) if ((r -= v.weight) <= 0) return v;
  return LANTERN_VARIANTS[0];
}

/** Hình dáng lồng đèn: tròn (mặc định), ông sao, cá chép — điểm nhấn đúng vibe Trung Thu */
const LANTERN_SHAPES = [
  { shape: "round", weight: 0.55 },
  { shape: "star", weight: 0.25 },
  { shape: "fish", weight: 0.2 },
];
function pickShape() {
  let r = Math.random();
  for (const s of LANTERN_SHAPES) if ((r -= s.weight) <= 0) return s.shape;
  return "round";
}

/** Texture vảy cá (dùng riêng cho lồng đèn cá chép) */
function createScaleTexture(top, mid, bottom) {
  const W = 256, H = 160;
  const [c, ctx] = makeCanvas(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(0.55, mid);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(120,40,10,0.4)";
  ctx.lineWidth = 1.4;
  const rr = 11;
  for (let row = 0, y = 6; y < H + rr; row++, y += rr * 0.85) {
    for (let x = (row % 2 ? rr : 0); x < W + rr; x += rr * 1.15) {
      ctx.beginPath();
      ctx.arc(x, y, rr, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "rgba(255,225,140,0.85)";
  ctx.fillRect(0, 8, W, 4);
  return new THREE.CanvasTexture(c);
}
const SCALE_TEXTURES = [
  createScaleTexture("#ff8a3d", "#ff5a3c", "#e0342f"),
  createScaleTexture("#ffd166", "#ffab26", "#ff7a1a"),
];

const STAR_SPIKES = 5, STAR_OUTER_R = 0.78, STAR_INNER_R = 0.32;
const STAR_OUTER_POINTS = Array.from({ length: STAR_SPIKES }, (_, i) => {
  const a = (i / STAR_SPIKES) * TAU - Math.PI / 2;
  return new THREE.Vector3(Math.cos(a) * STAR_OUTER_R, Math.sin(a) * STAR_OUTER_R, 0.05);
});

/** Hình học dùng chung cho mọi lồng đèn */
const LanternGeo = {
  body: new THREE.LatheGeometry(
    [[0.2, -0.72], [0.42, -0.62], [0.58, -0.35], [0.62, 0], [0.58, 0.35], [0.42, 0.62], [0.2, 0.72]].map(([x, y]) => new THREE.Vector2(x, y)),
    12,
  ),
  // Lồng đèn ông sao: ngôi sao 5 cánh dẹt, 2 mặt giấy bóng dán trên khung nan tre
  star: (() => {
    const s = new THREE.Shape();
    for (let i = 0; i < STAR_SPIKES * 2; i++) {
      const r = i % 2 === 0 ? STAR_OUTER_R : STAR_INNER_R;
      const a = (i / (STAR_SPIKES * 2)) * TAU - Math.PI / 2;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    }
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false, curveSegments: 1 });
  })(),
  starSpoke: new THREE.CylinderGeometry(0.015, 0.02, 1, 5),
  // Lồng đèn cá chép: thân thon dài, đuôi xoè
  fishBody: new THREE.LatheGeometry(
    [[0.02, -0.95], [0.22, -0.75], [0.4, -0.45], [0.46, -0.1], [0.42, 0.22], [0.48, 0.44], [0.32, 0.64], [0.14, 0.82], [0.02, 0.94]].map(
      ([x, y]) => new THREE.Vector2(x, y),
    ),
    14,
  ),
  fishTail: (() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.02);
    s.lineTo(-0.34, -0.46);
    s.lineTo(-0.06, -0.3);
    s.lineTo(0, -0.55);
    s.lineTo(0.06, -0.3);
    s.lineTo(0.34, -0.46);
    s.closePath();
    return new THREE.ShapeGeometry(s);
  })(),
  cap: new THREE.CylinderGeometry(0.24, 0.3, 0.12, 12),
  tassel: new THREE.ConeGeometry(0.07, 0.45, 8),
  string: new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4),
  hit: new THREE.SphereGeometry(1.6, 8, 8),
};
const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd36b, metalness: 0.6, roughness: 0.35, emissive: 0x6b4a00, emissiveIntensity: 0.4 });
const tasselMat = new THREE.MeshStandardMaterial({ color: 0xd90429, roughness: 0.7, emissive: 0x5a0010, emissiveIntensity: 0.5 });
const hitMat = new THREE.MeshBasicMaterial({ visible: false });

/** Gắn 1 thanh vàng (khung/nan) từ tâm swing tới điểm `to` */
function addSpoke(swing, to) {
  const spoke = new THREE.Mesh(LanternGeo.starSpoke, goldMat);
  const mid = to.clone().multiplyScalar(0.5);
  spoke.position.copy(mid);
  spoke.scale.y = to.length();
  spoke.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().normalize());
  swing.add(spoke);
}

function createLanternMesh() {
  const v = pickVariant();
  const shape = pickShape();
  const group = new THREE.Group();
  const swing = new THREE.Group(); // lắc lư riêng phần thân
  group.add(swing);

  const bodyMat = new THREE.MeshStandardMaterial({
    map: v.tex,
    emissiveMap: v.tex,
    emissive: v.emissive,
    emissiveIntensity: 0.9,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });

  if (shape === "star") {
    const body = new THREE.Mesh(LanternGeo.star, bodyMat);
    swing.add(body);
    STAR_OUTER_POINTS.forEach((p) => addSpoke(swing, p));
    const string = new THREE.Mesh(LanternGeo.string, goldMat);
    string.position.y = STAR_OUTER_R + 0.2;
    swing.add(string);
    const tassel = new THREE.Mesh(LanternGeo.tassel, tasselMat);
    tassel.position.y = -STAR_OUTER_R - 0.2;
    tassel.rotation.x = Math.PI;
    swing.add(tassel);
  } else if (shape === "fish") {
    const scaleTex = SCALE_TEXTURES[(Math.random() * SCALE_TEXTURES.length) | 0];
    const fishMat = new THREE.MeshStandardMaterial({
      map: scaleTex,
      emissiveMap: scaleTex,
      emissive: v.emissive,
      emissiveIntensity: 0.75,
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    const body = new THREE.Mesh(LanternGeo.fishBody, fishMat);
    swing.add(body);
    const tail = new THREE.Mesh(LanternGeo.fishTail, fishMat);
    tail.position.y = -0.95;
    swing.add(tail);
    [-1, 1].forEach((side) => {
      const fin = new THREE.Mesh(LanternGeo.fishTail, fishMat);
      fin.scale.set(0.55, 0.55, 0.55);
      fin.position.set(side * 0.38, -0.1, 0);
      fin.rotation.z = side * 1.1;
      swing.add(fin);
    });
    const string = new THREE.Mesh(LanternGeo.string, goldMat);
    string.position.y = 1.05;
    swing.add(string);
  } else {
    const body = new THREE.Mesh(LanternGeo.body, bodyMat);
    swing.add(body);
    [0.75, -0.75].forEach((y) => {
      const cap = new THREE.Mesh(LanternGeo.cap, goldMat);
      cap.position.y = y;
      swing.add(cap);
    });
    const string = new THREE.Mesh(LanternGeo.string, goldMat);
    string.position.y = -0.95;
    swing.add(string);
    const tassel = new THREE.Mesh(LanternGeo.tassel, tasselMat);
    tassel.position.y = -1.3;
    tassel.rotation.x = Math.PI;
    swing.add(tassel);
  }

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: v.glow, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(3.4, 3.4, 1);
  group.add(glow);

  const hitMesh = new THREE.Mesh(LanternGeo.hit, hitMat);
  group.add(hitMesh);
  return { group, swing, glow, hitMesh };
}

const lanternCount = isMobile ? 24 : 38;
for (let i = 0; i < lanternCount; i++) {
  const { group: lantern, swing, glow, hitMesh } = createLanternMesh();
  const radius = 10 + Math.random() * 24;
  const angle = Math.random() * TAU;
  lantern.position.set(Math.cos(angle) * radius, -1 + Math.random() * 30, Math.sin(angle) * radius);

  const wishIndex = Math.floor(Math.random() * wishList.length);
  lantern.userData = {
    speedY: 0.5 + Math.random() * 0.7, // đơn vị/giây (độc lập FPS)
    swingSpeed: 0.8 + Math.random() * 1.2,
    initialX: lantern.position.x,
    initialZ: lantern.position.z,
    wishIndex,
    wish: wishList[wishIndex].text,
    imgUrl: wishList[wishIndex].img,
    id: i,
    swing,
    glow,
  };
  lantern.scale.setScalar(0.75 + Math.random() * 0.5);
  hitMesh.userData.parentLantern = lantern;
  lanternsGroup.add(lantern);
  lanterns.push(lantern);
  interactiveObjects.push(hitMesh);
}

function updateLanterns(dt, time) {
  lanterns.forEach((l) => {
    const u = l.userData;
    l.position.y += u.speedY * dt;
    l.position.x = u.initialX + Math.sin(time * u.swingSpeed + u.id) * 0.4;
    l.position.z = u.initialZ + Math.cos(time * u.swingSpeed + u.id) * 0.4;
    u.swing.rotation.y += 0.3 * dt;
    u.swing.rotation.z = Math.sin(time * u.swingSpeed * 1.3 + u.id) * 0.08;
    // lửa nến lập loè
    const flicker = 0.85 + Math.sin(time * 7 + u.id * 3.1) * 0.08 + Math.sin(time * 12.3 + u.id) * 0.05;
    u.glow.material.opacity = 0.6 * flicker;
    if (l.position.y > 32) l.position.y = -4;
  });
}

// ─────────────────────────────────────────────────────────────────────
// 7. EFFECTS — cánh hoa rơi, đom đóm, thác nước, pháo hoa, trái tim
// ─────────────────────────────────────────────────────────────────────

// ── CÁNH HOA RƠI: mesh cánh thật, lộn vòng trong gió ──────────────────
const fallingPetals = (() => {
  const count = isMobile ? 80 : 170;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.7, emissive: 0x4a1a28, emissiveIntensity: 0.6, transparent: true, opacity: 0.95 });
  const mesh = new THREE.InstancedMesh(petalGeometry, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const data = [];
  const spawn = (p, anywhere) => {
    const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * 9;
    p.pos.set(Math.cos(a) * d, anywhere ? rand(0, 16) : rand(10, 16), Math.sin(a) * d);
    p.vy = rand(0.5, 0.9);
    p.axis.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
    p.spin = rand(1.5, 4);
    p.angle = Math.random() * TAU;
    p.phase = Math.random() * TAU;
  };
  for (let i = 0; i < count; i++) {
    const p = { pos: new THREE.Vector3(), axis: new THREE.Vector3(), vy: 0, spin: 0, angle: 0, phase: 0 };
    spawn(p, true);
    data.push(p);
    mesh.setColorAt(i, petalPalette[i % petalPalette.length]);
  }
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { mesh, data, spawn };
})();

function updateFallingPetals(dt, time) {
  const { mesh, data, spawn } = fallingPetals;
  const windX = Math.sin(time * 0.3) * 0.5 + 0.35;
  data.forEach((p, i) => {
    p.pos.y -= p.vy * dt;
    p.pos.x += (windX + Math.sin(time * 1.3 + p.phase) * 0.4) * dt;
    p.pos.z += Math.cos(time * 1.1 + p.phase) * 0.35 * dt;
    p.angle += p.spin * dt;
    const d = Math.hypot(p.pos.x, p.pos.z);
    const floor = d < R ? groundHeight(p.pos.x, p.pos.z) + 0.05 : -10;
    if (p.pos.y < floor) spawn(p, false);
    _q.setFromAxisAngle(p.axis, p.angle);
    _s.setScalar(1.1);
    mesh.setMatrixAt(i, _m4.compose(p.pos, _q, _s));
  });
  mesh.instanceMatrix.needsUpdate = true;
}

// ── ĐOM ĐÓM ──────────────────────────────────────────────────────────
const fireflies = (() => {
  const count = isMobile ? 40 : 80;
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const phase = new Float32Array(count);
  const color = new Float32Array(count * 3);
  const base = [];
  const c1 = new THREE.Color(0xfff2a8), c2 = new THREE.Color(0xffc978);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU, d = rand(2, 13);
    base.push({ x: Math.cos(a) * d, y: rand(4.2, 11), z: Math.sin(a) * d, s: rand(0.2, 0.5), p: Math.random() * TAU });
    size[i] = rand(5, 9);
    phase[i] = Math.random() * TAU;
    const c = Math.random() < 0.6 ? c1 : c2;
    color.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  geo.setAttribute("aColor", new THREE.BufferAttribute(color, 3));
  const mat = createSparkleMaterial({ attenuate: true, twinkleSpeed: 2.6 });
  sparkleMaterials.push(mat);
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  return { geo, base };
})();

function updateFireflies(time) {
  const arr = fireflies.geo.attributes.position.array;
  fireflies.base.forEach((b, i) => {
    const t = time * b.s + b.p;
    arr[i * 3] = b.x + Math.sin(t * 1.3) * 1.2 + Math.sin(t * 2.9) * 0.3;
    arr[i * 3 + 1] = b.y + Math.sin(t * 1.7) * 0.6;
    arr[i * 3 + 2] = b.z + Math.cos(t * 1.1) * 1.2;
  });
  fireflies.geo.attributes.position.needsUpdate = true;
}

// ── THÁC NƯỚC đổ từ suối xuống khoảng không ──────────────────────────
const waterfall = (() => {
  const count = isMobile ? 160 : 320;
  const pos = new Float32Array(count * 3);
  const vel = [];
  const geo = new THREE.BufferGeometry();
  const reset = (i, spread) => {
    const side = rand(-1, 1) * STREAM.halfW * 0.9;
    pos[i * 3] = STREAM.bx - STREAM.nz * side;
    pos[i * 3 + 1] = POND.waterY - 0.05 - (spread ? Math.random() * 8 : 0);
    pos[i * 3 + 2] = STREAM.bz + STREAM.nx * side;
    const out = rand(0.5, 0.9);
    vel[i] = { x: STREAM.nx * out, y: rand(-0.3, 0), z: STREAM.nz * out };
  };
  for (let i = 0; i < count; i++) reset(i, true);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ size: 0.16, map: TEX.softDot, color: 0xbfd8ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  pts.frustumCulled = false;
  islandGroup.add(pts);
  return { geo, pos, vel, reset, count };
})();

function updateWaterfall(dt) {
  const { pos, vel, reset, count, geo } = waterfall;
  for (let i = 0; i < count; i++) {
    vel[i].y -= 6 * dt;
    pos[i * 3] += vel[i].x * dt;
    pos[i * 3 + 1] += vel[i].y * dt;
    pos[i * 3 + 2] += vel[i].z * dt;
    if (pos[i * 3 + 1] < ISLAND.groundY - 9) reset(i, false);
  }
  geo.attributes.position.needsUpdate = true;
}

// ── PHÁO HOA nhiều màu, có trọng lực ─────────────────────────────────
const FIREWORK_COLORS = [0xffd700, 0xff6b9d, 0x9bf6ff, 0xffadad, 0xcaffbf];
let fireworks = [];
function createFirework(pos) {
  const pCount = 90;
  const pGeo = new THREE.BufferGeometry();
  const pPositions = new Float32Array(pCount * 3);
  const velocities = [];
  for (let i = 0; i < pCount; i++) {
    pPositions.set([pos.x, pos.y, pos.z], i * 3);
    _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(4, 7));
    velocities.push(_v.clone());
  }
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
  const pMesh = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({ size: 0.4, map: TEX.glow, color: FIREWORK_COLORS[(Math.random() * FIREWORK_COLORS.length) | 0], transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  scene.add(pMesh);
  fireworks.push({ mesh: pMesh, velocities, life: 1.0 });
}

function updateFireworks(dt) {
  for (let i = fireworks.length - 1; i >= 0; i--) {
    const fw = fireworks[i];
    fw.life -= dt * 0.9;
    const arr = fw.mesh.geometry.attributes.position.array;
    fw.velocities.forEach((v, j) => {
      v.multiplyScalar(1 - 1.8 * dt); // lực cản không khí
      v.y -= 2.5 * dt;
      arr[j * 3] += v.x * dt;
      arr[j * 3 + 1] += v.y * dt;
      arr[j * 3 + 2] += v.z * dt;
    });
    fw.mesh.geometry.attributes.position.needsUpdate = true;
    fw.mesh.material.opacity = Math.max(0, fw.life);
    if (fw.life <= 0) {
      scene.remove(fw.mesh);
      fw.mesh.geometry.dispose();
      fw.mesh.material.dispose();
      fireworks.splice(i, 1);
    }
  }
}

// ── TRÁI TIM bay lên khi chạm vào thỏ ────────────────────────────────
const heartTexture = (() => {
  const [c, ctx] = makeCanvas(64);
  ctx.fillStyle = "#ff6b9d";
  ctx.shadowColor = "#ffb3cc";
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(32, 54);
  ctx.bezierCurveTo(4, 36, 8, 10, 32, 20);
  ctx.bezierCurveTo(56, 10, 60, 36, 32, 54);
  ctx.fill();
  return new THREE.CanvasTexture(c);
})();
const hearts = [];
function spawnHearts(at) {
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTexture, transparent: true, depthWrite: false }));
    s.position.copy(at).add(new THREE.Vector3(rand(-0.3, 0.3), 0.3 + i * 0.1, rand(-0.3, 0.3)));
    s.scale.setScalar(0.01);
    scene.add(s);
    hearts.push({ s, life: 1 + i * 0.15, vx: rand(-0.3, 0.3), size: rand(0.35, 0.55) });
  }
}
function updateHearts(dt) {
  for (let i = hearts.length - 1; i >= 0; i--) {
    const h = hearts[i];
    h.life -= dt * 0.7;
    h.s.position.y += dt * 1.2;
    h.s.position.x += h.vx * dt;
    h.s.scale.setScalar(h.size * Math.min(1, (1.2 - h.life) * 4 + 0.2));
    h.s.material.opacity = clamp(h.life, 0, 1);
    if (h.life <= 0) {
      scene.remove(h.s);
      h.s.material.dispose();
      hearts.splice(i, 1);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────
// 8. INTERACTION — raycast, modal lời chúc, âm thanh, intro
// ─────────────────────────────────────────────────────────────────────
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let targetCamPos = null;
let targetCamTarget = null;
let camLerpSpeed = 2.4;
let camLerpStartDist = 0; // quãng đường bay ban đầu, dùng để tính ngưỡng mở khóa co giãn
let prevCamPos = null; // góc nhìn ngay trước khi mở lồng đèn, để đóng lại thì quay về đúng góc đó
let prevCamTarget = null;
let selectedLantern = null;
let introDone = false;

let pointerDownPos = { x: 0, y: 0 };

function onPointerDown(event) {
  pointerDownPos.x = event.clientX || (event.touches && event.touches[0].clientX) || 0;
  pointerDownPos.y = event.clientY || (event.touches && event.touches[0].clientY) || 0;
}

function openWish(lantern) {
  selectedLantern = lantern;
  wishIsOpen = true;
  const lPos = lantern.getWorldPosition(new THREE.Vector3());
  createFirework(lPos);

  // Lưu lại góc nhìn hiện tại để lúc đóng lồng đèn nhả về đúng chỗ này thay vì reset về mặc định
  prevCamPos = camera.position.clone();
  prevCamTarget = controls.target.clone();

  const offset = new THREE.Vector3().subVectors(camera.position, lPos).normalize().multiplyScalar(5.5);
  targetCamPos = new THREE.Vector3().addVectors(lPos, offset);
  targetCamTarget = lPos.clone();
  camLerpSpeed = 2.4;
  camLerpStartDist = camera.position.distanceTo(targetCamPos);

  const u = lantern.userData;
  setTimeout(
    () =>
      onWishOpen({
        title: `Lời chúc thứ ${u.wishIndex + 1}`,
        text: u.wish,
        img: u.imgUrl,
        tag: "Trung Thu · Rằm tháng Tám",
      }),
    300,
  );
}

function onPointerUp(event) {
  if (!introDone) return;
  if (event.target.closest(".top-bar") || event.target.closest(".wish-modal") || event.target.closest(".intro") || event.target.closest(".cc-panel")) return;

  const clientX = event.clientX || (event.changedTouches && event.changedTouches[0].clientX) || 0;
  const clientY = event.clientY || (event.changedTouches && event.changedTouches[0].clientY) || 0;
  if (Math.hypot(clientX - pointerDownPos.x, clientY - pointerDownPos.y) > 8) return; // đang kéo xoay camera

  mouse.x = (clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);

  // Ưu tiên cao nhất: Chú Cuội (AI) — chạm vào để trò chuyện
  if (companionNpc && raycaster.intersectObject(companionNpc.hit, false)[0]) {
    onCompanionOpen();
    return;
  }
  // Tiếp theo là thỏ (nhỏ, dễ bị vùng chạm to của lồng đèn che mất)
  const rabbitHit = raycaster.intersectObjects(rabbitHitMeshes, false)[0];
  if (rabbitHit) {
    rabbitHit.object.userData.rabbit.binky();
    return;
  }
  const hit = raycaster.intersectObjects(interactiveObjects, false)[0];
  if (hit) openWish(hit.object.userData.parentLantern || hit.object.parent);
}

window.addEventListener("pointerdown", onPointerDown, { passive: true });
window.addEventListener("pointerup", onPointerUp, { passive: true });

function resetCamera() {
  targetCamPos = DEFAULT_CAM_POS.clone();
  targetCamTarget = DEFAULT_CAM_TARGET.clone();
  camLerpSpeed = 2.4;
  camLerpStartDist = camera.position.distanceTo(targetCamPos);
  selectedLantern = null;
}

let wishIsOpen = false;
function closeWishCard() {
  if (!wishIsOpen) return;
  wishIsOpen = false;
  // Nhả về đúng góc nhìn trước khi mở lồng đèn (thay vì reset về mặc định) → mượt hơn
  targetCamPos = (prevCamPos || DEFAULT_CAM_POS).clone();
  targetCamTarget = (prevCamTarget || DEFAULT_CAM_TARGET).clone();
  camLerpSpeed = 2.4;
  camLerpStartDist = camera.position.distanceTo(targetCamPos);
  selectedLantern = null;
}

/** Bay camera lại gần Chú Cuội khi bắt đầu trò chuyện (lưu góc nhìn cũ để trả lại khi kết thúc). */
function companionFocusCamera() {
  if (!companionNpc) return;
  controls.minDistance = 3; // cho phép lại gần nhân vật
  prevCamPos = camera.position.clone();
  prevCamTarget = controls.target.clone();
  const p = companionNpc.root.getWorldPosition(new THREE.Vector3());
  p.y += 1.7;
  const offset = new THREE.Vector3().subVectors(camera.position, p).normalize().multiplyScalar(4.2);
  targetCamPos = new THREE.Vector3().addVectors(p, offset);
  targetCamTarget = p.clone();
  camLerpSpeed = 2.0;
  camLerpStartDist = camera.position.distanceTo(targetCamPos);
  selectedLantern = null;
}

/** Kết thúc trò chuyện: chú đi tiếp, camera trở về góc nhìn trước đó. */
function companionRelease() {
  setCompanionTalking(false);
  controls.minDistance = 8;
  targetCamPos = (prevCamPos || DEFAULT_CAM_POS).clone();
  targetCamTarget = (prevCamTarget || DEFAULT_CAM_TARGET).clone();
  camLerpSpeed = 2.4;
  camLerpStartDist = camera.position.distanceTo(targetCamPos);
}

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeWishCard();
});

// ── AUDIO ────────────────────────────────────────────────────────────
const bgm = new Audio("/assets/1.mp3");
bgm.loop = true;
bgm.preload = "auto";
bgm.playsInline = true;

async function startAudio() {
  try {
    await bgm.play();
    return true;
  } catch {
    return false;
  } finally {
    onAudioChange(!bgm.paused);
  }
}
async function toggleAudio() {
  if (bgm.paused) await startAudio();
  else bgm.pause();
  onAudioChange(!bgm.paused);
}
bgm.addEventListener("play", () => onAudioChange(true));
bgm.addEventListener("pause", () => onAudioChange(false));

// ── INTRO: chạm để bắt đầu → mở nhạc (vượt chặn autoplay) + camera bay vào ──
controls.enabled = false;
function startExperience() {
  if (introDone) return;
  introDone = true;
  startAudio();
  targetCamPos = DEFAULT_CAM_POS.clone();
  targetCamTarget = DEFAULT_CAM_TARGET.clone();
  camLerpSpeed = 1.1;
  camLerpStartDist = camera.position.distanceTo(targetCamPos);
  setTimeout(() => {
    controls.enabled = true;
    onIntroFlightDone();
  }, 1800);
}

// ─────────────────────────────────────────────────────────────────────
// 9. LOOP
// ─────────────────────────────────────────────────────────────────────
const clock = new THREE.Clock();
const _moonDir = new THREE.Vector3();

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05); // chặn dt khi tab bị ẩn rồi quay lại
  const time = clock.elapsedTime;

  // Camera: bay mượt tới đích (theo dt, không phụ thuộc FPS)
  if (targetCamPos && targetCamTarget) {
    const k = 1 - Math.exp(-camLerpSpeed * dt);
    camera.position.lerp(targetCamPos, k);
    controls.target.lerp(targetCamTarget, k);
    controls.enableRotate = false; // lock rotation trong khi lerp
    // Ngưỡng mở khóa co giãn theo quãng đường bay: lerp mũ càng gần đích càng chậm,
    // nên với ngưỡng tuyệt đối cố định, quãng bay dài (VD: rời lồng đèn về xa) sẽ
    // "đơ" cả giây mới nhả khóa. Mở khóa khi đã đi được ~97% quãng đường thay vì
    // chờ khoảng cách tuyệt đối rất nhỏ.
    const unlockThreshold = Math.max(0.08, camLerpStartDist * 0.03);
    if (camera.position.distanceTo(targetCamPos) < unlockThreshold) {
      targetCamPos = null;
      targetCamTarget = null;
      controls.enableRotate = true; // unlock sau khi lerp xong
    }
  } else if (!introDone) {
    // màn intro: camera lượn chậm
    camera.position.x = INTRO_CAM_POS.x + Math.sin(time * 0.15) * 6;
  }
  controls.update();

  windUniform.value = time;
  waterUniforms.uTime.value = time;
  sparkleMaterials.forEach((m) => (m.uniforms.uTime.value = time));

  updateSky(time);
  waterUniforms.uMoonDir.value.copy(getMoonDirection(_moonDir));

  islandGroup.rotation.y = Math.sin(time * 0.15) * 0.05;
  islandGroup.position.y = Math.sin(time * 0.4) * 0.12; // đảo bồng bềnh

  updateLanterns(dt, time);
  updateFallingPetals(dt, time);
  updateFireflies(time);
  updateWaterfall(dt);
  updateFireworks(dt);
  updateHearts(dt);
  updateRabbits(dt, time);
  updateCompanion(dt, time);
  updateKoi(time);
  updateToro(time);
  updateFloatingRocks(time, dt);

  renderer.render(scene, camera);
  rafId = requestAnimationFrame(animate);
}
let rafId = requestAnimationFrame(animate);

function onResize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.fov = width < 768 ? 60 : 45;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, width < 768 ? 1.5 : 2));
  sparkleMaterials.forEach((m) => (m.uniforms.uPixelRatio.value = renderer.getPixelRatio()));
  layoutSky();
}
window.addEventListener("resize", onResize);

// ── API cho lớp UI React ───────────────────────────────────────────────
return {
  startExperience,
  resetCamera,
  closeWish: closeWishCard,
  toggleAudio,
  companionSetTalking: setCompanionTalking,
  companionFocusCamera,
  companionRelease,
  dispose() {
    cancelAnimationFrame(rafId);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointerup", onPointerUp);
    bgm.pause();
    renderer.dispose();
    if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
  },
};
}
