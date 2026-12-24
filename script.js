/* ==========================================================================
   sarangrahan — Minimal, accessible vanilla JavaScript
   Low CPU/RAM usage, safe storage access, full keyboard support.
   ========================================================================== */
(function () {
  "use strict";

  const root = document.documentElement;

  function safeGet(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch {
      return fallback;
    }
  }

  function safeSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* Ignore storage quota or privacy restrictions. */
    }
  }

  function copyText(text, msgEl, successText) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => {
          msgEl.textContent = successText;
        })
        .catch(() => fallbackCopy(text, msgEl, successText));
    } else {
      fallbackCopy(text, msgEl, successText);
    }
  }

  function fallbackCopy(text, msgEl, successText) {
    try {
      const temp = document.createElement("textarea");
      temp.value = text;
      temp.setAttribute("readonly", "");
      temp.style.position = "fixed";
      temp.style.left = "-9999px";
      document.body.appendChild(temp);
      temp.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(temp);
      msgEl.textContent = ok
        ? successText
        : "Copy unavailable — select and copy manually.";
    } catch {
      msgEl.textContent = "Copy unavailable — select and copy manually.";
    }
  }

  /* ------------------------------------------------------------------------
     Footer year
     ------------------------------------------------------------------------ */
  const yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  /* ------------------------------------------------------------------------
     Theme toggle (light / dark) + meta theme-color sync
     ------------------------------------------------------------------------ */
  const themeBtn = document.getElementById("theme-toggle");
  const themeStatus = document.getElementById("theme-status");
  const metaTheme = document.querySelector('meta[name="theme-color"]');

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    const isDark = theme === "dark";
    if (themeBtn) {
      themeBtn.setAttribute("aria-pressed", String(isDark));
      themeBtn.setAttribute(
        "aria-label",
        isDark ? "Switch to light theme" : "Switch to dark theme"
      );
    }
    if (themeStatus) {
      themeStatus.textContent = isDark
        ? "Dark theme active"
        : "Light theme active";
    }
    if (metaTheme) {
      metaTheme.setAttribute("content", isDark ? "#141418" : "#FFF8EE");
    }
  }

  applyTheme(root.getAttribute("data-theme") || "light");

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      safeSet("sr-theme", next);
    });
  }

  /* ------------------------------------------------------------------------
     Accent palette switcher
     ------------------------------------------------------------------------ */
  const accentButtons = Array.from(
    document.querySelectorAll("[data-accent-pick]")
  );

  function applyAccent(accent) {
    root.setAttribute("data-accent", accent);
    accentButtons.forEach((btn) => {
      btn.setAttribute(
        "aria-pressed",
        String(btn.getAttribute("data-accent-pick") === accent)
      );
    });
  }

  applyAccent(root.getAttribute("data-accent") || "citrus");

  accentButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const pick = btn.getAttribute("data-accent-pick");
      if (pick) {
        applyAccent(pick);
        safeSet("sr-accent", pick);
      }
    });
  });

  /* ------------------------------------------------------------------------
     Mobile navigation menu
     ------------------------------------------------------------------------ */
  const menuBtn = document.getElementById("menu-toggle");
  const primaryNav = document.getElementById("primary-nav");

  function setMenuOpen(open) {
    if (!menuBtn || !primaryNav) return;
    primaryNav.classList.toggle("is-open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute(
      "aria-label",
      open ? "Close navigation menu" : "Open navigation menu"
    );
  }

  if (menuBtn && primaryNav) {
    menuBtn.addEventListener("click", () => {
      setMenuOpen(!primaryNav.classList.contains("is-open"));
    });

    primaryNav.addEventListener("click", (event) => {
      if (event.target.closest("a")) {
        setMenuOpen(false);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && primaryNav.classList.contains("is-open")) {
        setMenuOpen(false);
        menuBtn.focus();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Vibe / Mood rotator
     ------------------------------------------------------------------------ */
  const vibes = [
    "Shipping tiny, snappy things on the web",
    "Turning quirky sketches into real pages",
    "Fueling ideas with way too much chai",
    "Making pixels smile on every screen",
    "Obsessing over clean CSS & zero bloat",
    "Exploring fun keyboard shortcuts",
  ];
  let vibeIndex = 0;
  const vibeText = document.getElementById("vibe-text");
  const vibeBtn = document.getElementById("vibe-btn");

  function nextVibe() {
    if (!vibeText) return;
    vibeIndex = (vibeIndex + 1) % vibes.length;
    vibeText.textContent = vibes[vibeIndex];
  }

  if (vibeBtn) {
    vibeBtn.addEventListener("click", nextVibe);
  }

  /* ------------------------------------------------------------------------
     Global keyboard shortcuts (safe: ignored inside form controls)
     ------------------------------------------------------------------------ */
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const tag = (event.target && event.target.tagName) || "";
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      (event.target && event.target.isContentEditable)
    ) {
      return;
    }

    const key = event.key.toLowerCase();
    if (key === "t" && themeBtn) {
      themeBtn.click();
    } else if (key === "m") {
      nextVibe();
    }
  });

  /* ------------------------------------------------------------------------
     Project category filter
     ------------------------------------------------------------------------ */
  const filterBtns = Array.from(document.querySelectorAll("[data-filter]"));
  const projectCards = Array.from(document.querySelectorAll(".project-card"));
  const filterStatus = document.getElementById("filter-status");

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const selected = btn.getAttribute("data-filter") || "all";
      filterBtns.forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );

      let visible = 0;
      projectCards.forEach((card) => {
        const categories = (card.getAttribute("data-category") || "").split(
          /\s+/
        );
        const match = selected === "all" || categories.includes(selected);
        card.hidden = !match;
        if (match) visible += 1;
      });

      if (filterStatus) {
        filterStatus.textContent =
          "Showing " + visible + (visible === 1 ? " project." : " projects.");
      }
    });
  });

  /* ------------------------------------------------------------------------
     8x8 Accessible Pixel Sticker Pad
     ------------------------------------------------------------------------ */
  const pixelGrid = document.getElementById("pixel-grid");
  const pixelMsg = document.getElementById("pixel-msg");
  const brushBtns = Array.from(document.querySelectorAll(".brush-btn"));
  const presetBtns = Array.from(document.querySelectorAll("[data-preset]"));
  const clearBtn = document.getElementById("pixel-clear");
  const copyPixelBtn = document.getElementById("pixel-copy");

  let activeColor = "1";
  const emojiMap = {
    0: "⬜",
    1: "🟧",
    2: "🟨",
    3: "🟩",
    4: "⬛",
  };

  const presets = {
    smile: [
      "00222200",
      "02222220",
      "22422422",
      "22222222",
      "24222242",
      "22444422",
      "02222220",
      "00222200",
    ],
    heart: [
      "01100110",
      "11111111",
      "11111111",
      "11111111",
      "01111110",
      "00111100",
      "00011000",
      "00000000",
    ],
    cat: [
      "40000004",
      "44000044",
      "44444444",
      "43444434",
      "44411444",
      "44444444",
      "04444440",
      "00000000",
    ],
  };

  const cells = [];

  if (pixelGrid) {
    for (let i = 0; i < 64; i += 1) {
      const row = Math.floor(i / 8) + 1;
      const col = (i % 8) + 1;
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "pixel-cell";
      cell.setAttribute("data-val", "0");
      cell.setAttribute("aria-label", "Row " + row + ", column " + col + ", blank");
      cell.addEventListener("click", () => {
        setCellValue(cell, row, col, activeColor);
      });
      pixelGrid.appendChild(cell);
      cells.push(cell);
    }
    loadPreset("smile", false);
  }

  function colorName(val) {
    return (
      { 0: "blank", 1: "coral", 2: "gold", 3: "mint", 4: "ink" }[val] || "blank"
    );
  }

  function setCellValue(cell, row, col, val) {
    cell.setAttribute("data-val", val);
    cell.setAttribute(
      "aria-label",
      "Row " + row + ", column " + col + ", " + colorName(val)
    );
  }

  function loadPreset(name, announce) {
    const pattern = presets[name];
    if (!pattern || cells.length !== 64) return;
    pattern.forEach((line, r) => {
      for (let c = 0; c < 8; c += 1) {
        const idx = r * 8 + c;
        setCellValue(cells[idx], r + 1, c + 1, line[c]);
      }
    });
    if (announce && pixelMsg) {
      pixelMsg.textContent = "Loaded the " + name + " sticker!";
    }
  }

  brushBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeColor = btn.getAttribute("data-color") || "1";
      brushBtns.forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );
    });
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      loadPreset(btn.getAttribute("data-preset"), true);
    });
  });

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      cells.forEach((cell, i) => {
        setCellValue(cell, Math.floor(i / 8) + 1, (i % 8) + 1, "0");
      });
      if (pixelMsg) pixelMsg.textContent = "Canvas cleared — ready to doodle!";
    });
  }

  if (copyPixelBtn && pixelMsg) {
    copyPixelBtn.addEventListener("click", () => {
      const lines = [];
      for (let r = 0; r < 8; r += 1) {
        let rowStr = "";
        for (let c = 0; c < 8; c += 1) {
          const val = cells[r * 8 + c].getAttribute("data-val") || "0";
          rowStr += emojiMap[val] || "⬜";
        }
        lines.push(rowStr);
      }
      copyText(lines.join("\n"), pixelMsg, "Copied emoji art to clipboard!");
    });
  }

  /* ------------------------------------------------------------------------
     Weekend Idea Spinner
     ------------------------------------------------------------------------ */
  const adjList = [
    "cozy",
    "retro",
    "lightning-fast",
    "keyboard-first",
    "tiny",
    "whimsical",
    "offline-ready",
  ];
  const nounList = [
    "habit tracker",
    "Pomodoro timer",
    "color palette generator",
    "bookmark zine",
    "study flashcard deck",
    "ASCII banner studio",
    "chai & coffee log",
  ];
  const twistList = [
    "that runs completely offline.",
    "you can control without a mouse.",
    "under 10 KB total size.",
    "with playful sticker achievements.",
    "that adapts to your OS theme automatically.",
    "with a one-click shareable summary.",
  ];

  const ideaOutput = document.getElementById("idea-output");
  const ideaSpin = document.getElementById("idea-spin");
  const ideaCopy = document.getElementById("idea-copy");
  const ideaMsg = document.getElementById("idea-msg");

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  if (ideaSpin && ideaOutput) {
    ideaSpin.addEventListener("click", () => {
      const adj = pick(adjList);
      const article = /^[aeiou]/i.test(adj) ? "An " : "A ";
      ideaOutput.textContent = article + adj + " " + pick(nounList) + " " + pick(twistList);
      if (ideaMsg) ideaMsg.textContent = "";
    });
  }

  if (ideaCopy && ideaOutput && ideaMsg) {
    ideaCopy.addEventListener("click", () => {
      copyText(ideaOutput.textContent.trim(), ideaMsg, "Idea copied!");
    });
  }

  /* ------------------------------------------------------------------------
     Sticker reactions (localStorage persisted)
     ------------------------------------------------------------------------ */
  const reactButtons = Array.from(document.querySelectorAll("[data-react]"));
  const reactMsg = document.getElementById("react-msg");
  const reactLabels = {
    ship: "Ship it",
    cool: "Neat",
    chai: "Chai",
    gg: "GG",
  };

  let counts = { ship: 0, cool: 0, chai: 0, gg: 0 };
  try {
    const saved = JSON.parse(safeGet("sr-reactions", "{}"));
    if (saved && typeof saved === "object") {
      Object.keys(counts).forEach((k) => {
        if (Number.isFinite(saved[k]) && saved[k] >= 0) {
          counts[k] = saved[k];
        }
      });
    }
  } catch {
    /* Keep zero counts on malformed storage. */
  }

  Object.keys(counts).forEach((key) => {
    const el = document.getElementById("count-" + key);
    if (el) el.textContent = String(counts[key]);
  });

  reactButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-react");
      if (!key || !(key in counts)) return;
      counts[key] += 1;
      const el = document.getElementById("count-" + key);
      if (el) el.textContent = String(counts[key]);
      safeSet("sr-reactions", JSON.stringify(counts));
      if (reactMsg) {
        reactMsg.textContent =
          reactLabels[key] + " sticker added (" + counts[key] + " total).";
      }
    });
  });

  /* ------------------------------------------------------------------------
     Copy handle button
     ------------------------------------------------------------------------ */
  const copyHandleBtn = document.getElementById("copy-handle");
  const contactMsg = document.getElementById("contact-msg");
  if (copyHandleBtn && contactMsg) {
    copyHandleBtn.addEventListener("click", () => {
      copyText("@sarangrahan", contactMsg, "Copied @sarangrahan to clipboard!");
    });
  }
})();
