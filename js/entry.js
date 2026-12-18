/* Update data: every edit is saved in this browser and recalculates all sheets. */
(function () {
  'use strict';

  const M = window.Opex.model;
  const U = window.Opex.ui;
  const { esc, num } = U;

  const pick = { dept: 'CI', zone: 0, stream: 'CI SAVINGS', month: 11 };

  const toNum = (v) => (v === '' || v === null || isNaN(+v) ? 0 : +v);
  const today = () => new Date().toISOString().slice(0, 10);

  function deptOptions(cur, withPlant) {
    return (withPlant ? '<option value="plant"' + (cur === 'plant' ? ' selected' : '') + '>Plant targets</option>' : '') +
      M.DEPTS.map((d) => '<option value="' + esc(d.id) + '"' + (d.id === cur ? ' selected' : '') + '>' + esc(d.name) + '</option>').join('');
  }

  function kpiFields() {
    if (pick.dept === 'plant') {
      const rows = M.KPIS.map((k) => {
        const p = M.pair('plant', k.key);
        return '<tr><th scope="row">' + esc(k.name) + '</th><td class="num">' + num(p.a) + '</td>' +
          '<td><input type="number" min="0" step="any" inputmode="decimal" data-plant="' + k.key + '" value="' + (p.typed ? esc(p.t) : '') +
          '" placeholder="' + esc(num(p.deptSum)) + '" aria-label="Plant target, ' + esc(k.name) + '"></td></tr>';
      }).join('');
      const e = M.state.effectiveness || [0, 100];
      return '<p class="hint">Plant actuals are the sum of departments. Leave a target empty to use the department sum shown in grey.</p>' +
        '<table class="grid form-grid"><thead><tr><th scope="col">Indicator</th><th scope="col" class="num">Plant actual</th><th scope="col">Plant target</th></tr></thead><tbody>' + rows +
        '<tr><th scope="row">Effectiveness, %</th><td><input type="number" min="0" step="any" inputmode="decimal" id="effA" value="' + esc(e[0]) + '" aria-label="Effectiveness actual"></td>' +
        '<td><input type="number" min="0" step="any" inputmode="decimal" id="effT" value="' + esc(e[1]) + '" aria-label="Effectiveness target"></td></tr></tbody></table>';
    }
    const rows = M.KPIS.map((k) => {
      const p = M.pair(pick.dept, k.key);
      return '<tr><th scope="row">' + esc(k.name) + (k.unit ? ', ' + esc(k.unit) : '') + '</th>' +
        '<td><input type="number" min="0" step="any" inputmode="decimal" data-kpi="' + k.key + '" data-i="0" value="' + esc(p.a) + '" aria-label="Actual, ' + esc(k.name) + '"></td>' +
        '<td><input type="number" min="0" step="any" inputmode="decimal" data-kpi="' + k.key + '" data-i="1" value="' + esc(p.t) + '" aria-label="Target, ' + esc(k.name) + '"></td></tr>';
    }).join('');
    return '<table class="grid form-grid"><thead><tr><th scope="col">Indicator</th><th scope="col">Actual</th><th scope="col">Target</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }

  function zoneFields() {
    const f = M.state.fiveS;
    const z = f.zones[pick.zone];
    if (!z) return '';
    return '<div class="row4">' + f.weeks.map((w, i) =>
      '<label class="field"><span>' + esc(w) + ' score, %</span><input type="number" min="0" max="100" step="1" inputmode="numeric" data-week="' + i + '" value="' +
      (M.reported(z.scores[i]) ? esc(z.scores[i]) : '') + '" placeholder="Not audited"></label>').join('') + '</div>' +
      [0, 1, 2].map((i) => '<label class="field"><span>Issue ' + (i + 1) + '</span><input type="text" data-issue="' + i + '" value="' + esc((z.issues || [])[i] || '') + '"></label>').join('');
  }

  function savingsFields() {
    const s = M.state.savings[pick.stream];
    const a = s.actual[pick.month];
    return '<div class="row2">' +
      '<label class="field"><span>Forecast, k$</span><input type="number" step="any" inputmode="decimal" id="svF" required value="' + esc(s.forecast[pick.month]) + '"></label>' +
      '<label class="field"><span>Actual, k$</span><input type="number" step="any" inputmode="decimal" id="svA" value="' + (M.reported(a) ? esc(a) : '') + '" placeholder="Not reported"></label>' +
      '</div><p class="hint">Leave the actual empty while the month is open. Months without an actual stay out of the YTD comparison.</p>';
  }

  function render() {
    const f = M.state.fiveS;
    const html =
      '<p class="lede">Changes are saved in this browser only and recalculate every sheet straight away. Export a backup to move them to another computer.</p>' +

      U.section('Department figures', '<p class="hint">You can also edit a department straight from its scorecard with Edit figures.</p><form id="fKpi" class="form">' +
        '<label class="field inline"><span>Department</span><select id="kpiDept">' + deptOptions(pick.dept, true) + '</select></label>' +
        '<div id="kpiFields" class="table-wrap">' + kpiFields() + '</div>' +
        '<div class="actions"><button type="submit" class="btn primary">Save figures</button></div></form>') +

      '<div class="cols">' +
      U.section('5S audit scores', '<form id="f5s" class="form">' +
        '<label class="field"><span>Zone</span><select id="zonePick">' + f.zones.map((z, i) =>
          '<option value="' + i + '"' + (i === pick.zone ? ' selected' : '') + '>' + esc(z.zone) + ', ' + esc(z.owner) + '</option>').join('') + '</select></label>' +
        '<div id="zoneFields">' + zoneFields() + '</div>' +
        '<div class="actions"><button type="submit" class="btn primary">Save zone</button></div></form>' +
        '<form id="fPlant5s" class="form sub">' +
        '<h3>Plant 5S score, as audited</h3><div class="row4">' + f.weeks.map((w, i) =>
          '<label class="field"><span>' + esc(w) + ', %</span><input type="number" min="0" max="100" step="1" inputmode="numeric" data-pweek="' + i + '" value="' +
          (M.reported(f.plantScore[i]) ? esc(f.plantScore[i]) : '') + '" placeholder="–"></label>').join('') + '</div>' +
        '<div class="actions"><button type="submit" class="btn">Save plant score</button></div></form>') +

      U.section('Monthly savings', '<form id="fSav" class="form">' +
        '<div class="row2"><label class="field"><span>Stream</span><select id="svStream">' + M.STREAMS.map((s) =>
          '<option value="' + esc(s) + '"' + (s === pick.stream ? ' selected' : '') + '>' + esc(M.STREAM_NAMES[s]) + '</option>').join('') + '</select></label>' +
        '<label class="field"><span>Month</span><select id="svMonth">' + M.MONTHS.map((m, i) =>
          '<option value="' + i + '"' + (i === pick.month ? ' selected' : '') + '>' + m + ' 2026</option>').join('') + '</select></label></div>' +
        '<div id="svFields">' + savingsFields() + '</div>' +
        '<div class="actions"><button type="submit" class="btn primary">Save month</button></div></form>') +
      '</div>' +

      '<div class="cols three">' +
      U.section('Log a waste walk', '<form id="fWw" class="form">' +
        '<label class="field"><span>Department</span><select id="wwDept">' + deptOptions('CI') + '</select></label>' +
        '<label class="field"><span>Date</span><input type="date" id="wwDate" required value="' + today() + '"></label>' +
        '<label class="field"><span>Waste type</span><select id="wwCat">' +
          ['Transport', 'Inventory / WIP', 'Motion / ergonomics', 'Waiting / downtime', 'Overproduction', 'Overprocessing', 'Defects / scrap', 'Skills not used', 'Safety / EHS hazard']
            .map((c) => '<option>' + esc(c) + '</option>').join('') + '</select></label>' +
        '<label class="field"><span>Opportunities found</span><input type="number" id="wwOpps" min="0" step="1" required value="6"></label>' +
        '<label class="field"><span>Observation and action</span><textarea id="wwNote" rows="3" required placeholder="Terminal bins moved closer to the operator"></textarea></label>' +
        '<p class="hint">Adds one completed walk and the opportunities to that department.</p>' +
        '<div class="actions"><button type="submit" class="btn primary">Log walk</button></div></form>') +

      U.section('Add a best practice', '<form id="fBp" class="form">' +
        '<label class="field"><span>Title</span><input type="text" id="bpTitle" required></label>' +
        '<div class="row2"><label class="field"><span>Type</span><select id="bpTypeIn"><option>Good Idea</option><option>Best Practice</option><option>Mandatory Practice</option></select></label>' +
        '<label class="field"><span>Stage</span><select id="bpStageIn"><option>1st Round</option><option>S2-TaskForceVote</option><option>Published</option><option>Terminated</option></select></label></div>' +
        '<div class="row2"><label class="field"><span>Submitted by</span><input type="text" id="bpAuthor" required placeholder="Last name, first name"></label>' +
        '<label class="field"><span>Department</span><select id="bpDeptIn">' + ['Opex', 'Engineering', 'Maintenance', 'Cutting & LP', 'Logistics', 'Quality', 'IT', 'CI', 'EHS', 'Other']
          .map((d) => '<option>' + esc(d) + '</option>').join('') + '</select></label></div>' +
        '<label class="field"><span>Link on the Lear practices site</span><input type="url" id="bpLink" placeholder="https://everyone.lear.com/…"></label>' +
        '<div class="actions"><button type="submit" class="btn primary">Add to register</button></div></form>') +

      U.section('Add a suggestion for approval', '<form id="fSug" class="form">' +
        '<label class="field"><span>Department</span><select id="sugDept">' + ['Assembly', 'Cutting & LP', 'Engineering', 'Logistics', 'Maintenance', 'Quality', 'EHS', 'IT']
          .map((d) => '<option>' + esc(d) + '</option>').join('') + '</select></label>' +
        '<label class="field"><span>Suggestion</span><input type="text" id="sugTitle" required></label>' +
        '<label class="field"><span>Problem</span><textarea id="sugProblem" rows="2" required></textarea></label>' +
        '<label class="field"><span>Proposed future condition</span><textarea id="sugProposal" rows="2"></textarea></label>' +
        '<div class="actions"><button type="submit" class="btn primary">Add suggestion</button></div></form>') +
      '</div>' +

      U.section('Add a purchase requisition line', '<form id="fPr" class="form">' +
        '<div class="row4"><label class="field"><span>Req number</span><input type="text" id="prReq" required inputmode="numeric"></label>' +
        '<label class="field"><span>Item</span><input type="text" id="prItem" required></label>' +
        '<label class="field"><span>Supplier</span><input type="text" id="prSupplier"></label>' +
        '<label class="field"><span>PAR</span><input type="text" id="prPar"></label></div>' +
        '<div class="row4"><label class="field"><span>Amount</span><input type="number" min="0" step="any" id="prAmount" placeholder="Not priced"></label>' +
        '<label class="field"><span>Currency</span><select id="prCur"><option>MAD</option><option>EUR</option><option>USD</option></select></label>' +
        '<label class="field"><span>Approval</span><select id="prAppr"><option>Draft</option><option>Pending Buyer Action</option><option>Done</option><option>Rejected</option></select></label>' +
        '<label class="field"><span>PO number</span><input type="text" id="prPo"></label></div>' +
        '<label class="field"><span>Comment</span><input type="text" id="prComment"></label>' +
        '<div class="actions"><button type="submit" class="btn primary">Add line</button></div></form>') +

      U.section('Backup', '<div class="actions left">' +
        '<button type="button" class="btn" id="btnExport">Export backup</button>' +
        '<label class="btn file"><input type="file" id="fileImport" accept="application/json,.json">Import backup</label>' +
        '<button type="button" class="btn danger" id="btnReset">Reset to workbook figures</button></div>' +
        '<p class="hint">Baseline: ' + esc(M.state.meta.source) + ', extracted ' + U.dateLabel(M.state.meta.extracted) + '.</p>');

    return { html, mount };
  }

  function done(msg) {
    if (!M.persist()) U.toast('Saved for this visit only. This browser is blocking storage.');
    else U.toast(msg);
    window.Opex.app.render({ keepScroll: true });
  }

  function mount(root) {
    const $ = (s) => root.querySelector(s);

    $('#kpiDept').addEventListener('change', (e) => { pick.dept = e.target.value; $('#kpiFields').innerHTML = kpiFields(); });
    $('#fKpi').addEventListener('submit', (e) => {
      e.preventDefault();
      if (pick.dept === 'plant') {
        M.state.plantTargets = M.state.plantTargets || {};
        root.querySelectorAll('[data-plant]').forEach((inp) => {
          if (inp.value === '') delete M.state.plantTargets[inp.dataset.plant];
          else M.state.plantTargets[inp.dataset.plant] = toNum(inp.value);
        });
        M.state.effectiveness = [toNum($('#effA').value), toNum($('#effT').value)];
        done('Saved plant targets');
        return;
      }
      root.querySelectorAll('[data-kpi]').forEach((inp) => {
        const k = inp.dataset.kpi;
        M.state.kpis[k][pick.dept] = M.state.kpis[k][pick.dept] || [0, 0];
        M.state.kpis[k][pick.dept][+inp.dataset.i] = toNum(inp.value);
      });
      done('Saved figures for ' + M.deptName(pick.dept));
    });

    $('#zonePick').addEventListener('change', (e) => { pick.zone = +e.target.value; $('#zoneFields').innerHTML = zoneFields(); });
    $('#f5s').addEventListener('submit', (e) => {
      e.preventDefault();
      const z = M.state.fiveS.zones[pick.zone];
      root.querySelectorAll('[data-week]').forEach((inp) => { z.scores[+inp.dataset.week] = inp.value === '' ? null : toNum(inp.value); });
      z.issues = [...root.querySelectorAll('[data-issue]')].map((i) => i.value.trim()).filter(Boolean);
      done('Saved 5S scores for ' + z.zone);
    });
    $('#fPlant5s').addEventListener('submit', (e) => {
      e.preventDefault();
      root.querySelectorAll('[data-pweek]').forEach((inp) => { M.state.fiveS.plantScore[+inp.dataset.pweek] = inp.value === '' ? null : toNum(inp.value); });
      done('Saved plant 5S score');
    });

    const redrawSav = () => { $('#svFields').innerHTML = savingsFields(); };
    $('#svStream').addEventListener('change', (e) => { pick.stream = e.target.value; redrawSav(); });
    $('#svMonth').addEventListener('change', (e) => { pick.month = +e.target.value; redrawSav(); });
    $('#fSav').addEventListener('submit', (e) => {
      e.preventDefault();
      const s = M.state.savings[pick.stream];
      s.forecast[pick.month] = toNum($('#svF').value);
      s.actual[pick.month] = $('#svA').value === '' ? null : toNum($('#svA').value);
      done('Saved ' + M.STREAM_NAMES[pick.stream] + ' for ' + M.MONTHS[pick.month]);
    });

    $('#fWw').addEventListener('submit', (e) => {
      e.preventDefault();
      const dept = $('#wwDept').value, opps = Math.max(0, Math.round(toNum($('#wwOpps').value)));
      M.state.kpis.wasteWalk[dept][0] = toNum(M.state.kpis.wasteWalk[dept][0]) + 1;
      M.state.kpis.wasteOpp[dept][0] = toNum(M.state.kpis.wasteOpp[dept][0]) + opps;
      M.state.wasteWalkLog = M.state.wasteWalkLog || [];
      M.state.wasteWalkLog.unshift({ date: $('#wwDate').value, dept, category: $('#wwCat').value, note: $('#wwNote').value.trim(), opps });
      done('Logged walk for ' + M.deptName(dept) + ', ' + opps + ' opportunities');
    });

    $('#fBp').addEventListener('submit', (e) => {
      e.preventDefault();
      const stage = $('#bpStageIn').value;
      M.state.bpRegister.unshift({
        title: $('#bpTitle').value.trim(), type: $('#bpTypeIn').value, author: $('#bpAuthor').value.trim(),
        submitted: today(), published: stage === 'Published' ? today() : '', link: U.safeUrl($('#bpLink').value),
        dept: $('#bpDeptIn').value, stage
      });
      done('Added to register');
    });

    $('#fSug').addEventListener('submit', (e) => {
      e.preventDefault();
      M.state.pendingSuggestions = M.state.pendingSuggestions || [];
      M.state.pendingSuggestions.unshift({
        dept: $('#sugDept').value, title: $('#sugTitle').value.trim(),
        problem: $('#sugProblem').value.trim(), proposal: $('#sugProposal').value.trim()
      });
      done('Added suggestion');
    });

    $('#fPr').addEventListener('submit', (e) => {
      e.preventDefault();
      M.state.purchaseReqs = M.state.purchaseReqs || [];
      M.state.purchaseReqs.push({
        req: $('#prReq').value.trim(), item: $('#prItem').value.trim(), supplier: $('#prSupplier').value.trim(), par: $('#prPar').value.trim(),
        amount: $('#prAmount').value === '' ? null : toNum($('#prAmount').value), currency: $('#prCur').value,
        approval: $('#prAppr').value, po: $('#prPo').value.trim(), status: '', comment: $('#prComment').value.trim()
      });
      done('Added line to requisition ' + $('#prReq').value.trim());
    });

    $('#btnExport').addEventListener('click', () => {
      try {
        const blob = new Blob([JSON.stringify(M.state, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'kenitra-opex-backup-' + today() + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        U.toast('Exported backup');
      } catch (err) {
        U.toast('Export is blocked here. Open the app in its own browser tab and try again.');
      }
    });

    $('#fileImport').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        let ok = false;
        try { ok = M.replace(JSON.parse(reader.result)); } catch (err) { ok = false; }
        if (ok) { U.toast('Imported backup ' + file.name); window.Opex.app.render({ keepScroll: true }); }
        else U.toast(file.name + ' is not a backup from this app. Nothing was changed.');
      };
      reader.readAsText(file);
    });

    $('#btnReset').addEventListener('click', () => {
      if (!window.confirm('Replace every edit with the workbook figures? This cannot be undone. Export a backup first if you want to keep your edits.')) return;
      M.reset();
      U.toast('Reset to workbook figures');
      window.Opex.app.render({ keepScroll: true });
    });
  }

  window.Opex.views.update = render;
})();
