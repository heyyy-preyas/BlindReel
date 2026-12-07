(() => {
  "use strict";

  function median(values) {
    if (!Array.isArray(values) || values.length === 0) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) return sorted[mid];
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function averageRanksDesc(values) {
    const indexed = values.map((v, idx) => ({ v, idx }));
    indexed.sort((a, b) => b.v - a.v);

    const ranks = new Array(values.length);
    let i = 0;
    while (i < indexed.length) {
      let j = i + 1;
      while (j < indexed.length && indexed[j].v === indexed[i].v) {
        j += 1;
      }
      const avgRank = (i + 1 + j) / 2;
      for (let k = i; k < j; k += 1) {
        ranks[indexed[k].idx] = avgRank;
      }
      i = j;
    }
    return ranks;
  }

  // Normalized 0..1 ascending ranks (0 = lowest, 1 = highest, ties averaged)
  function normalizedRanks01(values) {
    const n = values.length;
    if (n === 0) return [];
    if (n === 1) return [0.5];

    const indexed = values.map((v, idx) => ({ v, idx }));
    indexed.sort((a, b) => a.v - b.v);

    const out = new Array(n);
    let i = 0;
    while (i < n) {
      let j = i + 1;
      while (j < n && indexed[j].v === indexed[i].v) {
        j += 1;
      }
      const avgZeroBased = (i + (j - 1)) / 2;
      const norm = avgZeroBased / (n - 1);
      for (let k = i; k < j; k += 1) {
        out[indexed[k].idx] = norm;
      }
      i = j;
    }
    return out;
  }

  function spearmanPercent(scores, metrics) {
    const n = scores.length;
    if (n < 2) return 50;
    const rx = averageRanksDesc(scores);
    const ry = averageRanksDesc(metrics);

    const meanX = rx.reduce((a, b) => a + b, 0) / n;
    const meanY = ry.reduce((a, b) => a + b, 0) / n;

    let num = 0;
    let denX = 0;
    let denY = 0;
    for (let i = 0; i < n; i += 1) {
      const dx = rx[i] - meanX;
      const dy = ry[i] - meanY;
      num += dx * dy;
      denX += dx * dx;
      denY += dy * dy;
    }

    const den = Math.sqrt(denX * denY);
    if (den === 0) return 50;
    const rho = Math.max(-1, Math.min(1, num / den));
    return Math.round(((rho + 1) / 2) * 100);
  }

  function agreementLabel(pct) {
    if (pct >= 70) return "Strong match";
    if (pct >= 40) return "Mixed";
    return "Your scores diverge from the numbers";
  }

  function choosePrimaryMetric(ratedReels) {
    const viewsCount = ratedReels.filter((r) => typeof r.metrics?.views === "number").length;
    const likesCount = ratedReels.filter((r) => typeof r.metrics?.likes === "number").length;

    if (viewsCount >= 3 && viewsCount >= likesCount) return "views";
    if (likesCount >= 3) return "likes";
    if (viewsCount >= 3) return "views";
    return null;
  }

  function classifyMatchByGap(gap) {
    if (typeof gap !== "number" || Math.abs(gap) < 0.35) {
      return { key: "inline", label: "In line" };
    }
    if (gap >= 0.35) {
      return { key: "beat", label: "Beat your score" };
    }
    return { key: "below", label: "Below your score" };
  }

  function computeHitRate(eligible, metricKey, medianVal) {
    const highPicks = eligible.filter((r) => r.score >= 4);
    const lowPicks = eligible.filter((r) => r.score <= 2);

    const highHits = highPicks.filter((r) => r.metrics[metricKey] >= medianVal).length;
    const lowHits = lowPicks.filter((r) => r.metrics[metricKey] < medianVal).length;

    return {
      highCount: highPicks.length,
      highHitPct: highPicks.length > 0 ? Math.round((highHits / highPicks.length) * 100) : null,
      lowCount: lowPicks.length,
      lowHitPct: lowPicks.length > 0 ? Math.round((lowHits / lowPicks.length) * 100) : null
    };
  }

  function computeTagPerformance(eligible, metricKey, overallMedian) {
    if (!overallMedian || overallMedian <= 0) return [];
    const byTag = new Map();
    for (const r of eligible) {
      for (const tag of r.tags || []) {
        if (!byTag.has(tag)) byTag.set(tag, []);
        byTag.get(tag).push(r.metrics[metricKey]);
      }
    }

    const results = [];
    for (const [tag, values] of byTag.entries()) {
      if (values.length < 2) continue;
      const tagMedian = median(values);
      results.push({
        tag,
        count: values.length,
        median: tagMedian,
        ratio: Number((tagMedian / overallMedian).toFixed(1))
      });
    }
    results.sort((a, b) => b.ratio - a.ratio || b.count - a.count);
    return results;
  }

  function computeScoreTierPerformance(eligible, metricKey) {
    const high = eligible.filter((r) => r.score >= 4).map((r) => r.metrics[metricKey]);
    const mid = eligible.filter((r) => r.score === 3).map((r) => r.metrics[metricKey]);
    const low = eligible.filter((r) => r.score <= 2).map((r) => r.metrics[metricKey]);

    return [
      { label: "Rated 4–5", count: high.length, median: median(high) },
      { label: "Rated 3", count: mid.length, median: median(mid) },
      { label: "Rated 1–2", count: low.length, median: median(low) }
    ];
  }

  function buildVerdictSentence(pct, hitRate, metricKey, sampleSize) {
    const lowNote = sampleSize < 8 ? ` (low sample, n=${sampleSize} < 8)` : "";
    const highText = hitRate.highHitPct !== null
      ? `${hitRate.highHitPct}% of your 4–5 picks beat the median ${metricKey}`
      : "no 4–5 picks yet";

    if (pct >= 70) {
      return `Your blind scores align closely with ${metricKey} — ${highText}${lowNote}.`;
    }
    if (pct >= 40) {
      return `Mixed alignment with ${metricKey} — ${highText}${lowNote}.`;
    }
    return `Your blind scores diverge from ${metricKey} — ${highText}${lowNote}.`;
  }

  function analyzeProfile(ratedReels) {
    const list = Array.isArray(ratedReels) ? ratedReels : [];
    const coverage = {
      views: list.filter((r) => typeof r.metrics?.views === "number").length,
      likes: list.filter((r) => typeof r.metrics?.likes === "number").length,
      total: list.length
    };

    const metricKey = choosePrimaryMetric(list);
    if (!metricKey) {
      return { ready: false, metricKey: null, coverage };
    }

    const eligible = list.filter((r) => typeof r.metrics?.[metricKey] === "number");
    const byMetric = [...eligible].sort((a, b) => b.metrics[metricKey] - a.metrics[metricKey]);
    const perfRankMap = new Map();
    byMetric.forEach((r, idx) => perfRankMap.set(r.reelId, idx + 1));

    const scoreRanks01 = normalizedRanks01(eligible.map((r) => r.score));
    const perfRanks01 = normalizedRanks01(eligible.map((r) => r.metrics[metricKey]));
    const matchMap = new Map();

    eligible.forEach((r, idx) => {
      const gap = perfRanks01[idx] - scoreRanks01[idx];
      const info = classifyMatchByGap(gap);
      matchMap.set(r.reelId, {
        ...info,
        gap,
        perfRank: perfRankMap.get(r.reelId)
      });
    });

    const medianMetric = median(eligible.map((r) => r.metrics[metricKey]));
    const byScore = [...eligible].sort((a, b) => b.score - a.score || (b.updatedAt || 0) - (a.updatedAt || 0));
    const top3ScoreIds = new Set(byScore.slice(0, 3).map((r) => r.reelId));
    const top3MetricIds = byMetric.slice(0, 3).map((r) => r.reelId);
    const top3Overlap = top3MetricIds.filter((id) => top3ScoreIds.has(id)).length;

    const rankAgreement = spearmanPercent(
      eligible.map((r) => r.score),
      eligible.map((r) => r.metrics[metricKey])
    );

    const hitRate = computeHitRate(eligible, metricKey, medianMetric);
    const tagPerformance = computeTagPerformance(eligible, metricKey, medianMetric);
    const tierPerformance = computeScoreTierPerformance(eligible, metricKey);

    const beatYourScore = eligible
      .filter((r) => matchMap.get(r.reelId)?.key === "beat")
      .sort((a, b) => matchMap.get(b.reelId).gap - matchMap.get(a.reelId).gap)
      .slice(0, 3);

    const belowYourScore = eligible
      .filter((r) => matchMap.get(r.reelId)?.key === "below")
      .sort((a, b) => matchMap.get(a.reelId).gap - matchMap.get(b.reelId).gap)
      .slice(0, 3);

    return {
      ready: true,
      sampleSize: eligible.length,
      metricKey,
      medianMetric,
      perfRankMap,
      matchMap,
      top3Overlap,
      rankAgreement,
      agreementLabel: agreementLabel(rankAgreement),
      hitRate,
      tagPerformance,
      tierPerformance,
      beatYourScore,
      belowYourScore,
      verdictSentence: buildVerdictSentence(rankAgreement, hitRate, metricKey, eligible.length),
      coverage
    };
  }

  window.BlindReelAnalysis = {
    median,
    choosePrimaryMetric,
    spearmanPercent,
    agreementLabel,
    normalizedRanks01,
    classifyMatchByGap,
    computeHitRate,
    computeTagPerformance,
    computeScoreTierPerformance,
    analyzeProfile
  };
})();
