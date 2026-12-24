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
     Party pop confetti (CSS-only, respects prefers-reduced-motion)
     ------------------------------------------------------------------------ */
  const partyLayer = document.getElementById("party-layer");
  const partyBtn = document.getElementById("party-btn");
  const reducedMotionQuery =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)");

  function launchPartyPop(originEl) {
    if (!partyLayer) return;
    if (reducedMotionQuery && reducedMotionQuery.matches) return;

    const emojis = ["✨", "🎉", "⭐", "🎈", "🧡", "💚", "💜"];
    let cx = window.innerWidth * 0.5;
    let cy = window.innerHeight * 0.35;
    if (originEl && originEl.getBoundingClientRect) {
      const rect = originEl.getBoundingClientRect();
      cx = rect.left + rect.width / 2;
      cy = rect.top + rect.height / 2;
    }

    for (let i = 0; i < 14; i += 1) {
      const bit = document.createElement("span");
      bit.className = "party-bit";
      bit.textContent = emojis[i % emojis.length];
      const angle = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.3;
      const dist = 70 + Math.random() * 110;
      bit.style.left = cx + "px";
      bit.style.top = cy + "px";
      bit.style.setProperty("--dx", Math.round(Math.cos(angle) * dist) + "px");
      bit.style.setProperty(
        "--dy",
        Math.round(Math.sin(angle) * dist - 35) + "px"
      );
      bit.style.setProperty(
        "--rot",
        Math.round((Math.random() - 0.5) * 260) + "deg"
      );
      partyLayer.appendChild(bit);
      window.setTimeout(() => bit.remove(), 950);
    }
  }

  if (partyBtn) {
    partyBtn.addEventListener("click", () => launchPartyPop(partyBtn));
  }

  /* ------------------------------------------------------------------------
     Mascot click quips
     ------------------------------------------------------------------------ */
  const mascotBtn = document.getElementById("mascot-btn");
  const mascotBubble = document.getElementById("mascot-bubble");
  const quips = [
    "Psst… tap me!",
    "Zero frameworks harmed!",
    "Try Smart bot below!",
    "Drink some water!",
    "Press P for confetti!",
    "Beep boop, hi friend!",
  ];
  let quipIndex = 0;

  if (mascotBtn && mascotBubble) {
    mascotBtn.addEventListener("click", () => {
      quipIndex = (quipIndex + 1) % quips.length;
      mascotBubble.textContent = quips[quipIndex];
      if (quipIndex === 4) launchPartyPop(mascotBtn);
    });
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
    } else if (key === "p") {
      launchPartyPop(partyBtn || null);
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
    rocket: [
      "00044000",
      "00433400",
      "00422400",
      "00422400",
      "04411440",
      "44044044",
      "00122100",
      "00022000",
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
     Tic-Tac-Toe vs Bot (Chill & Smart minimax)
     ------------------------------------------------------------------------ */
  const tttGrid = document.getElementById("ttt-grid");
  const tttStatus = document.getElementById("ttt-status");
  const tttResetBtn = document.getElementById("ttt-reset");
  const tttWinsEl = document.getElementById("ttt-wins");
  const tttDrawsEl = document.getElementById("ttt-draws");
  const tttLossesEl = document.getElementById("ttt-losses");
  const tttModeBtns = Array.from(document.querySelectorAll(".ttt-mode-btn"));

  const WIN_LINES = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];

  let tttBoard = Array(9).fill("");
  let tttOver = false;
  let tttMode = "chill";
  let tttCells = [];
  let tttScores = { wins: 0, draws: 0, losses: 0 };

  try {
    const saved = JSON.parse(safeGet("sr-ttt", "{}"));
    if (saved && typeof saved === "object") {
      ["wins", "draws", "losses"].forEach((k) => {
        if (Number.isFinite(saved[k]) && saved[k] >= 0) tttScores[k] = saved[k];
      });
    }
  } catch {
    /* Keep zero scores. */
  }

  function renderTttScores() {
    if (tttWinsEl) tttWinsEl.textContent = String(tttScores.wins);
    if (tttDrawsEl) tttDrawsEl.textContent = String(tttScores.draws);
    if (tttLossesEl) tttLossesEl.textContent = String(tttScores.losses);
  }

  function checkWinner(board) {
    for (const line of WIN_LINES) {
      const [a, b, c] = line;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { winner: board[a], line };
      }
    }
    return board.every(Boolean) ? { winner: "draw", line: [] } : null;
  }

  function minimax(board, isMaximizing) {
    const result = checkWinner(board);
    if (result) {
      if (result.winner === "O") return 10;
      if (result.winner === "X") return -10;
      return 0;
    }

    if (isMaximizing) {
      let best = -Infinity;
      for (let i = 0; i < 9; i += 1) {
        if (!board[i]) {
          board[i] = "O";
          best = Math.max(best, minimax(board, false));
          board[i] = "";
        }
      }
      return best;
    }

    let best = Infinity;
    for (let i = 0; i < 9; i += 1) {
      if (!board[i]) {
        board[i] = "X";
        best = Math.min(best, minimax(board, true));
        board[i] = "";
      }
    }
    return best;
  }

  function chooseBotMove() {
    const empty = [];
    for (let i = 0; i < 9; i += 1) {
      if (!tttBoard[i]) empty.push(i);
    }
    if (!empty.length) return -1;

    if (tttMode === "chill") {
      // Mostly playful random, occasionally blocks/wins.
      if (Math.random() < 0.65) {
        return empty[Math.floor(Math.random() * empty.length)];
      }
    }

    let bestScore = -Infinity;
    let bestMove = empty[0];
    for (const idx of empty) {
      tttBoard[idx] = "O";
      const score = minimax(tttBoard, false);
      tttBoard[idx] = "";
      if (score > bestScore) {
        bestScore = score;
        bestMove = idx;
      }
    }
    return bestMove;
  }

  function renderTttBoard(winLine) {
    tttCells.forEach((cell, i) => {
      const mark = tttBoard[i];
      const row = Math.floor(i / 3) + 1;
      const col = (i % 3) + 1;
      cell.textContent = mark;
      cell.setAttribute("data-mark", mark);
      cell.classList.toggle("is-win", winLine ? winLine.includes(i) : false);
      cell.disabled = Boolean(mark) || tttOver;
      cell.setAttribute(
        "aria-label",
        "Row " + row + ", column " + col + ", " + (mark || "empty")
      );
    });
  }

  function finishTtt(result) {
    tttOver = true;
    renderTttBoard(result.line);
    if (result.winner === "X") {
      tttScores.wins += 1;
      if (tttStatus) tttStatus.textContent = "You win! Nice move.";
      launchPartyPop(tttGrid);
    } else if (result.winner === "O") {
      tttScores.losses += 1;
      if (tttStatus) tttStatus.textContent = "Bot wins this round — rematch?";
    } else {
      tttScores.draws += 1;
      if (tttStatus) tttStatus.textContent = "It's a draw! Run it back.";
    }
    renderTttScores();
    safeSet("sr-ttt", JSON.stringify(tttScores));
  }

  function resetTtt() {
    tttBoard = Array(9).fill("");
    tttOver = false;
    renderTttBoard([]);
    if (tttStatus) tttStatus.textContent = "Your turn (X).";
  }

  if (tttGrid) {
    for (let i = 0; i < 9; i += 1) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "ttt-cell";
      cell.addEventListener("click", () => {
        if (tttOver || tttBoard[i]) return;
        tttBoard[i] = "X";
        const afterPlayer = checkWinner(tttBoard);
        if (afterPlayer) {
          finishTtt(afterPlayer);
          return;
        }
        const botMove = chooseBotMove();
        if (botMove >= 0) tttBoard[botMove] = "O";
        const afterBot = checkWinner(tttBoard);
        if (afterBot) {
          finishTtt(afterBot);
        } else {
          renderTttBoard([]);
          if (tttStatus) tttStatus.textContent = "Your turn (X).";
        }
      });
      tttGrid.appendChild(cell);
      tttCells.push(cell);
    }
    renderTttScores();
    resetTtt();
  }

  tttModeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      tttMode = btn.getAttribute("data-ttt-mode") || "chill";
      tttModeBtns.forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );
      resetTtt();
    });
  });

  if (tttResetBtn) {
    tttResetBtn.addEventListener("click", resetTtt);
  }

  /* ------------------------------------------------------------------------
     15s Sparkle Catch reaction game (stops timers cleanly when idle)
     ------------------------------------------------------------------------ */
  const spGrid = document.getElementById("sparkle-grid");
  const spScoreEl = document.getElementById("sp-score");
  const spBestEl = document.getElementById("sp-best");
  const spTimeEl = document.getElementById("sp-time");
  const spStartBtn = document.getElementById("sp-start");
  const spStopBtn = document.getElementById("sp-stop");
  const spMsg = document.getElementById("sp-msg");

  let spCells = [];
  let spActive = false;
  let spScore = 0;
  let spBest = Number(safeGet("sr-sparkle-best", "0")) || 0;
  let spTimeLeft = 15;
  let spTarget = -1;
  let spTimer = null;

  if (spBestEl) spBestEl.textContent = String(spBest);

  function renderSparkle() {
    spCells.forEach((cell, i) => {
      const isTarget = spActive && i === spTarget;
      cell.classList.toggle("is-target", isTarget);
      cell.textContent = isTarget ? "★" : "";
      cell.disabled = !spActive;
      cell.setAttribute(
        "aria-label",
        isTarget ? "Sparkle here! Tap to score" : "Empty spot " + (i + 1)
      );
    });
  }

  function jumpSparkle() {
    let next = Math.floor(Math.random() * 9);
    if (next === spTarget) next = (next + 1) % 9;
    spTarget = next;
    renderSparkle();
  }

  function stopSparkle(completed) {
    if (spTimer) {
      window.clearInterval(spTimer);
      spTimer = null;
    }
    spActive = false;
    spTarget = -1;
    renderSparkle();
    if (spStartBtn) spStartBtn.disabled = false;
    if (spStopBtn) spStopBtn.disabled = true;

    if (completed) {
      if (spScore > spBest) {
        spBest = spScore;
        safeSet("sr-sparkle-best", String(spBest));
        if (spBestEl) spBestEl.textContent = String(spBest);
        if (spMsg) spMsg.textContent = "New best score: " + spScore + "!";
        launchPartyPop(spGrid);
      } else if (spMsg) {
        spMsg.textContent = "Time's up! You caught " + spScore + " sparkles.";
      }
    } else if (spMsg) {
      spMsg.textContent = "Stopped — press Start 15s to play again.";
    }
  }

  if (spGrid) {
    for (let i = 0; i < 9; i += 1) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "sparkle-cell";
      cell.disabled = true;
      cell.addEventListener("click", () => {
        if (!spActive || i !== spTarget) return;
        spScore += 1;
        if (spScoreEl) spScoreEl.textContent = String(spScore);
        jumpSparkle();
      });
      spGrid.appendChild(cell);
      spCells.push(cell);
    }
    renderSparkle();
  }

  if (spStartBtn) {
    spStartBtn.addEventListener("click", () => {
      if (spTimer) window.clearInterval(spTimer);
      spActive = true;
      spScore = 0;
      spTimeLeft = 15;
      if (spScoreEl) spScoreEl.textContent = "0";
      if (spTimeEl) spTimeEl.textContent = "15s";
      if (spMsg) spMsg.textContent = "Go! Catch the star!";
      spStartBtn.disabled = true;
      if (spStopBtn) spStopBtn.disabled = false;
      jumpSparkle();

      spTimer = window.setInterval(() => {
        spTimeLeft -= 1;
        if (spTimeEl) spTimeEl.textContent = spTimeLeft + "s";
        if (spTimeLeft <= 0) {
          stopSparkle(true);
        }
      }, 1000);
    });
  }

  if (spStopBtn) {
    spStopBtn.addEventListener("click", () => stopSparkle(false));
  }

  /* ------------------------------------------------------------------------
     Pocket Chiptune Synth Pad (lazy Web Audio API, zero audio files)
     ------------------------------------------------------------------------ */
  const synthPads = Array.from(document.querySelectorAll(".synth-pad"));
  const synthTuneBtn = document.getElementById("synth-tune");
  const synthMuteBtn = document.getElementById("synth-mute");
  const synthMsg = document.getElementById("synth-msg");

  let audioCtx = null;
  let synthMuted = false;

  function ensureAudio() {
    if (audioCtx) {
      if (audioCtx.state === "suspended") audioCtx.resume();
      return audioCtx;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
    return audioCtx;
  }

  function playNote(freq, wave, label, padEl) {
    if (padEl) {
      padEl.classList.add("is-playing");
      window.setTimeout(() => padEl.classList.remove("is-playing"), 140);
    }
    if (synthMuted) {
      if (synthMsg) synthMsg.textContent = "Sound is muted — unmute to hear " + label + ".";
      return;
    }
    const ctx = ensureAudio();
    if (!ctx) {
      if (synthMsg) synthMsg.textContent = "Web Audio isn't supported in this browser.";
      return;
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave || "triangle";
    osc.frequency.setValueAtTime(Number(freq) || 440, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
    if (synthMsg) synthMsg.textContent = "Played " + label + "!";
  }

  synthPads.forEach((pad) => {
    pad.addEventListener("click", () => {
      playNote(
        pad.getAttribute("data-note"),
        pad.getAttribute("data-wave"),
        pad.getAttribute("data-label") || "note",
        pad
      );
    });
  });

  if (synthTuneBtn && synthPads.length === 4) {
    synthTuneBtn.addEventListener("click", () => {
      if (synthMuted) {
        if (synthMsg) synthMsg.textContent = "Unmute sound to play the mini-tune.";
        return;
      }
      const sequence = [0, 1, 2, 3, 2, 1, 3];
      sequence.forEach((padIdx, step) => {
        window.setTimeout(() => {
          const pad = synthPads[padIdx];
          playNote(
            pad.getAttribute("data-note"),
            pad.getAttribute("data-wave"),
            pad.getAttribute("data-label") || "note",
            pad
          );
        }, step * 155);
      });
      if (synthMsg) synthMsg.textContent = "Playing mini-tune!";
    });
  }

  if (synthMuteBtn) {
    synthMuteBtn.addEventListener("click", () => {
      synthMuted = !synthMuted;
      synthMuteBtn.setAttribute("aria-pressed", String(synthMuted));
      synthMuteBtn.textContent = synthMuted ? "Sound: Muted" : "Sound: On";
      if (synthMsg) {
        synthMsg.textContent = synthMuted ? "Synth muted." : "Synth unmuted.";
      }
    });
  }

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
