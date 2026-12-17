(() => {
const PRESETS = {
  light: { hitstop: 40, trauma: 0.30, decay: 3.0, squash: 18, flash: 55, knock: 160, color: "white", label: "Light Slash" },
  crit:  { hitstop: 75, trauma: 0.65, decay: 2.2, squash: 32, flash: 90, knock: 320, color: "gold",  label: "Heavy Crit" },
  parry: { hitstop: 120, trauma: 0.85, decay: 1.8, squash: 38, flash: 120, knock: 400, color: "cyan", label: "Boss Parry" },
  slam:  { hitstop: 95, trauma: 0.90, decay: 2.0, squash: 42, flash: 100, knock: 260, color: "crimson", label: "Pixel Slam" },
};
const FLASH_COLORS = {
  white: "#ffffff",
  gold: "#fde047",
  cyan: "#38bdf8",
  crimson: "#fb7185",
};
const $ = id => document.getElementById(id);
const presetSel = $("jh-preset");
const hitstopIn = $("jh-hitstop"), hitstopOut = $("jh-hitstop-out");
const traumaIn = $("jh-trauma"), traumaOut = $("jh-trauma-out");
const decayIn = $("jh-decay"), decayOut = $("jh-decay-out");
const squashIn = $("jh-squash"), squashOut = $("jh-squash-out");
const flashIn = $("jh-flash"), flashOut = $("jh-flash-out");
const knockIn = $("jh-knock"), knockOut = $("jh-knock-out");
const colorSel = $("jh-color");
const triggerBtn = $("jh-trigger");
const autoIn = $("jh-auto");
const resetBtn = $("jh-reset");
const engSel = $("jh-engine");
const copyBtn = $("jh-copy");
const codeEl = $("jh-code");
const statsEl = $("jh-stats");
const statusEl = $("jh-status");
const cv = $("jh-canvas");
const ctx = cv.getContext("2d");

let state = {
  trauma: 0,
  hitstopLeft: 0,
  flashLeft: 0,
  dummyX: 430,
  dummyVx: 0,
  scaleX: 1,
  scaleY: 1,
  heroLunge: 0,
  slashArc: 0,
  hp: 100,
  hitCount: 0,
  lastDmg: 24,
  sparks: [],
  floats: [],
  autoTimer: 0,
};

function cfg() {
  return {
    hitstopMs: +hitstopIn.value,
    traumaAdd: +traumaIn.value,
    decay: +decayIn.value,
    squashPct: +squashIn.value,
    flashMs: +flashIn.value,
    knock: +knockIn.value,
    colorKey: colorSel.value,
  };
}

function syncOutputs() {
  const c = cfg();
  hitstopOut.textContent = c.hitstopMs + " ms";
  traumaOut.textContent = c.traumaAdd.toFixed(2);
  decayOut.textContent = c.decay.toFixed(1) + "/s";
  squashOut.textContent = c.squashPct + "%";
  flashOut.textContent = c.flashMs + " ms";
  knockOut.textContent = c.knock + " px/s";

  const frames60 = Math.round(c.hitstopMs / 16.667);
  const peakOff = (c.traumaAdd * c.traumaAdd * 22).toFixed(1);
  const sx = (1 + c.squashPct / 100).toFixed(2);
  const sy = Math.max(0.45, 1 - (c.squashPct / 100) * 0.75).toFixed(2);
  statsEl.innerHTML =
    `<strong>Hitstop:</strong> ${c.hitstopMs} ms (~${frames60} frames @60Hz) &nbsp;&middot;&nbsp; ` +
    `<strong>Peak shake:</strong> ${peakOff} px &nbsp;&middot;&nbsp; ` +
    `<strong>Impact squash:</strong> ${sx}x / ${sy}y &nbsp;&middot;&nbsp; ` +
    `<strong>Hits landed:</strong> ${state.hitCount}`;

  if (engSel.value === "godot") {
    codeEl.textContent =
`# Godot 4 2D Juice Impact (${PRESETS[presetSel.value]?.label || "Custom"})
hitstop.trigger(${(c.hitstopMs / 1000).toFixed(3)}, 0.04)
camera.trauma_decay = ${c.decay.toFixed(1)}
camera.add_trauma(${c.traumaAdd.toFixed(2)})
target.apply_hit(
\tglobal_position,
\t${c.knock.toFixed(1)},
\tVector2(${sx}, ${sy}),
\t${(c.flashMs / 1000).toFixed(3)}
)`;
  } else {
    codeEl.textContent =
`// Unity C# 2D Juice Impact (${PRESETS[presetSel.value]?.label || "Custom"})
CrispHitStop.Trigger(${(c.hitstopMs / 1000).toFixed(3)}f);
traumaCamera.AddTrauma(${c.traumaAdd.toFixed(2)}f, decay: ${c.decay.toFixed(1)}f);
target.ApplyKnockback(dir * ${c.knock.toFixed(1)}f);
target.PulseSquash(new Vector2(${sx}f, ${sy}f), flashSec: ${(c.flashMs / 1000).toFixed(3)}f);`;
  }
}

function triggerHit() {
  const c = cfg();
  state.hitCount++;
  state.hitstopLeft = c.hitstopMs / 1000;
  state.trauma = Math.min(1.0, state.trauma + c.traumaAdd);
  state.flashLeft = c.flashMs / 1000;
  state.dummyVx = c.knock;
  const s = c.squashPct / 100;
  state.scaleX = 1 + s;
  state.scaleY = Math.max(0.45, 1 - s * 0.75);
  state.heroLunge = 34;
  state.slashArc = 1.0;
  const dmg = Math.max(8, Math.round(12 + c.traumaAdd * 45 + c.knock * 0.05));
  state.lastDmg = dmg;
  state.hp = state.hp - dmg <= 0 ? 100 : state.hp - dmg;
  const col = FLASH_COLORS[c.colorKey] || "#ffffff";
  for (let i = 0; i < 14; i++) {
    const a = -0.9 + Math.random() * 1.8;
    const sp = 110 + Math.random() * 240;
    state.sparks.push({
      x: state.dummyX - 10,
      y: 190 + (Math.random() - 0.5) * 32,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 40,
      life: 0.25 + Math.random() * 0.2,
      maxLife: 0.45,
      col,
      r: 2.5 + Math.random() * 3,
    });
  }
  state.floats.push({ x: state.dummyX, y: 132, vy: -52, text: "-" + dmg + (c.traumaAdd >= 0.55 ? " CRIT!" : ""), life: 0.75, col });
  statusEl.textContent = `Hit #${state.hitCount}: ${c.hitstopMs}ms hitstop, trauma ${state.trauma.toFixed(2)}, -${dmg} dmg`;
  syncOutputs();
}

let lastT = performance.now();
function step(now) {
  const rawDt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const c = cfg();

  if (autoIn.checked) {
    state.autoTimer += rawDt;
    if (state.autoTimer >= 1.65) {
      state.autoTimer = 0;
      triggerHit();
    }
  }

  // Camera trauma decays in real time so shake feels tactile during hitstop
  state.trauma = Math.max(0, state.trauma - c.decay * rawDt);
  if (state.hitstopLeft > 0) {
    state.hitstopLeft = Math.max(0, state.hitstopLeft - rawDt);
  } else {
    state.dummyX += state.dummyVx * rawDt;
    state.dummyVx *= Math.exp(-10.5 * rawDt);
    state.dummyX += (430 - state.dummyX) * Math.min(1, 5.5 * rawDt);
    state.scaleX += (1 - state.scaleX) * Math.min(1, 15 * rawDt);
    state.scaleY += (1 - state.scaleY) * Math.min(1, 15 * rawDt);
    state.heroLunge += (0 - state.heroLunge) * Math.min(1, 12 * rawDt);
    state.slashArc = Math.max(0, state.slashArc - rawDt * 4.5);
    if (state.flashLeft > 0) state.flashLeft = Math.max(0, state.flashLeft - rawDt);
    state.sparks.forEach(p => {
      p.x += p.vx * rawDt;
      p.y += p.vy * rawDt;
      p.vy += 420 * rawDt;
      p.life -= rawDt;
    });
    state.sparks = state.sparks.filter(p => p.life > 0);
    state.floats.forEach(f => { f.y += f.vy * rawDt; f.life -= rawDt; });
    state.floats = state.floats.filter(f => f.life > 0);
  }

  draw(now / 1000);
  requestAnimationFrame(step);
}

function draw(t) {
  const w = cv.width, h = cv.height;
  ctx.fillStyle = "#0e131f";
  ctx.fillRect(0, 0, w, h);

  const shake = state.trauma * state.trauma;
  const ox = (Math.random() * 2 - 1) * 22 * shake;
  const oy = (Math.random() * 2 - 1) * 14 * shake;
  const rot = (Math.random() * 2 - 1) * 0.03 * shake;

  ctx.save();
  ctx.translate(w / 2 + ox, h / 2 + oy);
  ctx.rotate(rot);
  ctx.translate(-w / 2, -h / 2);

  // Arena floor & subtle grid
  ctx.fillStyle = "#161d2e";
  ctx.fillRect(0, 232, w, h - 232);
  ctx.strokeStyle = "#24304a";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 232); ctx.lineTo(w, 232);
  for (let gx = 40; gx < w; gx += 60) { ctx.moveTo(gx, 232); ctx.lineTo(gx - 24, h); }
  ctx.stroke();

  // Striker hero
  const hx = 220 + state.heroLunge;
  const hy = 232;
  const bob = Math.sin(t * 4) * 2;
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath(); ctx.ellipse(hx, hy + 4, 24, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(hx - 16, hy - 54 + bob, 32, 42);
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(hx - 11, hy - 74 + bob, 22, 20);
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(hx + 2, hy - 68 + bob, 6, 5);
  // Sword + slash arc
  ctx.fillStyle = "#cbd5e1";
  ctx.save();
  ctx.translate(hx + 16, hy - 36 + bob);
  ctx.rotate(state.slashArc > 0 ? 0.85 : -0.35);
  ctx.fillRect(0, -34, 6, 36);
  ctx.restore();
  if (state.slashArc > 0) {
    ctx.strokeStyle = `rgba(110, 231, 183, ${state.slashArc})`;
    ctx.lineWidth = 7 * state.slashArc;
    ctx.beginPath();
    ctx.arc(hx + 45, hy - 34, 68, -0.9, 0.7);
    ctx.stroke();
  }

  // Target dummy with squash-and-stretch + hit-flash
  const dx = state.dummyX;
  const dy = 232;
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath(); ctx.ellipse(dx, dy + 4, 26 * state.scaleX, 6, 0, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.translate(dx, dy);
  ctx.scale(state.scaleX, state.scaleY);
  const flashOn = state.flashLeft > 0;
  const fcol = FLASH_COLORS[colorSel.value] || "#ffffff";
  ctx.fillStyle = flashOn ? fcol : "#f43f5e";
  ctx.beginPath();
  ctx.roundRect(-22, -58, 44, 58, 12);
  ctx.fill();
  if (!flashOn) {
    ctx.fillStyle = "#881337";
    ctx.fillRect(-10, -40, 6, 8);
    ctx.fillRect(5, -40, 6, 8);
  }
  ctx.restore();

  // HP bar above dummy
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(dx - 32, dy - 84, 64, 8);
  ctx.fillStyle = "#6ee7b7";
  ctx.fillRect(dx - 31, dy - 83, Math.round(62 * (state.hp / 100)), 6);

  // Sparks & floating damage numbers
  state.sparks.forEach(p => {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.col;
    ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r);
  });
  ctx.globalAlpha = 1;
  ctx.font = "900 18px sans-serif";
  ctx.textAlign = "center";
  state.floats.forEach(f => {
    ctx.globalAlpha = Math.min(1, f.life * 2);
    ctx.fillStyle = "#090d16";
    ctx.fillText(f.text, f.x + 2, f.y + 2);
    ctx.fillStyle = f.col;
    ctx.fillText(f.text, f.x, f.y);
  });
  ctx.globalAlpha = 1;
  ctx.restore();

  if (state.hitstopLeft > 0) {
    ctx.fillStyle = "rgba(251, 191, 36, 0.92)";
    ctx.fillRect(14, 14, 96, 24);
    ctx.fillStyle = "#0c111d";
    ctx.font = "800 12px monospace";
    ctx.textAlign = "left";
    ctx.fillText("HITSTOP FREEZE", 22, 30);
  }
}

function applyPreset(key) {
  const p = PRESETS[key] || PRESETS.crit;
  hitstopIn.value = String(p.hitstop);
  traumaIn.value = String(p.trauma);
  decayIn.value = String(p.decay);
  squashIn.value = String(p.squash);
  flashIn.value = String(p.flash);
  knockIn.value = String(p.knock);
  colorSel.value = p.color;
  syncOutputs();
}

presetSel.onchange = () => { applyPreset(presetSel.value); triggerHit(); };
[hitstopIn, traumaIn, decayIn, squashIn, flashIn, knockIn, colorSel, engSel].forEach(el => {
  el.oninput = syncOutputs;
});
triggerBtn.onclick = triggerHit;
cv.onclick = triggerHit;
resetBtn.onclick = () => { presetSel.value = "crit"; applyPreset("crit"); state.hp = 100; state.hitCount = 0; triggerHit(); };
copyBtn.onclick = () => {
  navigator.clipboard?.writeText(codeEl.textContent).catch(() => {});
  statusEl.textContent = "Copied 2D juice snippet to clipboard";
};

applyPreset("crit");
triggerHit();
requestAnimationFrame(step);
})();
