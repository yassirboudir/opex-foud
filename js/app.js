/* Hash router, header tabs and the department picker. */
(function () {
  'use strict';

  const M = window.Opex.model;
  const U = window.Opex.ui;
  const V = window.Opex.views;
  const { esc } = U;

  // Same order as the workbook's sheets.
  const SHEETS = [
    { id: 'scorecard', name: 'KPI scorecard', view: 'scorecard' },
    { id: 'departments', name: 'Departments', view: 'matrix', sub: 'Every indicator, every department, actual against target' },
    { id: 'savings', name: 'CI savings', view: 'savings', sub: 'Monthly forecast against actual, thousands of dollars' },
    { id: '5s', name: '5S audit', view: 'fiveS', sub: 'Weekly zone audits against the 75% bronze target' },
    { id: 'training', name: 'Lean training', view: 'training', sub: 'Training hours against target by department' },
    { id: 'suggestions', name: 'Suggestions', view: 'suggestions', sub: 'Submitted, approved and implemented, with pending approvals' },
    { id: 'lipt', name: 'LIPT', view: 'lipt', sub: 'Lear innovation and problem-solving teams' },
    { id: 'bp', name: 'Best practices', view: 'bp', sub: 'Published, submitted and implemented, with the full register' },
    { id: 'wastewalk', name: 'Waste walks', view: 'wastewalk', sub: 'Planned walks and the opportunities they found' },
    { id: 'sixsigma', name: 'Six Sigma', view: 'sixsigma', sub: 'Certified projects and staff' },
    { id: 'vsm', name: 'VSM & Kaizen', view: 'vsm', sub: 'Value stream mapping and Kaizen events' },
    { id: 'capex', name: 'Capex & PRs', view: 'capex', sub: 'Planned CI capex and where each requisition stands' }
  ];
  const UPDATE = { id: 'update', name: 'Data entry', view: 'update', sub: 'Edit figures, log walks and practices, back up your changes' };

  let current = null;
  let lastRoute = '';

  function parse() {
    const raw = (location.hash || '#/scorecard').replace(/^#\/?/, '');
    const [path, query] = raw.split('?');
    const params = {};
    (query || '').split('&').filter(Boolean).forEach((kv) => {
      const [k, v] = kv.split('=');
      params[decodeURIComponent(k)] = decodeURIComponent(v || '');
    });
    const sheet = SHEETS.find((s) => s.id === path) || (path === 'update' ? UPDATE : SHEETS[0]);
    return { sheet, params, key: raw };
  }

  function drawTabs(sheet) {
    document.getElementById('sheetList').innerHTML = SHEETS.map((s) =>
      '<li><a class="tab" href="#/' + s.id + '"' + (s.id === sheet.id ? ' aria-current="page"' : '') + '>' + esc(s.name) + '</a></li>').join('');
    const enter = document.querySelector('.btn-enter');
    if (sheet === UPDATE) enter.setAttribute('aria-current', 'page'); else enter.removeAttribute('aria-current');
    const active = document.querySelector('.tabs [aria-current="page"]');
    if (active) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function drawHeader(sheet, params) {
    const meta = M.state.meta;
    document.getElementById('brandSub').textContent =
      'Reporting period ' + meta.period + ', week ' + meta.week + ', year to date';
    const dept = sheet.id === 'scorecard' && params.dept ? params.dept : 'plant';
    document.getElementById('topDept').innerHTML =
      '<option value="plant"' + (dept === 'plant' ? ' selected' : '') + '>Global plant (all)</option>' +
      M.DEPTS.map((d) => '<option value="' + esc(d.id) + '"' + (d.id === dept ? ' selected' : '') + '>' + esc(d.name) + '</option>').join('');
    document.getElementById('topDept').disabled = sheet.id === 'scorecard' && params.edit === '1';

    const edited = M.state.editedAt;
    const fig = document.getElementById('figures');
    fig.className = 'figures' + (edited ? ' is-edited' : '');
    fig.textContent = edited
      ? 'Edited ' + new Date(edited).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
      : 'Workbook figures, ' + U.dateLabel(meta.extracted);
  }

  function render(opts) {
    const o = opts || {};
    const { sheet, params, key } = parse();
    // Switching a page in or out of edit mode keeps your place on it.
    const base = key.replace(/([?&])edit=1(&|$)/, (m, a, b) => (b ? a : '')).replace(/[?&]$/, '');
    const routeChanged = base !== lastRoute;
    lastRoute = base;
    const y = window.scrollY;

    let title = sheet.name;
    if (sheet.id === 'scorecard') title = params.dept ? M.deptName(params.dept) + ' scorecard' : 'KPI scorecard, global plant';
    if (sheet.id === 'capex') title = 'Capex and purchase requisitions';
    const sub = sheet.id === 'scorecard'
      ? 'Year-to-date actual against target on the core continuous improvement indicators'
      : sheet.sub;
    document.getElementById('viewTitle').innerHTML = esc(title) + (sub ? '<span class="view-sub">' + esc(sub) + '</span>' : '');
    document.title = title + ' – Kenitra Wiring operational excellence';

    drawTabs(sheet);
    drawHeader(sheet, params);

    const root = document.getElementById('view');
    current = V[sheet.view](params);
    root.innerHTML = current.html;
    if (current.mount) current.mount(root);

    if (o.keepScroll && !routeChanged) window.scrollTo(0, y);
    else if (routeChanged && !o.initial) { window.scrollTo(0, 0); root.focus({ preventScroll: true }); }
  }

  document.getElementById('topDept').addEventListener('change', (e) => {
    location.hash = e.target.value === 'plant' ? '#/scorecard' : '#/scorecard?dept=' + encodeURIComponent(e.target.value);
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (current && current.onResize) current.onResize(document.getElementById('view'));
    }, 150);
  });
  window.addEventListener('hashchange', () => render());

  // The colour picker from an earlier version is gone; drop its saved choice.
  try { window.localStorage.removeItem('kenitra-opex/theme'); } catch (e) { /* ignore */ }

  window.Opex.app = { render, SHEETS };
  render({ initial: true });
})();
