export function renderMissionView({ board, state, storyQuests, npcs, tasks, vendors, items, makeButton, textLine, beginStoryQuest, completeStoryStage, deliverTask }) {
  board.replaceChildren();
  const tabs = document.createElement("div");
  tabs.className = "tabs sub-tabs";
  [["tasks", "Tasks"], ["story", "Story Quests"]].forEach(([id, label]) => {
    const tab = makeButton(label, () => { state.selectedStoryTab = id; renderMissionView({ board, state, storyQuests, npcs, tasks, vendors, items, makeButton, textLine, beginStoryQuest, completeStoryStage, deliverTask }); }, { className: `tab-button${state.selectedStoryTab === id ? " active" : ""}` });
    tab.setAttribute("role", "tab");
    tabs.append(tab);
  });
  board.append(tabs);
  if (state.selectedStoryTab === "story") {
    storyQuests.forEach((quest) => {
      const npc = npcs.find((entry) => entry.id === quest.npcId);
      const progress = state.storyQuests[quest.id];
      const locked = Boolean(quest.requiresQuest && !state.storyQuests[quest.requiresQuest]?.completed);
      const stage = quest.stages[progress?.stageIndex ?? 0];
      const count = stage ? state.stash.filter((item) => item.id === stage.objective.itemId).length : 0;
      const card = document.createElement("article");
      card.className = `task-card npc-card story-quest-card story-${quest.branch === "main" ? "main" : "side"}`;
      const identity = document.createElement("div");
      identity.className = "story-npc-identity";
      identity.innerHTML = "<strong></strong><span></span>";
      identity.querySelector("strong").textContent = npc?.name ?? "NPC";
      identity.querySelector("span").textContent = `${npc?.role ?? "人物"} · ${quest.branch === "main" ? "主線" : "支線"}`;
      card.append(identity);
      const profile = document.createElement("div");
      profile.className = "story-npc-profile";
      profile.innerHTML = "<b></b><span></span>";
      profile.querySelector("b").textContent = npc?.faction ?? "中立";
      profile.querySelector("span").textContent = npc?.profile ?? "";
      card.append(profile);
      const reputation = document.createElement("div");
      reputation.className = "story-reputation";
      const reputationValue = document.createElement("strong");
      reputationValue.textContent = `好感度 ${state.npcReputation[quest.npcId] ?? 0}`;
      reputation.append(reputationValue, document.createTextNode(` · ${npc?.greeting ?? ""}`));
      card.append(reputation);
      const title = document.createElement("div");
      title.className = "story-quest-title";
      const status = progress?.completed ? "已完成" : progress?.accepted ? (stage?.title ?? "完成") : locked ? "尚未解鎖" : "可承接";
      title.innerHTML = "<strong></strong><em></em>";
      title.querySelector("strong").textContent = quest.title;
      title.querySelector("em").textContent = status;
      card.append(title);
      if (progress?.accepted && !progress.completed && stage) {
        const objectiveName = items.find((item) => item.id === stage.objective.itemId)?.name ?? stage.objective.itemId;
        const dialogue = document.createElement("blockquote");
        dialogue.className = "story-dialogue";
        dialogue.textContent = `「${stage.dialogue}」`;
        card.append(dialogue);
        const objective = document.createElement("div");
        objective.className = "story-objective";
        objective.innerHTML = "<span>目標</span><u></u><strong></strong>";
        objective.querySelector("u").textContent = `${objectiveName} ×${stage.objective.count}`;
        objective.querySelector("strong").textContent = `Stash ${Math.min(count, stage.objective.count)}/${stage.objective.count}`;
        card.append(objective);
        card.append(makeButton(count >= stage.objective.count ? "交付並繼續" : "等待戰利品", () => completeStoryStage(quest.id), { disabled: count < stage.objective.count, className: "primary-button story-action" }));
      } else if (progress?.completed) {
        const completed = document.createElement("div");
        completed.className = "story-completed";
        completed.textContent = "任務鏈已完成。";
        card.append(completed);
      } else {
        card.append(makeButton(locked ? "完成前置主線以解鎖" : "與 NPC 對話／承接", () => beginStoryQuest(quest.id), { disabled: locked, className: "primary-button story-action" }));
      }
      board.append(card);
    });
    return;
  }
  tasks.forEach((task) => {
    const delivered = state.missions[task.id]?.delivered;
    const currentCount = state.stash.filter((item) => item.id === task.itemId).length;
    const vendor = vendors.find((entry) => entry.id === task.vendorId);
    const card = document.createElement("article");
    card.className = "task-card";
    const description = document.createElement("p");
    description.textContent = task.description;
    const progress = document.createElement("div");
    progress.className = "task-progress";
    progress.textContent = `${items.find((item) => item.id === task.itemId)?.name}：${Math.min(currentCount, task.count)} / ${task.count} · 獎勵 $${task.rewardCredits} + 聲望 ${task.reputation}`;
    card.append(textLine(`${vendor?.name ?? "商人"} · ${task.title}`), description, progress, makeButton(delivered ? "已交付" : "交付委託", () => deliverTask(task.id), { disabled: delivered || currentCount < task.count, className: "primary-button" }));
    board.append(card);
  });
}
