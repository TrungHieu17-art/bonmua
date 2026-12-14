/* =====================================================================
 *  ĐÊM GIÁNG SINH — TRẠM GỬI LỜI NHẮN — Three.js (import * as THREE) + OrbitControls
 *
 *  Cấu trúc (đọc từ trên xuống):
 *   1. Core        : renderer, camera, controls, ánh sáng, helper, texture
 *   2. Sky         : bầu trời xanh tím, sao, trăng, cực quang, núi tuyết, sương, tuyết rơi
 *   3. Island      : đảo tuyết giữa trời + cây thông Noel khổng lồ (điểm tụ), quà, người tuyết, hòm thư
 *   4. Letters     : phong thư phát sáng bay vòng quanh cây (chạm để đọc thư của người lạ)
 *   5. Santa       : ông già Noel (GLB) + 4 tuần lộc Stag (GLB, hoạt ảnh Gallop) + xe tự dựng + dây cương lượn sóng (AI đồng hành)
 *   6. Effects     : hạt sáng (đuôi/nổ), phong thư bay lên ngôi sao trên đỉnh cây (launchLetter)
 *   7. Interaction : raycast, camera, âm thanh, intro
 *   8. Loop
 *
 *  Dòng chảy: các phong thư bay CÙNG CHIỀU quanh cây; thư mới gửi bay từ phía người xem lên ngôi sao
 *  rồi gia nhập dòng thư → số phong thư tăng theo số thư thật.
 *  Cầu nối với React qua handlers (onLetterOpen, onCompanionOpen, onMailboxOpen, onIntroFlightDone, onAudioChange)
 *  và API trả về (launchLetter, companion*, closeWish...).
 * ===================================================================== */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

// Giữ nguyên bảng màu hex như thiết kế (không để color management của three tự diễn giải lại)
THREE.ColorManagement.enabled = false;

export function createScene(container, handlers = {}) {
  const noop = () => {};
  const onLetterOpen = handlers.onLetterOpen || noop;
  const onIntroFlightDone = handlers.onIntroFlightDone || noop;
  const onAudioChange = handlers.onAudioChange || noop;
  const onCompanionOpen = handlers.onCompanionOpen || noop;
  const onMailboxOpen = handlers.onMailboxOpen || noop;

  const isMobile =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768;

  // ───────────────────────────────────────────────────────────────────
  // 1. CORE
  // ───────────────────────────────────────────────────────────────────
  const CENTER = new THREE.Vector3(0, 8, 0); // tâm dòng phong thư (giữa thân cây)
  const STAR_POS = new THREE.Vector3(0, 15.4, 0); // ngôi sao trên đỉnh cây — đích của thư

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x242a5c, 0.0026);

  const camera = new THREE.PerspectiveCamera(isMobile ? 60 : 45, window.innerWidth / window.innerHeight, 0.1, 1500);
  const DEFAULT_CAM_POS = isMobile ? new THREE.Vector3(0, 13, 66) : new THREE.Vector3(0, 10, 44);
  const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 8.5, 0);
  const INTRO_CAM_POS = new THREE.Vector3(-14, 30, 100);
  camera.position.copy(INTRO_CAM_POS);

  const renderer = new THREE.WebGLRenderer({ antialias: !isMobile, alpha: false, powerPreference: "high-performance" });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x14183a);
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.maxPolarAngle = Math.PI / 2 + 0.2;
  controls.minDistance = 10;
  controls.maxDistance = 110;
  controls.enablePan = false;
  controls.target.copy(DEFAULT_CAM_TARGET);

  scene.add(new THREE.AmbientLight(0x6670b8, 1.0));
  scene.add(new THREE.HemisphereLight(0xb7c4ff, 0x3a2f63, 0.55));
  const moonLight = new THREE.DirectionalLight(0xc9d7ff, 0.8);
  moonLight.position.set(-25, 35, 25);
  scene.add(moonLight);
  // Ánh sáng ấm rọi lên thân cây từ phía trước (đơn vị vật lý: cường độ lớn, suy giảm theo d²)
  const treeLight = new THREE.PointLight(0xffd7a0, 520, 0, 2);
  treeLight.position.set(0, 8, 13);
  scene.add(treeLight);
  const starLight = new THREE.PointLight(0xffd27a, 140, 0, 2);
  starLight.position.copy(STAR_POS);
  scene.add(starLight);

  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const lerp = THREE.MathUtils.lerp;
  const clamp = THREE.MathUtils.clamp;
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const _v = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _v3 = new THREE.Vector3();
  const _o = new THREE.Object3D();

  function makeCanvas(w, h = w) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return [c, c.getContext("2d")];
  }
  function radialTexture(stops, size = 64) {
    const [c, ctx] = makeCanvas(size);
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => g.addColorStop(o, col));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(c);
  }
  const TEX = {
    softDot: radialTexture([[0, "rgba(255,255,255,0.95)"], [0.4, "rgba(255,255,255,0.5)"], [1, "rgba(255,255,255,0)"]], 32),
    glow: radialTexture([[0, "rgba(255,255,255,1)"], [0.25, "rgba(255,255,255,0.45)"], [1, "rgba(255,255,255,0)"]], 128),
    puff: (() => {
      const [c, ctx] = makeCanvas(128);
      [[64, 66, 40], [38, 74, 28], [92, 72, 30], [54, 48, 26], [80, 52, 24]].forEach(([x, y, r]) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, "rgba(255,255,255,0.9)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 128, 128);
      });
      return new THREE.CanvasTexture(c);
    })(),
  };

  /** Hạt lấp lánh (sao, đốm sáng): kích thước/pha riêng từng hạt. */
  function createSparkleMaterial({ attenuate = false, twinkleSpeed = 1.5 } = {}) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: renderer.getPixelRatio() },
        uSpeed: { value: twinkleSpeed },
        uAttenuate: { value: attenuate ? 1 : 0 },
      },
      vertexShader: /* glsl */ `
        attribute float aSize; attribute float aPhase; attribute vec3 aColor;
        uniform float uTime, uPixelRatio, uSpeed, uAttenuate;
        varying float vAlpha; varying vec3 vColor;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          vAlpha = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * uSpeed + aPhase));
          vColor = aColor;
          float s = aSize * uPixelRatio;
          gl_PointSize = mix(s, s * (40.0 / -mv.z), uAttenuate);
        }`,
      fragmentShader: /* glsl */ `
        varying float vAlpha; varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(vColor, pow(smoothstep(0.5, 0.0, d), 1.8) * vAlpha);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  const sparkleMaterials = [];
  function sparklePoints(positions, sizes, colors, mat) {
    const n = sizes.length;
    const phase = new Float32Array(n).map(() => Math.random() * TAU);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    sparkleMaterials.push(mat);
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    return pts;
  }

  const stdMat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });
  const softMat = (color) => stdMat(color, { flatShading: false, roughness: 0.7 });
  const glowMat = (color, intensity = 0.9) => stdMat(color, { emissive: color, emissiveIntensity: intensity });
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x1b1f45, side: THREE.BackSide });
  const outline = (mesh, s = 1.06) => {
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
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);

  // ───────────────────────────────────────────────────────────────────
  // 2. SKY — bầu trời xanh tím, sao, trăng, cực quang, núi tuyết, sương, tuyết rơi
  // ───────────────────────────────────────────────────────────────────
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(700, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: /* glsl */ `
        varying vec3 vP;
        void main() {
          float h = normalize(vP).y;
          vec3 top = vec3(0.06, 0.08, 0.22);
          vec3 mid = vec3(0.14, 0.18, 0.42);
          vec3 low = vec3(0.34, 0.30, 0.56);
          vec3 c = mix(low, mid, smoothstep(-0.12, 0.30, h));
          c = mix(c, top, smoothstep(0.25, 0.95, h));
          c += vec3(0.30, 0.12, 0.12) * exp(-pow((h - 0.02) * 5.5, 2.0));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  scene.add(sky);

  (() => {
    const count = isMobile ? 220 : 420;
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const y = rand(0.08, 1);
      const r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * r * 600, y * 600, Math.sin(a) * r * 600], i * 3);
      size[i] = rand(2, 5);
      col.set(Math.random() < 0.3 ? [1, 0.9, 0.75] : [0.8, 0.88, 1], i * 3);
    }
    sparklePoints(pos, size, col, createSparkleMaterial({ twinkleSpeed: 1.2 }));
  })();

  // Trăng mờ, cực quang, dãy núi tuyết 3 lớp + đèn làng xa
  const decorMats = []; // ShaderMaterial cần uTime
  (() => {
    const moon = new THREE.Mesh(new THREE.CircleGeometry(20, 48), new THREE.MeshBasicMaterial({ color: 0xe8eeff, fog: false, transparent: true, opacity: 0.92 }));
    moon.position.set(-170, 120, -420);
    moon.lookAt(0, 0, 0);
    const moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: TEX.glow, color: 0xaebcff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    );
    moonHalo.scale.set(130, 130, 1);
    moonHalo.position.copy(moon.position);
    scene.add(moon, moonHalo);

    // Cực quang: ba vòng cung lụa sáng quanh chân trời (nhìn từ hướng nào cũng có, không lộ cạnh)
    [
      { ang: 0.6, len: 2.2, r: 300, y: 85, h: 70, a: [0.3, 1.0, 0.7], b: [0.7, 0.5, 1.0], seed: 0 },
      { ang: 3.4, len: 2.6, r: 330, y: 105, h: 60, a: [0.5, 0.9, 1.0], b: [1.0, 0.6, 0.85], seed: 3 },
      { ang: 5.2, len: 1.8, r: 310, y: 95, h: 55, a: [0.4, 1.0, 0.8], b: [0.9, 0.55, 1.0], seed: 5 },
    ].forEach((d) => {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uSeed: { value: d.seed }, uA: { value: new THREE.Vector3(...d.a) }, uB: { value: new THREE.Vector3(...d.b) } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
        vertexShader: /* glsl */ `
          uniform float uTime, uSeed; varying vec2 vUv;
          void main() {
            vUv = uv; vec3 p = position;
            float u = uv.x * 380.0;
            p.y += sin(u * 0.03 + uTime * 0.35 + uSeed) * 7.0 + sin(u * 0.011 + uSeed) * 5.0;
            p.xz *= 1.0 + sin(u * 0.02 + uTime * 0.25) * 0.04;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uSeed; uniform vec3 uA, uB; varying vec2 vUv;
          void main() {
            float fall = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
            float streak = 0.5 + 0.5 * sin(vUv.x * 46.0 + uTime * 0.7 + sin(vUv.x * 11.0 + uTime * 0.4 + uSeed) * 2.2);
            streak = mix(0.35, 1.0, streak);
            float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
            vec3 col = mix(uA, uB, clamp(vUv.x + 0.2 * sin(uTime * 0.15 + uSeed), 0.0, 1.0));
            gl_FragColor = vec4(col, fall * streak * edge * 0.3);
          }`,
      });
      const m = new THREE.Mesh(new THREE.CylinderGeometry(d.r, d.r, d.h, 96, 1, true, d.ang, d.len), mat);
      m.position.y = d.y;
      scene.add(m);
      decorMats.push(mat);
    });

    // Dãy núi tuyết 3 lớp dạng VÒNG KHÉP KÍN 360° (hàm độ cao tuần hoàn nên không có mối nối) + đèn làng ấm
    const ring = (r, base, amp, color, seed) => {
      const seg = 360;
      const pos = [];
      const idx = [];
      const tops = [];
      for (let i = 0; i <= seg; i++) {
        const ang = (i / seg) * TAU;
        const h = base + amp * (0.55 * Math.abs(Math.sin(ang * 3 + seed)) + 0.3 * Math.sin(ang * 7 + seed * 2.1) + 0.15 * Math.sin(ang * 17 + seed * 3.7));
        const x = Math.cos(ang) * r;
        const z = Math.sin(ang) * r;
        pos.push(x, h, z, x, -120, z);
        tops.push([x, h, z]);
        if (i < seg) {
          const k = i * 2;
          idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setIndex(idx);
      scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })));
      return tops;
    };
    ring(330, -10, 50, 0x4d4d90, 1.3);
    ring(270, -26, 46, 0x3b3c7c, 4.1);
    const near = ring(215, -40, 42, 0x2b2d66, 7.7);
    const count = isMobile ? 40 : 90;
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const [x, h, z] = near[(Math.random() * near.length) | 0];
      pos.set([x * 0.99, h - rand(1.5, 11), z * 0.99], i * 3);
      size[i] = rand(3, 6);
      col.set(Math.random() < 0.7 ? [1, 0.84, 0.55] : [1, 0.6, 0.5], i * 3);
    }
    sparklePoints(pos, size, col, createSparkleMaterial({ twinkleSpeed: 0.9 }));
  })();

  const mists = [];
  (() => {
    const tints = [0x8a86d8, 0xa79ad9, 0x7f9bd8, 0xc59ad0];
    for (let i = 0; i < (isMobile ? 6 : 10); i++) {
      const m = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: TEX.puff, color: tints[i % tints.length], transparent: true, opacity: rand(0.05, 0.11), depthWrite: false }),
      );
      const s = rand(40, 75);
      m.scale.set(s, s * 0.45, 1);
      const mr = rand(55, 120);
      const ma = rand(0, TAU);
      m.position.set(Math.cos(ma) * mr, rand(-6, 16), Math.sin(ma) * mr);
      scene.add(m);
      mists.push({ m, r: mr, a: ma, y: m.position.y, speed: rand(0.004, 0.01) });
    }
  })();

  const snow = (() => {
    const count = isMobile ? 350 : 750;
    const pos = new Float32Array(count * 3);
    const data = [];
    for (let i = 0; i < count; i++) {
      pos.set([rand(-60, 60), rand(-6, 36), rand(-60, 60)], i * 3);
      data.push({ v: rand(0.5, 1.3), p: Math.random() * TAU, a: rand(0.2, 0.6) });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.3, map: TEX.softDot, color: 0xeef3ff, transparent: true, opacity: 0.9, depthWrite: false }));
    pts.frustumCulled = false;
    scene.add(pts);
    return { geo, pos, data, count };
  })();
  function updateSnow(dt, time) {
    const { pos, data, count, geo } = snow;
    for (let i = 0; i < count; i++) {
      const d = data[i];
      pos[i * 3 + 1] -= d.v * dt;
      pos[i * 3] += Math.sin(time * 0.6 + d.p) * d.a * dt;
      pos[i * 3 + 2] += Math.cos(time * 0.5 + d.p) * d.a * 0.6 * dt;
      if (pos[i * 3 + 1] < -6) pos[i * 3 + 1] = 36;
    }
    geo.attributes.position.needsUpdate = true;
  }

  // ───────────────────────────────────────────────────────────────────
  // 3. ISLAND — đảo tuyết + cây thông Noel khổng lồ (điểm tụ), quà, người tuyết, hòm thư
  // ───────────────────────────────────────────────────────────────────
  const island = new THREE.Group();
  scene.add(island);

  // Thân đảo: nón đá ngược + mặt tuyết + cột băng
  (() => {
    const rock = new THREE.Mesh(new THREE.ConeGeometry(9.2, 9, 8), stdMat(0x59608f));
    rock.rotation.x = Math.PI;
    rock.position.y = -4.9;
    const rock2 = new THREE.Mesh(new THREE.ConeGeometry(4.6, 6, 7), stdMat(0x4b527d));
    rock2.rotation.x = Math.PI;
    rock2.position.set(2.6, -9.6, -1);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 8.6, 0.9, 10), stdMat(0xeef4ff, { roughness: 0.6 }));
    top.position.y = -0.25;
    island.add(rock, rock2, top);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + 0.2;
      const ice = new THREE.Mesh(new THREE.ConeGeometry(rand(0.2, 0.35), rand(1, 2.4), 4), stdMat(0xcfe6ff, { emissive: 0x8fb8ff, emissiveIntensity: 0.25 }));
      ice.rotation.x = Math.PI;
      ice.position.set(Math.cos(a) * 8.2, -5.3 + rand(-0.8, 0.5), Math.sin(a) * 8.2);
      island.add(ice);
    }
    for (let i = 0; i < 14; i++) {
      const a = rand(0, TAU);
      const bump = ball(rand(0.5, 1.1), softMat(0xf6f9ff), 1.5, 0.45, 1.3);
      bump.position.set(Math.cos(a) * rand(3.5, 8), 0.2, Math.sin(a) * rand(3.5, 8));
      island.add(bump);
    }
  })();

  // Cây thông Noel: thân + 5 tầng lá + tuyết + dây đèn nhấp nháy + bóng trang trí + ngôi sao
  const bulbs = [];
  const star = { mesh: null, glow: null, pulse: 0 };
  (() => {
    const tree = new THREE.Group();
    island.add(tree);
    const leaf = stdMat(0x2c6b4d);
    const leaf2 = stdMat(0x35805a);
    const trunk = cyl(0.6, 0.8, 1.8, stdMat(0x6a4a3a), 8);
    trunk.position.y = 0.8;
    tree.add(trunk);
    const tiers = [[4.6, 4.4], [3.8, 4.0], [3.1, 3.6], [2.4, 3.2], [1.7, 2.8]];
    tiers.forEach(([r, h], i) => {
      const y0 = 1.5 + i * 2.45;
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), i % 2 ? leaf2 : leaf);
      c.position.y = y0 + h / 2;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.62, h * 0.42, 10), stdMat(0xf4f8ff));
      cap.position.y = y0 + h * 0.8;
      tree.add(c, cap);
    });
    // dây đèn xoắn quanh cây
    const bulbGeo = new THREE.SphereGeometry(0.12, 8, 6);
    const palette = [0xff5a5a, 0xffd96a, 0x7ad0ff, 0xffffff, 0x8affb0];
    for (let i = 0; i < (isMobile ? 55 : 90); i++) {
      const t = i / (isMobile ? 55 : 90);
      const y = 2.0 + t * 11.4;
      const r = 4.3 * Math.pow(1 - t, 0.95) + 0.35;
      const a = t * TAU * 7;
      const b = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: palette[i % palette.length], fog: false }));
      b.position.set(Math.cos(a) * r * 1.03, y, Math.sin(a) * r * 1.03);
      tree.add(b);
      bulbs.push({ b, p: i * 0.9 });
    }
    // bóng trang trí bóng loáng
    for (let i = 0; i < 18; i++) {
      const t = rand(0.08, 0.9);
      const r = 4.3 * Math.pow(1 - t, 0.95) + 0.5;
      const a = rand(0, TAU);
      const o = new THREE.Mesh(
        new THREE.SphereGeometry(rand(0.22, 0.34), 12, 10),
        new THREE.MeshStandardMaterial({ color: [0xd8383a, 0xffc94a, 0x4a7ad8, 0xff8fb0][i % 4], metalness: 0.6, roughness: 0.28 }),
      );
      o.position.set(Math.cos(a) * r * 1.0, 2.0 + t * 11.4, Math.sin(a) * r * 1.0);
      tree.add(o);
    }
    // ngôi sao vàng trên đỉnh
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? 0.42 : 0.95;
      const ang = (i / 10) * TAU + Math.PI / 2;
      if (i === 0) sh.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else sh.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    sh.closePath();
    const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 1 });
    sg.center();
    star.mesh = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0xffd95a, emissive: 0xffc830, emissiveIntensity: 1.1, metalness: 0.3, roughness: 0.4 }));
    star.mesh.position.copy(STAR_POS);
    star.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffd27a, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    star.glow.scale.set(9, 9, 1);
    star.glow.position.copy(STAR_POS);
    scene.add(star.mesh, star.glow);

    // quà dưới gốc cây
    const gifts = [0xd8383a, 0x2f8f5a, 0xe8b84a, 0x4a7ad8, 0xd8383a, 0xffffff];
    gifts.forEach((c, i) => {
      const a = (i / gifts.length) * TAU + 0.4;
      const rr = rand(4.6, 6.4);
      const s = rand(0.9, 1.5);
      const g = new THREE.Group();
      g.position.set(Math.cos(a) * rr, 0.2 + s / 2, Math.sin(a) * rr);
      g.rotation.y = rand(0, TAU);
      const gm = outline(box(s, s, s, stdMat(c)), 1.04);
      const rib = stdMat(c === 0xe8b84a ? 0xd8383a : 0xffd96a, { emissive: 0xffc830, emissiveIntensity: 0.25 });
      const r1 = box(s * 1.04, s * 1.04, s * 0.16, rib);
      const r2 = box(s * 0.16, s * 1.04, s * 1.04, rib);
      const bow = ball(s * 0.16, rib, 1.4, 0.8, 1);
      bow.position.y = s / 2 + 0.05;
      g.add(gm, r1, r2, bow);
      island.add(g);
    });
  })();

  // Vòng đèn, thông nhỏ, người tuyết, hòm thư, đèn đường, chim, cốc ca cao
  const steam = [];
  let snowman = null;
  let bird = null;
  let mailboxHit = null;
  (() => {
    const pineMat = stdMat(0x2f6a66);
    const snowMat = stdMat(0xf4f8ff);
    const trunkM = stdMat(0x6a4a3a);
    const pine = (x, z, s) => {
      const g = new THREE.Group();
      g.position.set(x, 0.1, z);
      g.scale.setScalar(s);
      const t = cyl(0.12, 0.16, 0.5, trunkM, 6);
      t.position.y = 0.25;
      g.add(t);
      [[1.0, 0.95, 0.35], [0.78, 0.85, 1.0], [0.55, 0.75, 1.6]].forEach(([r, h, y]) => {
        const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), pineMat);
        c.position.y = y + h / 2;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.62, h * 0.45, 8), snowMat);
        cap.position.y = y + h * 0.78;
        g.add(c, cap);
      });
      for (let i = 0; i < 7; i++) {
        const a = i * 1.1;
        const rr = 0.85 * (1 - (i / 9) * 0.8);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffe0a0 : 0xff8a8a, fog: false }));
        bulb.position.set(Math.cos(a) * rr, 0.55 + i * 0.25, Math.sin(a) * rr);
        g.add(bulb);
        bulbs.push({ b: bulb, p: i * 0.7 });
      }
      island.add(g);
    };
    pine(-7.0, -2.4, 1.8);
    pine(7.4, -3.2, 1.5);
    pine(-3.8, -7.0, 1.4);
    pine(3.4, -7.4, 1.7);

    // Người tuyết đội mũ, quàng khăn đỏ
    const white = softMat(0xf6faff);
    const sm = new THREE.Group();
    sm.position.set(6.2, 0.15, 4.2);
    sm.rotation.y = -0.7;
    sm.scale.setScalar(1.9);
    const b1 = outline(ball(0.4, white), 1.06);
    b1.position.y = 0.4;
    const b2 = outline(ball(0.3, white), 1.06);
    b2.position.y = 0.95;
    const head = new THREE.Group();
    head.position.y = 1.36;
    head.add(outline(ball(0.22, white), 1.06));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 6), stdMat(0xff9a5a));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, -0.01, 0.25);
    head.add(nose);
    [-1, 1].forEach((s) => {
      const eye = ball(0.03, new THREE.MeshBasicMaterial({ color: 0x1b1f45 }));
      eye.position.set(s * 0.08, 0.07, 0.19);
      head.add(eye);
    });
    const hat = cyl(0.14, 0.15, 0.2, stdMat(0x27325e), 10);
    hat.position.y = 0.26;
    const brim = cyl(0.24, 0.24, 0.03, stdMat(0x27325e), 12);
    brim.position.y = 0.17;
    head.add(hat, brim);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 6, 14), stdMat(0xd8383a));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.15;
    sm.add(b1, b2, head, scarf);
    [-1, 1].forEach((s) => {
      const arm = cyl(0.015, 0.02, 0.5, stdMat(0x6a4a3a), 5);
      arm.position.set(s * 0.42, 1.0, 0);
      arm.rotation.z = s * 1.0;
      sm.add(arm);
    });
    island.add(sm);
    snowman = { head };

    // Hòm thư: chạm vào để mở hòm thư viết thư
    const mb = new THREE.Group();
    mb.position.set(-6.2, 0, 4.6);
    mb.rotation.y = 0.5;
    mb.scale.setScalar(1.8);
    const post = cyl(0.07, 0.08, 1.1, stdMat(0x7a5a45), 6);
    post.position.y = 0.55;
    const boxM = outline(box(0.8, 0.5, 0.5, stdMat(0xc62d2d)), 1.05);
    boxM.position.y = 1.25;
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.8, 10, 1, false, 0, Math.PI), stdMat(0xa82525));
    roof.rotation.z = Math.PI / 2;
    roof.rotation.y = Math.PI / 2;
    roof.position.y = 1.5;
    const flag = box(0.28, 0.16, 0.03, stdMat(0xffd96a, { emissive: 0xffc830, emissiveIntensity: 0.4 }));
    flag.position.set(0.5, 1.4, 0);
    const slot = box(0.4, 0.04, 0.02, stdMat(0xffe6b8, { emissive: 0xffd9a0, emissiveIntensity: 0.9 }));
    slot.position.set(0, 1.28, 0.26);
    const snowCap = ball(0.3, softMat(0xf6f9ff), 1.4, 0.35, 0.9);
    snowCap.position.y = 1.7;
    mb.add(post, boxM, roof, flag, slot, snowCap);
    mailboxHit = new THREE.Mesh(new THREE.SphereGeometry(1.0, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    mailboxHit.position.y = 1.3;
    mb.add(mailboxHit);
    island.add(mb);

    // Đèn đường ấm
    const pole = cyl(0.05, 0.07, 2.4, stdMat(0x3a3f66), 6);
    pole.position.set(0, 1.2, 0);
    const bulb = ball(0.22, new THREE.MeshBasicMaterial({ color: 0xffdca0, fog: false }));
    bulb.position.set(0, 2.5, 0);
    const lamp = new THREE.Group();
    lamp.position.set(8, 0, 0.6);
    lamp.scale.setScalar(1.4);
    const lampLight = new THREE.PointLight(0xffc88a, 60, 14, 2);
    lampLight.position.copy(bulb.position);
    const lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffc88a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    lampGlow.scale.set(2.8, 2.8, 1);
    lampGlow.position.copy(bulb.position);
    lamp.add(pole, bulb, lampLight, lampGlow);
    island.add(lamp);

    // Cốc ca cao bốc khói cạnh người tuyết
    const mugG = new THREE.Group();
    mugG.position.set(4.6, 0.3, 5.4);
    mugG.scale.setScalar(2);
    mugG.add(
      outline(cyl(0.12, 0.1, 0.2, stdMat(0xfff1d6, { emissive: 0xffe6c0, emissiveIntensity: 0.2 })), 1.1),
      (() => { const h = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.02, 6, 10), stdMat(0xfff1d6)); h.position.x = 0.13; return h; })(),
    );
    island.add(mugG);
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.softDot, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      island.add(sp);
      steam.push({ sp, t: i / 4, base: mugG.position });
    }

    // Chú chim nhỏ đậu trên mái hòm thư
    const bg = new THREE.Group();
    bg.position.set(-6.2, 3.35, 4.6);
    bg.scale.setScalar(1.8);
    const body = ball(0.14, softMat(0xf6f1ea), 1, 0.9, 1.3);
    const breast = ball(0.1, softMat(0xff9a8a), 1, 0.9, 0.8);
    breast.position.set(0, -0.02, 0.1);
    const bhead = new THREE.Group();
    bhead.position.set(0, 0.1, 0.14);
    bhead.add(ball(0.09, softMat(0xf6f1ea)));
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.07, 4), stdMat(0xffa24a));
    beak.rotation.x = Math.PI / 2;
    beak.position.z = 0.1;
    const eyeB = ball(0.015, new THREE.MeshBasicMaterial({ color: 0x1b1f45 }));
    eyeB.position.set(0.05, 0.02, 0.06);
    const eyeB2 = eyeB.clone();
    eyeB2.position.x = -0.05;
    bhead.add(beak, eyeB, eyeB2);
    const tail = box(0.07, 0.015, 0.2, stdMat(0xb9b3c9));
    tail.position.set(0, 0.02, -0.22);
    tail.rotation.x = 0.25;
    bg.add(body, breast, bhead, tail);
    bg.rotation.y = -0.6;
    island.add(bg);
    bird = { g: bg, head: bhead, timer: rand(3, 6), hop: 0, y0: 3.35 };
  })();

  // Đốm sáng vàng ấm lượn quanh cây
  const motes = (() => {
    const count = isMobile ? 70 : 150;
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const col = new Float32Array(count * 3);
    const base = [];
    const palette = [[1, 0.93, 0.74], [1, 0.76, 0.66], [1, 0.85, 0.6]];
    for (let i = 0; i < count; i++) {
      base.push({ a: rand(0, TAU), r: rand(6, 17), y: rand(1, 15), s: rand(0.04, 0.12), z: rand(0.7, 1) });
      size[i] = rand(4, 9);
      col.set(palette[i % 3], i * 3);
    }
    const pts = sparklePoints(pos, size, col, createSparkleMaterial({ attenuate: true, twinkleSpeed: 2.2 }));
    return { geo: pts.geometry, base };
  })();
  function updateMotes(time) {
    const arr = motes.geo.attributes.position.array;
    motes.base.forEach((b, i) => {
      const a = b.a + time * b.s;
      arr[i * 3] = Math.cos(a) * b.r;
      arr[i * 3 + 1] = b.y + Math.sin(time * 0.7 + b.a) * 0.6;
      arr[i * 3 + 2] = Math.sin(a) * b.r * b.z;
    });
    motes.geo.attributes.position.needsUpdate = true;
  }

  // Vài tảng đá băng trôi xa
  const driftRocks = [];
  (() => {
    for (let i = 0; i < (isMobile ? 4 : 7); i++) {
      const g = new THREE.Group();
      const rad = rand(0.8, 1.6);
      const r = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 0), stdMat(0x5a6192));
      r.scale.y = 0.7;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.8, 8, 4, 0, TAU, 0, Math.PI * 0.4), stdMat(0xf2f6ff));
      cap.position.y = rad * 0.25;
      g.add(r, cap);
      const a = rand(0, TAU);
      g.position.set(Math.cos(a) * rand(28, 60), rand(-4, 18), Math.sin(a) * rand(28, 60));
      scene.add(g);
      driftRocks.push({ g, y0: g.position.y, p: rand(0, TAU), s: rand(0.3, 0.7), spin: rand(-0.15, 0.15) });
    }
  })();

  // ───────────────────────────────────────────────────────────────────
  // 4. LETTERS — phong thư phát sáng bay vòng quanh cây theo một chiều
  // ───────────────────────────────────────────────────────────────────
  const LETTER_STYLES = [
    [0xfff1d6, 0xe9d2a8],
    [0xd8383a, 0xb52a2e],
    [0x2f8f5a, 0x23704a],
    [0xf4f8ff, 0xcfd9ee],
    [0xffd96a, 0xe0b240],
  ];

  /** Phong thư có nắp, dấu sáp vàng và quầng sáng nhỏ (mặt phong thư hướng +z). */
  function makeLetter(style) {
    const [main, dark] = style;
    const group = new THREE.Group();
    const body = outline(box(1.0, 0.68, 0.06, stdMat(main, { emissive: main, emissiveIntensity: 0.22 })), 1.08);
    const fs = new THREE.Shape();
    fs.moveTo(-0.5, 0.34);
    fs.lineTo(0.5, 0.34);
    fs.lineTo(0, -0.04);
    fs.closePath();
    const flap = new THREE.Mesh(new THREE.ShapeGeometry(fs), stdMat(dark, { emissive: dark, emissiveIntensity: 0.18, side: THREE.DoubleSide }));
    flap.position.z = 0.04;
    const seal = cyl(0.1, 0.1, 0.04, stdMat(0xffc94a, { emissive: 0xffa820, emissiveIntensity: 0.8 }), 14);
    seal.rotation.x = Math.PI / 2;
    seal.position.set(0, -0.03, 0.07);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffd9a0, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(2.4, 2.4, 1);
    const hit = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    group.add(body, flap, seal, glow, hit);
    return { group, glow, hit };
  }

  const orbiters = []; // phong thư trong dòng chảy
  let letterHits = [];
  const MAX_ORBITERS = isMobile ? 16 : 24;

  function spawnOrbiter({ immediate = false } = {}) {
    const rig = makeLetter(LETTER_STYLES[(Math.random() * LETTER_STYLES.length) | 0]);
    const rx = rand(8.5, 17);
    const o = {
      ...rig,
      a: rand(0, TAU),
      rx,
      rz: rx * rand(0.7, 0.85),
      cy: rand(3, 13),
      bob: rand(0.5, 1.5),
      tilt: new THREE.Euler(rand(-0.18, 0.18), 0, rand(-0.15, 0.15)),
      speed: (0.36 / Math.sqrt(rx)) * rand(0.85, 1.2), // cùng chiều; vòng trong nhanh hơn
      phase: rand(0, TAU),
      scale: immediate ? 1 : 0.01,
      baseScale: rand(1.25, 1.7),
      held: false,
    };
    rig.hit.userData.letter = o;
    scene.add(rig.group);
    orbiters.push(o);
    if (orbiters.length > MAX_ORBITERS) {
      const idx = orbiters.findIndex((c) => !c.held);
      if (idx >= 0) {
        const [old] = orbiters.splice(idx, 1);
        scene.remove(old.group);
      }
    }
    letterHits = orbiters.map((c) => c.hit);
    return o;
  }
  for (let i = 0; i < (isMobile ? 9 : 14); i++) spawnOrbiter({ immediate: true });

  function orbitPos(o, a, out) {
    out.set(Math.cos(a) * o.rx, o.cy - CENTER.y + Math.sin(a * 2 + o.phase) * o.bob, Math.sin(a) * o.rz).applyEuler(o.tilt).add(CENTER);
    return out;
  }
  function updateOrbiters(dt, time) {
    for (const o of orbiters) {
      if (!o.held) o.a += o.speed * dt;
      o.scale = Math.min(1, o.scale + dt * 0.8);
      if (o.held) {
        o.group.lookAt(camera.position); // dừng lại, mặt thư hướng về phía người xem
      } else {
        orbitPos(o, o.a, o.group.position);
        orbitPos(o, o.a + 0.06, _v);
        o.group.lookAt(_v);
        o.group.rotateY(Math.PI / 2 + Math.sin(time * 0.7 + o.phase) * 0.35); // mặt thư quay ra ngoài, nghiêng nhẹ
        o.group.rotateZ(Math.sin(time * 0.9 + o.phase) * 0.2);
        if (Math.random() < dt * 3) emit(o.group.position, _v2.set(rand(-0.2, 0.2), rand(-0.1, 0.3), rand(-0.2, 0.2)), 0xffd9a0, 4.5, 0.8); // đuôi sáng
      }
      o.group.scale.setScalar(o.baseScale * o.scale * (o.held ? 1.3 : 1));
      o.glow.material.opacity = 0.35 + Math.sin(time * 2 + o.phase) * 0.12 + (o.held ? 0.3 : 0);
    }
  }

  // ───────────────────────────────────────────────────────────────────
  // 5. SANTA — ông già Noel + đàn tuần lộc kéo xe trượt tuyết bay quanh cây (AI đồng hành)
  //    Hướng tiến của cả đoàn là +z (tuần lộc ở phía trước, xe và ông già ở phía sau).
  // ───────────────────────────────────────────────────────────────────
  // Tham số model GLB — chỉnh nếu model quay sai hướng hoặc to/nhỏ (YAW tính bằng radian; model nhìn về +z là đúng)
  const SANTA_MODEL_YAW = Math.PI; // model gốc nhìn về -z → xoay để nhìn về hướng tiến của xe (+z)
  const SANTA_SCALE = 4.6; // hệ số phóng model (đơn vị model → đơn vị cảnh)
  // Model gồm 30 mảnh rời, không có xương. Để ông NGỒI, tách chân + ủng rồi xoay ra phía trước tại hông.
  const SANTA_HIP_Y = -0.17; // độ cao hông (đơn vị model)
  const SANTA_LEG_PARTS = [24, 7, 28, 27, 25, 6]; // ủng, đế ủng, hai cẳng chân (chỉ số nút trong file GLB)
  const STAG_MODEL_YAW = 0;
  const STAG_HEIGHT = 2.4;
  const santa = (() => {
    const root = new THREE.Group();
    scene.add(root);
    const fur = softMat(0xf6f6fa);
    const red = stdMat(0xd8302f);
    const gold = stdMat(0xffc94a, { emissive: 0xffa820, emissiveIntensity: 0.35 });

    // ── Xe trượt tuyết (tự dựng) ──
    const sleigh = new THREE.Group();
    sleigh.position.set(0, 0, -0.4);
    const baseS = outline(box(1.9, 0.5, 3.2, red), 1.04);
    baseS.position.y = 0.75;
    const back = outline(box(1.9, 1.1, 0.3, red), 1.05);
    back.position.set(0, 1.4, -1.45);
    const front = outline(box(1.9, 0.9, 0.25, red), 1.05);
    front.position.set(0, 1.2, 1.5);
    front.rotation.x = -0.25;
    const trimA = box(1.96, 0.1, 3.26, gold);
    trimA.position.y = 1.02;
    const cushion = box(1.6, 0.25, 1.6, stdMat(0xfff1d6));
    cushion.position.set(0, 1.0, -0.3);
    sleigh.add(baseS, back, front, trimA, cushion);
    [-1, 1].forEach((s) => {
      const runner = box(0.12, 0.1, 3.8, gold);
      runner.position.set(s * 0.8, 0.28, 0);
      const post1 = box(0.1, 0.5, 0.1, gold);
      post1.position.set(s * 0.8, 0.5, 1.0);
      const post2 = post1.clone();
      post2.position.z = -1.0;
      const curl = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 6, 12, Math.PI * 1.1), gold);
      curl.position.set(s * 0.8, 0.5, 1.95);
      curl.rotation.y = Math.PI / 2;
      curl.rotation.x = -0.4;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 10), gold); // vòng móc dây cương
      ring.position.set(s * 0.8, 1.2, 1.75);
      sleigh.add(runner, post1, post2, curl, ring);
    });
    const sack = outline(ball(0.75, softMat(0xa77a52), 1, 1.1, 1), 1.05);
    sack.position.set(0, 1.55, -2.2);
    const sackTie = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 6, 12), gold);
    sackTie.rotation.x = Math.PI / 2;
    sackTie.position.set(0, 2.15, -2.2);
    sleigh.add(sack, sackTie);
    [[0xd8383a, -0.3, 2.35], [0x4a7ad8, 0.25, 2.45], [0x2f8f5a, 0, 2.7]].forEach(([c, x, y]) => {
      const gb = box(0.35, 0.35, 0.35, stdMat(c));
      gb.position.set(x, y, -2.2);
      gb.rotation.y = x * 3;
      sleigh.add(gb);
    });
    root.add(sleigh);

    // Ô đặt ông già Noel (model GLB nạp bất đồng bộ) trên đệm xe
    const santaSlot = new THREE.Group();
    santaSlot.position.set(0, 1.12, -0.5);
    sleigh.add(santaSlot);

    // 4 ô cho đàn tuần lộc (model Stag GLB) xếp thành 2 cặp phía trước xe
    const reindeer = [];
    [[-1, 11.4], [1, 11.4], [-1, 7.4], [1, 7.4]].forEach(([side, z], i) => {
      const slot = new THREE.Group();
      slot.position.set(side * 1.15, 0, z);
      root.add(slot);
      reindeer.push({ slot, side, z, mixer: null, lead: i === 0, phase: rand(0, TAU) });
    });

    // Dây cương: 4 sợi từ móc trên xe tới cổ từng con, VÕNG xuống và LƯỢN SÓNG theo thời gian (không phải đường thẳng)
    const ropeMat = stdMat(0xffd27a, { emissive: 0xffa820, emissiveIntensity: 0.3 });
    const ropes = reindeer.map((r) => {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), ropeMat);
      mesh.frustumCulled = false;
      root.add(mesh);
      return { mesh, from: new THREE.Vector3(r.side * 0.8, 1.2, 1.35), to: new THREE.Vector3(r.side * 1.15, 1.45, r.z - 1.0), phase: rand(0, TAU) };
    });

    // bong bóng gợi ý + vùng chạm cho cả đoàn
    const [bc, bctx] = makeCanvas(128);
    bctx.fillStyle = "rgba(255,248,235,0.96)";
    bctx.beginPath();
    bctx.moveTo(24, 14); bctx.lineTo(104, 14); bctx.quadraticCurveTo(116, 14, 116, 26);
    bctx.lineTo(116, 66); bctx.quadraticCurveTo(116, 78, 104, 78); bctx.lineTo(70, 78);
    bctx.lineTo(56, 100); bctx.lineTo(52, 78); bctx.lineTo(24, 78);
    bctx.quadraticCurveTo(12, 78, 12, 66); bctx.lineTo(12, 26); bctx.quadraticCurveTo(12, 14, 24, 14);
    bctx.fill();
    bctx.fillStyle = "#d8383a";
    [44, 64, 84].forEach((x) => { bctx.beginPath(); bctx.arc(x, 46, 7, 0, TAU); bctx.fill(); });
    const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, depthWrite: false }));
    bubble.scale.set(3.2, 3.2, 1);
    bubble.position.set(0, 5.6, -0.5);
    root.add(bubble);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(5.5, 5.5, 17), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(0, 2, 5);
    root.add(hit);

    root.scale.setScalar(isMobile ? 1.15 : 0.95);
    return { root, sleigh, santaSlot, model: null, reindeer, ropes, bubble, hit, yaw: 0, a: rand(0, TAU), talk: false, giftTimer: rand(6, 10) };
  })();

  /** Co giãn model để cao đúng `height`, đặt tâm x/z về 0 và đáy về y=0. */
  function fitModel(obj, height) {
    obj.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(obj);
    const size = b.getSize(new THREE.Vector3());
    obj.scale.multiplyScalar(height / size.y);
    obj.updateMatrixWorld(true);
    b.setFromObject(obj);
    const c = b.getCenter(new THREE.Vector3());
    obj.position.x -= c.x;
    obj.position.z -= c.z;
    obj.position.y -= b.min.y;
  }

  // Nạp model GLB: ông già Noel (Matt Connors) + tuần lộc Stag (Quaternius, có hoạt ảnh Gallop)
  const gltfLoader = new GLTFLoader();
  gltfLoader.load(
    "/models/santa.glb",
    (g) => {
      const m = g.scene;
      const parts = m.children.slice();
      const legs = new THREE.Group();
      legs.position.set(0, SANTA_HIP_Y, 0);
      SANTA_LEG_PARTS.forEach((i) => {
        const c = parts[i];
        if (!c) return;
        c.position.y -= SANTA_HIP_Y; // giữ nguyên vị trí thật khi đổi gốc xoay về hông
        legs.add(c);
      });
      legs.rotation.x = Math.PI / 2 * 0.95; // chân duỗi ra phía TRƯỚC của model (model nhìn về -z; sau khi xoay yaw PI sẽ hướng +z)
      m.add(legs);
      m.rotation.y = SANTA_MODEL_YAW;
      const wrap = new THREE.Group();
      wrap.add(m);
      wrap.scale.setScalar(SANTA_SCALE);
      wrap.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(wrap);
      wrap.position.x -= bb.getCenter(new THREE.Vector3()).x;
      wrap.position.y -= bb.min.y; // chân đặt sát mặt đệm
      const pivot = new THREE.Group(); // nút nhún/quay mỗi khung hình; wrap giữ nguyên phần dịch đáy chân về mặt đệm
      pivot.add(wrap);
      santa.santaSlot.add(pivot);
      santa.model = pivot;
    },
    undefined,
    (e) => console.warn("Không nạp được /models/santa.glb", e),
  );
  gltfLoader.load(
    "/models/stag.glb",
    (g) => {
      const gallop = g.animations.find((a) => a.name === "Gallop") || g.animations.find((a) => /gallop/i.test(a.name) && !/jump/i.test(a.name));
      santa.reindeer.forEach((r, i) => {
        const inst = cloneSkinned(g.scene);
        inst.rotation.y = STAG_MODEL_YAW;
        const wrap = new THREE.Group();
        wrap.add(inst);
        fitModel(wrap, STAG_HEIGHT);
        r.slot.add(wrap);
        r.model = wrap;
        if (gallop) {
          r.mixer = new THREE.AnimationMixer(inst);
          const act = r.mixer.clipAction(gallop);
          act.time = rand(0, gallop.duration);
          act.timeScale = rand(0.9, 1.1);
          act.play();
        }
        if (r.lead) {
          // Rudolph: mũi đỏ phát sáng gắn vào xương đầu
          const bone = inst.getObjectByName("Head_end");
          if (bone) {
            wrap.updateMatrixWorld(true);
            const ws = bone.getWorldScale(new THREE.Vector3()).x || 1;
            const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1 / ws, 12, 10), new THREE.MeshBasicMaterial({ color: 0xff2a2a, fog: false }));
            const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xff3a3a, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
            glow.scale.setScalar(1.3 / ws);
            bone.add(nose, glow);
          }
        }
      });
    },
    undefined,
    (e) => console.warn("Không nạp được /models/stag.glb", e),
  );

  const SANTA_ORBIT = { rx: 21, rz: 14, cy: 15, tilt: new THREE.Euler(0.1, 0, 0.07), speed: 0.12 };
  function santaOrbitPos(a, out) {
    out.set(Math.cos(a) * SANTA_ORBIT.rx, SANTA_ORBIT.cy - CENTER.y + Math.sin(a * 1.5) * 2.5, Math.sin(a) * SANTA_ORBIT.rz).applyEuler(SANTA_ORBIT.tilt).add(CENTER);
    return out;
  }
  const _talkPos = new THREE.Vector3();
  const _ropePts = [];
  for (let i = 0; i <= 16; i++) _ropePts.push(new THREE.Vector3());
  function updateRopes(time) {
    santa.ropes.forEach((r) => {
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const amp = Math.sin(Math.PI * t); // gốc và ngọn dây đứng yên, phần giữa võng và lượn
        _ropePts[i].set(
          lerp(r.from.x, r.to.x, t) + Math.sin(t * 5 + time * 2.4 + r.phase) * 0.14 * amp,
          lerp(r.from.y, r.to.y, t) - amp * 0.75 + Math.sin(t * 7 - time * 4 + r.phase) * 0.15 * amp,
          lerp(r.from.z, r.to.z, t),
        );
      }
      r.mesh.geometry.dispose();
      r.mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(_ropePts), 20, 0.045, 5, false);
    });
  }
  function updateSanta(dt, time) {
    const s = santa;
    let lookPoint;
    if (s.talk) {
      // Bay tới gần camera, lệch về phía trên; cả đoàn nằm ngang màn hình để thấy rõ từng con tuần lộc
      camera.getWorldDirection(_v);
      _v2.crossVectors(_v, camera.up).normalize(); // phải màn hình
      _talkPos.copy(camera.position).addScaledVector(_v, 27).addScaledVector(camera.up, 4.2).addScaledVector(_v2, -5);
      s.root.position.lerp(_talkPos, 1 - Math.exp(-2.2 * dt));
      lookPoint = _v3.copy(s.root.position).addScaledVector(_v2, 10);
    } else {
      s.a += SANTA_ORBIT.speed * dt;
      santaOrbitPos(s.a, _v);
      s.root.position.lerp(_v, 1 - Math.exp(-3 * dt));
      santaOrbitPos(s.a + 0.12, _v2);
      lookPoint = _v2;
    }
    _o.position.copy(s.root.position);
    _o.lookAt(lookPoint);
    s.root.quaternion.slerp(_o.quaternion, 1 - Math.exp(-3 * dt));

    // Tuần lộc Stag phi nước đại bằng hoạt ảnh có sẵn; thân nhún nhẹ
    s.reindeer.forEach((r, i) => {
      if (r.mixer) r.mixer.update(dt);
      r.slot.position.y = Math.sin(time * 3.5 + r.phase) * 0.12;
    });
    updateRopes(time);

    // Ông già Noel: nhún nhẹ theo xe; khi nói chuyện thì quay mặt về phía người xem
    if (s.model) {
      let wantYaw = Math.sin(time * 0.6) * 0.15;
      if (s.talk) {
        s.root.worldToLocal(_v3.copy(camera.position));
        wantYaw = Math.atan2(_v3.x, _v3.z - 0);
      }
      s.yaw += (wantYaw - s.yaw) * (1 - Math.exp(-4 * dt));
      s.model.rotation.y = s.yaw;
      s.model.position.y = Math.sin(time * 1.6) * 0.04;
      s.model.rotation.z = Math.sin(time * 1.3) * 0.04;
    }
    s.sleigh.position.y = Math.sin(time * 1.6) * 0.1;
    s.bubble.visible = !s.talk;
    s.bubble.position.y = 5.6 + Math.sin(time * 2.4) * 0.2;

    // Đuôi sáng vàng phía sau xe
    for (let k = 0; k < 2; k++) {
      s.root.localToWorld(_v3.set(rand(-0.8, 0.8), rand(0.3, 1.2), -4.2));
      emit(_v3, _v2.set(rand(-0.4, 0.4), rand(-0.2, 0.4), rand(-0.4, 0.4)), k ? 0xffd96a : 0xffffff, rand(6, 10), rand(0.7, 1.0));
    }
    // Thỉnh thoảng ông già Noel thả một lá thư bay lên ngôi sao
    if (!s.talk) {
      s.giftTimer -= dt;
      if (s.giftTimer <= 0) {
        s.giftTimer = rand(9, 15);
        s.root.localToWorld(_v3.set(0, 2.2, -1));
        startFlight(_v3.clone());
      }
    }
  }
  /** Đang trò chuyện: cả đoàn bay lại gần camera, ông già Noel quay mặt về phía người xem. */
  function setCompanionTalking(on) {
    santa.talk = on;
  }

  // ───────────────────────────────────────────────────────────────────
  // 6. EFFECTS — hạt sáng (đuôi/nổ) + phong thư bay lên ngôi sao khi gửi thư
  // ───────────────────────────────────────────────────────────────────
  const POOL = 520;
  const trail = (() => {
    const pos = new Float32Array(POOL * 3);
    const life = new Float32Array(POOL);
    const size = new Float32Array(POOL).fill(5);
    const col = new Float32Array(POOL * 3);
    const vel = Array.from({ length: POOL }, () => new THREE.Vector3());
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aLife", new THREE.BufferAttribute(life, 1));
    geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uPixelRatio: { value: renderer.getPixelRatio() } },
      vertexShader: /* glsl */ `
        attribute float aLife; attribute float aSize; attribute vec3 aColor;
        uniform float uPixelRatio; varying float vLife; varying vec3 vColor;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          vLife = aLife; vColor = aColor;
          gl_PointSize = aSize * uPixelRatio * (60.0 / -mv.z) * (0.4 + 0.6 * aLife);
        }`,
      fragmentShader: /* glsl */ `
        varying float vLife; varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(vColor, pow(smoothstep(0.5, 0.0, d), 1.6) * vLife);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    return { geo, pos, life, size, col, vel, mat, next: 0 };
  })();
  const _c = new THREE.Color();
  function emit(at, v, hex, sizePx = 6, life = 1) {
    const t = trail;
    const i = t.next;
    t.next = (t.next + 1) % POOL;
    t.pos.set([at.x, at.y, at.z], i * 3);
    t.vel[i].copy(v);
    t.life[i] = life;
    t.size[i] = sizePx;
    _c.set(hex);
    t.col.set([_c.r, _c.g, _c.b], i * 3);
  }
  function burst(at, count, hex) {
    for (let k = 0; k < count; k++) {
      _v2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(1.5, 5));
      emit(at, _v2, k % 2 ? hex : 0xffffff, rand(5, 9), rand(0.7, 1.1));
    }
  }
  function updateTrail(dt) {
    const t = trail;
    for (let i = 0; i < POOL; i++) {
      if (t.life[i] <= 0) continue;
      t.life[i] -= dt * 0.9;
      t.vel[i].multiplyScalar(1 - 1.6 * dt);
      t.pos[i * 3] += t.vel[i].x * dt;
      t.pos[i * 3 + 1] += t.vel[i].y * dt;
      t.pos[i * 3 + 2] += t.vel[i].z * dt;
    }
    t.geo.attributes.position.needsUpdate = true;
    t.geo.attributes.aLife.needsUpdate = true;
    t.geo.attributes.aSize.needsUpdate = true;
    t.geo.attributes.aColor.needsUpdate = true;
  }

  // Phong thư bay theo đường cong lên ngôi sao, để lại đuôi sáng, rồi gia nhập dòng thư
  const flights = [];
  function bezier(a, b, c, t, out) {
    const u = 1 - t;
    return out.set(
      u * u * a.x + 2 * u * t * b.x + t * t * c.x,
      u * u * a.y + 2 * u * t * b.y + t * t * c.y,
      u * u * a.z + 2 * u * t * b.z + t * t * c.z,
    );
  }
  function startFlight(from, { big = false } = {}) {
    const rig = makeLetter(LETTER_STYLES[(Math.random() * LETTER_STYLES.length) | 0]);
    scene.add(rig.group);
    const to = STAR_POS.clone();
    const mid = from.clone().lerp(to, 0.5);
    mid.y += rand(2, 5);
    mid.x += rand(-5, 5);
    flights.push({ ...rig, from: from.clone(), mid, to, t: 0, dur: big ? 3.6 : 3.0, big, phase: rand(0, TAU) });
  }
  function updateFlights(dt, time) {
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i];
      f.t += dt / f.dur;
      const k = easeInOut(clamp(f.t, 0, 1));
      bezier(f.from, f.mid, f.to, k, f.group.position);
      bezier(f.from, f.mid, f.to, Math.min(1, k + 0.03), _v);
      f.group.lookAt(_v);
      f.group.rotateY(Math.PI / 2);
      f.group.rotateZ(time * 3 + f.phase);
      f.group.scale.setScalar(Math.max(0.3, (f.big ? 2.3 : 1.5) * (1 - 0.65 * k)));
      f.glow.material.opacity = 0.6;
      for (let n = 0; n < 2; n++) {
        _v2.set(rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3));
        emit(f.group.position, _v2, n ? 0xffe6b8 : 0xffb0a0, rand(5, 8), rand(0.6, 0.9));
      }
      if (f.t >= 1) {
        burst(STAR_POS, 50, 0xffd96a);
        star.pulse = 1;
        scene.remove(f.group);
        flights.splice(i, 1);
        const o = spawnOrbiter(); // phong thư mới gia nhập dòng chảy
        o.a = rand(0, TAU);
      }
    }
  }
  /** Gửi thư: phong thư bay từ phía người xem lên ngôi sao trên đỉnh cây, rồi gia nhập dòng thư. */
  function launchLetter() {
    camera.getWorldDirection(_v);
    const from = camera.position.clone().addScaledVector(_v, 10).add(new THREE.Vector3(0, -2.4, 0));
    startFlight(from, { big: true });
  }

  // Chi tiết trang trí: cực quang, đèn nhấp nháy, hơi nước, chim, người tuyết, sao băng
  let shoot = null;
  let shootTimer = rand(4, 8);
  function updateDecor(dt, time) {
    decorMats.forEach((m) => (m.uniforms.uTime.value = time));
    bulbs.forEach((f) => f.b.scale.setScalar(0.75 + 0.55 * Math.sin(time * 3 + f.p)));
    star.mesh.rotation.y = time * 0.8;
    star.pulse *= Math.exp(-1.4 * dt);
    star.glow.scale.setScalar(9 + Math.sin(time * 1.6) * 0.6 + star.pulse * 7);
    star.glow.material.opacity = 0.65 + star.pulse * 0.35;
    starLight.intensity = 140 + star.pulse * 300;
    if (snowman) {
      snowman.head.rotation.z = Math.sin(time * 1.2) * 0.07;
      snowman.head.position.y = 1.36 + Math.sin(time * 1.8) * 0.015;
    }
    steam.forEach((s) => {
      s.t = (s.t + dt * 0.28) % 1;
      s.sp.position.set(s.base.x + Math.sin(time * 1.5 + s.t * 6) * 0.12, s.base.y + 0.4 + s.t * 1.6, s.base.z);
      s.sp.scale.setScalar(0.5 + s.t * 1.0);
      s.sp.material.opacity = Math.sin(s.t * Math.PI) * 0.32;
    });
    if (bird) {
      bird.head.rotation.y = Math.sin(time * 1.1) * 0.5 * (Math.sin(time * 0.3) > 0 ? 1 : 0.3);
      bird.head.rotation.x = Math.sin(time * 3.5) * 0.08;
      bird.timer -= dt;
      if (bird.timer <= 0) {
        bird.timer = rand(4, 8);
        bird.hop = 1;
      }
      if (bird.hop > 0) {
        bird.hop = Math.max(0, bird.hop - dt * 3);
        bird.g.position.y = bird.y0 + Math.sin(bird.hop * Math.PI) * 0.4;
      }
    }
    shootTimer -= dt;
    if (!shoot && shootTimer <= 0) {
      shoot = { pos: new THREE.Vector3(rand(-130, 90), rand(70, 125), -260), vel: new THREE.Vector3(rand(40, 75) * (Math.random() < 0.5 ? 1 : -1), -rand(18, 34), 0), life: 1.2 };
      shootTimer = rand(7, 14);
    }
    if (shoot) {
      shoot.pos.addScaledVector(shoot.vel, dt);
      for (let k = 0; k < 3; k++) emit(shoot.pos, _v2.set(0, 0, 0), k ? 0xcfe0ff : 0xffffff, 55, 0.55);
      shoot.life -= dt;
      if (shoot.life <= 0) shoot = null;
    }
  }

  // ───────────────────────────────────────────────────────────────────
  // 7. INTERACTION — raycast, camera, âm thanh, intro
  // ───────────────────────────────────────────────────────────────────
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let targetCamPos = null;
  let targetCamTarget = null;
  let camLerpSpeed = 2.4;
  let camLerpStartDist = 0;
  let prevCamPos = null;
  let prevCamTarget = null;
  let introDone = false;
  let heldLetter = null;
  let wishIsOpen = false;
  const pointerDownPos = { x: 0, y: 0 };

  function flyCamera(pos, target, speed = 2.4) {
    targetCamPos = pos;
    targetCamTarget = target;
    camLerpSpeed = speed;
    camLerpStartDist = camera.position.distanceTo(targetCamPos);
  }
  function onPointerDown(event) {
    pointerDownPos.x = event.clientX || 0;
    pointerDownPos.y = event.clientY || 0;
  }

  function openLetter(o) {
    heldLetter = o;
    o.held = true;
    wishIsOpen = true;
    const at = o.group.getWorldPosition(new THREE.Vector3());
    burst(at, 24, 0xffd96a);
    prevCamPos = camera.position.clone();
    prevCamTarget = controls.target.clone();
    const offset = new THREE.Vector3().subVectors(camera.position, at).normalize().multiplyScalar(9);
    flyCamera(new THREE.Vector3().addVectors(at, offset), at.clone(), 2.4);
    setTimeout(() => onLetterOpen({}), 300);
  }

  function pickAt(clientX, clientY) {
    mouse.x = (clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    if (raycaster.intersectObject(santa.hit, false)[0]) return { type: "santa" };
    const hit = raycaster.intersectObjects(letterHits, false)[0];
    if (hit) return { type: "letter", letter: hit.object.userData.letter };
    if (raycaster.intersectObject(mailboxHit, false)[0]) return { type: "mailbox" };
    return null;
  }
  function onPointerUp(event) {
    if (!introDone) return;
    if (event.target.closest(".top-bar") || event.target.closest(".wish-modal") || event.target.closest(".intro") || event.target.closest(".cc-panel")) return;
    const x = event.clientX || (event.changedTouches && event.changedTouches[0].clientX) || 0;
    const y = event.clientY || (event.changedTouches && event.changedTouches[0].clientY) || 0;
    if (Math.hypot(x - pointerDownPos.x, y - pointerDownPos.y) > 8) return; // đang kéo xoay camera
    const picked = pickAt(x, y);
    if (!picked) return;
    if (picked.type === "santa") onCompanionOpen();
    else if (picked.type === "mailbox") onMailboxOpen();
    else if (!wishIsOpen) openLetter(picked.letter);
  }
  let hoverTick = 0;
  function onPointerMove(event) {
    if (!introDone || event.target !== renderer.domElement) return;
    const now = performance.now();
    if (now - hoverTick < 60) return;
    hoverTick = now;
    renderer.domElement.style.cursor = pickAt(event.clientX, event.clientY) ? "pointer" : "";
  }
  window.addEventListener("pointerdown", onPointerDown, { passive: true });
  window.addEventListener("pointerup", onPointerUp, { passive: true });
  window.addEventListener("pointermove", onPointerMove, { passive: true });

  function resetCamera() {
    flyCamera(DEFAULT_CAM_POS.clone(), DEFAULT_CAM_TARGET.clone(), 2.4);
  }
  function closeWishCard() {
    if (!wishIsOpen) return;
    wishIsOpen = false;
    if (heldLetter) {
      heldLetter.held = false;
      heldLetter = null;
    }
    flyCamera((prevCamPos || DEFAULT_CAM_POS).clone(), (prevCamTarget || DEFAULT_CAM_TARGET).clone(), 2.4);
  }
  /** Ông già Noel tự bay lại gần camera (xem updateSanta); camera chỉ cần nhớ góc nhìn để trả lại. */
  function companionFocusCamera() {
    prevCamPos = camera.position.clone();
    prevCamTarget = controls.target.clone();
  }
  function companionRelease() {
    setCompanionTalking(false);
    flyCamera((prevCamPos || DEFAULT_CAM_POS).clone(), (prevCamTarget || DEFAULT_CAM_TARGET).clone(), 2.4);
  }
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeWishCard();
  });

  // ── AUDIO ───────────────────────────────────────────────────────────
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
    flyCamera(DEFAULT_CAM_POS.clone(), DEFAULT_CAM_TARGET.clone(), 1.1);
    setTimeout(() => {
      controls.enabled = true;
      onIntroFlightDone();
    }, 1800);
  }

  // ───────────────────────────────────────────────────────────────────
  // 8. LOOP
  // ───────────────────────────────────────────────────────────────────
  const clock = new THREE.Clock();
  function animate() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const time = clock.elapsedTime;

    if (targetCamPos && targetCamTarget) {
      const k = 1 - Math.exp(-camLerpSpeed * dt);
      camera.position.lerp(targetCamPos, k);
      controls.target.lerp(targetCamTarget, k);
      controls.enableRotate = false;
      if (camera.position.distanceTo(targetCamPos) < Math.max(0.08, camLerpStartDist * 0.03)) {
        targetCamPos = null;
        targetCamTarget = null;
        controls.enableRotate = true;
      }
    } else if (!introDone) {
      camera.position.x = INTRO_CAM_POS.x + Math.sin(time * 0.15) * 6;
    }
    controls.update();

    sparkleMaterials.forEach((m) => (m.uniforms.uTime.value = time));
    mists.forEach((o) => {
      o.a += o.speed * dt;
      o.m.position.set(Math.cos(o.a) * o.r, o.y, Math.sin(o.a) * o.r);
    });
    island.position.y = Math.sin(time * 0.5) * 0.3; // đảo bồng bềnh

    updateSnow(dt, time);
    updateOrbiters(dt, time);
    updateMotes(time);
    updateSanta(dt, time);
    driftRocks.forEach((d) => {
      d.g.position.y = d.y0 + Math.sin(time * d.s + d.p) * 0.6;
      d.g.rotation.y += d.spin * dt;
    });
    updateFlights(dt, time);
    updateDecor(dt, time);
    updateTrail(dt);

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }
  let rafId = requestAnimationFrame(animate);

  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.fov = w < 768 ? 60 : 45;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, w < 768 ? 1.5 : 2));
    sparkleMaterials.forEach((m) => (m.uniforms.uPixelRatio.value = renderer.getPixelRatio()));
    trail.mat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
  }
  window.addEventListener("resize", onResize);

  // Chỉ ở chế độ dev: lộ đối tượng để gỡ lỗi trong console trình duyệt (window.__tt)
  if (import.meta.env && import.meta.env.DEV) window.__tt = { THREE, scene, camera, controls, santa, SANTA_ORBIT };

  // ── API cho lớp UI React ─────────────────────────────────────────────
  return {
    startExperience,
    resetCamera,
    closeWish: closeWishCard,
    toggleAudio,
    launchLetter,
    companionSetTalking: setCompanionTalking,
    companionFocusCamera,
    companionRelease,
    dispose() {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointermove", onPointerMove);
      bgm.pause();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    },
  };
}
