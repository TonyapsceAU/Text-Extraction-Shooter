export function renderOperatorStatus(container, { state, bodyParts, totalBodyHealth, totalBodyHp, statusMetric }) {
  container.replaceChildren();
  const total = document.createElement("div");
  total.className = "health-total-row";
  const totalLabel = document.createElement("span");
  totalLabel.textContent = "Total HP";
  const totalValue = document.createElement("strong");
  totalValue.textContent = `${totalBodyHealth()}/${totalBodyHp}`;
  total.append(totalLabel, totalValue);
  container.append(total, paperDollHealth(state, bodyParts));
  container.append(
    statusMetric("Hydration", state.hydration, 100),
    statusMetric("Energy", state.energy, 100),
    statusMetric("Noise", state.noise, Math.max(100, state.noise))
  );
  const conditions = document.createElement("div");
  conditions.className = "condition-list";
  conditions.textContent = state.conditions.length ? state.conditions.join(" · ") : "No active conditions";
  container.append(conditions);
}

function paperDollHealth(state, bodyParts) {
  const namespace = "http://www.w3.org/2000/svg";
  const shapes = {
    head: ["rect", { x: 69, y: 8, width: 42, height: 42, rx: 14 }],
    thorax: ["rect", { x: 51, y: 57, width: 78, height: 55, rx: 5 }],
    stomach: ["rect", { x: 51, y: 119, width: 78, height: 48, rx: 5 }],
    leftArm: ["rect", { x: 12, y: 59, width: 31, height: 106, rx: 6 }],
    rightArm: ["rect", { x: 137, y: 59, width: 31, height: 106, rx: 6 }],
    leftLeg: ["rect", { x: 54, y: 174, width: 34, height: 112, rx: 5 }],
    rightLeg: ["rect", { x: 92, y: 174, width: 34, height: 112, rx: 5 }]
  };
  const container = document.createElement("div");
  container.className = "paper-doll-health";
  const figure = document.createElementNS(namespace, "svg");
  figure.setAttribute("class", "paper-doll-figure");
  figure.setAttribute("viewBox", "0 0 180 294");
  figure.setAttribute("role", "img");
  figure.setAttribute("aria-label", "Paper doll body health");
  const list = document.createElement("div");
  list.className = "paper-doll-health-list";
  list.setAttribute("role", "list");

  bodyParts.forEach(([id, label, max]) => {
    const current = state.bodyHealth[id];
    const ratio = max > 0 ? current / max : 0;
    const healthClass = ratio > 0.66 ? "health-good" : ratio > 0.33 ? "health-warn" : "health-critical";
    const [shapeName, attributes] = shapes[id];
    const shape = document.createElementNS(namespace, shapeName);
    shape.classList.add("paper-doll-segment", healthClass);
    shape.setAttribute("aria-label", `${label}: ${current}/${max}`);
    Object.entries(attributes).forEach(([name, value]) => shape.setAttribute(name, String(value)));
    figure.append(shape);

    const row = document.createElement("div");
    row.className = "paper-doll-part";
    row.setAttribute("role", "listitem");
    const swatch = document.createElement("span");
    swatch.className = `paper-doll-swatch ${healthClass}`;
    const partLabel = document.createElement("span");
    partLabel.textContent = label;
    const value = document.createElement("strong");
    value.textContent = `${current}/${max}`;
    row.append(swatch, partLabel, value);
    list.append(row);
  });

  container.append(figure, list);
  return container;
}
