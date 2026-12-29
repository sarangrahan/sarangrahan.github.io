/* ==========================================================================
   sarangrahan Live TV — Multi-Filter iptv-org JSON API + Custom HLS Player
   Joins channels.json + streams.json + feeds.json + logos.json + lookup maps
   for cascading Country -> Language -> Category filtering, multi-source &
   HLS quality switching, automatic backup failover, and clear error alerts.
   ========================================================================== */
(function () {
  "use strict";

  const root = document.documentElement;
  const API_BASE = "https://iptv-org.github.io/api";
  const PAGE_SIZE = 36;

  function safeGet(key, fallback) {
    try {
      const val = localStorage.getItem(key);
      return val === null ? fallback : val;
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

  function loadJson(key, fallback) {
    try {
      const parsed = JSON.parse(safeGet(key, "null"));
      return parsed !== null ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  /* ------------------------------------------------------------------------
     Theme & Accent Sync
     ------------------------------------------------------------------------ */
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
     DOM References
     ------------------------------------------------------------------------ */
  const video = document.getElementById("tv-video");
  const playerShell = document.getElementById("tv-player-shell");
  const statusPill = document.getElementById("tv-status-pill");
  const nowName = document.getElementById("tv-now-name");
  const favCurrentBtn = document.getElementById("tv-fav-current");
  const openExternal = document.getElementById("tv-open-external");

  const stateOverlay = document.getElementById("tv-state-overlay");
  const stateIcon = document.getElementById("tv-state-icon");
  const stateTitle = document.getElementById("tv-state-title");
  const stateSub = document.getElementById("tv-state-sub");
  const stateActions = document.getElementById("tv-state-actions");
  const retryBtn = document.getElementById("tv-retry-btn");
  const skipErrBtn = document.getElementById("tv-skip-err-btn");

  const alertBanner = document.getElementById("tv-alert-banner");
  const alertText = document.getElementById("tv-alert-text");
  const alertNextBtn = document.getElementById("tv-alert-next");
  const alertCloseBtn = document.getElementById("tv-alert-close");

  const playBtn = document.getElementById("tv-play-btn");
  const prevBtn = document.getElementById("tv-prev-btn");
  const nextBtn = document.getElementById("tv-next-btn");
  const muteBtn = document.getElementById("tv-mute-btn");
  const volSlider = document.getElementById("tv-vol-slider");
  const qualitySelect = document.getElementById("tv-quality-select");
  const fitBtn = document.getElementById("tv-fit-btn");
  const pipBtn = document.getElementById("tv-pip-btn");
  const fsBtn = document.getElementById("tv-fs-btn");

  const metaTitle = document.getElementById("tv-meta-title");
  const metaSub = document.getElementById("tv-meta-sub");
  const metaCat = document.getElementById("tv-meta-cat");
  const metaLang = document.getElementById("tv-meta-lang");
  const metaRes = document.getElementById("tv-meta-res");

  const searchForm = document.getElementById("tv-search-form");
  const searchInput = document.getElementById("tv-search-input");
  const modeAllBtn = document.getElementById("tv-mode-all");
  const modeFavsBtn = document.getElementById("tv-mode-favs");
  const clearFiltersBtn = document.getElementById("tv-clear-filters");
  const filtersBox = document.getElementById("tv-filters");
  const countrySelect = document.getElementById("tv-filter-country");
  const langSelect = document.getElementById("tv-filter-lang");
  const catSelect = document.getElementById("tv-filter-cat");

  const viewBtns = Array.from(document.querySelectorAll("[data-tv-view]"));
  const listStatus = document.getElementById("tv-list-status");
  const channelListEl = document.getElementById("tv-channel-list");
  const moreBtn = document.getElementById("tv-more-btn");
  const favCountEl = document.getElementById("tv-fav-count");
  const announceEl = document.getElementById("tv-announce");

  const settingsToggle = document.getElementById("tv-settings-toggle");
  const settingsPanel = document.getElementById("tv-settings-panel");
  const settingsClose = document.getElementById("tv-settings-close");
  const m3uForm = document.getElementById("tv-m3u-form");
  const m3uInput = document.getElementById("tv-m3u-input");
  const settingsMsg = document.getElementById("tv-settings-msg");
  const httpsOnlyToggle = document.getElementById("tv-https-only");
  const workingFirstToggle = document.getElementById("tv-working-first");
  const clearHealthBtn = document.getElementById("tv-clear-health");
  const recentWrap = document.getElementById("tv-recent-wrap");
  const recentStrip = document.getElementById("tv-recent-strip");
  const recentClearBtn = document.getElementById("tv-recent-clear");

  /* ------------------------------------------------------------------------
     State
     ------------------------------------------------------------------------ */
  const state = {
    hls: null,
    mode: "catalog", // catalog | favs | custom
    catalog: [], // merged channels with streams[]
    customChannels: [],
    filtered: [],
    visibleCount: PAGE_SIZE,
    countryMap: {},
    langMap: {},
    catMap: {},
    country: safeGet("sr-tv-country", "IN"),
    language: safeGet("sr-tv-lang", "ALL"),
    category: safeGet("sr-tv-cat", "ALL"),
    httpsOnly: safeGet("sr-tv-https", "true") !== "false",
    workingFirst: safeGet("sr-tv-working-first", "true") !== "false",
    health: loadJson("sr-tv-health", {}),
    recent: loadJson("sr-tv-recent", []),
    viewMode: safeGet("sr-tv-view", "grid"),
    favorites: loadJson("sr-tv-favs", []),
    currentChannel: null,
    currentIndex: -1,
    activeStreamIdx: 0,
    triedStreamIndices: new Set(),
    playTimeout: null,
  };

  if (httpsOnlyToggle) httpsOnlyToggle.checked = state.httpsOnly;
  if (workingFirstToggle) workingFirstToggle.checked = state.workingFirst;

  function markHealth(chId, status) {
    if (!chId) return;
    state.health[chId] = status;
    safeSet("sr-tv-health", JSON.stringify(state.health));
    channelListEl.querySelectorAll(".tv-ch-item").forEach((li) => {
      if (li.getAttribute("data-id") !== chId) return;
      li.classList.toggle("is-health-bad", status === "bad");
      let dot = li.querySelector(".tv-health-dot");
      if (!dot) {
        dot = document.createElement("span");
        dot.className = "tv-health-dot";
        li.appendChild(dot);
      }
      dot.classList.toggle("is-ok", status === "ok");
      dot.classList.toggle("is-bad", status === "bad");
      dot.textContent = status === "ok" ? "✓" : "✕";
      dot.setAttribute("title", status === "ok" ? "Worked recently" : "Failed to load recently");
    });
  }

  function recordRecent(ch) {
    if (!ch || !ch.id) return;
    state.recent = [ch, ...state.recent.filter((r) => r.id !== ch.id)].slice(0, 6);
    safeSet("sr-tv-recent", JSON.stringify(state.recent));
    renderRecent();
  }

  function renderRecent() {
    if (!recentWrap || !recentStrip) return;
    if (!state.recent.length) {
      recentWrap.hidden = true;
      return;
    }
    recentWrap.hidden = false;
    recentStrip.innerHTML = "";
    state.recent.forEach((ch) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tv-recent-pill";
      btn.textContent = "● " + ch.name;
      btn.addEventListener("click", () => playChannel(ch, -1));
      recentStrip.appendChild(btn);
    });
  }

  if (workingFirstToggle) {
    workingFirstToggle.addEventListener("change", () => {
      state.workingFirst = workingFirstToggle.checked;
      safeSet("sr-tv-working-first", String(state.workingFirst));
      applyFilter();
    });
  }

  if (clearHealthBtn) {
    clearHealthBtn.addEventListener("click", () => {
      state.health = {};
      safeSet("sr-tv-health", "{}");
      if (settingsMsg) settingsMsg.textContent = "Cleared saved channel health history.";
      applyFilter();
    });
  }

  if (recentClearBtn) {
    recentClearBtn.addEventListener("click", () => {
      state.recent = [];
      safeSet("sr-tv-recent", "[]");
      renderRecent();
    });
  }

  function announce(msg) {
    if (announceEl) announceEl.textContent = msg;
  }

  function showAlert(msg) {
    if (!alertBanner || !alertText) return;
    alertText.textContent = msg;
    alertBanner.hidden = false;
  }

  function hideAlert() {
    if (alertBanner) alertBanner.hidden = true;
  }

  if (alertCloseBtn) alertCloseBtn.addEventListener("click", hideAlert);
  if (alertNextBtn) alertNextBtn.addEventListener("click", () => zap(1));

  /* ------------------------------------------------------------------------
     Settings & Custom M3U
     ------------------------------------------------------------------------ */
  function setSettingsOpen(open) {
    if (!settingsPanel || !settingsToggle) return;
    settingsPanel.hidden = !open;
    settingsToggle.setAttribute("aria-expanded", String(open));
    if (open && m3uInput) m3uInput.focus();
  }

  if (settingsToggle) {
    settingsToggle.addEventListener("click", () =>
      setSettingsOpen(Boolean(settingsPanel && settingsPanel.hidden))
    );
  }
  if (settingsClose) {
    settingsClose.addEventListener("click", () => setSettingsOpen(false));
  }

  function parseM3U(text) {
    const lines = text.split(/\r?\n/);
    const map = new Map();
    let pending = null;
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i].trim();
      if (!line) continue;
      if (line.startsWith("#EXTINF")) {
        const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
        const groupMatch = line.match(/group-title="([^"]*)"/i);
        const commaIdx = line.lastIndexOf(",");
        const name = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : "Channel";
        pending = {
          name: name.replace(/\s*\([^)]*p\)\s*/i, " ").trim() || name,
          logo: logoMatch ? logoMatch[1].trim() : "",
          group: groupMatch ? groupMatch[1].split(";")[0].trim() : "general",
        };
      } else if (!line.startsWith("#") && /^https?:\/\//i.test(line)) {
        const name = (pending && pending.name) || "Channel " + (map.size + 1);
        const id = "m3u-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        if (!map.has(id)) {
          map.set(id, {
            id,
            name,
            country: "CUSTOM",
            categories: [((pending && pending.group) || "general").toLowerCase()],
            languages: [],
            logo: (pending && pending.logo) || "",
            streams: [],
          });
        }
        map.get(id).streams.push({
          url: line,
          quality: "",
          labels: [],
        });
        pending = null;
      }
    }
    return Array.from(map.values());
  }

  if (m3uForm && m3uInput) {
    m3uForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const url = m3uInput.value.trim();
      if (!/^https?:\/\//i.test(url)) {
        if (settingsMsg) settingsMsg.textContent = "Enter a valid http/https M3U playlist URL.";
        return;
      }
      if (settingsMsg) settingsMsg.textContent = "Loading custom M3U…";
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error("HTTP " + res.status);
        state.customChannels = parseM3U(await res.text());
        state.mode = "custom";
        syncModeUI();
        applyFilter();
        if (settingsMsg) settingsMsg.textContent = "Loaded " + state.customChannels.length + " channels!";
      } catch {
        if (settingsMsg) settingsMsg.textContent = "Could not load that M3U URL (check CORS or address).";
      }
    });
  }

  if (httpsOnlyToggle) {
    httpsOnlyToggle.addEventListener("change", () => {
      state.httpsOnly = httpsOnlyToggle.checked;
      safeSet("sr-tv-https", String(state.httpsOnly));
      applyFilter();
    });
  }

  /* ------------------------------------------------------------------------
     Load & Join iptv-org Structured JSON API
     ------------------------------------------------------------------------ */
  function parseQualityNum(q) {
    const m = String(q || "").match(/(\d+)/);
    return m ? Number(m[1]) : 0;
  }

  async function fetchJson(name) {
    const res = await fetch(API_BASE + "/" + name);
    if (!res.ok) throw new Error(name + " HTTP " + res.status);
    return res.json();
  }

  async function loadCatalog() {
    if (listStatus) listStatus.textContent = "Loading iptv-org JSON database…";
    try {
      const [channels, streams, feeds, logos, countries, languages, categories] =
        await Promise.all([
          fetchJson("channels.json"),
          fetchJson("streams.json"),
          fetchJson("feeds.json"),
          fetchJson("logos.json").catch(() => []),
          fetchJson("countries.json").catch(() => []),
          fetchJson("languages.json").catch(() => []),
          fetchJson("categories.json").catch(() => []),
        ]);

      countries.forEach((c) => {
        if (c && c.code) state.countryMap[c.code] = c.name || c.code;
      });
      languages.forEach((l) => {
        if (l && l.code) state.langMap[l.code] = l.name || l.code;
      });
      categories.forEach((c) => {
        if (c && c.id) state.catMap[c.id] = c.name || c.id;
      });

      // Map channel -> languages via feeds.json
      const feedLangsByChannel = new Map();
      const feedLangsByKey = new Map();
      feeds.forEach((f) => {
        if (!f || !f.channel || !Array.isArray(f.languages)) return;
        const chSet = feedLangsByChannel.get(f.channel) || new Set();
        f.languages.forEach((code) => chSet.add(code));
        feedLangsByChannel.set(f.channel, chSet);
        if (f.id) feedLangsByKey.set(f.channel + "|" + f.id, f.languages);
      });

      // Map channel -> best logo
      const logoByChannel = new Map();
      logos.forEach((l) => {
        if (!l || !l.channel || !l.url || !/^https:\/\//i.test(l.url)) return;
        if (!logoByChannel.has(l.channel) || l.in_use) {
          logoByChannel.set(l.channel, l.url);
        }
      });

      // Group streams by channel ID
      const streamsByChannel = new Map();
      streams.forEach((s) => {
        if (!s || !s.channel || !s.url || !/^https?:\/\//i.test(s.url)) return;
        const list = streamsByChannel.get(s.channel) || [];
        const feedLangs = s.feed ? feedLangsByKey.get(s.channel + "|" + s.feed) || [] : [];
        list.push({
          url: s.url,
          quality: s.quality || "",
          title: s.title || "",
          labels: Array.isArray(s.labels) ? s.labels : [],
          languages: feedLangs,
        });
        streamsByChannel.set(s.channel, list);
      });

      // Join everything into one clean catalog (only channels with at least 1 stream, non-NSFW)
      const joined = [];
      channels.forEach((ch) => {
        if (!ch || !ch.id || ch.is_nsfw) return;
        const chStreams = streamsByChannel.get(ch.id);
        if (!chStreams || !chStreams.length) return;

        // Deduplicate stream URLs & sort HTTPS + highest quality first
        const seenUrl = new Set();
        const uniqStreams = chStreams
          .filter((st) => {
            if (seenUrl.has(st.url)) return false;
            seenUrl.add(st.url);
            return true;
          })
          .sort((a, b) => {
            const ah = a.url.startsWith("https://") ? 1 : 0;
            const bh = b.url.startsWith("https://") ? 1 : 0;
            if (ah !== bh) return bh - ah;
            return parseQualityNum(b.quality) - parseQualityNum(a.quality);
          });

        const langSet = new Set(feedLangsByChannel.get(ch.id) || []);
        uniqStreams.forEach((st) => st.languages.forEach((l) => langSet.add(l)));

        joined.push({
          id: ch.id,
          name: ch.name || ch.id,
          country: ch.country || "ZZ",
          categories: Array.isArray(ch.categories) && ch.categories.length ? ch.categories : ["general"],
          languages: Array.from(langSet),
          logo: logoByChannel.get(ch.id) || "",
          streams: uniqStreams,
        });
      });

      joined.sort((a, b) => a.name.localeCompare(b.name));
      state.catalog = joined;
      populateCountryOptions();
      populateFacetOptions();
      applyFilter();
    } catch {
      if (listStatus) {
        listStatus.textContent = "Couldn't reach iptv-org JSON API — try Settings (⚙) for a custom M3U URL.";
      }
      showAlert("Unable to load the iptv-org channel database. Check your internet connection or use a custom M3U link.");
    }
  }

  /* ------------------------------------------------------------------------
     Cascading Filter Options (Country -> Language -> Category with counts!)
     ------------------------------------------------------------------------ */
  function getBasePool() {
    let base =
      state.mode === "favs"
        ? state.favorites
        : state.mode === "custom"
        ? state.customChannels
        : state.catalog;
    if (state.httpsOnly) {
      base = base.filter((ch) =>
        Array.isArray(ch.streams) && ch.streams.some((s) => s.url.startsWith("https://"))
      );
    }
    return base;
  }

  function populateCountryOptions() {
    if (!countrySelect) return;
    const pool = getBasePool();
    const counts = new Map();
    pool.forEach((ch) => counts.set(ch.country, (counts.get(ch.country) || 0) + 1));

    const prev = state.country;
    countrySelect.innerHTML = "";
    const allOpt = document.createElement("option");
    allOpt.value = "ALL";
    allOpt.textContent = "All Countries (" + pool.length + ")";
    countrySelect.appendChild(allOpt);

    const sorted = Array.from(counts.entries()).sort((a, b) => {
      if (a[0] === "IN") return -1;
      if (b[0] === "IN") return 1;
      const na = state.countryMap[a[0]] || a[0];
      const nb = state.countryMap[b[0]] || b[0];
      return na.localeCompare(nb);
    });

    sorted.forEach(([code, cnt]) => {
      const opt = document.createElement("option");
      opt.value = code;
      opt.textContent = (state.countryMap[code] || code) + " (" + cnt + ")";
      countrySelect.appendChild(opt);
    });

    state.country = counts.has(prev) || prev === "ALL" ? prev : "ALL";
    countrySelect.value = state.country;
  }

  function populateFacetOptions() {
    if (!langSelect || !catSelect) return;
    const pool = getBasePool().filter(
      (ch) => state.country === "ALL" || ch.country === state.country
    );

    // Languages within selected country
    const langCounts = new Map();
    pool.forEach((ch) => {
      ch.languages.forEach((code) => {
        langCounts.set(code, (langCounts.get(code) || 0) + 1);
      });
    });

    langSelect.innerHTML = "";
    const allLang = document.createElement("option");
    allLang.value = "ALL";
    allLang.textContent = "All Languages";
    langSelect.appendChild(allLang);

    Array.from(langCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .forEach(([code, cnt]) => {
        const opt = document.createElement("option");
        opt.value = code;
        opt.textContent = (state.langMap[code] || code.toUpperCase()) + " (" + cnt + ")";
        langSelect.appendChild(opt);
      });
    if (state.language !== "ALL" && !langCounts.has(state.language)) {
      state.language = "ALL";
    }
    langSelect.value = state.language;

    // Categories within selected country + language
    const catPool =
      state.language === "ALL"
        ? pool
        : pool.filter((ch) => ch.languages.includes(state.language));

    const catCounts = new Map();
    catPool.forEach((ch) => {
      ch.categories.forEach((cat) => {
        catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
      });
    });

    catSelect.innerHTML = "";
    const allCat = document.createElement("option");
    allCat.value = "ALL";
    allCat.textContent = "All Types";
    catSelect.appendChild(allCat);

    Array.from(catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .forEach(([id, cnt]) => {
        const opt = document.createElement("option");
        opt.value = id;
        const name = state.catMap[id] || id.charAt(0).toUpperCase() + id.slice(1);
        opt.textContent = name + " (" + cnt + ")";
        catSelect.appendChild(opt);
      });
    if (state.category !== "ALL" && !catCounts.has(state.category)) {
      state.category = "ALL";
    }
    catSelect.value = state.category;
  }

  function applyFilter() {
    const q = (searchInput ? searchInput.value : "").trim().toLowerCase();
    let pool = getBasePool();

    if (state.mode === "catalog") {
      if (state.country !== "ALL") {
        pool = pool.filter((ch) => ch.country === state.country);
      }
      if (state.language !== "ALL") {
        pool = pool.filter((ch) => ch.languages.includes(state.language));
      }
      if (state.category !== "ALL") {
        pool = pool.filter((ch) => ch.categories.includes(state.category));
      }
    }

    if (q) {
      pool = pool.filter((ch) => {
        const langNames = ch.languages.map((c) => state.langMap[c] || c).join(" ");
        return (
          ch.name.toLowerCase().includes(q) ||
          ch.categories.join(" ").toLowerCase().includes(q) ||
          langNames.toLowerCase().includes(q)
        );
      });
    }

    if (state.workingFirst) {
      pool = pool.slice().sort((a, b) => {
        const rank = (ch) => (state.health[ch.id] === "ok" ? 0 : state.health[ch.id] === "bad" ? 2 : 1);
        const diff = rank(a) - rank(b);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      });
    }

    state.filtered = pool;
    state.visibleCount = PAGE_SIZE;
    renderChannels();
  }

  function syncModeUI() {
    if (modeAllBtn) modeAllBtn.setAttribute("aria-pressed", String(state.mode === "catalog"));
    if (modeFavsBtn) modeFavsBtn.setAttribute("aria-pressed", String(state.mode === "favs"));
    if (filtersBox) filtersBox.hidden = state.mode !== "catalog";
  }

  if (countrySelect) {
    countrySelect.addEventListener("change", () => {
      state.country = countrySelect.value;
      state.language = "ALL";
      state.category = "ALL";
      safeSet("sr-tv-country", state.country);
      safeSet("sr-tv-lang", "ALL");
      safeSet("sr-tv-cat", "ALL");
      populateFacetOptions();
      applyFilter();
    });
  }

  if (langSelect) {
    langSelect.addEventListener("change", () => {
      state.language = langSelect.value;
      safeSet("sr-tv-lang", state.language);
      populateFacetOptions();
      applyFilter();
    });
  }

  if (catSelect) {
    catSelect.addEventListener("change", () => {
      state.category = catSelect.value;
      safeSet("sr-tv-cat", state.category);
      applyFilter();
    });
  }

  if (clearFiltersBtn) {
    clearFiltersBtn.addEventListener("click", () => {
      state.mode = "catalog";
      state.country = "IN";
      state.language = "ALL";
      state.category = "ALL";
      if (searchInput) searchInput.value = "";
      safeSet("sr-tv-country", "IN");
      safeSet("sr-tv-lang", "ALL");
      safeSet("sr-tv-cat", "ALL");
      syncModeUI();
      populateCountryOptions();
      populateFacetOptions();
      applyFilter();
    });
  }

  if (modeAllBtn) {
    modeAllBtn.addEventListener("click", () => {
      state.mode = "catalog";
      syncModeUI();
      applyFilter();
    });
  }

  if (modeFavsBtn) {
    modeFavsBtn.addEventListener("click", () => {
      state.mode = "favs";
      syncModeUI();
      applyFilter();
    });
  }

  /* ------------------------------------------------------------------------
     Favorites
     ------------------------------------------------------------------------ */
  function isFav(ch) {
    return ch && state.favorites.some((f) => f.id === ch.id);
  }

  function updateFavCount() {
    if (favCountEl) favCountEl.textContent = String(state.favorites.length);
  }

  function toggleFav(ch) {
    if (!ch) return;
    if (isFav(ch)) {
      state.favorites = state.favorites.filter((f) => f.id !== ch.id);
      announce("Removed " + ch.name + " from favorite channels.");
    } else {
      state.favorites = [ch, ...state.favorites];
      announce("Saved " + ch.name + " to favorite channels.");
    }
    safeSet("sr-tv-favs", JSON.stringify(state.favorites));
    updateFavCount();
    syncCurrentFavBtn();
    if (state.mode === "favs") applyFilter();
    else {
      channelListEl.querySelectorAll(".tv-ch-item").forEach((li) => {
        const id = li.getAttribute("data-id");
        const btn = li.querySelector(".tv-ch-fav");
        if (btn) {
          const fav = state.favorites.some((f) => f.id === id);
          btn.setAttribute("aria-pressed", String(fav));
          btn.textContent = fav ? "♥" : "♡";
        }
      });
    }
  }

  function syncCurrentFavBtn() {
    if (!favCurrentBtn) return;
    const has = Boolean(state.currentChannel);
    favCurrentBtn.disabled = !has;
    const fav = has && isFav(state.currentChannel);
    favCurrentBtn.setAttribute("aria-pressed", String(fav));
    favCurrentBtn.textContent = fav ? "♥" : "♡";
  }

  if (favCurrentBtn) {
    favCurrentBtn.addEventListener("click", () => toggleFav(state.currentChannel));
  }

  /* ------------------------------------------------------------------------
     Player, Quality Switcher (Multi-Stream + HLS Levels) & Smart Failover
     ------------------------------------------------------------------------ */
  function setOverlay(mode, title, sub) {
    if (!stateOverlay || !stateIcon || !stateTitle || !stateSub || !stateActions) return;
    if (mode === "hidden") {
      stateOverlay.hidden = true;
      return;
    }
    stateOverlay.hidden = false;
    stateIcon.className = "tv-state-icon";
    stateActions.hidden = mode !== "error";
    if (mode === "loading") {
      stateIcon.classList.add("is-loading");
      stateIcon.textContent = "";
    } else if (mode === "error") {
      stateIcon.textContent = "⚠️";
    } else {
      stateIcon.textContent = "📺";
    }
    stateTitle.textContent = title || "";
    stateSub.textContent = sub || "";
  }

  function setStatus(label, kind) {
    if (!statusPill) return;
    statusPill.textContent = label;
    statusPill.className = "tv-status-pill";
    if (kind === "live") statusPill.classList.add("is-live");
    else if (kind === "error") statusPill.classList.add("is-error");
  }

  function clearPlayTimeout() {
    if (state.playTimeout) {
      window.clearTimeout(state.playTimeout);
      state.playTimeout = null;
    }
  }

  function destroyHls() {
    clearPlayTimeout();
    if (state.hls) {
      try {
        state.hls.destroy();
      } catch {
        /* ignore */
      }
      state.hls = null;
    }
  }

  function getPlayableStreams(ch) {
    if (!ch || !Array.isArray(ch.streams)) return [];
    const list = state.httpsOnly
      ? ch.streams.filter((s) => s.url.startsWith("https://"))
      : ch.streams;
    return list.length ? list : ch.streams;
  }

  function rebuildQualityMenu(ch, hlsLevels) {
    if (!qualitySelect) return;
    qualitySelect.innerHTML = "";

    const autoOpt = document.createElement("option");
    autoOpt.value = "auto";
    autoOpt.textContent = "Auto";
    qualitySelect.appendChild(autoOpt);

    // Add HLS adaptive bitrate levels if available
    if (Array.isArray(hlsLevels) && hlsLevels.length > 1) {
      const grp = document.createElement("optgroup");
      grp.label = "Stream Quality";
      hlsLevels.forEach((lvl, i) => {
        const opt = document.createElement("option");
        opt.value = "hls:" + i;
        opt.textContent = lvl.height ? lvl.height + "p" : "Level " + (i + 1);
        grp.appendChild(opt);
      });
      qualitySelect.appendChild(grp);
    }

    // Add alternate stream sources if channel has multiple URLs
    const streams = getPlayableStreams(ch);
    if (streams.length > 1) {
      const grp = document.createElement("optgroup");
      grp.label = "Sources (" + streams.length + ")";
      streams.forEach((st, i) => {
        const opt = document.createElement("option");
        opt.value = "src:" + i;
        const label = st.quality ? st.quality : "Source " + (i + 1);
        const geo = st.labels && st.labels.length ? " · " + st.labels[0] : "";
        opt.textContent = label + geo + (i === state.activeStreamIdx ? " ✓" : "");
        grp.appendChild(opt);
      });
      qualitySelect.appendChild(grp);
    }
  }

  function handleStreamFailure(ch, reason) {
    destroyHls();
    const streams = getPlayableStreams(ch);
    // Auto-failover to next untested stream URL for this same channel
    const nextIdx = streams.findIndex((_, i) => !state.triedStreamIndices.has(i));
    if (nextIdx >= 0) {
      state.activeStreamIdx = nextIdx;
      playStream(ch, nextIdx, true);
      return;
    }

    const isGeo = streams.some((s) =>
      (s.labels || []).some((l) => /geo/i.test(l))
    );
    const hasHttpOnly = streams.every((s) => s.url.startsWith("http://"));
    let detail = reason || "This external stream couldn't play in your browser (offline, CORS restriction, or codec unsupported).";
    if (hasHttpOnly && location.protocol === "https:") {
      detail = "This channel only provides an HTTP stream, which HTTPS browsers block for security. Try Open ↗ or another channel.";
    } else if (isGeo) {
      detail = "This channel is marked Geo-blocked by iptv-org and may only play in its home region.";
    }

    markHealth(ch.id, "bad");
    setStatus("OFFLINE", "error");
    if (playerShell) playerShell.classList.remove("is-playing");
    setOverlay("error", ch.name + " cannot play", detail);
    showAlert("Can't play " + ch.name + ": " + detail);
    updatePlayBtn();
  }

  function playStream(ch, streamIdx, isFailover) {
    destroyHls();
    hideAlert();
    const streams = getPlayableStreams(ch);
    if (!streams.length) {
      handleStreamFailure(ch, "No stream URLs available for this channel.");
      return;
    }
    const idx = Math.max(0, Math.min(streamIdx, streams.length - 1));
    state.activeStreamIdx = idx;
    state.triedStreamIndices.add(idx);
    const st = streams[idx];

    if (openExternal) {
      openExternal.href = st.url;
      openExternal.hidden = false;
    }
    if (metaRes) metaRes.textContent = st.quality || "—";
    rebuildQualityMenu(ch, []);

    setStatus(isFailover ? "BACKUP" : "LOADING", "loading");
    setOverlay(
      "loading",
      (isFailover ? "Trying backup stream for " : "Tuning into ") + ch.name + "…",
      "Source " + (idx + 1) + " of " + streams.length + (st.quality ? " (" + st.quality + ")" : "")
    );

    // Timeout guard so broken streams alert promptly instead of spinning forever
    state.playTimeout = window.setTimeout(() => {
      if (video.paused && stateOverlay && !stateOverlay.hidden) {
        handleStreamFailure(ch, "Stream timed out after 14 seconds.");
      }
    }, 14000);

    video.pause();
    video.removeAttribute("src");
    video.load();

    if (window.Hls && window.Hls.isSupported() && /\.m3u8(\?|$)/i.test(st.url)) {
      const hls = new window.Hls({
        enableWorker: true,
        lowLatencyMode: false,
        manifestLoadingTimeOut: 10000,
      });
      state.hls = hls;
      hls.loadSource(st.url);
      hls.attachMedia(video);

      hls.on(window.Hls.Events.MANIFEST_PARSED, (_, data) => {
        rebuildQualityMenu(ch, data && data.levels ? data.levels : []);
        video.volume = Number(volSlider ? volSlider.value : 0.85);
        video.play().catch(() => {
          clearPlayTimeout();
          setOverlay("idle", "Ready to play " + ch.name, "Tap Play to start watching.");
          setStatus("PAUSED", "idle");
        });
      });

      hls.on(window.Hls.Events.ERROR, (_, err) => {
        if (err && err.fatal) {
          handleStreamFailure(ch);
        }
      });
    } else if (video.canPlayType("application/vnd.apple.mpegurl") || !/\.m3u8(\?|$)/i.test(st.url)) {
      video.src = st.url;
      video.volume = Number(volSlider ? volSlider.value : 0.85);
      video.play().catch(() => {
        clearPlayTimeout();
        setOverlay("idle", "Ready to play " + ch.name, "Tap Play to start watching.");
        setStatus("PAUSED", "idle");
      });
    } else {
      handleStreamFailure(ch, "HLS playback library didn't load — try Safari or Open ↗.");
    }
  }

  function playChannel(ch, idx) {
    if (!ch) return;
    state.currentChannel = ch;
    state.currentIndex = typeof idx === "number" ? idx : state.filtered.findIndex((c) => c.id === ch.id);
    state.triedStreamIndices = new Set();
    state.activeStreamIdx = 0;

    if (nowName) nowName.textContent = ch.name;
    if (metaTitle) metaTitle.textContent = ch.name;
    if (metaCat) {
      metaCat.textContent = ch.categories
        .map((c) => state.catMap[c] || c)
        .join(", ");
    }
    if (metaLang) {
      metaLang.textContent = ch.languages.length
        ? ch.languages.map((l) => state.langMap[l] || l.toUpperCase()).slice(0, 3).join(", ")
        : "—";
    }
    if (metaSub) {
      const cName = state.countryMap[ch.country] || ch.country;
      metaSub.textContent = cName + " · " + getPlayableStreams(ch).length + " stream source(s) available.";
    }
    syncCurrentFavBtn();
    highlightCurrent();
    playStream(ch, 0, false);
  }

  video.addEventListener("playing", () => {
    clearPlayTimeout();
    hideAlert();
    setOverlay("hidden");
    setStatus("LIVE", "live");
    if (state.currentChannel) {
      markHealth(state.currentChannel.id, "ok");
      recordRecent(state.currentChannel);
    }
    if (playerShell) playerShell.classList.add("is-playing");
    if (metaRes && video.videoHeight) metaRes.textContent = video.videoHeight + "p";
    updatePlayBtn();
  });

  video.addEventListener("pause", () => {
    if (playerShell) playerShell.classList.remove("is-playing");
    if (state.currentChannel && stateOverlay && stateOverlay.hidden) {
      setStatus("PAUSED", "idle");
    }
    updatePlayBtn();
  });

  video.addEventListener("waiting", () => {
    if (state.currentChannel) setStatus("BUFFER", "loading");
  });

  video.addEventListener("error", () => {
    if (state.currentChannel && !state.hls) {
      handleStreamFailure(state.currentChannel);
    }
  });

  video.addEventListener("click", () => {
    if (!state.currentChannel) return;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  });

  function updatePlayBtn() {
    if (!playBtn) return;
    const playing = !video.paused && !video.ended;
    playBtn.textContent = playing ? "❚❚" : "▶";
    playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
  }

  function zap(delta) {
    if (!state.filtered.length) return;
    const next =
      state.currentIndex < 0
        ? 0
        : (state.currentIndex + delta + state.filtered.length) % state.filtered.length;
    playChannel(state.filtered[next], next);
  }

  if (playBtn) {
    playBtn.addEventListener("click", () => {
      if (!state.currentChannel) {
        if (state.filtered.length) playChannel(state.filtered[0], 0);
        return;
      }
      if (video.paused) video.play().catch(() => {});
      else video.pause();
    });
  }
  if (prevBtn) prevBtn.addEventListener("click", () => zap(-1));
  if (nextBtn) nextBtn.addEventListener("click", () => zap(1));
  if (retryBtn) {
    retryBtn.addEventListener("click", () => {
      if (state.currentChannel) {
        state.triedStreamIndices = new Set();
        playStream(state.currentChannel, 0, false);
      }
    });
  }
  if (skipErrBtn) skipErrBtn.addEventListener("click", () => zap(1));

  function updateMuteBtn() {
    if (!muteBtn) return;
    const muted = video.muted || video.volume === 0;
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.textContent = muted ? "🔇" : "🔊";
    muteBtn.setAttribute("aria-label", muted ? "Unmute" : "Mute");
  }

  if (muteBtn) {
    muteBtn.addEventListener("click", () => {
      video.muted = !video.muted;
      updateMuteBtn();
    });
  }

  if (volSlider) {
    volSlider.addEventListener("input", () => {
      const v = Number(volSlider.value);
      video.volume = v;
      video.muted = v === 0;
      updateMuteBtn();
    });
  }

  if (qualitySelect) {
    qualitySelect.addEventListener("change", () => {
      const val = qualitySelect.value;
      if (val === "auto" && state.hls) {
        state.hls.currentLevel = -1;
      } else if (val.startsWith("hls:") && state.hls) {
        state.hls.currentLevel = Number(val.slice(4));
      } else if (val.startsWith("src:") && state.currentChannel) {
        const idx = Number(val.slice(4));
        state.triedStreamIndices = new Set([idx]);
        playStream(state.currentChannel, idx, false);
      }
    });
  }

  if (fitBtn) {
    fitBtn.addEventListener("click", () => {
      const cover = video.classList.toggle("is-cover");
      fitBtn.setAttribute("aria-pressed", String(cover));
    });
  }

  if (pipBtn) {
    pipBtn.addEventListener("click", async () => {
      if (!document.pictureInPictureEnabled) return;
      try {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else await video.requestPictureInPicture();
      } catch {
        /* ignore */
      }
    });
  }

  function toggleFullscreen() {
    if (!playerShell) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (playerShell.requestFullscreen) playerShell.requestFullscreen().catch(() => {});
  }

  if (fsBtn) fsBtn.addEventListener("click", toggleFullscreen);

  /* ------------------------------------------------------------------------
     Channel Grid / List Renderer
     ------------------------------------------------------------------------ */
  function highlightCurrent() {
    const curId = state.currentChannel ? state.currentChannel.id : "";
    channelListEl.querySelectorAll(".tv-ch-item").forEach((li) => {
      li.classList.toggle("is-current", Boolean(curId && li.getAttribute("data-id") === curId));
    });
  }

  function renderChannels() {
    if (!channelListEl) return;
    channelListEl.innerHTML = "";
    const slice = state.filtered.slice(0, state.visibleCount);

    slice.forEach((ch, idx) => {
      const li = document.createElement("li");
      li.className = "tv-ch-item";
      li.setAttribute("data-id", ch.id);
      if (state.currentChannel && state.currentChannel.id === ch.id) {
        li.classList.add("is-current");
      }

      const logoBtn = document.createElement("button");
      logoBtn.type = "button";
      logoBtn.className = "tv-ch-logo-btn";
      logoBtn.setAttribute("aria-label", "Watch " + ch.name);
      if (ch.logo && /^https:\/\//i.test(ch.logo)) {
        const img = document.createElement("img");
        img.src = ch.logo;
        img.alt = "";
        img.loading = "lazy";
        img.referrerPolicy = "no-referrer";
        img.onerror = () => {
          img.remove();
          logoBtn.textContent = ch.name.slice(0, 3).toUpperCase();
        };
        logoBtn.appendChild(img);
      } else {
        logoBtn.textContent = ch.name.slice(0, 3).toUpperCase();
      }
      logoBtn.addEventListener("click", () => playChannel(ch, idx));

      const streams = getPlayableStreams(ch);
      if (streams.length > 1) {
        const badge = document.createElement("span");
        badge.className = "tv-ch-badge";
        badge.textContent = streams.length + " src";
        li.appendChild(badge);
      }

      const textBtn = document.createElement("button");
      textBtn.type = "button";
      textBtn.className = "tv-ch-text-btn";
      const nSpan = document.createElement("span");
      nSpan.className = "tv-ch-name";
      nSpan.textContent = ch.name;
      const gSpan = document.createElement("span");
      gSpan.className = "tv-ch-group";
      const catLabel = state.catMap[ch.categories[0]] || ch.categories[0] || "TV";
      const langLabel = ch.languages[0]
        ? state.langMap[ch.languages[0]] || ch.languages[0].toUpperCase()
        : "";
      gSpan.textContent = langLabel ? langLabel + " · " + catLabel : catLabel;
      textBtn.append(nSpan, gSpan);
      textBtn.addEventListener("click", () => playChannel(ch, idx));

      const favBtn = document.createElement("button");
      favBtn.type = "button";
      favBtn.className = "tv-ch-fav";
      const fav = isFav(ch);
      favBtn.setAttribute("aria-pressed", String(fav));
      favBtn.setAttribute("aria-label", (fav ? "Remove " : "Favorite ") + ch.name);
      favBtn.textContent = fav ? "♥" : "♡";
      favBtn.addEventListener("click", () => toggleFav(ch));

      li.append(logoBtn, textBtn, favBtn);
      const h = state.health[ch.id];
      if (h === "ok" || h === "bad") {
        li.classList.toggle("is-health-bad", h === "bad");
        const dot = document.createElement("span");
        dot.className = "tv-health-dot " + (h === "ok" ? "is-ok" : "is-bad");
        dot.textContent = h === "ok" ? "✓" : "✕";
        dot.setAttribute("title", h === "ok" ? "Worked recently" : "Failed to load recently");
        li.appendChild(dot);
      }
      channelListEl.appendChild(li);
    });

    if (moreBtn) {
      const remaining = state.filtered.length - slice.length;
      moreBtn.hidden = remaining <= 0;
      if (remaining > 0) moreBtn.textContent = "Load more (" + remaining + " left)";
    }

    if (listStatus) {
      listStatus.textContent = state.filtered.length
        ? state.filtered.length + " channel(s) match"
        : "No channels match these filters.";
    }
  }

  /* View Mode */
  function applyViewMode(mode) {
    state.viewMode = mode === "list" ? "list" : "grid";
    if (channelListEl) channelListEl.classList.toggle("is-grid", state.viewMode === "grid");
    viewBtns.forEach((b) =>
      b.setAttribute("aria-pressed", String(b.getAttribute("data-tv-view") === state.viewMode))
    );
  }

  viewBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = btn.getAttribute("data-tv-view") || "grid";
      applyViewMode(m);
      safeSet("sr-tv-view", m);
    });
  });

  if (moreBtn) {
    moreBtn.addEventListener("click", () => {
      state.visibleCount += PAGE_SIZE;
      renderChannels();
    });
  }

  if (searchForm) searchForm.addEventListener("submit", (e) => e.preventDefault());
  if (searchInput) searchInput.addEventListener("input", applyFilter);

  /* Keyboard Shortcuts */
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) {
      return;
    }
    if (e.key === "/") {
      e.preventDefault();
      if (searchInput) searchInput.focus();
    } else if (e.key === " ") {
      e.preventDefault();
      if (playBtn) playBtn.click();
    } else if (e.key === "ArrowRight" || e.key.toLowerCase() === "n") {
      zap(1);
    } else if (e.key === "ArrowLeft" || e.key.toLowerCase() === "p") {
      zap(-1);
    } else if (e.key.toLowerCase() === "m" && muteBtn) {
      muteBtn.click();
    } else if (e.key.toLowerCase() === "f") {
      toggleFullscreen();
    } else if (e.key.toLowerCase() === "t" && themeBtn) {
      themeBtn.click();
    }
  });

  /* Boot */
  updateFavCount();
  renderRecent();
  syncModeUI();
  applyViewMode(state.viewMode);
  loadCatalog();
})();
