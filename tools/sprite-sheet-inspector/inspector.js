(() => {
const presets = window.INSPECTOR_SHEETS || [];
const presetSel = document.getElementById("si-preset");
const fileIn = document.getElementById("si-file");
const colsIn = document.getElementById("si-cols");
const rowsIn = document.getElementById("si-rows");
const framesIn = document.getElementById("si-frames");
const fpsIn = document.getElementById("si-fps");
const fpsOut = document.getElementById("si-fps-out");
const zoomIn = document.getElementById("si-zoom");
const crossIn = document.getElementById("si-cross");
const bgIn = document.getElementById("si-bg");
const playBtn = document.getElementById("si-play");
const stepIn = document.getElementById("si-step");
const stepOut = document.getElementById("si-step-out");
const animCanvas = document.getElementById("si-anim");
const gridCanvas = document.getElementById("si-grid");
const metaEl = document.getElementById("si-meta");
const codeEl = document.getElementById("si-code");
const copyBtn = document.getElementById("si-copy");

const actx = animCanvas.getContext("2d");
const gctx = gridCanvas.getContext("2d");
let img = new Image();
let playing = true;
let curFrame = 0;
let lastTs = 0;
let curName = "custom_sheet";

function updateCode() {
  const c = Math.max(1, +colsIn.value || 1);
  const r = Math.max(1, +rowsIn.value || 1);
  const f = Math.max(1, Math.min(c * r, +framesIn.value || 1));
  const fps = Math.max(1, +fpsIn.value || 30);
  const cw = img.naturalWidth ? Math.round(img.naturalWidth / c) : 0;
  const ch = img.naturalHeight ? Math.round(img.naturalHeight / r) : 0;
  fpsOut.textContent = fps + " fps";
  stepIn.max = String(f - 1);
  stepOut.textContent = `Frame ${curFrame + 1} of ${f}`;
  metaEl.textContent = img.naturalWidth
    ? `${curName}: ${img.naturalWidth}x${img.naturalHeight} px | ${c}x${r} grid | ${cw}x${ch} cell | ${f} frames`
    : "Loading sheet...";
  codeEl.textContent =
`# Godot 4 Sprite2D sheet (${cw}x${ch} px cells, ${f} frames @ ${fps} fps)
sprite.hframes = ${c}
sprite.vframes = ${r}
# Step frame = int(elapsed * ${fps}) % ${f}`;
}

function drawFrame() {
  if (!img.naturalWidth) return;
  const c = Math.max(1, +colsIn.value || 1);
  const r = Math.max(1, +rowsIn.value || 1);
  const f = Math.max(1, Math.min(c * r, +framesIn.value || 1));
  curFrame = curFrame % f;
  const sw = img.naturalWidth / c;
  const sh = img.naturalHeight / r;
  const col = curFrame % c;
  const row = Math.floor(curFrame / c);
  const bg = bgIn.value;

  const aw = animCanvas.width, ah = animCanvas.height;
  actx.clearRect(0, 0, aw, ah);
  if (bg === "dark") { actx.fillStyle = "#0e1525"; actx.fillRect(0, 0, aw, ah); }
  else if (bg === "light") { actx.fillStyle = "#eef0f5"; actx.fillRect(0, 0, aw, ah); }
  else {
    for (let y = 0; y < ah; y += 16) for (let x = 0; x < aw; x += 16) {
      actx.fillStyle = ((x / 16 + y / 16) % 2 === 0) ? "#232a3b" : "#181d2a";
      actx.fillRect(x, y, 16, 16);
    }
  }
  const zoom = +zoomIn.value || 1;
  const scale = Math.min((aw - 24) / sw, (ah - 24) / sh) * zoom;
  const dw = sw * scale, dh = sh * scale;
  actx.imageSmoothingEnabled = false;
  actx.drawImage(img, col * sw, row * sh, sw, sh, (aw - dw) / 2, (ah - dh) / 2, dw, dh);
  if (crossIn.checked) {
    actx.strokeStyle = "rgba(56, 232, 255, 0.7)";
    actx.lineWidth = 1;
    actx.beginPath();
    actx.moveTo(aw / 2, 0); actx.lineTo(aw / 2, ah);
    actx.moveTo(0, ah / 2); actx.lineTo(aw, ah / 2);
    actx.stroke();
  }

  const gw = gridCanvas.width, gh = gridCanvas.height;
  gctx.clearRect(0, 0, gw, gh);
  gctx.fillStyle = "#0b101b";
  gctx.fillRect(0, 0, gw, gh);
  const gscale = Math.min((gw - 16) / img.naturalWidth, (gh - 16) / img.naturalHeight);
  const gx = (gw - img.naturalWidth * gscale) / 2;
  const gy = (gh - img.naturalHeight * gscale) / 2;
  const gcw = sw * gscale, gch = sh * gscale;
  gctx.drawImage(img, gx, gy, img.naturalWidth * gscale, img.naturalHeight * gscale);
  gctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
  gctx.lineWidth = 1;
  for (let i = 0; i <= c; i++) {
    gctx.beginPath(); gctx.moveTo(gx + i * gcw, gy); gctx.lineTo(gx + i * gcw, gy + img.naturalHeight * gscale); gctx.stroke();
  }
  for (let j = 0; j <= r; j++) {
    gctx.beginPath(); gctx.moveTo(gx, gy + j * gch); gctx.lineTo(gx + img.naturalWidth * gscale, gy + j * gch); gctx.stroke();
  }
  gctx.strokeStyle = "#38e8ff";
  gctx.lineWidth = 2;
  gctx.strokeRect(gx + col * gcw, gy + row * gch, gcw, gch);
  stepOut.textContent = `Frame ${curFrame + 1} of ${f}`;
  stepIn.value = String(curFrame);
}

function tick(ts) {
  if (playing && img.naturalWidth) {
    const fps = Math.max(1, +fpsIn.value || 30);
    if (!lastTs || ts - lastTs >= 1000 / fps) {
      const c = Math.max(1, +colsIn.value || 1);
      const r = Math.max(1, +rowsIn.value || 1);
      const f = Math.max(1, Math.min(c * r, +framesIn.value || 1));
      curFrame = (curFrame + 1) % f;
      lastTs = ts;
      drawFrame();
    }
  }
  requestAnimationFrame(tick);
}

function loadPreset(idx) {
  const s = presets[idx] || presets[0];
  if (!s) return;
  curName = s.name;
  colsIn.value = String(s.cols);
  rowsIn.value = String(s.rows);
  framesIn.value = String(s.frames);
  fpsIn.value = String(s.fps);
  curFrame = 0;
  img = new Image();
  img.onload = () => { updateCode(); drawFrame(); };
  img.src = s.src;
}

presets.forEach((s, i) => {
  const o = document.createElement("option");
  o.value = String(i);
  o.textContent = `${s.name} (${s.cols}x${s.rows}, ${s.frames}f)`;
  presetSel.appendChild(o);
});

presetSel.onchange = () => loadPreset(+presetSel.value);
fileIn.onchange = () => {
  const file = fileIn.files?.[0];
  if (!file) return;
  curName = file.name;
  const rd = new FileReader();
  rd.onload = () => {
    img = new Image();
    img.onload = () => { curFrame = 0; updateCode(); drawFrame(); };
    img.src = rd.result;
  };
  rd.readAsDataURL(file);
};
[colsIn, rowsIn, framesIn, fpsIn, zoomIn, crossIn, bgIn].forEach(el => {
  el.oninput = () => { updateCode(); drawFrame(); };
});
stepIn.oninput = () => { playing = false; playBtn.textContent = "Play"; curFrame = +stepIn.value; drawFrame(); };
playBtn.onclick = () => { playing = !playing; playBtn.textContent = playing ? "Pause" : "Play"; };
copyBtn.onclick = () => { navigator.clipboard?.writeText(codeEl.textContent).catch(() => {}); };

loadPreset(0);
requestAnimationFrame(tick);
})();
