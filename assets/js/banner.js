// Hero scene: a pseudo-3D floor where records travel toward the viewer through a
// quality gate. Most pass (green); some are diverted to a quarantine lane (amber).
// The camera follows the mouse a little. One static frame under reduced motion.
const canvas = document.getElementById("gate");
const ctx = canvas.getContext("2d");
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
const C = { grid: "rgba(255,90,95,", inbound: [170, 160, 190], pass: [60, 200, 164], hold: [242, 180, 65], gate: [255, 90, 95] };
const HOLD_RATE = 0.16, Z_FAR = 26, Z_NEAR = 0.7, GATE_Z = 6, CAM_H = 1.1, LANE_X = 2.1;

const hud = {
  total: document.getElementById("hud-total"),
  held: document.getElementById("hud-held"),
  rate: document.getElementById("hud-rate"),
};
let w = 0, h = 0, f = 0, cx = 0, horizon = 0;
let cam = { x: 0, y: 0 }, target = { x: 0, y: 0 };
let records = [], t = 0, running = false, last = 0, visible = true;
let total = 0, held = 0;

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

function spawn(z = Z_FAR + rand() * 4) {
  return { x: (rand() * 2 - 1) * 1.05, z, len: 0.5 + rand() * 0.9, speed: 3.2 + rand() * 2.6, hold: rand() < HOLD_RATE, counted: false };
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const r = canvas.getBoundingClientRect();
  w = r.width; h = r.height;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  f = Math.min(w * 0.95, h * 1.7) * 0.72;
  cx = w / 2; horizon = h * 0.3;
  if (!running) draw();
}

function project(x, y, z) {
  const s = f / z;
  return [cx + (x - cam.x) * s, horizon + cam.y + (CAM_H - y) * s, s];
}

function line(x1, y1, z1, x2, y2, z2) {
  const a = project(x1, y1, z1), b = project(x2, y2, z2);
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
}

function draw() {
  ctx.clearRect(0, 0, w, h);
  // horizon glow
  const g = ctx.createLinearGradient(0, horizon + cam.y - 60, 0, horizon + cam.y + 40);
  g.addColorStop(0, "rgba(255,90,95,0)"); g.addColorStop(0.6, "rgba(255,90,95,0.10)"); g.addColorStop(1, "rgba(255,90,95,0)");
  ctx.fillStyle = g; ctx.fillRect(0, horizon + cam.y - 60, w, 100);

  // floor grid: lines along the track, and cross lines that scroll toward the viewer
  ctx.lineWidth = 1;
  for (let x = -3; x <= 3.01; x += 0.5) { ctx.strokeStyle = C.grid + "0.16)"; line(x, 0, Z_FAR, x, 0, Z_NEAR); }
  const step = 1.6, offset = (t * 3.5) % step;
  for (let z = Z_FAR - offset; z > Z_NEAR; z -= step) {
    ctx.strokeStyle = C.grid + (0.05 + 0.25 * (1 - z / Z_FAR)).toFixed(3) + ")";
    line(-3, 0, z, 3, 0, z);
  }
  // quarantine lane
  ctx.setLineDash([6, 8]); ctx.strokeStyle = "rgba(242,180,65,0.45)";
  line(LANE_X - 0.35, 0, GATE_Z, LANE_X - 0.35, 0, Z_NEAR);
  line(LANE_X + 0.35, 0, GATE_Z, LANE_X + 0.35, 0, Z_NEAR);
  ctx.setLineDash([]);

  // records, far to near
  records.sort((a, b) => b.z - a.z);
  let gateDrawn = false;
  for (const r of records) {
    if (!gateDrawn && r.z < GATE_Z) { drawGate(); gateDrawn = true; }
    const past = r.z < GATE_Z;
    const col = past ? (r.hold ? C.hold : C.pass) : C.inbound;
    const alpha = Math.max(0, Math.min(1, (Z_FAR + 2 - r.z) / 8)) * (past ? 1 : 0.8);
    const a = project(r.x, 0.12, r.z + r.len), b = project(r.x, 0.12, r.z);
    ctx.strokeStyle = `rgba(${col},${alpha.toFixed(3)})`;
    ctx.lineWidth = Math.max(1.2, b[2] * 0.07);
    ctx.lineCap = "round";
    ctx.shadowColor = past ? `rgb(${col})` : "transparent";
    ctx.shadowBlur = past ? 12 : 0;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  ctx.shadowBlur = 0;
  if (!gateDrawn) drawGate();
}

function drawGate() {
  const pulse = 0.75 + 0.25 * Math.sin(t * 2.2);
  ctx.strokeStyle = `rgba(${C.gate},${pulse.toFixed(3)})`;
  ctx.lineWidth = 2.5; ctx.shadowColor = `rgb(${C.gate})`; ctx.shadowBlur = 22;
  const W = 1.35, H = 1.25;
  line(-W, 0, GATE_Z, -W, H, GATE_Z); line(W, 0, GATE_Z, W, H, GATE_Z); line(-W, H, GATE_Z, W, H, GATE_Z);
  ctx.lineWidth = 1; ctx.shadowBlur = 0;
  ctx.strokeStyle = `rgba(${C.gate},0.18)`;
  for (let y = 0.25; y < H; y += 0.25) line(-W, y, GATE_Z, W, y, GATE_Z); // scan field
}

function step(dt) {
  t += dt;
  cam.x += (target.x - cam.x) * Math.min(1, dt * 3);
  cam.y += (target.y - cam.y) * Math.min(1, dt * 3);
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    r.z -= r.speed * dt;
    if (r.z < GATE_Z) {
      if (!r.counted) { r.counted = true; total++; if (r.hold) held++; }
      if (r.hold) { r.x += (LANE_X - r.x) * Math.min(1, dt * 2.4); r.z += r.speed * dt * 0.45; }
    }
    if (r.z < Z_NEAR) records[i] = spawn();
  }
}

let hudTimer = 0;
function updateHud() {
  hud.total.textContent = total.toLocaleString();
  hud.held.textContent = held.toLocaleString();
  hud.rate.textContent = total ? `${((100 * (total - held)) / total).toFixed(1)}%` : "–";
}

function tick(now) {
  if (!running) return;
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
  step(dt); draw();
  if ((hudTimer += dt) > 0.25) { hudTimer = 0; updateHud(); }
  requestAnimationFrame(tick);
}

function update() {
  const should = !reduce.matches && visible && !document.hidden;
  if (should && !running) { running = true; last = performance.now(); requestAnimationFrame(tick); }
  if (!should) { running = false; draw(); }
}

window.addEventListener("pointermove", (e) => {
  if (!finePointer.matches || reduce.matches) return;
  target.x = (e.clientX / window.innerWidth - 0.5) * 0.9;
  target.y = (e.clientY / window.innerHeight - 0.5) * -24;
}, { passive: true });

records = Array.from({ length: 70 }, () => spawn(Z_NEAR + rand() * (Z_FAR - Z_NEAR)));
records.forEach((r) => { if (r.z < GATE_Z) r.counted = true; });
new ResizeObserver(resize).observe(canvas);
new IntersectionObserver((e) => { visible = e[0].isIntersecting; update(); }).observe(canvas);
document.addEventListener("visibilitychange", update);
reduce.addEventListener("change", update);
resize();
if (reduce.matches) { for (let i = 0; i < 240; i++) step(1 / 30); draw(); }
updateHud();
update();
