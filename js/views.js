/* One function per sheet. Each returns { html, mount(root), onResize() }. */
(function () {
  'use strict';

  const M = window.Opex.model;
  const U = window.Opex.ui;
  const { esc, num, money, signed, pct, tag, wire, facts, section, at } = U;

  /* ---------- shared tables ---------- */

  function kpiCell(p, unit) {
    return '<td class="num">' + at(p.a, p.t, unit) + '</td>';
  }

  // One metric per row: wide wire. Optionally ranked best to worst.
  function singleTable(key, opts) {
    const o = opts || {};
    const k = M.kpi(key);
    let rows = M.deptRows(key);
    if (o.onlyActive) rows = rows.filter((r) => r.t > 0 || r.a > 0);
    if (o.ranked) {
      rows = [...rows].sort((x, y) => (y.r === null ? -1 : y.r) - (x.r === null ? -1 : x.r) || y.a - x.a);
    }
    const plant = M.pair('plant', key);
    const body = rows.map((r, i) =>
      '<tr>' + (o.ranked ? '<td class="rank">' + (i + 1) + '</td>' : '') +
      '<th scope="row">' + esc(r.name) + '</th>' +
      '<td class="num">' + at(r.a, r.t, k.unit) + '</td>' +
      '<td class="wire-cell">' + wire(r.a, r.t) + '</td>' +
      '<td class="num">' + pct(r.r) + '</td>' +
      '<td>' + tag(r.st) + '</td></tr>').join('');
    const foot = '<tr>' + (o.ranked ? '<td></td>' : '') + '<th scope="row">Plant</th>' +
      '<td class="num">' + at(plant.a, plant.t, k.unit) + '</td>' +
      '<td class="wire-cell">' + wire(plant.a, plant.t) + '</td>' +
      '<td class="num">' + pct(M.ratio(plant.a, plant.t)) + '</td>' +
      '<td>' + tag(M.status(plant.a, plant.t)) + '</td></tr>';
    return '<div class="table-wrap"><table class="grid single"><thead><tr>' +
      (o.ranked ? '<th scope="col" class="rank">Rank</th>' : '') +
      '<th scope="col">Department</th><th scope="col" class="num">Actual / target</th>' +
      '<th scope="col" class="wire-cell"><span class="wire-key">Progress to target</span></th>' +
      '<th scope="col" class="num">Achieved</th><th scope="col">Status</th></tr></thead>' +
      '<tbody>' + body + '</tbody><tfoot>' + foot + '</tfoot></table></div>';
  }

  // Several metrics per row: numbers with a short wire under each.
  function multiTable(metrics, statusKey, opts) {
    const o = opts || {};
    let depts = M.DEPTS;
    if (o.onlyActive) {
      depts = depts.filter((d) => metrics.some((m) => { const p = M.pair(d.id, m.key); return p.t > 0 || p.a > 0; }));
    }
    const head = '<tr><th scope="col">Department</th>' +
      metrics.map((m) => '<th scope="col" class="num">' + esc(m.label) + '</th>').join('') +
      '<th scope="col">Status' + (statusKey ? '<span class="th-note">by ' + esc(metrics.find((m) => m.key === statusKey).label.toLowerCase()) + '</span>' : '') + '</th></tr>';
    const cell = (p, unit) => '<td class="num stack">' + at(p.a, p.t, unit) + wire(p.a, p.t, { mini: true }) +
      '<span class="stack-pct">' + pct(M.ratio(p.a, p.t)) + '</span></td>';
    const row = (label, id) => {
      const ps = metrics.map((m) => M.pair(id, m.key));
      const sp = M.pair(id, statusKey);
      return '<tr><th scope="row">' + esc(label) + '</th>' + ps.map((p, i) => cell(p, metrics[i].unit)).join('') +
        '<td>' + tag(M.status(sp.a, sp.t)) + '</td></tr>';
    };
    return '<div class="table-wrap"><table class="grid multi"><thead>' + head + '</thead><tbody>' +
      depts.map((d) => row(d.name, d.id)).join('') + '</tbody><tfoot>' + row('Plant', 'plant') + '</tfoot></table></div>';
  }

  function countBy(rows, st) { return rows.filter((r) => r.st === st).length; }

  // Stat card for an actual-of-target figure, coloured by its status.
  function ofTarget(label, a, t, unit, note) {
    return {
      label, value: num(a) + '<span class="fact-of"> / ' + num(t) + (unit ? ' ' + esc(unit) : '') + '</span>',
      st: M.status(a, t), badge: pct(M.ratio(a, t)), note: note || ''
    };
  }
  const shareSt = (n, of) => (of > 0 && n >= of ? 'on' : n > 0 ? 'risk' : 'off');

  /* ---------- Scorecard, with edit mode for each department ---------- */

  const val = (inp) => (inp.value === '' || isNaN(+inp.value) ? 0 : +inp.value);

  function scorecard(params) {
    const dept = params.dept && M.DEPTS.some((d) => d.id === params.dept) ? params.dept : 'plant';
    const isPlant = dept === 'plant';
    const editing = params.edit === '1';
    const base = isPlant ? '#/scorecard' : '#/scorecard?dept=' + encodeURIComponent(dept);
    const rows = [];

    if (isPlant) {
      const s = M.savings('CI SAVINGS');
      rows.push({ key: 'ciSavings', group: 'Savings', name: 'CI documented savings (OIP)', sheet: 'savings', a: s.ytdA, t: s.ytdF, st: s.st,
        numbers: '<span class="at"><b>' + money(s.ytdA) + '</b><span class="at-of"> / ' + money(s.ytdF) + '</span></span>',
        note: editing ? 'Monthly savings are edited on Data entry' : 'YTD actual against forecast for the ' + s.months + ' months reported' });
    }
    M.KPIS.forEach((k) => {
      const p = M.pair(dept, k.key);
      rows.push({ key: k.key, unit: k.unit, group: k.group, name: k.name, sheet: k.sheet, a: p.a, t: p.t, st: M.status(p.a, p.t),
        typed: p.typed, deptSum: p.deptSum,
        numbers: at(p.a, p.t, k.unit),
        note: isPlant && editing ? 'Leave the target empty to use the department total, ' + num(p.deptSum)
          : (isPlant && p.typed ? 'Plant target set separately; departments add up to ' + num(p.deptSum) : '') });
    });
    if (isPlant && M.state.effectiveness) {
      const [a, t] = M.state.effectiveness;
      rows.push({ key: 'eff', unit: '%', group: 'Other', name: 'Effectiveness', sheet: 'update', a, t, st: M.status(a, t),
        numbers: '<span class="at"><b>' + num(a, 1) + '%</b><span class="at-of"> / ' + num(t, 0) + '%</span></span>',
        note: 'Typed in the workbook, not calculated' });
    }

    // In edit mode the numbers become fields; the wire previews as you type.
    const input = (r, i, value, extra) =>
      '<input type="number" min="0" step="any" inputmode="decimal" class="kpi-in" data-i="' + i + '" value="' + esc(value) + '"' +
      (extra || '') + ' aria-label="' + (i === 0 ? 'Actual' : 'Target') + ', ' + esc(r.name) + '">';
    const editNumbers = (r) => {
      if (r.key === 'ciSavings') return r.numbers;
      const unit = '<span class="kpi-unit">' + esc(r.unit || '') + '</span>';
      if (r.key === 'eff') return input(r, 0, r.a) + '<span class="at-of">/</span>' + input(r, 1, r.t) + unit;
      if (isPlant) {
        return '<b class="kpi-sum" data-a="' + r.a + '">' + num(r.a) + '</b><span class="at-of">/</span>' +
          input(r, 1, r.typed ? r.t : '', ' placeholder="' + esc(r.deptSum) + '"') + unit;
      }
      return input(r, 0, r.a) + '<span class="at-of">/</span>' + input(r, 1, r.t) + unit;
    };

    const scored = rows.filter((r) => r.t > 0);
    const on = countBy(scored, 'on'), risk = countBy(scored, 'risk'), off = countBy(scored, 'off');
    const groups = [];
    rows.forEach((r) => { if (!groups.includes(r.group)) groups.push(r.group); });

    const list = groups.map((g) => {
      const items = rows.filter((r) => r.group === g).map((r) =>
        '<li class="kpi' + (editing && r.key !== 'ciSavings' ? ' is-edit' : '') + '" data-key="' + r.key + '" data-st="' + r.st + '">' +
        '<a class="kpi-name" href="#/' + r.sheet + '">' + esc(r.name) + '</a>' +
        '<span class="kpi-wire">' + wire(r.a, r.t) + '</span>' +
        '<span class="kpi-num">' + (editing ? editNumbers(r) : r.numbers) + '</span>' +
        '<span class="kpi-pct">' + (r.t > 0 ? pct(r.a / r.t) : '–') + '</span>' +
        '<span class="kpi-st">' + tag(r.st) + '</span>' +
        (r.note ? '<span class="kpi-note">' + (editing && r.key === 'ciSavings' ? '<a href="#/update">' + esc(r.note) + '</a>' : esc(r.note)) + '</span>' : '') +
        '</li>').join('');
      return '<li class="kpi-group"><h3>' + esc(g) + '</h3><ul>' + items + '</ul></li>';
    }).join('');

    const who = isPlant ? 'plant targets' : M.deptName(dept) + ' figures';

    const head =
      '<div class="lead-row">' +
        '<p class="verdict">' + on + ' of ' + scored.length + ' indicators on target' +
        '<span class="verdict-rest">' + risk + ' at risk, ' + off + ' off target</span></p>' +
        '<div class="lead-tools">' +
          '<span class="legend-chips">' + tag('on', 'On target, 100% or more') + tag('risk', 'At risk, 50–99%') + tag('off', 'Off target, under 50%') + '</span>' +
          (editing ? '' : '<a class="btn primary" href="' + base + (isPlant ? '?' : '&') + 'edit=1" id="editBtn">' + (isPlant ? 'Edit plant targets' : 'Edit ' + esc(M.deptName(dept)) + ' figures') + '</a>') +
        '</div>' +
      '</div>';


    const html = editing
      ? head + '<form id="editForm" class="edit-form" novalidate>' +
          '<p class="edit-intro">Editing ' + esc(who) + '. ' + (isPlant ? 'Plant actuals are the sum of departments.' : 'Actual first, then target.') + ' The bars update as you type; nothing is saved until you press Save.</p>' +
          '<ol class="kpis">' + list + '</ol>' +
          '<div class="edit-bar"><span class="edit-bar-text">Editing ' + esc(who) + '</span>' +
          '<a class="btn" href="' + base + '">Cancel</a><button type="submit" class="btn primary">Save ' + esc(who) + '</button></div>' +
        '</form>'
      : head + '<ol class="kpis">' + list + '</ol>';

    return {
      html,
      mount(root) {
        if (!editing) return;

        const form = root.querySelector('#editForm');
        const readRow = (li) => {
          const ins = li.querySelectorAll('.kpi-in');
          const sum = li.querySelector('.kpi-sum');
          const tIn = li.querySelector('.kpi-in[data-i="1"]');
          const aIn = li.querySelector('.kpi-in[data-i="0"]');
          const a = sum ? +sum.dataset.a : (aIn ? val(aIn) : 0);
          const t = tIn ? (tIn.value === '' && tIn.placeholder !== '' ? +tIn.placeholder : val(tIn)) : 0;
          return { a, t, ins };
        };
        form.addEventListener('input', (e) => {
          const li = e.target.closest('.kpi');
          if (!li) return;
          const { a, t } = readRow(li);
          const st = M.status(a, t);
          li.querySelector('.kpi-wire').innerHTML = wire(a, t);
          li.querySelector('.kpi-pct').textContent = t > 0 ? pct(a / t) : '–';
          li.querySelector('.kpi-st').innerHTML = tag(st);
          li.dataset.st = st;
          li.classList.add('changed');
        });
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          form.querySelectorAll('.kpi.is-edit').forEach((li) => {
            const key = li.dataset.key;
            const tIn = li.querySelector('.kpi-in[data-i="1"]');
            const aIn = li.querySelector('.kpi-in[data-i="0"]');
            if (key === 'eff') {
              M.state.effectiveness = [val(aIn), val(tIn)];
            } else if (isPlant) {
              M.state.plantTargets = M.state.plantTargets || {};
              if (tIn.value === '') delete M.state.plantTargets[key];
              else M.state.plantTargets[key] = val(tIn);
            } else {
              M.state.kpis[key][dept] = [val(aIn), val(tIn)];
            }
          });
          const saved = M.persist();
          U.toast(saved ? 'Saved ' + who : 'Saved for this visit only. This browser is blocking storage.');
          location.hash = base;
        });
        const first = form.querySelector('.kpi-in');
        if (first) first.focus({ preventScroll: true });
      }
    };
  }

  /* ---------- Departments matrix ---------- */

  function matrix() {
    const head = '<tr><th scope="col">Department</th>' + M.KPIS.map((k) =>
      '<th scope="col" class="num"><abbr title="' + esc(k.name) + '">' + esc(k.short) + '</abbr></th>').join('') + '<th scope="col"><span class="vh">Edit</span></th></tr>';
    const cell = (p) => {
      const st = M.status(p.a, p.t);
      return '<td class="num m-' + st + '" title="' + esc(U.STATUS_LABEL[st] + (p.t > 0 ? ', ' + pct(p.a / p.t) : '')) + '">' +
        U.glyph(st) + '<b>' + num(p.a) + '</b><span class="at-of">/' + num(p.t) + '</span></td>';
    };
    const edit = (href, label) => '<td class="row-edit"><a href="' + href + '" aria-label="' + esc(label) + '">Edit</a></td>';
    const body = M.DEPTS.map((d) => '<tr><th scope="row"><a href="#/scorecard?dept=' + encodeURIComponent(d.id) + '">' + esc(d.name) + '</a></th>' +
      M.KPIS.map((k) => cell(M.pair(d.id, k.key))).join('') +
      edit('#/scorecard?dept=' + encodeURIComponent(d.id) + '&edit=1', 'Edit ' + d.name + ' figures') + '</tr>').join('');
    const foot = '<tr><th scope="row"><a href="#/scorecard">Plant</a></th>' + M.KPIS.map((k) => cell(M.pair('plant', k.key))).join('') +
      edit('#/scorecard?edit=1', 'Edit plant targets') + '</tr>';

    const html = '<p class="lede">Actual over target for every department, as in the workbook\'s data collection sheet. ' +
      'Open a department to see its scorecard, or use Edit to change its figures.</p>' +
      '<div class="table-wrap"><table class="grid matrix"><thead>' + head + '</thead><tbody>' + body + '</tbody><tfoot>' + foot + '</tfoot></table></div>' +
      '<p class="key">' + ['on', 'risk', 'off', 'none'].map((s) => tag(s)).join('') + '</p>';
    return { html };
  }

  /* ---------- Savings ---------- */

  let savingsStream = 'CI SAVINGS';

  function niceStep(max, ticks) {
    const raw = max / ticks;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  }

  function savingsChart(s, width) {
    const W = Math.max(300, width), H = 250;
    const m = { l: 52, r: 8, t: 14, b: 28 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const vals = s.forecast.concat(s.actual.filter((v) => M.reported(v))).map(Number);
    const step = niceStep(Math.max(1, ...vals), 4);
    const top = Math.ceil(Math.max(1, ...vals) / step) * step;
    const y = (v) => m.t + ih - (v / top) * ih;
    const band = iw / 12;
    const bw = Math.min(16, band * 0.3);
    const roundTop = (x, top, w) => {
      const h = Math.max(0, y(0) - top), r = Math.min(3, h, w / 2);
      return '<path d="M' + x + ',' + y(0) + 'V' + (top + r) + 'Q' + x + ',' + top + ' ' + (x + r) + ',' + top +
        'H' + (x + w - r) + 'Q' + (x + w) + ',' + top + ' ' + (x + w) + ',' + (top + r) + 'V' + y(0) + 'Z"';
    };
    let g = '';
    for (let v = 0; v <= top + 1e-9; v += step) {
      g += '<line class="gridline" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + y(v) + '" y2="' + y(v) + '"/>' +
        '<text class="axis" x="' + (m.l - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + (v === 0 ? '0' : money(v, 0)) + '</text>';
    }
    let marks = '', hits = '';
    M.MONTHS.forEach((mo, i) => {
      const cx = m.l + band * i + band / 2;
      const f = +s.forecast[i] || 0;
      const rep = M.reported(s.actual[i]);
      const a = rep ? +s.actual[i] : null;
      if (f > 0) marks += roundTop(cx - bw - 1, y(f), bw) + ' class="fc"/>';
      if (rep && a > 0) marks += roundTop(cx + 1, y(a), bw) + ' class="bar"/>';
      marks += '<text class="axis" x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle">' + mo + '</text>';
      const label = mo + ': actual ' + (rep ? money(a) : 'not reported') + ', forecast ' + money(f) +
        (rep ? ', variance ' + signed(a - f, (v) => money(v)) : '');
      hits += '<rect class="hit" tabindex="0" data-i="' + i + '" x="' + (m.l + band * i) + '" y="' + m.t + '" width="' + band +
        '" height="' + ih + '" aria-label="' + esc(label) + '"/>';
    });
    const base = '<line class="baseline" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + y(0) + '" y2="' + y(0) + '"/>';
    return '<svg class="chart" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="Monthly actual and forecast, ' + esc(s.name) + '">' +
      g + base + marks + hits + '</svg>';
  }

  function savings() {
    const s = M.savings(savingsStream);
    const all = M.STREAMS.map((x) => M.savings(x));
    const reportedRows = (fmt, fn) => M.MONTHS.map((_, i) => {
      const rep = M.reported(s.actual[i]);
      return '<td class="num' + (rep ? '' : ' muted') + '">' + (rep ? fn(i, fmt) : '–') + '</td>';
    }).join('');
    const varClass = (v) => (v > 0.0001 ? ' up' : v < -0.0001 ? ' down' : '');

    const table =
      '<div class="table-wrap"><table class="grid months"><thead><tr><th scope="col">' + esc(s.name) + '</th>' +
      M.MONTHS.map((mo) => '<th scope="col" class="num">' + mo + '</th>').join('') +
      '<th scope="col" class="num">YTD</th><th scope="col" class="num">Full year</th></tr></thead><tbody>' +
      '<tr><th scope="row">Forecast</th>' + s.forecast.map((f) => '<td class="num">' + num(f, 1) + '</td>').join('') +
        '<td class="num strong">' + num(s.ytdF, 1) + '</td><td class="num">' + num(s.full, 1) + '</td></tr>' +
      '<tr><th scope="row">Actual</th>' + reportedRows(null, (i) => num(s.actual[i], 1)) +
        '<td class="num strong">' + num(s.ytdA, 1) + '</td><td class="num muted">–</td></tr>' +
      '<tr><th scope="row">Variance</th>' + M.MONTHS.map((_, i) => {
        if (!M.reported(s.actual[i])) return '<td class="num muted">–</td>';
        const v = s.actual[i] - s.forecast[i];
        return '<td class="num' + varClass(v) + '">' + signed(v, (x) => num(x, 1)) + '</td>';
      }).join('') + '<td class="num strong' + varClass(s.variance) + '">' + signed(s.variance, (x) => num(x, 1)) + '</td><td class="num muted">–</td></tr>' +
      '<tr><th scope="row">Variance %</th>' + M.MONTHS.map((_, i) => {
        if (!M.reported(s.actual[i]) || !(+s.forecast[i] > 0)) return '<td class="num muted">–</td>';
        const v = (s.actual[i] - s.forecast[i]) / s.forecast[i];
        return '<td class="num' + varClass(v) + '">' + signed(v, pct) + '</td>';
      }).join('') + '<td class="num strong' + varClass(s.variancePct) + '">' + signed(s.variancePct, pct) + '</td><td class="num muted">–</td></tr>' +
      '</tbody></table></div>';

    const summary =
      '<div class="table-wrap"><table class="grid"><thead><tr><th scope="col">Stream</th><th scope="col" class="num">Months reported</th>' +
      '<th scope="col" class="num">YTD forecast</th><th scope="col" class="num">YTD actual</th><th scope="col" class="num">Variance</th>' +
      '<th scope="col" class="num">Variance %</th><th scope="col" class="num">Full-year forecast</th><th scope="col">Status</th></tr></thead><tbody>' +
      all.map((x) => '<tr><th scope="row">' + esc(x.name) + '</th><td class="num">' + x.months + '</td><td class="num">' + money(x.ytdF) +
        '</td><td class="num">' + money(x.ytdA) + '</td><td class="num' + varClass(x.variance) + '">' + signed(x.variance, (v) => money(v)) +
        '</td><td class="num' + varClass(x.variancePct) + '">' + signed(x.variancePct, pct) + '</td><td class="num">' + money(x.full) +
        '</td><td>' + tag(x.st) + '</td></tr>').join('') + '</tbody></table></div>';

    const lastMonth = s.last >= 0 ? M.MONTHS[s.last] : null;
    const streamCards = facts(all.map((x) => ({
      label: x.name + ' YTD', value: money(x.ytdA, 2), st: x.st,
      badge: x.stream === 'Projects Savings' ? pct(x.achievement) : signed(x.variancePct, pct),
      note: 'Forecast ' + money(x.ytdF, 2) + ' (' + signed(x.variance, (v) => money(v, 2)) + ')'
    })));
    const html = streamCards +
      '<div class="seg" role="group" aria-label="Savings stream">' + M.STREAMS.map((x) =>
        '<button type="button" class="seg-btn" data-stream="' + esc(x) + '" aria-pressed="' + (x === savingsStream) + '">' + esc(M.STREAM_NAMES[x]) + '</button>').join('') +
      '</div>' +
      section('Monthly forecast against actual, ' + esc(s.name), facts([
        { label: 'YTD actual', value: money(s.ytdA), st: s.st, badge: signed(s.variancePct, pct), note: s.months + ' months reported' + (lastMonth ? ', last ' + lastMonth : '') },
        { label: 'YTD forecast', value: money(s.ytdF), note: 'Same months only' },
        { label: 'Variance', value: signed(s.variance, (v) => money(v)), st: s.variance >= 0 ? 'on' : 'off', note: signed(s.variancePct, pct) + ' against forecast' },
        { label: 'Full-year forecast', value: money(s.full), note: 'All 12 months' }
      ]) + '<div class="chart-wrap"><div class="chart-box" id="savingsChart"></div><div class="chart-tip" id="chartTip" hidden></div></div>', {
        aside: '<span class="swatch-fc"></span>Forecast <span class="swatch-bar"></span>Actual'
      }) +
      section('Month by month, k$', table, {
        lede: 'A month counts as reported once it has an actual, even if that actual is 0. Leave a month blank in Data entry while it is still open.'
      }) +
      section('All streams, year to date', summary);

    return {
      html,
      mount(root) {
        root.querySelectorAll('.seg-btn').forEach((b) => b.addEventListener('click', () => {
          savingsStream = b.dataset.stream;
          window.Opex.app.render();
        }));
        drawSavingsChart(root, s);
      },
      onResize(root) { drawSavingsChart(root, M.savings(savingsStream)); }
    };
  }

  function drawSavingsChart(root, s) {
    const box = root.querySelector('#savingsChart');
    const tip = root.querySelector('#chartTip');
    if (!box) return;
    box.innerHTML = savingsChart(s, box.clientWidth);
    const show = (rect) => {
      const i = +rect.dataset.i;
      const rep = M.reported(s.actual[i]);
      const a = rep ? +s.actual[i] : null, f = +s.forecast[i] || 0;
      tip.innerHTML = '<b>' + M.MONTHS[i] + ' 2026</b>' +
        '<span><i class="swatch-fc"></i>Forecast <em>' + money(f) + '</em></span>' +
        '<span><i class="swatch-bar"></i>Actual <em>' + (rep ? money(a) : 'not reported') + '</em></span>' +
        (rep ? '<span>Variance <em>' + signed(a - f, (v) => money(v)) + (f > 0 ? ' (' + signed((a - f) / f, pct) + ')' : '') + '</em></span>' : '');
      tip.hidden = false;
      const bx = box.getBoundingClientRect(), rx = rect.getBoundingClientRect();
      let left = rx.left - bx.left + rx.width / 2 - tip.offsetWidth / 2;
      left = Math.max(0, Math.min(left, bx.width - tip.offsetWidth));
      tip.style.left = left + 'px';
      tip.style.top = '0px';
      box.querySelectorAll('.hit').forEach((h) => h.classList.toggle('on', h === rect));
    };
    const hide = () => { tip.hidden = true; box.querySelectorAll('.hit').forEach((h) => h.classList.remove('on')); };
    box.querySelectorAll('.hit').forEach((r) => {
      r.addEventListener('mouseenter', () => show(r));
      r.addEventListener('focus', () => show(r));
      r.addEventListener('mouseleave', hide);
      r.addEventListener('blur', hide);
    });
  }

  /* ---------- 5S ---------- */

  function fiveS() {
    const f = M.fiveS();
    const sm = f.summary;
    const cell = (v) => {
      const st = M.fiveSStatus(v, f.target);
      return M.reported(v) ? '<td class="num m-' + st + '">' + U.glyph(st) + '<b>' + num(v) + '%</b></td>' : '<td class="num muted">Not audited</td>';
    };
    const head = '<tr><th scope="col">Zone</th><th scope="col">Owner</th>' + f.weeks.map((w) => '<th scope="col" class="num">' + esc(w.week) + '</th>').join('') +
      '<th scope="col">Top issues</th></tr>';
    const body = f.zones.map((z) => '<tr' + (sm && sm.weak.some((w) => w.idx === z.idx) ? ' class="weak"' : '') + '><th scope="row">' + esc(z.zone) + '</th><td>' + esc(z.owner) + '</td>' +
      z.scores.map(cell).join('') + '<td><ul class="issues">' + (z.issues || []).map((i) => '<li>' + esc(i) + '</li>').join('') + '</ul></td></tr>').join('');
    const foot =
      '<tr><th scope="row">Zone average</th><td></td>' + f.weeks.map((w) => w.avg === null ? '<td class="num muted">–</td>' : cell(Math.round(w.avg * 10) / 10)).join('') + '<td></td></tr>' +
      '<tr><th scope="row">Plant score</th><td class="muted">As audited</td>' + f.weeks.map((w) => cell(w.plant)).join('') + '<td></td></tr>';

    const html = (sm ? facts([
      { label: 'Plant score, ' + sm.week, value: M.reported(sm.plant) ? num(sm.plant) + '%' : '–', st: M.fiveSStatus(sm.plant, f.target), badge: 'Target ' + f.target + '%', note: 'Bronze level' },
      { label: 'Zone average, ' + sm.week, value: num(sm.avg, 1) + '%', st: M.fiveSStatus(sm.avg, f.target), note: sm.zonesScored + ' zones audited' },
      { label: 'Zones at target', value: sm.atTarget + '<span class="fact-of"> / ' + sm.zonesScored + '</span>', st: sm.atTarget === sm.zonesScored ? 'on' : 'off', badge: sm.atTarget === sm.zonesScored ? 'On target' : 'Off target', note: '75% or more' },
      { label: 'Lowest and highest', value: num(sm.lowest.scores[sm.i]) + '% – ' + num(sm.highest.scores[sm.i]) + '%', note: esc(sm.lowest.zone) + ' lowest' },
      { label: 'Below zone average', value: sm.weak.length + '<span class="fact-of"> / ' + sm.zonesScored + '</span>', st: sm.weak.length ? 'risk' : 'on', note: 'Red edge in the table' }
    ]) : '<p class="empty">No 5S scores entered yet.</p>') +
      section('Audit scores by zone', '<div class="table-wrap"><table class="grid heat"><thead>' + head + '</thead><tbody>' + body +
        '</tbody><tfoot>' + foot + '</tfoot></table></div>', {
        lede: 'On target at ' + f.target + '% or more, at risk within 10 points below, off target under that. ' +
          (f.partial ? esc(f.partial.week) + ' has ' + f.partial.count + ' of ' + f.zones.length + ' zones entered; the summary above moves to it once all are in.' : 'Enter the next week in Data entry.')
      });
    return { html };
  }

  /* ---------- Lean training ---------- */

  function training() {
    const rows = M.deptRows('leanHrs');
    const p = M.pair('plant', 'leanHrs');
    const top = [...rows].sort((x, y) => y.a - x.a)[0];
    const html = facts([
      ofTarget('Plant hours', p.a, p.t, 'h', 'Plant total'),
      { label: 'Departments on target', value: countBy(rows, 'on') + '<span class="fact-of"> / ' + rows.filter((r) => r.t > 0).length + '</span>', st: shareSt(countBy(rows, 'on'), rows.filter((r) => r.t > 0).length), note: 'Achieved 100% or more' },
      { label: 'Departments at 0 h', value: String(rows.filter((r) => r.t > 0 && r.a === 0).length), st: rows.some((r) => r.t > 0 && r.a === 0) ? 'off' : 'on', note: 'Nothing logged yet' },
      { label: 'Largest contributor', value: esc(top.name), note: num(top.a) + ' h, ' + pct(p.a ? top.a / p.a : null) + ' of plant hours' },
      { label: 'Hours still to deliver', value: num(Math.max(0, p.t - p.a)) + ' h', note: 'Plant target minus actual' }
    ]) + section('Hours by department', singleTable('leanHrs'));
    return { html };
  }

  /* ---------- Suggestions ---------- */

  function suggestions() {
    const metrics = [
      { key: 'sugSub', label: 'Submitted' },
      { key: 'sugAppr', label: 'Approved' },
      { key: 'sugImpl', label: 'Implemented' }
    ];
    const pend = M.state.pendingSuggestions || [];
    const f = metrics.map((m) => { const p = M.pair('plant', m.key); return ofTarget(m.label, p.a, p.t, '', 'Plant total'); });
    f.push({ label: 'Pending approval', value: String(pend.length), st: pend.length ? 'risk' : 'on', badge: pend.length ? 'Priority items' : 'None', note: 'Listed below' });
    const list = pend.length ? '<ul class="cards-plain">' + pend.map((s) =>
      '<li><span class="cp-dept">' + esc(s.dept) + '</span><h3>' + esc(s.title) + '</h3>' +
      (s.problem ? '<p><span class="cp-k">Problem</span>' + esc(s.problem) + '</p>' : '') +
      (s.proposal ? '<p><span class="cp-k">Proposal</span>' + esc(s.proposal) + '</p>' : '') + '</li>').join('') + '</ul>'
      : '<p class="empty">No suggestions waiting for approval. Log one in Data entry.</p>';
    const html = facts(f) +
      section('By department', multiTable(metrics, 'sugImpl')) +
      section('Waiting for approval', list, { lede: 'From the suggestion programme\'s pending-approval list, in the words they were submitted with.' });
    return { html };
  }

  /* ---------- LIPT ---------- */

  function lipt() {
    const rows = M.deptRows('lipt');
    const p = M.pair('plant', 'lipt');
    const ranked = [...rows].filter((r) => r.t > 0).sort((x, y) => y.r - x.r);
    const html = facts([
      ofTarget('Teams completed', p.a, p.t, 'teams', 'Plant total'),
      { label: 'Departments on target', value: countBy(rows, 'on') + '<span class="fact-of"> / ' + rows.filter((r) => r.t > 0).length + '</span>', st: shareSt(countBy(rows, 'on'), rows.filter((r) => r.t > 0).length), note: 'Achieved 100% or more' },
      { label: 'Departments at 0%', value: String(rows.filter((r) => r.t > 0 && r.a === 0).length), st: rows.some((r) => r.t > 0 && r.a === 0) ? 'off' : 'on', note: 'No team completed' },
      { label: 'Best performer', value: ranked[0] ? esc(ranked[0].name) : '–', st: ranked[0] ? 'on' : undefined, badge: ranked[0] ? pct(ranked[0].r) : '', note: ranked[0] ? pct(ranked[0].r) + (ranked[1] ? ', then ' + esc(ranked[1].name) + ' ' + pct(ranked[1].r) : '') : '' },
      { label: 'Teams still to complete', value: num(Math.max(0, p.t - p.a)), note: 'Against the plant target' }
    ]) + section('Ranking, best to worst', singleTable('lipt', { ranked: true }), {
      lede: p.typed ? 'The plant target of ' + num(p.t) + ' is set on its own in the workbook. Department targets add up to ' + num(p.deptSum) + '.' : ''
    });
    return { html };
  }

  /* ---------- Six Sigma ---------- */

  function sixsigma() {
    const metrics = [{ key: 'sixSigmaProj', label: 'Projects completed' }, { key: 'sixSigmaStaff', label: 'Certified staff' }];
    const pp = M.pair('plant', 'sixSigmaProj'), ps = M.pair('plant', 'sixSigmaStaff');
    const none = M.DEPTS.filter((d) => metrics.every((m) => { const q = M.pair(d.id, m.key); return !(q.t > 0) && !(q.a > 0); }));
    const html = facts([
      ofTarget('Projects completed', pp.a, pp.t, '', 'Certified 12-step projects'),
      ofTarget('Certified staff', ps.a, ps.t, '', 'Green and black belts')
    ]) + section('Departments with a Six Sigma target', multiTable(metrics, 'sixSigmaProj', { onlyActive: true }), {
      lede: none.length ? 'No target and nothing completed: ' + none.map((d) => esc(d.name)).join(', ') + '.' : ''
    });
    return { html };
  }

  /* ---------- VSM & Kaizen ---------- */

  function vsm() {
    const rows = M.deptRows('vsmKaizen');
    const p = M.pair('plant', 'vsmKaizen');
    const planned = rows.filter((r) => r.t > 0);
    const unplanned = rows.filter((r) => !(r.t > 0) && r.a > 0);
    const html = facts([
      ofTarget('Events held', p.a, p.t, '', 'Against events planned'),
      { label: 'Departments with events planned', value: String(planned.length), note: planned.map((r) => esc(r.name)).join(', ') },
      { label: 'Planned events done', value: planned.filter((r) => r.a >= r.t).length + ' of ' + planned.length, note: unplanned.length ? unplanned.map((r) => esc(r.name)).join(', ') + ' also ran one without a target' : '' }
    ]) + section('Events by department', singleTable('vsmKaizen', { onlyActive: true }), { lede: 'Departments with no target and no event are left out.' });
    return { html };
  }

  /* ---------- Waste walks ---------- */

  function wastewalk() {
    const metrics = [{ key: 'wasteWalk', label: 'Walks completed' }, { key: 'wasteOpp', label: 'Opportunities found' }];
    const w = M.pair('plant', 'wasteWalk'), o = M.pair('plant', 'wasteOpp');
    const walks = M.deptRows('wasteWalk'), opps = M.deptRows('wasteOpp');
    const log = M.state.wasteWalkLog || [];
    const logTable = log.length ?
      '<div class="table-wrap"><table class="grid"><thead><tr><th scope="col">Date</th><th scope="col">Department</th><th scope="col">Waste type</th>' +
      '<th scope="col">Observation and action</th><th scope="col" class="num">Opportunities</th></tr></thead><tbody>' +
      log.map((l) => '<tr><td class="nowrap">' + U.dateLabel(l.date) + '</td><th scope="row">' + esc(M.deptName(l.dept)) + '</th><td>' + esc(l.category) +
        '</td><td>' + esc(l.note) + '</td><td class="num">' + num(l.opps) + '</td></tr>').join('') + '</tbody></table></div>'
      : '<p class="empty">No walks logged here yet. The workbook only holds totals, so the ' + num(w.a) + ' completed walks above have no log entry. Use Data entry to log the next one.</p>';
    const html = facts([
      ofTarget('Walks completed', w.a, w.t, '', 'One planned walk per department'),
      ofTarget('Opportunities found', o.a, o.t, '', 'Plant total'),
      { label: 'Departments with a walk due', st: 'off', value: walks.filter((r) => r.t > 0 && r.a < r.t).length + ' of ' + walks.filter((r) => r.t > 0).length, note: 'Planned walk not done' },
      { label: 'Opportunities still to find', value: num(Math.max(0, o.t - o.a)), note: opps.filter((r) => r.t > 0 && r.a === 0).length + ' departments at zero' }
    ]) + section('By department', multiTable(metrics, 'wasteWalk')) +
      section('Gemba walk log', logTable);
    return { html };
  }

  /* ---------- Best practices ---------- */

  const bpFilter = { q: '', stage: 'all', type: 'all', dept: 'all' };

  function bp() {
    const metrics = [{ key: 'bpPub', label: 'Published' }, { key: 'bpSub', label: 'Submitted' }, { key: 'bpImpl', label: 'Implemented' }];
    const reg = M.state.bpRegister || [];
    const vol = M.state.volunteered || [];
    const stages = [...new Set(reg.map((r) => r.stage).filter(Boolean))];
    const types = [...new Set(reg.map((r) => r.type).filter(Boolean))];
    const depts = [...new Set(reg.map((r) => r.dept).filter(Boolean))].sort();
    const f = metrics.map((m) => {
      const p = M.pair('plant', m.key);
      return ofTarget(m.label, p.a, p.t, '', 'Department average ' + pct(M.meanDeptAchievement(m.key)));
    });
    const volDone = vol.filter((v) => v.status === 'Done').length;
    f.push({ label: 'Volunteered practices', value: volDone + '<span class="fact-of"> / ' + vol.length + '</span>', st: shareSt(volDone, vol.length), badge: pct(vol.length ? volDone / vol.length : null), note: 'Adopted from other Lear plants' });

    const opt = (list, cur, all) => '<option value="all">' + all + '</option>' + list.map((x) => '<option' + (x === cur ? ' selected' : '') + '>' + esc(x) + '</option>').join('');
    const filters =
      '<div class="filters">' +
      '<label class="field"><span>Search</span><input type="search" id="bpQ" value="' + esc(bpFilter.q) + '" placeholder="Title or author"></label>' +
      '<label class="field"><span>Stage</span><select id="bpStage">' + opt(stages, bpFilter.stage, 'All stages') + '</select></label>' +
      '<label class="field"><span>Type</span><select id="bpType">' + opt(types, bpFilter.type, 'All types') + '</select></label>' +
      '<label class="field"><span>Department</span><select id="bpDept">' + opt(depts, bpFilter.dept, 'All departments') + '</select></label>' +
      '</div>';

    const volTable = '<div class="table-wrap"><table class="grid"><thead><tr><th scope="col">Practice</th><th scope="col">From</th><th scope="col">Plant</th><th scope="col">In Kenitra</th></tr></thead><tbody>' +
      vol.map((v) => {
        const href = U.safeUrl(v.link);
        return '<tr><th scope="row">' + (href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(v.title) + '</a>' : esc(v.title)) +
          '</th><td>' + esc(v.country) + '</td><td>' + esc(v.plant) + '</td><td>' + tag(v.status === 'Done' ? 'on' : 'none', v.status === 'Done' ? 'Done' : 'Not yet') + '</td></tr>';
      }).join('') + '</tbody></table></div>';

    const html = facts(f) +
      section('By department', multiTable(metrics, 'bpImpl'), {
        lede: 'The workbook\'s plant percentage for best practices is the average of department achievements, which is why it reads lower than plant actual over target.'
      }) +
      section('Register', filters + '<p class="count" id="bpCount"></p><div class="table-wrap tall"><table class="grid register"><thead><tr>' +
        '<th scope="col">Practice</th><th scope="col">Type</th><th scope="col">Submitted by</th><th scope="col">Department</th>' +
        '<th scope="col" class="nowrap">Submitted</th><th scope="col" class="nowrap">Published</th><th scope="col">Stage</th></tr></thead><tbody id="bpBody"></tbody></table></div>', { id: 'register' }) +
      section('Volunteered practices', volTable, { lede: 'Practices from other Lear plants that Kenitra committed to implement.' });

    return {
      html,
      mount(root) {
        const draw = () => {
          const q = bpFilter.q.trim().toLowerCase();
          const rows = reg.filter((r) =>
            (bpFilter.stage === 'all' || r.stage === bpFilter.stage) &&
            (bpFilter.type === 'all' || r.type === bpFilter.type) &&
            (bpFilter.dept === 'all' || r.dept === bpFilter.dept) &&
            (!q || (r.title + ' ' + r.author).toLowerCase().includes(q)))
            .sort((x, y) => String(y.submitted).localeCompare(String(x.submitted)));
          const stageSt = { 'Published': 'on', '1st Round': 'risk', 'S2-TaskForceVote': 'risk', 'Terminated': 'off' };
          root.querySelector('#bpCount').textContent = rows.length === reg.length ? reg.length + ' entries, newest first' : rows.length + ' of ' + reg.length + ' entries';
          root.querySelector('#bpBody').innerHTML = rows.length ? rows.map((r) => {
            const href = U.safeUrl(r.link);
            return '<tr><th scope="row">' + (href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(r.title) + '</a>' : esc(r.title)) + '</th>' +
              '<td>' + esc(r.type) + '</td><td>' + esc(r.author) + '</td><td>' + esc(r.dept) + '</td>' +
              '<td class="nowrap">' + U.dateLabel(r.submitted) + '</td><td class="nowrap">' + (r.published ? U.dateLabel(r.published) : '<span class="muted">–</span>') + '</td>' +
              '<td>' + tag(stageSt[r.stage] || 'none', r.stage || 'No stage') + '</td></tr>';
          }).join('') : '<tr><td colspan="7" class="empty">Nothing matches. Clear the search or pick another stage.</td></tr>';
        };
        root.querySelector('#bpQ').addEventListener('input', (e) => { bpFilter.q = e.target.value; draw(); });
        root.querySelector('#bpStage').addEventListener('change', (e) => { bpFilter.stage = e.target.value; draw(); });
        root.querySelector('#bpType').addEventListener('change', (e) => { bpFilter.type = e.target.value; draw(); });
        root.querySelector('#bpDept').addEventListener('change', (e) => { bpFilter.dept = e.target.value; draw(); });
        draw();
      }
    };
  }

  /* ---------- Capex and purchase requisitions ---------- */

  function capex() {
    const items = [...(M.state.capex || [])].sort((a, b) => b.capex - a.capex);
    const total = items.reduce((s, c) => s + (+c.capex || 0), 0);
    const max = Math.max(1, ...items.map((c) => +c.capex || 0));
    const prs = M.state.purchaseReqs || [];
    const byReq = [];
    prs.forEach((p) => {
      let g = byReq.find((x) => x.req === p.req);
      if (!g) { g = { req: p.req, lines: [] }; byReq.push(g); }
      g.lines.push(p);
    });
    const totals = {};
    prs.forEach((p) => { if (p.amount !== null && p.amount !== undefined && p.amount !== '') totals[p.currency || '?'] = (totals[p.currency || '?'] || 0) + +p.amount; });
    const noAmount = prs.filter((p) => p.amount === null || p.amount === undefined || p.amount === '').length;
    const prState = (p) => {
      const s = (p.approval + ' ' + p.status + ' ' + p.comment).toLowerCase();
      if (s.includes('reject')) return ['off', 'Rejected'];
      if (p.approval.toLowerCase() === 'done') return ['on', p.status ? 'Approved, ' + p.status : 'Approved'];
      if (s.includes('draft')) return ['none', 'Draft'];
      return ['risk', p.approval || p.status || 'Open'];
    };

    const capexTable = '<div class="table-wrap"><table class="grid capex"><thead><tr><th scope="col">Programme or project</th><th scope="col" class="num">Capex</th>' +
      '<th scope="col" class="bar-cell"><span class="wire-key">Share of total</span></th><th scope="col">Comment</th></tr></thead><tbody>' +
      items.map((c) => '<tr><th scope="row">' + esc(c.name) + '</th><td class="num">' + money(c.capex, 0) + '</td>' +
        '<td class="bar-cell"><span class="hbar" style="--w:' + ((+c.capex || 0) / max * 100).toFixed(1) + '%"></span><span class="hbar-v">' + pct(total ? c.capex / total : null) + '</span></td>' +
        '<td>' + esc(c.comment) + '</td></tr>').join('') +
      '</tbody><tfoot><tr><th scope="row">Total</th><td class="num">' + money(total, 0) + '</td><td></td><td></td></tr></tfoot></table></div>';

    const prTable = '<div class="table-wrap"><table class="grid prs"><thead><tr><th scope="col">Req</th><th scope="col">Items</th><th scope="col">Supplier</th>' +
      '<th scope="col">PAR</th><th scope="col" class="num">Amount</th><th scope="col">PO</th><th scope="col">Approval</th><th scope="col">Comment</th></tr></thead><tbody>' +
      byReq.map((g) => {
        const first = g.lines[0];
        const [st, label] = prState(first);
        const amt = g.lines.filter((l) => l.amount !== null && l.amount !== undefined && l.amount !== '');
        return '<tr><th scope="row" class="nowrap">' + esc(g.req) + '</th>' +
          '<td>' + (g.lines.length > 1 ? '<ul class="issues">' + g.lines.map((l) => '<li>' + esc(l.item) + '</li>').join('') + '</ul>' : esc(first.item)) + '</td>' +
          '<td>' + esc(first.supplier) + '</td><td>' + esc(first.par) + '</td>' +
          '<td class="num nowrap">' + (amt.length ? amt.map((l) => num(l.amount, Number.isInteger(+l.amount) ? 0 : 2) + ' ' + esc(l.currency)).join('<br>') : '<span class="muted">Not priced</span>') + '</td>' +
          '<td class="nowrap">' + esc(first.po) + '</td><td>' + tag(st, label) + '</td><td>' + esc(g.lines.map((l) => l.comment).filter(Boolean).join('; ')) + '</td></tr>';
      }).join('') + '</tbody></table></div>';

    const html = facts([
      { label: 'Planned CI capex', value: money(total, 0), st: 'info', badge: items.length + ' programmes', note: 'Across all CI initiatives' },
      { label: 'Largest programme', value: items[0] ? money(items[0].capex, 0) : '–', note: items[0] ? esc(items[0].name) : '' , wide: true },
      { label: 'Purchase requisitions', value: String(byReq.length), note: prs.length + ' lines, ' + noAmount + ' not priced' },
      { label: 'Priced amounts', value: Object.keys(totals).map((c) => num(totals[c], 0) + ' ' + esc(c)).join('<br>') || '–', note: 'Kept in their own currency' }
    ]) + section('CI capex programme', capexTable) + section('Purchase requisitions', prTable);
    return { html };
  }

  window.Opex.views = { scorecard, matrix, savings, fiveS, training, suggestions, lipt, sixsigma, vsm, wastewalk, bp, capex };
})();
