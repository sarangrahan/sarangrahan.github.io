/* ==========================================================================
   sarangrahan Radio — Lightweight Hayasaka-inspired music player
   Uses public JioSaavn API wrapper (saavn.sumit.co / saavn.dev / custom URL)
   + LRCLIB synced lyrics. Zero backend, localStorage library & Media Session.
   ========================================================================== */
(function () {
  "use strict";

  const root = document.documentElement;
  const DEFAULT_APIS = ["https://saavn.sumit.co", "https://saavn.dev"];
  // saavn-home.8man.in restricts CORS to hayasaka.8man.in; route /api/modules through the user's CORS proxy.
  // If a custom API URL is set in Settings, that endpoint is tried first, then this proxy, then search fallback.
  const MODULES_PROXY_PREFIX = "https://proxy1.celluloid-1-cellu.workers.dev/?url=";
  const MODULES_ORIGIN = "https://saavn-home.8man.in";

  /* ------------------------------------------------------------------------
     Safe storage & string helpers (zero innerHTML with untrusted API data)
     ------------------------------------------------------------------------ */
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
      /* Ignore storage quota or privacy restrictions. */
    }
  }

  function decodeEntities(str) {
    if (!str || typeof str !== "string") return "";
    return str
      .replace(/&quot;/g, '"')
      .replace(/&#039;|&apos;|&#39;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .trim();
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ":" + (r < 10 ? "0" : "") + r;
  }

  function toHttps(url) {
    if (!url || typeof url !== "string") return "";
    return url.trim().replace(/^http:\/\//i, "https://");
  }

  function pickMediaUrl(list, preferredQuality) {
    if (typeof list === "string") return toHttps(list);
    if (!Array.isArray(list) || list.length === 0) return "";
    const entries = list
      .map((item) => {
        if (typeof item === "string") return { quality: "", url: toHttps(item) };
        return {
          quality: String((item && item.quality) || ""),
          url: toHttps((item && (item.url || item.link)) || ""),
        };
      })
      .filter((item) => item.url);
    if (!entries.length) return "";
    if (preferredQuality) {
      const exact = entries.find((e) => e.quality.includes(preferredQuality));
      if (exact) return exact.url;
    }
    return entries[entries.length - 1].url;
  }

  function normalizeSong(raw) {
    if (!raw || !raw.id) return null;
    // Skip non-song items (e.g. album/playlist/artist cards from /api/modules)
    if (raw.type && String(raw.type).toLowerCase() !== "song") return null;

    const primaryArtists = Array.isArray(raw.artists && raw.artists.primary)
      ? raw.artists.primary.map((a) => decodeEntities(a.name)).filter(Boolean)
      : typeof raw.primaryArtists === "string"
      ? raw.primaryArtists.split(",").map((s) => decodeEntities(s)).filter(Boolean)
      : [];

    const albumName =
      (raw.album && typeof raw.album === "object"
        ? decodeEntities(raw.album.name)
        : decodeEntities(raw.album)) || "";

    const image =
      pickMediaUrl(raw.image, "500x500") ||
      pickMediaUrl(raw.image, "150x150") ||
      pickMediaUrl(raw.artwork, "");
    const urls = {};
    if (Array.isArray(raw.downloadUrl)) {
      raw.downloadUrl.forEach((d) => {
        const q = String((d && d.quality) || "");
        const u = toHttps((d && (d.url || d.link)) || "");
        if (!u) return;
        if (q.includes("320")) urls["320"] = u;
        else if (q.includes("160")) urls["160"] = u;
        else if (q.includes("96")) urls["96"] = u;
        else if (!urls["160"]) urls["160"] = u;
      });
    }

    return {
      id: String(raw.id),
      title: decodeEntities(raw.name || raw.title || "Untitled"),
      artist: primaryArtists.join(", ") || "Unknown artist",
      album: albumName,
      duration: Number(raw.duration) || 0,
      image,
      urls,
    };
  }

  function getStreamUrl(song, quality) {
    if (!song || !song.urls) return "";
    return (
      song.urls[quality] ||
      song.urls["160"] ||
      song.urls["320"] ||
      song.urls["96"] ||
      Object.values(song.urls)[0] ||
      ""
    );
  }

  /* ------------------------------------------------------------------------
     API layer with automatic fallback (custom URL -> saavn.sumit.co -> saavn.dev)
     ------------------------------------------------------------------------ */
  function getApiBases() {
    const custom = safeGet("sr-saavn-api", "").trim().replace(/\/+$/, "");
    return custom ? [custom, ...DEFAULT_APIS] : [...DEFAULT_APIS];
  }

  async function apiFetch(path, customBases) {
    const bases = Array.isArray(customBases) ? customBases : getApiBases();
    let lastError = null;
    for (const base of bases) {
      try {
        const res = await fetch(base + path, {
          headers: { Accept: "application/json" },
        });
        if (!res.ok) {
          lastError = new Error("HTTP " + res.status);
          continue;
        }
        const json = await res.json();
        if (json && json.success === false) {
          lastError = new Error(json.message || "API returned success: false");
          continue;
        }
        if (json && json.data !== undefined) {
          return json.data;
        }
        return json;
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error("All API endpoints unreachable");
  }

  function normalizeShelfItem(raw, kind) {
    if (!raw || !raw.id) return null;
    const title = decodeEntities(raw.title || raw.name || "");
    if (!title) return null;
    const image =
      pickMediaUrl(raw.image, "150x150") ||
      pickMediaUrl(raw.image, "500x500") ||
      pickMediaUrl(raw.image, "");
    const artistNames =
      raw.artists && Array.isArray(raw.artists.all)
        ? raw.artists.all.map((a) => decodeEntities(a && a.name)).filter(Boolean)
        : [];
    const uniqueArtists = Array.from(new Set(artistNames));
    const sub =
      kind === "album"
        ? uniqueArtists.slice(0, 2).join(", ") || "Album"
        : decodeEntities(raw.subtitle || raw.firstname || "Playlist");
    const count = Number(raw.songCount) || 0;
    return {
      id: String(raw.id),
      kind,
      title,
      sub,
      image,
      songCount: count > 0 ? count : 0,
    };
  }

  function interleaveUnique(batches, limit) {
    const out = [];
    const seen = new Set();
    const maxLen = Math.max(0, ...batches.map((b) => b.length));
    for (let i = 0; i < maxLen && out.length < limit; i += 1) {
      batches.forEach((b) => {
        const item = b[i];
        const key = item && (item.id || item.title);
        if (item && key && !seen.has(key) && out.length < limit) {
          seen.add(key);
          out.push(item);
        }
      });
    }
    return out;
  }

  async function fetchModulesForLang(lang) {
    const customBase = safeGet("sr-saavn-api", "").trim().replace(/\/+$/, "");
    const cacheKey = (customBase || "proxy") + ":" + lang;
    if (state.modulesCache[cacheKey]) return state.modulesCache[cacheKey];

    const targetPath = "/api/modules?language=" + encodeURIComponent(lang);
    const candidates = [];
    if (customBase) candidates.push(customBase + targetPath);
    candidates.push(MODULES_PROXY_PREFIX + encodeURIComponent(MODULES_ORIGIN + targetPath));

    for (const url of candidates) {
      try {
        const res = await fetch(url, { headers: { Accept: "application/json" } });
        if (!res.ok) continue;
        const json = await res.json();
        if (json && json.success === false) continue;
        const data = json && json.data !== undefined ? json.data : json;
        if (data && typeof data === "object") {
          state.modulesCache[cacheKey] = data;
          return data;
        }
      } catch {
        /* Try next candidate or fall back to search. */
      }
    }
    return null;
  }

  async function fetchPlaylistSongs(id) {
    const data = await apiFetch("/api/playlists?id=" + encodeURIComponent(id) + "&limit=40");
    const list =
      (data && Array.isArray(data.songs) && data.songs) ||
      (Array.isArray(data) ? data : []);
    return list.map(normalizeSong).filter((s) => s && Object.keys(s.urls || {}).length > 0);
  }

  async function fetchAlbumSongs(id) {
    const data = await apiFetch("/api/albums?id=" + encodeURIComponent(id));
    const list =
      (data && Array.isArray(data.songs) && data.songs) ||
      (Array.isArray(data) ? data : []);
    return list.map(normalizeSong).filter((s) => s && Object.keys(s.urls || {}).length > 0);
  }

  async function searchSongs(query) {
    const data = await apiFetch(
      "/api/search/songs?query=" + encodeURIComponent(query) + "&limit=20"
    );
    const list =
      (data && Array.isArray(data.results) && data.results) ||
      (Array.isArray(data) ? data : []);
    return list.map(normalizeSong).filter(Boolean);
  }

  async function fetchDiscoverByLanguage(languages, moodQuery) {
    const langs = Array.isArray(languages) && languages.length ? languages : ["english"];

    // Helper: merge interleaved batches, deduped by id, keeping playable songs only.
    function mergePlayable(batches, limit) {
      const merged = [];
      const seen = new Set();
      const maxLen = Math.max(0, ...batches.map((b) => b.length));
      for (let i = 0; i < maxLen && merged.length < limit; i += 1) {
        batches.forEach((b) => {
          const song = b[i];
          if (
            song &&
            !seen.has(song.id) &&
            Object.keys(song.urls || {}).length > 0 &&
            merged.length < limit
          ) {
            seen.add(song.id);
            merged.push(song);
          }
        });
      }
      return merged;
    }

    // Trending Now: mirror Hayasaka's /api/modules?language=... response shape:
    //   1. data.trending.songs  -> already have downloadUrl[] & duration
    //   2. data.albums (type === "song") -> brand-new singles (hydrate URLs)
    //   3. Top up with /api/search/songs so Trending is always full & playable!
    if (moodQuery === "__trending__") {
      state.homeShelves = null;
      const seen = new Set();
      const collected = [];
      const customBase = safeGet("sr-saavn-api", "").trim().replace(/\/+$/, "");

      const modResults = await Promise.all(
        langs.slice(0, 4).map((l) => fetchModulesForLang(l))
      );
      const validMods = modResults.filter(Boolean);

      if (validMods.length) {
        // Save rich home shelves (Charts, Playlists, Trending Albums, New Releases, Moods)
        state.homeShelves = {
          charts: interleaveUnique(
            validMods.map((mod) =>
              (Array.isArray(mod.charts) ? mod.charts : [])
                .map((c) => normalizeShelfItem(c, "playlist"))
                .filter(Boolean)
            ),
            16
          ),
          playlists: interleaveUnique(
            validMods.map((mod) =>
              (Array.isArray(mod.playlists) ? mod.playlists : [])
                .map((p) => normalizeShelfItem(p, "playlist"))
                .filter(Boolean)
            ),
            18
          ),
          trendingAlbums: interleaveUnique(
            validMods.map((mod) =>
              (mod.trending && Array.isArray(mod.trending.albums) ? mod.trending.albums : [])
                .filter((a) => a && (!a.type || String(a.type).toLowerCase() === "album"))
                .map((a) => normalizeShelfItem(a, "album"))
                .filter(Boolean)
            ),
            16
          ),
          newAlbums: interleaveUnique(
            validMods.map((mod) =>
              (Array.isArray(mod.albums) ? mod.albums : [])
                .filter((a) => a && String(a.type || "").toLowerCase() === "album")
                .map((a) => normalizeShelfItem(a, "album"))
                .filter(Boolean)
            ),
            16
          ),
          moods: interleaveUnique(
            validMods.map((mod) =>
              (Array.isArray(mod.discover) ? mod.discover : [])
                .filter((d) => d && d.title && d.subType !== "music_plus")
                .map((d) => ({
                  id: String(d.id || d.title),
                  title: decodeEntities(d.title),
                }))
            ),
            18
          ),
        };

        // 1) Ready-to-play trending songs (already have downloadUrl[]), interleaved across languages
        const trendingBatches = validMods.map((mod) =>
          (mod.trending && Array.isArray(mod.trending.songs) ? mod.trending.songs : [])
            .map(normalizeSong)
            .filter((s) => s && Object.keys(s.urls || {}).length > 0)
        );
        mergePlayable(trendingBatches, 24).forEach((song) => {
          if (!seen.has(song.id)) {
            seen.add(song.id);
            collected.push(song);
          }
        });

        // 2) New-release singles inside mod.albums (strictly type === "song"), capped at 10 hydrations total
        const singleBatches = validMods.map((mod) =>
          Array.isArray(mod.albums)
            ? mod.albums
                .filter((a) => a && String(a.type || "").toLowerCase() === "song" && a.id)
                .map(normalizeSong)
                .filter((s) => s && !seen.has(s.id))
            : []
        );
        const singlesToHydrate = [];
        const singleSeen = new Set();
        const maxSingles = Math.max(0, ...singleBatches.map((b) => b.length));
        for (let i = 0; i < maxSingles && singlesToHydrate.length < 10; i += 1) {
          singleBatches.forEach((b) => {
            const s = b[i];
            if (s && !seen.has(s.id) && !singleSeen.has(s.id) && singlesToHydrate.length < 10) {
              singleSeen.add(s.id);
              singlesToHydrate.push(s);
            }
          });
        }

        if (singlesToHydrate.length) {
          const hydrated = await Promise.all(
            singlesToHydrate.map((s) => ensureSongUrls(s).catch(() => s))
          );
          hydrated.forEach((song) => {
            if (song && !seen.has(song.id) && Object.keys(song.urls || {}).length > 0) {
              seen.add(song.id);
              collected.push(song);
            }
          });
        }
      }

      // 3) Top up (or fully populate) via /api/search/songs so Trending always has plenty of playable tracks
      if (collected.length < 12) {
        const batches = await Promise.all(
          langs.slice(0, 4).map((l) =>
            searchSongs("latest " + l + " trending songs").catch(() => [])
          )
        );
        mergePlayable(batches, 24).forEach((song) => {
          if (!seen.has(song.id) && collected.length < 24) {
            seen.add(song.id);
            collected.push(song);
          }
        });
      }

      if (collected.length) return collected.slice(0, 24);

      const fallbackBatches = await Promise.all(
        langs.slice(0, 4).map((l) => searchSongs(l + " top songs").catch(() => []))
      );
      const fallbackMerged = mergePlayable(fallbackBatches, 24);
      if (fallbackMerged.length) return fallbackMerged;
      throw new Error("Could not load trending tracks");
    }

    // For a custom topic/artist, search directly.
    const isCustomOrArtist = moodQuery.startsWith("__custom__:");
    const baseQuery = isCustomOrArtist
      ? moodQuery.slice("__custom__:".length).trim()
      : moodQuery;
    if (isCustomOrArtist) {
      const found = await searchSongs(baseQuery);
      return found.filter((s) => Object.keys(s.urls || {}).length > 0);
    }

    // For mood topics, combine selected language(s) with the mood.
    const batches = await Promise.all(
      langs.slice(0, 3).map((l) => searchSongs(l + " " + baseQuery).catch(() => []))
    );
    const merged = mergePlayable(batches, 24);
    if (merged.length) return merged;
    const rawFallback = await searchSongs(baseQuery);
    return rawFallback.filter((s) => Object.keys(s.urls || {}).length > 0);
  }

  async function fetchSuggestions(songId) {
    const data = await apiFetch("/api/songs/" + encodeURIComponent(songId) + "/suggestions");
    const list = Array.isArray(data)
      ? data
      : data && Array.isArray(data.results)
      ? data.results
      : [];
    return list.map(normalizeSong).filter(Boolean);
  }

  async function ensureSongUrls(song) {
    if (getStreamUrl(song, state.quality)) return song;
    const data = await apiFetch("/api/songs/" + encodeURIComponent(song.id));
    const item = Array.isArray(data) ? data[0] : data;
    const hydrated = normalizeSong(item);
    return hydrated || song;
  }

  /* ------------------------------------------------------------------------
     LRCLIB synced lyrics loader (mirrors hayasaka's 4-step fallback)
     ------------------------------------------------------------------------ */
  function parseLrc(lrc) {
    const out = [];
    const re = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;
    lrc.split(/\r?\n/).forEach((rawLine) => {
      const m = rawLine.match(re);
      if (!m) return;
      const min = Number(m[1]);
      const sec = Number(m[2]);
      const frac = m[3] ? Number(m[3].padEnd(3, "0")) / 1000 : 0;
      const text = m[4].trim();
      if (text) out.push({ time: min * 60 + sec + frac, text });
    });
    return out;
  }

  async function fetchLyrics(song) {
    const cleanTrack = song.title
      .replace(/\s*\([^)]*version[^)]*\)/gi, "")
      .replace(/\s*\[[^\]]*version[^\]]*\]/gi, "")
      .trim();
    const cleanArtist = song.artist.split(",")[0].trim();
    if (!cleanTrack) return null;

    const tryGet = async (includeAlbum) => {
      const params = new URLSearchParams({ track_name: cleanTrack });
      if (cleanArtist) params.append("artist_name", cleanArtist);
      if (includeAlbum && song.album) params.append("album_name", song.album);
      if (song.duration) params.append("duration", String(Math.round(song.duration)));
      const res = await fetch("https://lrclib.net/api/get?" + params.toString());
      if (!res.ok) return null;
      const data = await res.json();
      return data && (data.syncedLyrics || data.plainLyrics || data.instrumental)
        ? data
        : null;
    };

    try {
      let data = await tryGet(true);
      if (data) return data;
      if (song.album) {
        data = await tryGet(false);
        if (data) return data;
      }

      const sp = new URLSearchParams({ track_name: cleanTrack });
      if (cleanArtist) sp.append("artist_name", cleanArtist);
      let res = await fetch("https://lrclib.net/api/search?" + sp.toString());
      if (res.ok) {
        const items = await res.json();
        if (Array.isArray(items) && items.length) {
          const synced = items.filter((i) => i.syncedLyrics);
          return synced.length ? synced[0] : items[0];
        }
      }

      res = await fetch(
        "https://lrclib.net/api/search?q=" +
          encodeURIComponent((cleanTrack + " " + cleanArtist).trim())
      );
      if (res.ok) {
        const items = await res.json();
        if (Array.isArray(items) && items.length) {
          const synced = items.filter((i) => i.syncedLyrics);
          return synced.length ? synced[0] : items[0];
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  /* ------------------------------------------------------------------------
     State
     ------------------------------------------------------------------------ */
  function loadJson(key, fallback) {
    try {
      const parsed = JSON.parse(safeGet(key, "null"));
      return parsed !== null ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  const savedLangs = loadJson("sr-music-langs", ["english"]);
  const state = {
    tab: "discover",
    sideTab: "lyrics",
    viewMode: safeGet("sr-music-view", "grid"),
    languages: Array.isArray(savedLangs) && savedLangs.length ? savedLangs : ["english"],
    customTopics: loadJson("sr-music-custom-topics", []),
    discoverQuery: "__trending__",
    discoverTitle: "Trending Now",
    homeShelves: null,
    modulesCache: {},
    viewingCollection: null,
    results: [],
    currentList: [],
    queue: [],
    queueIndex: -1,
    currentSong: null,
    favorites: loadJson("sr-music-favs", []),
    recent: loadJson("sr-music-recent", []),
    playlists: loadJson("sr-music-playlists", []),
    activePlaylistId: null,
    quality: safeGet("sr-music-quality", "160"),
    shuffle: false,
    repeat: "off", // off | all | one
    autoplaySimilar: safeGet("sr-music-autoplay", "true") !== "false",
    syncedLines: [],
    activeLyricIdx: -1,
    dialogSong: null,
  };

  /* ------------------------------------------------------------------------
     DOM references
     ------------------------------------------------------------------------ */
  const audio = document.getElementById("audio-el");
  const themeBtn = document.getElementById("theme-toggle");
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  const accentBtns = Array.from(document.querySelectorAll("[data-accent-pick]"));

  const settingsToggle = document.getElementById("settings-toggle");
  const settingsPanel = document.getElementById("settings-panel");
  const settingsClose = document.getElementById("settings-close");
  const apiForm = document.getElementById("api-form");
  const apiInput = document.getElementById("api-url-input");
  const apiReset = document.getElementById("api-reset");
  const apiMsg = document.getElementById("api-msg");
  const autoplayToggle = document.getElementById("autoplay-toggle");

  const searchForm = document.getElementById("search-form");
  const searchInput = document.getElementById("search-input");
  const tabBtns = Array.from(document.querySelectorAll("[data-tab]"));
  const sideTabBtns = Array.from(document.querySelectorAll("[data-side]"));
  const langBtns = Array.from(document.querySelectorAll("[data-lang]"));
  const langSummary = document.getElementById("lang-summary");
  const moodChipsEl = document.getElementById("mood-chips");
  const customDiscoverForm = document.getElementById("custom-discover-form");
  const customDiscoverInput = document.getElementById("custom-discover-input");

  const discoverBar = document.getElementById("discover-bar");
  const playlistsBar = document.getElementById("playlists-bar");
  const playlistForm = document.getElementById("playlist-form");
  const playlistNameInput = document.getElementById("playlist-name-input");
  const playlistPills = document.getElementById("playlist-pills");

  const listTitle = document.getElementById("list-title");
  const listStatus = document.getElementById("list-status");
  const trackListEl = document.getElementById("track-list");
  const homeShelvesEl = document.getElementById("home-shelves");
  const collectionBackBtn = document.getElementById("collection-back-btn");
  const playAllBtn = document.getElementById("play-all-btn");
  const viewBtns = Array.from(document.querySelectorAll("[data-view]"));
  const favCountEl = document.getElementById("fav-count");
  const recentCountEl = document.getElementById("recent-count");
  const plCountEl = document.getElementById("pl-count");
  const queueCountEl = document.getElementById("queue-count");
  const sleepSelect = document.getElementById("sleep-select");
  const sleepBadge = document.getElementById("sleep-badge");
  const exportPlBtn = document.getElementById("export-pl-btn");
  const importPlBtn = document.getElementById("import-pl-btn");
  const importPlFile = document.getElementById("import-pl-file");

  const lyricsPane = document.getElementById("lyrics-pane");
  const queuePane = document.getElementById("queue-pane");
  const lyricsStatus = document.getElementById("lyrics-status");
  const lyricsBody = document.getElementById("lyrics-body");
  const queueListEl = document.getElementById("queue-list");
  const clearQueueBtn = document.getElementById("clear-queue-btn");

  const plDialog = document.getElementById("playlist-dialog");
  const plDialogClose = document.getElementById("pl-dialog-close");
  const plDialogSong = document.getElementById("pl-dialog-song");
  const plDialogList = document.getElementById("pl-dialog-list");
  const plDialogNewForm = document.getElementById("pl-dialog-new-form");
  const plDialogNewInput = document.getElementById("pl-dialog-new-input");

  const npArt = document.getElementById("np-art");
  const npArtFallback = document.getElementById("np-art-fallback");
  const npTitle = document.getElementById("np-title");
  const npArtist = document.getElementById("np-artist");
  const npFavBtn = document.getElementById("np-fav-btn");
  const npPlBtn = document.getElementById("np-pl-btn");

  const shuffleBtn = document.getElementById("shuffle-btn");
  const prevBtn = document.getElementById("prev-btn");
  const playBtn = document.getElementById("play-btn");
  const nextBtn = document.getElementById("next-btn");
  const repeatBtn = document.getElementById("repeat-btn");
  const seekSlider = document.getElementById("seek-slider");
  const timeCurrent = document.getElementById("time-current");
  const timeTotal = document.getElementById("time-total");
  const qualitySelect = document.getElementById("quality-select");
  const muteBtn = document.getElementById("mute-btn");
  const volumeSlider = document.getElementById("volume-slider");
  const announceEl = document.getElementById("player-announce");

  /* ------------------------------------------------------------------------
     Theme, Accent & Settings sync
     ------------------------------------------------------------------------ */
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
  if (qualitySelect) qualitySelect.value = state.quality;
  if (autoplayToggle) autoplayToggle.checked = state.autoplaySimilar;
  if (apiInput) apiInput.value = safeGet("sr-saavn-api", "");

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

  function setSettingsOpen(open) {
    if (!settingsPanel || !settingsToggle) return;
    settingsPanel.hidden = !open;
    settingsToggle.setAttribute("aria-expanded", String(open));
    if (open && apiInput) apiInput.focus();
  }

  if (settingsToggle) {
    settingsToggle.addEventListener("click", () =>
      setSettingsOpen(Boolean(settingsPanel && settingsPanel.hidden))
    );
  }
  if (settingsClose) {
    settingsClose.addEventListener("click", () => setSettingsOpen(false));
  }

  if (apiForm && apiInput && apiMsg) {
    apiForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = apiInput.value.trim().replace(/\/+$/, "");
      if (val && !/^https?:\/\//i.test(val)) {
        apiMsg.textContent = "Please include https:// or http:// in the URL.";
        return;
      }
      safeSet("sr-saavn-api", val);
      state.modulesCache = {};
      apiMsg.textContent = val
        ? "Saved custom API URL! Reloading tracks…"
        : "Using default public API endpoints.";
      loadDiscover(state.discoverQuery, state.discoverTitle);
    });
  }

  if (apiReset && apiInput && apiMsg) {
    apiReset.addEventListener("click", () => {
      apiInput.value = "";
      safeSet("sr-saavn-api", "");
      state.modulesCache = {};
      apiMsg.textContent = "Reset to default API endpoints (saavn.sumit.co → saavn.dev).";
      loadDiscover(state.discoverQuery, state.discoverTitle);
    });
  }

  if (autoplayToggle) {
    autoplayToggle.addEventListener("change", () => {
      state.autoplaySimilar = autoplayToggle.checked;
      safeSet("sr-music-autoplay", String(state.autoplaySimilar));
    });
  }

  /* ------------------------------------------------------------------------
     Favorites & Playlists persistence
     ------------------------------------------------------------------------ */
  function isFavorite(id) {
    return state.favorites.some((s) => s.id === id);
  }

  function toggleFavorite(song) {
    if (!song) return;
    if (isFavorite(song.id)) {
      state.favorites = state.favorites.filter((s) => s.id !== song.id);
      announce("Removed " + song.title + " from favorites.");
    } else {
      state.favorites = [song, ...state.favorites];
      announce("Added " + song.title + " to favorites.");
    }
    safeSet("sr-music-favs", JSON.stringify(state.favorites));
    updateCounts();
    syncNowPlayingButtons();
    if (state.tab === "favorites") renderActiveTab();
    else highlightCurrentInList();
  }

  function createPlaylist(name) {
    const clean = (name || "").trim();
    if (!clean) return null;
    const pl = {
      id: "pl-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      name: clean,
      songs: [],
    };
    state.playlists = [pl, ...state.playlists];
    state.activePlaylistId = pl.id;
    safeSet("sr-music-playlists", JSON.stringify(state.playlists));
    updateCounts();
    return pl;
  }

  function addSongToPlaylist(plId, song) {
    const pl = state.playlists.find((p) => p.id === plId);
    if (!pl || !song) return;
    if (!pl.songs.some((s) => s.id === song.id)) {
      pl.songs.push(song);
      safeSet("sr-music-playlists", JSON.stringify(state.playlists));
      announce("Added " + song.title + " to " + pl.name + ".");
    }
    if (state.tab === "playlists" && state.activePlaylistId === plId) {
      renderActiveTab();
    }
  }

  function removeSongFromPlaylist(plId, songId) {
    const pl = state.playlists.find((p) => p.id === plId);
    if (!pl) return;
    pl.songs = pl.songs.filter((s) => s.id !== songId);
    safeSet("sr-music-playlists", JSON.stringify(state.playlists));
    renderActiveTab();
  }

  function deletePlaylist(plId) {
    state.playlists = state.playlists.filter((p) => p.id !== plId);
    if (state.activePlaylistId === plId) {
      state.activePlaylistId = state.playlists[0] ? state.playlists[0].id : null;
    }
    safeSet("sr-music-playlists", JSON.stringify(state.playlists));
    updateCounts();
    renderActiveTab();
  }

  function updateCounts() {
    if (favCountEl) favCountEl.textContent = String(state.favorites.length);
    if (recentCountEl) recentCountEl.textContent = String(state.recent.length);
    if (plCountEl) plCountEl.textContent = String(state.playlists.length);
    if (queueCountEl) queueCountEl.textContent = String(state.queue.length);
  }

  function recordRecent(song) {
    if (!song || !song.id) return;
    state.recent = [song, ...state.recent.filter((s) => s.id !== song.id)].slice(0, 20);
    safeSet("sr-music-recent", JSON.stringify(state.recent));
    updateCounts();
    if (state.tab === "recent") renderActiveTab();
  }

  /* Sleep Timer */
  let sleepInterval = null;
  let sleepEndAt = 0;

  function clearSleepTimer() {
    if (sleepInterval) {
      window.clearInterval(sleepInterval);
      sleepInterval = null;
    }
    sleepEndAt = 0;
    if (sleepBadge) {
      sleepBadge.hidden = true;
      sleepBadge.textContent = "";
    }
  }

  function updateSleepDisplay() {
    if (!sleepEndAt || !sleepBadge) return;
    const remSec = Math.max(0, Math.ceil((sleepEndAt - Date.now()) / 1000));
    if (remSec <= 0) {
      audio.pause();
      updatePlayBtn();
      clearSleepTimer();
      if (sleepSelect) sleepSelect.value = "0";
      announce("Sleep timer ended — playback paused.");
      if (apiMsg) apiMsg.textContent = "Sleep timer ended — playback paused.";
      return;
    }
    sleepBadge.hidden = false;
    sleepBadge.textContent = "Sleep: " + formatTime(remSec);
  }

  if (sleepSelect) {
    sleepSelect.addEventListener("change", () => {
      const mins = Number(sleepSelect.value) || 0;
      clearSleepTimer();
      if (mins <= 0) {
        announce("Sleep timer turned off.");
        if (apiMsg) apiMsg.textContent = "Sleep timer turned off.";
        return;
      }
      sleepEndAt = Date.now() + mins * 60 * 1000;
      updateSleepDisplay();
      sleepInterval = window.setInterval(updateSleepDisplay, 1000);
      announce("Sleep timer set for " + mins + " minutes.");
      if (apiMsg) apiMsg.textContent = "Sleep timer set for " + mins + " minutes.";
    });
  }

  /* Export / Import Playlists JSON */
  if (exportPlBtn) {
    exportPlBtn.addEventListener("click", () => {
      const payload = {
        app: "sarangrahan-radio",
        exportedAt: new Date().toISOString(),
        favorites: state.favorites,
        playlists: state.playlists,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "sarangrahan-playlists.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      if (apiMsg) apiMsg.textContent = "Exported playlists & favorites JSON!";
    });
  }

  if (importPlBtn && importPlFile) {
    importPlBtn.addEventListener("click", () => importPlFile.click());
    importPlFile.addEventListener("change", () => {
      const file = importPlFile.files && importPlFile.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result || "{}"));
          let addedFavs = 0;
          let addedPls = 0;
          if (Array.isArray(data.favorites)) {
            const seen = new Set(state.favorites.map((s) => s.id));
            data.favorites.forEach((s) => {
              if (s && s.id && s.title && !seen.has(String(s.id))) {
                state.favorites.push(s);
                seen.add(String(s.id));
                addedFavs += 1;
              }
            });
            safeSet("sr-music-favs", JSON.stringify(state.favorites));
          }
          if (Array.isArray(data.playlists)) {
            const seenPl = new Set(state.playlists.map((p) => p.name.toLowerCase()));
            data.playlists.forEach((pl) => {
              if (pl && pl.name && Array.isArray(pl.songs) && !seenPl.has(String(pl.name).toLowerCase())) {
                state.playlists.push({
                  id: "pl-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
                  name: String(pl.name).slice(0, 40),
                  songs: pl.songs.filter((s) => s && s.id && s.title),
                });
                seenPl.add(String(pl.name).toLowerCase());
                addedPls += 1;
              }
            });
            safeSet("sr-music-playlists", JSON.stringify(state.playlists));
          }
          updateCounts();
          renderActiveTab();
          if (apiMsg) {
            apiMsg.textContent = "Imported " + addedPls + " playlist(s) and " + addedFavs + " favorite(s).";
          }
        } catch {
          if (apiMsg) apiMsg.textContent = "Invalid JSON file — import skipped.";
        } finally {
          importPlFile.value = "";
        }
      };
      reader.readAsText(file);
    });
  }

  function announce(msg) {
    if (announceEl) announceEl.textContent = msg;
  }

  /* ------------------------------------------------------------------------
     Playlist dialog
     ------------------------------------------------------------------------ */
  function openPlaylistDialog(song) {
    if (!song || !plDialog) return;
    state.dialogSong = song;
    if (plDialogSong) {
      plDialogSong.textContent = song.title + " — " + song.artist;
    }
    renderDialogPlaylists();
    if (typeof plDialog.showModal === "function") plDialog.showModal();
    else plDialog.setAttribute("open", "");
  }

  function closePlaylistDialog() {
    if (!plDialog) return;
    if (typeof plDialog.close === "function") plDialog.close();
    else plDialog.removeAttribute("open");
  }

  function renderDialogPlaylists() {
    if (!plDialogList) return;
    plDialogList.innerHTML = "";
    if (!state.playlists.length) {
      const p = document.createElement("p");
      p.className = "hint-text";
      p.textContent = "No playlists yet — create one below!";
      plDialogList.appendChild(p);
      return;
    }
    state.playlists.forEach((pl) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-small btn-secondary pl-dialog-item";
      const hasSong =
        state.dialogSong && pl.songs.some((s) => s.id === state.dialogSong.id);
      const nameSpan = document.createElement("span");
      nameSpan.textContent = pl.name;
      const badge = document.createElement("span");
      badge.textContent = hasSong ? "Added ✓" : "+ Add";
      btn.append(nameSpan, badge);
      btn.addEventListener("click", () => {
        if (state.dialogSong && !hasSong) {
          addSongToPlaylist(pl.id, state.dialogSong);
          renderDialogPlaylists();
        }
      });
      plDialogList.appendChild(btn);
    });
  }

  if (plDialogClose) plDialogClose.addEventListener("click", closePlaylistDialog);
  if (plDialogNewForm && plDialogNewInput) {
    plDialogNewForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const pl = createPlaylist(plDialogNewInput.value);
      if (pl && state.dialogSong) {
        addSongToPlaylist(pl.id, state.dialogSong);
        plDialogNewInput.value = "";
        renderDialogPlaylists();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Playback & Queue
     ------------------------------------------------------------------------ */
  async function playSongFromList(song, list, index) {
    state.queue = Array.isArray(list) ? list.slice() : [song];
    state.queueIndex =
      typeof index === "number"
        ? index
        : state.queue.findIndex((s) => s.id === song.id);
    if (state.queueIndex < 0) state.queueIndex = 0;
    await loadAndPlay(state.queue[state.queueIndex]);
  }

  async function loadAndPlay(song) {
    if (!song) return;
    state.currentSong = song;
    updateNowPlayingUI(song);
    highlightCurrentInList();
    renderQueue();
    updateCounts();

    try {
      const hydrated = await ensureSongUrls(song);
      if (hydrated && hydrated.id === song.id) {
        state.currentSong = hydrated;
        if (state.queue[state.queueIndex]) {
          state.queue[state.queueIndex] = hydrated;
        }
        updateNowPlayingUI(hydrated);
      }
      const streamUrl = getStreamUrl(hydrated, state.quality);
      if (!streamUrl) {
        announce("Stream URL unavailable for " + song.title);
        if (listStatus) {
          listStatus.textContent = "Couldn't load stream URL for \"" + song.title + "\".";
        }
        return;
      }
      audio.src = streamUrl;
      audio.volume = Number(volumeSlider ? volumeSlider.value : 0.85);
      await audio.play();
      updatePlayBtn();
      recordRecent(hydrated);
      updateMediaSession(hydrated);
      announce("Now playing: " + hydrated.title + " by " + hydrated.artist);
    } catch {
      updatePlayBtn();
      if (listStatus) {
        listStatus.textContent =
          "Playback couldn't start automatically — tap Play or try another track.";
      }
    }

    loadLyricsForSong(song);

    if (state.autoplaySimilar && state.queue.length - state.queueIndex <= 2) {
      fetchSuggestions(song.id)
        .then((suggestions) => {
          const existing = new Set(state.queue.map((s) => s.id));
          const fresh = suggestions.filter((s) => !existing.has(s.id)).slice(0, 6);
          if (fresh.length) {
            state.queue.push(...fresh);
            renderQueue();
            updateCounts();
          }
        })
        .catch(() => {
          /* Ignore suggestion errors silently. */
        });
    }
  }

  function updateNowPlayingUI(song) {
    if (npTitle) npTitle.textContent = song.title;
    if (npArtist) {
      npArtist.textContent = song.album
        ? song.artist + " · " + song.album
        : song.artist;
    }
    if (npArt && npArtFallback) {
      if (song.image) {
        npArt.referrerPolicy = "no-referrer";
        npArt.src = song.image;
        npArt.hidden = false;
        npArtFallback.hidden = true;
        npArt.onerror = () => {
          npArt.hidden = true;
          npArtFallback.hidden = false;
        };
      } else {
        npArt.hidden = true;
        npArtFallback.hidden = false;
      }
    }
    syncNowPlayingButtons();
  }

  function syncNowPlayingButtons() {
    const hasSong = Boolean(state.currentSong);
    if (npFavBtn) {
      npFavBtn.disabled = !hasSong;
      const fav = hasSong && isFavorite(state.currentSong.id);
      npFavBtn.setAttribute("aria-pressed", String(fav));
      npFavBtn.textContent = fav ? "♥" : "♡";
    }
    if (npPlBtn) npPlBtn.disabled = !hasSong;
  }

  function updatePlayBtn() {
    if (!playBtn) return;
    const playing = !audio.paused && !audio.ended;
    playBtn.textContent = playing ? "❚❚" : "▶";
    playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
  }

  function updateMediaSession(song) {
    if (!("mediaSession" in navigator) || !window.MediaMetadata) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: song.title,
        artist: song.artist,
        album: song.album || "sarangrahan Radio",
        artwork: song.image
          ? [{ src: song.image, sizes: "500x500", type: "image/jpeg" }]
          : [],
      });
      navigator.mediaSession.setActionHandler("play", () => audio.play());
      navigator.mediaSession.setActionHandler("pause", () => audio.pause());
      navigator.mediaSession.setActionHandler("previoustrack", playPrev);
      navigator.mediaSession.setActionHandler("nexttrack", playNext);
    } catch {
      /* Ignore MediaSession unsupported action errors. */
    }
  }

  function playPrev() {
    if (!state.queue.length) return;
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    state.queueIndex =
      state.queueIndex > 0 ? state.queueIndex - 1 : state.queue.length - 1;
    loadAndPlay(state.queue[state.queueIndex]);
  }

  function playNext() {
    if (!state.queue.length) return;
    if (state.repeat === "one") {
      audio.currentTime = 0;
      audio.play().catch(() => {});
      return;
    }
    if (state.shuffle && state.queue.length > 1) {
      let next = Math.floor(Math.random() * state.queue.length);
      if (next === state.queueIndex) next = (next + 1) % state.queue.length;
      state.queueIndex = next;
      loadAndPlay(state.queue[state.queueIndex]);
      return;
    }
    if (state.queueIndex < state.queue.length - 1) {
      state.queueIndex += 1;
      loadAndPlay(state.queue[state.queueIndex]);
    } else if (state.repeat === "all") {
      state.queueIndex = 0;
      loadAndPlay(state.queue[0]);
    } else {
      audio.pause();
      updatePlayBtn();
    }
  }

  audio.addEventListener("play", updatePlayBtn);
  audio.addEventListener("pause", updatePlayBtn);
  audio.addEventListener("ended", playNext);

  audio.addEventListener("timeupdate", () => {
    const dur = audio.duration || (state.currentSong ? state.currentSong.duration : 0);
    if (dur && seekSlider) {
      seekSlider.value = String((audio.currentTime / dur) * 100);
    }
    if (timeCurrent) timeCurrent.textContent = formatTime(audio.currentTime);
    if (timeTotal) timeTotal.textContent = formatTime(dur);
    syncActiveLyric(audio.currentTime);
  });

  if (seekSlider) {
    seekSlider.addEventListener("input", () => {
      const dur = audio.duration || 0;
      if (dur) audio.currentTime = (Number(seekSlider.value) / 100) * dur;
    });
  }

  if (playBtn) {
    playBtn.addEventListener("click", () => {
      if (!audio.src) {
        if (state.currentList.length) {
          playSongFromList(state.currentList[0], state.currentList, 0);
        }
        return;
      }
      if (audio.paused) audio.play().catch(() => {});
      else audio.pause();
    });
  }

  if (prevBtn) prevBtn.addEventListener("click", playPrev);
  if (nextBtn) nextBtn.addEventListener("click", playNext);

  if (shuffleBtn) {
    shuffleBtn.addEventListener("click", () => {
      state.shuffle = !state.shuffle;
      shuffleBtn.setAttribute("aria-pressed", String(state.shuffle));
      announce(state.shuffle ? "Shuffle on." : "Shuffle off.");
    });
  }

  if (repeatBtn) {
    repeatBtn.addEventListener("click", () => {
      state.repeat =
        state.repeat === "off" ? "all" : state.repeat === "all" ? "one" : "off";
      repeatBtn.setAttribute("aria-pressed", String(state.repeat !== "off"));
      repeatBtn.textContent = state.repeat === "one" ? "↻1" : "↻";
      repeatBtn.setAttribute("aria-label", "Repeat mode: " + state.repeat);
      announce("Repeat " + state.repeat + ".");
    });
  }

  if (volumeSlider) {
    volumeSlider.addEventListener("input", () => {
      const v = Number(volumeSlider.value);
      audio.volume = v;
      audio.muted = v === 0;
      updateMuteBtn();
    });
  }

  function updateMuteBtn() {
    if (!muteBtn) return;
    const muted = audio.muted || audio.volume === 0;
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.textContent = muted ? "🔇" : "🔊";
    muteBtn.setAttribute("aria-label", muted ? "Unmute audio" : "Mute audio");
  }

  if (muteBtn) {
    muteBtn.addEventListener("click", () => {
      audio.muted = !audio.muted;
      updateMuteBtn();
    });
  }

  if (qualitySelect) {
    qualitySelect.addEventListener("change", () => {
      state.quality = qualitySelect.value;
      safeSet("sr-music-quality", state.quality);
      if (state.currentSong) {
        const nextUrl = getStreamUrl(state.currentSong, state.quality);
        if (nextUrl && audio.src !== nextUrl) {
          const pos = audio.currentTime;
          const wasPlaying = !audio.paused;
          audio.src = nextUrl;
          audio.currentTime = pos;
          if (wasPlaying) audio.play().catch(() => {});
        }
      }
      announce("Audio quality set to " + state.quality + " kbps.");
    });
  }

  if (npFavBtn) {
    npFavBtn.addEventListener("click", () => toggleFavorite(state.currentSong));
  }
  if (npPlBtn) {
    npPlBtn.addEventListener("click", () => openPlaylistDialog(state.currentSong));
  }

  /* ------------------------------------------------------------------------
     Lyrics rendering & sync
     ------------------------------------------------------------------------ */
  async function loadLyricsForSong(song) {
    state.syncedLines = [];
    state.activeLyricIdx = -1;
    if (lyricsBody) lyricsBody.innerHTML = "";
    if (lyricsStatus) lyricsStatus.textContent = "Searching LRCLIB for lyrics…";

    const data = await fetchLyrics(song);
    if (!state.currentSong || state.currentSong.id !== song.id) return;

    if (!data) {
      if (lyricsStatus) lyricsStatus.textContent = "No lyrics found for this track.";
      return;
    }

    if (data.instrumental) {
      if (lyricsStatus) lyricsStatus.textContent = "Instrumental track — enjoy the vibes.";
      return;
    }

    if (data.syncedLyrics) {
      state.syncedLines = parseLrc(data.syncedLyrics);
      if (state.syncedLines.length && lyricsBody) {
        if (lyricsStatus) lyricsStatus.textContent = "Synced lyrics — tap any line to seek.";
        state.syncedLines.forEach((line, idx) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "lyric-line";
          btn.setAttribute("data-idx", String(idx));
          btn.textContent = line.text;
          btn.addEventListener("click", () => {
            if (audio.duration) audio.currentTime = line.time;
          });
          lyricsBody.appendChild(btn);
        });
        return;
      }
    }

    if (data.plainLyrics && lyricsBody) {
      if (lyricsStatus) lyricsStatus.textContent = "Plain lyrics (unsynced).";
      const p = document.createElement("p");
      p.className = "lyric-plain";
      p.textContent = data.plainLyrics;
      lyricsBody.appendChild(p);
      return;
    }

    if (lyricsStatus) lyricsStatus.textContent = "No lyrics found for this track.";
  }

  function syncActiveLyric(currentTime) {
    if (!state.syncedLines.length || !lyricsBody) return;
    let idx = -1;
    for (let i = 0; i < state.syncedLines.length; i += 1) {
      if (currentTime >= state.syncedLines[i].time) idx = i;
      else break;
    }
    if (idx === state.activeLyricIdx) return;
    state.activeLyricIdx = idx;
    const buttons = lyricsBody.querySelectorAll(".lyric-line");
    buttons.forEach((b, i) => b.classList.toggle("is-active", i === idx));
    if (idx >= 0 && buttons[idx] && state.sideTab === "lyrics") {
      buttons[idx].scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  /* ------------------------------------------------------------------------
     Rendering Track List, Playlists & Queue (DOM safe: textContent only)
     ------------------------------------------------------------------------ */
  function renderTracks(songs, options) {
    if (!trackListEl) return;
    const opts = options || {};
    state.currentList = songs;
    trackListEl.innerHTML = "";
    if (playAllBtn) playAllBtn.hidden = songs.length === 0;

    songs.forEach((song, idx) => {
      const li = document.createElement("li");
      li.className = "track-item";
      li.setAttribute("data-id", song.id);
      if (state.currentSong && state.currentSong.id === song.id) {
        li.classList.add("is-current");
      }

      const artBtn = document.createElement("button");
      artBtn.type = "button";
      artBtn.className = "track-art-btn";
      artBtn.setAttribute("aria-label", "Play " + song.title);
      if (song.image) {
        const img = document.createElement("img");
        img.referrerPolicy = "no-referrer";
        img.src = song.image;
        img.alt = "";
        img.loading = "lazy";
        img.onerror = () => {
          img.remove();
          artBtn.textContent = "♪";
        };
        artBtn.appendChild(img);
      } else {
        artBtn.textContent = "♪";
      }
      artBtn.addEventListener("click", () => playSongFromList(song, songs, idx));

      const metaBtn = document.createElement("button");
      metaBtn.type = "button";
      metaBtn.className = "track-meta-btn";
      const tSpan = document.createElement("span");
      tSpan.className = "track-title";
      tSpan.textContent = song.title;
      const aSpan = document.createElement("span");
      aSpan.className = "track-artist";
      aSpan.textContent = song.album ? song.artist + " · " + song.album : song.artist;
      metaBtn.append(tSpan, aSpan);
      metaBtn.addEventListener("click", () => playSongFromList(song, songs, idx));

      const dur = document.createElement("span");
      dur.className = "track-dur";
      dur.textContent = song.duration ? formatTime(song.duration) : "--:--";

      const actions = document.createElement("div");
      actions.className = "track-actions";

      const favBtn = document.createElement("button");
      favBtn.type = "button";
      favBtn.className = "mini-icon-btn";
      const fav = isFavorite(song.id);
      favBtn.setAttribute("aria-pressed", String(fav));
      favBtn.setAttribute(
        "aria-label",
        (fav ? "Remove " : "Add ") + song.title + " favorites"
      );
      favBtn.textContent = fav ? "♥" : "♡";
      favBtn.addEventListener("click", () => toggleFavorite(song));
      actions.appendChild(favBtn);

      if (opts.playlistId) {
        const rmBtn = document.createElement("button");
        rmBtn.type = "button";
        rmBtn.className = "mini-icon-btn";
        rmBtn.setAttribute("aria-label", "Remove " + song.title + " from playlist");
        rmBtn.textContent = "×";
        rmBtn.addEventListener("click", () =>
          removeSongFromPlaylist(opts.playlistId, song.id)
        );
        actions.appendChild(rmBtn);
      } else {
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "mini-icon-btn";
        addBtn.setAttribute("aria-label", "Add " + song.title + " to playlist");
        addBtn.textContent = "+";
        addBtn.addEventListener("click", () => openPlaylistDialog(song));
        actions.appendChild(addBtn);
      }

      li.append(artBtn, metaBtn, dur, actions);
      trackListEl.appendChild(li);
    });
  }

  function highlightCurrentInList() {
    if (!trackListEl) return;
    const curId = state.currentSong ? state.currentSong.id : "";
    trackListEl.querySelectorAll(".track-item").forEach((li) => {
      const id = li.getAttribute("data-id");
      li.classList.toggle("is-current", Boolean(curId && id === curId));
      const favBtn = li.querySelector(".track-actions .mini-icon-btn");
      if (favBtn) {
        const fav = isFavorite(id);
        favBtn.setAttribute("aria-pressed", String(fav));
        favBtn.textContent = fav ? "♥" : "♡";
      }
    });
  }

  function renderQueue() {
    if (!queueListEl) return;
    queueListEl.innerHTML = "";
    if (!state.queue.length) {
      const li = document.createElement("li");
      li.className = "hint-text";
      li.textContent = "Queue is empty. Play a song to fill it up!";
      queueListEl.appendChild(li);
      return;
    }
    state.queue.forEach((song, idx) => {
      const li = document.createElement("li");
      li.className = "queue-item";
      if (idx === state.queueIndex) li.classList.add("is-current");

      const metaBtn = document.createElement("button");
      metaBtn.type = "button";
      metaBtn.className = "track-meta-btn";
      const tSpan = document.createElement("span");
      tSpan.className = "track-title";
      tSpan.textContent = song.title;
      const aSpan = document.createElement("span");
      aSpan.className = "track-artist";
      aSpan.textContent = song.artist;
      metaBtn.append(tSpan, aSpan);
      metaBtn.addEventListener("click", () => {
        state.queueIndex = idx;
        loadAndPlay(song);
      });

      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "mini-icon-btn";
      rmBtn.setAttribute("aria-label", "Remove " + song.title + " from queue");
      rmBtn.textContent = "×";
      rmBtn.addEventListener("click", () => {
        state.queue.splice(idx, 1);
        if (idx < state.queueIndex) state.queueIndex -= 1;
        else if (idx === state.queueIndex) state.queueIndex = -1;
        renderQueue();
        updateCounts();
      });

      li.append(metaBtn, rmBtn);
      queueListEl.appendChild(li);
    });
  }

  function renderPlaylistPills() {
    if (!playlistPills) return;
    playlistPills.innerHTML = "";
    if (!state.playlists.length) {
      const span = document.createElement("span");
      span.className = "hint-text";
      span.textContent = "Create your first playlist above!";
      playlistPills.appendChild(span);
      return;
    }
    state.playlists.forEach((pl) => {
      const wrap = document.createElement("div");
      wrap.className = "pl-pill-wrap";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip-btn";
      btn.setAttribute("aria-pressed", String(pl.id === state.activePlaylistId));
      btn.textContent = pl.name + " (" + pl.songs.length + ")";
      btn.addEventListener("click", () => {
        state.activePlaylistId = pl.id;
        renderActiveTab();
      });

      const del = document.createElement("button");
      del.type = "button";
      del.className = "pl-del-btn";
      del.setAttribute("aria-label", "Delete playlist " + pl.name);
      del.textContent = "×";
      del.addEventListener("click", () => deletePlaylist(pl.id));

      wrap.append(btn, del);
      playlistPills.appendChild(wrap);
    });
  }

  function buildShelfSection(heading, items, onPick) {
    if (!Array.isArray(items) || !items.length) return null;
    const sec = document.createElement("section");
    sec.className = "shelf";
    const headId = "shelf-" + heading.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    sec.setAttribute("aria-labelledby", headId);

    const head = document.createElement("div");
    head.className = "shelf-head";
    const h = document.createElement("h2");
    h.className = "shelf-title";
    h.id = headId;
    h.textContent = heading;
    const cnt = document.createElement("span");
    cnt.className = "shelf-count";
    cnt.textContent = items.length + " items";
    head.append(h, cnt);

    const row = document.createElement("div");
    row.className = "shelf-row";
    row.setAttribute("role", "list");

    items.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "shelf-card";
      btn.setAttribute("role", "listitem");
      btn.setAttribute(
        "aria-label",
        "Open " + item.kind + " " + item.title + (item.songCount ? ", " + item.songCount + " songs" : "")
      );

      const artWrap = document.createElement("span");
      artWrap.className = "shelf-art-wrap";
      if (item.image) {
        const img = document.createElement("img");
        img.className = "shelf-art";
        img.src = item.image;
        img.alt = "";
        img.loading = "lazy";
        img.referrerPolicy = "no-referrer";
        artWrap.appendChild(img);
      }
      if (item.songCount) {
        const badge = document.createElement("span");
        badge.className = "shelf-badge";
        badge.textContent = item.songCount + "♪";
        artWrap.appendChild(badge);
      }

      const name = document.createElement("span");
      name.className = "shelf-name";
      name.textContent = item.title;

      const sub = document.createElement("span");
      sub.className = "shelf-sub";
      sub.textContent = item.sub;

      btn.append(artWrap, name, sub);
      btn.addEventListener("click", () => onPick(item));
      row.appendChild(btn);
    });

    sec.append(head, row);
    return sec;
  }

  function renderHomeShelves() {
    if (!homeShelvesEl) return;
    const show =
      state.tab === "discover" &&
      state.discoverQuery === "__trending__" &&
      !state.viewingCollection &&
      Boolean(state.homeShelves);
    homeShelvesEl.textContent = "";
    homeShelvesEl.hidden = !show;
    if (!show) return;

    const s = state.homeShelves;
    const sections = [
      buildShelfSection("Top Charts", s.charts, (item) => openCollection(item)),
      buildShelfSection("Featured Playlists", s.playlists, (item) => openCollection(item)),
      buildShelfSection("Trending Albums", s.trendingAlbums, (item) => openCollection(item)),
      buildShelfSection("New Releases", s.newAlbums, (item) => openCollection(item)),
    ].filter(Boolean);

    sections.forEach((sec) => homeShelvesEl.appendChild(sec));

    if (Array.isArray(s.moods) && s.moods.length) {
      const mSec = document.createElement("section");
      mSec.className = "shelf";
      mSec.setAttribute("aria-labelledby", "shelf-mood-channels");
      const mHead = document.createElement("div");
      mHead.className = "shelf-head";
      const mh = document.createElement("h2");
      mh.className = "shelf-title";
      mh.id = "shelf-mood-channels";
      mh.textContent = "Moods & Genres";
      mHead.appendChild(mh);

      const strip = document.createElement("div");
      strip.className = "mood-strip";
      s.moods.forEach((m) => {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = "mood-pill";
        pill.textContent = m.title;
        pill.addEventListener("click", () => {
          loadDiscover(m.title.toLowerCase(), m.title);
        });
        strip.appendChild(pill);
      });
      mSec.append(mHead, strip);
      homeShelvesEl.appendChild(mSec);
    }

    if (!homeShelvesEl.children.length) {
      homeShelvesEl.hidden = true;
    }
  }

  async function openCollection(item) {
    state.viewingCollection = item;
    state.tab = "discover";
    renderActiveTab();
    if (listTitle) listTitle.textContent = item.title;
    if (listStatus) {
      listStatus.textContent =
        "Loading " + (item.kind === "album" ? "album" : "playlist") + " tracks…";
    }
    try {
      const songs =
        item.kind === "album"
          ? await fetchAlbumSongs(item.id)
          : await fetchPlaylistSongs(item.id);
      if (!state.viewingCollection || state.viewingCollection.id !== item.id) return;
      state.results = songs;
      renderTracks(songs);
      if (listStatus) {
        listStatus.textContent = songs.length
          ? songs.length + " tracks in " + item.title + "."
          : "No playable tracks found in this " + item.kind + ".";
      }
      trackListEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch {
      if (!state.viewingCollection || state.viewingCollection.id !== item.id) return;
      state.results = [];
      renderTracks([]);
      if (listStatus) {
        listStatus.textContent =
          "Could not load this " + item.kind + ". Try another one or go back to Trending.";
      }
    }
  }

  function renderActiveTab() {
    tabBtns.forEach((b) =>
      b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === state.tab))
    );
    if (discoverBar) discoverBar.hidden = state.tab !== "discover";
    if (playlistsBar) playlistsBar.hidden = state.tab !== "playlists";
    if (collectionBackBtn) {
      collectionBackBtn.hidden = !(state.tab === "discover" && state.viewingCollection);
    }

    if (state.tab === "discover") {
      if (listTitle) {
        listTitle.textContent = state.viewingCollection
          ? state.viewingCollection.title
          : state.discoverTitle;
      }
      renderTracks(state.results);
      if (listStatus) {
        listStatus.textContent = state.results.length
          ? "Showing " + state.results.length + " tracks."
          : "No tracks loaded yet.";
      }
    } else if (state.tab === "search") {
      if (listTitle) listTitle.textContent = "Search Results";
      renderTracks(state.results);
      if (listStatus) {
        listStatus.textContent = state.results.length
          ? "Found " + state.results.length + " matching tracks."
          : "Try searching for a song, artist, or album above.";
      }
    } else if (state.tab === "favorites") {
      if (listTitle) listTitle.textContent = "Your Favorites";
      renderTracks(state.favorites);
      if (listStatus) {
        listStatus.textContent = state.favorites.length
          ? state.favorites.length + " saved tracks (stored locally in your browser)."
          : "Tap ♡ on any track to save it here.";
      }
    } else if (state.tab === "recent") {
      if (listTitle) listTitle.textContent = "Recently Played";
      renderTracks(state.recent);
      if (listStatus) {
        listStatus.textContent = state.recent.length
          ? "Last " + state.recent.length + " tracks you listened to (saved locally)."
          : "Play any track to build your recent history!";
      }
    } else if (state.tab === "playlists") {
      renderPlaylistPills();
      if (!state.activePlaylistId && state.playlists.length) {
        state.activePlaylistId = state.playlists[0].id;
      }
      const pl = state.playlists.find((p) => p.id === state.activePlaylistId);
      if (pl) {
        if (listTitle) listTitle.textContent = pl.name;
        renderTracks(pl.songs, { playlistId: pl.id });
        if (listStatus) {
          listStatus.textContent = pl.songs.length
            ? pl.songs.length + " tracks in this playlist."
            : "Playlist is empty — tap + on any track to add songs.";
        }
      } else {
        if (listTitle) listTitle.textContent = "Your Playlists";
        renderTracks([]);
        if (listStatus) listStatus.textContent = "No playlists yet.";
      }
    }
    renderHomeShelves();
  }

  /* ------------------------------------------------------------------------
     Discover Language Chips & Custom Topics
     ------------------------------------------------------------------------ */
  function prettyLang(lang) {
    return lang ? lang.charAt(0).toUpperCase() + lang.slice(1) : "";
  }

  function syncLanguageUI() {
    langBtns.forEach((btn) => {
      const lang = btn.getAttribute("data-lang");
      btn.setAttribute("aria-pressed", String(state.languages.includes(lang)));
    });
    if (langSummary) {
      langSummary.textContent = state.languages.map(prettyLang).join(", ");
    }
  }

  function syncMoodPressed() {
    if (!moodChipsEl) return;
    moodChipsEl.querySelectorAll("[data-query]").forEach((btn) => {
      btn.setAttribute(
        "aria-pressed",
        String(btn.getAttribute("data-query") === state.discoverQuery)
      );
    });
  }

  function renderCustomTopicChips() {
    if (!moodChipsEl) return;
    moodChipsEl.querySelectorAll(".custom-topic-wrap").forEach((n) => n.remove());
    state.customTopics.forEach((topic) => {
      const q = "__custom__:" + topic;
      const wrap = document.createElement("div");
      wrap.className = "pl-pill-wrap custom-topic-wrap";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip-btn";
      btn.setAttribute("data-query", q);
      btn.setAttribute("data-label", topic);
      btn.setAttribute("aria-pressed", String(state.discoverQuery === q));
      btn.textContent = topic;
      btn.addEventListener("click", () => {
        loadDiscover(q, topic);
      });

      const del = document.createElement("button");
      del.type = "button";
      del.className = "pl-del-btn";
      del.setAttribute("aria-label", "Remove topic " + topic);
      del.textContent = "×";
      del.addEventListener("click", () => {
        state.customTopics = state.customTopics.filter((t) => t !== topic);
        safeSet("sr-music-custom-topics", JSON.stringify(state.customTopics));
        renderCustomTopicChips();
        if (state.discoverQuery === q) {
          loadDiscover("__trending__", "Trending Now");
        }
      });

      wrap.append(btn, del);
      moodChipsEl.appendChild(wrap);
    });
    syncMoodPressed();
  }

  /* ------------------------------------------------------------------------
     API loaders
     ------------------------------------------------------------------------ */
  async function loadDiscover(query, label) {
    state.viewingCollection = null;
    state.discoverQuery = query;
    if (query !== "__trending__") state.homeShelves = null;
    const isCustom = query.startsWith("__custom__:");
    const langTag = state.languages.map(prettyLang).join(", ");
    state.discoverTitle = isCustom
      ? label || query.slice("__custom__:".length)
      : (label || query) + " · " + langTag;
    state.tab = "discover";
    syncMoodPressed();
    renderActiveTab();
    if (listStatus) listStatus.textContent = "Loading \"" + state.discoverTitle + "\"…";

    try {
      state.results = await fetchDiscoverByLanguage(state.languages, query);
      if (state.tab === "discover" && !state.viewingCollection) renderActiveTab();
    } catch {
      state.results = [];
      renderTracks([]);
      renderHomeShelves();
      if (listStatus) {
        listStatus.textContent =
          "Could not reach the public Saavn API. Open Settings (⚙) to enter a custom/self-hosted API URL.";
      }
    }
  }

  if (collectionBackBtn) {
    collectionBackBtn.addEventListener("click", () => {
      loadDiscover("__trending__", "Trending Now");
    });
  }

  async function runSearch(query) {
    const clean = (query || "").trim();
    if (!clean) return;
    state.viewingCollection = null;
    state.tab = "search";
    renderActiveTab();
    if (listTitle) listTitle.textContent = 'Results for "' + clean + '"';
    if (listStatus) listStatus.textContent = "Searching…";

    try {
      state.results = await searchSongs(clean);
      renderTracks(state.results);
      if (listStatus) {
        listStatus.textContent = state.results.length
          ? "Found " + state.results.length + " tracks for \"" + clean + "\"."
          : "No tracks found for \"" + clean + "\".";
      }
    } catch {
      state.results = [];
      renderTracks([]);
      if (listStatus) {
        listStatus.textContent =
          "Search failed — public API may be rate-limited or offline. Try Settings (⚙).";
      }
    }
  }

  /* ------------------------------------------------------------------------
     Event wiring
     ------------------------------------------------------------------------ */
  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.tab = btn.getAttribute("data-tab") || "discover";
      renderActiveTab();
    });
  });

  sideTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.sideTab = btn.getAttribute("data-side") || "lyrics";
      sideTabBtns.forEach((b) =>
        b.setAttribute("aria-selected", String(b === btn))
      );
      if (lyricsPane) lyricsPane.hidden = state.sideTab !== "lyrics";
      if (queuePane) queuePane.hidden = state.sideTab !== "queue";
    });
  });

  langBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const lang = btn.getAttribute("data-lang");
      if (!lang) return;
      if (state.languages.includes(lang)) {
        if (state.languages.length === 1) {
          announce("Keep at least one language selected.");
          return;
        }
        state.languages = state.languages.filter((l) => l !== lang);
      } else {
        state.languages = [...state.languages, lang];
      }
      safeSet("sr-music-langs", JSON.stringify(state.languages));
      syncLanguageUI();
      const activeMoodBtn =
        moodChipsEl && moodChipsEl.querySelector('[data-query][aria-pressed="true"]');
      const q = activeMoodBtn ? activeMoodBtn.getAttribute("data-query") : "__trending__";
      const lbl = activeMoodBtn
        ? activeMoodBtn.getAttribute("data-label") || activeMoodBtn.textContent.trim()
        : "Trending Now";
      if (q && !q.startsWith("__custom__:")) {
        loadDiscover(q, lbl);
      } else {
        loadDiscover("__trending__", "Trending Now");
      }
    });
  });

  if (moodChipsEl) {
    moodChipsEl.querySelectorAll("[data-query]").forEach((btn) => {
      btn.addEventListener("click", () => {
        loadDiscover(
          btn.getAttribute("data-query") || "__trending__",
          btn.getAttribute("data-label") || btn.textContent.trim()
        );
      });
    });
  }

  if (customDiscoverForm && customDiscoverInput) {
    customDiscoverForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const topic = customDiscoverInput.value.trim();
      if (!topic) return;
      if (!state.customTopics.some((t) => t.toLowerCase() === topic.toLowerCase())) {
        state.customTopics.push(topic);
        safeSet("sr-music-custom-topics", JSON.stringify(state.customTopics));
        renderCustomTopicChips();
      }
      customDiscoverInput.value = "";
      loadDiscover("__custom__:" + topic, topic);
    });
  }

  if (searchForm && searchInput) {
    searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      runSearch(searchInput.value);
    });
  }

  if (playlistForm && playlistNameInput) {
    playlistForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (createPlaylist(playlistNameInput.value)) {
        playlistNameInput.value = "";
        renderActiveTab();
      }
    });
  }

  if (playAllBtn) {
    playAllBtn.addEventListener("click", () => {
      if (state.currentList.length) {
        playSongFromList(state.currentList[0], state.currentList, 0);
      }
    });
  }

  if (clearQueueBtn) {
    clearQueueBtn.addEventListener("click", () => {
      state.queue = state.currentSong ? [state.currentSong] : [];
      state.queueIndex = state.currentSong ? 0 : -1;
      renderQueue();
      updateCounts();
    });
  }

  /* Keyboard shortcuts (safe inside inputs) */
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

    if (event.key === "/") {
      event.preventDefault();
      if (searchInput) searchInput.focus();
      return;
    }
    if (event.key === " ") {
      event.preventDefault();
      if (playBtn) playBtn.click();
      return;
    }
    if (event.key === "ArrowRight" && audio.duration) {
      audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
      return;
    }
    if (event.key === "ArrowLeft" && audio.duration) {
      audio.currentTime = Math.max(0, audio.currentTime - 5);
      return;
    }
    const key = event.key.toLowerCase();
    if (key === "n") playNext();
    else if (key === "p") playPrev();
    else if (key === "m" && muteBtn) muteBtn.click();
    else if (key === "t" && themeBtn) themeBtn.click();
  });

  function applyViewMode(mode) {
    state.viewMode = mode === "list" ? "list" : "grid";
    if (trackListEl) {
      trackListEl.classList.toggle("is-grid", state.viewMode === "grid");
    }
    viewBtns.forEach((b) =>
      b.setAttribute("aria-pressed", String(b.getAttribute("data-view") === state.viewMode))
    );
  }

  viewBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = btn.getAttribute("data-view") || "grid";
      applyViewMode(m);
      safeSet("sr-music-view", m);
    });
  });

  /* Initial boot */
  applyViewMode(state.viewMode);
  syncLanguageUI();
  renderCustomTopicChips();
  updateCounts();
  renderQueue();
  loadDiscover(state.discoverQuery, state.discoverTitle);
})();
