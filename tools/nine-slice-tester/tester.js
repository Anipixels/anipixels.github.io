(() => {
const presets = window.NINE_PRESETS || [];
const presetSel = document.getElementById("ns-preset");
const fileIn = document.getElementById("ns-file");
const dropEl = document.getElementById("ns-drop");
const topIn = document.getElementById("ns-top");
const rightIn = document.getElementById("ns-right");
const bottomIn = document.getElementById("ns-bottom");
const leftIn = document.getElementById("ns-left");
const symIn = document.getElementById("ns-sym");
const pixelIn = document.getElementById("ns-pixel");
const tileIn = document.getElementById("ns-tile");
const wIn = document.getElementById("ns-w");
const hIn = document.getElementById("ns-h");
const wOut = document.getElementById("ns-w-out");
const hOut = document.getElementById("ns-h-out");
const zoomIn = document.getElementById("ns-zoom");
const bgIn = document.getElementById("ns-bg");
const showLabelIn = document.getElementById("ns-showlabel");
const labelTextIn = document.getElementById("ns-labeltext");
const engSel = document.getElementById("ns-engine");
const metaEl = document.getElementById("ns-meta");
const codeEl = document.getElementById("ns-code");
const copyBtn = document.getElementById("ns-copy");
const srcCv = document.getElementById("ns-src");
const dstCv = document.getElementById("ns-dst");
const sctx = srcCv.getContext("2d");
const dctx = dstCv.getContext("2d");

let img = new Image();
let curName = "panel.png";
let curScale = 2;
let curDarkText = true;

function getMargins() {
  const sw = img.naturalWidth || 64;
  const sh = img.naturalHeight || 64;
  const maxX = Math.max(1, Math.floor((sw - 2) / 2));
  const maxY = Math.max(1, Math.floor((sh - 2) / 2));
  const top = Math.max(0, Math.min(maxY, parseInt(topIn.value, 10) || 0));
  const right = Math.max(0, Math.min(maxX, parseInt(rightIn.value, 10) || 0));
  const bottom = Math.max(0, Math.min(maxY, parseInt(bottomIn.value, 10) || 0));
  const left = Math.max(0, Math.min(maxX, parseInt(leftIn.value, 10) || 0));
  return { top, right, bottom, left };
}

function drawBackdrop(ctx, w, h, mode) {
  ctx.clearRect(0, 0, w, h);
  if (mode === "light") { ctx.fillStyle = "#eef0f5"; ctx.fillRect(0, 0, w, h); }
  else if (mode === "cozy") { ctx.fillStyle = "#2b2440"; ctx.fillRect(0, 0, w, h); }
  else if (mode === "checker") {
    for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = ((x / 16 + y / 16) % 2 === 0) ? "#232a3b" : "#181d2a";
      ctx.fillRect(x, y, 16, 16);
    }
  } else { ctx.fillStyle = "#0e1525"; ctx.fillRect(0, 0, w, h); }
}

function drawRegion(ctx, sw, sh, sx, sy, sW, sH, dx, dy, dW, dH, tile) {
  if (sW <= 0 || sH <= 0 || dW <= 0 || dH <= 0) return;
  if (!tile) { ctx.drawImage(img, sx, sy, sW, sH, dx, dy, dW, dH); return; }
  const cols = Math.max(1, Math.ceil(dW / sW));
  const rows = Math.max(1, Math.ceil(dH / sH));
  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dW, dH);
  ctx.clip();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    ctx.drawImage(img, sx, sy, sW, sH, dx + c * sW, dy + r * sH, sW, sH);
  }
  ctx.restore();
}

function renderAll() {
  const { top, right, bottom, left } = getMargins();
  const tw = Math.max(32, parseInt(wIn.value, 10) || 320);
  const th = Math.max(24, parseInt(hIn.value, 10) || 160);
  wOut.textContent = tw + " px";
  hOut.textContent = th + " px";

  const pxArt = pixelIn.checked;
  const tile = tileIn.checked;
  const zoom = parseFloat(zoomIn.value) || 1;
  const bg = bgIn.value;

  if (img.naturalWidth) {
    const sw = img.naturalWidth, sh = img.naturalHeight;
    metaEl.textContent = `${curName}: ${sw}x${sh} px | T:${top} R:${right} B:${bottom} L:${left} px | Center: ${Math.max(1, sw - left - right)}x${Math.max(1, sh - top - bottom)} px`;

    // 1. Source Inspector Canvas
    const cw = srcCv.width, ch = srcCv.height;
    drawBackdrop(sctx, cw, ch, "dark");
    const sc = Math.min((cw - 36) / sw, (ch - 36) / sh);
    const dw = sw * sc, dh = sh * sc;
    const ox = (cw - dw) / 2, oy = (ch - dh) / 2;
    sctx.imageSmoothingEnabled = !pxArt;
    sctx.drawImage(img, ox, oy, dw, dh);
    sctx.setLineDash([5, 4]);
    sctx.lineWidth = 1.5;
    sctx.strokeStyle = "#38e8ff";
    [oy + top * sc, oy + (sh - bottom) * sc].forEach(y => {
      sctx.beginPath(); sctx.moveTo(ox - 10, y); sctx.lineTo(ox + dw + 10, y); sctx.stroke();
    });
    sctx.strokeStyle = "#fbbf24";
    [ox + left * sc, ox + (sw - right) * sc].forEach(x => {
      sctx.beginPath(); sctx.moveTo(x, oy - 10); sctx.lineTo(x, oy + dh + 10); sctx.stroke();
    });
    sctx.setLineDash([]);

    // 2. Live 9-Patch Destination Canvas
    const outW = dstCv.width, outH = dstCv.height;
    drawBackdrop(dctx, outW, outH, bg);
    const drawW = Math.min(outW - 24, tw * zoom);
    const drawH = Math.min(outH - 24, th * zoom);
    const dx = Math.round((outW - drawW) / 2);
    const dy = Math.round((outH - drawH) / 2);
    const kL = left * zoom, kR = right * zoom, kT = top * zoom, kB = bottom * zoom;
    const fitL = Math.min(kL, Math.floor(drawW / 2)), fitR = Math.min(kR, Math.floor(drawW / 2));
    const fitT = Math.min(kT, Math.floor(drawH / 2)), fitB = Math.min(kB, Math.floor(drawH / 2));
    const midSW = Math.max(1, sw - left - right), midSH = Math.max(1, sh - top - bottom);
    const midDW = Math.max(0, drawW - fitL - fitR), midDH = Math.max(0, drawH - fitT - fitB);

    dctx.imageSmoothingEnabled = !pxArt;
    // Corners
    dctx.drawImage(img, 0, 0, left, top, dx, dy, fitL, fitT);
    dctx.drawImage(img, sw - right, 0, right, top, dx + fitL + midDW, dy, fitR, fitT);
    dctx.drawImage(img, 0, sh - bottom, left, bottom, dx, dy + fitT + midDH, fitL, fitB);
    dctx.drawImage(img, sw - right, sh - bottom, right, bottom, dx + fitL + midDW, dy + fitT + midDH, fitR, fitB);
    // Edges + Center
    drawRegion(dctx, sw, sh, left, 0, midSW, top, dx + fitL, dy, midDW, fitT, tile);
    drawRegion(dctx, sw, sh, left, sh - bottom, midSW, bottom, dx + fitL, dy + fitT + midDH, midDW, fitB, tile);
    drawRegion(dctx, sw, sh, 0, top, left, midSH, dx, dy + fitT, fitL, midDH, tile);
    drawRegion(dctx, sw, sh, sw - right, top, right, midSH, dx + fitL + midDW, dy + fitT, fitR, midDH, tile);
    drawRegion(dctx, sw, sh, left, top, midSW, midSH, dx + fitL, dy + fitT, midDW, midDH, tile);

    if (showLabelIn.checked && labelTextIn.value.trim()) {
      const txt = labelTextIn.value.trim();
      dctx.font = "bold " + Math.round(16 * Math.min(zoom, 2)) + "px sans-serif";
      dctx.textAlign = "center";
      dctx.textBaseline = "middle";
      dctx.lineWidth = 3;
      dctx.strokeStyle = curDarkText ? "rgba(255,255,255,0.65)" : "rgba(15,23,42,0.75)";
      dctx.strokeText(txt, dx + drawW / 2, dy + drawH / 2);
      dctx.fillStyle = curDarkText ? "#1e293b" : "#f8fafc";
      dctx.fillText(txt, dx + drawW / 2, dy + drawH / 2);
    }
  }

  const eng = engSel.value;
  if (eng === "godot") {
    codeEl.textContent =
`# Godot 4 StyleBoxTexture (${curName})
var box := StyleBoxTexture.new()
box.texture = preload("res://ui/${curName}")
box.texture_margin_left = ${left}
box.texture_margin_top = ${top}
box.texture_margin_right = ${right}
box.texture_margin_bottom = ${bottom}
box.axis_stretch_horizontal = ${tile ? "StyleBoxTexture.AXIS_STRETCH_MODE_TILE" : "StyleBoxTexture.AXIS_STRETCH_MODE_STRETCH"}
box.axis_stretch_vertical = ${tile ? "StyleBoxTexture.AXIS_STRETCH_MODE_TILE" : "StyleBoxTexture.AXIS_STRETCH_MODE_STRETCH"}`;
  } else if (eng === "unity") {
    codeEl.textContent =
`// Unity UI Sliced Image border: Vector4(left, bottom, right, top)
var border = new Vector4(${left}f, ${bottom}f, ${right}f, ${top}f);
var sprite = Sprite.Create(tex, new Rect(0, 0, tex.width, tex.height), new Vector2(0.5f, 0.5f), ${curScale * 100}f, 0, SpriteMeshType.FullRect, border);
uiImage.sprite = sprite;
uiImage.type = UnityEngine.UI.Image.Type.Sliced;`;
  } else {
    codeEl.textContent =
`/* CSS border-image (${curName}, target ${tw}x${th} px) */
.ui-panel {
  border-style: solid;
  border-width: ${top}px ${right}px ${bottom}px ${left}px;
  border-image-source: url("${curName}");
  border-image-slice: ${top} ${right} ${bottom} ${left} fill;
  border-image-repeat: ${tile ? "round" : "stretch"};
}`;
  }
}

function loadPreset(i) {
  const p = presets[i] || presets[0];
  if (!p) return;
  curName = p.name + ".png";
  curScale = p.scale || 2;
  curDarkText = !!p.darkText;
  topIn.value = String(p.top);
  rightIn.value = String(p.right);
  bottomIn.value = String(p.bottom);
  leftIn.value = String(p.left);
  pixelIn.checked = !!p.pixel;
  tileIn.checked = !!p.tile;
  zoomIn.value = p.pixel ? "3" : "1";
  wIn.value = String(Math.max(260, Math.min(360, p.w * (p.pixel ? 5 : 2))));
  hIn.value = String(Math.max(90, Math.min(180, p.h * (p.pixel ? 3 : 1))));
  img = new Image();
  img.onload = renderAll;
  img.src = p.src;
}

presets.forEach((p, i) => {
  const o = document.createElement("option");
  o.value = String(i);
  o.textContent = p.label;
  presetSel.appendChild(o);
});
presetSel.onchange = () => loadPreset(+presetSel.value);

function handleFile(file) {
  if (!file) return;
  curName = file.name;
  curScale = 1;
  const rd = new FileReader();
  rd.onload = () => {
    img = new Image();
    img.onload = () => {
      try {
        const tmp = document.createElement("canvas");
        tmp.width = 1; tmp.height = 1;
        const tctx = tmp.getContext("2d");
        tctx.drawImage(img, Math.floor(img.naturalWidth / 2), Math.floor(img.naturalHeight / 2), 1, 1, 0, 0, 1, 1);
        const [r, g, b] = tctx.getImageData(0, 0, 1, 1).data;
        curDarkText = (0.299 * r + 0.587 * g + 0.114 * b) > 145;
      } catch { curDarkText = bgIn.value === "light"; }
      const m = Math.max(4, Math.round(Math.min(img.naturalWidth, img.naturalHeight) * 0.25));
      topIn.value = rightIn.value = bottomIn.value = leftIn.value = String(m);
      renderAll();
    };
    img.src = rd.result;
  };
  rd.readAsDataURL(file);
}
fileIn.onchange = () => handleFile(fileIn.files[0]);
dropEl.ondragover = ev => { ev.preventDefault(); dropEl.style.outline = "2px solid var(--accent)"; };
dropEl.ondragleave = () => { dropEl.style.outline = ""; };
dropEl.ondrop = ev => { ev.preventDefault(); dropEl.style.outline = ""; if (ev.dataTransfer.files[0]) handleFile(ev.dataTransfer.files[0]); };

topIn.oninput = () => {
  if (symIn.checked) { rightIn.value = bottomIn.value = leftIn.value = topIn.value; }
  renderAll();
};
[rightIn, bottomIn, leftIn, pixelIn, tileIn, wIn, hIn, zoomIn, bgIn, showLabelIn, labelTextIn, engSel].forEach(el => {
  el.oninput = renderAll;
});
copyBtn.onclick = () => { navigator.clipboard?.writeText(codeEl.textContent).catch(() => {}); };

loadPreset(0);
})();
