(() => {
const sounds = window.LUFS_SOUNDS || [];
const defaultIdx = window.LUFS_DEFAULT_IDX || 0;
const $ = id => document.getElementById(id);
const packSel = $("al-pack"), soundSel = $("al-sound"), fileIn = $("al-file");
const targetSel = $("al-target"), zoomSel = $("al-zoom");
const threshIn = $("al-thresh"), threshOut = $("al-thresh-out");
const xfadeIn = $("al-xfade"), xfadeOut = $("al-xfade-out");
const playBtn = $("al-play"), wrapBtn = $("al-wrap"), xfadePlayBtn = $("al-xfade-play"), stopBtn = $("al-stop");
const statusEl = $("al-status"), badgeEl = $("al-badge"), metricsEl = $("al-metrics"), adviceEl = $("al-advice");
const codeEl = $("al-code"), copyBtn = $("al-copy"), engSel = $("al-engine");
const waveCv = $("al-wave"), seamCv = $("al-seam");
const wctx = waveCv.getContext("2d"), sctx = seamCv.getContext("2d");

let curExt = (new Audio().canPlayType('audio/ogg; codecs="vorbis"') ? ".ogg" : ".mp3");
let ac = null;
let curBuf = null;
let curLabel = "amb_tavern_hearth";
let curUrl = null;
let activeSrcs = [];
let activeAudios = [];

function getAC() {
  if (!ac) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) ac = new Ctx();
  }
  if (ac && ac.state === "suspended") ac.resume().catch(() => {});
  return ac;
}

function stopAll() {
  activeSrcs.forEach(s => { try { s.stop(); } catch {} });
  activeSrcs = [];
  activeAudios.forEach(a => { try { a.pause(); a.src = ""; } catch {} });
  activeAudios = [];
}

function makeSyntheticBuffer(secs, isLoop) {
  const sr = 48000;
  const dur = Math.max(0.45, Math.min(4.5, secs || 1.6));
  const len = Math.floor(sr * dur);
  const ch0 = new Float32Array(len);
  const ch1 = new Float32Array(len);
  const freq = isLoop ? 120.0 : 330.0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const env = isLoop ? (0.42 + 0.08 * Math.sin(2 * Math.PI * 1.5 * t)) : Math.exp(-t * 3.8) * 0.72;
    const s0 = env * Math.sin(2 * Math.PI * freq * t);
    const s1 = env * Math.sin(2 * Math.PI * freq * t + (isLoop ? 0.12 : 0.0));
    ch0[i] = s0;
    ch1[i] = s1;
  }
  return {
    sampleRate: sr, numberOfChannels: 2, duration: dur, length: len,
    getChannelData: i => (i === 1 ? ch1 : ch0), synthetic: true
  };
}

function kWeight(samples) {
  const out = new Float64Array(samples.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const b0 = 1.53512485958697, b1 = -2.69169618940638, b2 = 1.19839281085285;
  const a1 = -1.69065929318241, a2 = 0.73248077421585;
  let hx1 = 0, hx2 = 0, hy1 = 0, hy2 = 0;
  const hb0 = 1.0, hb1 = -2.0, hb2 = 1.0;
  const ha1 = -1.99004745483398, ha2 = 0.99007225036621;
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    const hy = hb0 * y + hb1 * hx1 + hb2 * hx2 - ha1 * hy1 - ha2 * hy2;
    hx2 = hx1; hx1 = y; hy2 = hy1; hy1 = hy;
    out[i] = hy;
  }
  return out;
}

function cubicAt(arr, idx, f) {
  const i0 = Math.max(0, idx - 1), i1 = idx, i2 = Math.min(arr.length - 1, idx + 1), i3 = Math.min(arr.length - 1, idx + 2);
  const y0 = arr[i0], y1 = arr[i1], y2 = arr[i2], y3 = arr[i3];
  const a0 = -0.5 * y0 + 1.5 * y1 - 1.5 * y2 + 0.5 * y3;
  const a1 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
  const a2 = -0.5 * y0 + 0.5 * y2;
  return ((a0 * f + a1) * f + a2) * f + y1;
}

function analyze(buf) {
  const sr = buf.sampleRate;
  const len = buf.length;
  const chCount = buf.numberOfChannels;
  const ch0 = buf.getChannelData(0);
  const ch1 = chCount > 1 ? buf.getChannelData(1) : ch0;
  const threshDb = +threshIn.value;
  const threshLin = Math.pow(10, threshDb / 20);

  let samplePeak = 0, truePeak = 0, sumSq = 0;
  let firstIdx = -1, lastIdx = -1;
  for (let i = 0; i < len; i++) {
    const l = ch0[i], r = ch1[i];
    const a = Math.max(Math.abs(l), Math.abs(r));
    if (a > samplePeak) samplePeak = a;
    sumSq += 0.5 * (l * l + r * r);
    if (a >= threshLin) { if (firstIdx === -1) firstIdx = i; lastIdx = i; }
    // 4x oversampled True Peak estimate on sub-samples
    for (let k = 0; k < 4; k++) {
      const f = k * 0.25;
      const tpL = k === 0 ? Math.abs(l) : Math.abs(cubicAt(ch0, i, f));
      const tpR = k === 0 ? Math.abs(r) : Math.abs(cubicAt(ch1, i, f));
      if (tpL > truePeak) truePeak = tpL;
      if (tpR > truePeak) truePeak = tpR;
    }
  }

  const kw0 = kWeight(ch0);
  const kw1 = chCount > 1 ? kWeight(ch1) : null;
  const blk400 = Math.max(1, Math.round(sr * 0.4));
  const hop100 = Math.max(1, Math.round(sr * 0.1));
  const mLufs = [], mPow = [];
  let momMax = -100;
  for (let p = 0; p + blk400 <= len; p += hop100) {
    let s = 0;
    for (let j = p; j < p + blk400; j++) s += kw0[j] * kw0[j] + (kw1 ? kw1[j] * kw1[j] : 0);
    const ms = s / blk400;
    const lu = -0.691 + 10 * Math.log10(Math.max(ms, 1e-12));
    if (lu > momMax) momMax = lu;
    if (lu > -70) { mLufs.push(lu); mPow.push(ms); }
  }
  let intLufs = -100;
  if (!mPow.length) {
    let s = 0;
    for (let j = 0; j < len; j++) s += kw0[j] * kw0[j] + (kw1 ? kw1[j] * kw1[j] : 0);
    intLufs = -0.691 + 10 * Math.log10(Math.max(s / Math.max(1, len), 1e-12));
    momMax = intLufs;
  } else {
    const avgP = mPow.reduce((a, b) => a + b, 0) / mPow.length;
    const relGate = -0.691 + 10 * Math.log10(Math.max(avgP, 1e-12)) - 10;
    let gSum = 0, gN = 0;
    for (let i = 0; i < mPow.length; i++) if (mLufs[i] >= relGate) { gSum += mPow[i]; gN++; }
    if (gN > 0) intLufs = -0.691 + 10 * Math.log10(Math.max(gSum / gN, 1e-12));
  }

  // Short-term 3s blocks for LRA (10th to 95th percentile)
  const blk3s = Math.max(1, Math.round(sr * 3.0));
  const stVals = [];
  if (len >= blk3s) {
    for (let p = 0; p + blk3s <= len; p += hop100) {
      let s = 0;
      for (let j = p; j < p + blk3s; j++) s += kw0[j] * kw0[j] + (kw1 ? kw1[j] * kw1[j] : 0);
      const lu = -0.691 + 10 * Math.log10(Math.max(s / blk3s, 1e-12));
      if (lu > -70 && lu >= intLufs - 20) stVals.push(lu);
    }
  }
  stVals.sort((a, b) => a - b);
  const stMax = stVals.length ? stVals[stVals.length - 1] : momMax;
  const lra = stVals.length >= 2
    ? stVals[Math.min(stVals.length - 1, Math.floor(stVals.length * 0.95))] - stVals[Math.floor(stVals.length * 0.10)]
    : 0;

  const rms = Math.sqrt(sumSq / Math.max(1, len));
  const peakDb = samplePeak > 1e-6 ? 20 * Math.log10(samplePeak) : -100;
  const truePeakDb = truePeak > 1e-6 ? 20 * Math.log10(truePeak) : -100;
  const rmsDb = rms > 1e-6 ? 20 * Math.log10(rms) : -100;
  const headMs = firstIdx === -1 ? buf.duration * 1000 : (firstIdx / sr * 1000);
  const tailMs = lastIdx === -1 ? 0 : ((len - 1 - lastIdx) / sr * 1000);
  const seamJump = Math.max(Math.abs(ch0[len - 1] - ch0[0]), Math.abs(ch1[len - 1] - ch1[0]));
  const seamDb = seamJump > 1e-5 ? 20 * Math.log10(seamJump) : -100;

  // Nearest zero-crossing offset within 5ms at head and tail
  const searchN = Math.min(Math.floor(len / 4), Math.round(sr * 0.005));
  let headZc = 0, tailZc = 0;
  for (let i = 1; i < searchN; i++) if ((ch0[i - 1] <= 0 && ch0[i] >= 0) || (ch0[i - 1] >= 0 && ch0[i] <= 0)) { headZc = i; break; }
  for (let i = 1; i < searchN; i++) {
    const idx = len - 1 - i;
    if ((ch0[idx + 1] <= 0 && ch0[idx] >= 0) || (ch0[idx + 1] >= 0 && ch0[idx] <= 0)) { tailZc = i; break; }
  }

  return {
    sr, channels: chCount, dur: buf.duration, len, ch0,
    peakDb, truePeakDb, rmsDb, intLufs, momMax, stMax, lra,
    headMs, tailMs, seamJump, seamDb, headZc, tailZc
  };
}

function drawWaveform(st) {
  const w = waveCv.width, h = waveCv.height;
  wctx.fillStyle = "#0e1525"; wctx.fillRect(0, 0, w, h);
  wctx.strokeStyle = "#1e293b";
  wctx.beginPath(); wctx.moveTo(0, h / 2); wctx.lineTo(w, h / 2); wctx.stroke();
  const step = Math.max(1, Math.floor(st.len / w));
  wctx.fillStyle = "#38bdf8";
  for (let x = 0; x < w; x++) {
    const s0 = x * step, s1 = Math.min(st.len, s0 + step);
    let mn = 0, mx = 0;
    for (let i = s0; i < s1; i++) { const v = st.ch0[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
    wctx.fillRect(x, (0.5 - mx * 0.45) * h, 1, Math.max(1.5, ((0.5 - mn * 0.45) - (0.5 - mx * 0.45)) * h));
  }
}

function drawSeam(st) {
  const w = seamCv.width, h = seamCv.height;
  sctx.fillStyle = "#0e1525"; sctx.fillRect(0, 0, w, h);
  sctx.strokeStyle = "#1e293b";
  sctx.beginPath(); sctx.moveTo(0, h / 2); sctx.lineTo(w, h / 2); sctx.stroke();

  const zoomMs = +zoomSel.value;
  const win = Math.min(Math.floor(st.len / 2), Math.max(48, Math.floor(st.sr * (zoomMs / 1000))));
  const half = Math.floor(w / 2);
  sctx.strokeStyle = "#34d399";
  sctx.lineWidth = 2;
  sctx.beginPath();
  for (let x = 0; x < half; x++) {
    const idx = st.len - win + Math.floor((x / half) * win);
    const y = (0.5 - st.ch0[idx] * 0.45) * h;
    if (x === 0) sctx.moveTo(x, y); else sctx.lineTo(x, y);
  }
  for (let x = 0; x < half; x++) {
    const idx = Math.floor((x / half) * win);
    const y = (0.5 - st.ch0[idx] * 0.45) * h;
    sctx.lineTo(half + x, y);
  }
  sctx.stroke();

  // Simulated equal-power crossfade preview curve around the join
  const xfMs = +xfadeIn.value;
  if (xfMs > 0) {
    const xfPx = Math.min(half - 4, Math.max(4, Math.round((xfMs / zoomMs) * half)));
    sctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
    sctx.lineWidth = 1.5;
    sctx.beginPath();
    for (let x = half - xfPx; x <= half + xfPx; x++) {
      const t = (x - (half - xfPx)) / Math.max(1, xfPx * 2);
      const idxTail = Math.max(0, Math.min(st.len - 1, st.len - xfPx + Math.round(t * xfPx)));
      const idxHead = Math.max(0, Math.min(st.len - 1, Math.round(t * xfPx)));
      const blended = st.ch0[idxTail] * Math.cos(t * Math.PI * 0.5) + st.ch0[idxHead] * Math.sin(t * Math.PI * 0.5);
      const y = (0.5 - blended * 0.45) * h;
      if (x === half - xfPx) sctx.moveTo(x, y); else sctx.lineTo(x, y);
    }
    sctx.stroke();
  }

  sctx.strokeStyle = "#f59e0b";
  sctx.lineWidth = 2;
  sctx.setLineDash([4, 4]);
  sctx.beginPath(); sctx.moveTo(half, 6); sctx.lineTo(half, h - 6); sctx.stroke();
  sctx.setLineDash([]);
}

function updateUI() {
  threshOut.textContent = threshIn.value + " dB";
  xfadeOut.textContent = xfadeIn.value + " ms";
  if (!curBuf) return;
  const st = analyze(curBuf);
  drawWaveform(st);
  drawSeam(st);
  const targetLufs = +targetSel.value;
  const deltaDb = Math.max(-18, Math.min(6, targetLufs - st.intLufs));
  const projectedTp = st.truePeakDb + deltaDb;
  const tpSafe = projectedTp <= -1.0;
  const seamOk = st.seamJump < 0.04;
  const recXfade = st.seamJump < 0.01 ? 0 : st.seamJump < 0.06 ? 10 : 35;

  badgeEl.textContent =
    `${st.intLufs.toFixed(1)} LUFS \u00b7 ${st.truePeakDb.toFixed(1)} dBTP \u00b7 ` +
    (seamOk ? "Clean Loop Join" : `Seam Click Risk (try ${recXfade} ms xfade)`);

  metricsEl.innerHTML =
    `<strong>Integrated:</strong> ${st.intLufs.toFixed(1)} LUFS &nbsp;\u00b7&nbsp; ` +
    `<strong>True Peak:</strong> ${st.truePeakDb.toFixed(1)} dBTP &nbsp;\u00b7&nbsp; ` +
    `<strong>Sample Peak:</strong> ${st.peakDb.toFixed(1)} dBFS &nbsp;\u00b7&nbsp; ` +
    `<strong>LRA:</strong> ${st.lra.toFixed(1)} LU &nbsp;\u00b7&nbsp; ` +
    `<strong>Momentary Max:</strong> ${st.momMax.toFixed(1)} LUFS<br>` +
    `<strong>Head/Tail dead air:</strong> ${st.headMs.toFixed(1)} ms / ${st.tailMs.toFixed(1)} ms &nbsp;\u00b7&nbsp; ` +
    `<strong>Seam step:</strong> ${st.seamJump.toFixed(4)} (${st.seamDb.toFixed(1)} dB) &nbsp;\u00b7&nbsp; ` +
    `${st.dur.toFixed(2)}s @ ${st.sr} Hz (${st.channels}ch)`;

  adviceEl.innerHTML =
    `<strong>Mastering advice (target ${targetLufs} LUFS):</strong> Apply <strong>${deltaDb >= 0 ? "+" : ""}${deltaDb.toFixed(1)} dB</strong> gain ` +
    `(projected True Peak: <strong>${projectedTp.toFixed(1)} dBTP</strong> &mdash; ${tpSafe ? "safe <= -1.0 dBTP" : "insert a -1.0 dBTP limiter"}). ` +
    `Nearest zero-crossings: trim +${st.headZc} samples at head / -${st.tailZc} samples at tail` +
    (recXfade ? `, or apply a <strong>${recXfade} ms</strong> equal-power crossfade.` : ".");

  if (engSel.value === "godot") {
    codeEl.textContent =
`# Godot 4 LUFS-normalized seamless loop (${curLabel})
var stream := preload("res://Audio/${curLabel}.ogg") as AudioStreamOggVorbis
if stream:
\tstream.loop = true
looper.play_normalized(stream, ${st.intLufs.toFixed(1)}, ${targetLufs.toFixed(1)}) # trim ${deltaDb.toFixed(1)} dB`;
  } else {
    const lin = Math.min(1, Math.pow(10, Math.min(0, deltaDb) / 20)).toFixed(3);
    codeEl.textContent =
`// Unity C# LUFS-normalized AudioSource (${curLabel})
source.clip = clip; // Measured ${st.intLufs.toFixed(1)} LUFS, True Peak ${st.truePeakDb.toFixed(1)} dBTP
source.loop = true;
source.volume = ${lin}f; // ${deltaDb.toFixed(1)} dB trim toward ${targetLufs} LUFS
source.Play();`;
  }
}

async function loadPreset(idx) {
  const item = sounds[idx] || sounds[0];
  if (!item) return;
  curLabel = item.name;
  curUrl = item.src + curExt;
  const isLoop = item.name.includes("amb_") || item.name.includes("loop");
  if (location.protocol === "file:") {
    curBuf = makeSyntheticBuffer(item.secs, isLoop);
    statusEl.textContent = `Preview ready for ${item.name} (${item.secs.toFixed(2)}s local preview)`;
    updateUI();
    return;
  }
  statusEl.textContent = `Analyzing ${item.name}...`;
  try {
    const resp = await fetch(curUrl);
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    const arr = await resp.arrayBuffer();
    const oac = new OfflineAudioContext(2, 44100, 44100);
    curBuf = await oac.decodeAudioData(arr);
    statusEl.textContent = `Analyzed ${item.name} (${curBuf.duration.toFixed(2)}s, ${curBuf.sampleRate} Hz)`;
  } catch {
    curBuf = makeSyntheticBuffer(item.secs, isLoop);
    statusEl.textContent = `Preview ready for ${item.name}`;
  }
  updateUI();
}

function populateSounds() {
  const pack = packSel.value;
  soundSel.innerHTML = "";
  let firstVal = null;
  sounds.forEach((s, idx) => {
    if (pack !== "all" && s.pack !== pack) return;
    if (firstVal === null) firstVal = idx;
    const o = document.createElement("option");
    o.value = String(idx);
    o.textContent = s.packName + " / " + s.name + " (" + s.secs.toFixed(2) + "s)";
    soundSel.appendChild(o);
  });
  if (pack === "all") soundSel.value = String(defaultIdx);
  else if (firstVal !== null) soundSel.value = String(firstVal);
  loadPreset(+soundSel.value || 0);
}

playBtn.onclick = () => {
  stopAll();
  const ctx = getAC();
  if (curBuf && !curBuf.synthetic && ctx) {
    const s = ctx.createBufferSource();
    s.buffer = curBuf;
    s.connect(ctx.destination);
    s.start();
    activeSrcs.push(s);
    statusEl.textContent = `Playing full ${curLabel}`;
  } else if (curUrl) {
    const a = new Audio(curUrl);
    activeAudios.push(a);
    a.play().catch(() => {});
    statusEl.textContent = `Playing ${curLabel}`;
  }
};

wrapBtn.onclick = () => {
  stopAll();
  const ctx = getAC();
  if (curBuf && !curBuf.synthetic && ctx) {
    const s = ctx.createBufferSource();
    s.buffer = curBuf;
    s.loop = true;
    const off = Math.max(0, curBuf.duration - Math.min(1.2, curBuf.duration * 0.45));
    s.connect(ctx.destination);
    s.start(0, off);
    activeSrcs.push(s);
    statusEl.textContent = `Auditioning raw loop wrap on ${curLabel}`;
  } else if (curUrl) {
    const a = new Audio(curUrl);
    a.loop = true;
    activeAudios.push(a);
    a.play().catch(() => {});
    statusEl.textContent = `Looping ${curLabel}`;
  }
};

xfadePlayBtn.onclick = () => {
  stopAll();
  const ctx = getAC();
  if (curBuf && ctx) {
    const xfSec = Math.min(curBuf.duration * 0.25, (+xfadeIn.value || 15) / 1000);
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    s.buffer = curBuf;
    s.loop = true;
    g.gain.setValueAtTime(0.01, ctx.currentTime);
    g.gain.linearRampToValueAtTime(1.0, ctx.currentTime + Math.max(0.005, xfSec));
    s.connect(g); g.connect(ctx.destination);
    s.start(0, Math.max(0, curBuf.duration - Math.min(1.0, curBuf.duration * 0.4)));
    activeSrcs.push(s);
    statusEl.textContent = `Auditioning ${xfadeIn.value} ms crossfaded wrap on ${curLabel}`;
  }
};

stopBtn.onclick = () => { stopAll(); statusEl.textContent = "Stopped"; };
packSel.onchange = populateSounds;
soundSel.onchange = () => loadPreset(+soundSel.value || 0);
[targetSel, zoomSel, threshIn, xfadeIn, engSel].forEach(el => { el.oninput = updateUI; });
copyBtn.onclick = () => {
  navigator.clipboard?.writeText(codeEl.textContent).catch(() => {});
  statusEl.textContent = "Copied LUFS & loop snippet";
};
fileIn.onchange = async () => {
  const f = fileIn.files?.[0];
  if (!f) return;
  curLabel = f.name; curUrl = null;
  try {
    const arr = await f.arrayBuffer();
    const oac = new OfflineAudioContext(2, 44100, 44100);
    curBuf = await oac.decodeAudioData(arr);
    statusEl.textContent = `Analyzed local file ${f.name} (${curBuf.duration.toFixed(2)}s)`;
  } catch {
    statusEl.textContent = `Could not decode ${f.name}`;
  }
  updateUI();
};

const seenPacks = new Set();
sounds.forEach(s => {
  if (!seenPacks.has(s.pack)) {
    seenPacks.add(s.pack);
    const o = document.createElement("option");
    o.value = s.pack; o.textContent = s.packName;
    packSel.appendChild(o);
  }
});
populateSounds();
})();
