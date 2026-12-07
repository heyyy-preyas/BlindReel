(() => {
  "use strict";

  const STORAGE_KEY = "blindreel_data";
  const WRITE_DEBOUNCE_MS = 300;

  let cache = null;
  let loadPromise = null;
  let writeTimer = null;
  let pendingResolvers = [];

  function emptyData() {
    return { profiles: {} };
  }

  function normalizeData(raw) {
    if (!raw || typeof raw !== "object") return emptyData();
    const profiles = raw.profiles && typeof raw.profiles === "object" ? raw.profiles : {};
    return { profiles };
  }

  function loadData() {
    if (cache) return Promise.resolve(cache);
    if (loadPromise) return loadPromise;

    loadPromise = new Promise((resolve) => {
      try {
        chrome.storage.local.get({ [STORAGE_KEY]: emptyData() }, (result) => {
          loadPromise = null;
          if (chrome.runtime.lastError) {
            cache = emptyData();
            resolve(cache);
            return;
          }
          cache = normalizeData(result[STORAGE_KEY]);
          resolve(cache);
        });
      } catch (_err) {
        loadPromise = null;
        cache = emptyData();
        resolve(cache);
      }
    });

    return loadPromise;
  }

  function scheduleWrite() {
    return new Promise((resolve) => {
      pendingResolvers.push(resolve);
      if (writeTimer !== null) {
        clearTimeout(writeTimer);
      }
      writeTimer = setTimeout(() => {
        writeTimer = null;
        const resolvers = pendingResolvers;
        pendingResolvers = [];
        const payload = cache || emptyData();

        try {
          chrome.storage.local.set({ [STORAGE_KEY]: payload }, () => {
            for (const res of resolvers) res();
          });
        } catch (_err) {
          for (const res of resolvers) res();
        }
      }, WRITE_DEBOUNCE_MS);
    });
  }

  function ensureReel(data, username, reelId, url) {
    const user = username || "_unassigned";
    if (!data.profiles[user] || typeof data.profiles[user] !== "object") {
      data.profiles[user] = { reels: {} };
    }
    if (!data.profiles[user].reels || typeof data.profiles[user].reels !== "object") {
      data.profiles[user].reels = {};
    }

    const existing = data.profiles[user].reels[reelId];
    const now = Date.now();
    if (existing && typeof existing === "object") {
      if (url && !existing.url) existing.url = url;
      return existing;
    }

    const created = {
      url: url || "",
      owner: "",
      caption: "",
      thumbUrl: "",
      score: null,
      tags: [],
      note: "",
      createdAt: now,
      updatedAt: now,
      metrics: {
        views: null,
        likes: null,
        comments: null,
        likesApprox: false,
        sources: { views: null, likes: null, comments: null },
        capturedAt: null
      }
    };
    data.profiles[user].reels[reelId] = created;
    return created;
  }

  // Keep cache in sync if another tab or popup modifies blindreel_data
  try {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === "local" && changes[STORAGE_KEY] && writeTimer === null) {
        cache = normalizeData(changes[STORAGE_KEY].newValue);
      }
    });
  } catch (_err) {
    // Ignore if storage API is unavailable
  }

  async function getProfile(username) {
    const data = await loadData();
    const user = username || "_unassigned";
    const profile = data.profiles[user];
    if (!profile || typeof profile !== "object") {
      return { reels: {} };
    }
    return {
      reels: profile.reels && typeof profile.reels === "object" ? profile.reels : {}
    };
  }

  async function getReel(username, reelId) {
    if (!reelId) return null;
    const profile = await getProfile(username);
    return profile.reels[reelId] || null;
  }

  const SOURCE_PRIORITY = { grid: 3, actionbar: 2, text: 1 };

  function mergeMetricField(prevVal, prevSource, inVal, inSource, prevApprox, inApprox) {
    if (typeof inVal !== "number" || !Number.isFinite(inVal)) {
      return { val: prevVal, source: prevSource, approx: prevApprox };
    }
    if (typeof prevVal !== "number" || !Number.isFinite(prevVal)) {
      return { val: inVal, source: inSource || null, approx: Boolean(inApprox) };
    }
    const prevPrio = SOURCE_PRIORITY[prevSource] || 0;
    const inPrio = SOURCE_PRIORITY[inSource] || 0;
    if (inPrio >= prevPrio) {
      return { val: inVal, source: inSource || prevSource || null, approx: Boolean(inApprox) };
    }
    return { val: prevVal, source: prevSource, approx: prevApprox };
  }

  async function saveRating(username, reelId, rating) {
    if (!reelId) return null;
    const data = await loadData();
    const { score = null, tags = [], note = "", url = "", owner = "", caption = "", thumbUrl = "" } = rating || {};
    const reel = ensureReel(data, username, reelId, url);

    reel.score = typeof score === "number" ? score : null;
    reel.tags = Array.isArray(tags) ? [...tags] : [];
    reel.note = typeof note === "string" ? note : "";
    if (url) reel.url = url;
    if (owner && owner !== "_unassigned") reel.owner = owner;
    if (caption && !reel.caption) reel.caption = caption;
    if (thumbUrl && !reel.thumbUrl) reel.thumbUrl = thumbUrl;
    reel.updatedAt = Date.now();

    await scheduleWrite();
    return reel;
  }

  async function saveMetrics(username, reelId, metrics) {
    if (!reelId || !metrics) return null;
    const data = await loadData();
    const reel = ensureReel(data, username, reelId, metrics.url || "");
    const prev = reel.metrics || {
      views: null,
      likes: null,
      comments: null,
      likesApprox: false,
      sources: { views: null, likes: null, comments: null },
      capturedAt: null
    };
    const prevSources = prev.sources || { views: null, likes: null, comments: null };
    const inSources = metrics.sources || {};

    const vRes = mergeMetricField(prev.views, prevSources.views, metrics.views, inSources.views, false, false);
    const lRes = mergeMetricField(prev.likes, prevSources.likes, metrics.likes, inSources.likes, Boolean(prev.likesApprox), Boolean(metrics.likesApprox));
    const cRes = mergeMetricField(prev.comments, prevSources.comments, metrics.comments, inSources.comments, false, false);

    if (metrics.owner && metrics.owner !== "_unassigned" && !reel.owner) {
      reel.owner = metrics.owner;
    }
    if (metrics.caption && !reel.caption) {
      reel.caption = metrics.caption;
    }
    if (metrics.thumbUrl && !reel.thumbUrl) {
      reel.thumbUrl = metrics.thumbUrl;
    }

    const changed =
      vRes.val !== prev.views ||
      lRes.val !== prev.likes ||
      cRes.val !== prev.comments ||
      vRes.source !== prevSources.views ||
      lRes.source !== prevSources.likes ||
      cRes.source !== prevSources.comments ||
      lRes.approx !== Boolean(prev.likesApprox) ||
      Boolean(metrics.caption && reel.caption === metrics.caption) ||
      Boolean(metrics.thumbUrl && reel.thumbUrl === metrics.thumbUrl) ||
      prev.capturedAt === null;

    if (!changed) return reel;

    reel.metrics = {
      views: vRes.val,
      likes: lRes.val,
      comments: cRes.val,
      likesApprox: lRes.approx,
      sources: {
        views: vRes.source,
        likes: lRes.source,
        comments: cRes.source
      },
      capturedAt: metrics.capturedAt || Date.now()
    };

    await scheduleWrite();
    return reel;
  }

  async function listReels(username) {
    const profile = await getProfile(username);
    return Object.entries(profile.reels).map(([reelId, reel]) => ({
      reelId,
      ...reel
    }));
  }

  async function clearProfile(username) {
    const data = await loadData();
    const user = username || "_unassigned";
    if (data.profiles[user]) {
      delete data.profiles[user];
      await scheduleWrite();
    }
  }

  async function cleanEmptyProfiles() {
    const data = await loadData();
    let removed = 0;
    for (const [username, profile] of Object.entries(data.profiles)) {
      const reels = profile && profile.reels ? Object.values(profile.reels) : [];
      const hasRated = reels.some((r) => r && typeof r.score === "number");
      if (!hasRated) {
        delete data.profiles[username];
        removed += 1;
      }
    }
    if (removed > 0) {
      await scheduleWrite();
    }
    return removed;
  }

  async function moveReel(fromUsername, reelId, toUsername) {
    const targetUser = (toUsername || "").trim().replace(/^@/, "");
    if (!fromUsername || !reelId || !targetUser || fromUsername === targetUser) return false;
    const data = await loadData();
    const sourceProfile = data.profiles[fromUsername];
    if (!sourceProfile || !sourceProfile.reels || !sourceProfile.reels[reelId]) return false;

    const reel = sourceProfile.reels[reelId];
    if (!data.profiles[targetUser] || typeof data.profiles[targetUser] !== "object") {
      data.profiles[targetUser] = { reels: {} };
    }
    if (!data.profiles[targetUser].reels) {
      data.profiles[targetUser].reels = {};
    }
    data.profiles[targetUser].reels[reelId] = reel;
    delete sourceProfile.reels[reelId];
    if (Object.keys(sourceProfile.reels).length === 0) {
      delete data.profiles[fromUsername];
    }
    await scheduleWrite();
    return true;
  }

  async function getStats(username) {
    if (!username) return { total: 0, rated: 0 };
    const profile = await getProfile(username);
    const entries = Object.values(profile.reels);
    const total = entries.length;
    let rated = 0;
    for (const reel of entries) {
      if (reel && typeof reel.score === "number") {
        rated += 1;
      }
    }
    return { total, rated };
  }

  async function listProfiles() {
    const data = await loadData();
    const list = [];
    for (const [username, profile] of Object.entries(data.profiles)) {
      const reels = profile && profile.reels && typeof profile.reels === "object" ? profile.reels : {};
      const entries = Object.values(reels);
      let rated = 0;
      for (const r of entries) {
        if (r && typeof r.score === "number") rated += 1;
      }
      list.push({ username, total: entries.length, rated });
    }
    list.sort((a, b) => b.rated - a.rated || b.total - a.total || a.username.localeCompare(b.username));
    return list;
  }

  async function exportAll() {
    const data = await loadData();
    return JSON.parse(JSON.stringify(data));
  }

  async function importAll(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { ok: false, error: "Backup file must be a JSON object." };
    }
    if (!raw.profiles || typeof raw.profiles !== "object" || Array.isArray(raw.profiles)) {
      return { ok: false, error: "Backup file is missing a valid profiles map." };
    }

    const data = await loadData();
    let importedCount = 0;

    for (const [username, profile] of Object.entries(raw.profiles)) {
      if (!profile || typeof profile !== "object" || !profile.reels || typeof profile.reels !== "object") {
        continue;
      }
      for (const [reelId, incoming] of Object.entries(profile.reels)) {
        if (!incoming || typeof incoming !== "object") continue;

        const existing = data.profiles[username]?.reels?.[reelId];
        if (!existing) {
          const created = ensureReel(data, username, reelId, typeof incoming.url === "string" ? incoming.url : "");
          created.score = typeof incoming.score === "number" ? incoming.score : null;
          created.tags = Array.isArray(incoming.tags) ? incoming.tags.filter((t) => typeof t === "string") : [];
          created.note = typeof incoming.note === "string" ? incoming.note : "";
          created.createdAt = typeof incoming.createdAt === "number" ? incoming.createdAt : Date.now();
          created.updatedAt = typeof incoming.updatedAt === "number" ? incoming.updatedAt : created.createdAt;
          if (incoming.metrics && typeof incoming.metrics === "object") {
            created.metrics = {
              views: typeof incoming.metrics.views === "number" ? incoming.metrics.views : null,
              likes: typeof incoming.metrics.likes === "number" ? incoming.metrics.likes : null,
              comments: typeof incoming.metrics.comments === "number" ? incoming.metrics.comments : null,
              capturedAt: typeof incoming.metrics.capturedAt === "number" ? incoming.metrics.capturedAt : null
            };
          }
          importedCount += 1;
        } else {
          const inUpdated = typeof incoming.updatedAt === "number" ? incoming.updatedAt : 0;
          const exUpdated = typeof existing.updatedAt === "number" ? existing.updatedAt : 0;
          if (inUpdated > exUpdated) {
            existing.score = typeof incoming.score === "number" ? incoming.score : null;
            existing.tags = Array.isArray(incoming.tags) ? incoming.tags.filter((t) => typeof t === "string") : [];
            existing.note = typeof incoming.note === "string" ? incoming.note : "";
            if (typeof incoming.url === "string" && incoming.url) existing.url = incoming.url;
            existing.updatedAt = inUpdated;
            importedCount += 1;
          }

          if (incoming.metrics && typeof incoming.metrics === "object") {
            const prevM = existing.metrics || {};
            const inM = incoming.metrics;
            const inCap = typeof inM.capturedAt === "number" ? inM.capturedAt : 0;
            const exCap = typeof prevM.capturedAt === "number" ? prevM.capturedAt : 0;
            const preferIncoming = inCap > exCap;

            existing.metrics = {
              views: preferIncoming ? (inM.views ?? prevM.views ?? null) : (prevM.views ?? inM.views ?? null),
              likes: preferIncoming ? (inM.likes ?? prevM.likes ?? null) : (prevM.likes ?? inM.likes ?? null),
              comments: preferIncoming ? (inM.comments ?? prevM.comments ?? null) : (prevM.comments ?? inM.comments ?? null),
              capturedAt: Math.max(inCap, exCap) || null
            };
          }
        }
      }
    }

    await scheduleWrite();
    return { ok: true, importedCount };
  }

  window.BlindReelStorage = {
    getProfile,
    getReel,
    saveRating,
    saveMetrics,
    listReels,
    clearProfile,
    cleanEmptyProfiles,
    moveReel,
    getStats,
    listProfiles,
    exportAll,
    importAll
  };
})();
