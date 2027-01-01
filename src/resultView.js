const EXP_MULTIPLIERS = {
  survived: { label: "撤離成功 (Survived)", factor: 1.5 },
  kia: { label: "陣亡／失蹤 (KIA/MIA)", factor: 0.75 },
  runThrough: { label: "匆匆逃離 (Run-Through)", factor: 0.5 },
  left: { label: "主動離場 (Left the Action)", factor: 0 }
};

function fmt(value, fallback = "--") {
  return value === undefined || value === null || value === "" ? fallback : String(value);
}

function resolveStatusKey(result) {
  if (result.statusKey && EXP_MULTIPLIERS[result.statusKey]) return result.statusKey;
  if (result.extracted) return "survived";
  if (result.reason === "disconnect") return "left";
  return "kia";
}

function createStatRow(label, value) {
  const row = document.createElement("div");
  row.className = "result-stat-row";
  const name = document.createElement("span");
  const data = document.createElement("strong");
  name.textContent = label;
  data.textContent = fmt(value);
  row.append(name, data);
  return row;
}

function createStatGroup(title, entries) {
  const section = document.createElement("section");
  section.className = "result-stat-group";
  const heading = document.createElement("h3");
  heading.textContent = title;
  const list = document.createElement("div");
  list.className = "result-stat-list";
  entries.forEach(([label, value]) => list.append(createStatRow(label, value)));
  section.append(heading, list);
  return section;
}

function renderKillsPage(container, summary, mapName) {
  const kills = Array.isArray(summary.kills) ? summary.kills : [];
  if (!kills.length) {
    const empty = document.createElement("div");
    empty.className = "result-empty";
    empty.textContent = "本場尚無確認擊殺紀錄（未實作欄位以 -- 顯示）。";
    container.append(empty);
    return;
  }

  const wrap = document.createElement("div");
  wrap.className = "result-table-wrap";
  const table = document.createElement("table");
  table.className = "result-kills-table";
  table.innerHTML = `
    <thead>
      <tr>
        <th>No.</th>
        <th>Map</th>
        <th>Time</th>
        <th>Name</th>
        <th>Level</th>
        <th>陣營</th>
        <th>使用武器</th>
        <th>致命部位</th>
      </tr>
    </thead>
    <tbody></tbody>
  `;
  const tbody = table.querySelector("tbody");
  kills.forEach((kill, index) => {
    const tr = document.createElement("tr");
    const cells = [
      index + 1,
      fmt(kill.map ?? mapName),
      fmt(kill.time),
      fmt(kill.name),
      fmt(kill.level),
      fmt(kill.faction),
      fmt(kill.weapon),
      fmt(kill.fatalPart)
    ];
    cells.forEach((val) => {
      const td = document.createElement("td");
      td.textContent = String(val);
      tr.append(td);
    });
    tbody.append(tr);
  });
  wrap.append(table);
  container.append(wrap);
}

function renderStatsPage(container, summary) {
  const health = summary.health ?? {};
  const search = summary.search ?? {};
  const combat = summary.combat ?? {};
  const accuracy = combat.shotsFired > 0
    ? `${Math.round((combat.shotsHit / combat.shotsFired) * 100)}%`
    : "--";

  const grid = document.createElement("div");
  grid.className = "result-stats-grid";
  grid.append(
    createStatGroup("Health", [
      ["最少受傷部位 (Body part least damage taken)", health.leastDamagedPart],
      ["總治療量 (Total amount of healing)", health.totalHealing ?? "--"],
      ["總補水量 (Total amount of rehydration)", health.totalRehydration ?? "--"],
      ["總能量攝取 (Total amount of energy intake)", health.totalEnergyIntake ?? "--"]
    ]),
    createStatGroup("Search", [
      ["移動距離 (Travel distance)", search.travelDistance],
      ["獲得盧布 / 資金 (Found rubles)", search.foundRubles],
      ["搜尋屍體數 (Searched bodies)", search.searchedBodies],
      ["配件 (Found attachments)", search.foundAttachments],
      ["彈藥 (Found projectiles)", search.foundProjectiles],
      ["食物 (Found foods)", search.foundFoods],
      ["鑰匙 (Found keys)", search.foundKeys],
      ["交換物 (Found barter items)", search.foundBarterItems],
      ["裝備 (Found equipment)", search.foundEquipment]
    ]),
    createStatGroup("Combat", [
      ["消耗彈藥數 (Ammo expended)", combat.shotsFired],
      ["命中數 (Hits)", combat.shotsHit],
      ["整體命中率 (Accuracy)", accuracy],
      ["最遠擊殺距離 (Longest kill)", combat.longestKillDistance],
      ["爆頭數 (Headshots)", combat.headshots],
      ["對肉體傷害 (Damage dealt to body)", combat.damageToBody],
      ["護甲吸收傷害 (Damage absorbed by armor)", combat.damageAbsorbedByArmor]
    ])
  );
  container.append(grid);
}

function renderExpPage(container, summary, result) {
  const exp = summary.exp ?? {};
  const statusKey = resolveStatusKey(result);
  const multiplier = EXP_MULTIPLIERS[statusKey] ?? EXP_MULTIPLIERS.kia;

  const killExp = Number.isFinite(exp.kills) ? exp.kills : null;
  const headshotBonus = Number.isFinite(exp.headshotBonus) ? exp.headshotBonus : null;
  const streakBonus = Number.isFinite(exp.streakBonus) ? exp.streakBonus : null;
  const lootExp = Number.isFinite(exp.loot) ? exp.loot : null;
  const exploreExp = Number.isFinite(exp.explore) ? exp.explore : null;
  const healExp = Number.isFinite(exp.heal) ? exp.heal : null;

  const baseParts = [killExp, headshotBonus, streakBonus, lootExp, exploreExp, healExp]
    .filter((v) => Number.isFinite(v));
  const baseTotal = baseParts.length ? baseParts.reduce((sum, v) => sum + v, 0) : null;
  const finalTotal = baseTotal !== null ? Math.round(baseTotal * multiplier.factor) : null;

  const wrap = document.createElement("div");
  wrap.className = "result-exp-wrap";
  wrap.append(
    createStatGroup("經驗值來源 (Experience Sources)", [
      ["擊殺經驗 (Kills)", killExp !== null ? `${killExp} EXP` : "--"],
      ["爆頭加成 (Headshot Bonus)", headshotBonus !== null ? `${headshotBonus} EXP` : "--"],
      ["連殺加成 (Kill Streak Bonus)", streakBonus !== null ? `${streakBonus} EXP` : "--"],
      ["搜刮經驗 (Looting)", lootExp !== null ? `${lootExp} EXP` : "--"],
      ["探索經驗 (Exploration)", exploreExp !== null ? `${exploreExp} EXP` : "--"],
      ["治療經驗 (Healing)", healExp !== null ? `${healExp} EXP` : "--"]
    ]),
    createStatGroup("撤離狀態倍率 (Status Multiplier)", [
      ["小計 (Base EXP)", baseTotal !== null ? `${baseTotal} EXP` : "--"],
      ["本場狀態", multiplier.label],
      ["狀態倍率", `${multiplier.factor}×`],
      ["結算總經驗 (Total EXP)", finalTotal !== null ? `${finalTotal} EXP` : "--"]
    ])
  );
  container.append(wrap);
}

export function renderResultView({ result, mapName, locationName, activePage = "kills", onPageChange }) {
  const shell = document.querySelector("#resultView .result-shell") ?? document.querySelector("#resultView");
  if (!result || !shell) return;

  shell.classList.toggle("kia", !result.extracted);

  const emblem = document.querySelector("#resultEmblem");
  if (emblem) emblem.textContent = result.extracted ? "✓" : "✕";
  const title = document.querySelector("#resultTitle");
  if (title) title.textContent = result.extracted ? "EXTRACTED · 撤離成功" : `KIA · 任務失敗`;
  const desc = document.querySelector("#resultSummary") ?? document.querySelector("#resultDescription");
  if (desc) desc.textContent = `${mapName} · ${locationName}`;

  let pageContainer = document.querySelector("#resultPages");
  if (!pageContainer) {
    pageContainer = document.createElement("div");
    pageContainer.id = "resultPages";
    const backBtn = document.querySelector("#backToHideout");
    if (backBtn?.parentElement) {
      backBtn.parentElement.insertBefore(pageContainer, backBtn);
    } else {
      shell.append(pageContainer);
    }
  }

  pageContainer.replaceChildren();

  const tabs = document.createElement("div");
  tabs.className = "tabs result-page-tabs";
  tabs.setAttribute("role", "tablist");
  [
    ["kills", "1. 擊殺名單 (Kills)"],
    ["stats", "2. 戰局數據 (Statistics)"],
    ["exp", "3. 經驗值結算 (EXP)"]
  ].forEach(([id, label]) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `tab-button${activePage === id ? " active" : ""}`;
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", String(activePage === id));
    btn.textContent = label;
    btn.addEventListener("click", () => {
      if (onPageChange) onPageChange(id);
      else renderResultView({ result, mapName, locationName, activePage: id });
    });
    tabs.append(btn);
  });

  const body = document.createElement("div");
  body.className = "result-page-body";
  const summary = result.missionSummary ?? {};

  if (activePage === "kills") renderKillsPage(body, summary, mapName);
  else if (activePage === "stats") renderStatsPage(body, summary);
  else renderExpPage(body, summary, result);

  pageContainer.append(tabs, body);
}