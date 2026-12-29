export function renderResultView({ result, mapName, locationName }) {
  if (!result) return;
  const shell = document.querySelector(".result-shell");
  shell.classList.toggle("kia", !result.extracted);
  document.querySelector("#resultEmblem").textContent = result.extracted ? "✓" : "×";
  document.querySelector("#resultTitle").textContent = result.extracted ? "EXTRACTION SUCCESS" : "KILLED IN ACTION";
  document.querySelector("#resultSummary").textContent = result.extracted
    ? `成功自 ${mapName} 撤離，帶回物資估值 $${result.gained}。`
    : `你在 ${locationName} 陣亡。安全箱內物資已保留。`;

  const renderItems = (container, entries, emptyLabel, itemClass) => {
    container.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement("div");
      empty.className = "result-empty";
      empty.textContent = emptyLabel;
      container.append(empty);
      return;
    }
    entries.forEach((item) => {
      const row = document.createElement("div");
      row.className = `result-item ${itemClass}`.trim();
      row.innerHTML = "<span></span><strong></strong>";
      row.querySelector("span").textContent = item.name;
      row.querySelector("strong").textContent = `$${item.value ?? 0}`;
      container.append(row);
    });
  };

  renderItems(
    document.querySelector("#resultGains"),
    result.extracted ? result.carried : [],
    result.extracted ? "未帶回戰利品" : `安全箱保留：${result.protected.map((item) => item.name).join("、") || "無"}`,
    ""
  );
  renderItems(
    document.querySelector("#resultLosses"),
    result.lost,
    result.extracted ? "無物品遺失" : "背包為空，沒有額外損失",
    "result-loss"
  );
}
