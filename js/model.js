/* State, persistence and every KPI calculation. No DOM access here. */
(function () {
  'use strict';

  const SEED = window.OPEX_SEED;
  const STORAGE_KEY = 'kenitra-opex/v1';

  // Status bands, as a share of target. The workbook's own formulas disagree
  // between sheets (some use 80 %, some 100 %), so they live in one place.
  const THRESHOLDS = { on: 1.0, risk: 0.5 };
  // 5S: a zone within this many points under target is "at risk".
  const FIVE_S_RISK_BAND = 10;

  const DEPTS = [
    { id: 'CI', name: 'CI' },
    { id: 'Engineering', name: 'Engineering' },
    { id: 'Operation-Assembly K1', name: 'Assembly K1' },
    { id: 'Operation-Assembly K2', name: 'Assembly K2' },
    { id: 'Operation-Cutting & LP', name: 'Cutting & LP' },
    { id: 'Logistics', name: 'Logistics' },
    { id: 'Maintenance', name: 'Maintenance' },
    { id: 'Quality', name: 'Quality' },
    { id: 'EHS', name: 'EHS' },
    { id: 'IT', name: 'IT' }
  ];

  // Same order as the workbook's Executive dashboard.
  const KPIS = [
    { key: 'leanHrs', name: 'Lean training hours', short: 'Lean hours', unit: 'h', sheet: 'training', group: 'Capability' },
    { key: 'sixSigmaProj', name: 'Six Sigma projects completed', short: '6σ projects', sheet: 'sixsigma', group: 'Capability' },
    { key: 'sixSigmaStaff', name: 'Six Sigma certified staff', short: '6σ staff', sheet: 'sixsigma', group: 'Capability' },
    { key: 'sugSub', name: 'Suggestions submitted', short: 'Sugg. submitted', sheet: 'suggestions', group: 'Suggestions' },
    { key: 'sugAppr', name: 'Suggestions approved', short: 'Sugg. approved', sheet: 'suggestions', group: 'Suggestions' },
    { key: 'sugImpl', name: 'Suggestions implemented', short: 'Sugg. implemented', sheet: 'suggestions', group: 'Suggestions' },
    { key: 'vsmKaizen', name: 'VSM and Kaizen events', short: 'VSM / Kaizen', sheet: 'vsm', group: 'Events and walks' },
    { key: 'lipt', name: 'LIPT completed', short: 'LIPT', sheet: 'lipt', group: 'Events and walks' },
    { key: 'wasteWalk', name: 'Waste walks completed', short: 'Waste walks', sheet: 'wastewalk', group: 'Events and walks' },
    { key: 'wasteOpp', name: 'Waste walk opportunities', short: 'Walk opps', sheet: 'wastewalk', group: 'Events and walks' },
    { key: 'bpPub', name: 'Best practices published', short: 'BP published', sheet: 'bp', group: 'Best practices' },
    { key: 'bpSub', name: 'Best practices submitted', short: 'BP submitted', sheet: 'bp', group: 'Best practices' },
    { key: 'bpImpl', name: 'Best practices implemented', short: 'BP implemented', sheet: 'bp', group: 'Best practices' }
  ];

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const STREAMS = ['CI SAVINGS', 'IDEA', 'PSAVES', 'Projects Savings'];
  const STREAM_NAMES = { 'CI SAVINGS': 'CI savings', 'IDEA': 'IDEA', 'PSAVES': 'PSAVES', 'Projects Savings': 'Projects savings' };

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const n = (v) => (v === null || v === undefined || v === '' || isNaN(+v) ? 0 : +v);

  function fresh() {
    const s = clone(SEED);
    s.editedAt = null;
    return s;
  }

  function isValid(s) {
    return s && s.kpis && s.savings && s.fiveS && Array.isArray(s.bpRegister) &&
      KPIS.every((k) => s.kpis[k.key]) && STREAMS.every((x) => s.savings[x]);
  }

  function load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (isValid(s)) return s;
      }
    } catch (e) { /* storage blocked or corrupt: fall back to the workbook */ }
    return fresh();
  }

  let state = load();

  function persist() {
    state.editedAt = new Date().toISOString();
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  function reset() {
    try { window.localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    state = fresh();
  }

  function replace(next) {
    if (!isValid(next)) return false;
    state = next;
    persist();
    return true;
  }

  /* ---------- KPI maths ---------- */

  // Department figures in the departments' own targets. For the plant, actuals
  // add up; the target is the typed plant target if one exists, else the sum.
  function pair(dept, key) {
    if (dept === 'plant') {
      let a = 0, t = 0;
      DEPTS.forEach((d) => {
        const p = state.kpis[key][d.id] || [0, 0];
        a += n(p[0]); t += n(p[1]);
      });
      const typed = state.plantTargets ? state.plantTargets[key] : undefined;
      const hasTyped = typed !== undefined && typed !== null && typed !== '';
      return { a, t: hasTyped ? n(typed) : t, deptSum: t, typed: hasTyped };
    }
    const p = state.kpis[key][dept] || [0, 0];
    return { a: n(p[0]), t: n(p[1]) };
  }

  function ratio(a, t) { return t > 0 ? a / t : null; }

  function status(a, t) {
    if (!(t > 0)) return a > 0 ? 'extra' : 'none';
    const r = a / t;
    if (r >= THRESHOLDS.on) return 'on';
    if (r >= THRESHOLDS.risk) return 'risk';
    return 'off';
  }

  function deptRows(key) {
    return DEPTS.map((d) => {
      const p = pair(d.id, key);
      return { id: d.id, name: d.name, a: p.a, t: p.t, r: ratio(p.a, p.t), st: status(p.a, p.t) };
    });
  }

  /* ---------- Savings ---------- */

  const reported = (v) => v !== null && v !== undefined && v !== '';

  // Like-for-like YTD: forecast counts only for months that have an actual,
  // exactly as the workbook's SUMPRODUCT((actual<>"")*forecast).
  function savings(stream) {
    const s = state.savings[stream];
    let ytdF = 0, ytdA = 0, months = 0, full = 0, last = -1;
    s.forecast.forEach((f, i) => {
      full += n(f);
      if (reported(s.actual[i])) {
        ytdF += n(f); ytdA += n(s.actual[i]); months += 1; last = i;
      }
    });
    const variance = ytdA - ytdF;
    return {
      stream, name: STREAM_NAMES[stream], forecast: s.forecast, actual: s.actual,
      ytdF, ytdA, variance, variancePct: ytdF > 0 ? variance / ytdF : null,
      achievement: ytdF > 0 ? ytdA / ytdF : null, full, months, last,
      st: status(ytdA, ytdF)
    };
  }

  /* ---------- 5S ---------- */

  function fiveSStatus(score, target) {
    if (!reported(score)) return 'none';
    if (score >= target) return 'on';
    if (score >= target - FIVE_S_RISK_BAND) return 'risk';
    return 'off';
  }

  function fiveS() {
    const f = state.fiveS;
    const weeks = f.weeks.map((w, i) => {
      const scored = f.zones.filter((z) => reported(z.scores[i]));
      const vals = scored.map((z) => n(z.scores[i]));
      const avg = vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null;
      return { week: w, i, count: vals.length, avg, plant: f.plantScore[i] };
    });
    // Summarise the latest week every zone has been audited; a week still
    // being entered shows in the table but does not move the summary yet.
    let latest = -1, partial = null;
    weeks.forEach((w) => { if (w.count === f.zones.length) latest = w.i; });
    if (latest < 0) weeks.forEach((w) => { if (w.count > 0) latest = w.i; });
    weeks.forEach((w) => { if (w.i > latest && w.count > 0) partial = w; });
    const zones = f.zones.map((z, idx) => ({ ...z, idx }));
    let summary = null;
    if (latest >= 0) {
      const scored = zones.filter((z) => reported(z.scores[latest]));
      const avg = weeks[latest].avg;
      const sorted = [...scored].sort((x, y) => n(x.scores[latest]) - n(y.scores[latest]));
      summary = {
        week: f.weeks[latest], i: latest, avg,
        plant: f.plantScore[latest],
        zonesScored: scored.length,
        atTarget: scored.filter((z) => n(z.scores[latest]) >= f.target).length,
        weak: scored.filter((z) => n(z.scores[latest]) < avg),
        lowest: sorted[0], highest: sorted[sorted.length - 1]
      };
    }
    return { target: f.target, weeks, zones, latest, partial, summary };
  }

  /* ---------- Best practices ---------- */

  // The workbook's plant "%" for best practices is the mean of department
  // achievements (each capped at 100 %), not plant actual / plant target.
  function meanDeptAchievement(key) {
    const rows = deptRows(key).filter((r) => r.t > 0);
    if (!rows.length) return null;
    return rows.reduce((s, r) => s + Math.min(r.r, 1), 0) / rows.length;
  }

  window.Opex = window.Opex || {};
  window.Opex.model = {
    get state() { return state; },
    DEPTS, KPIS, MONTHS, STREAMS, STREAM_NAMES, THRESHOLDS,
    deptName: (id) => (DEPTS.find((d) => d.id === id) || { name: id }).name,
    kpi: (key) => KPIS.find((k) => k.key === key),
    pair, ratio, status, deptRows, savings, reported,
    fiveS, fiveSStatus, meanDeptAchievement,
    persist, reset, replace, fresh, isValid
  };
})();
