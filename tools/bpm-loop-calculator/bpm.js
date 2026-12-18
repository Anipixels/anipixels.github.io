(() => {
const PRESETS = {
  cozy:    { bpm: 108, num: 4, den: 4, bars: 8,  tail: 500 },
  boss:    { bpm: 148, num: 4, den: 4, bars: 16, tail: 350 },
  waltz:   { bpm: 96,  num: 3, den: 4, bars: 8,  tail: 600 },
  chase:   { bpm: 165, num: 7, den: 8, bars: 8,  tail: 250 },
  ambient: { bpm: 76,  num: 4, den: 4, bars: 4,  tail: 1200 },
};

const $ = id => document.getElementById(id);
const presetSel = $("bl-preset"), bpmIn = $("bl-bpm"), sigSel = $("bl-sig"), barsIn = $("bl-bars");
const tailIn = $("bl-tail"), rateSel = $("bl-rate");
const tapBtn = $("bl-tap"), playBtn = $("bl-play");
const metricsEl = $("bl-metrics"), tbodyEl = $("bl-tbody"), cv = $("bl-canvas"), ctx = cv.getContext("2d");
const engSel = $("bl-engine"), copyBtn = $("bl-copy"), codeEl = $("bl-code"), statusEl = $("bl-status");

let tapTimes = [];
let audioCtx = null;
let playing = false;
let timerId = null;
let curBeat = 0;

function getMetrics() {
  const bpm = Math.max(30, Math.min(300, +bpmIn.value || 120));
  const [num, den] = sigSel.value.split("/").map(Number);
  const bars = Math.max(1, Math.min(64, parseInt(barsIn.value, 10) || 8));
  const tailMs = Math.max(0, parseInt(tailIn.value, 10) || 0);
  const rate = parseInt(rateSel.value, 10) || 48000;
  const beatSec = (60 / bpm) * (4 / den);
  const barSec = beatSec * num;
  const loopSec = barSec * bars;
  return {
    bpm, num, den, bars, tailMs, rate,
    beatSec, barSec, loopSec,
    beatMs: beatSec * 1000,
    barMs: barSec * 1000,
    loopMs: loopSec * 1000,
    samples44: Math.round(loopSec * 44100),
    samples48: Math.round(loopSec * 48000),
    totalSamples: Math.round((loopSec + tailMs / 1000) * rate),
  };
}

function drawTimeline(m) {
  const w = cv.width, h = cv.height;
  ctx.fillStyle = "#0b101b"; ctx.fillRect(0, 0, w, h);
  const padL = 16, padR = 16, padT = 26, gridH = 92;
  const totalSec = m.loopSec + m.tailMs / 1000;
  const gw = w - padL - padR;
  const loopW = (m.loopSec / Math.max(0.001, totalSec)) * gw;

  if (m.tailMs > 0) {
    ctx.fillStyle = "rgba(251, 191, 36, 0.16)";
    ctx.fillRect(padL + loopW, padT, gw - loopW, gridH);
    ctx.strokeStyle = "#fbbf24"; ctx.setLineDash([4, 3]);
    ctx.strokeRect(padL + loopW, padT, gw - loopW, gridH);
    ctx.setLineDash([]);
  }

  ctx.fillStyle = "rgba(56, 189, 248, 0.10)";
  ctx.fillRect(padL, padT, loopW, gridH);
  ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 1.5;
  ctx.strokeRect(padL, padT, loopW, gridH);

  const totalBeats = m.bars * m.num;
  for (let b = 0; b <= totalBeats; b++) {
    const x = padL + (b / totalBeats) * loopW;
    const isBar = b % m.num === 0;
    ctx.strokeStyle = isBar ? "#6ee7b7" : "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = isBar ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + gridH); ctx.stroke();
    if (isBar && b < totalBeats && m.bars <= 16) {
      ctx.fillStyle = "#6ee7b7"; ctx.font = "bold 11px monospace";
      ctx.fillText(`B${b / m.num + 1}`, x + 4, padT + 14);
    }
  }

  if (playing) {
    const bx = padL + ((curBeat % totalBeats) / totalBeats) * loopW;
    ctx.fillStyle = "rgba(110, 231, 183, 0.35)";
    ctx.fillRect(bx, padT, Math.max(4, loopW / totalBeats), gridH);
  }

  ctx.fillStyle = "#cbd5e1"; ctx.font = "11px monospace";
  ctx.fillText(`Loop Seam: ${m.loopSec.toFixed(3)}s (${m.samples48.toLocaleString()} @ 48k)`, padL, h - 14);
  if (m.tailMs > 0) {
    ctx.fillStyle = "#fbbf24";
    ctx.fillText(`Tail-wrap +${m.tailMs}ms`, Math.max(padL + 280, padL + loopW - 90), padT - 8);
  }
}

function update() {
  const m = getMetrics();
  metricsEl.innerHTML =
    `<strong>1 Beat:</strong> ${m.beatMs.toFixed(2)} ms &nbsp;\u00b7&nbsp; ` +
    `<strong>1 Bar (${m.num}/${m.den}):</strong> ${m.barMs.toFixed(2)} ms &nbsp;\u00b7&nbsp; ` +
    `<strong>${m.bars}-Bar Loop:</strong> ${m.loopSec.toFixed(4)} s (${m.loopMs.toFixed(1)} ms)<br>` +
    `<strong>44.1 kHz:</strong> ${m.samples44.toLocaleString()} samples &nbsp;\u00b7&nbsp; ` +
    `<strong>48 kHz:</strong> ${m.samples48.toLocaleString()} samples &nbsp;\u00b7&nbsp; ` +
    `<strong>Render + Tail (${m.rate / 1000} kHz):</strong> ${m.totalSamples.toLocaleString()} samples`;

  tbodyEl.innerHTML = "";
  const shown = Math.min(m.bars, 16);
  for (let b = 0; b < shown; b++) {
    const startSec = b * m.barSec;
    const tr = document.createElement("tr");
    tr.style.borderBottom = "1px solid var(--line)";
    tr.innerHTML =
      `<td style="padding:7px 10px"><strong>Bar ${b + 1}</strong></td>` +
      `<td style="padding:7px 10px">${startSec.toFixed(3)} s</td>` +
      `<td style="padding:7px 10px">${(startSec * 1000).toFixed(1)} ms</td>` +
      `<td style="padding:7px 10px">${Math.round(startSec * 44100).toLocaleString()}</td>` +
      `<td style="padding:7px 10px">${Math.round(startSec * 48000).toLocaleString()}</td>`;
    tbodyEl.appendChild(tr);
  }

  drawTimeline(m);

  if (engSel.value === "godot") {
    codeEl.textContent =
`# Godot 4 BpmClockMath (${m.bpm} BPM, ${m.num}/${m.den}, ${m.bars} bars = ${m.loopSec.toFixed(4)}s)
var metrics := BpmClockMath.loop_metrics(${m.bpm.toFixed(1)}, ${m.bars}, ${m.num})
# loop_ms = ${m.loopMs.toFixed(1)}, samples_44100 = ${m.samples44}, samples_48000 = ${m.samples48}
var sync := BarSyncPlayer.new()
add_child(sync)
sync.play_loop(loop_stream, ${m.bpm.toFixed(1)}, ${m.bars}, ${m.num})`;
  } else {
    codeEl.textContent =
`// Unity C# AudioSettings.dspTime Bar Loop Scheduling (${m.bpm} BPM, ${m.num}/${m.den}, ${m.bars} bars)
const double loopSeconds = ${m.loopSec.toFixed(6)}; // ${m.samples48} samples @ 48kHz
double nextLoopDsp = AudioSettings.dspTime + 0.1;
srcA.PlayScheduled(nextLoopDsp);
srcB.PlayScheduled(nextLoopDsp + loopSeconds); // sample-accurate bar wrap`;
  }
}

function playClick(downbeat) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = downbeat ? 880 : 520;
    gain.gain.setValueAtTime(downbeat ? 0.18 : 0.09, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + 0.06);
  } catch {}
}

function stepMetronome() {
  if (!playing) return;
  const m = getMetrics();
  playClick(curBeat % m.num === 0);
  drawTimeline(m);
  curBeat++;
  timerId = setTimeout(stepMetronome, m.beatMs);
}

playBtn.onclick = () => {
  playing = !playing;
  clearTimeout(timerId);
  if (playing) {
    curBeat = 0;
    playBtn.textContent = "Stop Metronome";
    statusEl.textContent = "Playing bar-synced click preview";
    stepMetronome();
  } else {
    playBtn.textContent = "Play Metronome";
    statusEl.textContent = "Metronome stopped";
    update();
  }
};

tapBtn.onclick = () => {
  const now = performance.now();
  if (tapTimes.length && now - tapTimes[tapTimes.length - 1] > 2000) tapTimes = [];
  tapTimes.push(now);
  if (tapTimes.length > 6) tapTimes.shift();
  if (tapTimes.length >= 2) {
    const diffs = [];
    for (let i = 1; i < tapTimes.length; i++) diffs.push(tapTimes[i] - tapTimes[i - 1]);
    const avg = diffs.reduce((a, b) => a + b, 0) / diffs.length;
    bpmIn.value = String(Math.round(Math.max(40, Math.min(260, 60000 / avg)) * 10) / 10);
    statusEl.textContent = `Tap tempo: ${bpmIn.value} BPM`;
    update();
  } else {
    statusEl.textContent = "Tap again to measure BPM";
  }
};

presetSel.onchange = () => {
  const p = PRESETS[presetSel.value] || PRESETS.cozy;
  bpmIn.value = String(p.bpm);
  sigSel.value = `${p.num}/${p.den}`;
  barsIn.value = String(p.bars);
  tailIn.value = String(p.tail);
  update();
};
[bpmIn, sigSel, barsIn, tailIn, rateSel, engSel].forEach(el => { el.oninput = update; });
copyBtn.onclick = () => {
  navigator.clipboard?.writeText(codeEl.textContent).catch(() => {});
  statusEl.textContent = "Copied BPM loop math snippet";
};

update();
})();
