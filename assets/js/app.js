// AgentEval Studio — app shell & UI. Scoring lives in evaluator.js, state in store.js.
import { $, $$, esc, uid, debounce, parseList, fmtDate, pct, download, csvCell, scoreClass, clone } from './utils.js';
import { scoreCase, summarize, detectRegressions, mockRespond, normalizeCase, caseHasChecks } from './evaluator.js';
import { barRows, trendSVG, replaySVG } from './charts.js';
import { LIBRARY, loadState, saveState, seedState } from './store.js';
import { perCaseStats, suiteScoreStats, regressionSignificance } from './stats.js';

let state = loadState();
const TITLES = { dashboard: 'Dashboard', suites: 'Test Suites', run: 'Run Evaluation', compare: 'Prompt Version Comparison', history: 'Run History & Regression', library: 'Case Library', data: 'Import / Export', settings: 'Settings' };
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}
function persist() { try { saveState(state); } catch { toast('Browser storage is full or unavailable. Export a backup.'); } }
const suiteById = id => state.suites.find(s => s.id === id);
const sortedRuns = () => [...state.runs].sort((a, b) => new Date(a.date) - new Date(b.date));

/* ---------- Navigation ---------- */
function navigate(view) {
  if (!TITLES[view]) view = 'dashboard';
  $$('.view').forEach(v => v.classList.toggle('active', v.id === `view-${view}`));
  $$('#sideNav .nav-btn').forEach(b => {
    const active = b.dataset.nav === view;
    b.classList.toggle('active', active);
    if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('#crumb').textContent = TITLES[view];
  $('.sidebar').classList.remove('open');
  $('#menuBtn').setAttribute('aria-expanded', 'false');
  renderAll();
}
document.addEventListener('click', e => {
  const nav = e.target.closest('[data-nav]');
  if (nav) { e.preventDefault(); navigate(nav.dataset.nav); }
});
$('#menuBtn').addEventListener('click', () => {
  const open = $('.sidebar').classList.toggle('open');
  $('#menuBtn').setAttribute('aria-expanded', String(open));
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { $('.sidebar').classList.remove('open'); $('#menuBtn').setAttribute('aria-expanded', 'false'); }
});

/* ---------- Shared render helpers ---------- */
function checksSummary(c) {
  const parts = [];
  if (c.contains.length) parts.push(`contains: ${c.contains.join(', ')}`);
  if (c.notContains.length) parts.push(`not-contains: ${c.notContains.join(', ')}`);
  if (c.regex) parts.push(`regex: /${c.regex}/`);
  if (c.exact) parts.push('exact match');
  if (c.jsonValid) parts.push(`valid JSON${c.jsonKeys.length ? ` (keys: ${c.jsonKeys.join(', ')})` : ''}`);
  if (c.minLen) parts.push(`min ${c.minLen} chars`);
  if (c.maxLen) parts.push(`max ${c.maxLen} chars`);
  return parts.join(' · ') || 'No checks defined';
}
function latestRunPerSuite() {
  const map = new Map();
  for (const r of sortedRuns()) map.set(r.suiteId, r);
  return map;
}
function modePill(mode) {
  return mode === 'mock' ? '<span class="pill mock">Mock</span>'
    : mode === 'compare' ? '<span class="pill manual">Comparison</span>'
    : '<span class="pill manual">Manual</span>';
}
function runTable(runs, withActions = false) {
  if (!runs.length) return '<p class="hint">No runs yet. Run an evaluation to create history.</p>';
  return `<table><thead><tr><th>Run</th><th>Suite</th><th>Source</th><th>Pass rate</th><th>Avg score</th><th>Date</th>${withActions ? '<th>Actions</th>' : ''}</tr></thead><tbody>
  ${runs.map(r => `<tr>
    <td><strong>${esc(r.label || 'Evaluation run')}</strong><div class="sub">${r.passed}/${r.total} cases passed</div></td>
    <td>${esc(r.suiteName)}</td><td>${modePill(r.mode)}</td>
    <td class="score ${scoreClass(r.passRate)}">${pct(r.passRate)}</td>
    <td class="score ${scoreClass(r.avgScore)}">${pct(r.avgScore)}</td>
    <td>${esc(fmtDate(r.date))}</td>
    ${withActions ? `<td><div class="row"><button class="small-btn" data-view-run="${r.id}">View</button><button class="small-btn danger" data-delete-run="${r.id}">Delete</button></div></td>` : ''}
  </tr>`).join('')}</tbody></table>`;
}
function resultsHTML(results, heading) {
  const sum = summarize(results);
  return `<div class="summary-band" role="status">
      <div class="kpi"><p class="kpi-label">${esc(heading)}</p><p class="kpi-value ${sum.passRate >= 80 ? 'green' : sum.passRate >= 50 ? 'amber' : ''}">${pct(sum.passRate)}</p><p class="kpi-note">pass rate</p></div>
      <div class="kpi"><p class="kpi-label">Cases passed</p><p class="kpi-value">${sum.passed}/${sum.total}</p><p class="kpi-note">${sum.failed} failed</p></div>
      <div class="kpi"><p class="kpi-label">Average score</p><p class="kpi-value ink">${pct(sum.avgScore)}</p><p class="kpi-note">across all checks</p></div>
      <div class="kpi"><p class="kpi-label">Pass threshold</p><p class="kpi-value">${pct(state.settings.threshold)}</p><p class="kpi-note">of checks per case</p></div>
    </div>
    ${results.map((r, ri) => `<article class="result-card ${r.pass ? 'pass' : 'fail'}">
      <div class="result-head"><h3><span class="exp-id">CASE-${String(ri + 1).padStart(2, '0')}</span> ${esc(r.caseName)}</h3>
        <span class="row"><span class="score ${scoreClass(r.score)}">${pct(r.score)}</span>
        <span class="pill ${r.pass ? 'pass' : 'fail'}">${r.pass ? 'Pass' : 'Fail'}</span></span></div>
      <p class="hint">Input: ${esc(r.input)}</p>
      <div class="response-box">${esc(r.response) || '<em>(empty response)</em>'}</div>
      <ul class="check-list">${r.checks.map(c => `<li><span class="${c.pass ? 'ok' : 'no'}" aria-hidden="true">${c.pass ? '✓' : '✗'}</span><span>${esc(c.label)}${c.detail ? ` <span class="detail">— ${esc(c.detail)}</span>` : ''}</span></li>`).join('')}</ul>
    </article>`).join('')}`;
}
function executeSuite(suite, responses, { label, mode, prompt }) {
  const results = suite.cases.map((tc, i) => {
    const response = responses[i] ?? '';
    const s = scoreCase(tc, response, state.settings.threshold);
    return { caseId: tc.id, caseName: tc.name, input: tc.input, response, score: s.score, pass: s.pass, checks: s.checks };
  });
  const run = {
    id: uid('run'), suiteId: suite.id, suiteName: suite.name,
    label: label || 'Evaluation run', mode, prompt: prompt || '',
    date: new Date().toISOString(), ...summarize(results), results
  };
  state.runs.push(run);
  replayIndex = null; // replay follows the newest run
  persist();
  return run;
}

/* ---------- Run replay timeline ----------
   Scrub or play through every recorded run in order. The figure inks in
   run by run (CSS draws the line); the margin note states what changed. */
let replayIndex = null;   // null = follow the latest run
let replayTimer = null;
const replayRuns = () => sortedRuns();
function stopReplay() {
  if (replayTimer) { clearInterval(replayTimer); replayTimer = null; }
  const btn = $('#replayPlay');
  if (btn) btn.textContent = 'Play';
}
function renderReplay() {
  const runs = replayRuns();
  const scrub = $('#replayScrub'), play = $('#replayPlay');
  if (!scrub || !play) return;
  if (!runs.length) {
    stopReplay();
    scrub.max = 0; scrub.value = 0; scrub.disabled = true; play.disabled = true;
    $('#replayReadout').textContent = 'no runs yet';
    $('#replayChart').innerHTML = replaySVG([], 0);
    $('#replayNote').innerHTML = '<span class="note-tag">Margin note</span>Nothing recorded yet. Run one evaluation and this page starts filling in.';
    return;
  }
  scrub.disabled = false; play.disabled = false;
  scrub.max = runs.length - 1;
  if (replayIndex === null || replayIndex > runs.length - 1) replayIndex = runs.length - 1;
  scrub.value = replayIndex;
  const run = runs[replayIndex];
  const prev = replayIndex > 0 ? runs[replayIndex - 1] : null;
  $('#replayReadout').textContent = `run ${replayIndex + 1} / ${runs.length}`;
  $('#replayChart').innerHTML = replaySVG(
    runs.map(r => ({ label: `${r.suiteName} · ${fmtDate(r.date)}`, value: r.passRate })),
    replayIndex);
  let note;
  if (!prev) {
    note = `First entry in the notebook: “${esc(run.label)}” on ${esc(run.suiteName)}, ${pct(run.passRate)} of cases passed (${run.passed}/${run.total}), source: ${esc(run.mode)}.`;
  } else {
    const d = run.passRate - prev.passRate;
    const move = d === 0
      ? 'Same pass rate as the run before it — nothing moved.'
      : d > 0
        ? `<span class="rise">Up ${d} points</span> from the previous run (${pct(prev.passRate)} → ${pct(run.passRate)}).`
        : `<span class="drop">Down ${Math.abs(d)} points</span> from the previous run (${pct(prev.passRate)} → ${pct(run.passRate)})${Math.abs(d) >= state.settings.regressionDrop ? ' — that crosses your regression alert line, read the failing checks before shipping.' : '.'}`;
    note = `“${esc(run.label)}” on ${esc(run.suiteName)}, ${esc(fmtDate(run.date))}, source: ${esc(run.mode)}. ${move} ${run.passed}/${run.total} cases passed.`;
  }
  $('#replayNote').innerHTML = `<span class="note-tag">Margin note · run ${replayIndex + 1}</span>${note}`;
}
$('#replayScrub').addEventListener('input', e => {
  stopReplay();
  replayIndex = Number(e.target.value);
  renderReplay();
});
$('#replayPlay').addEventListener('click', () => {
  const runs = replayRuns();
  if (!runs.length) return;
  if (replayTimer) { stopReplay(); return; }
  // Restart from the first run when already at the end.
  if (replayIndex === null || replayIndex >= runs.length - 1) replayIndex = 0;
  renderReplay();
  if (runs.length === 1) return;
  $('#replayPlay').textContent = 'Pause';
  replayTimer = setInterval(() => {
    if (replayIndex >= runs.length - 1) { stopReplay(); return; }
    replayIndex += 1;
    renderReplay();
    if (replayIndex >= runs.length - 1) stopReplay();
  }, 950);
});

/* ---------- Dashboard ---------- */
function renderDashboard() {
  const runs = sortedRuns();
  const latest = [...latestRunPerSuite().values()];
  const avgLatest = latest.length ? Math.round(latest.reduce((s, r) => s + r.passRate, 0) / latest.length) : 0;
  const totalCases = state.suites.reduce((s, x) => s + x.cases.length, 0);
  const regressions = detectRegressions(state.runs, state.settings.regressionDrop);
  $('#kpiGrid').innerHTML = `
    <div class="kpi"><p class="kpi-label">Test suites</p><p class="kpi-value ink">${state.suites.length}</p><p class="kpi-note">${totalCases} test cases total</p></div>
    <div class="kpi"><p class="kpi-label">Evaluation runs</p><p class="kpi-value">${state.runs.length}</p><p class="kpi-note">${state.runs.filter(r => r.mode === 'mock').length} mock · ${state.runs.filter(r => r.mode !== 'mock').length} manual/compare</p></div>
    <div class="kpi"><p class="kpi-label">Latest avg pass rate</p><p class="kpi-value ${avgLatest >= 80 ? 'green' : avgLatest >= 50 ? 'amber' : ''}">${latest.length ? pct(avgLatest) : '—'}</p><p class="kpi-note">across suites with runs</p></div>
    <div class="kpi"><p class="kpi-label">Regression alerts</p><p class="kpi-value ${regressions.length ? 'amber' : 'green'}">${regressions.length}</p><p class="kpi-note">drop ≥ ${state.settings.regressionDrop} points</p></div>`;
  $('#chartSuites').innerHTML = barRows(
    state.suites.map(s => { const r = latestRunPerSuite().get(s.id); return r ? { label: s.name, value: r.passRate } : null; }).filter(Boolean),
    'No runs yet — run an evaluation first.');
  $('#chartTrend').innerHTML = trendSVG(runs.slice(-12).map(r => ({ label: `${r.suiteName} · ${fmtDate(r.date)}`, value: r.passRate })));
  $('#recentRuns').innerHTML = runTable([...runs].reverse().slice(0, 5));
  renderReplay();
  const badge = $('#badgeRegressions');
  badge.hidden = regressions.length === 0;
  badge.textContent = regressions.length;
  $('#badgeSuites').textContent = state.suites.length;
}

/* ---------- Suites & cases ---------- */
function allTags() { return [...new Set(state.suites.flatMap(s => s.tags || []))].sort(); }
function renderSuites() {
  const q = $('#suiteSearch').value.trim().toLowerCase();
  const tag = $('#suiteTagFilter').value;
  const tagSel = $('#suiteTagFilter');
  const current = tagSel.value;
  tagSel.innerHTML = '<option value="all">All tags</option>' + allTags().map(t => `<option ${t === current ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const list = state.suites.filter(s =>
    (tag === 'all' || (s.tags || []).includes(tag)) &&
    (!q || `${s.name} ${s.description} ${(s.tags || []).join(' ')}`.toLowerCase().includes(q)));
  $('#suiteEmpty').hidden = state.suites.length !== 0;
  $('#suiteList').innerHTML = list.map((s, si) => {
    const latest = latestRunPerSuite().get(s.id);
    return `<article class="suite-card">
      <div class="suite-head"><div>
        <span class="exp-id">EXP-${String(si + 1).padStart(3, '0')}</span>
        <h3>${esc(s.name)} ${s.sample ? '<span class="pill sample">Sample</span>' : ''}</h3>
        <p>${esc(s.description || 'No description.')}</p>
        ${s.prompt ? `<p class="hint">Prompt under test: ${esc(s.prompt)}</p>` : ''}
        <div class="tags">${(s.tags || []).map(t => `<span>${esc(t)}</span>`).join('')}</div>
      </div>
      <div class="row">
        ${latest ? `<span class="pill ${latest.passRate >= 80 ? 'pass' : 'fail'}">Latest ${pct(latest.passRate)}</span>` : '<span class="pill">No runs</span>'}
        <button class="small-btn" data-run-suite="${s.id}">Run</button>
        <button class="small-btn" data-edit-suite="${s.id}">Edit</button>
        <button class="small-btn" data-duplicate-suite="${s.id}">Duplicate</button>
        <button class="small-btn danger" data-delete-suite="${s.id}">Delete</button>
      </div></div>
      <p class="hint">${s.cases.length} test case${s.cases.length === 1 ? '' : 's'}</p>
      ${s.cases.map(c => `<div class="case-row"><div>
          <h4>${esc(c.name)}</h4>
          <p>${esc(c.input)}</p>
          <p class="checks-line">Checks — ${esc(checksSummary(c))}</p>
        </div><div class="row">
          <button class="small-btn" data-edit-case="${s.id}:${c.id}">Edit</button>
          <button class="small-btn danger" data-delete-case="${s.id}:${c.id}">Delete</button>
        </div></div>`).join('') || '<p class="hint">No cases yet. Add the first test case.</p>'}
      <div class="row"><button class="btn btn-ghost" data-add-case="${s.id}">+ Add test case</button></div>
    </article>`;
  }).join('') || (state.suites.length ? '<div class="empty panel"><h3>No suites match</h3><p>Change the search or tag filter.</p></div>' : '');
}
function openSuiteForm(suite = null) {
  $('#suiteForm').hidden = false;
  $('#suiteFormTitle').textContent = suite ? 'Edit test suite' : 'New test suite';
  $('#suId').value = suite?.id || '';
  $('#suName').value = suite?.name || '';
  $('#suTags').value = (suite?.tags || []).join(', ');
  $('#suDesc').value = suite?.description || '';
  $('#suPrompt').value = suite?.prompt || '';
  $('#suiteError').hidden = true;
  $('#suName').focus();
  $('#suiteForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('#addSuiteBtn').addEventListener('click', () => openSuiteForm());
$('#emptyAddSuite').addEventListener('click', () => openSuiteForm());
$('#cancelSuite').addEventListener('click', () => { $('#suiteForm').hidden = true; });
$('#suiteForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('#suName').value.trim();
  if (!name) { const er = $('#suiteError'); er.textContent = 'Suite name is required.'; er.hidden = false; return; }
  const data = { name, tags: parseList($('#suTags').value), description: $('#suDesc').value.trim(), prompt: $('#suPrompt').value.trim() };
  const id = $('#suId').value;
  if (id) Object.assign(suiteById(id), data);
  else state.suites.push({ id: uid('suite'), cases: [], ...data });
  persist(); $('#suiteForm').hidden = true; renderAll();
  toast(id ? 'Suite updated.' : 'Suite created. Now add test cases.');
});
function openCaseForm(suite, testCase = null) {
  $('#caseForm').hidden = false;
  $('#caseFormTitle').textContent = testCase ? 'Edit test case' : 'Add test case';
  $('#caseSuiteLabel').textContent = `Suite: ${suite.name}`;
  $('#caSuiteId').value = suite.id;
  $('#caId').value = testCase?.id || '';
  $('#caName').value = testCase?.name || '';
  $('#caTags').value = (testCase?.tags || []).join(', ');
  $('#caInput').value = testCase?.input || '';
  $('#caContains').value = (testCase?.contains || []).join('\n');
  $('#caNotContains').value = (testCase?.notContains || []).join('\n');
  $('#caRegex').value = testCase?.regex || '';
  $('#caExact').value = testCase?.exact || '';
  $('#caJson').checked = Boolean(testCase?.jsonValid);
  $('#caJsonKeys').value = (testCase?.jsonKeys || []).join(', ');
  $('#caMinLen').value = testCase?.minLen || '';
  $('#caMaxLen').value = testCase?.maxLen || '';
  $('#caseError').hidden = true;
  $('#caName').focus();
  $('#caseForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('#cancelCase').addEventListener('click', () => { $('#caseForm').hidden = true; });
$('#caseForm').addEventListener('submit', e => {
  e.preventDefault();
  const suite = suiteById($('#caSuiteId').value);
  const err = $('#caseError');
  const data = normalizeCase({
    id: $('#caId').value || undefined,
    name: $('#caName').value.trim(), input: $('#caInput').value.trim(),
    tags: $('#caTags').value, contains: $('#caContains').value, notContains: $('#caNotContains').value,
    regex: $('#caRegex').value.trim(), exact: $('#caExact').value,
    jsonValid: $('#caJson').checked, jsonKeys: $('#caJsonKeys').value,
    minLen: $('#caMinLen').value, maxLen: $('#caMaxLen').value
  }, uid);
  if (!suite || !data.name || !data.input) { err.textContent = 'Case name and input prompt are required.'; err.hidden = false; return; }
  if (!caseHasChecks(data)) { err.textContent = 'Add at least one check (contains, regex, JSON, length, exact…).'; err.hidden = false; return; }
  if (data.regex) { try { new RegExp(data.regex); } catch (ex) { err.textContent = `Regex is invalid: ${ex.message}`; err.hidden = false; return; } }
  const idx = suite.cases.findIndex(c => c.id === data.id);
  if (idx >= 0) suite.cases[idx] = data; else suite.cases.push(data);
  persist(); $('#caseForm').hidden = true; renderAll();
  toast('Test case saved.');
});
$('#suiteSearch').addEventListener('input', debounce(renderSuites));
$('#suiteTagFilter').addEventListener('change', renderSuites);

/* Suite/case actions (event delegation) */
document.addEventListener('click', e => {
  const btn = e.target.closest('button'); if (!btn) return;
  const d = btn.dataset;
  if (d.editSuite) openSuiteForm(suiteById(d.editSuite));
  else if (d.duplicateSuite) {
    const copy = clone(suiteById(d.duplicateSuite));
    copy.id = uid('suite'); copy.name += ' (copy)'; copy.sample = false;
    copy.cases = copy.cases.map(c => ({ ...c, id: uid('case') }));
    state.suites.push(copy); persist(); renderAll(); toast('Suite duplicated.');
  } else if (d.deleteSuite) {
    const s = suiteById(d.deleteSuite);
    if (confirm(`Delete suite “${s.name}” and its ${s.cases.length} cases? Past runs stay in history.`)) {
      state.suites = state.suites.filter(x => x.id !== s.id); persist(); renderAll(); toast('Suite deleted.');
    }
  } else if (d.addCase) openCaseForm(suiteById(d.addCase));
  else if (d.editCase) { const [sid, cid] = d.editCase.split(':'); const s = suiteById(sid); openCaseForm(s, s.cases.find(c => c.id === cid)); }
  else if (d.deleteCase) {
    const [sid, cid] = d.deleteCase.split(':'); const s = suiteById(sid);
    if (confirm('Delete this test case?')) { s.cases = s.cases.filter(c => c.id !== cid); persist(); renderAll(); toast('Case deleted.'); }
  } else if (d.runSuite) {
    navigate('run'); $('#runSuite').value = d.runSuite; renderRunCases();
  } else if (d.cloneLibrary) {
    const lib = LIBRARY.find(l => l.id === d.cloneLibrary);
    const copy = clone(lib); copy.id = uid('suite'); copy.sample = true;
    copy.cases = copy.cases.map(c => ({ ...c, id: uid('case') }));
    state.suites.push(copy); persist(); renderAll();
    toast(`“${lib.name}” added to your suites.`);
    navigate('suites');
  } else if (d.viewRun) {
    const run = state.runs.find(r => r.id === d.viewRun);
    if (run) {
      $('#runDetail').innerHTML = `<article class="panel"><div class="panel-head"><h3>${esc(run.label)}</h3>${modePill(run.mode)}</div>
        <p class="hint">${esc(run.suiteName)} · ${esc(fmtDate(run.date))}${run.prompt ? ` · Prompt: ${esc(run.prompt)}` : ''}</p>
        ${resultsHTML(run.results, 'Pass rate')}</article>`;
      $('#runDetail').scrollIntoView({ behavior: 'smooth' });
    }
  } else if (d.deleteRun) {
    if (confirm('Delete this run from history?')) {
      state.runs = state.runs.filter(r => r.id !== d.deleteRun);
      $('#runDetail').innerHTML = ''; persist(); renderAll(); toast('Run deleted.');
    }
  }
});

/* ---------- Run evaluation ---------- */
function fillSuiteSelect(sel, keepValue = true) {
  const current = keepValue ? sel.value : '';
  sel.innerHTML = state.suites.length
    ? state.suites.map(s => `<option value="${s.id}">${esc(s.name)} (${s.cases.length} cases)</option>`).join('')
    : '<option value="">No suites — create one first</option>';
  if (current && suiteById(current)) sel.value = current;
}
const runMode = () => document.querySelector('input[name="runMode"]:checked').value;
function renderRunCases() {
  const suite = suiteById($('#runSuite').value);
  $('#mockNotice').hidden = runMode() !== 'mock';
  if (!suite) { $('#runCases').innerHTML = '<div class="empty panel"><h3>No suite selected</h3><p>Create a suite or clone one from the library.</p></div>'; return; }
  if (!suite.cases.length) { $('#runCases').innerHTML = '<div class="empty panel"><h3>This suite has no cases</h3><p>Add test cases in Test Suites first.</p></div>'; return; }
  $('#runCases').innerHTML = suite.cases.map((c, i) => `<article class="panel">
      <div class="panel-head"><h3>${i + 1}. ${esc(c.name)}</h3><span class="hint">${esc(checksSummary(c))}</span></div>
      <p class="hint">Input prompt</p><div class="response-box">${esc(c.input)}</div>
      ${runMode() === 'manual'
        ? `<label>Model response (paste real output)<textarea class="manual-response mono-area" data-index="${i}" rows="4" placeholder="Paste the response you got from your model/agent for this input…"></textarea></label>`
        : `<p class="hint">Mock response will be generated locally when you run. <span class="pill mock">Mock</span></p><div class="response-box mock-preview" data-index="${i}" hidden></div>`}
    </article>`).join('');
}
$('#runSuite').addEventListener('change', renderRunCases);
$$('input[name="runMode"]').forEach(r => r.addEventListener('change', renderRunCases));
$('#fillMockPreview').addEventListener('click', () => {
  const suite = suiteById($('#runSuite').value);
  if (!suite) return;
  if (runMode() !== 'mock') { toast('Switch to mock mode to preview mock responses.'); return; }
  $$('.mock-preview').forEach((el, i) => { el.hidden = false; el.textContent = mockRespond(suite.cases[i], suite.prompt); });
});
$('#executeRun').addEventListener('click', () => {
  const suite = suiteById($('#runSuite').value);
  const err = $('#runError');
  if (!suite || !suite.cases.length) { err.textContent = 'Select a suite with at least one test case.'; err.hidden = false; return; }
  err.hidden = true;
  const mode = runMode();
  const responses = mode === 'mock'
    ? suite.cases.map(c => mockRespond(c, suite.prompt))
    : suite.cases.map((_, i) => $(`.manual-response[data-index="${i}"]`)?.value || '');
  if (mode === 'manual' && responses.every(r => !r.trim())) {
    err.textContent = 'Paste at least one model response, or switch to the mock responder.'; err.hidden = false; return;
  }
  const run = executeSuite(suite, responses, {
    label: $('#runLabel').value.trim() || `${suite.name} — ${mode === 'mock' ? 'mock run' : 'manual run'}`,
    mode, prompt: suite.prompt
  });
  $('#runResults').innerHTML = `<h3>Results ${mode === 'mock' ? '<span class="pill mock">Mock responses</span>' : '<span class="pill manual">Manual responses</span>'}</h3>` + resultsHTML(run.results, 'Pass rate');
  $('#runResults').scrollIntoView({ behavior: 'smooth' });
  renderDashboard(); renderHistory();
  toast(`Run complete: ${run.passed}/${run.total} cases passed (${pct(run.passRate)}).`);
});

/* ---------- Comparison ---------- */
const cmpMode = () => document.querySelector('input[name="cmpMode"]:checked').value;
function renderCmpManual() {
  const suite = suiteById($('#cmpSuite').value);
  if (cmpMode() !== 'manual' || !suite) { $('#cmpManual').innerHTML = ''; return; }
  $('#cmpManual').innerHTML = suite.cases.map((c, i) => `<article class="panel">
      <h3>${i + 1}. ${esc(c.name)}</h3><div class="response-box">${esc(c.input)}</div>
      <div class="form-grid">
        <label>Response with Prompt v1<textarea class="cmp-a mono-area" data-index="${i}" rows="4"></textarea></label>
        <label>Response with Prompt v2<textarea class="cmp-b mono-area" data-index="${i}" rows="4"></textarea></label>
      </div></article>`).join('');
}
$('#cmpSuite').addEventListener('change', renderCmpManual);
$$('input[name="cmpMode"]').forEach(r => r.addEventListener('change', renderCmpManual));
$('#executeCompare').addEventListener('click', () => {
  const suite = suiteById($('#cmpSuite').value);
  const err = $('#cmpError');
  if (!suite || !suite.cases.length) { err.textContent = 'Select a suite with test cases.'; err.hidden = false; return; }
  err.hidden = true;
  const promptA = $('#cmpPromptA').value, promptB = $('#cmpPromptB').value;
  const mode = cmpMode();
  const respA = mode === 'mock' ? suite.cases.map(c => mockRespond(c, promptA))
    : suite.cases.map((_, i) => $(`.cmp-a[data-index="${i}"]`)?.value || '');
  const respB = mode === 'mock' ? suite.cases.map(c => mockRespond(c, promptB))
    : suite.cases.map((_, i) => $(`.cmp-b[data-index="${i}"]`)?.value || '');
  const runA = executeSuite(suite, respA, { label: `${suite.name} — Prompt v1 (${mode})`, mode: 'compare', prompt: promptA });
  const runB = executeSuite(suite, respB, { label: `${suite.name} — Prompt v2 (${mode})`, mode: 'compare', prompt: promptB });
  const diff = runB.passRate - runA.passRate;
  const verdict = diff > 0 ? `Prompt v2 is better by ${diff} points on this suite.`
    : diff < 0 ? `Prompt v1 is better by ${Math.abs(diff)} points on this suite.`
    : 'Both prompts score the same pass rate on this suite. Check average score and per-case diffs.';
  $('#cmpResults').innerHTML = `
    <div class="summary-band">
      <div class="kpi"><p class="kpi-label">Prompt v1 pass rate</p><p class="kpi-value">${pct(runA.passRate)}</p><p class="kpi-note">${runA.passed}/${runA.total} cases · avg ${pct(runA.avgScore)}</p></div>
      <div class="kpi"><p class="kpi-label">Prompt v2 pass rate</p><p class="kpi-value ink">${pct(runB.passRate)}</p><p class="kpi-note">${runB.passed}/${runB.total} cases · avg ${pct(runB.avgScore)}</p></div>
      <div class="kpi"><p class="kpi-label">Difference (v2 − v1)</p><p class="kpi-value ${diff > 0 ? 'green' : diff < 0 ? 'amber' : ''}">${diff > 0 ? '+' : ''}${diff} pts</p><p class="kpi-note">${mode === 'mock' ? 'mock responses' : 'manual responses'}</p></div>
      <div class="kpi"><p class="kpi-label">Verdict</p><p class="kpi-note">${esc(verdict)}</p></div>
    </div>
    <article class="panel"><h3>Score by case</h3>
      ${barRows(suite.cases.flatMap((c, i) => [
        { label: `${c.name} · v1`, value: runA.results[i].score },
        { label: `${c.name} · v2`, value: runB.results[i].score }
      ]))}
    </article>
    <article class="panel table-wrap"><h3>Per-case diff</h3>
      <table><thead><tr><th>Case</th><th>v1 score</th><th>v2 score</th><th>Diff</th><th>v1</th><th>v2</th></tr></thead><tbody>
      ${suite.cases.map((c, i) => { const a = runA.results[i], b = runB.results[i], d = b.score - a.score; return `<tr>
        <td><strong>${esc(c.name)}</strong></td>
        <td class="score ${scoreClass(a.score)}">${pct(a.score)}</td>
        <td class="score ${scoreClass(b.score)}">${pct(b.score)}</td>
        <td class="${d > 0 ? 'delta-up' : d < 0 ? 'delta-down' : 'delta-flat'}">${d > 0 ? '+' : ''}${d}</td>
        <td><span class="pill ${a.pass ? 'pass' : 'fail'}">${a.pass ? 'Pass' : 'Fail'}</span></td>
        <td><span class="pill ${b.pass ? 'pass' : 'fail'}">${b.pass ? 'Pass' : 'Fail'}</span></td></tr>`; }).join('')}
      </tbody></table>
      <p class="hint">Both runs were saved to History &amp; Regression. ${mode === 'mock' ? 'Mock mode shows workflow movement only — verify with real model responses before deciding.' : ''}</p>
    </article>`;
  $('#cmpResults').scrollIntoView({ behavior: 'smooth' });
  renderDashboard(); renderHistory();
  toast(verdict);
});

/* ---------- History ---------- */
function renderHistory() {
  const regressions = detectRegressions(state.runs, state.settings.regressionDrop);
  $('#regressionAlerts').innerHTML = regressions.map(a => `<div class="alert-box" role="alert">
    <strong>Regression alert:</strong> “${esc(a.suiteName)}” dropped ${a.drop} points —
    ${pct(a.prev.passRate)} (${esc(fmtDate(a.prev.date))}) → ${pct(a.latest.passRate)} (${esc(fmtDate(a.latest.date))}).
    Open the latest run below and read the failing checks before shipping the prompt change.</div>`).join('');
  $('#historyTrend').innerHTML = trendSVG(sortedRuns().slice(-16).map(r => ({ label: `${r.suiteName} · ${fmtDate(r.date)}`, value: r.passRate })));
  const sel = $('#histSuiteFilter');
  const cur = sel.value;
  sel.innerHTML = '<option value="all">All suites</option>' + [...new Map(state.runs.map(r => [r.suiteId, r.suiteName])).entries()]
    .map(([id, name]) => `<option value="${id}" ${id === cur ? 'selected' : ''}>${esc(name)}</option>`).join('');
  const mode = $('#histModeFilter').value;
  const runs = [...sortedRuns()].reverse().filter(r =>
    (sel.value === 'all' || r.suiteId === sel.value) && (mode === 'all' || r.mode === mode));
  $('#historyEmpty').hidden = state.runs.length !== 0;
  $('#historyTable').innerHTML = state.runs.length ? runTable(runs, true) : '';
  $('#historyTable').hidden = state.runs.length === 0;
  renderStats();
}
$('#histSuiteFilter').addEventListener('change', renderHistory);
$('#histModeFilter').addEventListener('change', renderHistory);


/* ---------- Flakiness & statistical regression ---------- */
function renderStats() {
  const sel = $('#statsSuite');
  const suiteIds = [...new Map(state.runs.map(r => [r.suiteId, r.suiteName])).entries()];
  const cur = sel.value;
  sel.innerHTML = suiteIds.length
    ? suiteIds.map(([id, name]) => `<option value="${id}" ${id === cur ? 'selected' : ''}>${esc(name)}</option>`).join('')
    : '<option value="">No runs yet</option>';
  const suiteId = sel.value;
  if (!suiteId) {
    $('#statsSummary').innerHTML = '<p class="hint">Run an evaluation at least twice to see stability statistics.</p>';
    $('#statsSignificance').innerHTML = '';
    $('#flakyTable').innerHTML = '';
    return;
  }
  const ss = suiteScoreStats(state.runs, suiteId);
  const sig = regressionSignificance(state.runs, suiteId);
  const cases = perCaseStats(state.runs, suiteId);
  const flaky = cases.filter(c => c.flakinessScore >= 25 && c.appearances >= 3);
  $('#statsSummary').innerHTML = `<div class="summary-band">
    <div class="kpi"><p class="kpi-label">Runs analysed</p><p class="kpi-value ink">${ss.runCount}</p><p class="kpi-note">${ss.smallSample ? 'small sample — interpret carefully' : 'reasonable sample'}</p></div>
    <div class="kpi"><p class="kpi-label">Mean pass rate</p><p class="kpi-value">${ss.meanPassRate}%</p><p class="kpi-note">± ${ss.stddevPassRate} pts stddev</p></div>
    <div class="kpi"><p class="kpi-label">Range</p><p class="kpi-value">${ss.minPassRate}–${ss.maxPassRate}%</p><p class="kpi-note">latest ${ss.latestPassRate}%</p></div>
    <div class="kpi"><p class="kpi-label">Flaky cases</p><p class="kpi-value ${flaky.length ? 'amber' : 'green'}">${flaky.length}</p><p class="kpi-note">flip rate ≥ 25%, seen ≥ 3×</p></div>
  </div>`;
  $('#statsSignificance').innerHTML = sig.available
    ? `<div class="alert-box" role="note"><strong>Regression significance (latest vs previous run):</strong>
       ${sig.prevPassRate}% → ${sig.latestPassRate}% (${sig.deltaPoints > 0 ? '+' : ''}${sig.deltaPoints} pts, z = ${sig.z}).
       ${esc(sig.note)}</div>`
    : `<p class="hint">${esc(sig.note)}</p>`;
  $('#flakyTable').innerHTML = cases.length ? `<table>
    <thead><tr><th>Case</th><th>Seen</th><th>Pass rate</th><th>Mean score ± stddev</th><th>Flips</th><th>Flakiness</th><th>Stability</th><th>Last</th></tr></thead>
    <tbody>${cases.map(c => `<tr>
      <td><strong>${esc(c.caseName)}</strong></td>
      <td>${c.appearances}×</td>
      <td class="score ${scoreClass(c.passRate)}">${pct(c.passRate)}</td>
      <td>${c.meanScore}% ± ${c.stddevScore}</td>
      <td>${c.flips}</td>
      <td><div class="bar-row"><div class="bar-track"><div class="bar-fill ${c.flakinessScore >= 50 ? 'low' : c.flakinessScore >= 25 ? 'mid' : ''}" style="width:${c.flakinessScore}%"></div></div><span class="bar-num">${c.flakinessScore}</span></div></td>
      <td><span class="pill ${c.classification === 'stable' ? 'pass' : c.classification.includes('flaky') ? 'fail' : ''}">${esc(c.classification)}</span></td>
      <td><span class="pill ${c.lastOutcome === 'pass' ? 'pass' : 'fail'}">${esc(c.lastOutcome)}</span></td>
    </tr>`).join('')}</tbody></table>
    <p class="hint">Flaky cases usually mean a borderline prompt, an ambiguous case, or a too-strict rule — read the actual responses before changing thresholds.</p>`
    : '<p class="hint">No case results for this suite yet.</p>';
}
$('#statsSuite').addEventListener('change', renderStats);

/* ---------- Library ---------- */
function renderLibrary() {
  $('#libraryGrid').innerHTML = LIBRARY.map((lib, li) => `<article class="card">
    <span class="exp-id">LIB-${String(li + 1).padStart(2, '0')}</span>
    <div class="row"><h3>${esc(lib.name)}</h3><span class="pill sample">Sample</span></div>
    <p>${esc(lib.description)}</p>
    <p class="hint">${lib.cases.length} cases · Prompt: ${esc(lib.prompt)}</p>
    <div class="tags">${lib.tags.map(t => `<span>${esc(t)}</span>`).join('')}</div>
    <ul class="rule-list">${lib.cases.map(c => `<li>${esc(c.name)}</li>`).join('')}</ul>
    <div class="row"><button class="btn btn-accent" data-clone-library="${lib.id}">Add to my suites</button></div>
  </article>`).join('');
}

/* ---------- Import / Export ---------- */
$('#exportJson').addEventListener('click', () => {
  download('agenteval-studio-export.json', JSON.stringify({ app: 'agenteval-studio', exportedAt: new Date().toISOString(), ...state }, null, 2));
  toast('JSON export downloaded.');
});
$('#exportCsv').addEventListener('click', () => {
  const rows = [['run_id', 'date', 'suite', 'label', 'mode', 'case', 'score', 'pass', 'checks_passed', 'checks_total']];
  for (const r of sortedRuns()) for (const res of r.results) {
    rows.push([r.id, r.date, r.suiteName, r.label, r.mode, res.caseName, res.score, res.pass ? 'pass' : 'fail',
      res.checks.filter(c => c.pass).length, res.checks.length]);
  }
  download('agenteval-results.csv', rows.map(row => row.map(csvCell).join(',')).join('\n'), 'text/csv');
  toast('Results CSV downloaded.');
});
$('#importFile').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  const status = $('#importStatus');
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.suites) || !Array.isArray(data.runs)) throw new Error('File does not look like an AgentEval Studio export (suites/runs arrays missing).');
    if (!confirm(`Import ${data.suites.length} suites and ${data.runs.length} runs? This replaces current data.`)) { status.textContent = 'Import cancelled.'; return; }
    state = {
      version: 1,
      suites: data.suites.map(s => ({ ...s, cases: (s.cases || []).map(c => normalizeCase(c, uid)) })),
      runs: data.runs,
      settings: { threshold: 100, regressionDrop: 10, ...(data.settings || {}) }
    };
    persist(); renderAll(); syncSettingsForm();
    status.textContent = 'Import complete.';
    toast('Data imported.');
  } catch (ex) {
    status.textContent = `Import failed: ${ex.message}`;
  } finally { e.target.value = ''; }
});
$('#importSuiteBtn').addEventListener('click', () => {
  const status = $('#importSuiteStatus');
  try {
    const raw = JSON.parse($('#importSuiteText').value);
    if (!raw.name || !Array.isArray(raw.cases)) throw new Error('Suite JSON needs "name" and a "cases" array.');
    const suite = {
      id: uid('suite'), name: String(raw.name), description: String(raw.description || ''),
      prompt: String(raw.prompt || ''), tags: parseList(Array.isArray(raw.tags) ? raw.tags.join(',') : raw.tags),
      cases: raw.cases.map(c => normalizeCase(c, uid))
    };
    state.suites.push(suite); persist(); renderAll();
    status.textContent = `Suite “${suite.name}” added with ${suite.cases.length} cases.`;
    toast('Suite imported.');
  } catch (ex) { status.textContent = `Could not import suite: ${ex.message}`; }
});

/* ---------- Settings ---------- */
function syncSettingsForm() {
  $('#sThreshold').value = state.settings.threshold;
  $('#sRegressionDrop').value = state.settings.regressionDrop;
}
$('#settingsForm').addEventListener('submit', e => {
  e.preventDefault();
  state.settings.threshold = Math.min(100, Math.max(1, Number($('#sThreshold').value) || 100));
  state.settings.regressionDrop = Math.min(100, Math.max(1, Number($('#sRegressionDrop').value) || 10));
  persist(); renderAll(); toast('Settings saved. New runs will use these values.');
});
$('#resetDemo').addEventListener('click', () => {
  if (!confirm('Reset to sample suites and example runs? Your changes will be removed.')) return;
  state = seedState(); persist(); syncSettingsForm();
  $('#runResults').innerHTML = ''; $('#cmpResults').innerHTML = ''; $('#runDetail').innerHTML = '';
  renderAll(); toast('Sample data restored.');
});

/* ---------- Render all ---------- */
function renderAll() {
  renderDashboard();
  renderSuites();
  fillSuiteSelect($('#runSuite'));
  fillSuiteSelect($('#cmpSuite'));
  renderRunCases();
  renderCmpManual();
  renderHistory();
  renderLibrary();
}
syncSettingsForm();
if (!$('#cmpPromptA').value) $('#cmpPromptA').value = 'Answer the user question.';
renderAll();

/* ---------- Premium motion layer (visual only, no logic change) ---------- */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sidebar = document.querySelector('.sidebar');
  addEventListener('scroll', () => sidebar?.classList.toggle('scrolled', scrollY > 24), { passive: true });
  document.documentElement.classList.add('js-reveal');
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('.reveal').forEach((el, i) => { el.style.transitionDelay = `${Math.min(i % 4, 3) * 90}ms`; io.observe(el); });
  setTimeout(() => document.querySelectorAll('.reveal:not(.in)').forEach(el => { if (el.getBoundingClientRect().top < innerHeight) el.classList.add('in'); }), 1600);
  if (reduced || !matchMedia('(hover:hover)').matches) return;
  document.querySelectorAll('.magnetic').forEach(btn => {
    btn.addEventListener('mousemove', e => { const r = btn.getBoundingClientRect();
      btn.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px, ${(e.clientY - r.top - r.height / 2) * 0.28 - 2}px)`; });
    btn.addEventListener('mouseleave', () => { btn.style.transform = ''; });
  });
  const hero = document.querySelector('.hero'), img = document.querySelector('.hero-bg img'), card = document.querySelector('.hero-replay');
  hero?.addEventListener('mousemove', e => {
    const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
    if (img) img.style.transform = `scale(1.06) translate(${-x * 14}px, ${-y * 10}px)`;
    if (card) card.style.transform = `perspective(1100px) rotateY(${x * 4}deg) rotateX(${-y * 4}deg) translateY(-4px)`;
  });
  hero?.addEventListener('mouseleave', () => { if (card) card.style.transform = ''; if (img) img.style.transform = 'scale(1.06)'; });
})();
