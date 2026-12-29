/* ==========================================================================
   sarangrahan — Focus Room Logic
   Pomodoro timer + synthesized Web Audio ambient mixer + study checklist.
   Zero external audio files; lazy AudioContext created only on interaction.
   ========================================================================== */
(function () {
  "use strict";

  const root = document.documentElement;
  const DEFAULT_TITLE = "Focus Room — sarangrahan";

  function safeGet(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : v;
    } catch {
      return fallback;
    }
  }

  function safeSet(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch {
      /* ignore */
    }
  }

  function todayKey() {
    const d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }

  /* ------------------------------------------------------------------------
     Theme, Accent & Year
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
      themeBtn.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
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

  /* ------------------------------------------------------------------------
     Pomodoro Timer
     ------------------------------------------------------------------------ */
  const clockDisplay = document.getElementById("clock-display");
  const clockFill = document.getElementById("clock-fill");
  const clockTrack = document.getElementById("clock-track");
  const timerToggle = document.getElementById("timer-toggle");
  const timerReset = document.getElementById("timer-reset");
  const timerSkip = document.getElementById("timer-skip");
  const timerMsg = document.getElementById("timer-msg");
  const chimeToggle = document.getElementById("chime-toggle");
  const sessionCountEl = document.getElementById("session-count");
  const presetBtns = Array.from(document.querySelectorAll(".preset-btn"));
  const phaseBtns = Array.from(document.querySelectorAll(".phase-btn"));

  let workMins = 25;
  let breakMins = 5;
  let phase = "focus"; // focus | break
  let totalSec = workMins * 60;
  let remainingSec = totalSec;
  let running = false;
  let tickId = null;
  let chimeMuted = safeGet("sr-focus-mute-chime", "false") === "true";

  let stats = { date: todayKey(), count: 0 };
  try {
    const saved = JSON.parse(safeGet("sr-focus-stats", "null"));
    if (saved && saved.date === todayKey() && Number.isFinite(saved.count)) {
      stats = saved;
    }
  } catch {
    /* keep defaults */
  }
  if (sessionCountEl) sessionCountEl.textContent = String(stats.count);

  function fmt(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
  }

  function renderClock() {
    const text = fmt(remainingSec);
    if (clockDisplay) clockDisplay.textContent = text;
    const pct = totalSec > 0 ? Math.min(100, Math.max(0, ((totalSec - remainingSec) / totalSec) * 100)) : 0;
    if (clockFill) clockFill.style.width = pct.toFixed(1) + "%";
    if (clockTrack) clockTrack.setAttribute("aria-valuenow", String(Math.round(pct)));
    if (timerToggle) {
      timerToggle.textContent = running ? "Pause" : phase === "focus" ? "Start Focus" : "Start Break";
    }
    phaseBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-phase") === phase)));
    document.title = running ? text + " · " + (phase === "focus" ? "Focus" : "Break") : DEFAULT_TITLE;
  }

  function playChime() {
    if (chimeMuted) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      g.gain.setValueAtTime(0.001, now + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.12, now + i * 0.14 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.45);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.5);
    });
  }

  function stopTick() {
    if (tickId) {
      window.clearInterval(tickId);
      tickId = null;
    }
    running = false;
  }

  function switchPhase(nextPhase, completedFocus) {
    stopTick();
    phase = nextPhase;
    totalSec = (phase === "focus" ? workMins : breakMins) * 60;
    remainingSec = totalSec;

    if (completedFocus) {
      stats.date = todayKey();
      stats.count += 1;
      safeSet("sr-focus-stats", JSON.stringify(stats));
      if (sessionCountEl) sessionCountEl.textContent = String(stats.count);
      if (timerMsg) timerMsg.textContent = "Focus complete! Time for a " + breakMins + " min break.";
    } else if (timerMsg) {
      timerMsg.textContent = phase === "focus" ? "Ready for a focused sprint." : "Relax — take a quick breather.";
    }
    renderClock();
  }

  function toggleTimer() {
    if (running) {
      stopTick();
      if (timerMsg) timerMsg.textContent = "Paused.";
      renderClock();
      return;
    }
    running = true;
    if (timerMsg) timerMsg.textContent = phase === "focus" ? "Stay locked in…" : "Enjoy your break!";
    tickId = window.setInterval(() => {
      remainingSec -= 1;
      if (remainingSec <= 0) {
        playChime();
        if (phase === "focus") switchPhase("break", true);
        else switchPhase("focus", false);
      } else {
        renderClock();
      }
    }, 1000);
    renderClock();
  }

  function resetTimer() {
    stopTick();
    totalSec = (phase === "focus" ? workMins : breakMins) * 60;
    remainingSec = totalSec;
    if (timerMsg) timerMsg.textContent = "Timer reset.";
    renderClock();
  }

  if (timerToggle) timerToggle.addEventListener("click", toggleTimer);
  if (timerReset) timerReset.addEventListener("click", resetTimer);
  if (timerSkip) {
    timerSkip.addEventListener("click", () =>
      switchPhase(phase === "focus" ? "break" : "focus", false)
    );
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      workMins = Number(btn.getAttribute("data-work")) || 25;
      breakMins = Number(btn.getAttribute("data-break")) || 5;
      presetBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      stopTick();
      phase = "focus";
      totalSec = workMins * 60;
      remainingSec = totalSec;
      if (timerMsg) timerMsg.textContent = "Switched to " + workMins + " / " + breakMins + " preset.";
      renderClock();
    });
  });

  phaseBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      switchPhase(btn.getAttribute("data-phase") || "focus", false);
    });
  });

  function syncChimeBtn() {
    if (!chimeToggle) return;
    chimeToggle.setAttribute("aria-pressed", String(chimeMuted));
    chimeToggle.textContent = chimeMuted ? "🔕" : "🔔";
    chimeToggle.setAttribute("aria-label", chimeMuted ? "Unmute completion chime" : "Mute completion chime");
  }
  syncChimeBtn();
  if (chimeToggle) {
    chimeToggle.addEventListener("click", () => {
      chimeMuted = !chimeMuted;
      safeSet("sr-focus-mute-chime", String(chimeMuted));
      syncChimeBtn();
    });
  }

  /* ------------------------------------------------------------------------
     Web Audio Ambient Sound Mixer (lazy, zero MP3 downloads)
     ------------------------------------------------------------------------ */
  let audioCtx = null;
  const activeSounds = {};
  const ambientMsg = document.getElementById("ambient-msg");
  const ambientStopBtn = document.getElementById("ambient-stop");
  const soundToggles = Array.from(document.querySelectorAll(".ambient-toggle"));
  const soundSliders = Array.from(document.querySelectorAll("[data-sound-vol]"));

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

  function createNoiseBuffer(ctx, kind) {
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      if (kind === "brown") {
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      } else {
        data[i] = white * 0.45;
      }
    }
    return buffer;
  }

  function startSound(name) {
    const ctx = ensureAudio();
    if (!ctx) {
      if (ambientMsg) ambientMsg.textContent = "Web Audio isn't available in this browser.";
      return false;
    }
    const slider = document.querySelector('[data-sound-vol="' + name + '"]');
    const vol = Number(slider ? slider.value : 0.35);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.connect(ctx.destination);

    const nodes = [];
    if (name === "brown" || name === "rain") {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, name);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = name === "brown" ? "lowpass" : "bandpass";
      filter.frequency.value = name === "brown" ? 260 : 1150;
      if (name === "rain") filter.Q.value = 0.6;
      src.connect(filter);
      filter.connect(gain);
      src.start();
      nodes.push(src);
    } else if (name === "hum") {
      [110, 164.81, 220].forEach((freq) => {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = freq;
        const subGain = ctx.createGain();
        subGain.gain.value = 0.14;
        osc.connect(subGain);
        subGain.connect(gain);
        osc.start();
        nodes.push(osc);
      });
    }
    activeSounds[name] = { nodes, gain };
    return true;
  }

  function stopSound(name) {
    const entry = activeSounds[name];
    if (!entry) return;
    entry.nodes.forEach((n) => {
      try {
        n.stop();
        n.disconnect();
      } catch {
        /* ignore */
      }
    });
    try {
      entry.gain.disconnect();
    } catch {
      /* ignore */
    }
    delete activeSounds[name];
  }

  function updateAmbientMsg() {
    if (!ambientMsg) return;
    const keys = Object.keys(activeSounds);
    ambientMsg.textContent = keys.length
      ? "Playing: " + keys.join(", ") + "."
      : "All ambient sounds muted.";
  }

  soundToggles.forEach((btn) => {
    btn.addEventListener("click", () => {
      const name = btn.getAttribute("data-sound");
      if (!name) return;
      if (activeSounds[name]) {
        stopSound(name);
        btn.setAttribute("aria-pressed", "false");
      } else if (startSound(name)) {
        btn.setAttribute("aria-pressed", "true");
      }
      updateAmbientMsg();
    });
  });

  soundSliders.forEach((slider) => {
    slider.addEventListener("input", () => {
      const name = slider.getAttribute("data-sound-vol");
      if (activeSounds[name] && audioCtx) {
        activeSounds[name].gain.gain.setTargetAtTime(Number(slider.value), audioCtx.currentTime, 0.04);
      }
    });
  });

  if (ambientStopBtn) {
    ambientStopBtn.addEventListener("click", () => {
      Object.keys(activeSounds).forEach(stopSound);
      soundToggles.forEach((b) => b.setAttribute("aria-pressed", "false"));
      updateAmbientMsg();
    });
  }

  /* ------------------------------------------------------------------------
     Study Checklist (localStorage persisted)
     ------------------------------------------------------------------------ */
  const taskForm = document.getElementById("task-form");
  const taskInput = document.getElementById("task-input");
  const taskListEl = document.getElementById("task-list");
  const clearDoneBtn = document.getElementById("clear-done-btn");
  const activeTaskBanner = document.getElementById("active-task-banner");

  let tasks = [];
  try {
    const saved = JSON.parse(safeGet("sr-focus-tasks", "[]"));
    if (Array.isArray(saved)) tasks = saved;
  } catch {
    tasks = [];
  }

  function saveTasks() {
    safeSet("sr-focus-tasks", JSON.stringify(tasks));
  }

  function renderTasks() {
    if (!taskListEl) return;
    taskListEl.innerHTML = "";
    const pinned = tasks.find((t) => t.pinned && !t.done);
    if (activeTaskBanner) {
      activeTaskBanner.textContent = pinned
        ? "Focus goal: " + pinned.text
        : "No task pinned — just vibe and focus.";
    }

    if (!tasks.length) {
      const li = document.createElement("li");
      li.className = "hint-text";
      li.textContent = "Add a quick goal above to stay on track!";
      taskListEl.appendChild(li);
      return;
    }

    tasks.forEach((task) => {
      const li = document.createElement("li");
      li.className = "task-item";
      if (task.done) li.classList.add("is-done");
      if (task.pinned && !task.done) li.classList.add("is-pinned");

      const chk = document.createElement("input");
      chk.type = "checkbox";
      chk.className = "task-check";
      chk.checked = Boolean(task.done);
      chk.setAttribute("aria-label", "Mark " + task.text + " complete");
      chk.addEventListener("change", () => {
        task.done = chk.checked;
        if (task.done) task.pinned = false;
        saveTasks();
        renderTasks();
      });

      const txt = document.createElement("span");
      txt.className = "task-text";
      txt.textContent = task.text;

      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "task-mini-btn";
      pin.setAttribute("aria-pressed", String(Boolean(task.pinned)));
      pin.setAttribute("aria-label", "Pin " + task.text + " as current focus goal");
      pin.textContent = "📌";
      pin.addEventListener("click", () => {
        const willPin = !task.pinned;
        tasks.forEach((t) => (t.pinned = false));
        task.pinned = willPin;
        task.done = false;
        saveTasks();
        renderTasks();
      });

      const del = document.createElement("button");
      del.type = "button";
      del.className = "task-mini-btn";
      del.setAttribute("aria-label", "Delete " + task.text);
      del.textContent = "×";
      del.addEventListener("click", () => {
        tasks = tasks.filter((t) => t.id !== task.id);
        saveTasks();
        renderTasks();
      });

      li.append(chk, txt, pin, del);
      taskListEl.appendChild(li);
    });
  }

  if (taskForm && taskInput) {
    taskForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = taskInput.value.trim();
      if (!text) return;
      tasks.unshift({
        id: "t-" + Date.now() + "-" + Math.random().toString(36).slice(2, 5),
        text,
        done: false,
        pinned: tasks.length === 0,
      });
      taskInput.value = "";
      saveTasks();
      renderTasks();
    });
  }

  if (clearDoneBtn) {
    clearDoneBtn.addEventListener("click", () => {
      tasks = tasks.filter((t) => !t.done);
      saveTasks();
      renderTasks();
    });
  }

  /* Shortcuts */
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) {
      return;
    }
    if (e.key === " ") {
      e.preventDefault();
      toggleTimer();
    } else if (e.key.toLowerCase() === "r") {
      resetTimer();
    } else if (e.key.toLowerCase() === "t" && themeBtn) {
      themeBtn.click();
    }
  });

  renderClock();
  renderTasks();
})();
