/* Small rendering helpers shared by every view. */
(function () {
  'use strict';

  const M = window.Opex.model;
  const BAR_MAX = 1; // the bar is full at 100 % of target

  function esc(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function safeUrl(u) {
    return /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';
  }

  function num(v, digits) {
    if (v === null || v === undefined || v === '' || isNaN(+v)) return '–';
    const d = digits === undefined ? (Number.isInteger(+v) ? 0 : 1) : digits;
    return (+v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function money(v, digits) {
    if (v === null || v === undefined || isNaN(+v)) return '–';
    const d = digits === undefined ? 1 : digits;
    const s = Math.abs(+v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    return (+v < 0 ? '−' : '') + '$' + s + 'k';
  }

  function signed(v, fmt) {
    if (v === null || v === undefined || isNaN(+v)) return '–';
    const body = fmt(Math.abs(+v));
    if (!/[1-9]/.test(body)) return body; // rounds to zero: no sign
    return (+v > 0 ? '+' : '−') + body;
  }

  function pct(r) {
    if (r === null || r === undefined || isNaN(r)) return '–';
    return Math.round(r * 100).toLocaleString('en-US') + '%';
  }

  const STATUS_LABEL = { on: 'On target', risk: 'At risk', off: 'Off target', extra: 'No target', none: 'No target' };

  // Shape differs per state so status never depends on colour alone.
  function glyph(st) {
    const shapes = {
      on: '<circle cx="5" cy="5" r="4.2"/>',
      risk: '<path d="M5 .6 9.6 9H.4z"/>',
      off: '<rect x="1" y="1" width="8" height="8"/>',
      extra: '<circle cx="5" cy="5" r="3.6" fill="none" stroke-width="1.4"/>',
      none: '<circle cx="5" cy="5" r="3.6" fill="none" stroke-width="1.4"/>'
    };
    return '<svg class="glyph g-' + st + '" viewBox="0 0 10 10" aria-hidden="true">' + (shapes[st] || shapes.none) + '</svg>';
  }

  function tag(st, label) {
    return '<span class="tag t-' + st + '">' + glyph(st) + esc(label || STATUS_LABEL[st]) + '</span>';
  }

  // Progress bar coloured by status; full at 100 % of target.
  function wire(a, t, opts) {
    const o = opts || {};
    const st = M.status(a, t);
    const cls = 'wire' + (o.mini ? ' wire-mini' : '');
    if (!(t > 0)) {
      return '<span class="' + cls + ' wire-none" aria-hidden="true"></span>';
    }
    const r = a / t;
    const f = Math.max(0, Math.min(r, BAR_MAX)) / BAR_MAX * 100;
    return '<span class="' + cls + '" data-st="' + st + '" style="--f:' + f.toFixed(2) + '%" role="img" aria-label="' +
      esc(pct(r) + ' of target') + '"><span class="wire-c"></span><span class="wire-t"></span></span>';
  }

  // Stat cards. it.st colours the card by status; it.badge is the corner chip.
  function facts(items) {
    return '<dl class="facts">' + items.map((it) =>
      '<div class="fact' + (it.wide ? ' fact-wide' : '') + (it.st ? ' f-' + it.st : '') + '">' +
      '<dt><span>' + esc(it.label) + '</span>' + (it.badge ? '<span class="chip c-' + (it.st || 'none') + '">' + esc(it.badge) + '</span>' : '') + '</dt><dd>' +
      '<span class="fact-v">' + it.value + '</span>' +
      (it.note ? '<span class="fact-n">' + it.note + '</span>' : '') + '</dd></div>'
    ).join('') + '</dl>';
  }

  function section(title, body, opts) {
    const o = opts || {};
    return '<section class="block' + (o.cls ? ' ' + o.cls : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '>' +
      '<div class="block-head"><h2>' + esc(title) + '</h2>' + (o.aside ? '<div class="block-aside">' + o.aside + '</div>' : '') + '</div>' +
      (o.lede ? '<p class="lede">' + o.lede + '</p>' : '') + body + '</section>';
  }

  function at(a, t, unit) {
    return '<span class="at"><b>' + num(a) + '</b><span class="at-of"> / ' + num(t) + (unit ? ' ' + esc(unit) : '') + '</span></span>';
  }

  let toastTimer = null;
  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 3400);
  }

  function dateLabel(iso) {
    if (!iso) return '';
    const d = new Date(iso.length <= 10 ? iso + 'T00:00:00' : iso);
    if (isNaN(d)) return esc(iso);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  window.Opex.ui = { esc, safeUrl, num, money, signed, pct, glyph, tag, wire, facts, section, at, toast, dateLabel, STATUS_LABEL };
})();
