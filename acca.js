/* ==========================================================================
   sarangrahan — ACCA Fun Lab logic
   Includes: Spot the Audit Red Flag, Balance the Sheet seesaw puzzle,
   and Excel Shortcut Speed Trainer.
   ========================================================================== */
(function () {
  "use strict";

  const root = document.documentElement;

  function safeGet(key, fallback) {
    try {
      const val = localStorage.getItem(key);
      return val === null ? fallback : val;
    } catch {
      return fallback;
    }
  }

  function safeSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* Ignore storage restrictions. */
    }
  }

  /* ------------------------------------------------------------------------
     Shared Theme, Accent, Menu, Footer Year, Party Pop
     ------------------------------------------------------------------------ */
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  const themeBtn = document.getElementById("theme-toggle");
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  const accentBtns = Array.from(document.querySelectorAll("[data-accent-pick]"));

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
    if (metaTheme) metaTheme.setAttribute("content", isDark ? "#141418" : "#FFF8EE");
  }

  function applyAccent(accent) {
    root.setAttribute("data-accent", accent);
    accentBtns.forEach((b) =>
      b.setAttribute("aria-pressed", String(b.getAttribute("data-accent-pick") === accent))
    );
  }

  applyTheme(root.getAttribute("data-theme") || "light");
  applyAccent(root.getAttribute("data-accent") || "citrus");

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      safeSet("sr-theme", next);
    });
  }

  accentBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const pick = btn.getAttribute("data-accent-pick");
      if (pick) {
        applyAccent(pick);
        safeSet("sr-accent", pick);
      }
    });
  });

  const menuBtn = document.getElementById("menu-toggle");
  const primaryNav = document.getElementById("primary-nav");
  if (menuBtn && primaryNav) {
    const setOpen = (open) => {
      primaryNav.classList.toggle("is-open", open);
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    };
    menuBtn.addEventListener("click", () => setOpen(!primaryNav.classList.contains("is-open")));
    primaryNav.addEventListener("click", (e) => {
      if (e.target.closest("a")) setOpen(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && primaryNav.classList.contains("is-open")) {
        setOpen(false);
        menuBtn.focus();
      }
    });
  }

  const partyLayer = document.getElementById("party-layer");
  const reducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");

  function launchPartyPop(originEl) {
    if (!partyLayer || (reducedMotion && reducedMotion.matches)) return;
    const emojis = ["✨", "🎉", "⚖️", "📊", "⭐", "💚"];
    let cx = window.innerWidth * 0.5;
    let cy = window.innerHeight * 0.35;
    if (originEl && originEl.getBoundingClientRect) {
      const r = originEl.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
    }
    for (let i = 0; i < 12; i += 1) {
      const bit = document.createElement("span");
      bit.className = "party-bit";
      bit.textContent = emojis[i % emojis.length];
      const angle = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.25;
      const dist = 65 + Math.random() * 95;
      bit.style.left = cx + "px";
      bit.style.top = cy + "px";
      bit.style.setProperty("--dx", Math.round(Math.cos(angle) * dist) + "px");
      bit.style.setProperty("--dy", Math.round(Math.sin(angle) * dist - 30) + "px");
      bit.style.setProperty("--rot", Math.round((Math.random() - 0.5) * 240) + "deg");
      partyLayer.appendChild(bit);
      window.setTimeout(() => bit.remove(), 950);
    }
  }

  /* ------------------------------------------------------------------------
     KPI Board
     ------------------------------------------------------------------------ */
  const kpiAudit = document.getElementById("kpi-audit");
  const kpiBalance = document.getElementById("kpi-balance");
  const kpiExcel = document.getElementById("kpi-excel");
  const kpiRank = document.getElementById("kpi-rank");
  const kpiNumpad = document.getElementById("kpi-numpad");

  function rankForAudit(bestScore) {
    if (bestScore >= 8) return "Partner";
    if (bestScore >= 6) return "Manager";
    if (bestScore >= 4) return "Senior";
    if (bestScore >= 2) return "Junior";
    return "Intern";
  }

  function updateKpis() {
    const auditBest = Number(safeGet("sr-audit-best", "0")) || 0;
    const solved = (() => {
      try {
        const arr = JSON.parse(safeGet("sr-bal-solved", "[]"));
        return Array.isArray(arr) ? arr.length : 0;
      } catch {
        return 0;
      }
    })();
    const exBest = Number(safeGet("sr-excel-best", "0")) || 0;
    const npBestVal = Number(safeGet("sr-numpad-best", "0")) || 0;
    if (kpiAudit) kpiAudit.textContent = auditBest + "/8";
    if (kpiBalance) kpiBalance.textContent = solved + "/5";
    if (kpiExcel) kpiExcel.textContent = String(exBest);
    if (kpiRank) kpiRank.textContent = rankForAudit(auditBest);
    if (kpiNumpad) kpiNumpad.textContent = String(npBestVal);
  }

  /* ------------------------------------------------------------------------
     1. Spot the Audit Red Flag
     ------------------------------------------------------------------------ */
  const auditCases = [
    {
      tag: "Revenue & Cutoff",
      text: "Sales jumped 80% in the final week of December, receivables doubled, and cash collections didn't budge.",
      options: ["Channel stuffing / Cutoff", "Depreciation error", "Going concern fixed", "Looks completely clean"],
      answer: 0,
      why: "Late spike in credit sales without cash collection screams premature revenue / channel stuffing (Occurrence & Cutoff assertions).",
    },
    {
      tag: "Inventory",
      text: "A warehouse lists 5,000 'premium jackets' valued at cost — but the jackets are 4-year-old trends nobody buys.",
      options: ["Payroll ghost employee", "Obsolete inventory / Valuation", "Related-party loan", "Bank reconciliation ok"],
      answer: 1,
      why: "Under IAS 2, inventory must be at the lower of cost and NRV — stale stock risks overstatement (Valuation assertion).",
    },
    {
      tag: "Expenses vs Assets",
      text: "Routine office repainting and broken chair repairs were booked under Property, Plant & Equipment instead of expenses.",
      options: ["Capitalizing repairs", "Inventory cutoff", "FX gain error", "Looks completely clean"],
      answer: 0,
      why: "Day-to-day repairs don't give future economic benefits beyond maintenance — booking them as assets inflates profit (IAS 16).",
    },
    {
      tag: "Cash Controls",
      text: "The same person receives customer cash, records receipts in the ledger, and prepares the monthly bank reconciliation.",
      options: ["Clean segregation", "Lack of segregation of duties", "IFRS 16 lease error", "Tax rate mismatch"],
      answer: 1,
      why: "Combining custody, recording, and reconciliation creates a classic fraud/error risk (weak internal control environment).",
    },
    {
      tag: "Liabilities",
      text: "Several supplier invoices received in early January are for raw materials delivered on December 28 — not yet recorded.",
      options: ["Unrecorded liabilities", "Overstated cash", "Bonus issue error", "Looks completely clean"],
      answer: 0,
      why: "Goods arrived before year-end, so the payable belongs in December (Completeness & Cutoff assertions).",
    },
    {
      tag: "Disclosures",
      text: "The company rents its HQ from the CEO's brother at twice market rent — and no footnote mentions it anywhere.",
      options: ["Rounding difference", "Undisclosed related party", "FIFO vs AVCO swap", "Looks completely clean"],
      answer: 1,
      why: "Under IAS 24, related-party transactions and balances must be transparently disclosed, especially off-market terms.",
    },
    {
      tag: "Liquidity & Debt",
      text: "A major bank loan matures in 2 months, covenants were breached, and cash barely covers next week's payroll.",
      options: ["Inventory surplus", "Capital gain", "Going concern risk", "Normal petty cash"],
      answer: 2,
      why: "Serious doubt over meeting obligations signals a material uncertainty regarding going concern (IAS 1 / ISA 570).",
    },
    {
      tag: "Trial Balance Review",
      text: "Bank confirmed matches ledger, receivables aged cleanly, sample invoices verified, and disclosures pass checklist.",
      options: ["Ghost inventory", "Channel stuffing", "Unrecorded payable", "Looks completely clean"],
      answer: 3,
      why: "Not every engagement hides fraud — when evidence supports assertions with no material misstatement, an unmodified opinion fits!",
    },
  ];

  let auditIdx = 0;
  let auditScore = 0;
  let auditStreak = 0;
  let auditBest = Number(safeGet("sr-audit-best", "0")) || 0;
  let auditAnswered = false;

  const auditProgressEl = document.getElementById("audit-progress");
  const auditScoreEl = document.getElementById("audit-score");
  const auditStreakEl = document.getElementById("audit-streak");
  const auditBestEl = document.getElementById("audit-best");
  const auditTagEl = document.getElementById("audit-case-tag");
  const auditTextEl = document.getElementById("audit-case-text");
  const auditOptionsEl = document.getElementById("audit-options");
  const auditFeedbackEl = document.getElementById("audit-feedback");
  const auditNextBtn = document.getElementById("audit-next");
  const auditRestartBtn = document.getElementById("audit-restart");

  function renderAuditStats() {
    if (auditScoreEl) auditScoreEl.textContent = String(auditScore);
    if (auditStreakEl) auditStreakEl.textContent = String(auditStreak);
    if (auditBestEl) auditBestEl.textContent = String(auditBest);
  }

  function renderAuditCase() {
    const c = auditCases[auditIdx];
    auditAnswered = false;
    if (auditProgressEl) auditProgressEl.textContent = "Case " + (auditIdx + 1) + " / " + auditCases.length;
    if (auditTagEl) auditTagEl.textContent = c.tag;
    if (auditTextEl) auditTextEl.textContent = c.text;
    if (auditFeedbackEl) {
      auditFeedbackEl.hidden = true;
      auditFeedbackEl.className = "feedback-box";
      auditFeedbackEl.textContent = "";
    }
    if (auditNextBtn) {
      auditNextBtn.disabled = true;
      auditNextBtn.textContent = auditIdx === auditCases.length - 1 ? "Finish review" : "Next case →";
    }
    if (!auditOptionsEl) return;
    auditOptionsEl.innerHTML = "";
    c.options.forEach((opt, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "opt-btn";
      btn.textContent = opt;
      btn.addEventListener("click", () => handleAuditAnswer(i, btn));
      auditOptionsEl.appendChild(btn);
    });
  }

  function handleAuditAnswer(choice, clickedBtn) {
    if (auditAnswered) return;
    auditAnswered = true;
    const c = auditCases[auditIdx];
    const buttons = auditOptionsEl ? auditOptionsEl.querySelectorAll(".opt-btn") : [];
    buttons.forEach((b, i) => {
      b.disabled = true;
      if (i === c.answer) b.classList.add("is-correct");
    });

    const ok = choice === c.answer;
    if (ok) {
      auditScore += 1;
      auditStreak += 1;
      if (auditScore > auditBest) {
        auditBest = auditScore;
        safeSet("sr-audit-best", String(auditBest));
        updateKpis();
      }
      if (auditFeedbackEl) {
        auditFeedbackEl.className = "feedback-box is-good";
        auditFeedbackEl.textContent = "Spot on! " + c.why;
      }
    } else {
      clickedBtn.classList.add("is-wrong");
      auditStreak = 0;
      if (auditFeedbackEl) {
        auditFeedbackEl.className = "feedback-box is-warn";
        auditFeedbackEl.textContent = "Close! " + c.why;
      }
    }
    if (auditFeedbackEl) auditFeedbackEl.hidden = false;
    if (auditNextBtn) auditNextBtn.disabled = false;
    renderAuditStats();
  }

  if (auditNextBtn) {
    auditNextBtn.addEventListener("click", () => {
      if (auditIdx < auditCases.length - 1) {
        auditIdx += 1;
        renderAuditCase();
      } else {
        if (auditFeedbackEl) {
          auditFeedbackEl.hidden = false;
          auditFeedbackEl.className = "feedback-box is-good";
          auditFeedbackEl.textContent =
            "Review complete! Final score: " + auditScore + "/" + auditCases.length +
            " — Rank: " + rankForAudit(auditBest) + ".";
        }
        auditNextBtn.disabled = true;
        if (auditScore >= 6) launchPartyPop(auditNextBtn);
      }
    });
  }

  if (auditRestartBtn) {
    auditRestartBtn.addEventListener("click", () => {
      auditIdx = 0;
      auditScore = 0;
      auditStreak = 0;
      renderAuditStats();
      renderAuditCase();
    });
  }

  renderAuditStats();
  renderAuditCase();

  /* ------------------------------------------------------------------------
     3. Balance the Sheet Seesaw Puzzle
     ------------------------------------------------------------------------ */
  const balancePuzzles = [
    {
      title: "Chai Cart Launch",
      scenario: "You started with 500 Cash (Asset) and 300 Capital (Equity). A friend's loan wasn't recorded yet!",
      assets: 500,
      le: 300,
      hint: "Assets are 200 higher than L+E — add a 200 Liability.",
      options: [
        { label: "Record Loan Payable (+200 L)", dA: 0, dLE: 200, note: "Dr Cash already recorded; Cr Loan Payable +200 balances it!" },
        { label: "Buy Kettles for Cash (+200 A)", dA: 200, dLE: 0, note: "That tilts the Asset side even further down!" },
        { label: "Withdraw Drawings (−100 E)", dA: 0, dLE: -100, note: "Drawings shrink Equity and worsen the gap." },
        { label: "Record Rent Expense (−200 E)", dA: 0, dLE: -200, note: "Expenses without cash adjustment widen the gap." },
      ],
    },
    {
      title: "Freelance Laptop",
      scenario: "You bought a laptop on credit for 800. Accounts Payable (+800 L) is in, but the Asset was skipped.",
      assets: 400,
      le: 1200,
      hint: "Assets are 800 too light compared to L+E.",
      options: [
        { label: "Record Laptop Equipment (+800 A)", dA: 800, dLE: 0, note: "Perfect! Equipment (Asset) rises by 800 — sheet is level." },
        { label: "Add Extra Loan (+400 L)", dA: 0, dLE: 400, note: "L+E is already heavier!" },
        { label: "Record Service Revenue (+800 E)", dA: 0, dLE: 800, note: "Revenue adds to Equity — need to record the Asset." },
        { label: "Write off Cash (−200 A)", dA: -200, dLE: 0, note: "Less Assets makes the tilt worse." },
      ],
    },
    {
      title: "SaaS Side Project",
      scenario: "Current totals: Assets 1,000 | Liabilities + Equity 750. Users paid cash for annual subscriptions.",
      assets: 1000,
      le: 750,
      hint: "Cash (Asset) is already in — unearned cash belongs in Deferred Revenue (Liability)!",
      options: [
        { label: "Record Deferred Revenue (+250 L)", dA: 0, dLE: 250, note: "Textbook IFRS 15! Unearned cash is a Contract Liability." },
        { label: "Add Petty Cash (+250 A)", dA: 250, dLE: 0, note: "Adds to the heavy side instead of balancing." },
        { label: "Pay Supplier (−250 A)", dA: -250, dLE: 0, note: "Paying a supplier reduces BOTH Cash and Payables!" },
        { label: "Add Share Capital (+100 E)", dA: 0, dLE: 100, note: "Closes part of the gap, but still off by 150." },
      ],
    },
    {
      title: "Year-End Accrual",
      scenario: "Electricity used in December (150) wasn't accrued yet. Right now Assets = 900, L+E = 900 (Wait — trick check!).",
      assets: 900,
      le: 900,
      hint: "An accrued expense raises Liabilities (+150) AND lowers Equity (−150) — net change to L+E is 0!",
      options: [
        { label: "Accrue Expense (+150 L, −150 E)", dA: 0, dLE: 0, note: "Brilliant! Dr Expense (−E), Cr Accrual (+L) keeps A = L+E!" },
        { label: "Record Cash Paid (−150 A only)", dA: -150, dLE: 0, note: "One-sided entry breaks the accounting equation." },
        { label: "Record Accrual (+150 L only)", dA: 0, dLE: 150, note: "Missing the Expense debit side!" },
        { label: "Increase Equipment (+150 A)", dA: 150, dLE: 0, note: "Electricity is an expense, not an asset." },
      ],
    },
    {
      title: "Depreciation Close",
      scenario: "Accumulated Depreciation (contra-asset) reduced Assets by 300, bringing A to 1,200 vs L+E at 1,500.",
      assets: 1200,
      le: 1500,
      hint: "Book the matching Depreciation Expense so Equity drops by 300.",
      options: [
        { label: "Record Depr. Expense (−300 E)", dA: 0, dLE: -300, note: "Clean close! Dr Depreciation Expense (−E), Cr Accum. Depr. (−A)." },
        { label: "Re-add Machine Cost (+300 A)", dA: 300, dLE: 0, note: "That cancels out the depreciation instead of posting the expense!" },
        { label: "Record Bank Loan (+300 L)", dA: 0, dLE: 300, note: "No loan took place — L+E gets heavier." },
        { label: "Declare Dividend (+300 L)", dA: 0, dLE: 300, note: "That adds to the wrong side." },
      ],
    },
  ];

  let balIdx = 0;
  let balSolvedSet = new Set();
  try {
    const arr = JSON.parse(safeGet("sr-bal-solved", "[]"));
    if (Array.isArray(arr)) arr.forEach((n) => balSolvedSet.add(Number(n)));
  } catch {
    /* ignore */
  }

  let curAssets = 0;
  let curLE = 0;
  let balDone = false;

  const balProgressEl = document.getElementById("bal-progress");
  const balScenarioEl = document.getElementById("bal-scenario");
  const seesawBeam = document.getElementById("seesaw-beam");
  const panAssetsEl = document.getElementById("pan-assets");
  const panLeEl = document.getElementById("pan-le");
  const balReadout = document.getElementById("bal-readout");
  const balOptionsEl = document.getElementById("bal-options");
  const balFeedbackEl = document.getElementById("bal-feedback");
  const balHintBtn = document.getElementById("bal-hint-btn");
  const balNextBtn = document.getElementById("bal-next");
  const balResetBtn = document.getElementById("bal-reset");

  function updateSeesaw() {
    if (panAssetsEl) panAssetsEl.textContent = curAssets.toLocaleString();
    if (panLeEl) panLeEl.textContent = curLE.toLocaleString();
    const diff = curAssets - curLE;
    const deg = Math.max(-12, Math.min(12, -(diff / 65)));
    if (seesawBeam) {
      seesawBeam.style.transform = "rotate(" + deg.toFixed(1) + "deg)";
      seesawBeam.classList.toggle("is-balanced", diff === 0);
    }
    if (balReadout) {
      if (diff === 0) {
        balReadout.textContent = "Balanced! Assets (" + curAssets + ") = L+E (" + curLE + ")";
      } else if (diff > 0) {
        balReadout.textContent = "Assets heavier by " + diff;
      } else {
        balReadout.textContent = "L + E heavier by " + Math.abs(diff);
      }
    }
  }

  function renderBalancePuzzle() {
    const p = balancePuzzles[balIdx];
    curAssets = p.assets;
    curLE = p.le;
    balDone = false;

    if (balProgressEl) {
      balProgressEl.textContent = "Puzzle " + (balIdx + 1) + " / " + balancePuzzles.length;
    }
    if (balScenarioEl) balScenarioEl.textContent = p.title + ": " + p.scenario;
    if (balFeedbackEl) {
      balFeedbackEl.hidden = true;
      balFeedbackEl.className = "feedback-box";
      balFeedbackEl.textContent = "";
    }
    if (balNextBtn) {
      balNextBtn.disabled = true;
      balNextBtn.textContent = balIdx === balancePuzzles.length - 1 ? "Wrap up" : "Next puzzle →";
    }
    updateSeesaw();

    if (!balOptionsEl) return;
    balOptionsEl.innerHTML = "";
    p.options.forEach((opt, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "opt-btn";
      btn.textContent = opt.label;
      btn.addEventListener("click", () => {
        if (balDone) return;
        curAssets = p.assets + opt.dA;
        curLE = p.le + opt.dLE;
        updateSeesaw();

        if (i === 0) {
          balDone = true;
          btn.classList.add("is-correct");
          balOptionsEl.querySelectorAll(".opt-btn").forEach((b) => (b.disabled = true));
          if (balFeedbackEl) {
            balFeedbackEl.hidden = false;
            balFeedbackEl.className = "feedback-box is-good";
            balFeedbackEl.textContent = "Nailed it! " + opt.note;
          }
          if (balNextBtn) balNextBtn.disabled = false;
          balSolvedSet.add(balIdx);
          safeSet("sr-bal-solved", JSON.stringify(Array.from(balSolvedSet)));
          updateKpis();
          launchPartyPop(seesawBeam);
        } else {
          btn.classList.add("is-wrong");
          btn.disabled = true;
          if (balFeedbackEl) {
            balFeedbackEl.hidden = false;
            balFeedbackEl.className = "feedback-box is-warn";
            balFeedbackEl.textContent = "Not quite — " + opt.note;
          }
        }
      });
      balOptionsEl.appendChild(btn);
    });
  }

  if (balHintBtn) {
    balHintBtn.addEventListener("click", () => {
      const p = balancePuzzles[balIdx];
      if (balFeedbackEl) {
        balFeedbackEl.hidden = false;
        balFeedbackEl.className = "feedback-box";
        balFeedbackEl.textContent = "Hint: " + p.hint;
      }
    });
  }

  if (balNextBtn) {
    balNextBtn.addEventListener("click", () => {
      if (balIdx < balancePuzzles.length - 1) {
        balIdx += 1;
        renderBalancePuzzle();
      } else {
        if (balFeedbackEl) {
          balFeedbackEl.hidden = false;
          balFeedbackEl.className = "feedback-box is-good";
          balFeedbackEl.textContent =
            "All 5 puzzles cleared (" + balSolvedSet.size + "/5 solved)! Trial balance champion.";
        }
        balNextBtn.disabled = true;
      }
    });
  }

  if (balResetBtn) {
    balResetBtn.addEventListener("click", renderBalancePuzzle);
  }

  renderBalancePuzzle();

  /* ------------------------------------------------------------------------
     4. Excel Shortcut Speed Trainer (Windows + macOS)
     ------------------------------------------------------------------------ */
  const shortcuts = [
    { cat: "Formula", prompt: "AutoSum selected column", win: "Alt + =", mac: "Cmd + Shift + T", match: (e, os) => (os === "win" ? e.altKey && e.key === "=" : e.metaKey && e.shiftKey && e.key.toLowerCase() === "t") },
    { cat: "Data", prompt: "Toggle Filter dropdowns", win: "Ctrl + Shift + L", mac: "Cmd + Shift + F", match: (e, os) => (os === "win" ? e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "l" : e.metaKey && e.shiftKey && e.key.toLowerCase() === "f") },
    { cat: "Formatting", prompt: "Format as Currency", win: "Ctrl + Shift + $", mac: "Ctrl + Shift + $", match: (e) => e.shiftKey && (e.ctrlKey || e.metaKey) && (e.key === "$" || e.key === "4") },
    { cat: "Formatting", prompt: "Format as Percentage", win: "Ctrl + Shift + %", mac: "Ctrl + Shift + %", match: (e) => e.shiftKey && (e.ctrlKey || e.metaKey) && (e.key === "%" || e.key === "5") },
    { cat: "Formatting", prompt: "Open Format Cells dialog", win: "Ctrl + 1", mac: "Cmd + 1", match: (e, os) => (os === "win" ? e.ctrlKey && e.key === "1" : e.metaKey && e.key === "1") },
    { cat: "Selection", prompt: "Select entire column", win: "Ctrl + Space", mac: "Ctrl + Space", match: (e) => e.ctrlKey && e.key === " " },
    { cat: "Selection", prompt: "Select entire row", win: "Shift + Space", mac: "Shift + Space", match: (e) => e.shiftKey && e.key === " " && !e.ctrlKey && !e.metaKey },
    { cat: "Data", prompt: "Insert today's date", win: "Ctrl + ;", mac: "Ctrl + ;", match: (e) => e.ctrlKey && e.key === ";" },
    { cat: "Magic", prompt: "Run Flash Fill", win: "Ctrl + E", mac: "Ctrl + E", match: (e) => e.ctrlKey && e.key.toLowerCase() === "e" },
    { cat: "Data", prompt: "Convert range to Table", win: "Ctrl + T", mac: "Cmd + T", match: (e, os) => (os === "win" ? e.ctrlKey && e.key.toLowerCase() === "t" : e.metaKey && e.key.toLowerCase() === "t") },
    { cat: "Audit", prompt: "Show / Hide all formulas", win: "Ctrl + `", mac: "Ctrl + `", match: (e) => e.ctrlKey && e.key === "`" },
    { cat: "Editing", prompt: "Edit active cell", win: "F2", mac: "Ctrl + U", match: (e, os) => (os === "win" ? e.key === "F2" : e.ctrlKey && e.key.toLowerCase() === "u") },
  ];

  const isMac = /mac/i.test(navigator.platform || navigator.userAgent || "");
  let exOs = isMac ? "mac" : "win";
  let exMode = "timed";
  let exActive = false;
  let exCurrent = null;
  let exScore = 0;
  let exStreak = 0;
  let exBest = Number(safeGet("sr-excel-best", "0")) || 0;
  let exTimeLeft = 30;
  let exTimer = null;

  const osBtns = Array.from(document.querySelectorAll(".os-btn"));
  const exModeBtns = Array.from(document.querySelectorAll(".ex-mode-btn"));
  const exScoreEl = document.getElementById("ex-score");
  const exStreakEl = document.getElementById("ex-streak");
  const exBestEl = document.getElementById("ex-best");
  const exTimeEl = document.getElementById("ex-time");
  const exCatEl = document.getElementById("ex-cat");
  const exPromptEl = document.getElementById("ex-prompt");
  const exChoicesEl = document.getElementById("ex-choices");
  const exStartBtn = document.getElementById("ex-start");
  const exSkipBtn = document.getElementById("ex-skip");
  const exStopBtn = document.getElementById("ex-stop");
  const exMsgEl = document.getElementById("ex-msg");

  function syncOsUI() {
    osBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-os") === exOs)));
    if (exActive && exCurrent) renderExcelChoices();
  }

  function renderExStats() {
    if (exScoreEl) exScoreEl.textContent = String(exScore);
    if (exStreakEl) exStreakEl.textContent = String(exStreak);
    if (exBestEl) exBestEl.textContent = String(exBest);
    if (exTimeEl) exTimeEl.textContent = exMode === "timed" ? exTimeLeft + "s" : "∞";
  }

  function nextExcelPrompt() {
    let pick = shortcuts[Math.floor(Math.random() * shortcuts.length)];
    if (exCurrent && pick.prompt === exCurrent.prompt) {
      pick = shortcuts[(shortcuts.indexOf(pick) + 1) % shortcuts.length];
    }
    exCurrent = pick;
    if (exCatEl) exCatEl.textContent = pick.cat + " · " + (exOs === "mac" ? "macOS" : "Windows");
    if (exPromptEl) exPromptEl.textContent = pick.prompt;
    renderExcelChoices();
  }

  function renderExcelChoices() {
    if (!exChoicesEl || !exCurrent) return;
    const pool = shortcuts.filter((s) => s.prompt !== exCurrent.prompt);
    const distractors = [];
    while (distractors.length < 3 && pool.length) {
      const idx = Math.floor(Math.random() * pool.length);
      distractors.push(pool.splice(idx, 1)[0]);
    }
    const opts = [exCurrent, ...distractors].sort(() => Math.random() - 0.5);
    exChoicesEl.innerHTML = "";
    opts.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "opt-btn excel-choice-btn";
      btn.textContent = item[exOs];
      btn.addEventListener("click", () => handleExcelGuess(item === exCurrent, btn));
      exChoicesEl.appendChild(btn);
    });
  }

  function handleExcelGuess(correct, clickedBtn) {
    if (!exActive || !exCurrent) return;
    if (correct) {
      exScore += 1;
      exStreak += 1;
      if (exStreak > exBest) {
        exBest = exStreak;
        safeSet("sr-excel-best", String(exBest));
        updateKpis();
      }
      if (exMsgEl) exMsgEl.textContent = "Nice! " + exCurrent.prompt + " → " + exCurrent[exOs];
      if (clickedBtn) clickedBtn.classList.add("is-correct");
      renderExStats();
      window.setTimeout(() => {
        if (exActive) nextExcelPrompt();
      }, 280);
    } else {
      exStreak = 0;
      if (clickedBtn) clickedBtn.classList.add("is-wrong");
      if (exMsgEl) {
        exMsgEl.textContent = "Nope — try again! Hint: " + exCurrent[exOs].split(" ")[0] + "…";
      }
      renderExStats();
    }
  }

  function stopExcel(completed) {
    if (exTimer) {
      window.clearInterval(exTimer);
      exTimer = null;
    }
    exActive = false;
    if (exStartBtn) exStartBtn.disabled = false;
    if (exSkipBtn) exSkipBtn.disabled = true;
    if (exStopBtn) exStopBtn.disabled = true;
    if (completed && exMsgEl) {
      exMsgEl.textContent = "Time! You hit " + exScore + " shortcuts (Best streak: " + exBest + ").";
      if (exScore >= 5) launchPartyPop(exPromptEl);
    } else if (exMsgEl) {
      exMsgEl.textContent = "Stopped — click Start Round to go again!";
    }
  }

  osBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      exOs = btn.getAttribute("data-os") || "win";
      syncOsUI();
    });
  });

  exModeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      exMode = btn.getAttribute("data-ex-mode") || "timed";
      exModeBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      if (!exActive) renderExStats();
    });
  });

  if (exStartBtn) {
    exStartBtn.addEventListener("click", () => {
      if (exTimer) window.clearInterval(exTimer);
      exActive = true;
      exScore = 0;
      exStreak = 0;
      exTimeLeft = 30;
      exStartBtn.disabled = true;
      if (exSkipBtn) exSkipBtn.disabled = false;
      if (exStopBtn) exStopBtn.disabled = false;
      if (exMsgEl) exMsgEl.textContent = "Go! Tap the card or press the shortcut keys.";
      renderExStats();
      nextExcelPrompt();

      if (exMode === "timed") {
        exTimer = window.setInterval(() => {
          exTimeLeft -= 1;
          renderExStats();
          if (exTimeLeft <= 0) stopExcel(true);
        }, 1000);
      }
    });
  }

  if (exSkipBtn) exSkipBtn.addEventListener("click", () => exActive && nextExcelPrompt());
  if (exStopBtn) exStopBtn.addEventListener("click", () => stopExcel(false));

  document.addEventListener("keydown", (event) => {
    if (exActive && exCurrent && (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.key === "F2")) {
      if (exCurrent.match(event, exOs)) {
        event.preventDefault();
        handleExcelGuess(true, null);
        return;
      }
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const tag = (event.target && event.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (event.key.toLowerCase() === "t" && themeBtn) themeBtn.click();
  });

  /* ------------------------------------------------------------------------
     4. 10-Key / Numpad Speed Test
     ------------------------------------------------------------------------ */
  const npModeBtns = Array.from(document.querySelectorAll(".np-mode-btn"));
  const npCountEl = document.getElementById("np-count");
  const npAccEl = document.getElementById("np-acc");
  const npKpmEl = document.getElementById("np-kpm");
  const npBestEl = document.getElementById("np-best");
  const npTimeEl = document.getElementById("np-time");
  const npAutoNext = document.getElementById("np-auto-next");
  const npTargetEl = document.getElementById("np-target");
  const npForm = document.getElementById("np-form");
  const npInput = document.getElementById("np-input");
  const npSubmit = document.getElementById("np-submit");
  const npStartBtn = document.getElementById("np-start");
  const npStopBtn = document.getElementById("np-stop");
  const npMsgEl = document.getElementById("np-msg");

  let npMode = "int";
  let npActive = false;
  let npTimer = null;
  let npTimeLeft = 30;
  let npTarget = "48210";
  let npEntries = 0;
  let npCorrect = 0;
  let npChars = 0;
  let npBest = Number(safeGet("sr-numpad-best", "0")) || 0;

  function genNumber(mode) {
    const pickMode = mode === "mix" ? (Math.random() < 0.5 ? "int" : "dec") : mode;
    if (pickMode === "dec") {
      const whole = 10 + Math.floor(Math.random() * 9890);
      const cents = String(Math.floor(Math.random() * 100)).padStart(2, "0");
      return whole + "." + cents;
    }
    const digits = 4 + Math.floor(Math.random() * 3); // 4-6 digits
    const min = Math.pow(10, digits - 1);
    return String(min + Math.floor(Math.random() * (min * 9)));
  }

  function renderNpStats() {
    const elapsedSec = Math.max(1, 30 - npTimeLeft);
    const kpm = npActive || npChars > 0 ? Math.round((npChars / elapsedSec) * 60) : 0;
    const acc = npEntries > 0 ? Math.round((npCorrect / npEntries) * 100) : 100;
    if (npCountEl) npCountEl.textContent = String(npCorrect);
    if (npAccEl) npAccEl.textContent = acc + "%";
    if (npKpmEl) npKpmEl.textContent = String(kpm);
    if (npBestEl) npBestEl.textContent = String(npBest);
    if (npTimeEl) npTimeEl.textContent = npTimeLeft + "s";
    return kpm;
  }

  function setNextNpTarget() {
    npTarget = genNumber(npMode);
    if (npTargetEl) npTargetEl.textContent = npTarget;
    if (npInput) {
      npInput.value = "";
      npInput.classList.remove("is-good", "is-bad");
    }
  }

  function submitNpEntry(raw) {
    if (!npActive) return;
    const val = (raw || "").trim().replace(/,/g, "");
    if (!val) return;
    npEntries += 1;
    if (val === npTarget) {
      npCorrect += 1;
      npChars += npTarget.length;
      if (npInput) {
        npInput.classList.remove("is-bad");
        npInput.classList.add("is-good");
      }
      renderNpStats();
      setNextNpTarget();
    } else {
      if (npInput) {
        npInput.classList.remove("is-good");
        npInput.classList.add("is-bad");
      }
      if (npMsgEl) npMsgEl.textContent = "Missed " + npTarget + " — keep going!";
      renderNpStats();
      setNextNpTarget();
    }
  }

  function stopNumpad(completed) {
    if (npTimer) {
      window.clearInterval(npTimer);
      npTimer = null;
    }
    npActive = false;
    if (npInput) npInput.disabled = true;
    if (npSubmit) npSubmit.disabled = true;
    if (npStartBtn) npStartBtn.disabled = false;
    if (npStopBtn) npStopBtn.disabled = true;
    const finalKpm = renderNpStats();

    if (completed) {
      if (finalKpm > npBest && npCorrect > 0) {
        npBest = finalKpm;
        safeSet("sr-numpad-best", String(npBest));
        renderNpStats();
        updateKpis();
        if (npMsgEl) npMsgEl.textContent = "New best speed: " + npBest + " KPM!";
        launchPartyPop(npTargetEl);
      } else if (npMsgEl) {
        npMsgEl.textContent = "Done! " + npCorrect + " exact entries (" + finalKpm + " KPM).";
      }
    } else if (npMsgEl) {
      npMsgEl.textContent = "Stopped — click Start 30s Test to go again.";
    }
  }

  npModeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      npMode = btn.getAttribute("data-np-mode") || "int";
      npModeBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      if (!npActive) {
        npTarget = genNumber(npMode);
        if (npTargetEl) npTargetEl.textContent = npTarget;
      }
    });
  });

  if (npStartBtn) {
    npStartBtn.addEventListener("click", () => {
      if (npTimer) window.clearInterval(npTimer);
      npActive = true;
      npTimeLeft = 30;
      npEntries = 0;
      npCorrect = 0;
      npChars = 0;
      if (npInput) {
        npInput.disabled = false;
        npInput.placeholder = "Type digits…";
      }
      if (npSubmit) npSubmit.disabled = false;
      npStartBtn.disabled = true;
      if (npStopBtn) npStopBtn.disabled = false;
      if (npMsgEl) npMsgEl.textContent = "Go! Type each number cleanly.";
      setNextNpTarget();
      renderNpStats();
      if (npInput) npInput.focus();

      npTimer = window.setInterval(() => {
        npTimeLeft -= 1;
        renderNpStats();
        if (npTimeLeft <= 0) stopNumpad(true);
      }, 1000);
    });
  }

  if (npStopBtn) npStopBtn.addEventListener("click", () => stopNumpad(false));

  if (npForm && npInput) {
    npForm.addEventListener("submit", (e) => {
      e.preventDefault();
      submitNpEntry(npInput.value);
    });
    npInput.addEventListener("input", () => {
      if (!npActive || !npAutoNext || !npAutoNext.checked) return;
      const cleaned = npInput.value.trim().replace(/,/g, "");
      if (cleaned === npTarget) submitNpEntry(cleaned);
    });
  }

  syncOsUI();
  renderExStats();
  renderNpStats();
  updateKpis();
})();
