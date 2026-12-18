(() => {
const PRESETS = {
  cobalt:   { name: "Knight Cobalt",    base: "#3b82f6", steps: 5, shue: -24, hhue: 18, sat: 0.18 },
  forest:   { name: "Enchanted Forest", base: "#22c55e", steps: 5, shue: 26,  hhue: -18, sat: 0.16 },
  ember:    { name: "Dungeon Ember",    base: "#ef4444", steps: 6, shue: -28, hhue: 24, sat: 0.20 },
  berry:    { name: "Cozy Strawberry",  base: "#f472b6", steps: 5, shue: -22, hhue: 14, sat: 0.14 },
  obsidian: { name: "Retro Slate",      base: "#64748b", steps: 5, shue: -16, hhue: 12, sat: 0.12 },
};

const $ = id => document.getElementById(id);
const presetSel = $("gp-preset"), baseIn = $("gp-base"), baseHex = $("gp-base-hex");
const stepsIn = $("gp-steps"), stepsOut = $("gp-steps-out");
const shueIn = $("gp-shue"), shueOut = $("gp-shue-out");
const hhueIn = $("gp-hhue"), hhueOut = $("gp-hhue-out");
const satIn = $("gp-sat"), satOut = $("gp-sat-out");
const spriteSel = $("gp-sprite"), swatchesEl = $("gp-swatches");
const cv = $("gp-canvas"), ctx = cv.getContext("2d");
const dlHexBtn = $("gp-dl-hex"), dlGplBtn = $("gp-dl-gpl");
const engSel = $("gp-engine"), copyBtn = $("gp-copy"), codeEl = $("gp-code"), statusEl = $("gp-status");

let curSprite = new Image();
let currentRamp = [];

function parseHex(h) {
  const m = String(h || "").trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [h, mx ? d / mx : 0, mx];
}
function hsvToRgb(h, s, v) {
  h = ((h % 360) + 360) % 360;
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
function toHex(rgb) {
  return "#" + rgb.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
}

function buildRamp() {
  const rgb = parseHex(baseIn.value) || [59, 130, 246];
  const [bh, bs, bv] = rgbToHsv(...rgb);
  const steps = Math.max(3, parseInt(stepsIn.value, 10) || 5);
  const shue = +shueIn.value || 0;
  const hhue = +hhueIn.value || 0;
  const satBoost = +satIn.value || 0;
  const mid = (steps - 1) * 0.5;
  const ramp = [], linear = [];

  for (let i = 0; i < steps; i++) {
    const t = (i - mid) / Math.max(1, mid);
    const h = bh + (t < 0 ? shue * (-t) : hhue * t);
    const s = Math.max(0.05, Math.min(1.0, bs + (t < 0 ? satBoost * (-t) : -0.22 * t)));
    const v = Math.max(0.08, Math.min(0.98, bv + (t > 0 ? 0.42 * t : 0.46 * t)));
    const c = hsvToRgb(h, s, v);
    ramp.push({ rgb: c, hex: toHex(c) });
    const lv = Math.max(0.08, Math.min(0.98, bv + 0.44 * t));
    const lc = hsvToRgb(bh, bs, lv);
    linear.push({ rgb: lc, hex: toHex(lc) });
  }
  return { ramp, linear };
}

function toGplText(ramp) {
  const lines = ["GIMP Palette", "Name: Anipixels Hue Ramp", `Columns: ${ramp.length}`, "#"];
  ramp.forEach((c, i) => {
    lines.push(`${String(c.rgb[0]).padStart(3)} ${String(c.rgb[1]).padStart(3)} ${String(c.rgb[2]).padStart(3)}\tRamp ${String(i + 1).padStart(2, "0")}`);
  });
  return lines.join("\n") + "\n";
}

function render() {
  const steps = Math.max(3, parseInt(stepsIn.value, 10) || 5);
  stepsOut.textContent = steps + " stops";
  shueOut.textContent = (+shueIn.value > 0 ? "+" : "") + shueIn.value + "\u00b0";
  hhueOut.textContent = (+hhueIn.value > 0 ? "+" : "") + hhueIn.value + "\u00b0";
  satOut.textContent = "+" + Math.round(+satIn.value * 100) + "%";

  const { ramp, linear } = buildRamp();
  currentRamp = ramp;

  swatchesEl.innerHTML = "";
  ramp.forEach((c, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-ghost";
    b.style.cssText = "padding:8px 10px;min-height:44px;display:inline-flex;align-items:center;gap:8px;font:600 0.85rem var(--mono)";
    b.innerHTML = `<span style="width:20px;height:20px;border-radius:6px;background:${c.hex};border:1px solid rgba(255,255,255,0.25);flex:none"></span><span>${c.hex}</span>`;
    b.title = `Copy ${c.hex} (Stop ${i + 1})`;
    b.onclick = () => {
      navigator.clipboard?.writeText(c.hex).catch(() => {});
      statusEl.textContent = `Copied ${c.hex}`;
    };
    swatchesEl.appendChild(b);
  });

  const w = cv.width, h = cv.height;
  ctx.fillStyle = "#0b101b"; ctx.fillRect(0, 0, w, h);

  const rampW = 360;
  const swW = (rampW - 24) / ramp.length;
  ctx.fillStyle = "#cbd5e1"; ctx.font = "bold 12px sans-serif";
  ctx.fillText("Hue-Shifted Ramp (Vibrant)", 16, 26);
  ramp.forEach((c, i) => {
    ctx.fillStyle = c.hex;
    ctx.fillRect(16 + i * swW, 36, swW - 2, 56);
  });

  ctx.fillStyle = "#94a3b8"; ctx.font = "12px sans-serif";
  ctx.fillText("Linear Value-Only Shading (Flat / Muddy)", 16, 118);
  linear.forEach((c, i) => {
    ctx.fillStyle = c.hex;
    ctx.fillRect(16 + i * swW, 128, swW - 2, 42);
  });

  const rx = 396;
  ctx.fillStyle = "#cbd5e1"; ctx.font = "bold 12px sans-serif";
  ctx.fillText("Original", rx + 18, 26);
  ctx.fillText("Quantized", rx + 128, 26);
  ctx.fillStyle = "#171c29";
  ctx.fillRect(rx + 6, 36, 96, 96);
  ctx.fillRect(rx + 116, 36, 96, 96);
  ctx.imageSmoothingEnabled = false;
  if (curSprite.complete && curSprite.naturalWidth) {
    ctx.drawImage(curSprite, rx + 14, 44, 80, 80);
    try {
      const off = document.createElement("canvas");
      off.width = 16; off.height = 16;
      const og = off.getContext("2d", { willReadFrequently: true });
      og.drawImage(curSprite, 0, 0, 16, 16);
      const id = og.getImageData(0, 0, 16, 16);
      const d = id.data;
      for (let p = 0; p < d.length; p += 4) {
        if (d[p + 3] < 20) continue;
        let best = ramp[0].rgb, bestDist = 1e9;
        for (const cand of ramp) {
          const dr = d[p] - cand.rgb[0], dg = d[p + 1] - cand.rgb[1], db = d[p + 2] - cand.rgb[2];
          const dist = dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
          if (dist < bestDist) { bestDist = dist; best = cand.rgb; }
        }
        d[p] = best[0]; d[p + 1] = best[1]; d[p + 2] = best[2];
      }
      og.putImageData(id, 0, 0);
      ctx.drawImage(off, rx + 124, 44, 80, 80);
    } catch {
      ctx.drawImage(curSprite, rx + 124, 44, 80, 80);
      ctx.globalCompositeOperation = "color";
      ctx.fillStyle = ramp[Math.floor(ramp.length / 2)].hex;
      ctx.fillRect(rx + 124, 44, 80, 80);
      ctx.globalCompositeOperation = "source-over";
    }
  }
  ctx.fillStyle = "#94a3b8"; ctx.font = "11px monospace";
  ctx.fillText(`Base ${baseIn.value} | ${ramp.length} stops | Shadow ${shueIn.value}deg | Highlight +${hhueIn.value}deg`, 16, h - 12);

  if (engSel.value === "godot") {
    const arr = ramp.map(c => `Color("${c.hex}")`).join(", ");
    codeEl.textContent =
`# Godot 4 Hue-Shifted Color Array (${ramp.length} stops)
const RAMP: Array[Color] = [${arr}]
var palette := PaletteRamp.generate_ramp(Color("${baseIn.value}"), ${ramp.length}, ${(+shueIn.value).toFixed(1)}, ${(+hhueIn.value).toFixed(1)})`;
  } else if (engSel.value === "css") {
    codeEl.textContent =
`:root {\n${ramp.map((c, i) => `  --ramp-${i + 1}: ${c.hex};`).join("\n")}\n}`;
  } else {
    codeEl.textContent = toGplText(ramp);
  }
}

function triggerDownload(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  statusEl.textContent = `Downloaded ${filename}`;
}

function loadSprite(name) {
  curSprite = new Image();
  curSprite.onload = render;
  curSprite.src = `../../samples/icons/crisp-pixel-icons/${name}.png`;
}

presetSel.onchange = () => {
  const p = PRESETS[presetSel.value] || PRESETS.cobalt;
  baseIn.value = baseHex.value = p.base;
  stepsIn.value = String(p.steps);
  shueIn.value = String(p.shue);
  hhueIn.value = String(p.hhue);
  satIn.value = String(p.sat);
  render();
};
baseIn.oninput = () => { baseHex.value = baseIn.value; render(); };
baseHex.oninput = () => { if (parseHex(baseHex.value)) { baseIn.value = "#" + baseHex.value.replace("#", ""); render(); } };
[stepsIn, shueIn, hhueIn, satIn, engSel].forEach(el => { el.oninput = render; });
spriteSel.onchange = () => loadSprite(spriteSel.value);
dlHexBtn.onclick = () => triggerDownload("anipixels-palette.hex", currentRamp.map(c => c.hex.slice(1)).join("\n") + "\n", "text/plain");
dlGplBtn.onclick = () => triggerDownload("anipixels-palette.gpl", toGplText(currentRamp), "text/plain");
copyBtn.onclick = () => {
  navigator.clipboard?.writeText(codeEl.textContent).catch(() => {});
  statusEl.textContent = "Copied palette snippet";
};

loadSprite(spriteSel.value);
render();
})();
