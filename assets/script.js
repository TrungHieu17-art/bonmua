/* =====================================================================
 *  TRUNG THU 3D — Đảo hoa anh đào dưới trăng rằm
 *  Three.js r128 (global THREE) + OrbitControls
 *
 *  Cấu trúc file (đọc từ trên xuống):
 *   1. Core        : renderer, camera, controls, lights, helpers
 *   2. Sky         : bầu trời gradient, sao lấp lánh, mặt trăng, mây
 *   3. Island      : thân đảo, mặt đất, cỏ, thảm cánh hoa, hồ, torii, đèn đá...
 *   4. Tree        : cây anh đào (thân thuôn, rễ, tán hạt)
 *   5. Rabbits     : thỏ chân thật + "AI" hành vi (nhảy, gặm cỏ, đứng ngó)
 *   6. Lanterns    : lồng đèn lụa bay + lời chúc
 *   7. Effects     : cánh hoa rơi, đom đóm, thác nước, pháo hoa, trái tim
 *   8. Interaction : raycast, modal, audio, intro
 *   9. Loop        : vòng lặp animate + resize
 * ===================================================================== */

// ─────────────────────────────────────────────────────────────────────
// 1. CORE
// ─────────────────────────────────────────────────────────────────────
const container = document.getElementById("webgl-container");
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

const controls = new THREE.OrbitControls(camera, renderer.domElement);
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

(() => {
  const water = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 0.3, 48), waterMaterial);
  water.rotation.x = -Math.PI / 2;
  water.position.set(POND.x, POND.waterY, POND.z);
  islandGroup.add(water);

  // mặt nước suối
  const len = Math.hypot(STREAM.bx - STREAM.ax, STREAM.bz - STREAM.az);
  const stream = new THREE.Mesh(new THREE.PlaneGeometry(STREAM.halfW * 2 + 0.3, len + 0.2), waterMaterial);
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
  const [c, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = "#3a1f17";
  ctx.fillRect(0, 0, 256, 64);
  // vân vỏ chạy dọc thân (trục x của canvas = chiều dài ống)
  for (let i = 0; i < 180; i++) {
    const y = Math.random() * 64;
    const l = 30 + Math.random() * 40;
    ctx.strokeStyle = Math.random() < 0.5 ? `rgba(20,10,8,${rand(0.3, 0.7)})` : `rgba(110,70,55,${rand(0.15, 0.35)})`;
    ctx.lineWidth = rand(0.8, 2.5);
    ctx.beginPath();
    const x = Math.random() * 256;
    ctx.moveTo(x, y);
    ctx.lineTo(x + rand(20, 60), y + rand(-3, 3));
    ctx.stroke();
  }
  // vòng ngang đặc trưng của vỏ anh đào (lenticel)
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = "rgba(150,110,95,0.35)";
    ctx.fillRect(Math.random() * 256, Math.random() * 64, 1.5, rand(4, 10));
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const barkTex = createBarkTexture();
const trunkMat = new THREE.MeshStandardMaterial({ color: 0xb08a7a, map: barkTex, bumpMap: barkTex, bumpScale: 0.04, roughness: 0.9 });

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

  // 2 cành phụ tách ra từ giữa cành chính
  for (let k = 0; k < 2; k++) {
    const sp = bCurve.getPointAt(rand(0.45, 0.75));
    const sa = angle + (k ? 1 : -1) * rand(0.5, 0.9);
    const sl = rand(1.0, 1.8);
    const se = new THREE.Vector3(sp.x + Math.cos(sa) * sl, sp.y + rand(0.4, 0.9), sp.z + Math.sin(sa) * sl);
    const sc = new THREE.CatmullRomCurve3([sp, sp.clone().lerp(se, 0.5).add(new THREE.Vector3(0, 0.2, 0)), se]);
    treeGroup.add(new THREE.Mesh(taperedTube(sc, 6, 5, (t) => 0.05 * (1 - t) + 0.015), trunkMat));
    branchClusters.push({ center: se, radius: 1.4 + Math.random() * 0.6 });
  }
  branchClusters.push({ center: endP, radius: 3.0 + Math.random() * 1.0 });
}

// ── TÁN HOA (giữ nguyên ý tưởng hệ hạt của bản gốc) ─────────────────
const particleCount = isMobile ? 22000 : 38000;
const blossomGeo = new THREE.BufferGeometry();
const blossomPos = new Float32Array(particleCount * 3);
const blossomColors = new Float32Array(particleCount * 3);

const colorDustyPink = new THREE.Color(0xe8a2a8);
const colorSoftPink = new THREE.Color(0xf0b6bc);
const colorPaleRose = new THREE.Color(0xf7d1d5);
const colorSoftWhite = new THREE.Color(0xfdf0f2);
const colorDeepPink = new THREE.Color(0xd9788f);

const clusters = [
  { center: new THREE.Vector3(0, 9.5, 0), radius: 6.2 },
  { center: new THREE.Vector3(0, 7.5, 0), radius: 7.0 },
  { center: new THREE.Vector3(0, 5.8, 0), radius: 5.6 },
  ...branchClusters,
];

for (let i = 0; i < particleCount; i++) {
  const c = clusters[Math.floor(Math.random() * clusters.length)];
  const r = Math.pow(Math.random(), 0.65) * c.radius;
  const theta = Math.random() * TAU;
  const phi = Math.acos(2 * Math.random() - 1);
  const x = c.center.x + r * Math.sin(phi) * Math.cos(theta);
  const y = c.center.y + r * Math.sin(phi) * Math.sin(theta) * 0.8;
  const z = c.center.z + r * Math.cos(phi);
  blossomPos.set([x, y, z], i * 3);

  const heightFactor = clamp((y - 3) / 7, 0, 1);
  const randC = Math.random();
  let col;
  if (heightFactor < 0.3) col = randC < 0.5 ? colorDustyPink : randC < 0.8 ? colorSoftPink : colorDeepPink;
  else if (heightFactor < 0.7) col = randC < 0.4 ? colorSoftPink : randC < 0.8 ? colorPaleRose : colorDustyPink;
  else col = randC < 0.5 ? colorSoftWhite : colorPaleRose;
  blossomColors.set([col.r, col.g, col.b], i * 3);
}
blossomGeo.setAttribute("position", new THREE.BufferAttribute(blossomPos, 3));
blossomGeo.setAttribute("color", new THREE.BufferAttribute(blossomColors, 3));

const blossomParticles = new THREE.Points(
  blossomGeo,
  new THREE.PointsMaterial({
    size: isMobile ? 0.5 : 0.42,
    vertexColors: true,
    map: TEX.softDot,
    transparent: true,
    opacity: 0.78,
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
// 6. LANTERNS — lồng đèn lụa bay mang lời chúc
// ─────────────────────────────────────────────────────────────────────
const lanternsGroup = new THREE.Group();
scene.add(lanternsGroup);

const lanterns = [];
const interactiveObjects = [];

const wishList = [
  {
    text: "Chúc Tuyền xinh gái, học giỏi và sớm trở thành phiên bản mà mình theo đuổi",
    img: "./assets/1.jpg",
  },
  {
    text: "Hãy sống trọn vẹn mọi khoảnh khắc trong đời vì Tuyền xứng đáng với hạnh phúc mà mình theo đuổi",
    img: "./assets/2.jpg",
  },
  {
    text: "Sự tiêu cực vô hình là điều không ai tránh khỏi, <strong>Because everyone's mood kept getting worse</strong> có phải Tuyền nên đi ngủ sớm hơn :))",
    img: "./assets/3.jpg",
  },
  {
    text: "Mong em qua những phôi pha<br>Tìm trong gió cũ bài ca yên bình",
    img: "./assets/1.jpg",
  },
  {
    text: "Sau một ngày đẫy việc<br>Chúc em tôi giấc lành!<br>Anh vô cùng sung sướng<br>Nếu em mơ thấy anh.",
    img: "./assets/2.jpg",
  },
  {
    text: "Mong cuộc đời nhẹ nhàng với em, và mong em dịu dàng hơn với cuộc đời",
    img: "./assets/3.jpg",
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

/** Hình học dùng chung cho mọi lồng đèn */
const LanternGeo = {
  body: new THREE.LatheGeometry(
    [[0.2, -0.72], [0.42, -0.62], [0.58, -0.35], [0.62, 0], [0.58, 0.35], [0.42, 0.62], [0.2, 0.72]].map(([x, y]) => new THREE.Vector2(x, y)),
    12,
  ),
  cap: new THREE.CylinderGeometry(0.24, 0.3, 0.12, 12),
  tassel: new THREE.ConeGeometry(0.07, 0.45, 8),
  string: new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4),
  hit: new THREE.SphereGeometry(1.6, 8, 8),
};
const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd36b, metalness: 0.6, roughness: 0.35, emissive: 0x6b4a00, emissiveIntensity: 0.4 });
const tasselMat = new THREE.MeshStandardMaterial({ color: 0xd90429, roughness: 0.7, emissive: 0x5a0010, emissiveIntensity: 0.5 });
const hitMat = new THREE.MeshBasicMaterial({ visible: false });

function createLanternMesh() {
  const v = pickVariant();
  const group = new THREE.Group();
  const swing = new THREE.Group(); // lắc lư riêng phần thân
  group.add(swing);

  const body = new THREE.Mesh(
    LanternGeo.body,
    new THREE.MeshStandardMaterial({ map: v.tex, emissiveMap: v.tex, emissive: v.emissive, emissiveIntensity: 0.9, roughness: 0.5, side: THREE.DoubleSide }),
  );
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
let selectedLantern = null;
let introDone = false;

const wishModal = document.getElementById("wishModal");
const wishTitle = document.getElementById("wishTitle");
const wishText = document.getElementById("wishText");
const wishImage = document.getElementById("wishImage");
const wishTag = wishModal.querySelector(".tag");
const closeWishBtn = document.getElementById("closeWishBtn");
const introEl = document.getElementById("intro");
const hintEl = document.querySelector(".click-hint");

let pointerDownPos = { x: 0, y: 0 };

function onPointerDown(event) {
  pointerDownPos.x = event.clientX || (event.touches && event.touches[0].clientX) || 0;
  pointerDownPos.y = event.clientY || (event.touches && event.touches[0].clientY) || 0;
}

function openWish(lantern) {
  selectedLantern = lantern;
  const lPos = lantern.getWorldPosition(new THREE.Vector3());
  createFirework(lPos);

  const offset = new THREE.Vector3().subVectors(camera.position, lPos).normalize().multiplyScalar(5.5);
  targetCamPos = new THREE.Vector3().addVectors(lPos, offset);
  targetCamTarget = lPos.clone();
  camLerpSpeed = 2.4;

  const u = lantern.userData;
  wishTitle.textContent = `Lời chúc thứ ${u.wishIndex + 1}`;
  wishText.innerHTML = u.wish;
  wishImage.src = u.imgUrl;
  wishTag.textContent = "Trung Thu · Rằm tháng Tám";
  setTimeout(() => wishModal.classList.add("active"), 300);
}

function onPointerUp(event) {
  if (!introDone) return;
  if (event.target.closest(".top-bar") || event.target.closest(".wish-modal") || event.target.closest(".intro")) return;

  const clientX = event.clientX || (event.changedTouches && event.changedTouches[0].clientX) || 0;
  const clientY = event.clientY || (event.changedTouches && event.changedTouches[0].clientY) || 0;
  if (Math.hypot(clientX - pointerDownPos.x, clientY - pointerDownPos.y) > 8) return; // đang kéo xoay camera

  mouse.x = (clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);

  // Ưu tiên thỏ (nhỏ, dễ bị vùng chạm to của lồng đèn che mất)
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
  selectedLantern = null;
}

function closeWishCard(e) {
  if (e) {
    e.stopPropagation();
    e.preventDefault();
  }
  if (!wishModal.classList.contains("active")) return;
  wishModal.classList.remove("active");
  // Giữ camera state từ lantern click, không reset manual roll/zoom
}

closeWishBtn.addEventListener("click", closeWishCard);
closeWishBtn.addEventListener("touchend", closeWishCard);
wishModal.addEventListener("click", (e) => {
  if (e.target === wishModal) closeWishCard(e);
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeWishCard();
});
document.getElementById("reset-cam-btn").addEventListener("click", resetCamera);

// ── AUDIO ────────────────────────────────────────────────────────────
const bgm = document.getElementById("bgm");
const audioBtn = document.getElementById("audio-btn");

function updateAudioButton() {
  audioBtn.innerHTML = bgm.paused ? '<i class="fas fa-music" style="opacity:0.5;"></i>' : '<i class="fas fa-volume-up"></i>';
}
async function startAudio() {
  try {
    await bgm.play();
    return true;
  } catch {
    return false;
  } finally {
    updateAudioButton();
  }
}
audioBtn.addEventListener("click", async () => {
  if (bgm.paused) await startAudio();
  else bgm.pause();
  updateAudioButton();
});
bgm.addEventListener("play", updateAudioButton);
bgm.addEventListener("pause", updateAudioButton);
updateAudioButton();

// ── INTRO: chạm để bắt đầu → mở nhạc (vượt chặn autoplay) + camera bay vào ──
controls.enabled = false;
function startExperience() {
  if (introDone) return;
  introDone = true;
  introEl.classList.add("hidden");
  startAudio();
  targetCamPos = DEFAULT_CAM_POS.clone();
  targetCamTarget = DEFAULT_CAM_TARGET.clone();
  camLerpSpeed = 1.1;
  setTimeout(() => {
    controls.enabled = true;
    hintEl.classList.add("show");
  }, 1800);
}
introEl.addEventListener("click", startExperience);

// ─────────────────────────────────────────────────────────────────────
// 9. LOOP
// ─────────────────────────────────────────────────────────────────────
const clock = new THREE.Clock();
const _moonDir = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05); // chặn dt khi tab bị ẩn rồi quay lại
  const time = clock.elapsedTime;

  // Camera: bay mượt tới đích (theo dt, không phụ thuộc FPS)
  if (targetCamPos && targetCamTarget) {
    const k = 1 - Math.exp(-camLerpSpeed * dt);
    camera.position.lerp(targetCamPos, k);
    controls.target.lerp(targetCamTarget, k);
    controls.enableRotate = false; // lock roll/zoom trong khi lerp
    if (camera.position.distanceTo(targetCamPos) < 0.08) {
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
  updateKoi(time);
  updateToro(time);
  updateFloatingRocks(time, dt);

  renderer.render(scene, camera);
}
animate();

window.addEventListener("resize", () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.fov = width < 768 ? 60 : 45;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, width < 768 ? 1.5 : 2));
  sparkleMaterials.forEach((m) => (m.uniforms.uPixelRatio.value = renderer.getPixelRatio()));
  layoutSky();
});
