import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { sunAltitude, sunAzimuth } from "./sun";
import type { Light } from "./store";
import type { SiteDetail } from "./types";

export type Anchor = "heat" | "grid" | "water" | "well";
export type Shown = Record<Anchor, { x: number; y: number; on: boolean }>;
type XZ = [number, number];

const FUEL_DAY = ["#a2432f", "#e08a22", "#cf55a0", "#2f93dd", "#35a865"];

/** Gabungan petak citra satelit untuk permukaan balok. */
async function photo(lat: number, lon: number, side: number): Promise<HTMLCanvasElement> {
  const z = side > 2600 ? 15 : side > 1300 ? 16 : 17, n = 2 ** z, rad = Math.PI / 180;
  const X = (v: number) => ((v + 180) / 360) * n, Y = (v: number) => ((1 - Math.log(Math.tan(Math.PI / 4 + (v * rad) / 2)) / Math.PI) / 2) * n;
  const half = side / 2 / (111320 * Math.cos(lat * rad)) / (360 / n);
  const cx = X(lon), cy = Y(lat), x0 = cx - half, y0 = cy - half;
  const px = Math.min(2048, Math.round(2 * half * 256 * 2)), c = document.createElement("canvas");
  c.width = c.height = px;
  const g = c.getContext("2d")!, s = px / (2 * half);
  g.fillStyle = "#7f8673";
  g.fillRect(0, 0, px, px);
  const jobs: Promise<void>[] = [];
  for (let y = Math.floor(y0); y <= Math.floor(cy + half); y++)
    for (let x = Math.floor(x0); x <= Math.floor(cx + half); x++)
      jobs.push(
        new Promise((done) => {
          const im = new Image();
          im.crossOrigin = "anonymous";
          im.onload = () => {
            g.drawImage(im, (x - x0) * s, (y - y0) * s, s + 0.6, s + 0.6);
            done();
          };
          im.onerror = () => done();
          im.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
        }),
      );
  await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 9000))]);
  return c;
}

const rand = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

/** Penampang tanah: lapisan tanah atas, lempung, pasir, dan air tanah sampai garis airnya. */
function strata(table: number | null, light: Light): HTMLCanvasElement {
  const W = 1024, H = 320, c = document.createElement("canvas"), r = rand(7);
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const wave = Array.from({ length: 5 }, () => [r() * 6.28, 0.004 + r() * 0.008, 2 + r() * 5] as const);
  const line = (y: number, x: number, k: number) => y + wave.reduce((a, [p, f, m], i) => a + Math.sin(x * f * (1 + ((i * k) % 3) * 0.35) + p * (k + 1)) * m * 0.55, 0);
  const layers: [number, string][] = [[0, "#4d3c2c"], [14, "#7b6149"], [58, "#97795a"], [112, "#a58d6c"], [176, "#8f7f69"], [244, "#756b5e"]];
  layers.forEach(([y, col], i) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, i ? line(y, 0, i) : 0);
    for (let x = 0; x <= W; x += 8) g.lineTo(x, i ? line(y, x, i) : 0);
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.fill();
  });
  // Butiran dan kerikil supaya tidak terlihat seperti warna polos.
  for (let i = 0; i < 9000; i++) {
    const y = r() * H, a = r();
    g.fillStyle = a > 0.5 ? `rgba(255,240,215,${0.03 + r() * 0.07})` : `rgba(25,15,8,${0.04 + r() * 0.09})`;
    g.beginPath();
    g.ellipse(r() * W, y, 0.6 + r() * (y > 110 ? 3.4 : 1.6), 0.5 + r() * (y > 110 ? 2 : 1), 0, 0, 6.3);
    g.fill();
  }
  if (table !== null) {
    const y = table * H;
    const w = g.createLinearGradient(0, y, 0, H);
    w.addColorStop(0, "rgba(38,138,160,.78)");
    w.addColorStop(1, "rgba(16,78,102,.9)");
    g.fillStyle = w;
    g.fillRect(0, y, W, H - y);
    g.fillStyle = "rgba(190,238,242,.9)";
    g.fillRect(0, y - 1, W, 2.4);
  }
  if (light === "night") {
    g.fillStyle = "rgba(6,12,18,.34)";
    g.fillRect(0, 0, W, H);
  }
  return c;
}

function walls(light: Light) {
  const make = (paint: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    paint(c.getContext("2d")!);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / 16, 1 / 16);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const map = make((g) => {
    g.fillStyle = "#c6c9c3";
    g.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 16) {
      g.fillStyle = "rgba(40,50,50,.16)";
      g.fillRect(x, 0, 1.4, 128);
    }
    g.fillStyle = "rgba(38,50,54,.52)";
    for (let x = 8; x < 120; x += 32) g.fillRect(x, 28, 18, 22);
    g.fillStyle = "rgba(30,40,42,.2)";
    g.fillRect(0, 118, 128, 10);
  });
  const lit = make((g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = "#ffcf8a";
    for (let x = 8; x < 120; x += 32) if (x !== 40) g.fillRect(x, 28, 18, 22);
  });
  return new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0.05, emissive: 0xffffff, emissiveMap: lit, emissiveIntensity: light === "night" ? 0.85 : 0 });
}

const puff = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!, k = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  k.addColorStop(0, "rgba(255,255,255,.55)");
  k.addColorStop(0.5, "rgba(255,255,255,.16)");
  k.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = k;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
};

/** Balok bumi dari sebuah kampus: permukaan dan bangunan asli, tanah dan aliran digambar untuk menjelaskan. */
export function cutaway(canvas: HTMLCanvasElement, d: SiteDetail, opt: { light: Light; mix: number[]; calm: boolean; moved: (s: Shown) => void; ready: () => void }) {
  const kx = Math.cos((d.lat * Math.PI) / 180) * 111320;
  const rings = d.buildings.map((b) => b.r.map((r) => r.map(([lon, lat]): XZ => [(lon - d.lon) * kx, (d.lat - lat) * 110574])));
  const all = rings.flatMap((r) => r[0]);
  const ext = (i: 0 | 1) => (all.length ? [Math.min(...all.map((p) => p[i])), Math.max(...all.map((p) => p[i]))] : [-120, 120]);
  const [ex, ez] = [ext(0), ext(1)];
  const ox = (ex[0] + ex[1]) / 2, oz = (ez[0] + ez[1]) / 2;
  const side = Math.max(420, Math.min(3400, Math.max(ex[1] - ex[0], ez[1] - ez[0]) * 1.75, d.approx ? 1500 : 1e9)), half = side / 2, deep = side * 0.3;
  const lat0 = d.lat - oz / 110574, lon0 = d.lon + ox / kx;
  const night = opt.light === "night";

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = night ? 0.95 : 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, side * 0.02, side * 12);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.62;
  controls.target.set(0, -deep * 0.34, 0);

  // Matahari sungguhan pada jam ini. Malam memakai cahaya bulan yang lembut.
  const now = new Date(), alt = (Math.max(night ? 38 : 12, sunAltitude(now, d.lat, d.lon)) * Math.PI) / 180, az = ((night ? 215 : sunAzimuth(now, d.lat, d.lon)) * Math.PI) / 180;
  const sun = new THREE.DirectionalLight(night ? 0x9db8d8 : 0xfff1da, night ? 1.9 : 3.1);
  sun.position.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)).multiplyScalar(side * 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -half * 1.45, right: half * 1.45, top: half * 1.45, bottom: -half * 1.45, near: side * 0.1, far: side * 5 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = side * 0.0008;
  scene.add(sun, new THREE.HemisphereLight(night ? 0x86a0ba : 0xdfeaf0, night ? 0x1b1a18 : 0x8a7f6c, night ? 1.5 : 1.35));
  // Cahaya tambahan dari depan, supaya penampang tanahnya tetap terbaca.
  const front = new THREE.DirectionalLight(0xffffff, night ? 0.5 : 0.85);
  front.position.set(-0.35, 0.35, 1);
  scene.add(front);

  const stress = d.env.ws;
  const table = typeof stress === "number" ? 0.26 + 0.56 * Math.min(1, stress / 5) : null;
  const ground = new THREE.MeshStandardMaterial({ color: 0x8b8f7d, roughness: 0.95 });
  const earthTex = new THREE.CanvasTexture(strata(table, opt.light));
  earthTex.colorSpace = THREE.SRGBColorSpace;
  earthTex.anisotropy = 8;
  const earth = new THREE.MeshStandardMaterial({ map: earthTex, roughness: 1 });
  const block = new THREE.Mesh(new THREE.BoxGeometry(side, deep, side), [earth, earth, ground, earth, earth, earth]);
  block.position.y = -deep / 2;
  block.receiveShadow = true;
  scene.add(block);

  const wall = walls(opt.light), roof = new THREE.MeshStandardMaterial({ color: 0xd4d6d0, roughness: 0.85 });
  const inside = (p: XZ): XZ => [p[0] - ox, p[1] - oz];
  let top = 0, main: { x: number; z: number; h: number; a: number } = { x: 0, z: 0, h: 14, a: 0 };
  const lamps: number[] = [], roofs: { x: number; z: number; h: number; a: number }[] = [];
  d.buildings.forEach((b, i) => {
    const h = Math.min(90, Math.max(7, b.h ?? (b.fl ? b.fl * 6 : b.m2 > 12000 ? 20 : 15))) * Math.max(1, side / 1400);
    const [outer, ...holes] = rings[i].map((r) => r.map(inside));
    if (outer.some(([x, z]) => Math.abs(x) > half || Math.abs(z) > half)) return;
    const s = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
    for (const o of holes) s.holes.push(new THREE.Path(o.map(([x, z]) => new THREE.Vector2(x, -z))));
    const g = new THREE.ExtrudeGeometry(s, { depth: b.st === "operating" ? h : h * 0.35, bevelEnabled: false, curveSegments: 1 });
    const pos = g.attributes.position, uv = g.attributes.uv, cap = g.groups[0];
    for (let v = cap.start; v < cap.start + cap.count; v++) uv.setXY(v, pos.getX(v) / side + 0.5, pos.getY(v) / side + 0.5);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, [roof, wall]);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    const x = outer.reduce((a, p) => a + p[0], 0) / outer.length, z = outer.reduce((a, p) => a + p[1], 0) / outer.length;
    roofs.push({ x, z, h, a: b.m2 });
    if (b.m2 > main.a) main = { x, z, h, a: b.m2 };
    top = Math.max(top, h);
    outer.forEach(([px, pz], j) => {
      const q = outer[(j + 1) % outer.length], len = Math.hypot(q[0] - px, q[1] - pz);
      for (let t = 0; t < len; t += side * 0.035) lamps.push(px + ((q[0] - px) * t) / len, h * 0.72, pz + ((q[1] - pz) * t) / len);
    });
  });
  if (night && lamps.length) {
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(lamps, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ map: puff(), color: 0xffc67d, size: side * 0.022, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7 })));
  }

  // Menara listrik dari tepi balok ke bangunan terbesar, lewat arah yang paling kosong.
  const hitBy = (a: number) => {
    let n = 0;
    for (let r = 0; r < half; r += side * 0.03) for (const q of roofs) if (q !== roofs.find((k) => k.a === main.a) && Math.hypot(main.x + Math.cos(a) * r - q.x, main.z + Math.sin(a) * r - q.z) < Math.sqrt(q.a) * 0.7) n++;
    return n;
  };
  const angles = Array.from({ length: 12 }, (_, i) => -0.25 - (i / 11) * (Math.PI - 0.5));
  const dir = angles.reduce((a, b) => (hitBy(b) < hitBy(a) - 0.5 ? b : a), angles[2]);
  const reach = Math.min(((dir > -Math.PI / 2 ? half : -half) - main.x) / (Math.cos(dir) || 1e-6) || 1e9, (-half - main.z) / (Math.sin(dir) || 1e-6));
  const towerH = Math.max(side * 0.075, top * 1.5), steps = 4, ink = night ? 0x93a3a6 : 0x39474a;
  const towers: THREE.Vector3[] = [];
  const segs: number[] = [];
  const across = new THREE.Vector3(-Math.sin(dir), 0, Math.cos(dir));
  for (let i = 0; i < steps; i++) {
    const r = Math.max(Math.sqrt(main.a) * 0.5 + side * 0.05, 0) + ((reach * 0.985 - Math.sqrt(main.a) * 0.5 - side * 0.05) * i) / (steps - 1);
    const p = new THREE.Vector3(main.x + Math.cos(dir) * r, 0, main.z + Math.sin(dir) * r), w = towerH * 0.13;
    towers.push(p);
    const at = (k: number, y: number, s: number) => [p.x + across.x * w * k * s, y * towerH, p.z + across.z * w * k * s];
    const legs = [[0, 1], [0.35, 0.62], [0.65, 0.32], [1, 0.1]] as const;
    legs.forEach(([y, s], j) => {
      const n = legs[j + 1];
      if (!n) return;
      segs.push(...at(-1, y, s), ...at(-1, n[0], n[1]), ...at(1, y, s), ...at(1, n[0], n[1]), ...at(-1, y, s), ...at(1, n[0], n[1]), ...at(1, y, s), ...at(-1, n[0], n[1]));
    });
    for (const y of [0.72, 0.88]) segs.push(...at(-1, y, 1.25), ...at(1, y, 1.25));
  }
  const wires: THREE.CatmullRomCurve3[] = [];
  const ends = [...towers].reverse();
  for (const [y, k] of [[0.72, -1.2], [0.72, 1.2], [0.88, -1.2], [0.88, 1.2]] as const) {
    const pts: THREE.Vector3[] = [];
    ends.forEach((p, i) => {
      const a = p.clone().addScaledVector(across, towerH * 0.13 * k).setY(towerH * y);
      if (i) pts.push(pts[pts.length - 1].clone().lerp(a, 0.5).setY(towerH * (y - 0.13)));
      pts.push(a);
    });
    pts.push(new THREE.Vector3(main.x, main.h, main.z));
    const c = new THREE.CatmullRomCurve3(pts, false, "centripetal");
    wires.push(c);
    const p = c.getPoints(90);
    for (let i = 1; i < p.length; i++) segs.push(...p[i - 1].toArray(), ...p[i].toArray());
  }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(segs, 3)), new THREE.LineBasicMaterial({ color: ink, transparent: true, opacity: 0.8 })));

  // Denyut listrik, warnanya dibagi menurut sumber listrik di jaringan setempat.
  const N = 40, sum = opt.mix.reduce((a, b) => a + b, 0) || 1;
  const bead = new THREE.InstancedMesh(new THREE.SphereGeometry(side * 0.0046, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), N);
  const fuel = opt.mix.flatMap((v, i) => Array.from({ length: Math.round((v / sum) * N) }, () => i));
  for (let i = 0; i < N; i++) bead.setColorAt(i, new THREE.Color(FUEL_DAY[fuel[Math.min(Math.floor(((i * 17) % N) * (fuel.length / N)), fuel.length - 1)] ?? 0]));
  scene.add(bead);

  // Pipa air di muka penampang, dari garis air tanah naik ke bangunan.
  const wellX = Math.max(-half * 0.72, Math.min(half * 0.72, main.x - side * 0.06)), wellY = table === null ? -deep * 0.6 : -deep * Math.min(0.94, table + 0.1);
  const pipe = new THREE.CatmullRomCurve3([[wellX, wellY, half + side * 0.004], [wellX, -side * 0.02, half + side * 0.004], [wellX, side * 0.006, half - side * 0.004], [wellX, side * 0.006, half - side * 0.03], [main.x, side * 0.006, main.z + Math.sqrt(main.a) * 0.3]].map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, "catmullrom", 0.02);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(pipe, 160, side * 0.0034, 8), new THREE.MeshStandardMaterial({ color: 0xdfe9ea, roughness: 0.4, metalness: 0.3 })));
  const drop = new THREE.InstancedMesh(new THREE.SphereGeometry(side * 0.0056, 10, 8), new THREE.MeshBasicMaterial({ color: 0x46c3da, toneMapped: false }), 18);
  scene.add(drop);

  // Panas yang keluar dari atap.
  const P = 110, r = rand(11), base = Float32Array.from({ length: P * 4 }, () => r());
  const plume = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(P * 3), 3)).setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(P * 4), 4));
  const strength = d.mw ? Math.min(1, 0.35 + Math.log10(1 + d.mw.v) * 0.24) : 0;
  const steam = new THREE.Points(plume, new THREE.PointsMaterial({ map: puff(), size: side * 0.075, transparent: true, depthWrite: false, vertexColors: true }));
  steam.frustumCulled = false;
  if (strength > 0 && roofs.length) scene.add(steam);

  const spots: Record<Anchor, THREE.Vector3> = {
    heat: new THREE.Vector3(main.x, main.h + side * 0.17, main.z),
    grid: towers[steps - 2].clone().setY(towerH * 1.12),
    water: new THREE.Vector3(wellX + side * 0.2, table === null ? -deep * 0.5 : -deep * table, half),
    well: new THREE.Vector3(wellX, -deep * 0.1, half),
  };

  const t0 = performance.now();
  let raf = 0, dead = false, sway = !opt.calm, fresh = true, w = 0, h = 0;
  const place = () => {
    const el = canvas.parentElement!;
    if (el.clientWidth === w && el.clientHeight === h) return;
    w = el.clientWidth;
    h = el.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const small = w < 1020;
    controls.target.y = -deep * (small ? 0.1 : 0.34);
    const fit = side * (small ? 3.3 : 2.6) * Math.max(1, 1.05 / camera.aspect);
    const o = camera.position.clone().sub(controls.target);
    if (fresh) o.set(-0.46, 0.44, 0.9);
    fresh = false;
    camera.position.copy(controls.target).addScaledVector(o.normalize(), fit);
    controls.minDistance = fit * 0.35;
    controls.maxDistance = fit * 1.4;
    camera.updateProjectionMatrix();
  };
  const start0 = -0.47;
  controls.addEventListener("start", () => (sway = false));
  const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3();
  const frame = (n: number) => {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    const t = opt.calm ? 0.4 : Math.max(0, n - t0) / 1000;
    place();
    if (sway) {
      const o = v3.copy(camera.position).sub(controls.target), flat = Math.hypot(o.x, o.z), a = start0 + Math.sin(t * 0.16) * 0.42;
      camera.position.set(controls.target.x + Math.sin(a) * flat, camera.position.y, controls.target.z + Math.cos(a) * flat);
    }
    controls.update();
    for (let i = 0; i < N; i++) {
      wires[i % wires.length].getPoint((i / N + t * 0.075) % 1, v3);
      bead.setMatrixAt(i, m4.makeTranslation(v3.x, v3.y, v3.z));
    }
    bead.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 18; i++) {
      pipe.getPoint((i / 18 + t * 0.05) % 1, v3);
      drop.setMatrixAt(i, m4.makeTranslation(v3.x, v3.y, v3.z));
    }
    drop.instanceMatrix.needsUpdate = true;
    if (steam.parent) {
      const p = plume.attributes.position, c = plume.attributes.color;
      for (let i = 0; i < P; i++) {
        const q = roofs[i % roofs.length], life = (base[i * 4] + t * (0.05 + base[i * 4 + 1] * 0.035)) % 1, spread = Math.sqrt(q.a) * 0.36;
        p.setXYZ(i, q.x + (base[i * 4 + 2] - 0.5) * spread + life * side * 0.05, q.h + life * side * 0.16 * strength, q.z + (base[i * 4 + 3] - 0.5) * spread);
        c.setXYZW(i, 1, night ? 0.9 : 1, night ? 0.82 : 1, Math.sin(life * Math.PI) * 0.5 * strength);
      }
      p.needsUpdate = c.needsUpdate = true;
    }
    renderer.render(scene, camera);
    const facing = camera.position.z > half * 0.6;
    const out = {} as Shown;
    for (const k of Object.keys(spots) as Anchor[]) {
      v3.copy(spots[k]).project(camera);
      out[k] = { x: ((v3.x + 1) / 2) * w, y: ((1 - v3.y) / 2) * h, on: k === "water" || k === "well" ? facing : true };
    }
    opt.moved(out);
  };

  place();
  raf = requestAnimationFrame(frame);
  photo(lat0, lon0, side).then((c) => {
    if (dead) return;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    for (const m of [ground, roof]) {
      m.map = tex;
      m.color.set(0xffffff);
      m.needsUpdate = true;
    }
    opt.ready();
  });

  return () => {
    dead = true;
    cancelAnimationFrame(raf);
    controls.dispose();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
        (x as THREE.MeshStandardMaterial).map?.dispose();
        x.dispose();
      }
    });
    renderer.dispose();
  };
}
