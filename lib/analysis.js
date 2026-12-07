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
    return "Your taste differs from the algorithm";
  }

  function choosePrimaryMetric(ratedReels) {
    const viewsCount = ratedReels.filter((r) => typeof r.metrics?.views === "number").length;
    const likesCount = ratedReels.filter((r) => typeof r.metrics?.likes === "number").length;

    if (viewsCount >= 3 && viewsCount >= likesCount) return "views";
    if (likesCount >= 3) return "likes";
    if (viewsCount >= 3) return "views";
    return null;
  }

  function classifyMatch(score, metricVal, medianVal) {
    if (typeof score !== "number" || typeof metricVal !== "number" || typeof medianVal !== "number") {
      return "match";
    }
    const highPerf = metricVal >= medianVal;
    if (score >= 4 && !highPerf) return "underrated";
    if (score <= 2 && highPerf) return "overrated";
    return "match";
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
      : `no 4–5 picks yet`;

    if (pct >= 70) {
      return `Your blind ratings track ${metricKey} closely — ${highText}${lowNote}.`;
    }
    if (pct >= 40) {
      return `Mixed alignment with ${metricKey} — ${highText}${lowNote}.`;
    }
    return `Your taste diverges from ${metricKey} — ${highText}${lowNote}.`;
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

    const half = Math.ceil(eligible.length / 2);
    const hiddenGems = eligible
      .filter((r) => r.score >= 4 && perfRankMap.get(r.reelId) > half)
      .sort((a, b) => b.score - a.score || a.metrics[metricKey] - b.metrics[metricKey])
      .slice(0, 3);

    const numbersOverQuality = eligible
      .filter((r) => r.score <= 2 && perfRankMap.get(r.reelId) <= half)
      .sort((a, b) => b.metrics[metricKey] - a.metrics[metricKey] || a.score - b.score)
      .slice(0, 3);

    return {
      ready: true,
      sampleSize: eligible.length,
      metricKey,
      medianMetric,
      perfRankMap,
      top3Overlap,
      rankAgreement,
      agreementLabel: agreementLabel(rankAgreement),
      hitRate,
      tagPerformance,
      tierPerformance,
      hiddenGems,
      numbersOverQuality,
      verdictSentence: buildVerdictSentence(rankAgreement, hitRate, metricKey, eligible.length),
      coverage
    };
  }

  window.BlindReelAnalysis = {
    median,
    choosePrimaryMetric,
    spearmanPercent,
    agreementLabel,
    classifyMatch,
    computeHitRate,
    computeTagPerformance,
    computeScoreTierPerformance,
    analyzeProfile
  };
})();
