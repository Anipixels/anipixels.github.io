(() => {
const VIEWS = {
  "320x180":  { w: 320,  h: 180, label: "320x180 (Pixel 16:9)" },
  "640x360":  { w: 640,  h: 360, label: "640x360 (HD Pixel 16:9)" },
  "960x640":  { w: 960,  h: 640, label: "960x640 (Classic 3:2)" },
  "1280x720": { w: 1280, h: 720, label: "1280x720 (720p 16:9)" },
};
const WORLD_W = 1600, WORLD_H = 1000;

const $ = id => document.getElementById(id);
const resSel = $("cs-res"), dzwIn = $("cs-dzw"), dzwOut = $("cs-dzw-out");
const dzhIn = $("cs-dzh"), dzhOut = $("cs-dzh-out");
const lookIn = $("cs-look"), lookOut = $("cs-look-out");
const smoothIn = $("cs-smooth"), smoothOut = $("cs-smooth-out");
const traumaIn = $("cs-trauma"), traumaOut = $("cs-trauma-out");
const snapChk = $("cs-snap"), boundsChk = $("cs-bounds"), patrolChk = $("cs-patrol");
const shakeBtn = $("cs-shake"), cv = $("cs-canvas"), ctx = cv.getContext("2d");
const statsEl = $("cs-stats"), engSel = $("cs-engine"), copyBtn = $("cs-copy"), codeEl = $("cs-code"), statusEl = $("cs-status");

let player = { x: 640, y: 460, vx: 140, vy: 0 };
let focus = { x: 640, y: 460 };
let look = { x: 0, y: 0 };
let cam = { x: 640, y: 460 };
let shakeOff = { x: 0, y: 0 };
let trauma = 0;
let tAcc = 0;
let lastTs = 0;
let dragging = false;

function updateCode() {
  const vp = VIEWS[resSel.value] || VIEWS["320x180"];
  const dzw = +dzwIn.value || 48, dzh = +dzhIn.value || 32;
  const lk = +lookIn.value || 48, sm = +smoothIn.value || 10;
  const snap = snapChk.checked;
  dzwOut.textContent = dzw + " px";
  dzhOut.textContent = dzh + " px";
  lookOut.textContent = lk + " px";
  smoothOut.textContent = sm + "/s";
  traumaOut.textContent = (+traumaIn.value).toFixed(2);

  if (engSel.value === "godot") {
    codeEl.textContent =
`# Godot 4 PixelCamera2D (${vp.w}x${vp.h} viewport)
var cam := PixelCamera2D.new()
cam.viewport_size = Vector2(${vp.w}, ${vp.h})
cam.deadzone_half = Vector2(${(dzw * 0.5).toFixed(1)}, ${(dzh * 0.5).toFixed(1)})
cam.lookahead_distance = Vector2(${lk.toFixed(1)}, ${(lk * 0.35).toFixed(1)})
cam.follow_lerp = ${sm.toFixed(1)}
cam.snap_to_pixel = ${snap ? "true" : "false"}
cam.world_bounds = Rect2(0, 0, ${WORLD_W}, ${WORLD_H})
cam.add_trauma(${(+traumaIn.value).toFixed(2)})`;
  } else {
    codeEl.textContent =
`// Unity C# 2D Deadzone + Lookahead + Trauma Shake (${vp.w}x${vp.h})
Vector2 deadzoneHalf = new Vector2(${(dzw * 0.5).toFixed(1)}f, ${(dzh * 0.5).toFixed(1)}f);
Vector2 lookahead = dir * ${lk.toFixed(1)}f;
Vector2 pos = Vector2.Lerp(transform.position, focus + lookahead, 1f - Mathf.Exp(-${sm.toFixed(1)}f * Time.deltaTime));
${snap ? "pos = new Vector2(Mathf.Round(pos.x), Mathf.Round(pos.y));" : "// smooth subpixel position"}
float shake = trauma * trauma;`;
  }
}

function step(dt) {
  const vp = VIEWS[resSel.value] || VIEWS["320x180"];
  const dzHalfX = (+dzwIn.value || 0) * 0.5;
  const dzHalfY = (+dzhIn.value || 0) * 0.5;
  const lookDist = +lookIn.value || 0;
  const smooth = +smoothIn.value || 10;

  if (patrolChk.checked && !dragging) {
    tAcc += dt;
    const prevX = player.x, prevY = player.y;
    player.x = 800 + Math.sin(tAcc * 1.15) * 440;
    player.y = 500 + Math.sin(tAcc * 0.72) * 230;
    player.vx = (player.x - prevX) / Math.max(0.001, dt);
    player.vy = (player.y - prevY) / Math.max(0.001, dt);
  }

  const dx = player.x - focus.x, dy = player.y - focus.y;
  if (Math.abs(dx) > dzHalfX) focus.x = player.x - Math.sign(dx) * dzHalfX;
  if (Math.abs(dy) > dzHalfY) focus.y = player.y - Math.sign(dy) * dzHalfY;

  const dirX = Math.abs(player.vx) > 8 ? Math.sign(player.vx) : 0;
  const dirY = Math.abs(player.vy) > 8 ? Math.sign(player.vy) : 0;
  const k = 1 - Math.exp(-6 * dt);
  look.x += (dirX * lookDist - look.x) * k;
  look.y += (dirY * lookDist * 0.35 - look.y) * k;

  let desiredX = focus.x + look.x;
  let desiredY = focus.y + look.y;
  if (boundsChk.checked) {
    const minX = vp.w * 0.5, maxX = WORLD_W - vp.w * 0.5;
    const minY = vp.h * 0.5, maxY = WORLD_H - vp.h * 0.5;
    if (maxX >= minX) desiredX = Math.max(minX, Math.min(maxX, desiredX));
    if (maxY >= minY) desiredY = Math.max(minY, Math.min(maxY, desiredY));
  }

  const fk = 1 - Math.exp(-smooth * dt);
  cam.x += (desiredX - cam.x) * fk;
  cam.y += (desiredY - cam.y) * fk;
  if (snapChk.checked) { cam.x = Math.round(cam.x); cam.y = Math.round(cam.y); }

  if (trauma > 0.001) {
    const s = trauma * trauma;
    shakeOff.x = (Math.random() * 2 - 1) * 18 * s;
    shakeOff.y = (Math.random() * 2 - 1) * 14 * s;
    if (snapChk.checked) { shakeOff.x = Math.round(shakeOff.x); shakeOff.y = Math.round(shakeOff.y); }
    trauma = Math.max(0, trauma - 2.2 * dt);
  } else {
    trauma = 0; shakeOff.x = 0; shakeOff.y = 0;
  }

  const w = cv.width, h = cv.height;
  ctx.fillStyle = "#0b101b"; ctx.fillRect(0, 0, w, h);
  const sc = Math.min((w - 24) / WORLD_W, (h - 24) / WORLD_H);
  const ox = (w - WORLD_W * sc) / 2, oy = (h - WORLD_H * sc) / 2;

  ctx.fillStyle = "#131a2a";
  ctx.fillRect(ox, oy, WORLD_W * sc, WORLD_H * sc);
  ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 1;
  for (let gx = 0; gx <= WORLD_W; gx += 160) {
    ctx.beginPath(); ctx.moveTo(ox + gx * sc, oy); ctx.lineTo(ox + gx * sc, oy + WORLD_H * sc); ctx.stroke();
  }
  for (let gy = 0; gy <= WORLD_H; gy += 160) {
    ctx.beginPath(); ctx.moveTo(ox, oy + gy * sc); ctx.lineTo(ox + WORLD_W * sc, oy + gy * sc); ctx.stroke();
  }
  ctx.strokeStyle = "#475569"; ctx.strokeRect(ox, oy, WORLD_W * sc, WORLD_H * sc);

  const vx = cam.x + shakeOff.x - vp.w * 0.5;
  const vy = cam.y + shakeOff.y - vp.h * 0.5;
  ctx.fillStyle = "rgba(56, 189, 248, 0.10)";
  ctx.fillRect(ox + vx * sc, oy + vy * sc, vp.w * sc, vp.h * sc);
  ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 2;
  ctx.strokeRect(ox + vx * sc, oy + vy * sc, vp.w * sc, vp.h * sc);

  ctx.strokeStyle = "#6ee7b7"; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
  ctx.strokeRect(ox + (focus.x - dzHalfX) * sc, oy + (focus.y - dzHalfY) * sc, dzHalfX * 2 * sc, dzHalfY * 2 * sc);
  ctx.setLineDash([]);

  ctx.fillStyle = "#fbbf24";
  ctx.beginPath(); ctx.arc(ox + (focus.x + look.x) * sc, oy + (focus.y + look.y) * sc, 4, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = "#f43f5e";
  ctx.beginPath(); ctx.arc(ox + player.x * sc, oy + player.y * sc, 6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5; ctx.stroke();

  statsEl.innerHTML =
    `<strong>Viewport:</strong> ${vp.w}x${vp.h} &nbsp;\u00b7&nbsp; ` +
    `<strong>Camera:</strong> (${Math.round(cam.x)}, ${Math.round(cam.y)}) &nbsp;\u00b7&nbsp; ` +
    `<strong>Lookahead:</strong> (${Math.round(look.x)}, ${Math.round(look.y)}) px &nbsp;\u00b7&nbsp; ` +
    `<strong>Trauma:</strong> ${trauma.toFixed(2)} (offset ${Math.round(shakeOff.x)}, ${Math.round(shakeOff.y)})`;
}

function tick(ts) {
  const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
  lastTs = ts;
  step(dt);
  requestAnimationFrame(tick);
}

function pointerToWorld(ev) {
  const b = cv.getBoundingClientRect();
  const px = (ev.clientX - b.left) * (cv.width / b.width);
  const py = (ev.clientY - b.top) * (cv.height / b.height);
  const sc = Math.min((cv.width - 24) / WORLD_W, (cv.height - 24) / WORLD_H);
  const ox = (cv.width - WORLD_W * sc) / 2, oy = (cv.height - WORLD_H * sc) / 2;
  return {
    x: Math.max(20, Math.min(WORLD_W - 20, (px - ox) / sc)),
    y: Math.max(20, Math.min(WORLD_H - 20, (py - oy) / sc)),
  };
}

cv.onpointerdown = ev => {
  dragging = true;
  const p = pointerToWorld(ev);
  player.vx = (p.x - player.x) * 8; player.vy = (p.y - player.y) * 8;
  player.x = p.x; player.y = p.y;
};
cv.onpointermove = ev => {
  if (!dragging) return;
  const p = pointerToWorld(ev);
  player.vx = (p.x - player.x) * 12; player.vy = (p.y - player.y) * 12;
  player.x = p.x; player.y = p.y;
};
window.addEventListener("pointerup", () => { dragging = false; });

shakeBtn.onclick = () => {
  trauma = Math.min(1.0, trauma + (+traumaIn.value || 0.75));
  statusEl.textContent = `Applied trauma shake (${trauma.toFixed(2)})`;
};
[resSel, dzwIn, dzhIn, lookIn, smoothIn, traumaIn, snapChk, boundsChk, patrolChk, engSel].forEach(el => {
  el.oninput = updateCode;
});
copyBtn.onclick = () => {
  navigator.clipboard?.writeText(codeEl.textContent).catch(() => {});
  statusEl.textContent = "Copied 2D camera controller snippet";
};

updateCode();
step(0.016);
requestAnimationFrame(tick);
})();
