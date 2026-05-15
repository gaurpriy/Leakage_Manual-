// ============================================================
// bulk.js — Bulk CSV upload and processing
// ============================================================

let bulkResults   = [];   // all processed results
let filteredRows  = [];   // currently shown in table

// ── TAB SWITCHING ─────────────────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.tab-page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('page-' + tab).classList.add('active');
  document.getElementById('tab-' + tab).classList.add('active');
}

// ── TEMPLATE DOWNLOAD ─────────────────────────────────────────────────────────
function downloadTemplate() {
  const headers = [
    'policy_id',
    'applicant_name',
    'source',
    'agent_id',
    'registration_no',
    'declared_class',
    'declared_yom',
    'declared_idv',
    'declared_ncb_pct',
    'iib_claim_year',
    'declared_gvw',
    'declared_seats',
  ];

  const instructions = [
    '# INSTRUCTIONS — Fill in rows below this line. Delete this row before uploading.',
    '# source options: direct_branch | direct_online | bancassurance | agent_established | agent_new | agent_flagged | broker',
    '# agent_id options: AGT001 | AGT002 | AGT003 | AGT004 | AGT005 | AGT006 | NONE',
    '# registration_no — use any from your Vahan data. Sample registrations in the app: MH12AB1234 MH14CD5678 MH01EF9999 MH04GH2222 MH02IJ3333 MH09KL4444 MH11MN5555 MH06VW9999 MH08XY1111',
    '# declared_class options: M/CYCLE/SCOOTER(2WN) | LMV | LGV | HGV | HPV | LPV | 3WT | AMBULANCE | CEV | TRACTOR',
    '# declared_gvw — fill only for goods carriers (LGV/MGV/HGV). Leave blank otherwise.',
    '# declared_seats — fill only for passenger vehicles (LPV/MPV/HPV/Bus). Leave blank otherwise.',
    '# iib_claim_year — enter year of last claim e.g. 2023. Enter "none" if no prior claims.',
  ];

  const sampleRows = [
    ['POL-001','Rahul Sharma',  'direct_online',    'AGT001','MH12AB1234','LMV',                 '2020','480000', '20','none','',    '5'  ],
    ['POL-002','Priya Mehta',   'agent_established','AGT003','MH14CD5678','M/CYCLE/SCOOTER(2WN)','2019','70000',  '0', 'none','',    ''   ],
    ['POL-003','Kavita Singh',  'direct_online',    'AGT005','MH11MN5555','M/CYCLE/SCOOTER(2WN)','2023','72000',  '0', 'none','',    ''   ],
    ['POL-004','Amit Verma',    'broker',           'AGT001','MH01EF9999','M/CYCLE/SCOOTER(2WN)','2021','105000', '0', 'none','',    ''   ],
    ['POL-005','Rajesh Kumar',  'agent_flagged',    'AGT002','MH02IJ3333','LMV',                 '2022','410000', '0', 'none','',    ''   ],
    ['POL-006','Deepak Joshi',  'agent_established','AGT003','MH09KL4444','LMV',                 '2017','900000', '35','2023','',    ''   ],
    ['POL-007','Sunita Rao',    'agent_flagged',    'AGT004','MH04GH2222','LMV',                 '2020','850000', '25','2021','',    ''   ],
    ['POL-008','Suresh Transport','broker',         'AGT006','MH06VW9999','HGV',                 '2021','2200000','0', 'none','18000',''   ],
    ['POL-009','City Transport', 'bancassurance',   'AGT001','MH08XY1111','HPV',                 '2020','3200000','0', 'none','',    '35' ],
    ['POL-010','Meena Patel',   'agent_flagged',    'AGT002','MH03RS7777','LMV',                 '2022','950000', '0', 'none','',    ''   ],
  ];

  const lines = [
    ...instructions,
    headers.join(','),
    ...sampleRows.map(r => r.join(','))
  ];

  downloadCSV(lines.join('\n'), 'leakage_detection_template.csv');
}

// ── FILE INPUT HANDLERS ───────────────────────────────────────────────────────
function handleDrop(e) {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (file) processFile(file);
}

function handleFileInput(input) {
  if (input.files[0]) processFile(input.files[0]);
}

function processFile(file) {
  if (!file.name.endsWith('.csv')) {
    alert('Please upload a .csv file. In Excel, use File → Save As → CSV (Comma delimited).');
    return;
  }
  const reader = new FileReader();
  reader.onload = function(e) {
    parseAndRun(e.target.result);
  };
  reader.readAsText(file);
}

// ── CSV PARSING ───────────────────────────────────────────────────────────────
function parseAndRun(csvText) {
  // Remove instruction lines (starting with #)
  const lines = csvText.split('\n')
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'));

  if (lines.length < 2) {
    alert('File appears empty or only contains instructions. Please add policy data rows.');
    return;
  }

  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  const rows    = lines.slice(1).filter(l => l.trim());

  if (rows.length === 0) {
    alert('No data rows found. Please fill in the template with policy data.');
    return;
  }

  // Required columns
  const required = ['policy_id','registration_no','declared_class','declared_yom','declared_idv'];
  const missing  = required.filter(r => !headers.includes(r));
  if (missing.length) {
    alert('Missing required columns: ' + missing.join(', ') + '\n\nPlease use the downloaded template.');
    return;
  }

  // Parse rows
  const policies = [];
  rows.forEach((line, i) => {
    const vals = splitCSVLine(line);
    const obj  = {};
    headers.forEach((h, j) => obj[h] = (vals[j] || '').trim());

    // Validate minimum fields
    if (!obj.registration_no || !obj.declared_idv) return;

    policies.push({
      id:         obj.policy_id         || 'ROW-' + (i+2),
      applicant:  obj.applicant_name    || 'Unknown',
      source:     obj.source            || 'direct_online',
      agent:      obj.agent_id          || 'NONE',
      reg:        obj.registration_no,
      cls:        obj.declared_class    || 'LMV',
      yom:        parseInt(obj.declared_yom)    || 2020,
      idv:        parseInt(obj.declared_idv)    || 0,
      ncb:        parseFloat(obj.declared_ncb_pct) || 0,
      iib:        obj.iib_claim_year    || 'none',
      declGVW:    obj.declared_gvw ? parseInt(obj.declared_gvw) : null,
      declSeats:  obj.declared_seats ? parseInt(obj.declared_seats) : null,
      _rowNum:    i + 2,
    });
  });

  if (policies.length === 0) {
    alert('No valid policy rows could be parsed. Please check the file format.');
    return;
  }

  // Run detection on all policies
  bulkResults = policies.map(p => {
    try {
      const result = runDetection(p);
      return { policy: p, result };
    } catch(e) {
      return { policy: p, result: {
        decision: 'ERROR', decisionText: 'Processing error: ' + e.message,
        flags: ['Error during processing'], triggers: [], checks: []
      }};
    }
  });

  // Update run counter
  const countEl = document.getElementById('run-count');
  const prev = parseInt(countEl.textContent) || 0;
  countEl.textContent = (prev + bulkResults.length) + ' checks run this session';

  renderBulkResults(bulkResults);
}

// Handle quoted CSV values properly
function splitCSVLine(line) {
  const result = [];
  let cur = '';
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { inQuote = !inQuote; }
    else if (ch === ',' && !inQuote) { result.push(cur); cur = ''; }
    else { cur += ch; }
  }
  result.push(cur);
  return result;
}

// ── RENDER RESULTS ────────────────────────────────────────────────────────────
function renderBulkResults(results) {
  const total    = results.length;
  const approved = results.filter(r => r.result.decision === 'AUTO_APPROVE').length;
  const review   = results.filter(r => r.result.decision === 'MANUAL_REVIEW').length;
  const hold     = results.filter(r => r.result.decision === 'HOLD').length;
  const flagged  = results.filter(r => r.result.flags && r.result.flags.length > 0).length;

  // Summary cards
  document.getElementById('bulk-stats').innerHTML = `
    <div class="bstat-grid">
      <div class="bstat-card"><div class="bstat-val">${total}</div><div class="bstat-label">Total Policies</div></div>
      <div class="bstat-card green"><div class="bstat-val">${approved}</div><div class="bstat-label">Auto-Approved</div></div>
      <div class="bstat-card amber"><div class="bstat-val">${review}</div><div class="bstat-label">Manual Review</div></div>
      <div class="bstat-card red"><div class="bstat-val">${hold}</div><div class="bstat-label">Hold</div></div>
      <div class="bstat-card orange"><div class="bstat-val">${flagged}</div><div class="bstat-label">Had Flags</div></div>
    </div>`;

  document.getElementById('bulk-summary-panel').style.display = 'block';
  document.getElementById('bulk-empty').style.display          = 'none';
  document.getElementById('bulk-table-wrap').style.display     = 'block';

  filteredRows = results;
  renderTable(results);
  updateTableCount(results.length, total);
}

function renderTable(rows) {
  const tbody = document.getElementById('bulk-tbody');
  tbody.innerHTML = rows.map((r, i) => {
    const p       = r.policy;
    const res     = r.result;
    const dec     = res.decision || 'ERROR';
    const badgeCls = dec === 'AUTO_APPROVE' ? 'badge-approve'
                   : dec === 'HOLD'         ? 'badge-hold'
                   :                          'badge-review';
    const badgeTxt = dec === 'AUTO_APPROVE' ? 'Approved'
                   : dec === 'HOLD'         ? 'Hold'
                   : dec === 'ERROR'        ? 'Error'
                   :                          'Review';

    const triggers  = (res.triggers || []).join(' | ') || '—';
    const flagCount = (res.flags || []).length;
    const flagDets  = (res.flags || []).join(' | ') || '—';

    return `<tr class="trow-${dec}" data-decision="${dec}">
      <td class="td-num">${p._rowNum || i+1}</td>
      <td class="td-pid">${esc(p.id)}</td>
      <td>${esc(p.applicant)}</td>
      <td class="td-mono">${esc(p.reg)}</td>
      <td>${esc(p.cls)}</td>
      <td class="td-money">₹${Number(p.idv).toLocaleString('en-IN')}</td>
      <td><span class="badge ${badgeCls}">${badgeTxt}</span></td>
      <td class="td-triggers">${esc(triggers)}</td>
      <td class="td-center">${flagCount > 0 ? '<span class="flag-count">' + flagCount + '</span>' : '<span class="no-flag">0</span>'}</td>
      <td class="td-flags">${esc(flagDets)}</td>
    </tr>`;
  }).join('');
}

function esc(str) {
  if (!str) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ── FILTER TABLE ──────────────────────────────────────────────────────────────
function filterTable(decision, btn) {
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');

  filteredRows = decision === 'all'
    ? bulkResults
    : bulkResults.filter(r => r.result.decision === decision);

  renderTable(filteredRows);
  updateTableCount(filteredRows.length, bulkResults.length);
}

function updateTableCount(showing, total) {
  document.getElementById('table-count').textContent =
    'Showing ' + showing + ' of ' + total + ' policies';
}

// ── DOWNLOAD RESULTS ──────────────────────────────────────────────────────────
function downloadResults() {
  if (!bulkResults.length) return;
  generateAndDownload(bulkResults, 'leakage_detection_results.csv');
}

function downloadFlagged() {
  const flagged = bulkResults.filter(r => r.result.flags && r.result.flags.length > 0);
  if (!flagged.length) { alert('No flagged policies in current results.'); return; }
  generateAndDownload(flagged, 'leakage_detection_flagged.csv');
}

function generateAndDownload(rows, filename) {
  const headers = [
    'policy_id','applicant_name','registration_no','declared_class',
    'declared_idv','declared_yom','decision','trigger_count',
    'triggers','flag_count','flags','checks_run'
  ];

  const dataRows = rows.map(r => {
    const p   = r.policy;
    const res = r.result;
    return [
      csvCell(p.id),
      csvCell(p.applicant),
      csvCell(p.reg),
      csvCell(p.cls),
      p.idv,
      p.yom,
      csvCell(res.decision),
      (res.triggers || []).length,
      csvCell((res.triggers || []).join('; ')),
      (res.flags || []).length,
      csvCell((res.flags || []).join('; ')),
      (res.checks || []).length,
    ].join(',');
  });

  downloadCSV([headers.join(','), ...dataRows].join('\n'), filename);
}

function csvCell(val) {
  if (!val) return '';
  return '"' + String(val).replace(/"/g, '""') + '"';
}

function downloadCSV(content, filename) {
  const blob = new Blob([content], { type:'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function clearBulk() {
  bulkResults  = [];
  filteredRows = [];
  document.getElementById('bulk-summary-panel').style.display = 'none';
  document.getElementById('bulk-table-wrap').style.display    = 'none';
  document.getElementById('bulk-empty').style.display         = 'block';
  document.getElementById('file-input').value = '';
  document.getElementById('bulk-tbody').innerHTML = '';
}
