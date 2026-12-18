(() => {
const presets = window.ATLAS_SHEETS || [];
const $ = id => document.getElementById(id);
const presetSel = $("sa-preset"), fileIn = $("sa-file");
const colsIn = $("sa-cols"), rowsIn = $("sa-rows");
const marginIn = $("sa-margin"), spaceIn = $("sa-spacing"), extrudeIn = $("sa-extrude"), extrudeOut = $("sa-extrude-out");
const bleedChk = $("sa-bleed-check"), engSel = $("sa-engine"), copyBtn = $("sa-copy");
const sheetCv = $("sa-sheet"), sctx = sheetCv.getContext("2d");
const cellCv = $("sa-cell"), cctx = cellCv.getContext("2d");
const auditEl = $("sa-audit"), codeEl = $("sa-code"), statusEl = $("sa-status");

let srcCanvas = document.createElement("canvas");
let curName = "tight_bleed_demo";

function buildDemoTileset() {
  curName = "tight_bleed_demo_4x2";
  srcCanvas.width = 64; srcCanvas.height = 32;
  const g = srcCanvas.getContext("2d", { willReadFrequently: true });
  const cols = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4", "#84cc16"];
  for (let i = 0; i < 8; i++) {
    const cx = (i % 4) * 16, cy = Math.floor(i / 4) * 16;
    g.fillStyle = cols[i];
    g.fillRect(cx, cy, 16, 16);
    g.fillStyle = "#ffffff";
    g.fillRect(cx + 4, cy + 4, 8, 8);
  }
  colsIn.value = "4"; rowsIn.value = "2";
  marginIn.value = "0"; spaceIn.value = "0"; extrudeIn.value = "0";
  render();
}

function loadImageSrc(src, label, cols, rows) {
  const im = new Image();
  im.onload = () => {
    curName = label;
    srcCanvas.width = im.naturalWidth; srcCanvas.height = im.naturalHeight;
    const g = srcCanvas.getContext("2d", { willReadFrequently: true });
    g.clearRect(0, 0, srcCanvas.width, srcCanvas.height);
    g.drawImage(im, 0, 0);
    if (cols) colsIn.value = String(cols);
    if (rows) rowsIn.value = String(rows);
    render();
  };
  im.src = src;
}

function render() {
  const w = srcCanvas.width, h = srcCanvas.height;
  const cols = Math.max(1, parseInt(colsIn.value, 10) || 1);
  const rows = Math.max(1, parseInt(rowsIn.value, 10) || 1);
  const margin = Math.max(0, parseInt(marginIn.value, 10) || 0);
  const spacing = Math.max(0, parseInt(spaceIn.value, 10) || 0);
  const extrude = Math.max(0, parseInt(extrudeIn.value, 10) || 0);
  extrudeOut.textContent = extrude + " px";

  const usableW = w - margin * 2 + spacing;
  const usableH = h - margin * 2 + spacing;
  const divOk = usableW > 0 && usableH > 0 && usableW % cols === 0 && usableH % rows === 0;
  const cellW = divOk ? usableW / cols : Math.floor(usableW / cols);
  const cellH = divOk ? usableH / rows : Math.floor(usableH / rows);

  let bleedEdges = 0;
  let seamRiskList = [];
  let pxReadable = true;
  let imgData = null;
  try {
    imgData = srcCanvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  } catch {
    pxReadable = false;
  }

  if (pxReadable && imgData && divOk && spacing === 0 && extrude === 0) {
    for (let c = 0; c < cols - 1; c++) {
      const sx = margin + (c + 1) * cellW - 1;
      for (let y = margin; y < h - margin; y++) {
        const a1 = imgData[(y * w + sx) * 4 + 3];
        const a2 = imgData[(y * w + sx + 1) * 4 + 3];
        if (a1 > 10 && a2 > 10) { bleedEdges++; seamRiskList.push({ type: "v", pos: sx + 1 }); break; }
      }
    }
    for (let r = 0; r < rows - 1; r++) {
      const sy = margin + (r + 1) * cellH - 1;
      for (let x = margin; x < w - margin; x++) {
        const a1 = imgData[(sy * w + x) * 4 + 3];
        const a2 = imgData[((sy + 1) * w + x) * 4 + 3];
        if (a1 > 10 && a2 > 10) { bleedEdges++; seamRiskList.push({ type: "h", pos: sy + 1 }); break; }
      }
    }
  }

  const safeStatus = !divOk
    ? "Grid mismatch (sheet does not divide evenly)"
    : bleedEdges > 0
      ? `BLEED RISK: ${bleedEdges} touching seam(s) with 0px spacing/extrude`
      : pxReadable ? "PASS: 0 touching bleed seams" : "Clean grid slice (open via HTTP or local PNG for pixel seam scan)";
  auditEl.innerHTML =
    `<strong>${curName}</strong> (${w}x${h} px) &nbsp;\u00b7&nbsp; ` +
    `<strong>Cell:</strong> ${cellW}x${cellH} px (${cols}x${rows}) &nbsp;\u00b7&nbsp; ` +
    `<strong>Extrude preview:</strong> ${extrude} px &nbsp;\u00b7&nbsp; ` +
    `<span style="color:${bleedEdges > 0 || !divOk ? "#fb7185" : "#6ee7b7"}"><strong>${safeStatus}</strong></span>`;

  const sw = sheetCv.width, sh = sheetCv.height;
  sctx.fillStyle = "#0b101b"; sctx.fillRect(0, 0, sw, sh);
  const scale = Math.min((sw - 24) / Math.max(1, w), (sh - 24) / Math.max(1, h));
  const dx = (sw - w * scale) / 2, dy = (sh - h * scale) / 2;
  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(srcCanvas, dx, dy, w * scale, h * scale);

  sctx.strokeStyle = "rgba(110, 231, 183, 0.7)"; sctx.lineWidth = 1;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const rx = dx + (margin + c * (cellW + spacing)) * scale;
    const ry = dy + (margin + r * (cellH + spacing)) * scale;
    sctx.strokeRect(rx, ry, cellW * scale, cellH * scale);
  }
  if (bleedChk.checked && seamRiskList.length) {
    sctx.strokeStyle = "#f43f5e"; sctx.lineWidth = 2.5;
    seamRiskList.forEach(s => {
      sctx.beginPath();
      if (s.type === "v") { sctx.moveTo(dx + s.pos * scale, dy); sctx.lineTo(dx + s.pos * scale, dy + h * scale); }
      else { sctx.moveTo(dx, dy + s.pos * scale); sctx.lineTo(dx + w * scale, dy + s.pos * scale); }
      sctx.stroke();
    });
  }

  const cw = cellCv.width, ch = cellCv.height;
  cctx.fillStyle = "#0b101b"; cctx.fillRect(0, 0, cw, ch);
  const padW = cellW + extrude * 2, padH = cellH + extrude * 2;
  const cscale = Math.min((cw - 40) / Math.max(1, padW), (ch - 48) / Math.max(1, padH));
  const ox = (cw - padW * cscale) / 2, oy = (ch - 20 - padH * cscale) / 2;
  cctx.imageSmoothingEnabled = false;
  if (extrude > 0 && cellW > 0 && cellH > 0) {
    cctx.drawImage(srcCanvas, margin, margin, cellW, 1, ox + extrude * cscale, oy, cellW * cscale, extrude * cscale);
    cctx.drawImage(srcCanvas, margin, margin + cellH - 1, cellW, 1, ox + extrude * cscale, oy + (extrude + cellH) * cscale, cellW * cscale, extrude * cscale);
    cctx.drawImage(srcCanvas, margin, margin, 1, cellH, ox, oy + extrude * cscale, extrude * cscale, cellH * cscale);
    cctx.drawImage(srcCanvas, margin + cellW - 1, margin, 1, cellH, ox + (extrude + cellW) * cscale, oy + extrude * cscale, extrude * cscale, cellH * cscale);
    cctx.drawImage(srcCanvas, margin, margin, 1, 1, ox, oy, extrude * cscale, extrude * cscale);
    cctx.drawImage(srcCanvas, margin + cellW - 1, margin, 1, 1, ox + (extrude + cellW) * cscale, oy, extrude * cscale, extrude * cscale);
    cctx.drawImage(srcCanvas, margin, margin + cellH - 1, 1, 1, ox, oy + (extrude + cellH) * cscale, extrude * cscale, extrude * cscale);
    cctx.drawImage(srcCanvas, margin + cellW - 1, margin + cellH - 1, 1, 1, ox + (extrude + cellW) * cscale, oy + (extrude + cellH) * cscale, extrude * cscale, extrude * cscale);
  }
  if (cellW > 0 && cellH > 0) {
    cctx.drawImage(srcCanvas, margin, margin, cellW, cellH, ox + extrude * cscale, oy + extrude * cscale, cellW * cscale, cellH * cscale);
  }
  cctx.strokeStyle = "#38bdf8"; cctx.lineWidth = 1.5;
  cctx.strokeRect(ox + extrude * cscale, oy + extrude * cscale, cellW * cscale, cellH * cscale);
  if (extrude > 0) {
    cctx.strokeStyle = "#fbbf24"; cctx.setLineDash([4, 3]);
    cctx.strokeRect(ox, oy, padW * cscale, padH * cscale);
    cctx.setLineDash([]);
  }
  cctx.fillStyle = "#cbd5e1"; cctx.font = "11px monospace";
  cctx.fillText(`Cell 0: ${cellW}x${cellH} + ${extrude}px extrude`, 12, ch - 10);

  if (engSel.value === "godot") {
    codeEl.textContent =
`# Godot 4 AtlasTexture + Bleed-Safe Extrusion (${cellW}x${cellH} cells)
var frames: Array[Image] = [] # sliced ${cols}x${rows} (${cols * rows} cells)
var built := AtlasPadder.build_padded_atlas(frames, ${cols}, ${spacing}, ${margin}, ${extrude})
var slices: Array[AtlasTexture] = AtlasPadder.slice_atlas_textures(built["texture"], built["regions"])
# Every AtlasTexture has filter_clip = true and ${extrude}px edge extrusion`;
  } else {
    codeEl.textContent =
`// Unity C# Sprite Atlas Slicer (${cols}x${rows}, ${cellW}x${cellH} px, margin ${margin}, spacing ${spacing})
var sprites = new Sprite[${cols * rows}];
for (int r = 0; r < ${rows}; r++) for (int c = 0; c < ${cols}; c++) {
    int x = ${margin} + c * (${cellW} + ${spacing});
    int y = tex.height - ${margin} - (r + 1) * ${cellH} - r * ${spacing};
    sprites[r * ${cols} + c] = Sprite.Create(tex, new Rect(x, y, ${cellW}, ${cellH}), new Vector2(0.5f, 0.5f), 16f, ${extrude});
}`;
  }
}

const demoOpt = document.createElement("option");
demoOpt.value = "demo";
demoOpt.textContent = "Tight 4x2 Bleed Demo (0px gutter)";
presetSel.appendChild(demoOpt);
presets.forEach((s, i) => {
  const o = document.createElement("option");
  o.value = String(i);
  o.textContent = `${s.name} (${s.cols}x${s.rows})`;
  presetSel.appendChild(o);
});

presetSel.onchange = () => {
  if (presetSel.value === "demo") buildDemoTileset();
  else {
    const s = presets[+presetSel.value];
    if (s) loadImageSrc(s.src, s.name, s.cols, s.rows);
  }
};
fileIn.onchange = () => {
  const file = fileIn.files?.[0];
  if (!file) return;
  const rd = new FileReader();
  rd.onload = () => loadImageSrc(rd.result, file.name);
  rd.readAsDataURL(file);
};
[colsIn, rowsIn, marginIn, spaceIn, extrudeIn, bleedChk, engSel].forEach(el => { el.oninput = render; });
copyBtn.onclick = () => {
  navigator.clipboard?.writeText(codeEl.textContent).catch(() => {});
  statusEl.textContent = "Copied sprite atlas slicer snippet";
};

buildDemoTileset();
})();
