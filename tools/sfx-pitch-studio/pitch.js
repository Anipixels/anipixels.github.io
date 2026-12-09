(() => {
const sounds = window.PITCH_SOUNDS || [];
const packSel = document.getElementById("sp-pack");
const soundSel = document.getElementById("sp-sound");
const semiIn = document.getElementById("sp-semi");
const jitterIn = document.getElementById("sp-jitter");
const volIn = document.getElementById("sp-vol");
const playBtn = document.getElementById("sp-play");
const burstBtn = document.getElementById("sp-burst");
const stopBtn = document.getElementById("sp-stop");
const semiOut = document.getElementById("sp-semi-out");
const jitterOut = document.getElementById("sp-jitter-out");
const volOut = document.getElementById("sp-vol-out");
const statusEl = document.getElementById("sp-status");
const codeEl = document.getElementById("sp-code");
const copyBtn = document.getElementById("sp-copy");
const canvas = document.getElementById("sp-viz");
const ctx = canvas.getContext("2d");

let curExt = (new Audio().canPlayType('audio/ogg; codecs="vorbis"') ? ".ogg" : ".mp3");
let burstTimers = [];
let activeAudios = [];
let curTake = 1.0;

function drawBars(rate, db) {
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0e1525";
  ctx.fillRect(0, 0, w, h);
  const bars = 28;
  const bw = (w - 32) / bars;
  const amp = Math.max(0.15, Math.min(1.0, Math.pow(10, db / 20)));
  for (let i = 0; i < bars; i++) {
    const phase = (i / bars) * Math.PI * 2;
    const bh = Math.max(8, (0.3 + 0.65 * Math.abs(Math.sin(phase * rate + rate))) * (h - 28) * amp);
    ctx.fillStyle = i % 2 === 0 ? "#38bdf8" : "#6ee7b7";
    ctx.fillRect(16 + i * bw + 2, (h - bh) / 2, Math.max(4, bw - 5), bh);
  }
}

function updateCode() {
  const item = sounds[+soundSel.value || 0] || { name: "click_soft_01", pack: "crisp-ui" };
  const semi = +semiIn.value;
  const jit = +jitterIn.value / 100;
  const db = +volIn.value;
  const baseRate = Math.pow(2, semi / 12);
  const pMin = Math.max(0.4, baseRate * (1 - jit)).toFixed(2);
  const pMax = Math.min(2.5, baseRate * (1 + jit)).toFixed(2);
  semiOut.textContent = (semi > 0 ? "+" : "") + semi + " st (" + baseRate.toFixed(2) + "x)";
  jitterOut.textContent = "±" + jitterIn.value + "%";
  volOut.textContent = db + " dB";
  codeEl.textContent =
`# Godot 4 AudioStreamRandomizer (${item.name})
var rnd := AudioStreamRandomizer.new()
rnd.add_stream(0, preload("res://SFX/${item.name}.ogg"))
rnd.playback_mode = AudioStreamRandomizer.PLAYBACK_RANDOM_NO_REPEATS
rnd.random_pitch = ${(1 + jit).toFixed(2)} # center ${(baseRate).toFixed(2)}x
rnd.random_volume_offset_db = ${Math.abs(db).toFixed(1)}

# Unity C# AudioSource range (${pMin}x .. ${pMax}x)
source.pitch = Random.Range(${pMin}f, ${pMax}f);
source.PlayOneShot(clip, ${Math.pow(10, db / 20).toFixed(2)}f);`;
  drawBars(curTake, db);
}

function populateSounds() {
  const pack = packSel.value;
  soundSel.innerHTML = "";
  sounds.forEach((s, idx) => {
    if (pack !== "all" && s.pack !== pack) return;
    const o = document.createElement("option");
    o.value = String(idx);
    o.textContent = s.packName + " / " + s.name + " (" + s.secs.toFixed(2) + "s)";
    soundSel.appendChild(o);
  });
  updateCode();
}

function stopAll() {
  burstTimers.forEach(clearTimeout);
  burstTimers = [];
  activeAudios.forEach(a => { try { a.pause(); a.src = ""; } catch {} });
  activeAudios = [];
}

function playOne(applyJitter) {
  const item = sounds[+soundSel.value || 0];
  if (!item) return;
  const semi = +semiIn.value;
  const jit = applyJitter ? (+jitterIn.value / 100) : 0;
  const db = +volIn.value;
  const baseRate = Math.pow(2, semi / 12);
  const delta = jit > 0 ? (Math.random() * 2 - 1) * jit : 0;
  const rate = Math.max(0.35, Math.min(3.0, baseRate * (1 + delta)));
  curTake = rate;
  const a = new Audio(item.src + curExt);
  a.volume = Math.max(0.05, Math.min(1.0, Math.pow(10, db / 20)));
  if ("preservesPitch" in a) a.preservesPitch = false;
  if ("mozPreservesPitch" in a) a.mozPreservesPitch = false;
  if ("webkitPreservesPitch" in a) a.webkitPreservesPitch = false;
  a.playbackRate = rate;
  activeAudios.push(a);
  a.onended = () => { activeAudios = activeAudios.filter(x => x !== a); };
  a.play().catch(() => {});
  drawBars(rate, db);
  statusEl.textContent = `Played ${item.name} at ${rate.toFixed(2)}x (${db} dB)`;
}

playBtn.onclick = () => { stopAll(); playOne(false); };
burstBtn.onclick = () => {
  stopAll();
  for (let i = 0; i < 4; i++) {
    burstTimers.push(setTimeout(() => playOne(true), i * 190));
  }
};
stopBtn.onclick = () => { stopAll(); statusEl.textContent = "Stopped"; };
packSel.onchange = populateSounds;
soundSel.onchange = updateCode;
semiIn.oninput = updateCode;
jitterIn.oninput = updateCode;
volIn.oninput = updateCode;
copyBtn.onclick = () => {
  navigator.clipboard?.writeText(codeEl.textContent).catch(() => {});
  statusEl.textContent = "Copied Godot + Unity snippet";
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
statusEl.textContent = `Ready (${sounds.length} sampler sounds loaded)`;
})();
