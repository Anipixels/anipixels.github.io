(() => {
const PRESETS = {
  jrpg:      { curve: "softcap",     base: 100, exp: 1.65, rate: 1.18, cap: 30, factor: 0.45, max: 60, hp0: 100, hpStep: 18, atk0: 12, atkStep: 3.5 },
  arpg:      { curve: "polynomial",  base: 80,  exp: 1.50, rate: 1.15, cap: 40, factor: 0.50, max: 60, hp0: 120, hpStep: 22, atk0: 16, atkStep: 4.0 },
  mmo:       { curve: "exponential", base: 120, exp: 1.85, rate: 1.14, cap: 35, factor: 0.40, max: 50, hp0: 140, hpStep: 24, atk0: 14, atkStep: 3.0 },
  roguelite: { curve: "linear",      base: 50,  exp: 1.30, rate: 1.10, cap: 20, factor: 0.60, max: 30, hp0: 80,  hpStep: 12, atk0: 10, atkStep: 2.5 },
};

const $ = id => document.getElementById(id);
const presetSel = $("xp-preset"), curveSel = $("xp-curve");
const baseIn = $("xp-base"), expIn = $("xp-exp"), expOut = $("xp-exp-out");
const rateIn = $("xp-rate"), maxIn = $("xp-max"), capIn = $("xp-cap");
const factorIn = $("xp-cap-factor"), factorOut = $("xp-cap-factor-out");
const hp0In = $("xp-hp0"), hpStepIn = $("xp-hpStep"), atk0In = $("xp-atk0"), atkStepIn = $("xp-atkStep");
const summaryEl = $("xp-summary"), tbodyEl = $("xp-tbody"), chartCv = $("xp-chart"), cctx = chartCv.getContext("2d");
const engSel = $("xp-engine"), copyBtn = $("xp-copy"), codeEl = $("xp-code"), statusEl = $("xp-status");

function xpForLevel(lvl, cfg) {
  if (lvl < 1 || lvl >= cfg.max) return 0;
  let raw = cfg.base;
  if (cfg.curve === "linear") raw = cfg.base * lvl;
  else if (cfg.curve === "polynomial") raw = cfg.base * Math.pow(lvl, cfg.exp);
  else if (cfg.curve === "exponential") raw = cfg.base * Math.pow(cfg.rate, lvl - 1);
  else {
    if (lvl <= cfg.cap) raw = cfg.base * Math.pow(lvl, cfg.exp);
    else {
      const capXp = cfg.base * Math.pow(cfg.cap, cfg.exp);
      const slope = cfg.base * cfg.exp * Math.pow(cfg.cap, cfg.exp - 1);
      raw = capXp + slope * (lvl - cfg.cap) * cfg.factor;
    }
  }
  return Math.max(1, Math.round(raw));
}

function statAtLevel(baseStat, perLevel, lvl, softCap, postMult) {
  const gains = Math.min(lvl, softCap) - 1 + (lvl > softCap ? (lvl - softCap) * postMult : 0);
  return Math.max(1, Math.round(baseStat + perLevel * gains));
}

function update() {
  const cfg = {
    curve: curveSel.value,
    base: Math.max(10, +baseIn.value || 100),
    exp: Math.max(1.05, +expIn.value || 1.65),
    rate: Math.max(1.02, +rateIn.value || 1.18),
    cap: Math.max(2, parseInt(capIn.value, 10) || 30),
    factor: Math.max(0.05, +factorIn.value || 0.45),
    max: Math.max(5, Math.min(120, parseInt(maxIn.value, 10) || 60)),
    hp0: Math.max(1, +hp0In.value || 100),
    hpStep: Math.max(0, +hpStepIn.value || 18),
    atk0: Math.max(1, +atk0In.value || 12),
    atkStep: Math.max(0, +atkStepIn.value || 3.5),
  };
  expOut.textContent = cfg.exp.toFixed(2);
  factorOut.textContent = Math.round(cfg.factor * 100) + "%";

  const nextArr = [], totalArr = [];
  let running = 0;
  for (let l = 1; l <= cfg.max; l++) {
    totalArr.push(running);
    const nx = xpForLevel(l, cfg);
    nextArr.push(nx);
    running += nx;
  }

  const maxNext = Math.max(1, ...nextArr);
  const maxTot = Math.max(1, totalArr[totalArr.length - 1]);
  const statCap = Math.min(cfg.max, Math.max(10, Math.round(cfg.max * 0.67)));

  summaryEl.innerHTML =
    `<strong>L1 &rarr; L2:</strong> ${nextArr[0].toLocaleString()} XP &nbsp;\u00b7&nbsp; ` +
    `<strong>L${Math.min(30, cfg.max)} Next:</strong> ${nextArr[Math.min(29, cfg.max - 1)].toLocaleString()} XP &nbsp;\u00b7&nbsp; ` +
    `<strong>Total to L${cfg.max}:</strong> ${maxTot.toLocaleString()} XP &nbsp;\u00b7&nbsp; ` +
    `<strong>L${cfg.max} HP / ATK:</strong> ${statAtLevel(cfg.hp0, cfg.hpStep, cfg.max, statCap, 0.4)} / ${statAtLevel(cfg.atk0, cfg.atkStep, cfg.max, statCap, 0.4)}`;

  const marks = [...new Set([1, 5, 10, 15, 20, 30, 40, 50, 60, 80, 99, cfg.max].filter(m => m <= cfg.max))].sort((a, b) => a - b);
  tbodyEl.innerHTML = "";
  marks.forEach(m => {
    const tr = document.createElement("tr");
    tr.style.borderBottom = "1px solid var(--line)";
    const nx = nextArr[m - 1];
    const hp = statAtLevel(cfg.hp0, cfg.hpStep, m, statCap, 0.4);
    const atk = statAtLevel(cfg.atk0, cfg.atkStep, m, statCap, 0.4);
    tr.innerHTML =
      `<td style="padding:8px 10px"><strong>Lv ${m}</strong>${m === cfg.cap ? " (Cap)" : ""}</td>` +
      `<td style="padding:8px 10px">${nx ? nx.toLocaleString() : "MAX"}</td>` +
      `<td style="padding:8px 10px">${totalArr[m - 1].toLocaleString()}</td>` +
      `<td style="padding:8px 10px;color:#6ee7b7">${hp.toLocaleString()}</td>` +
      `<td style="padding:8px 10px;color:#fbbf24">${atk.toLocaleString()}</td>` +
      `<td style="padding:8px 10px">${nx ? (nx / nextArr[0]).toFixed(1) + "x" : "-"}</td>`;
    tbodyEl.appendChild(tr);
  });

  const w = chartCv.width, h = chartCv.height;
  cctx.fillStyle = "#0e1525"; cctx.fillRect(0, 0, w, h);
  const padL = 52, padR = 16, padT = 18, padB = 30;
  const gw = w - padL - padR, gh = h - padT - padB;

  cctx.strokeStyle = "#1e293b"; cctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padT + (gh * i) / 4;
    cctx.beginPath(); cctx.moveTo(padL, y); cctx.lineTo(w - padR, y); cctx.stroke();
    const val = Math.round(maxNext * (1 - i / 4));
    cctx.fillStyle = "#94a3b8"; cctx.font = "11px monospace";
    cctx.fillText(val >= 1000 ? (val / 1000).toFixed(1) + "k" : String(val), 6, y + 4);
  }

  if (cfg.curve === "softcap" && cfg.cap < cfg.max) {
    const cx = padL + ((cfg.cap - 1) / Math.max(1, cfg.max - 1)) * gw;
    cctx.strokeStyle = "rgba(251, 191, 36, 0.55)"; cctx.setLineDash([4, 4]);
    cctx.beginPath(); cctx.moveTo(cx, padT); cctx.lineTo(cx, padT + gh); cctx.stroke();
    cctx.setLineDash([]);
    cctx.fillStyle = "#fbbf24"; cctx.fillText("Soft Cap L" + cfg.cap, Math.min(w - 94, cx + 4), padT + 12);
  }

  cctx.strokeStyle = "#38bdf8"; cctx.lineWidth = 2;
  cctx.beginPath();
  for (let i = 0; i < cfg.max; i++) {
    const x = padL + (i / Math.max(1, cfg.max - 1)) * gw;
    const y = padT + (1 - totalArr[i] / maxTot) * gh;
    if (i === 0) cctx.moveTo(x, y); else cctx.lineTo(x, y);
  }
  cctx.stroke();

  cctx.strokeStyle = "#6ee7b7"; cctx.lineWidth = 2.5;
  cctx.beginPath();
  for (let i = 0; i < cfg.max - 1; i++) {
    const x = padL + (i / Math.max(1, cfg.max - 2)) * gw;
    const y = padT + (1 - nextArr[i] / maxNext) * gh;
    if (i === 0) cctx.moveTo(x, y); else cctx.lineTo(x, y);
  }
  cctx.stroke();

  cctx.fillStyle = "#cbd5e1"; cctx.font = "11px monospace";
  cctx.fillText(`Lv 1..${cfg.max}  (Green: Next-Level XP, Blue: Cumulative Total XP)`, padL, h - 8);

  const enumMap = { linear: "LINEAR", polynomial: "POLYNOMIAL", exponential: "EXPONENTIAL", softcap: "SOFT_CAP" };
  if (engSel.value === "godot") {
    codeEl.textContent =
`# Godot 4 XpCurveConfig (${cfg.curve}, max level ${cfg.max})
var cfg := XpCurveConfig.new()
cfg.curve_type = XpCurveConfig.CurveType.${enumMap[cfg.curve]}
cfg.base_xp = ${cfg.base.toFixed(1)}
cfg.exponent = ${cfg.exp.toFixed(2)}
cfg.growth_rate = ${cfg.rate.toFixed(2)}
cfg.soft_cap_level = ${cfg.cap}
cfg.soft_cap_factor = ${cfg.factor.toFixed(2)}
cfg.max_level = ${cfg.max}
var prog := RpgProgression.new(cfg)
prog.base_hp = ${cfg.hp0.toFixed(1)}; prog.hp_per_level = ${cfg.hpStep.toFixed(1)}
prog.base_atk = ${cfg.atk0.toFixed(1)}; prog.atk_per_level = ${cfg.atkStep.toFixed(1)}`;
  } else {
    codeEl.textContent =
`// Unity C# RPG XP & Stat Scaling (${cfg.curve}, max level ${cfg.max})
public static int XpForLevel(int level) {
    if (level < 1 || level >= ${cfg.max}) return 0;
    double raw = ${cfg.curve === "linear"
      ? `${cfg.base} * level`
      : cfg.curve === "exponential"
      ? `${cfg.base} * Math.Pow(${cfg.rate.toFixed(2)}, level - 1)`
      : cfg.curve === "polynomial"
      ? `${cfg.base} * Math.Pow(level, ${cfg.exp.toFixed(2)})`
      : `(level <= ${cfg.cap}) ? ${cfg.base} * Math.Pow(level, ${cfg.exp.toFixed(2)}) : (${cfg.base} * Math.Pow(${cfg.cap}, ${cfg.exp.toFixed(2)}) + (${cfg.base} * ${cfg.exp.toFixed(2)} * Math.Pow(${cfg.cap}, ${(cfg.exp - 1).toFixed(2)})) * (level - ${cfg.cap}) * ${cfg.factor.toFixed(2)})`};
    return Math.Max(1, (int)Math.Round(raw));
}`;
  }
}

presetSel.onchange = () => {
  const p = PRESETS[presetSel.value] || PRESETS.jrpg;
  curveSel.value = p.curve; baseIn.value = p.base; expIn.value = p.exp;
  rateIn.value = p.rate; capIn.value = p.cap; factorIn.value = p.factor;
  maxIn.value = p.max; hp0In.value = p.hp0; hpStepIn.value = p.hpStep;
  atk0In.value = p.atk0; atkStepIn.value = p.atkStep;
  update();
};
[curveSel, baseIn, expIn, rateIn, maxIn, capIn, factorIn, hp0In, hpStepIn, atk0In, atkStepIn, engSel].forEach(el => {
  el.oninput = update;
});
copyBtn.onclick = () => {
  navigator.clipboard?.writeText(codeEl.textContent).catch(() => {});
  statusEl.textContent = "Copied RPG XP & stat curve code";
};

update();
})();
