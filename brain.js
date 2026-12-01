// Шаблонная 3D-модель мозга с подсветкой областей по данным ЭЭГ.
// ВАЖНО: это схема, не МРТ пациента. Форма строится процедурно, подсветка рассчитана
// по положению электродов системы 10-20 (приблизительно). Не диагноз и не точная локализация.
import * as THREE from "./vendor/three.module.js";

/* ---------- шум Перлина для извилин ---------- */
const P = new Uint8Array(512);
(() => { const p = [...Array(256).keys()]; let s = 1337; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255]; })();
const fade = t => t * t * t * (t * (t * 6 - 15) + 10), lerp = (a, b, t) => a + t * (b - a);
function grad(h, x, y, z) { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z); return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); }
function noise(x, y, z) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
  x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
  const u = fade(x), v = fade(y), w = fade(z);
  const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
  return lerp(lerp(lerp(grad(P[AA], x, y, z), grad(P[BA], x - 1, y, z), u), lerp(grad(P[AB], x, y - 1, z), grad(P[BB], x - 1, y - 1, z), u), v),
              lerp(lerp(grad(P[AA + 1], x, y, z - 1), grad(P[BA + 1], x - 1, y, z - 1), u), lerp(grad(P[AB + 1], x, y - 1, z - 1), grad(P[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---------- электроды 10-20 (x: правая сторона пациента, y: вверх, z: вперёд) ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
const sph = (e, a) => { const er = e * Math.PI / 180, ar = a * Math.PI / 180; return new THREE.Vector3(Math.cos(er) * Math.sin(ar), Math.sin(er), Math.cos(er) * Math.cos(ar)); };
export const ELECTRODES = {
  FP1: sph(18, -18), FP2: sph(18, 18), F7: sph(18, -54), F8: sph(18, 54), T7: sph(18, -90), T8: sph(18, 90),
  P7: sph(18, -126), P8: sph(18, 126), O1: sph(18, -162), O2: sph(18, 162),
  FZ: V(0, .809, .588), CZ: V(0, 1, 0), PZ: V(0, .809, -.588),
  F3: V(-.55, .5, .67), F4: V(.55, .5, .67), C3: V(-.588, .809, 0), C4: V(.588, .809, 0), P3: V(-.55, .5, -.67), P4: V(.55, .5, -.67),
};

/* ---------- области мозга (приблизительно, по направлению от центра; не МРТ-атлас) ---------- */
// id: сторона (L левая, R правая) + доля. x>0 — правая сторона пациента.
export const REGIONS = {
  FR: { d: V(.35, .4, .85), lobe: "frontal" }, FL: { d: V(-.35, .4, .85), lobe: "frontal" },
  TR: { d: V(.95, -.25, .05), lobe: "temporal" }, TL: { d: V(-.95, -.25, .05), lobe: "temporal" },
  PR: { d: V(.45, .8, -.4), lobe: "parietal" }, PL: { d: V(-.45, .8, -.4), lobe: "parietal" },
  OR: { d: V(.3, .15, -.95), lobe: "occipital" }, OL: { d: V(-.3, .15, -.95), lobe: "occipital" },
};
const REG_IDS = Object.keys(REGIONS);
const HL_COLOR = C_("#3d8bff");
function C_(s) { return new THREE.Color(s); }

/* ---------- форма коры ---------- */
function cortex(u, gyri) {
  const { x, y, z } = u;
  const Rx = .82, Ry = .72, Rz = 1.0;
  let px = x * Rx, py = (y < 0 ? y * .55 : y) * Ry, pz = z * Rz;
  px *= 1 - .12 * Math.max(0, -z);
  const tl = s => { const dx = x * s - .92, dy = y + .30, dz = z - .10; return Math.exp(-(dx * dx + dy * dy + dz * dz) / .20); };
  let k = 1 + .13 * Math.max(tl(1), tl(-1));
  k += .05 * Math.pow(Math.max(0, (y * .35 + z * .94) / .9), 6);
  const g = Math.exp(-Math.pow(x * Rx / .05, 2)) * smooth(.1, .55, y);   // продольная щель
  k *= 1 - .11 * g;
  const p = new THREE.Vector3(px * k, py * k, pz * k);
  let t = .5;
  if (gyri) {
    const a = Math.abs(noise(p.x * 4.2 + 3.1, p.y * 4.2, p.z * 4.2)), b = Math.abs(noise(p.x * 9.5, p.y * 9.5 + 5.7, p.z * 9.5));
    p.addScaledVector(u, .075 * a + .035 * b - .03);
    t = Math.min(1, (a * .7 + b * .3) * 2.2);
  }
  return { p, t };
}

function weldNormals(geo) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, m = new Map();
  const key = i => Math.round(pos.getX(i) * 5000) + "," + Math.round(pos.getY(i) * 5000) + "," + Math.round(pos.getZ(i) * 5000);
  for (let i = 0; i < pos.count; i++) { const k = key(i); let e = m.get(k); if (!e) { e = [0, 0, 0]; m.set(k, e); } e[0] += nor.getX(i); e[1] += nor.getY(i); e[2] += nor.getZ(i); }
  for (let i = 0; i < pos.count; i++) { const e = m.get(key(i)), l = Math.hypot(e[0], e[1], e[2]) || 1; nor.setXYZ(i, e[0] / l, e[1] / l, e[2] / l); }
  nor.needsUpdate = true;
}

const C = s => new THREE.Color(s);
const VALLEY = C("#a99388"), CREST = C("#e3d3c6");
const GYRUS = C("#e2c4b5"), SULCUS = C("#a5796d");
const HEAT = [C("#f4b04a"), C("#e4572e"), C("#8f1d12")];
function heatColor(t, out) { return t < .5 ? out.lerpColors(HEAT[0], HEAT[1], t / .5) : out.lerpColors(HEAT[1], HEAT[2], (t - .5) / .5); }

/* ---------- геометрия: реальная кора fsaverage5 или запасной процедурный вариант ---------- */
async function loadRealCortex() {
  const meta = await (await fetch("./brain_mesh.json")).json();
  const buf = await (await fetch("./brain_mesh.bin")).arrayBuffer();
  const nv = meta.nv, nf = meta.nf;
  const pos = new Float32Array(buf.slice(0, nv * 12));
  const idx = new Uint32Array(buf.slice(nv * 12, nv * 12 + nf * 12));
  const sulc = new Float32Array(buf.slice(nv * 12 + nf * 12, nv * 12 + nf * 12 + nv * 4));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  const dirs = new Float32Array(nv * 3), base = new Float32Array(nv * 3), tArr = new Float32Array(nv), c = new THREE.Color();
  const u = new THREE.Vector3();
  for (let i = 0; i < nv; i++) {
    u.set(pos[i * 3], pos[i * 3 + 1] - .02, pos[i * 3 + 2]).normalize();
    dirs[i * 3] = u.x; dirs[i * 3 + 1] = u.y; dirs[i * 3 + 2] = u.z;
    const d = smooth(-.35, .95, sulc[i]);               // 0 — гребень извилины, 1 — глубокая борозда
    tArr[i] = 1 - d; c.lerpColors(GYRUS, SULCUS, d); base[i * 3] = c.r; base[i * 3 + 1] = c.g; base[i * 3 + 2] = c.b;
  }
  return { geo, dirs, base, tArr, kind: "real" };
}
function proceduralCortex() {
  const geo = new THREE.SphereGeometry(1, 200, 140), pos = geo.attributes.position, n = pos.count;
  const dirs = new Float32Array(n * 3), base = new Float32Array(n * 3), tArr = new Float32Array(n), tmp = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const u = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    dirs[i * 3] = u.x; dirs[i * 3 + 1] = u.y; dirs[i * 3 + 2] = u.z;
    const { p, t } = cortex(u, true); pos.setXYZ(i, p.x, p.y, p.z);
    tArr[i] = t; tmp.lerpColors(VALLEY, CREST, t); base[i * 3] = tmp.r; base[i * 3 + 1] = tmp.g; base[i * 3 + 2] = tmp.b;
  }
  geo.computeVertexNormals(); weldNormals(geo);
  return { geo, dirs, base, tArr, kind: "procedural" };
}

/* ---------- сцена ---------- */
export function createBrain(canvas, opts = {}) {
  const { autoRotate = true, pulse = false, onRegion = null } = opts;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 30);
  scene.add(new THREE.HemisphereLight(0xfff3ec, 0x6b5a52, 1.0));
  const key = new THREE.DirectionalLight(0xfff1e0, 2.3); key.position.set(2.2, 3, 3.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd9ff, 1.0); rim.position.set(-3, .6, -2.5); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffe9dd, .5); fill.position.set(-2, -1.5, 2); scene.add(fill);

  const group = new THREE.Group(); scene.add(group);
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .52, metalness: 0, clearcoat: .3, clearcoatRoughness: .45 });
  const tmp = new THREE.Color();
  let geo = null, n = 0, dirs, base, tArr, colors, H, hasHeat = false, ready = false, queue = [];
  let regOf = null, ang = null, hlSet = new Uint8Array(8), hlA = 0, hlTarget = 0, mesh = null, hotC = null, touring = false;
  const elec = new THREE.Group(); elec.visible = false; group.add(elec);

  function install(parts) {
    geo = parts.geo; n = geo.attributes.position.count; dirs = parts.dirs; base = parts.base; tArr = parts.tArr;
    colors = new Float32Array(base); geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    H = new Float32Array(n);
    mesh = new THREE.Mesh(geo, mat); group.add(mesh);
    regOf = new Int8Array(n); ang = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let b = 0, bd = -2;
      for (let r = 0; r < REG_IDS.length; r++) { const d = REGIONS[REG_IDS[r]].d, dot = dirs[i * 3] * d.x + dirs[i * 3 + 1] * d.y + dirs[i * 3 + 2] * d.z; if (dot > bd) { bd = dot; b = r; } }
      regOf[i] = b;
    }
    const real = parts.kind === "real";
    // мозжечок и ствол
    const cg = new THREE.SphereGeometry(1, 72, 52), cp = cg.attributes.position;
    for (let i = 0; i < cp.count; i++) { const x = cp.getX(i) * (real ? .46 : .46), y = cp.getY(i) * (real ? .21 : .26), z = cp.getZ(i) * (real ? .30 : .36); const s = 1 + .03 * Math.sin(y * 85 + 1.0); cp.setXYZ(i, x * s, y * s, z * s); }
    cg.computeVertexNormals();
    const cer = new THREE.Mesh(cg, new THREE.MeshPhysicalMaterial({ color: 0xb39386, roughness: .7 }));
    cer.position.set(0, real ? -.50 : -.40, real ? -.58 : -.60); group.add(cer);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.10, .075, .55, 32), new THREE.MeshPhysicalMaterial({ color: 0xc9b3a6, roughness: .65 }));
    stem.position.set(0, real ? -.55 : -.58, real ? -.12 : -.22); stem.rotation.x = -.38; group.add(stem);
    // электроды: ближайшая по направлению точка коры, чуть снаружи
    const nor = geo.attributes.normal, pos = geo.attributes.position;
    for (const [name, d] of Object.entries(ELECTRODES)) {
      let best = -1, bd = -2;
      for (let i = 0; i < n; i++) { const dot = dirs[i * 3] * d.x + dirs[i * 3 + 1] * d.y + dirs[i * 3 + 2] * d.z; if (dot > bd) { bd = dot; best = i; } }
      const m = new THREE.Mesh(new THREE.SphereGeometry(.024, 14, 10), new THREE.MeshBasicMaterial({ color: 0x1a1a1a }));
      m.position.set(pos.getX(best) + nor.getX(best) * .05, pos.getY(best) + nor.getY(best) * .05, pos.getZ(best) + nor.getZ(best) * .05);
      m.userData.name = name; elec.add(m);
    }
    ready = true; queue.forEach(f => f()); queue = [];
  }
  loadRealCortex().then(install).catch(() => install(proceduralCortex()));

  /* ---------- подсветка ---------- */
  let pulseMul = 1;
  function channelDir(ch) {
    const [a, b] = ch.split("-"); const A = ELECTRODES[a], B = ELECTRODES[b]; if (!A || !B) return null;
    return A.clone().add(B).normalize();
  }
  function paint(mul, phase) {
    const ripple = hasHeat && phase !== undefined && ang;
    for (let i = 0; i < n; i++) {
      let h = H[i] * mul; if (ripple) h *= 1 + .25 * Math.sin(phase - ang[i] * 7);   // волна расходится от центра очага
      h = Math.min(1, h); const w = smooth(.05, .4, h);
      let r = base[i * 3], g = base[i * 3 + 1], b = base[i * 3 + 2];
      if (w > 0) { heatColor(h, tmp); const sh = .78 + .22 * tArr[i]; r = r * (1 - w) + tmp.r * sh * w; g = g * (1 - w) + tmp.g * sh * w; b = b * (1 - w) + tmp.b * sh * w; }
      if (hlA > 0 && hlSet[regOf[i]]) { const a = hlA * .55; r = r * (1 - a) + HL_COLOR.r * a; g = g * (1 - a) + HL_COLOR.g * a; b = b * (1 - a) + HL_COLOR.b * a; }
      colors[i * 3] = r; colors[i * 3 + 1] = g; colors[i * 3 + 2] = b;
    }
    geo.attributes.color.needsUpdate = true;
  }
  function highlight(id) {                       // id: ключ из REGIONS или null
    if (!ready) { queue.push(() => highlight(id)); return; }
    highlightMany(id ? [id] : []);
  }
  function highlightMany(ids) {                  // несколько областей сразу (например, из заключения врача)
    if (!ready) { queue.push(() => highlightMany(ids)); return; }
    hlSet.fill(0); ids.forEach(i => { const k = REG_IDS.indexOf(i); if (k >= 0) hlSet[k] = 1; });
    hlTarget = ids.length ? 1 : 0; if (ids.length) hlA = Math.max(hlA, .01);
  }
  function focusRegion() {                       // область с самым сильным изменением сигнала
    if (!ready || !hasHeat) return null;
    const sum = new Float32Array(REG_IDS.length);
    for (let i = 0; i < n; i++) sum[regOf[i]] += H[i];
    let b = 0; for (let r = 1; r < sum.length; r++) if (sum[r] > sum[b]) b = r;
    return REG_IDS[b];
  }
  function viewTo(id) {
    const d = REGIONS[id].d; target = { x: Math.max(-.8, Math.min(.8, Math.atan2(d.y, Math.hypot(d.x, d.z)) * .8)), y: Math.atan2(-d.x, d.z) }; idle = 0;
  }
  let tourTimer = null;
  function tour(onStep, onEnd) {                 // экскурсия: камера по областям, каждая подсвечивается
    stopTour(); touring = true;
    const order = ["FL", "FR", "TL", "TR", "PL", "PR", "OL", "OR"]; let k = 0;
    const step = () => {
      if (k >= order.length) { stopTour(); onEnd && onEnd(); return; }
      const id = order[k++]; highlight(id); viewTo(id); onStep && onStep(id);
      tourTimer = setTimeout(step, 4200);
    };
    step();
  }
  function stopTour() { touring = false; clearTimeout(tourTimer); }
  // ratios: { "FP1-F7": 3.2, ... } — во сколько раз сигнал изменился относительно фона записи
  function setActivation(ratios) {
    if (!ready) { queue.push(() => setActivation(ratios)); return; }
    const items = []; let mx = 1;
    for (const [ch, r] of Object.entries(ratios)) { const d = channelDir(ch); if (d && r > 1.2) { items.push({ d, r }); mx = Math.max(mx, r); } }
    const top = Math.max(mx, 2.5), sig2 = 2 * .27 * .27;
    H.fill(0);
    for (let i = 0; i < n; i++) {
      const ux = dirs[i * 3], uy = dirs[i * 3 + 1], uz = dirs[i * 3 + 2];
      let keep = 1;
      for (const it of items) {
        const dot = Math.min(1, Math.max(-1, ux * it.d.x + uy * it.d.y + uz * it.d.z)), ang = Math.acos(dot);
        keep *= 1 - Math.pow((it.r - 1.2) / (top - 1.2), .8) * Math.exp(-(ang * ang) / sig2);
      }
      H[i] = 1 - keep;
    }
    hasHeat = items.length > 0;
    if (hasHeat) {                               // центр очага: от него расходится волна
      hotC = new THREE.Vector3(); for (const it of items) hotC.addScaledVector(it.d, it.r); hotC.normalize();
      for (let i = 0; i < n; i++) ang[i] = Math.acos(Math.min(1, Math.max(-1, dirs[i * 3] * hotC.x + dirs[i * 3 + 1] * hotC.y + dirs[i * 3 + 2] * hotC.z)));
    }
    paint(1);
  }
  function clear() { if (!ready) { queue.push(clear); return; } H.fill(0); hasHeat = false; paint(1); }
  function setDemo() { setActivation({ "T8-P8": 6.5, "FP2-F8": 5.2, "F8-T8": 4.4, "P8-O2": 3.2, "FP2-F4": 3.6, "C4-P4": 2.4 }); }

  /* ---------- управление ---------- */
  let drag = false, lx = 0, ly = 0, idle = 0, target = null, running = true, last = performance.now(), t0 = last;
  const views = { front: [0, 0], back: [0, Math.PI], left: [0, Math.PI / 2], right: [0, -Math.PI / 2], top: [Math.PI / 2, 0] };
  group.rotation.set(.12, -.5, 0);
  canvas.style.touchAction = "pan-y"; canvas.style.cursor = "grab";
  canvas.addEventListener("pointerdown", e => { drag = true; lx = e.clientX; ly = e.clientY; target = null; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; });
  canvas.addEventListener("pointermove", e => {
    if (!drag) return;
    group.rotation.y += (e.clientX - lx) * .008;
    group.rotation.x = Math.max(-1.55, Math.min(1.55, group.rotation.x + (e.clientY - ly) * .008));
    lx = e.clientX; ly = e.clientY; idle = 0;
  });
  const up = () => { drag = false; idle = 0; canvas.style.cursor = "grab"; };
  const ray = new THREE.Raycaster(), mp = new THREE.Vector2();
  function pick(e) {
    if (!ready || !onRegion) return null;
    const r = canvas.getBoundingClientRect(); mp.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mp, camera);
    const hit = ray.intersectObject(mesh)[0]; if (!hit) return null;
    return REG_IDS[regOf[hit.face.a]];
  }
  let downX = 0, downY = 0;
  canvas.addEventListener("pointerdown", e => { downX = e.clientX; downY = e.clientY; });
  canvas.addEventListener("pointerup", e => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) < 5) { const id = pick(e); stopTour(); if (id) { highlight(id); onRegion(id, true); } else { highlight(null); onRegion(null, true); } }
  });
  let hoverId = null;
  canvas.addEventListener("pointermove", e => {
    if (drag || touring || !onRegion) return;
    const id = pick(e); if (id !== hoverId) { hoverId = id; if (id) { highlight(id); onRegion(id, false); } }
  });
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  function setView(v) { if (views[v]) { target = { x: views[v][0], y: views[v][1] }; idle = 0; } }
  function toggleElectrodes(on) { elec.visible = on === undefined ? !elec.visible : !!on; return elec.visible; }

  function resize() {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.position.set(0, 0.05, (w / h < 1 ? 4.6 + (1 - w / h) * 2.2 : 3.75)); camera.lookAt(0, -.05, 0);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas); resize();
  new IntersectionObserver(es => { running = es[0].isIntersecting; if (running) last = performance.now(); }, { threshold: 0 }).observe(canvas);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function frame(now) {
    requestAnimationFrame(frame);
    if (!running || document.hidden) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now; idle += dt;
    if (target) {
      let dy = target.y - group.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      group.rotation.y += dy * .12; group.rotation.x += (target.x - group.rotation.x) * .12;
      if (Math.abs(dy) < .002 && Math.abs(target.x - group.rotation.x) < .002) target = null;
    } else if (autoRotate && !reduce && !drag && idle > 2.5) group.rotation.y += dt * .35;
    let changed = false;
    if (Math.abs(hlA - hlTarget) > .01) { hlA += (hlTarget - hlA) * Math.min(1, dt * 7); changed = true; } else if (hlA !== hlTarget) { hlA = hlTarget; changed = true; }
    if (ready && pulse && hasHeat && !reduce) paint(.86 + .14 * Math.sin((now - t0) / 420), (now - t0) / 260);
    else if (ready && changed) paint(1);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
  return { setActivation, clear, setDemo, setView, toggleElectrodes, highlight, highlightMany, focusRegion, tour, stopTour };
}
