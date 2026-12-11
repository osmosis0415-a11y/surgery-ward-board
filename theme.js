// Night-Shift (dark) and Daylight Ward (light) theme toggle, applied before first paint.
(() => {
  "use strict";
  const key = "surgery-theme-v1";
  const root = document.documentElement;
  const preferred = () => {
    try {
      const saved = localStorage.getItem(key);
      if (saved === "night" || saved === "day") return saved;
    } catch {}
    return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "day";
  };
  function apply(theme) {
    root.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "night" ? "#0f172a" : "#133444");
    const btn = document.getElementById("theme-toggle");
    if (btn) {
      btn.textContent = theme === "night" ? "Daylight mode" : "Night mode";
      btn.setAttribute("aria-pressed", String(theme === "night"));
    }
  }
  apply(preferred());
  function mount() {
    const header = document.querySelector("header");
    if (!header || document.getElementById("theme-toggle")) return;
    const btn = document.createElement("button");
    btn.id = "theme-toggle";
    btn.type = "button";
    btn.className = "theme-toggle";
    btn.onclick = () => {
      const next = root.dataset.theme === "night" ? "day" : "night";
      try { localStorage.setItem(key, next); } catch {}
      apply(next);
    };
    const target = header.querySelector(".header-nav") || header;
    target.append(" ", btn);
    apply(root.dataset.theme || preferred());
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, {once:true});
  else mount();
})();
