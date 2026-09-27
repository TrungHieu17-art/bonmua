const container = document.getElementById("webgl-container");
const isMobile =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent,
  ) || window.innerWidth < 768;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x060312, 0.008);

const camera = new THREE.PerspectiveCamera(
  isMobile ? 60 : 45,
  window.innerWidth / window.innerHeight,
  0.1,
  1000,
);

const DEFAULT_CAM_POS = isMobile
  ? new THREE.Vector3(0, 12, 45)
  : new THREE.Vector3(0, 10, 40);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 6.0, 0);

camera.position.copy(DEFAULT_CAM_POS);

const renderer = new THREE.WebGLRenderer({
  antialias: !isMobile,
  alpha: false,
  powerPreference: "high-performance",
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
container.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.maxPolarAngle = Math.PI / 2 + 0.05;
controls.minDistance = 8;
controls.maxDistance = 85;
controls.target.copy(DEFAULT_CAM_TARGET);

// LIGHTS
const ambientLight = new THREE.AmbientLight(0x2a1a45, 0.75);
scene.add(ambientLight);

const hemisphereLight = new THREE.HemisphereLight(0x7a6bb0, 0x1c2a1c, 0.4);
scene.add(hemisphereLight);

const moonLight = new THREE.DirectionalLight(0xdfe4ff, 0.75);
moonLight.position.set(-30, 40, -35);
scene.add(moonLight);

const fillLight = new THREE.DirectionalLight(0xffc9a8, 0.25);
fillLight.position.set(10, 8, 30);
scene.add(fillLight);

const treeLight1 = new THREE.PointLight(0xffc7e8, 4.2, 55);
treeLight1.position.set(0, 10.5, 0);
scene.add(treeLight1);

const treeLight2 = new THREE.PointLight(0xffb3d9, 2.8, 40);
treeLight2.position.set(-2, 8, 3);
scene.add(treeLight2);

const warmLight = new THREE.PointLight(0xffaa33, 1.6, 26);
warmLight.position.set(0, 0, 6);
scene.add(warmLight);

// ISLAND
const islandGroup = new THREE.Group();
scene.add(islandGroup);

const islandGeo = new THREE.CylinderGeometry(
  8.5,
  2.2,
  7.5,
  isMobile ? 32 : 48,
  12,
);
const posAttr = islandGeo.attributes.position;
for (let i = 0; i < posAttr.count; i++) {
  const vx = posAttr.getX(i);
  const vy = posAttr.getY(i);
  const vz = posAttr.getZ(i);

  const distFromCenter = Math.sqrt(vx * vx + vz * vz);
  const noise =
    Math.sin(vx * 0.8) * Math.cos(vz * 0.8) * 0.6 +
    Math.sin(vx * 1.8 + vz * 1.5) * 0.3;

  if (vy > 0) {
    posAttr.setY(i, vy + noise * (1.0 - distFromCenter / 12));
  } else {
    posAttr.setX(i, vx + (Math.random() - 0.5) * 1.4);
    posAttr.setZ(i, vz + (Math.random() - 0.5) * 1.4);
  }
}
islandGeo.computeVertexNormals();

const islandMat = new THREE.MeshStandardMaterial({
  color: 0x3d231b,
  roughness: 0.85,
  flatShading: true,
});
const islandMesh = new THREE.Mesh(islandGeo, islandMat);
islandGroup.add(islandMesh);

const topGeo = new THREE.CylinderGeometry(8.6, 7.8, 0.8, isMobile ? 32 : 48, 4);
const topPos = topGeo.attributes.position;
for (let i = 0; i < topPos.count; i++) {
  const vx = topPos.getX(i);
  const vy = topPos.getY(i);
  const vz = topPos.getZ(i);
  const noise = Math.sin(vx * 0.9) * Math.cos(vz * 0.9) * 0.5;
  topPos.setY(i, vy + noise * 0.4);
}
topGeo.computeVertexNormals();
const topMat = new THREE.MeshStandardMaterial({
  color: 0x22130e,
  roughness: 0.9,
  flatShading: true,
});
const topMesh = new THREE.Mesh(topGeo, topMat);
topMesh.position.y = 3.6;
islandGroup.add(topMesh);

// BỆ MẶT ĐÁ NHỎ & ĐÁ TẢNG RẢI RÁC ÍT HƠN
const stoneMat = new THREE.MeshStandardMaterial({
  color: 0x4a4d52,
  roughness: 0.85,
  metalness: 0.1,
  flatShading: true,
});

// 1. Bệ đá nhỏ dẹt ẩn nhẹ dưới gốc cây
const mainStonePlatformGeo = new THREE.CylinderGeometry(2.5, 3.0, 0.15, 6);
const mainStonePlatform = new THREE.Mesh(mainStonePlatformGeo, stoneMat);
mainStonePlatform.position.set(0, 3.9, 0);
islandGroup.add(mainStonePlatform);

// 2. Chỉ 3 viên đá nhỏ điểm xuyết trên mặt đất
const rockCount = 3;
for (let i = 0; i < rockCount; i++) {
  const rockGeo = new THREE.DodecahedronGeometry(0.2 + Math.random() * 0.25, 0);
  const rockMesh = new THREE.Mesh(rockGeo, stoneMat);

  const angle = (i / rockCount) * Math.PI * 2 + 0.5;
  const dist = 3.8 + Math.random() * 2.0;

  rockMesh.position.set(Math.cos(angle) * dist, 3.9, Math.sin(angle) * dist);
  rockMesh.rotation.set(
    Math.random() * Math.PI,
    Math.random() * Math.PI,
    Math.random() * Math.PI,
  );
  islandGroup.add(rockMesh);
}

// ═══════════════════════════════════════════════════════════════════
// CHERRY BLOSSOM TREE - REALISTIC VERSION
// ═══════════════════════════════════════════════════════════════════

const treeGroup = new THREE.Group();
treeGroup.position.set(0, 4.0, 0);
islandGroup.add(treeGroup);

// ─── TRUNK ─────────────────────────────────────────────────────────
const trunkMat = new THREE.MeshStandardMaterial({
  color: 0x654321,
  roughness: 0.7,
  metalness: 0.0,
});

const trunkCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0.15, 2.5, -0.1),
  new THREE.Vector3(-0.1, 5.0, 0.1),
  new THREE.Vector3(0.0, 7.5, 0.0),
]);

const trunkGeo = new THREE.TubeGeometry(trunkCurve, 32, 0.6, 16, false);
const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
trunkMesh.castShadow = true;
trunkMesh.receiveShadow = true;
treeGroup.add(trunkMesh);

// ─── BRANCH SYSTEM (4 layers, 32 main branches) ────────────────────
const branchMaterial = new THREE.MeshStandardMaterial({
  color: 0x8b6f47,
  roughness: 0.8,
  metalness: 0.0,
});

const branchLayers = [
  { y: 5, count: 6, radius: 2.5 },
  { y: 7, count: 8, radius: 4.0 },
  { y: 9, count: 10, radius: 5.0 },
  { y: 10.5, count: 8, radius: 4.5 },
];

const branchClusters = [];

branchLayers.forEach((layer) => {
  for (let i = 0; i < layer.count; i++) {
    const angle = (i / layer.count) * Math.PI * 2 + Math.random() * 0.3;
    const length = 2.5 + Math.random() * 2;
    const curve = layer.radius;

    // Branch curve (Catmull-Rom for natural flow)
    const points = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(Math.cos(angle) * curve * 0.5, length * 0.3, Math.sin(angle) * curve * 0.5),
      new THREE.Vector3(Math.cos(angle) * curve, length, Math.sin(angle) * curve),
    ];
    const curve3 = new THREE.CatmullRomCurve3(points);
    const tubeGeometry = new THREE.TubeGeometry(curve3, 8, 0.25, 4);
    const branch = new THREE.Mesh(tubeGeometry, branchMaterial);
    branch.position.copy(new THREE.Vector3(0, layer.y, 0));
    branch.castShadow = true;
    branch.receiveShadow = true;
    treeGroup.add(branch);

    // Store branch endpoint for particle clustering
    const endPoint = new THREE.Vector3(
      Math.cos(angle) * curve,
      layer.y + length,
      Math.sin(angle) * curve
    );
    branchClusters.push({ center: endPoint, radius: 2.5 + Math.random() * 1.5 });
  }
});

// ─── BLOSSOM PARTICLES (60,000 - Realistic cherry colors) ──────────
const particleCount = isMobile ? 30000 : 60000;
const blossomGeo = new THREE.BufferGeometry();
const blossomPos = new Float32Array(particleCount * 3);
const blossomColors = new Float32Array(particleCount * 3);

// Cherry blossom color palette (sakura)
const blossomColors_arr = [
  new THREE.Color(0xf2949e), // Dusty pink
  new THREE.Color(0xf7b8c8), // Soft pink
  new THREE.Color(0xfdd4e0), // Pale rose
  new THREE.Color(0xfef8f9), // Soft white
  new THREE.Color(0xea7a8b), // Deep pink
  new THREE.Color(0xffd9e3), // Cream pink
];

// Generate particles in clusters (like real blossom distribution)
const clusters = [
  { center: new THREE.Vector3(0, 11, 0), radius: 5.5, count: 15000 },
  { center: new THREE.Vector3(0, 9.5, 0), radius: 6.8, count: 18000 },
  { center: new THREE.Vector3(0, 8, 0), radius: 7.5, count: 18000 },
  { center: new THREE.Vector3(0, 6, 0), radius: 6.0, count: 9000 },
];

let particleIndex = 0;
clusters.forEach((cluster) => {
  for (let i = 0; i < cluster.count && particleIndex < particleCount; i++) {
    const r = Math.pow(Math.random(), 0.5) * cluster.radius;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);

    const x = cluster.center.x + r * Math.sin(phi) * Math.cos(theta);
    const y = cluster.center.y + r * Math.sin(phi) * Math.sin(theta) * 0.8;
    const z = cluster.center.z + r * Math.cos(phi);

    blossomPos[particleIndex * 3] = x;
    blossomPos[particleIndex * 3 + 1] = y;
    blossomPos[particleIndex * 3 + 2] = z;

    // Color based on height
    const heightFactor = Math.max(0, Math.min(1, (y - 2) / 10));
    const colorIdx = Math.floor(heightFactor * blossomColors_arr.length);
    const color = blossomColors_arr[Math.min(colorIdx, blossomColors_arr.length - 1)];
    blossomColors[particleIndex * 3] = color.r;
    blossomColors[particleIndex * 3 + 1] = color.g;
    blossomColors[particleIndex * 3 + 2] = color.b;

    particleIndex++;
  }
});

blossomGeo.setAttribute("position", new THREE.BufferAttribute(blossomPos, 3));
blossomGeo.setAttribute("color", new THREE.BufferAttribute(blossomColors, 3));

function createParticleTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.3, "rgba(255,200,200,0.8)");
  grad.addColorStop(0.7, "rgba(255,180,200,0.4)");
  grad.addColorStop(1, "rgba(255,180,200,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 32, 0, Math.PI * 2);
  ctx.fill();
  return new THREE.CanvasTexture(canvas);
}

const blossomMat = new THREE.PointsMaterial({
  size: 0.52,
  vertexColors: true,
  map: createParticleTexture(),
  transparent: true,
  opacity: 0.92,
  depthWrite: false,
  sizeAttenuation: true,
});

const blossomParticles = new THREE.Points(blossomGeo, blossomMat);
treeGroup.add(blossomParticles);

// ─── GLOW LAYERS (3 levels) ─────────────────────────────────
// Inner glow
{
  const glowGeo = new THREE.BufferGeometry();
  const glowPos = new Float32Array(1200 * 3);
  for (let i = 0; i < 1200; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 3.5 + Math.random() * 3.5;
    const y = 6 + Math.random() * 6;
    glowPos.set([Math.cos(angle) * radius, y, Math.sin(angle) * radius], i * 3);
  }
  glowGeo.setAttribute("position", new THREE.BufferAttribute(glowPos, 3));

  const glowMat = new THREE.PointsMaterial({
    size: 3.8,
    color: 0xffb3d9,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  treeGroup.add(new THREE.Points(glowGeo, glowMat));
}

// Outer bloom haze
{
  const hazeGeo = new THREE.BufferGeometry();
  const hazePos = new Float32Array(1200 * 3);
  for (let i = 0; i < 1200; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = Math.random() * Math.PI * 2;
    const r = 2.8 + Math.random() * 11;
    hazePos.set([Math.cos(e) * Math.cos(a) * r, Math.sin(e) * r, Math.cos(e) * Math.sin(a) * r], i * 3);
  }
  hazeGeo.setAttribute("position", new THREE.BufferAttribute(hazePos, 3));

  const hazeMat = new THREE.PointsMaterial({
    size: 2.8,
    color: 0xfff0fa,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  treeGroup.add(new THREE.Points(hazeGeo, hazeMat));
}

// Core glow
{
  const coreGeo = new THREE.BufferGeometry();
  const corePos = new Float32Array(600 * 3);
  for (let i = 0; i < 600; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.random() * 3;
    const y = 7 + Math.random() * 4;
    corePos.set([Math.cos(angle) * dist, y, Math.sin(angle) * dist], i * 3);
  }
  coreGeo.setAttribute("position", new THREE.BufferAttribute(corePos, 3));

  const coreMat = new THREE.PointsMaterial({
    size: 2.0,
    color: 0xffc0d9,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  treeGroup.add(new THREE.Points(coreGeo, coreMat));
}

// ─── SHADOW UNDER TREE ─────────────────────────────────────
{
  const shadowGeo = new THREE.CircleGeometry(2.8, 64);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    emissive: 0x1a0f1f,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2.05;
  shadow.position.y = 0.003;
  treeGroup.add(shadow);
}

// RABBITS
function createRabbit() {
  const group = new THREE.Group();
  const rearFeet = [];
  const frontPaws = [];
  const furMat = new THREE.MeshStandardMaterial({ color: 0xf3a6bf, roughness: 0.72, metalness: 0.02 });
  const lightFurMat = new THREE.MeshStandardMaterial({ color: 0xffe5ee, roughness: 0.78 });
  const innerEarMat = new THREE.MeshStandardMaterial({ color: 0xe96f9a, roughness: 0.68 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2c1824, roughness: 0.3 });
  const highlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0xd94f7c, roughness: 0.45 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.52, 24, 18), furMat);
  body.scale.set(0.78, 1.05, 0.82);
  body.position.y = 0.67;
  group.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16), lightFurMat);
  belly.scale.set(0.82, 1.08, 0.3);
  belly.position.set(0, 0.66, 0.43);
  group.add(belly);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.43, 24, 18), furMat);
  head.scale.set(1, 0.93, 0.96);
  head.position.set(0, 1.35, 0.09);
  group.add(head);

  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), furMat);
    ear.scale.set(0.58, 1.7, 0.38);
    ear.position.set(side * 0.2, 1.94, 0.03);
    ear.rotation.z = side * -0.14;
    ear.rotation.x = -0.08;
    group.add(ear);

    const innerEar = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), innerEarMat);
    innerEar.scale.set(0.45, 1.68, 0.2);
    innerEar.position.set(side * 0.2, 1.96, 0.16);
    innerEar.rotation.z = side * -0.14;
    innerEar.rotation.x = -0.08;
    group.add(innerEar);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 12), darkMat);
    eye.position.set(side * 0.17, 1.44, 0.43);
    group.add(eye);

    const eyeShine = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), highlightMat);
    eyeShine.position.set(side * 0.155, 1.47, 0.49);
    group.add(eyeShine);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), innerEarMat);
    cheek.scale.set(1.25, 0.65, 0.32);
    cheek.position.set(side * 0.23, 1.27, 0.45);
    group.add(cheek);

    const rearFoot = new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 14), furMat);
    rearFoot.scale.set(1.15, 0.58, 1.25);
    rearFoot.position.set(side * 0.35, 0.28, 0.18);
    group.add(rearFoot);
    rearFeet.push({ mesh: rearFoot, baseY: rearFoot.position.y });

    const frontPaw = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), lightFurMat);
    frontPaw.scale.set(0.65, 1.15, 0.62);
    frontPaw.position.set(side * 0.22, 0.69, 0.54);
    frontPaw.rotation.z = side * -0.08;
    group.add(frontPaw);
    frontPaws.push({ mesh: frontPaw, baseY: frontPaw.position.y });
  });

  const muzzleLeft = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 14), lightFurMat);
  muzzleLeft.scale.set(1, 0.78, 0.68);
  muzzleLeft.position.set(-0.105, 1.28, 0.42);
  group.add(muzzleLeft);
  const muzzleRight = muzzleLeft.clone();
  muzzleRight.position.x = 0.105;
  group.add(muzzleRight);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 12), noseMat);
  nose.scale.set(1.05, 0.72, 0.72);
  nose.position.set(0, 1.34, 0.545);
  group.add(nose);

  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.23, 18, 14), lightFurMat);
  tail.position.set(0.37, 0.67, -0.4);
  group.add(tail);

  group.userData.walkParts = { rearFeet, frontPaws };

  return group;
}

const rabbits = [];
for (let i = 0; i < 4; i++) {
  const rabbitMesh = createRabbit();
  islandGroup.add(rabbitMesh);

  rabbits.push({
    mesh: rabbitMesh,
    orbitRadius: 2.8 + Math.random() * 3.2,
    orbitSpeed: (0.12 + Math.random() * 0.15) * (i % 2 === 0 ? 1 : -1),
    phase: (i / 4) * Math.PI * 2,
    baseY: 4.05,
    walkSpeed: 4.2 + Math.random() * 0.8,
    scale: 0.75 + Math.random() * 0.25,
  });
  rabbits[i].mesh.scale.setScalar(rabbits[i].scale);
}

function updateRabbits(time) {
  rabbits.forEach((r) => {
    const angle = r.phase + time * r.orbitSpeed;
    const sign = Math.sign(r.orbitSpeed) || 1;

    const x = Math.cos(angle) * r.orbitRadius;
    const z = Math.sin(angle) * r.orbitRadius;
    r.mesh.position.set(x, r.baseY, z);

    const dx = -Math.sin(angle) * sign;
    const dz = Math.cos(angle) * sign;
    r.mesh.rotation.y = Math.atan2(dx, dz);
    const stride = Math.sin(time * r.walkSpeed + r.phase);
    const liftLeft = Math.max(0, stride) * 0.07;
    const liftRight = Math.max(0, -stride) * 0.07;
    const { frontPaws, rearFeet } = r.mesh.userData.walkParts;

    frontPaws[0].mesh.rotation.x = stride * 0.52;
    frontPaws[1].mesh.rotation.x = -stride * 0.52;
    rearFeet[0].mesh.rotation.x = -stride * 0.42;
    rearFeet[1].mesh.rotation.x = stride * 0.42;
    frontPaws[0].mesh.position.y = frontPaws[0].baseY + liftLeft;
    rearFeet[1].mesh.position.y = rearFeet[1].baseY + liftLeft;
    frontPaws[1].mesh.position.y = frontPaws[1].baseY + liftRight;
    rearFeet[0].mesh.position.y = rearFeet[0].baseY + liftRight;
    r.mesh.rotation.z = Math.sin(time * r.walkSpeed * 2 + r.phase) * 0.018;
  });
}

// LANTERNS & MESSAGES WITH IMAGES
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

function createLanternTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "#ff4d4d");
  grad.addColorStop(0.5, "#e63946");
  grad.addColorStop(1, "#ffb703");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "#ffd700";
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 120, 120);
  return new THREE.CanvasTexture(canvas);
}

const lanternTex = createLanternTexture();

function createLanternMesh() {
  const group = new THREE.Group();

  const bodyGeo = new THREE.CylinderGeometry(0.6, 0.45, 1.4, 6);
  const bodyMat = new THREE.MeshStandardMaterial({
    map: lanternTex,
    emissive: 0xff7700,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  group.add(body);

  const capGeo = new THREE.CylinderGeometry(0.63, 0.63, 0.1, 6);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    metalness: 0.5,
  });
  const capTop = new THREE.Mesh(capGeo, capMat);
  capTop.position.y = 0.7;
  group.add(capTop);

  const tagGeo = new THREE.PlaneGeometry(0.35, 0.7);
  const tagMat = new THREE.MeshBasicMaterial({
    color: 0xd90429,
    side: THREE.DoubleSide,
  });
  const tag = new THREE.Mesh(tagGeo, tagMat);
  tag.position.set(0, -1.1, 0);
  group.add(tag);

  const spriteMat = new THREE.SpriteMaterial({
    map: createParticleTexture(),
    color: 0xffaa00,
    transparent: true,
    opacity: 0.7,
    blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Sprite(spriteMat);
  glow.scale.set(3.2, 3.2, 1);
  group.add(glow);

  const hitGeo = new THREE.SphereGeometry(1.6, 8, 8);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  group.add(hitMesh);

  return { group, hitMesh };
}

const lanternCount = isMobile ? 24 : 38;
for (let i = 0; i < lanternCount; i++) {
  const { group: lantern, hitMesh } = createLanternMesh();

  const radius = 9 + Math.random() * 25;
  const angle = Math.random() * Math.PI * 2;
  const y = -1 + Math.random() * 30;

  lantern.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);

  const wishData = wishList[Math.floor(Math.random() * wishList.length)];

  lantern.userData = {
    speedY: 0.008 + Math.random() * 0.012,
    swingSpeed: 0.8 + Math.random() * 1.2,
    initialX: lantern.position.x,
    initialZ: lantern.position.z,
    wish: wishData.text,
    imgUrl: wishData.img,
    id: i,
  };

  const sc = 0.75 + Math.random() * 0.5;
  lantern.scale.set(sc, sc, sc);

  hitMesh.userData.parentLantern = lantern;

  lanternsGroup.add(lantern);
  lanterns.push(lantern);
  interactiveObjects.push(hitMesh);
}

// FALLING PETALS & STARS
const fallingPetalsCount = isMobile ? 80 : 180;
const petalsGeo = new THREE.BufferGeometry();
const petalsPos = new Float32Array(fallingPetalsCount * 3);
const petalsData = [];

for (let i = 0; i < fallingPetalsCount; i++) {
  petalsPos[i * 3] = (Math.random() - 0.5) * 36;
  petalsPos[i * 3 + 1] = Math.random() * 36;
  petalsPos[i * 3 + 2] = (Math.random() - 0.5) * 36;

  petalsData.push({
    speedY: 0.02 + Math.random() * 0.03,
  });
}

petalsGeo.setAttribute("position", new THREE.BufferAttribute(petalsPos, 3));
const petalsMat = new THREE.PointsMaterial({
  size: isMobile ? 0.35 : 0.3,
  color: 0xf7d1d5,
  transparent: true,
  opacity: 0.75,
  map: createParticleTexture(),
  blending: THREE.NormalBlending,
  depthWrite: false,
});

const petalsParticles = new THREE.Points(petalsGeo, petalsMat);
scene.add(petalsParticles);

const starCount = isMobile ? 400 : 900;
const starGeo = new THREE.BufferGeometry();
const starPos = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  starPos[i * 3] = (Math.random() - 0.5) * 180;
  starPos[i * 3 + 1] = Math.random() * 90;
  starPos[i * 3 + 2] = (Math.random() - 0.5) * 180;
}
starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
const starMat = new THREE.PointsMaterial({
  color: 0xffffff,
  size: 0.4,
  transparent: true,
  opacity: 0.7,
});
scene.add(new THREE.Points(starGeo, starMat));

// FIREWORKS
let fireworks = [];
function createFirework(pos) {
  const pCount = 50;
  const pGeo = new THREE.BufferGeometry();
  const pPositions = new Float32Array(pCount * 3);
  const velocities = [];

  for (let i = 0; i < pCount; i++) {
    pPositions[i * 3] = pos.x;
    pPositions[i * 3 + 1] = pos.y;
    pPositions[i * 3 + 2] = pos.z;

    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI;
    const speed = 0.08 + Math.random() * 0.12;

    velocities.push(
      new THREE.Vector3(
        speed * Math.sin(phi) * Math.cos(theta),
        speed * Math.sin(phi) * Math.sin(theta),
        speed * Math.cos(phi),
      ),
    );
  }

  pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
  const pMat = new THREE.PointsMaterial({
    size: 0.35,
    color: 0xffd700,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
  });

  const pMesh = new THREE.Points(pGeo, pMat);
  scene.add(pMesh);

  fireworks.push({ mesh: pMesh, velocities: velocities, life: 1.0 });
}

// RAYCASTER & INTERACTION
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let targetCamPos = null;
let targetCamTarget = null;
let selectedLantern = null;

const wishModal = document.getElementById("wishModal");
const wishText = document.getElementById("wishText");
const wishImage = document.getElementById("wishImage");
const closeWishBtn = document.getElementById("closeWishBtn");

let pointerDownPos = { x: 0, y: 0 };

function onPointerDown(event) {
  pointerDownPos.x =
    event.clientX || (event.touches && event.touches[0].clientX) || 0;
  pointerDownPos.y =
    event.clientY || (event.touches && event.touches[0].clientY) || 0;
}

function onPointerUp(event) {
  if (event.target.closest(".top-bar") || event.target.closest(".wish-modal"))
    return;

  const clientX =
    event.clientX ||
    (event.changedTouches && event.changedTouches[0].clientX) ||
    0;
  const clientY =
    event.clientY ||
    (event.changedTouches && event.changedTouches[0].clientY) ||
    0;

  const distMoved = Math.hypot(
    clientX - pointerDownPos.x,
    clientY - pointerDownPos.y,
  );
  if (distMoved > 8) return;

  mouse.x = (clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(mouse, camera);
  const intersects = raycaster.intersectObjects(interactiveObjects, false);

  if (intersects.length > 0) {
    const hitMesh = intersects[0].object;
    selectedLantern = hitMesh.userData.parentLantern || hitMesh.parent;
    const lPos = selectedLantern.position;

    createFirework(lPos);

    const offset = new THREE.Vector3()
      .subVectors(camera.position, lPos)
      .normalize()
      .multiplyScalar(5.5);
    targetCamPos = new THREE.Vector3().addVectors(lPos, offset);
    targetCamTarget = lPos.clone();

    wishText.innerHTML = selectedLantern.userData.wish;
    wishImage.src = selectedLantern.userData.imgUrl;

    setTimeout(() => {
      wishModal.classList.add("active");
    }, 300);
  }
}

window.addEventListener("pointerdown", onPointerDown, { passive: true });
window.addEventListener("pointerup", onPointerUp, { passive: true });

function resetCamera() {
  targetCamPos = DEFAULT_CAM_POS.clone();
  targetCamTarget = DEFAULT_CAM_TARGET.clone();
  selectedLantern = null;
}

function closeWishCard(e) {
  if (e) {
    e.stopPropagation();
    e.preventDefault();
  }
  if (!wishModal.classList.contains("active")) return;
  wishModal.classList.remove("active");
  // Stop camera lerp - user keeps angle of view
  targetCamPos = null;
  targetCamTarget = null;
  selectedLantern = null;
}

closeWishBtn.addEventListener("click", closeWishCard);
closeWishBtn.addEventListener("touchend", closeWishCard);

wishModal.addEventListener("click", (e) => {
  if (e.target === wishModal) closeWishCard(e);
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeWishCard();
});

// AUDIO
const bgm = document.getElementById("bgm");
const audioBtn = document.getElementById("audio-btn");

function updateAudioButton() {
  audioBtn.innerHTML = bgm.paused
    ? '<i class="fas fa-music" style="opacity:0.5;"></i>'
    : '<i class="fas fa-volume-up"></i>';
}

async function startAudio() {
  try {
    await bgm.play();
    updateAudioButton();
    return true;
  } catch {
    updateAudioButton();
    return false;
  }
}

async function unlockAudio(event) {
  if (event.target.closest?.("#audio-btn")) return;
  if (await startAudio()) {
    document.removeEventListener("pointerdown", unlockAudio);
    document.removeEventListener("keydown", unlockAudio);
  }
}

audioBtn.addEventListener("click", async () => {
  if (bgm.paused) {
    await startAudio();
  } else {
    bgm.pause();
    updateAudioButton();
  }
});

bgm.addEventListener("play", updateAudioButton);
bgm.addEventListener("pause", updateAudioButton);
document.addEventListener("pointerdown", unlockAudio, { passive: true });
document.addEventListener("keydown", unlockAudio);
updateAudioButton();
startAudio();

// ANIMATION
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  const time = clock.getElapsedTime();

  lanterns.forEach((lantern) => {
    lantern.position.y += lantern.userData.speedY;
    lantern.position.x =
      lantern.userData.initialX +
      Math.sin(time * lantern.userData.swingSpeed + lantern.userData.id) * 0.4;
    lantern.position.z =
      lantern.userData.initialZ +
      Math.cos(time * lantern.userData.swingSpeed + lantern.userData.id) * 0.4;
    lantern.rotation.y += 0.005;

    if (lantern.position.y > 30) {
      lantern.position.y = -3;
    }
  });

  const pPos = petalsGeo.attributes.position.array;
  for (let i = 0; i < fallingPetalsCount; i++) {
    pPos[i * 3 + 1] -= petalsData[i].speedY;
    pPos[i * 3] += Math.sin(time + i) * 0.01;
    pPos[i * 3 + 2] += Math.cos(time + i) * 0.01;

    if (pPos[i * 3 + 1] < -3) {
      pPos[i * 3 + 1] = 30;
      pPos[i * 3] = (Math.random() - 0.5) * 36;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 36;
    }
  }
  petalsGeo.attributes.position.needsUpdate = true;

  for (let i = fireworks.length - 1; i >= 0; i--) {
    const fw = fireworks[i];
    fw.life -= delta * 1.2;
    const posArr = fw.mesh.geometry.attributes.position.array;

    for (let j = 0; j < fw.velocities.length; j++) {
      posArr[j * 3] += fw.velocities[j].x;
      posArr[j * 3 + 1] += fw.velocities[j].y;
      posArr[j * 3 + 2] += fw.velocities[j].z;
    }
    fw.mesh.geometry.attributes.position.needsUpdate = true;
    fw.mesh.material.opacity = fw.life;

    if (fw.life <= 0) {
      scene.remove(fw.mesh);
      fireworks.splice(i, 1);
    }
  }

  islandGroup.rotation.y = Math.sin(time * 0.15) * 0.05;

  updateRabbits(time);

  if (targetCamPos && targetCamTarget) {
    camera.position.lerp(targetCamPos, 0.04);
    controls.target.lerp(targetCamTarget, 0.04);

    if (camera.position.distanceTo(targetCamPos) < 0.1) {
      targetCamPos = null;
      targetCamTarget = null;
    }
  }

  controls.update();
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
  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, width < 768 ? 1.5 : 2),
  );
});
