/* ==========================================================================
   sarangrahan — Lightweight Global Command Palette (Ctrl/Cmd + K)
   Zero dependencies, works across index.html, music.html, and acca.html.
   ========================================================================== */
(function () {
  "use strict";

  const isMac = /mac/i.test(navigator.platform || navigator.userAgent || "");
  const shortcutLabel = isMac ? "⌘K" : "Ctrl K";

  function safeSet(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch {
      /* ignore */
    }
  }

  function applyThemeToggle() {
    const btn = document.getElementById("theme-toggle");
    if (btn) {
      btn.click();
      return;
    }
    const root = document.documentElement;
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    safeSet("sr-theme", next);
  }

  function applyAccent(accent) {
    document.documentElement.setAttribute("data-accent", accent);
    safeSet("sr-accent", accent);
    document.querySelectorAll("[data-accent-pick]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-accent-pick") === accent));
    });
  }

  const commands = [
    { group: "Go to", label: "Home — Portfolio", hint: "index.html", run: () => (location.href = "index.html") },
    { group: "Go to", label: "Selected Work", hint: "#work", run: () => (location.href = "index.html#work") },
    { group: "Go to", label: "Fun Corner (Pixel Pad, Tic-Tac-Toe, Synth)", hint: "#playground", run: () => (location.href = "index.html#playground") },
    { group: "Go to", label: "sarangrahan Radio (Music Player)", hint: "music.html", run: () => (location.href = "music.html") },
    { group: "Go to", label: "Live TV (Free-to-Air IPTV)", hint: "tv.html", run: () => (location.href = "tv.html") },
    { group: "Go to", label: "Focus Room (Pomodoro + Ambient)", hint: "focus.html", run: () => (location.href = "focus.html") },
    { group: "Go to", label: "ACCA Fun Lab", hint: "acca.html", run: () => (location.href = "acca.html") },
    { group: "Go to", label: "Spot the Audit Red Flag", hint: "ACCA", run: () => (location.href = "acca.html#audit-game") },
    { group: "Go to", label: "Balance the Sheet Puzzle", hint: "ACCA", run: () => (location.href = "acca.html#balance-puzzle") },
    { group: "Go to", label: "Excel Shortcut Speed Trainer", hint: "ACCA", run: () => (location.href = "acca.html#excel-trainer") },
    { group: "Go to", label: "10-Key Numpad Speed Test", hint: "ACCA", run: () => (location.href = "acca.html#numpad-test") },
    { group: "Go to", label: "GitHub Profile", hint: "↗", run: () => window.open("https://github.com/sarangrahan", "_blank", "noopener,noreferrer") },
    { group: "Theme", label: "Toggle Light / Dark Theme", hint: "T", run: applyThemeToggle },
    { group: "Theme", label: "Accent Vibe: Citrus", hint: "Orange", run: () => applyAccent("citrus") },
    { group: "Theme", label: "Accent Vibe: Mint", hint: "Green", run: () => applyAccent("mint") },
    { group: "Theme", label: "Accent Vibe: Berry", hint: "Lavender", run: () => applyAccent("berry") },
    { group: "Theme", label: "Accent Vibe: Retro", hint: "Gold", run: () => applyAccent("retro") },
  ];

  /* ------------------------------------------------------------------------
     Shared Apps Dropdown Menu (single source of truth across ALL 5 pages)
     Clean, zero bottom-bar collision, works identically on desktop & mobile.
     ------------------------------------------------------------------------ */
  const headerActions = document.querySelector(".header-actions");
  if (headerActions && !document.getElementById("apps-menu-btn")) {
    const file = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    const appLinks = [
      { href: "index.html", icon: "⌂", label: "Home", desc: "Landing & Arcade", match: ["", "index.html"] },
      { href: "music.html", icon: "♪", label: "Radio", desc: "Music & Lyrics", match: ["music.html"] },
      { href: "tv.html", icon: "📺", label: "Live TV", desc: "Free-to-Air IPTV", match: ["tv.html"] },
      { href: "focus.html", icon: "☕", label: "Focus Room", desc: "Pomodoro & Audio", match: ["focus.html"] },
      { href: "acca.html", icon: "⚖", label: "ACCA Lab", desc: "Audit, Sheet & Excel", match: ["acca.html"] },
    ];

    const wrap = document.createElement("div");
    wrap.className = "apps-menu-wrap";

    const appsBtn = document.createElement("button");
    appsBtn.type = "button";
    appsBtn.className = "apps-menu-btn";
    appsBtn.id = "apps-menu-btn";
    appsBtn.setAttribute("aria-haspopup", "true");
    appsBtn.setAttribute("aria-expanded", "false");
    appsBtn.setAttribute("aria-controls", "apps-menu-pop");
    appsBtn.setAttribute("aria-label", "Switch app page");
    const btnText = document.createElement("span");
    btnText.className = "apps-menu-btn-label";
    btnText.textContent = "Apps";
    const caret = document.createElement("span");
    caret.setAttribute("aria-hidden", "true");
    caret.textContent = "▾";
    const gridIcon = document.createElement("span");
    gridIcon.className = "apps-menu-btn-icon";
    gridIcon.setAttribute("aria-hidden", "true");
    gridIcon.textContent = "⊞";
    appsBtn.append(gridIcon, btnText, caret);

    const pop = document.createElement("nav");
    pop.className = "card apps-menu-pop";
    pop.id = "apps-menu-pop";
    pop.setAttribute("aria-label", "Site pages");
    pop.hidden = true;

    appLinks.forEach((item) => {
      const a = document.createElement("a");
      a.className = "apps-menu-item";
      a.href = item.href;
      if (item.match.includes(file)) {
        a.classList.add("is-active");
        a.setAttribute("aria-current", "page");
      }
      const ic = document.createElement("span");
      ic.className = "apps-menu-ic";
      ic.setAttribute("aria-hidden", "true");
      ic.textContent = item.icon;

      const txt = document.createElement("span");
      txt.className = "apps-menu-txt";
      const title = document.createElement("strong");
      title.textContent = item.label;
      const sub = document.createElement("small");
      sub.textContent = item.desc;
      txt.append(title, sub);

      a.append(ic, txt);
      pop.appendChild(a);
    });

    wrap.append(appsBtn, pop);
    headerActions.insertBefore(wrap, headerActions.firstChild);

    function setAppsOpen(open) {
      pop.hidden = !open;
      appsBtn.setAttribute("aria-expanded", String(open));
    }

    appsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setAppsOpen(pop.hidden);
    });

    document.addEventListener("click", (e) => {
      if (!pop.hidden && !wrap.contains(e.target)) {
        setAppsOpen(false);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !pop.hidden) {
        setAppsOpen(false);
        appsBtn.focus();
      }
    });

    /* Inject compact command palette launcher button */
    const launchBtn = document.createElement("button");
    launchBtn.type = "button";
    launchBtn.className = "cmdk-trigger";
    launchBtn.id = "cmdk-trigger";
    launchBtn.setAttribute("aria-label", "Open quick command palette (" + shortcutLabel + ")");
    launchBtn.setAttribute("title", "Quick jump (" + shortcutLabel + ")");
    const labelSpan = document.createElement("span");
    labelSpan.className = "cmdk-trigger-text";
    labelSpan.textContent = "Jump";
    const kbd = document.createElement("kbd");
    kbd.textContent = shortcutLabel;
    launchBtn.append(labelSpan, kbd);
    launchBtn.addEventListener("click", openPalette);
    wrap.after(launchBtn);
  }

  /* Create dialog once */
  const dialog = document.createElement("dialog");
  dialog.className = "card cmdk-dialog";
  dialog.id = "cmdk-dialog";
  dialog.setAttribute("aria-label", "Quick command palette");

  const input = document.createElement("input");
  input.type = "search";
  input.className = "cmdk-input";
  input.placeholder = "Type a page, game, or theme…";
  input.setAttribute("aria-label", "Filter commands");
  input.autocomplete = "off";

  const list = document.createElement("ul");
  list.className = "cmdk-list";
  list.setAttribute("role", "listbox");

  const footer = document.createElement("p");
  footer.className = "cmdk-footer";
  footer.textContent = "↑↓ navigate · Enter open · Esc close";

  dialog.append(input, list, footer);
  document.body.appendChild(dialog);

  let filtered = commands.slice();
  let activeIdx = 0;
  let lastFocus = null;

  function renderList() {
    list.innerHTML = "";
    if (!filtered.length) {
      const empty = document.createElement("li");
      empty.className = "cmdk-empty";
      empty.textContent = "No matching commands.";
      list.appendChild(empty);
      return;
    }
    filtered.forEach((cmd, idx) => {
      const li = document.createElement("li");
      li.className = "cmdk-item";
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(idx === activeIdx));

      const left = document.createElement("span");
      left.className = "cmdk-item-label";
      left.textContent = cmd.label;

      const right = document.createElement("span");
      right.className = "cmdk-item-hint";
      right.textContent = cmd.hint || cmd.group;

      li.append(left, right);
      li.addEventListener("mouseenter", () => {
        activeIdx = idx;
        updateActive();
      });
      li.addEventListener("click", () => execute(idx));
      list.appendChild(li);
    });
  }

  function updateActive() {
    const items = list.querySelectorAll(".cmdk-item");
    items.forEach((el, i) => {
      el.setAttribute("aria-selected", String(i === activeIdx));
      if (i === activeIdx) el.scrollIntoView({ block: "nearest" });
    });
  }

  function execute(idx) {
    const cmd = filtered[idx];
    if (!cmd) return;
    closePalette();
    cmd.run();
  }

  function openPalette() {
    if (dialog.open) return;
    lastFocus = document.activeElement;
    input.value = "";
    filtered = commands.slice();
    activeIdx = 0;
    renderList();
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    input.focus();
  }

  function closePalette() {
    if (!dialog.open) return;
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    filtered = q
      ? commands.filter(
          (c) =>
            c.label.toLowerCase().includes(q) ||
            c.group.toLowerCase().includes(q) ||
            (c.hint && c.hint.toLowerCase().includes(q))
        )
      : commands.slice();
    activeIdx = 0;
    renderList();
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length) {
        activeIdx = (activeIdx + 1) % filtered.length;
        updateActive();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length) {
        activeIdx = (activeIdx - 1 + filtered.length) % filtered.length;
        updateActive();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      execute(activeIdx);
    } else if (e.key === "Escape") {
      closePalette();
    }
  });

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) closePalette();
  });

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (dialog.open) closePalette();
      else openPalette();
    }
  });
})();
