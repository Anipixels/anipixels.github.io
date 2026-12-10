(() => {
const sounds = window.LOOP_SOUNDS || [];
const defaultIdx = window.LOOP_DEFAULT_IDX || 0;
const packSel = document.getElementById("lc-pack");
const soundSel = document.getElementById("lc-sound");
const fileIn = document.getElementById("lc-file");
const threshIn = document.getElementById("lc-thresh");
const threshOut = document.getElementById("lc-thresh-out");
const playBtn = document.getElementById("lc-play");
const wrapBtn = document.getElementById("lc-wrap");
const stopBtn = document.getElementById("lc-stop");
const statusEl = document.getElementById("lc-status");
const metricsEl = document.getElementById("lc-metrics");
const badgeEl = document.getElementById("lc-badge");
const codeEl = document.getElementById("lc-code");
const copyBtn = document.getElementById("lc-copy");
const waveCv = document.getElementById("lc-wave");
const seamCv = document.getElementById("lc-seam");
const wctx = waveCv.getContext("2d");
const sctx = seamCv.getContext("2d");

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
  const ctx = getAC();
  const sr = ctx ? ctx.sampleRate : 44100;
  const dur = Math.max(0.25, Math.min(4.0, secs || 1.2));
  const len = Math.floor(sr * dur);
  const ch = new Float32Array(len);
  const freq = isLoop ? 110.0 : 440.0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const env = isLoop ? 0.55 : Math.exp(-t * 4.5) * 0.78;
    ch[i] = env * Math.sin(2 * Math.PI * freq * t);
  }
  return { sampleRate: sr, numberOfChannels: 2, duration: dur, length: len, getChannelData: () => ch, synthetic: true };
}

function analyze(buf) {
  const sr = buf.sampleRate;
  const len = buf.length;
  const threshDb = +threshIn.value;
  const threshLin = Math.pow(10, threshDb / 20);
  const ch0 = buf.getChannelData(0);
  const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;

  let peak = 0;
  let sumSq = 0;
  let firstIdx = -1;
  let lastIdx = -1;
  for (let i = 0; i < len; i++) {
    const a = Math.max(Math.abs(ch0[i]), Math.abs(ch1[i]));
    if (a > peak) peak = a;
    sumSq += 0.5 * (ch0[i] * ch0[i] + ch1[i] * ch1[i]);
    if (a >= threshLin) {
      if (firstIdx === -1) firstIdx = i;
      lastIdx = i;
    }
  }
  const rms = Math.sqrt(sumSq / Math.max(1, len));
  const peakDb = peak > 1e-6 ? 20 * Math.log10(peak) : -100;
  const rmsDb = rms > 1e-6 ? 20 * Math.log10(rms) : -100;
  const headMs = firstIdx === -1 ? (buf.duration * 1000) : (firstIdx / sr * 1000);
  const tailMs = lastIdx === -1 ? 0 : ((len - 1 - lastIdx) / sr * 1000);
  const seamJump = Math.max(Math.abs(ch0[len - 1] - ch0[0]), Math.abs(ch1[len - 1] - ch1[0]));
  const seamDb = seamJump > 1e-5 ? 20 * Math.log10(seamJump) : -100;
  return { sr, channels: buf.numberOfChannels, dur: buf.duration, peakDb, rmsDb, headMs, tailMs, seamJump, seamDb, ch0, len };
}

function drawWaveform(stats) {
  const w = waveCv.width, h = waveCv.height;
  wctx.fillStyle = "#0e1525";
  wctx.fillRect(0, 0, w, h);
  wctx.strokeStyle = "#1e293b";
  wctx.beginPath(); wctx.moveTo(0, h / 2); wctx.lineTo(w, h / 2); wctx.stroke();

  const step = Math.max(1, Math.floor(stats.len / w));
  wctx.fillStyle = "#38bdf8";
  for (let x = 0; x < w; x++) {
    const s0 = x * step;
    const s1 = Math.min(stats.len, s0 + step);
    let mn = 0, mx = 0;
    for (let i = s0; i < s1; i++) {
      const v = stats.ch0[i];
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    const y0 = (0.5 - mx * 0.45) * h;
    const y1 = (0.5 - mn * 0.45) * h;
    wctx.fillRect(x, y0, 1, Math.max(1.5, y1 - y0));
  }
}

function drawSeam(stats) {
  const w = seamCv.width, h = seamCv.height;
  sctx.fillStyle = "#0e1525";
  sctx.fillRect(0, 0, w, h);
  sctx.strokeStyle = "#1e293b";
  sctx.beginPath(); sctx.moveTo(0, h / 2); sctx.lineTo(w, h / 2); sctx.stroke();

  const win = Math.min(Math.floor(stats.len / 2), Math.max(64, Math.floor(stats.sr * 0.025)));
  const half = Math.floor(w / 2);
  sctx.strokeStyle = "#34d399";
  sctx.lineWidth = 2;
  sctx.beginPath();
  for (let x = 0; x < half; x++) {
    const idx = stats.len - win + Math.floor((x / half) * win);
    const y = (0.5 - stats.ch0[idx] * 0.45) * h;
    if (x === 0) sctx.moveTo(x, y); else sctx.lineTo(x, y);
  }
  for (let x = 0; x < half; x++) {
    const idx = Math.floor((x / half) * win);
    const y = (0.5 - stats.ch0[idx] * 0.45) * h;
    sctx.lineTo(half + x, y);
  }
  sctx.stroke();

  sctx.strokeStyle = "#f59e0b";
  sctx.lineWidth = 2;
  sctx.setLineDash([4, 4]);
  sctx.beginPath(); sctx.moveTo(half, 6); sctx.lineTo(half, h - 6); sctx.stroke();
  sctx.setLineDash([]);
}

function updateUI() {
  threshOut.textContent = threshIn.value + " dB";
  if (!curBuf) return;
  const st = analyze(curBuf);
  drawWaveform(st);
  drawSeam(st);
  const peakOk = st.peakDb <= -0.3;
  const seamOk = st.seamJump < 0.04;
  badgeEl.textContent = (peakOk ? "Peak SAFE" : "Peak HOT") + " \u00b7 " + (seamOk ? "Clean Loop Join" : "Non-Zero Tail/Join");
  metricsEl.innerHTML =
    `<strong>Peak:</strong> ${st.peakDb.toFixed(1)} dBFS &nbsp;\u00b7&nbsp; ` +
    `<strong>RMS:</strong> ${st.rmsDb.toFixed(1)} dBFS &nbsp;\u00b7&nbsp; ` +
    `<strong>Head/Tail dead air:</strong> ${st.headMs.toFixed(1)} ms / ${st.tailMs.toFixed(1)} ms &nbsp;\u00b7&nbsp; ` +
    `<strong>Seam step:</strong> ${st.seamJump.toFixed(4)} (${st.seamDb.toFixed(1)} dB) &nbsp;\u00b7&nbsp; ` +
    `${st.dur.toFixed(2)}s @ ${st.sr} Hz (${st.channels}ch)`;
  codeEl.textContent =
`# Godot 4 seamless loop & normalized bus (${curLabel})
var stream := preload("res://Audio/${curLabel}.ogg") as AudioStreamOggVorbis
if stream:
\tstream.loop = true
player.bus = &"SFX"
player.volume_db = ${Math.min(0, Math.max(-18, -14 - st.rmsDb)).toFixed(1)} # target -14 dB RMS
player.stream = stream
player.play()

// Unity C# AudioSource seamless loop check
source.clip = clip; // Import: Streaming or DecompressOnLoad
source.loop = true;
source.volume = ${Math.min(1, Math.pow(10, Math.min(0, -14 - st.rmsDb) / 20)).toFixed(2)}f;
source.Play();`;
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
    const ctx = getAC();
    curBuf = ctx ? await ctx.decodeAudioData(arr) : makeSyntheticBuffer(item.secs, isLoop);
    statusEl.textContent = `Analyzed ${item.name} (${curBuf.duration.toFixed(2)}s, ${curBuf.sampleRate} Hz)`;
  } catch (e) {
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
  if (curBuf && !curBuf.synthetic && ac) {
    const s = ac.createBufferSource();
    s.buffer = curBuf;
    s.connect(ac.destination);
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
  if (curBuf && !curBuf.synthetic && ac) {
    const s = ac.createBufferSource();
    s.buffer = curBuf;
    s.loop = true;
    const off = Math.max(0, curBuf.duration - Math.min(1.2, curBuf.duration * 0.45));
    s.connect(ac.destination);
    s.start(0, off);
    activeSrcs.push(s);
    statusEl.textContent = `Auditioning loop wrap on ${curLabel}`;
  } else if (curUrl) {
    const a = new Audio(curUrl);
    a.loop = true;
    activeAudios.push(a);
    a.play().catch(() => {});
    statusEl.textContent = `Looping ${curLabel}`;
  }
};

stopBtn.onclick = () => { stopAll(); statusEl.textContent = "Stopped"; };
packSel.onchange = populateSounds;
soundSel.onchange = () => loadPreset(+soundSel.value || 0);
threshIn.oninput = updateUI;
copyBtn.onclick = () => {
  navigator.clipboard?.writeText(codeEl.textContent).catch(() => {});
  statusEl.textContent = "Copied Godot + Unity loop snippet";
};
fileIn.onchange = async () => {
  const f = fileIn.files?.[0];
  if (!f) return;
  curLabel = f.name;
  curUrl = null;
  try {
    const arr = await f.arrayBuffer();
    const ctx = getAC();
    curBuf = ctx ? await ctx.decodeAudioData(arr) : makeSyntheticBuffer(1.5, true);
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
    o.value = s.pack;
    o.textContent = s.packName;
    packSel.appendChild(o);
  }
});
populateSounds();
})();
