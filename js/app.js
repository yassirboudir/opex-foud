/* Hash router, sheet list and title block. */
(function () {
  'use strict';

  const M = window.Opex.model;
  const U = window.Opex.ui;
  const V = window.Opex.views;
  const { esc } = U;

  // Same order as the workbook's sheets.
  const SHEETS = [
    { id: 'scorecard', name: 'Scorecard', view: 'scorecard' },
    { id: 'departments', name: 'Departments', view: 'matrix', sub: 'Every indicator, every department' },
    { id: 'savings', name: 'CI savings', view: 'savings', sub: 'Forecast against actual, thousands of dollars' },
    { id: '5s', name: '5S audit', view: 'fiveS', sub: 'Weekly zone audits against the bronze level' },
    { id: 'training', name: 'Lean training', view: 'training', sub: 'Training hours against target' },
    { id: 'suggestions', name: 'Suggestions', view: 'suggestions', sub: 'Submitted, approved and implemented' },
    { id: 'lipt', name: 'LIPT', view: 'lipt', sub: 'Lear innovation and problem-solving teams' },
    { id: 'bp', name: 'Best practices', view: 'bp', sub: 'Published, submitted and implemented, with the full register' },
    { id: 'wastewalk', name: 'Waste walks', view: 'wastewalk', sub: 'Planned walks and the opportunities they found' },
    { id: 'sixsigma', name: 'Six Sigma', view: 'sixsigma', sub: 'Certified projects and staff' },
    { id: 'vsm', name: 'VSM & Kaizen', view: 'vsm', sub: 'Value stream mapping and Kaizen events' },
    { id: 'capex', name: 'Capex & PRs', view: 'capex', sub: 'Planned CI capex and where each requisition stands' }
  ];
  const UPDATE = { id: 'update', name: 'Update data', view: 'update', sub: 'Edit figures, log walks and practices, back up' };

  // Colour schemes: [id, name, ground, sheet, accent] for the swatch.
  const THEMES = [
    ['shopfloor', 'Shop floor', '#e2e6e1', '#fbfcfa', '#f2c230'],
    ['night', 'Night shift', '#121815', '#1a211e', '#f2c230'],
    ['blueprint', 'Blueprint', '#d5dee9', '#f4f7fb', '#13325c'],
    ['hv', 'HV cable', '#e4e2de', '#ffffff', '#f26b1d'],
    ['projector', 'Projector', '#c9c9c9', '#ffffff', '#000000']
  ];
  const THEME_KEY = 'kenitra-opex/theme';

  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') || 'shopfloor';
  }

  function setTheme(id) {
    if (id === 'shopfloor') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', id);
    try { window.localStorage.setItem(THEME_KEY, id); } catch (e) { /* not saved, still applied */ }
    drawSwatches();
    // Charts read colours from CSS, but redraw so hover states reset cleanly.
    if (current && current.onResize) current.onResize(document.getElementById('view'));
  }

  function drawSwatches() {
    const cur = currentTheme();
    document.getElementById('swatches').innerHTML = THEMES.map(([id, name, g, sh, ac]) =>
      '<label class="sw" title="' + esc(name) + '">' +
      '<input type="radio" name="theme" value="' + id + '"' + (id === cur ? ' checked' : '') + '>' +
      '<span class="sw-chip" style="--g:' + g + ';--s:' + sh + ';--a:' + ac + '"></span>' +
      '<span class="vh">' + esc(name) + '</span></label>').join('');
    const t = THEMES.find((x) => x[0] === cur);
    document.getElementById('themeName').textContent = t ? t[1] : '';
  }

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

  function drawRail(sheet) {
    document.getElementById('sheetList').innerHTML = SHEETS.map((s) =>
      '<li><a href="#/' + s.id + '"' + (s.id === sheet.id ? ' aria-current="page"' : '') + '>' + esc(s.name) + '</a></li>').join('');
    const entry = document.getElementById('entryLink');
    if (sheet.id === 'update') entry.setAttribute('aria-current', 'page'); else entry.removeAttribute('aria-current');
    const active = document.querySelector('.rail [aria-current="page"]');
    if (active && window.matchMedia('(max-width: 900px)').matches) {
      active.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }

  function drawTitleBlock(sheet) {
    const meta = M.state.meta;
    const idx = SHEETS.indexOf(sheet);
    const edited = M.state.editedAt;
    const figures = edited
      ? 'Edited ' + new Date(edited).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
      : 'Workbook, ' + U.dateLabel(meta.extracted);
    const cells = [
      ['Plant', esc(meta.plant)],
      ['Period', esc(meta.period) + ', week ' + esc(meta.week)],
      ['Sheet', idx >= 0 ? (idx + 1) + ' of ' + SHEETS.length : 'Data entry'],
      ['Figures', esc(figures)]
    ];
    document.getElementById('titleBlock').innerHTML = cells.map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>').join('');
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
    if (sheet.id === 'scorecard') title = params.dept ? M.deptName(params.dept) + ' scorecard' : 'Plant scorecard';
    if (sheet.id === 'capex') title = 'Capex and purchase requisitions';
    const titleEl = document.getElementById('viewTitle');
    titleEl.innerHTML = esc(title) + (sheet.sub ? '<span class="view-sub">' + esc(sheet.sub) + '</span>' : '');
    document.title = title + ' – Kenitra Wiring operational excellence';

    drawRail(sheet);
    drawTitleBlock(sheet);

    const root = document.getElementById('view');
    current = V[sheet.view](params);
    root.innerHTML = current.html;
    if (current.mount) current.mount(root);

    if (o.keepScroll && !routeChanged) window.scrollTo(0, y);
    else if (routeChanged && !o.initial) { window.scrollTo(0, 0); root.focus({ preventScroll: true }); }
  }

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (current && current.onResize) current.onResize(document.getElementById('view'));
    }, 150);
  });
  window.addEventListener('hashchange', () => render());
  document.getElementById('swatches').addEventListener('change', (e) => {
    if (e.target.name === 'theme') setTheme(e.target.value);
  });
  drawSwatches();

  window.Opex.app = { render, SHEETS, setTheme, THEMES };
  render({ initial: true });
})();
