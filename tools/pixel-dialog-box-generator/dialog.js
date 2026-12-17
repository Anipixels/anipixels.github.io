(() => {
const THEMES = {
  oak: {
    label: "Oak & Brass (Crisp Pixel)",
    box: "../../samples/ui/crisp-pixel/1x/wood/dialog_box.png",
    plate: "../../samples/ui/crisp-pixel/1x/wood/dialog_name_plate.png",
    pframe: "../../samples/ui/crisp-pixel/1x/wood/portrait_frame.png",
    slice: [12, 12, 12, 12],
    bg: "#191c28", boxFill: "#e0b574", borderCol: "#c89b54", textCol: "#2b190d", nameCol: "#fffbeb"
  },
  quest: {
    label: "Carved Wood (Crisp Quest)",
    box: "../../samples/ui/crisp-quest/2x/wood/dialog_box.png",
    plate: "../../samples/ui/crisp-quest/2x/wood/dialog_name_plate.png",
    pframe: "../../samples/ui/crisp-quest/2x/wood/portrait_frame.png",
    slice: [24, 24, 24, 24],
    bg: "#141d26", boxFill: "#2f2219", borderCol: "#b48a5a", textCol: "#f8fafc", nameCol: "#fde68a"
  },
  cute: {
    label: "Strawberry Pastel (Crisp Cute)",
    box: "../../samples/ui/crisp-cute/2x/strawberry/dialog_box.png",
    plate: "../../samples/ui/crisp-cute/2x/strawberry/name_tag.png",
    pframe: "../../samples/ui/crisp-cute/2x/strawberry/slot.png",
    slice: [24, 24, 24, 24],
    bg: "#261d2e", boxFill: "#fff1f2", borderCol: "#fb7185", textCol: "#4c0519", nameCol: "#881337"
  },
  midnight: {
    label: "Midnight Slate (Minimal)",
    box: "", plate: "", pframe: "",
    slice: [8, 8, 8, 8],
    bg: "#0e1525", boxFill: "#162033", borderCol: "#38bdf8", textCol: "#f1f5f9", nameCol: "#7dd3fc"
  }
};
const PORTRAITS = {
  none: "",
  book: "../../samples/ui/crisp-pixel/1x/icons/book.png",
  sword: "../../samples/ui/crisp-pixel/1x/icons/sword.png",
  gem: "../../samples/ui/crisp-pixel/1x/icons/gem_ruby.png",
  heart: "../../samples/ui/crisp-pixel/1x/icons/heart.png",
  coin: "../../samples/ui/crisp-pixel/1x/icons/coin_gold.png"
};
const BLIPS = {
  hero: "../../samples/sounds/crisp-retro-sfx/blip_hero_8bit_01",
  robot: "../../samples/sounds/crisp-retro-sfx/blip_robot_16bit_01",
  tap: "../../samples/sounds/crisp-cozy/tap_wood_01",
  mute: ""
};

const $ = id => document.getElementById(id);
const themeSel = $("pd-theme"), portSel = $("pd-portrait");
const speakerIn = $("pd-speaker"), textIn = $("pd-text");
const speedIn = $("pd-speed"), speedOut = $("pd-speed-out");
const blipSel = $("pd-blip"), pitchIn = $("pd-pitch"), pitchOut = $("pd-pitch-out");
const padIn = $("pd-pad"), padOut = $("pd-pad-out");
const scaleSel = $("pd-scale"), engSel = $("pd-engine");
const playBtn = $("pd-play"), skipBtn = $("pd-skip"), copyBtn = $("pd-copy");
const statusEl = $("pd-status"), codeEl = $("pd-code");
const cv = $("pd-canvas"), ctx = cv.getContext("2d");

let imgs = {};
let ac = null;
let ext = (new Audio().canPlayType('audio/ogg; codecs="vorbis"') ? ".ogg" : ".mp3");
let blipBuf = null;
let charCount = 0;
let typing = true;
let accum = 0;
let pauseLeft = 0;
let voicedN = 0;
let audioUnlocked = false;

function loadImg(src) {
  if (!src) return null;
  if (imgs[src]) return imgs[src];
  const im = new Image();
  im.src = src;
  imgs[src] = im;
  return im;
}

function drawNine(im, sl, dx, dy, dw, dh, fallbackFill, fallbackBorder) {
  if (!im || !im.complete || !im.naturalWidth) {
    ctx.fillStyle = fallbackFill; ctx.fillRect(dx, dy, dw, dh);
    ctx.strokeStyle = fallbackBorder; ctx.lineWidth = 3; ctx.strokeRect(dx + 1.5, dy + 1.5, dw - 3, dh - 3);
    return;
  }
  const sw = im.naturalWidth, sh = im.naturalHeight;
  const [l, t, r, b] = sl;
  const dl = Math.min(l, Math.floor(dw / 2)), dr = Math.min(r, Math.floor(dw / 2));
  const dt = Math.min(t, Math.floor(dh / 2)), db = Math.min(b, Math.floor(dh / 2));
  const mw = Math.max(1, sw - l - r), mh = Math.max(1, sh - t - b);
  const dmw = Math.max(0, dw - dl - dr), dmh = Math.max(0, dh - dt - db);
  ctx.drawImage(im, 0, 0, l, t, dx, dy, dl, dt);
  ctx.drawImage(im, sw - r, 0, r, t, dx + dl + dmw, dy, dr, dt);
  ctx.drawImage(im, 0, sh - b, l, b, dx, dy + dt + dmh, dl, db);
  ctx.drawImage(im, sw - r, sh - b, r, b, dx + dl + dmw, dy + dt + dmh, dr, db);
  if (dmw > 0) {
    ctx.drawImage(im, l, 0, mw, t, dx + dl, dy, dmw, dt);
    ctx.drawImage(im, l, sh - b, mw, b, dx + dl, dy + dt + dmh, dmw, db);
  }
  if (dmh > 0) {
    ctx.drawImage(im, 0, t, l, mh, dx, dy + dt, dl, dmh);
    ctx.drawImage(im, sw - r, t, r, mh, dx + dl + dmw, dy + dt, dr, dmh);
  }
  if (dmw > 0 && dmh > 0) ctx.drawImage(im, l, t, mw, mh, dx + dl, dy + dt, dmw, dmh);
}

async function loadBlip() {
  blipBuf = null;
  const base = BLIPS[blipSel.value];
  if (!base || location.protocol === "file:") return;
  try {
    const resp = await fetch(base + ext);
    if (!resp.ok) return;
    const arr = await resp.arrayBuffer();
    const oac = new OfflineAudioContext(1, 22050, 44100);
    blipBuf = await oac.decodeAudioData(arr);
  } catch {}
}

function playBlip() {
  if (!audioUnlocked || blipSel.value === "mute") return;
  const pitch = (+pitchIn.value || 1) * (0.95 + Math.random() * 0.1);
  if (!ac) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) ac = new Ctx();
  }
  if (!ac) return;
  if (ac.state === "suspended") ac.resume().catch(() => {});
  if (blipBuf) {
    const s = ac.createBufferSource();
    const g = ac.createGain();
    s.buffer = blipBuf;
    s.playbackRate.value = pitch;
    g.gain.value = 0.28;
    s.connect(g); g.connect(ac.destination);
    s.start();
  } else {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = blipSel.value === "robot" ? "sawtooth" : "square";
    osc.frequency.value = 440 * pitch;
    g.gain.setValueAtTime(0.06, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.04);
    osc.connect(g); g.connect(ac.destination);
    osc.start(); osc.stop(ac.currentTime + 0.045);
  }
}

function updateCode() {
  speedOut.textContent = speedIn.value + " ch/s";
  pitchOut.textContent = (+pitchIn.value).toFixed(2) + "x";
  padOut.textContent = padIn.value + " px";
  const th = THEMES[themeSel.value] || THEMES.oak;
  const eng = engSel.value;
  const spk = speakerIn.value.trim() || "Elder";
  const txt = textIn.value.trim() || "Hello adventurer!";
  const pad = +padIn.value;

  if (eng === "godot") {
    codeEl.textContent =
`# Godot 4 PixelDialogueBox (${th.label})
box.chars_per_second = ${speedIn.value}.0
box.body_label.position = Vector2(${portSel.value === "none" ? pad : pad + 44}, ${pad})
# Speaker plate + portrait
box.say(${JSON.stringify(spk)}, ${JSON.stringify(txt)}, portrait_tex)`;
  } else if (eng === "css") {
    codeEl.textContent =
`/* CSS Pixel Dialog Box (${th.label}) */
.pixel-dialog {
  image-rendering: pixelated;
  padding: ${pad}px;
  background: ${th.boxFill};
  color: ${th.textCol};
  border: 12px solid transparent;
  border-image: url("dialog_box.png") 12 fill stretch;
}`;
  } else {
    codeEl.textContent =
`# Ren'Py 8 Dialogue Box (${th.label})
define gui.textbox_height = 190
define gui.dialogue_xpos = ${portSel.value === "none" ? pad * 4 : 260}
define gui.text_cps = ${speedIn.value}
${spk.toLowerCase().replace(/[^a-z0-9]+/g, "_") || "char"} = Character(${JSON.stringify(spk)}, what_color=${JSON.stringify(th.textCol)})`;
  }
}

function wrapLines(text, maxW) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; }
    else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

function restartTypewriter() {
  charCount = 0;
  typing = true;
  accum = 0;
  pauseLeft = 0;
  voicedN = 0;
  statusEl.textContent = `Typing "${speakerIn.value}" at ${speedIn.value} chars/sec`;
  updateCode();
}

let lastT = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const full = textIn.value || "";

  if (typing) {
    if (pauseLeft > 0) pauseLeft = Math.max(0, pauseLeft - dt);
    else {
      accum += dt * (+speedIn.value || 36);
      while (accum >= 1 && charCount < full.length) {
        accum -= 1;
        const ch = full[charCount];
        charCount++;
        if (!" \t\n.,!?;:'\"()-".includes(ch)) {
          voicedN++;
          if ((voicedN - 1) % 2 === 0) playBlip();
        }
        if (".!?".includes(ch)) { pauseLeft = 0.16; break; }
        if (ch === ",") { pauseLeft = 0.08; break; }
      }
      if (charCount >= full.length) typing = false;
    }
  }

  // Render scene
  const th = THEMES[themeSel.value] || THEMES.oak;
  const cw = cv.width, ch = cv.height;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = th.bg;
  ctx.fillRect(0, 0, cw, ch);

  // Subtle decorative stars in upper scene
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  for (let i = 0; i < 16; i++) ctx.fillRect((i * 73 + 25) % cw, (i * 37 + 18) % 140, 3, 3);

  const boxX = 24, boxY = 176, boxW = cw - 48, boxH = 122;
  const boxIm = loadImg(th.box), plateIm = loadImg(th.plate), pfIm = loadImg(th.pframe);
  drawNine(boxIm, th.slice, boxX, boxY, boxW, boxH, th.boxFill, th.borderCol);

  const pad = (+padIn.value || 10) * 2;
  const hasPort = portSel.value !== "none";
  if (hasPort) {
    const pSize = 72;
    drawNine(pfIm, [8, 8, 8, 8], boxX + pad, boxY + Math.round((boxH - pSize) / 2), pSize, pSize, "#1e293b", th.borderCol);
    const pim = loadImg(PORTRAITS[portSel.value]);
    if (pim && pim.complete && pim.naturalWidth) {
      ctx.drawImage(pim, boxX + pad + 12, boxY + Math.round((boxH - pSize) / 2) + 12, 48, 48);
    }
  }

  // Name plate
  const spk = speakerIn.value.trim() || "Elder";
  ctx.font = "bold 16px monospace";
  const plateW = Math.max(96, Math.ceil(ctx.measureText(spk).width) + 32);
  drawNine(plateIm, [8, 0, 8, 0], boxX + 18, boxY - 22, plateW, 34, th.boxFill, th.borderCol);
  ctx.fillStyle = th.nameCol;
  ctx.textBaseline = "middle";
  ctx.fillText(spk, boxX + 34, boxY - 5);

  // Body typewriter text
  const textX = boxX + pad + (hasPort ? 88 : 0);
  const textW = boxW - pad * 2 - (hasPort ? 88 : 0);
  const sc = +scaleSel.value || 2;
  const pxFont = Math.max(14, Math.min(24, 10 + sc * 3));
  ctx.font = `bold ${pxFont}px monospace`;
  ctx.textBaseline = "top";
  ctx.fillStyle = th.textCol;
  const shown = full.slice(0, charCount);
  const lines = wrapLines(shown, textW).slice(0, 3);
  lines.forEach((ln, idx) => ctx.fillText(ln, textX, boxY + pad + idx * (pxFont + 6)));

  // Blinking continue caret when done
  if (!typing && Math.floor(now / 380) % 2 === 0) {
    ctx.fillStyle = th.borderCol;
    ctx.fillRect(boxX + boxW - 28, boxY + boxH - 26, 12, 8);
  }
  requestAnimationFrame(tick);
}

playBtn.onclick = () => { audioUnlocked = true; restartTypewriter(); };
skipBtn.onclick = () => { charCount = (textIn.value || "").length; typing = false; statusEl.textContent = "Full line displayed"; };
blipSel.onchange = () => { audioUnlocked = true; loadBlip(); updateCode(); };
[themeSel, portSel, speakerIn, textIn, speedIn, pitchIn, padIn, scaleSel, engSel].forEach(el => {
  el.oninput = () => {
    if (el === textIn || el === speedIn) restartTypewriter();
    else updateCode();
  };
});
copyBtn.onclick = () => {
  navigator.clipboard?.writeText(codeEl.textContent).catch(() => {});
  statusEl.textContent = "Copied pixel dialogue snippet";
};

loadBlip();
updateCode();
charCount = Math.min(18, (textIn.value || "").length);
requestAnimationFrame(tick);
})();
