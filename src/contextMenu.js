export function createContextMenu() {
  const menu = document.createElement("div");
  menu.className = "item-context-menu";
  menu.hidden = true;
  menu.setAttribute("role", "menu");
  document.body.append(menu);

  const close = () => {
    menu.hidden = true;
    menu.replaceChildren();
  };

  document.addEventListener("click", (e) => {
    if (!menu.hidden && !menu.contains(e.target)) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !menu.hidden) close();
  });
  window.addEventListener("scroll", close, true);

  return {
    open(x, y, actions) {
      menu.replaceChildren();
      actions.forEach((act) => {
        if (act.separator) {
          const hr = document.createElement("div");
          hr.className = "context-sep";
          menu.append(hr);
          return;
        }
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = act.danger ? "danger" : "";
        btn.textContent = act.label;
        btn.disabled = Boolean(act.disabled);
        btn.addEventListener("click", () => {
          close();
          act.onClick?.();
        });
        menu.append(btn);
      });
      menu.hidden = false;
      const pad = 8;
      const rect = menu.getBoundingClientRect();
      const left = Math.min(window.innerWidth - rect.width - pad, Math.max(pad, x));
      const top = Math.min(window.innerHeight - rect.height - pad, Math.max(pad, y));
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
    },
    close
  };
}