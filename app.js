// ============================================================
// app.js — Manual input app logic
// ============================================================

let runCount = 0;

// ── ON LOAD ───────────────────────────────────────────────────────────────────
window.onload = function() {
  loadSettingsUI();
  updateSourceHint();
  updateRegHint();
  updateClassFields();
};

// ── SETTINGS ──────────────────────────────────────────────────────────────────
function toggleSettings() {
  const bar = document.getElementById('settings-bar');
  const btn = document.getElementById('tab-settings-btn');
  const open = bar.style.display === 'block';
  bar.style.display = open ? 'none' : 'block';
  btn.classList.toggle('active', !open);
}

function loadSettingsUI() {
  const s = getSettings();
  document.getElementById('s-idv-thresh').value  = s.idvThresh;
  document.getElementById('s-idv-dev').value     = s.idvDev;
  document.getElementById('s-source-risk').value = s.sourceRiskBlock;
  document.getElementById('s-agent-err').value   = s.agentErr;
  document.getElementById('s-yom-delta').value   = s.yomDelta;
  document.getElementById('s-gvw-dev').value     = s.gvwDevPct;
}

function saveSettings() {
  localStorage.setItem('idvThresh',       document.getElementById('s-idv-thresh').value);
  localStorage.setItem('idvDev',          document.getElementById('s-idv-dev').value);
  localStorage.setItem('sourceRiskBlock', document.getElementById('s-source-risk').value);
  localStorage.setItem('agentErr',        document.getElementById('s-agent-err').value);
  localStorage.setItem('yomDelta',        document.getElementById('s-yom-delta').value);
  localStorage.setItem('gvwDevPct',       document.getElementById('s-gvw-dev').value);
  // Flash saved indicator
  const el = document.getElementById('settings-saved');
  el.style.display = 'inline';
  setTimeout(() => el.style.display = 'none', 1800);
  // Refresh reg hint so computed IDV updates
  updateRegHint();
}

function resetSettings() {
  ['idvThresh','idvDev','sourceRiskBlock','agentErr','yomDelta','gvwDevPct']
    .forEach(k => localStorage.removeItem(k));
  loadSettingsUI();
  updateRegHint();
  const el = document.getElementById('settings-saved');
  el.textContent = '✓ Reset to defaults';
  el.style.display = 'inline';
  setTimeout(() => { el.style.display = 'none'; el.textContent = '✓ Saved'; }, 1800);
}

// ── SOURCE HINT ───────────────────────────────────────────────────────────────
function updateSourceHint() {
  const val  = document.getElementById('f-source').value;
  const src  = SOURCE_RISK[val];
  const hint = document.getElementById('source-hint');
  if (!src) { hint.style.display = 'none'; return; }

  const color = src.score >= 70 ? '#F85149' : src.score >= 50 ? '#D29922' : '#3FB950';
  const bg    = src.score >= 70 ? '#1A0A0A' : src.score >= 50 ? '#1C1409' : '#0D1F12';
  const border= src.score >= 70 ? '#DA3633' : src.score >= 50 ? '#9E6A03' : '#238636';

  hint.style.display     = 'block';
  hint.style.background  = bg;
  hint.style.borderColor = border;
  hint.innerHTML =
    '<div class="hint-row">' +
    '<span class="hint-label" style="color:' + color + '">Risk Score: ' + src.score + '/100 — ' + src.level + '</span>' +
    '<span class="hint-stat">Historical leakage: ' + src.pct + '%</span>' +
    '</div>' +
    '<div class="hint-text">' + src.rationale + '</div>';
}

// ── REG HINT ──────────────────────────────────────────────────────────────────
function updateRegHint() {
  const reg  = document.getElementById('f-reg').value;
  const v    = VAHAN_DB[reg];
  const hint = document.getElementById('reg-hint');
  if (!v) { hint.style.display = 'none'; return; }

  const cls   = VEHICLE_CLASSES[v.vehicleClass];
  const age   = 2025 - v.year;
  const compIDV = computeIDVPublic(v.ex, v.year);

  hint.style.display = 'block';
  hint.innerHTML =
    '<div class="vahan-preview-title">Vahan Record</div>' +
    '<div class="vahan-preview-grid">' +
    previewCell('Actual Class', v.vehicleClass + (cls?' · '+cls.label:'')) +
    previewCell('First Registered', v.year + ' (' + age + ' yrs old)') +
    previewCell('Ownership Transfers', v.transfers === 0 ? '0 — First-hand' : v.transfers + ' transfer(s)') +
    previewCell('Registered Owner', v.owner) +
    previewCell('Model', v.model) +
    previewCell('Fuel / Engine', v.fuel + ' · ' + (v.cc||'—') + ' cc') +
    previewCell('Ex-Showroom Price', fmtMoney(v.ex)) +
    previewCell('IRDAI Computed IDV', compIDV === null ? 'Over 5 yrs — mutual agreement' : fmtMoney(compIDV)) +
    (v.gvw ? previewCell('GVW (Vahan)', v.gvw.toLocaleString('en-IN') + ' kg') : '') +
    previewCell('Seating (Vahan)', v.seats ? v.seats + ' seats' : 'N/A') +
    previewCell('PUC Status', v.puc ? '✓ Valid' : '✗ Expired') +
    previewCell('Pending Challans', v.challans + (v.challans >= 3 ? ' ⚠ High' : '')) +
    '</div>';

  // Auto-fill class dropdown to match Vahan
  document.getElementById('f-cls').value = v.vehicleClass;
  updateClassFields();

  // Auto-fill YOM
  document.getElementById('f-yom').value = v.year;
}

function previewCell(k, v) {
  return '<div class="preview-cell"><span class="preview-key">' + k + '</span><span class="preview-val">' + v + '</span></div>';
}

// ── CLASS FIELDS ──────────────────────────────────────────────────────────────
function updateClassFields() {
  const cls     = document.getElementById('f-cls').value;
  const clsInfo = VEHICLE_CLASSES[cls];
  const gvwEl   = document.getElementById('gvw-field');
  const seatEl  = document.getElementById('seating-field');
  gvwEl.style.display  = (clsInfo && clsInfo.gvw)     ? 'block' : 'none';
  seatEl.style.display = (clsInfo && clsInfo.seating)  ? 'block' : 'none';
}

// ── IDV HELPER (exposed for hint) ─────────────────────────────────────────────
function computeIDVPublic(ex, year) {
  const age = 2025 - year;
  if (age <= 0) return Math.round(ex * (1 - IRDAI_DEP[0]));
  if (age > 5)  return null;
  return Math.round(ex * (1 - IRDAI_DEP[Math.min(age, 5)]));
}

// ── LOAD SAMPLE ───────────────────────────────────────────────────────────────
const SAMPLES = {
  clean:         { reg:'MH12AB1234', cls:'LMV',                  yom:2020, idv:480000,  ncb:'0',  iib:'none', source:'direct_online',    agent:'AGT001', gvw:'',    seats:'5',  name:'Rahul Sharma',      pid:'POL-2025-001' },
  transfer:      { reg:'MH14CD5678', cls:'M/CYCLE/SCOOTER(2WN)', yom:2019, idv:70000,   ncb:'0',  iib:'none', source:'agent_established', agent:'AGT003', gvw:'',    seats:'2',  name:'Priya Mehta',       pid:'POL-2025-002' },
  lowidv:        { reg:'MH11MN5555', cls:'M/CYCLE/SCOOTER(2WN)', yom:2023, idv:72000,   ncb:'0',  iib:'none', source:'direct_online',    agent:'AGT005', gvw:'',    seats:'2',  name:'Kavita Singh',      pid:'POL-2025-003' },
  idvinflated:   { reg:'MH01EF9999', cls:'M/CYCLE/SCOOTER(2WN)', yom:2021, idv:105000,  ncb:'0',  iib:'none', source:'broker',           agent:'AGT001', gvw:'',    seats:'2',  name:'Amit Verma',        pid:'POL-2025-004' },
  classmismatch: { reg:'MH02IJ3333', cls:'LMV',                  yom:2022, idv:410000,  ncb:'0',  iib:'none', source:'agent_flagged',    agent:'AGT002', gvw:'',    seats:'5',  name:'Rajesh Kumar',      pid:'POL-2025-005' },
  ncbfraud:      { reg:'MH09KL4444', cls:'LMV',                  yom:2017, idv:900000,  ncb:'35', iib:'2023', source:'agent_established', agent:'AGT003',gvw:'',    seats:'5',  name:'Deepak Joshi',      pid:'POL-2025-006' },
  multiflags:    { reg:'MH04GH2222', cls:'LMV',                  yom:2020, idv:850000,  ncb:'25', iib:'2021', source:'agent_flagged',    agent:'AGT004', gvw:'',    seats:'5',  name:'Sunita Rao',        pid:'POL-2025-007' },
  gvwmismatch:   { reg:'MH06VW9999', cls:'HGV',                  yom:2021, idv:2200000, ncb:'0',  iib:'none', source:'broker',           agent:'AGT006', gvw:'18000',seats:'2', name:'Suresh Transport',  pid:'POL-2025-008' },
  busseating:    { reg:'MH08XY1111', cls:'HPV',                  yom:2020, idv:3200000, ncb:'0',  iib:'none', source:'bancassurance',    agent:'AGT001', gvw:'',    seats:'35', name:'City Transport Ltd', pid:'POL-2025-009' },
  flaggedsource: { reg:'MH03RS7777', cls:'LMV',                  yom:2022, idv:950000,  ncb:'0',  iib:'none', source:'agent_flagged',    agent:'AGT002', gvw:'',    seats:'5',  name:'Meena Patel',       pid:'POL-2025-010' },
};

function loadSample(key) {
  if (!key) return;
  const s = SAMPLES[key];
  document.getElementById('f-pid').value    = s.pid;
  document.getElementById('f-name').value   = s.name;
  document.getElementById('f-reg').value    = s.reg;
  document.getElementById('f-cls').value    = s.cls;
  document.getElementById('f-yom').value    = s.yom;
  document.getElementById('f-idv').value    = s.idv;
  document.getElementById('f-ncb').value    = s.ncb;
  document.getElementById('f-iib').value    = s.iib;
  document.getElementById('f-source').value = s.source;
  document.getElementById('f-agent').value  = s.agent;
  if (s.gvw)   document.getElementById('f-gvw').value   = s.gvw;
  if (s.seats) document.getElementById('f-seats').value = s.seats;
  updateSourceHint();
  updateRegHint();
  updateClassFields();
  document.getElementById('quick-load').value = '';
  // Clear result
  document.getElementById('result-content').style.display = 'none';
  document.getElementById('result-empty').style.display   = 'flex';
}

// ── RUN DETECTION ─────────────────────────────────────────────────────────────
function runCheck() {
  const cls      = document.getElementById('f-cls').value;
  const clsInfo  = VEHICLE_CLASSES[cls];
  const gvwRaw   = document.getElementById('f-gvw').value;
  const seatsRaw = document.getElementById('f-seats').value;

  const policy = {
    id:      document.getElementById('f-pid').value.trim() || 'POL-MANUAL',
    applicant: document.getElementById('f-name').value.trim() || 'Unknown',
    source:  document.getElementById('f-source').value,
    agent:   document.getElementById('f-agent').value,
    reg:     document.getElementById('f-reg').value,
    cls:     cls,
    yom:     parseInt(document.getElementById('f-yom').value),
    idv:     parseInt(document.getElementById('f-idv').value) || 0,
    ncb:     parseFloat(document.getElementById('f-ncb').value) || 0,
    iib:     document.getElementById('f-iib').value,
    declGVW: (clsInfo && clsInfo.gvw && gvwRaw) ? parseInt(gvwRaw) : null,
    declSeats: (clsInfo && clsInfo.seating && seatsRaw) ? parseInt(seatsRaw) : null,
  };

  const result = runDetection(policy);
  runCount++;
  document.getElementById('run-count').textContent = runCount + ' check' + (runCount === 1 ? '' : 's') + ' run this session';
  renderResult(policy, result);
}

// ── RENDER RESULT ─────────────────────────────────────────────────────────────
function renderResult(policy, r) {
  const decCls   = r.decision === 'AUTO_APPROVE' ? 'dec-approve' : r.decision === 'HOLD' ? 'dec-hold' : 'dec-review';
  const decLabel = r.decision === 'AUTO_APPROVE' ? 'Auto-Approve' : r.decision === 'HOLD' ? 'Hold — Do Not Issue' : 'Manual Review Required';
  const src      = r.detail.source;
  const v        = r.detail.vahan;
  const cfg      = getSettings();

  const srcColor = src.riskScore >= cfg.sourceRiskBlock ? '#F85149' : src.riskScore >= 50 ? '#D29922' : '#3FB950';
  const srcBg    = src.riskScore >= cfg.sourceRiskBlock ? '#1A0A0A' : src.riskScore >= 50 ? '#1C1409' : '#0D1F12';
  const srcBord  = src.riskScore >= cfg.sourceRiskBlock ? '#DA3633' : src.riskScore >= 50 ? '#9E6A03' : '#238636';

  let html = '<div class="res-header"><div class="res-pid">' + policy.id + ' &nbsp;&middot;&nbsp; ' + policy.applicant + '</div></div>';

  // LAYER FLOW
  html += '<div class="layer-flow">';
  const layers = [
    { n:'Layer 1', t:'Source Risk',   sub: src.sourceData.label, col: srcColor },
    { n:'Layer 2', t:'Vahan Lookup',  sub: v ? v.model : 'Not found', col: v ? '#3FB950' : '#F85149' },
    { n:'Layer 3', t:'Full Checks',   sub: r.layer==='full' ? r.checks.length + ' checks run' : r.layer==='transfer' ? 'Stopped: Transfer > 0' : r.layer==='threshold' ? 'Below IDV threshold' : 'Not reached', col: r.layer==='full' ? (r.flags.length ? '#F85149':'#3FB950') : '#484F58' },
  ];
  layers.forEach((l, i) => {
    html += '<div class="layer-box" style="border-color:' + l.col + '"><div class="layer-num" style="color:' + l.col + '">' + l.n + '</div><div class="layer-title">' + l.t + '</div><div class="layer-sub">' + l.sub + '</div></div>';
    if (i < 2) html += '<div class="layer-arrow">&rarr;</div>';
  });
  html += '</div>';

  // SOURCE BLOCK
  html += '<div class="source-block" style="border-color:' + srcBord + ';background:' + srcBg + '">' +
    '<div class="source-top"><span class="source-label" style="color:' + srcColor + '">Source Risk Assessment</span><span class="source-score" style="color:' + srcColor + '">' + src.riskScore + '/100 &mdash; ' + src.riskLevel + '</span></div>' +
    '<div class="source-name">' + src.sourceData.label + '</div>' +
    '<div class="source-note">' + src.sourceData.rationale + '</div>' +
    '<div class="source-stat">Historical leakage rate from this source: <strong style="color:#E6EDF3">' + src.sourceData.pct + '%</strong> of policies</div>' +
    (src.blocked ? '<div class="source-blocked">&#9873;&nbsp; Source risk score exceeds threshold (' + cfg.sourceRiskBlock + '). Stopped here — manual clearance required before vehicle checks.</div>' : '') +
    '</div>';

  // DECISION
  html += '<div class="decision-block ' + decCls + '"><div class="dec-label">' + decLabel + '</div><div class="dec-text">' + r.decisionText + '</div></div>';

  // TRIGGERS
  if (r.triggers.length) {
    html += '<div class="res-section"><div class="res-section-title">Manual Review Triggers</div>';
    r.triggers.forEach(t => html += '<div class="trigger-item">&#9873;&nbsp;&nbsp;' + t + '</div>');
    html += '</div>';
  }

  // FLAGS
  if (r.flags.length) {
    html += '<div class="res-section"><div class="res-section-title">Flags Raised (' + r.flags.length + ')</div>';
    r.flags.forEach(f => html += '<div class="flag-item">&#10007;&nbsp;&nbsp;' + f + '</div>');
    html += '</div>';
  }

  // VAHAN DATA
  if (v) {
    const ci = VEHICLE_CLASSES[v.vehicleClass];
    html += '<div class="res-section"><div class="res-section-title">Vehicle Data — Vahan</div><div class="vahan-grid">' +
      vc('Vehicle Class', v.vehicleClass + (ci ? ' · ' + ci.label : '')) +
      vc('First Registered', v.year + ' (' + (2025-v.year) + ' yrs)') +
      vc('Ownership Transfers', v.transfers === 0 ? '0 — First hand' : v.transfers + ' transfer(s)') +
      vc('Registered Owner', v.owner) +
      vc('Make / Model', v.model) +
      vc('Fuel / Engine CC', v.fuel + ' · ' + (v.cc||'—') + ' cc') +
      vc('Colour', v.color) +
      vc('Ex-Showroom Price', fmtMoney(v.ex)) +
      vc('Seating Capacity', v.seats ? v.seats + ' seats' : 'N/A') +
      (v.gvw ? vc('GVW', v.gvw.toLocaleString('en-IN') + ' kg') : '') +
      vc('Hypothecation', v.hypo ? 'Yes — under bank loan' : 'No') +
      vc('PUC Status', v.puc ? '✓ Valid' : '✗ Expired') +
      (v.fitness ? vc('Fitness Certificate', v.fitness) : '') +
      vc('Pending Challans', String(v.challans)) +
      '</div></div>';
  }

  // COMPUTED VALUES
  if (r.detail.compIDV !== undefined || r.detail.mktPrice) {
    const dev = r.detail.idvDev;
    const df  = dev != null && dev > cfg.idvDev;
    html += '<div class="res-section"><div class="res-section-title">Computed Values</div><div class="comp-row">' +
      '<div class="comp-card"><div class="comp-label">IRDAI Computed IDV</div><div class="comp-val">' + fmtMoney(r.detail.compIDV) + '</div></div>' +
      '<div class="comp-card"><div class="comp-label">Market Price (Cars24)</div><div class="comp-val">' + fmtMoney(r.detail.mktPrice) + '</div></div>' +
      '<div class="comp-card"><div class="comp-label">IDV Deviation</div><div class="comp-val' + (df?' flag':'') + '">' + (dev != null ? (dev>0?'+':'') + dev.toFixed(1) + '%' : 'N/A') + '</div></div>' +
      '</div></div>';
  }

  // CHECKS
  html += '<div class="res-section"><div class="res-section-title">All Checks (' + r.checks.length + ')</div><div class="checks-grid">';
  r.checks.forEach(ch => {
    const cls2 = ch.status==='pass'?'chk-pass':ch.status==='fail'?'chk-fail':'chk-skip';
    const icon = ch.status==='pass'?'&#10003;':ch.status==='fail'?'&#10007;':'&mdash;';
    html += '<div class="chk ' + cls2 + '"><div class="chk-name">' + icon + '&nbsp;&nbsp;' + ch.name + '</div><div class="chk-detail">' + ch.detail + '</div></div>';
  });
  html += '</div></div>';

  document.getElementById('result-content').innerHTML = html;
  document.getElementById('result-content').style.display = 'block';
  document.getElementById('result-empty').style.display   = 'none';
  document.getElementById('result-content').scrollIntoView({ behavior:'smooth', block:'start' });
}

function vc(k, v) {
  return '<div class="vahan-cell"><div class="vahan-key">' + k + '</div><div class="vahan-val">' + v + '</div></div>';
}
