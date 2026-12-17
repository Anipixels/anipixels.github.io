(() => {
const PRESETS = {
  dungeon: {
    soft: 15, boost: 0.35, hard: 25,
    rows: [
      { id: "potion_red", name: "Health Potion", rarity: "Common", weight: 65, min: 1, max: 3, pity: false },
      { id: "coin_pouch", name: "Gold Coins", rarity: "Common", weight: 20, min: 10, max: 35, pity: false },
      { id: "iron_sword", name: "Iron Sword", rarity: "Rare", weight: 10, min: 1, max: 1, pity: false },
      { id: "ruby_crown", name: "Ruby Crown", rarity: "Legendary", weight: 5, min: 1, max: 1, pity: true },
    ]
  },
  gacha: {
    soft: 45, boost: 0.60, hard: 60,
    rows: [
      { id: "scroll", name: "XP Scroll", rarity: "Common", weight: 82, min: 1, max: 2, pity: false },
      { id: "shield", name: "Knight Shield", rarity: "Rare", weight: 15, min: 1, max: 1, pity: false },
      { id: "star_blade", name: "Astral Blade", rarity: "Epic", weight: 2.2, min: 1, max: 1, pity: false },
      { id: "mythic_orb", name: "Mythic Relic", rarity: "Legendary", weight: 0.8, min: 1, max: 1, pity: true },
    ]
  },
  goblin: {
    soft: 20, boost: 0.25, hard: 35,
    rows: [
      { id: "bones", name: "Goblin Ear", rarity: "Common", weight: 60, min: 1, max: 2, pity: false },
      { id: "arrow", name: "Iron Arrows", rarity: "Uncommon", weight: 28, min: 3, max: 8, pity: false },
      { id: "key", name: "Rusty Key", rarity: "Rare", weight: 10, min: 1, max: 1, pity: false },
      { id: "crown", name: "Chieftain Ring", rarity: "Epic", weight: 2, min: 1, max: 1, pity: true },
    ]
  },
  fishing: {
    soft: 12, boost: 0.30, hard: 20,
    rows: [
      { id: "carp", name: "River Carp", rarity: "Common", weight: 68, min: 1, max: 1, pity: false },
      { id: "trout", name: "Golden Trout", rarity: "Rare", weight: 24, min: 1, max: 1, pity: false },
      { id: "pearl", name: "Lake Pearl", rarity: "Epic", weight: 6, min: 1, max: 1, pity: false },
      { id: "chest", name: "Sunken Chest", rarity: "Legendary", weight: 2, min: 1, max: 1, pity: true },
    ]
  }
};
const RARITY_COL = { Common: "#94a3b8", Uncommon: "#34d399", Rare: "#38bdf8", Epic: "#c084fc", Legendary: "#fbbf24" };

const $ = id => document.getElementById(id);
const presetSel = $("rl-preset"), softIn = $("rl-soft"), boostIn = $("rl-boost"), boostOut = $("rl-boost-out");
const hardIn = $("rl-hard"), rollsSel = $("rl-rolls"), seedIn = $("rl-seed");
const runBtn = $("rl-run"), oneBtn = $("rl-one"), addBtn = $("rl-add"), randBtn = $("rl-rand");
const rowsEl = $("rl-rows"), singleOut = $("rl-single-out"), summaryEl = $("rl-summary"), tbodyEl = $("rl-tbody");
const chartCv = $("rl-chart"), cctx = chartCv.getContext("2d");
const engSel = $("rl-engine"), copyBtn = $("rl-copy"), codeEl = $("rl-code"), statusEl = $("rl-status");

let rows = [];
let singleStreak = 0;

function mulberry32(a) {
  let t = a >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function renderRows() {
  rowsEl.innerHTML = "";
  rows.forEach((row, idx) => {
    const div = document.createElement("div");
    div.className = "controls";
    div.style.cssText = "padding:8px 0;border-bottom:1px solid var(--line);gap:8px";
    div.innerHTML =
      `<label class="field" style="flex:1 1 130px"><span>Item</span><input type="text" value="${row.name.replace(/"/g, "&quot;")}" data-k="name" aria-label="Row ${idx + 1} item name"></label>` +
      `<label class="field"><span>Rarity</span><select data-k="rarity" aria-label="Row ${idx + 1} rarity">` +
        ["Common", "Uncommon", "Rare", "Epic", "Legendary"].map(r => `<option${r === row.rarity ? " selected" : ""}>${r}</option>`).join("") +
      `</select></label>` +
      `<label class="field"><span>Weight</span><input type="number" min="0" step="0.5" value="${row.weight}" data-k="weight" style="width:76px" aria-label="Row ${idx + 1} weight"></label>` +
      `<label class="field"><span>Min</span><input type="number" min="1" step="1" value="${row.min}" data-k="min" style="width:60px" aria-label="Row ${idx + 1} min qty"></label>` +
      `<label class="field"><span>Max</span><input type="number" min="1" step="1" value="${row.max}" data-k="max" style="width:60px" aria-label="Row ${idx + 1} max qty"></label>` +
      `<label class="check"><input type="checkbox" data-k="pity"${row.pity ? " checked" : ""} aria-label="Row ${idx + 1} pity target"> Pity</label>` +
      `<button type="button" class="btn btn-ghost" data-del="${idx}" aria-label="Remove row ${idx + 1}" style="min-height:38px;padding:6px 10px">Remove</button>`;
    div.querySelectorAll("[data-k]").forEach(inp => {
      inp.oninput = () => {
        const k = inp.dataset.k;
        if (k === "pity") row.pity = inp.checked;
        else if (k === "weight") row.weight = Math.max(0, +inp.value || 0);
        else if (k === "min") { row.min = Math.max(1, parseInt(inp.value, 10) || 1); row.max = Math.max(row.min, row.max); }
        else if (k === "max") row.max = Math.max(row.min, parseInt(inp.value, 10) || row.min);
        else row[k] = inp.value;
        runSimulation();
      };
    });
    div.querySelector("[data-del]").onclick = () => {
      if (rows.length <= 1) return;
      rows.splice(idx, 1);
      renderRows();
      runSimulation();
    };
    rowsEl.appendChild(div);
  });
}

function rollOnce(rng, streak, soft, boost, hard) {
  const active = rows.filter(r => r.weight > 0);
  if (!active.length) return null;
  const pTargets = active.filter(r => r.pity);
  if (hard > 0 && pTargets.length && streak + 1 >= hard) {
    let t = pTargets.reduce((a, b) => a + b.weight, 0);
    let pick = rng() * t, acc = 0, ch = pTargets[pTargets.length - 1];
    for (const r of pTargets) { acc += r.weight; if (pick <= acc) { ch = r; break; } }
    const qty = ch.min + Math.floor(rng() * (ch.max - ch.min + 1));
    return { row: ch, qty, forced: true };
  }
  const mult = (streak + 1 >= soft && boost > 0) ? 1 + (streak + 2 - soft) * boost : 1;
  let total = 0;
  for (const r of active) total += r.weight * (r.pity ? mult : 1);
  let pick = rng() * total, acc = 0, ch = active[active.length - 1];
  for (const r of active) { acc += r.weight * (r.pity ? mult : 1); if (pick <= acc) { ch = r; break; } }
  const qty = ch.min + Math.floor(rng() * (ch.max - ch.min + 1));
  return { row: ch, qty, forced: false };
}

function drawPityCurve(soft, boost, hard) {
  const w = chartCv.width, h = chartCv.height;
  cctx.fillStyle = "#0e1525"; cctx.fillRect(0, 0, w, h);
  const padL = 44, padR = 16, padT = 18, padB = 28;
  const gw = w - padL - padR, gh = h - padT - padB;
  cctx.strokeStyle = "#1e293b"; cctx.lineWidth = 1;
  for (let p = 0; p <= 1; p += 0.25) {
    const y = padT + gh * (1 - p);
    cctx.beginPath(); cctx.moveTo(padL, y); cctx.lineTo(w - padR, y); cctx.stroke();
    cctx.fillStyle = "#94a3b8"; cctx.font = "11px monospace"; cctx.fillText(Math.round(p * 100) + "%", 6, y + 4);
  }
  const active = rows.filter(r => r.weight > 0);
  const baseTot = active.reduce((a, b) => a + b.weight, 0) || 1;
  const pityBase = active.filter(r => r.pity).reduce((a, b) => a + b.weight, 0);
  const baseP = pityBase / baseTot;
  const maxN = Math.max(10, hard > 0 ? hard : Math.max(30, soft + 20));

  // Pure RNG cumulative chance: 1 - (1 - p)^n
  cctx.strokeStyle = "#64748b"; cctx.lineWidth = 2; cctx.setLineDash([4, 4]);
  cctx.beginPath();
  for (let n = 1; n <= maxN; n++) {
    const prob = 1 - Math.pow(1 - baseP, n);
    const x = padL + ((n - 1) / Math.max(1, maxN - 1)) * gw;
    const y = padT + (1 - prob) * gh;
    if (n === 1) cctx.moveTo(x, y); else cctx.lineTo(x, y);
  }
  cctx.stroke(); cctx.setLineDash([]);

  // With Soft + Hard Pity cumulative chance
  cctx.strokeStyle = "#6ee7b7"; cctx.lineWidth = 2.5;
  cctx.beginPath();
  let surv = 1.0;
  for (let n = 1; n <= maxN; n++) {
    let pN = baseP;
    if (hard > 0 && pityBase > 0 && n >= hard) pN = 1.0;
    else if (n >= soft && boost > 0 && pityBase > 0) {
      const m = 1 + (n - soft + 1) * boost;
      pN = (pityBase * m) / (baseTot - pityBase + pityBase * m);
    }
    surv *= (1 - pN);
    const cum = 1 - surv;
    const x = padL + ((n - 1) / Math.max(1, maxN - 1)) * gw;
    const y = padT + (1 - cum) * gh;
    if (n === 1) cctx.moveTo(x, y); else cctx.lineTo(x, y);
  }
  cctx.stroke();
  cctx.fillStyle = "#cbd5e1"; cctx.font = "11px monospace";
  cctx.fillText(`Roll 1..${maxN} (Green: Soft/Hard Pity, Dashed: Pure RNG)`, padL, h - 8);
}

function updateCode(soft, boost, hard) {
  if (engSel.value === "godot") {
    const lines = rows.filter(r => r.weight > 0).map(r =>
      `table.add_entry(LootTablePreset.make(${JSON.stringify(r.id || r.name.toLowerCase().replace(/[^a-z0-9]+/g, "_"))}, ${JSON.stringify(r.name)}, ${JSON.stringify(r.rarity.toLowerCase())}, ${r.weight.toFixed(1)}, ${r.min}, ${r.max}, ${r.pity ? "true" : "false"}))`
    ).join("\n");
    codeEl.textContent =
`# Godot 4 PityLootTable (${rollsSel.value} rolls verified)
var table := PityLootTable.new()
table.set_seed(${parseInt(seedIn.value, 10) || 202612})
table.soft_pity_start = ${soft}
table.soft_pity_boost = ${boost.toFixed(2)}
table.hard_pity_rolls = ${hard}
${lines}`;
  } else {
    const lines = rows.filter(r => r.weight > 0).map(r =>
      `    new LootEntry(${JSON.stringify(r.name)}, ${r.weight.toFixed(1)}f, ${r.min}, ${r.max}, pityTarget: ${r.pity ? "true" : "false"}),`
    ).join("\n");
    codeEl.textContent =
`// Unity C# Weighted Loot + Soft/Hard Pity
var table = new PityLootTable(softPityStart: ${soft}, softBoost: ${boost.toFixed(2)}f, hardPity: ${hard});
table.SetEntries(new[] {
${lines}
});`;
  }
}

function runSimulation() {
  const soft = Math.max(1, parseInt(softIn.value, 10) || 15);
  const boost = Math.max(0, +boostIn.value || 0);
  const hard = Math.max(0, parseInt(hardIn.value, 10) || 0);
  const nRolls = Math.max(100, parseInt(rollsSel.value, 10) || 10000);
  const seed = parseInt(seedIn.value, 10) || 202612;
  boostOut.textContent = "+" + Math.round(boost * 100) + "%/roll";

  const rng = mulberry32(seed);
  const counts = new Map(), qtys = new Map();
  rows.forEach(r => { counts.set(r, 0); qtys.set(r, 0); });
  let streak = 0, maxDry = 0, pityForced = 0;

  for (let i = 0; i < nRolls; i++) {
    const res = rollOnce(rng, streak, soft, boost, hard);
    if (!res) break;
    counts.set(res.row, (counts.get(res.row) || 0) + 1);
    qtys.set(res.row, (qtys.get(res.row) || 0) + res.qty);
    if (res.forced) pityForced++;
    if (res.row.pity) streak = 0;
    else streak++;
    if (streak > maxDry) maxDry = streak;
  }

  const totW = rows.reduce((a, b) => a + b.weight, 0) || 1;
  tbodyEl.innerHTML = "";
  let pityDrops = 0;
  rows.forEach(r => {
    const c = counts.get(r) || 0;
    const q = qtys.get(r) || 0;
    if (r.pity) pityDrops += c;
    const tr = document.createElement("tr");
    tr.style.borderBottom = "1px solid var(--line)";
    tr.innerHTML =
      `<td style="padding:8px 10px"><strong>${r.name}</strong>${r.pity ? " *" : ""}</td>` +
      `<td style="padding:8px 10px;color:${RARITY_COL[r.rarity] || "#f1f2f6"}">${r.rarity}</td>` +
      `<td style="padding:8px 10px">${((r.weight / totW) * 100).toFixed(2)}%</td>` +
      `<td style="padding:8px 10px"><strong>${((c / nRolls) * 100).toFixed(2)}%</strong></td>` +
      `<td style="padding:8px 10px">${c.toLocaleString()}</td>` +
      `<td style="padding:8px 10px">${q.toLocaleString()}</td>`;
    tbodyEl.appendChild(tr);
  });

  summaryEl.innerHTML =
    `<strong>Simulated:</strong> ${nRolls.toLocaleString()} rolls &nbsp;\u00b7&nbsp; ` +
    `<strong>Max dry streak:</strong> ${maxDry} ${hard > 0 ? `(ceiling ${hard})` : ""} &nbsp;\u00b7&nbsp; ` +
    `<strong>Hard pity triggers:</strong> ${pityForced.toLocaleString()} &nbsp;\u00b7&nbsp; ` +
    `<strong>Effective pity-target rate:</strong> ${((pityDrops / nRolls) * 100).toFixed(2)}%`;

  drawPityCurve(soft, boost, hard);
  updateCode(soft, boost, hard);
}

function loadPreset(key) {
  const p = PRESETS[key] || PRESETS.dungeon;
  softIn.value = String(p.soft);
  boostIn.value = String(p.boost);
  hardIn.value = String(p.hard);
  rows = p.rows.map(r => ({ ...r }));
  singleStreak = 0;
  renderRows();
  runSimulation();
}

presetSel.onchange = () => loadPreset(presetSel.value);
[softIn, boostIn, hardIn, rollsSel, seedIn, engSel].forEach(el => { el.oninput = runSimulation; });
runBtn.onclick = runSimulation;
randBtn.onclick = () => { seedIn.value = String(Math.floor(100000 + Math.random() * 899999)); runSimulation(); };
addBtn.onclick = () => {
  rows.push({ id: "new_drop_" + (rows.length + 1), name: "Bonus Gem", rarity: "Rare", weight: 5, min: 1, max: 1, pity: false });
  renderRows(); runSimulation();
};
oneBtn.onclick = () => {
  const soft = Math.max(1, parseInt(softIn.value, 10) || 15);
  const boost = Math.max(0, +boostIn.value || 0);
  const hard = Math.max(0, parseInt(hardIn.value, 10) || 0);
  const res = rollOnce(Math.random, singleStreak, soft, boost, hard);
  if (!res) return;
  if (res.row.pity) singleStreak = 0; else singleStreak++;
  singleOut.textContent = `Dropped ${res.qty}x ${res.row.name} (${res.row.rarity})${res.forced ? " [HARD PITY!]" : ""} — current dry streak: ${singleStreak}`;
};
copyBtn.onclick = () => {
  navigator.clipboard?.writeText(codeEl.textContent).catch(() => {});
  statusEl.textContent = "Copied loot table code";
};

loadPreset("dungeon");
})();
