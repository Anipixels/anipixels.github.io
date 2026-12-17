(() => {
const PRESETS = {
  anipixels: { fg: "#f1f2f6", bg: "#1d222b", accent: "#6ee7b7", danger: "#f43f5e", label: "Dark RPG (Anipixels)" },
  oak:       { fg: "#fef3c7", bg: "#3b2314", accent: "#fbbf24", danger: "#ef4444", label: "Oak & Parchment" },
  pastel:    { fg: "#4c0519", bg: "#fff1f2", accent: "#0d9488", danger: "#be123c", label: "Cozy Pastel" },
  cyber:     { fg: "#e0f2fe", bg: "#0f172a", accent: "#38bdf8", danger: "#fb7185", label: "Cyber Neon" },
  trap:      { fg: "#7b849b", bg: "#343c52", accent: "#22c55e", danger: "#ef4444", label: "Low-Contrast Trap (Test)" },
};
const $ = id => document.getElementById(id);
const presetSel = $("uc-preset");
const fgIn = $("uc-fg"), fgHex = $("uc-fg-hex");
const bgIn = $("uc-bg"), bgHex = $("uc-bg-hex");
const accIn = $("uc-accent"), dngIn = $("uc-danger");
const sizeIn = $("uc-size"), sizeOut = $("uc-size-out"), boldIn = $("uc-bold");
const swapBtn = $("uc-swap"), cvdSel = $("uc-cvd"), engSel = $("uc-engine"), copyBtn = $("uc-copy");
const ratioEl = $("uc-ratio"), badgesEl = $("uc-badges"), cvdRatioEl = $("uc-cvd-ratio");
const codeEl = $("uc-code"), statusEl = $("uc-status");
const cv = $("uc-canvas"), ctx = cv.getContext("2d");

function parseHex(h) {
  const m = String(h || "").trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function toHex(r, g, b) {
  return "#" + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}
function lin(c) { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
function srgb(v) { const c = Math.max(0, Math.min(1, v)); return Math.round((c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055) * 255); }
function relLum(rgb) { return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]); }
function contrast(a, b) { const l1 = relLum(a), l2 = relLum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }

function simCvd(rgb, mode) {
  if (mode === "normal") return rgb;
  const r = lin(rgb[0]), g = lin(rgb[1]), b = lin(rgb[2]);
  let sr = r, sg = g, sb = b;
  if (mode === "protan") {
    sr = 0.152286 * r + 1.052583 * g - 0.204868 * b;
    sg = 0.114503 * r + 0.786281 * g + 0.099216 * b;
    sb = -0.003882 * r - 0.048116 * g + 1.051998 * b;
  } else if (mode === "deutan") {
    sr = 0.367322 * r + 0.860646 * g - 0.227968 * b;
    sg = 0.280085 * r + 0.672501 * g + 0.047413 * b;
    sb = -0.011820 * r + 0.042940 * g + 0.968881 * b;
  } else if (mode === "tritan") {
    sr = 1.255528 * r - 0.076749 * g - 0.178779 * b;
    sg = -0.078411 * r + 0.930809 * g + 0.147602 * b;
    sb = 0.004733 * r + 0.691367 * g + 0.303900 * b;
  } else if (mode === "achrom") {
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sr = l; sg = l; sb = l;
  }
  return [srgb(sr), srgb(sg), srgb(sb)];
}

function badge(label, ok) {
  return `<span class="pill" style="margin:0;background:${ok ? "#6ee7b7" : "#fb7185"};color:#0c111d">${label}: ${ok ? "PASS" : "FAIL"}</span>`;
}

function render() {
  const fg = parseHex(fgIn.value) || [241, 242, 246];
  const bg = parseHex(bgIn.value) || [29, 34, 43];
  const acc = parseHex(accIn.value) || [110, 231, 183];
  const dng = parseHex(dngIn.value) || [244, 63, 94];
  const px = +sizeIn.value || 16;
  const bold = boldIn.checked;
  const large = px >= 24 || (bold && px >= 19);
  sizeOut.textContent = px + " px" + (large ? " (Large)" : "");

  const cr = contrast(fg, bg);
  ratioEl.textContent = cr.toFixed(2) + " : 1";
  badgesEl.innerHTML =
    badge("AA Normal (>=4.5)", cr >= 4.5) + " " +
    badge("AA Large (>=3.0)", cr >= 3.0) + " " +
    badge("AAA Normal (>=7.0)", cr >= 7.0) + " " +
    badge("UI Accent (>=3.0)", contrast(acc, bg) >= 3.0);

  const mode = cvdSel.value;
  const sFg = simCvd(fg, mode), sBg = simCvd(bg, mode), sAcc = simCvd(acc, mode), sDng = simCvd(dng, mode);
  const simCr = contrast(sFg, sBg);
  const accVsDng = contrast(sAcc, sDng);
  cvdRatioEl.innerHTML =
    `<strong>Simulated (${cvdSel.options[cvdSel.selectedIndex].text}):</strong> Text contrast <strong>${simCr.toFixed(2)}:1</strong> &nbsp;\u00b7&nbsp; ` +
    `Accent vs Danger separation: <strong>${accVsDng.toFixed(2)}:1</strong> ${accVsDng < 1.8 ? "(warning: pair distinct icons/shapes!)" : "(clear separation)"}`;

  // Draw live HUD mockup under selected CVD mode
  const w = cv.width, h = cv.height;
  ctx.fillStyle = "#0b0f17"; ctx.fillRect(0, 0, w, h);

  // Main simulated HUD panel
  ctx.fillStyle = toHex(...sBg);
  ctx.strokeStyle = toHex(...sAcc);
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(16, 16, w - 32, 136, 12); ctx.fill(); ctx.stroke();

  ctx.fillStyle = toHex(...sFg);
  ctx.font = `${bold ? "bold " : ""}${Math.min(28, px)}px sans-serif`;
  ctx.textBaseline = "middle";
  ctx.fillText("Quest: Cross the Stone Bridge", 34, 46);

  // HP & Danger bars with icon/pattern differentiation
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(34, 72, 240, 20);
  ctx.fillStyle = toHex(...sAcc);
  ctx.fillRect(36, 74, 186, 16);
  ctx.fillStyle = toHex(...sFg);
  ctx.font = "bold 12px monospace";
  ctx.fillText("+ HP 78/100", 42, 82);

  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(34, 102, 240, 20);
  ctx.fillStyle = toHex(...sDng);
  ctx.fillRect(36, 104, 148, 16);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("! POISON DEBUFF", 42, 112);

  // Simulated action button
  ctx.fillStyle = toHex(...sAcc);
  ctx.beginPath(); ctx.roundRect(310, 74, 138, 42, 8); ctx.fill();
  const btnInk = contrast([12, 17, 29], sAcc) >= contrast([248, 250, 252], sAcc) ? "#0c111d" : "#f8fafc";
  ctx.fillStyle = btnInk;
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("Accept Quest", 328, 95);

  // 5-way mini strip at bottom comparing all 5 vision types
  const modes = [
    ["Normal", "normal"], ["Protan", "protan"], ["Deutan", "deutan"], ["Tritan", "tritan"], ["Mono", "achrom"]
  ];
  const cellW = Math.floor((w - 32 - 32) / 5);
  modes.forEach(([lbl, m], i) => {
    const x = 16 + i * (cellW + 8);
    const y = 166;
    const mBg = toHex(...simCvd(bg, m));
    const mFg = toHex(...simCvd(fg, m));
    const mAcc = toHex(...simCvd(acc, m));
    const mDng = toHex(...simCvd(dng, m));
    ctx.fillStyle = mBg; ctx.fillRect(x, y, cellW, 58);
    ctx.strokeStyle = m === mode ? "#ffffff" : "#334155";
    ctx.lineWidth = m === mode ? 2 : 1;
    ctx.strokeRect(x, y, cellW, 58);
    ctx.fillStyle = mFg; ctx.font = "bold 12px sans-serif"; ctx.fillText(lbl, x + 8, y + 16);
    ctx.fillStyle = mAcc; ctx.fillRect(x + 8, y + 32, Math.floor((cellW - 22) / 2), 14);
    ctx.fillStyle = mDng; ctx.fillRect(x + 12 + Math.floor((cellW - 22) / 2), y + 32, Math.floor((cellW - 22) / 2), 14);
  });

  if (engSel.value === "godot") {
    codeEl.textContent =
`# Godot 4 Accessible HUD Palette (Contrast ${cr.toFixed(2)}:1)
var text_col := Color(${JSON.stringify(fgIn.value)})
var panel_bg := Color(${JSON.stringify(bgIn.value)})
var accent_col := Color(${JSON.stringify(accIn.value)})
var danger_col := Color(${JSON.stringify(dngIn.value)})
# Verify AA (${cr >= 4.5 ? "PASS" : "FAIL"}) & apply with ColorblindTheme
ColorblindTheme.apply_accessible_hud(btn, hp_bar, panel_bg, accent_col)`;
  } else if (engSel.value === "css") {
    codeEl.textContent =
`/* Accessible Game UI CSS Variables (Contrast ${cr.toFixed(2)}:1) */
:root {
  --hud-fg: ${fgIn.value};
  --hud-bg: ${bgIn.value};
  --hud-accent: ${accIn.value};
  --hud-danger: ${dngIn.value};
}`;
  } else {
    codeEl.textContent =
`// Unity C# Accessible HUD Palette (Contrast ${cr.toFixed(2)}:1)
ColorUtility.TryParseHtmlString(${JSON.stringify(fgIn.value)}, out Color hudFg);
ColorUtility.TryParseHtmlString(${JSON.stringify(bgIn.value)}, out Color hudBg);
ColorUtility.TryParseHtmlString(${JSON.stringify(accIn.value)}, out Color hudAccent);
ColorUtility.TryParseHtmlString(${JSON.stringify(dngIn.value)}, out Color hudDanger);`;
  }
}

presetSel.onchange = () => {
  const p = PRESETS[presetSel.value] || PRESETS.anipixels;
  fgIn.value = fgHex.value = p.fg;
  bgIn.value = bgHex.value = p.bg;
  accIn.value = p.accent;
  dngIn.value = p.danger;
  render();
};
fgIn.oninput = () => { fgHex.value = fgIn.value; render(); };
bgIn.oninput = () => { bgHex.value = bgIn.value; render(); };
fgHex.oninput = () => { if (parseHex(fgHex.value)) { fgIn.value = "#" + fgHex.value.replace("#", ""); render(); } };
bgHex.oninput = () => { if (parseHex(bgHex.value)) { bgIn.value = "#" + bgHex.value.replace("#", ""); render(); } };
[accIn, dngIn, sizeIn, boldIn, cvdSel, engSel].forEach(el => { el.oninput = render; });
swapBtn.onclick = () => {
  const t = fgIn.value; fgIn.value = fgHex.value = bgIn.value; bgIn.value = bgHex.value = t; render();
};
copyBtn.onclick = () => {
  navigator.clipboard?.writeText(codeEl.textContent).catch(() => {});
  statusEl.textContent = "Copied accessible UI palette snippet";
};

render();
})();
