let onDropHandler = () => {};
let onDropError = () => {};

export function configureUi({ onDrop, onError }) {
  onDropHandler = onDrop ?? onDropHandler;
  onDropError = onError ?? onDropError;
}

export function makeButton(label, handler, { disabled = false, className = "small-button" } = {}) {
  const button = document.createElement("button");
  button.className = className;
  button.textContent = label;
  button.disabled = disabled;
  button.onclick = handler;
  return button;
}

export function appendSectionLabel(parent, text) {
  const label = document.createElement("div");
  label.className = "section-label";
  label.textContent = text;
  parent.append(label);
}

export function textLine(text) {
  const line = document.createElement("div");
  line.textContent = text;
  return line;
}

export function metricGrid(metrics) {
  const grid = document.createElement("div");
  grid.className = "metric-grid";
  metrics.forEach(([label, value]) => {
    const card = document.createElement("div");
    card.className = "metric-card";
    card.innerHTML = "<small></small><strong></strong>";
    card.querySelector("small").textContent = label;
    card.querySelector("strong").textContent = value;
    grid.append(card);
  });
  return grid;
}

export function statusMetric(label, current, max) {
  const wrapper = document.createElement("div");
  const metricType = label.toLowerCase().includes("hp") || label === "Head" || label === "Thorax" || label.includes("Arm") || label.includes("Leg") || label === "Stomach"
    ? "health"
    : label.toLowerCase().includes("hydration") ? "hydration"
      : label.toLowerCase().includes("energy") || label === "XP" ? "energy"
        : label.toLowerCase().includes("noise") ? "noise" : "default";
  wrapper.className = `status-metric status-${metricType}`;
  const copy = document.createElement("div");
  copy.className = "status-copy";
  copy.innerHTML = "<span></span><strong></strong>";
  copy.querySelector("span").textContent = label;
  copy.querySelector("strong").textContent = label === "Total HP" ? `${current}/${max}` : current;
  const bar = document.createElement("div");
  bar.className = "status-bar";
  const fill = document.createElement("span");
  fill.style.width = `${Math.max(0, Math.min(100, max ? current / max * 100 : current))}%`;
  bar.append(fill);
  wrapper.append(copy, bar);
  return wrapper;
}

export const itemPayloadMap = new WeakMap();
let hoveredElement = null;

export function getHoveredPayload() {
  return hoveredElement ? itemPayloadMap.get(hoveredElement) ?? null : null;
}

// ui.js
export function setDragSource(element, source) {
  itemPayloadMap.set(element, source);
  element.dataset.itemSource = "true";
  element.addEventListener("pointerenter", () => {
    hoveredElement = element;
  });
  element.addEventListener("pointerleave", () => {
    if (hoveredElement === element) hoveredElement = null;
  });
  element.draggable = true;
  element.classList.add("drag-source");
  element.addEventListener("dragstart", (event) => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", JSON.stringify(source));
  });
  element.addEventListener("dragend", () => {
    document.querySelectorAll(".drop-target-active").forEach((target) => target.classList.remove("drop-target-active"));
  });
}

export function setDropTarget(element, destination) {
  element.classList.add("drop-target");
  element.addEventListener("dragover", (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    element.classList.add("drop-target-active");
  });
  element.addEventListener("dragleave", (event) => {
    if (!element.contains(event.relatedTarget)) element.classList.remove("drop-target-active");
  });
  element.addEventListener("drop", (event) => {
    event.preventDefault();
    element.classList.remove("drop-target-active");
    try {
      const source = JSON.parse(event.dataTransfer.getData("text/plain"));
      onDropHandler(source, destination);
    } catch (error) {
      onDropError(error);
    }
  });
}

export function itemRow(item, actions = [], dragSource = null) {
  const row = document.createElement("div");
  row.className = "item-row";
  if (dragSource) setDragSource(row, dragSource);
  row.title = [
    item.category,
    item.weight !== undefined ? `${item.weight} kg` : null,
    item.armor ? `Armor ${item.armor}` : null,
    item.heal ? `Heal ${item.heal}` : null,
    item.hydrationRestore ? `Hydration +${item.hydrationRestore}` : null,
    item.energyRestore ? `Energy +${item.energyRestore}` : null
  ].filter(Boolean).join(" · ");
  const name = document.createElement("span");
  name.className = "item-name";
  name.textContent = item.name;
  const meta = document.createElement("span");
  meta.className = "item-meta";
//   meta.textContent = `$${item.value ?? 0}`;
  row.append(name, meta);
  if (actions.length) {
    const buttons = document.createElement("span");
    buttons.className = "item-actions";
    actions.forEach(({ label, handler, disabled }) => buttons.append(makeButton(label, handler, { disabled })));
    row.append(buttons);
  }
  return row;
}

export function inventoryGroup(title, entries, count, actionsForItem = null, dragSourceForItem = null, dropDestination = null, onDrop = null) {
  const group = document.createElement("section");
  group.className = "inventory-group";
  if (dropDestination) setDropTarget(group, dropDestination, onDrop);
  const heading = document.createElement("div");
  heading.className = "inventory-group-heading";
  heading.innerHTML = "<span></span><small></small>";
  heading.querySelector("span").textContent = title;
  heading.querySelector("small").textContent = count;
  const list = document.createElement("div");
  list.className = "item-list";
  if (!entries.length) list.textContent = "空";
  entries.forEach((item, index) => list.append(itemRow(
    item,
    actionsForItem?.(item, index) ?? [],
    dragSourceForItem?.(item, index) ?? null
  )));
  group.append(heading, list);
  return group;
}
