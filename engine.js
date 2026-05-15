// ============================================================
// engine.js — Detection logic with source risk layer
// ============================================================

function getSettings() {
  return {
    idvThresh:       parseInt(localStorage.getItem('idvThresh'))      || DEFAULTS.idvThresh,
    idvDev:          parseInt(localStorage.getItem('idvDev'))         || DEFAULTS.idvDev,
    agentErr:        parseInt(localStorage.getItem('agentErr'))       || DEFAULTS.agentErr,
    yomDelta:        parseInt(localStorage.getItem('yomDelta'))       || DEFAULTS.yomDelta,
    sourceRiskBlock: parseInt(localStorage.getItem('sourceRiskBlock'))|| DEFAULTS.sourceRiskBlock,
    gvwDevPct:       parseInt(localStorage.getItem('gvwDevPct'))      || DEFAULTS.gvwDevPct,
    seatingDev:      parseInt(localStorage.getItem('seatingDev'))     || DEFAULTS.seatingDev,
  };
}

function fmtMoney(v) {
  if (v == null) return 'N/A';
  return '₹' + Number(v).toLocaleString('en-IN');
}

function computeIDV(ex, regYear) {
  const age = CURRENT_YEAR - regYear;
  if (age <= 0) return Math.round(ex * (1 - IRDAI_DEP[0]));
  if (age > 5)  return null;
  return Math.round(ex * (1 - IRDAI_DEP[Math.min(age, 5)]));
}

// ── LAYER 1: Source Risk Assessment ──────────────────────────────────────────
function assessSource(sourceType, agentId) {
  const cfg      = getSettings();
  const srcData  = SOURCE_RISK[sourceType] || SOURCE_RISK['direct_online'];
  const agent    = AGENTS[agentId];

  // If agent-sourced, override source type with agent-specific profile
  let effectiveSource = srcData;
  if (agent && agent.sourceType) {
    effectiveSource = SOURCE_RISK[agent.sourceType] || srcData;
  }

  const blocked = effectiveSource.score >= cfg.sourceRiskBlock;

  return {
    sourceType:       sourceType,
    sourceData:       effectiveSource,
    agentData:        agent || null,
    riskScore:        effectiveSource.score,
    riskLevel:        effectiveSource.level,
    blocked:          blocked,
    blockReason:      blocked
      ? 'Source risk score ' + effectiveSource.score + '/100 exceeds threshold ' + cfg.sourceRiskBlock + '. Manual review before proceeding.'
      : null,
  };
}

// ── MAIN DETECTION ────────────────────────────────────────────────────────────
function runDetection(c) {
  const cfg    = getSettings();
  const flags  = [];
  const triggers = [];
  const checks = [];
  const detail = {};

  // ── LAYER 1: Source Risk ──────────────────────────────────────────────────
  const sourceAssessment = assessSource(c.source, c.agent);
  detail.source = sourceAssessment;

  if (sourceAssessment.blocked) {
    triggers.push('Source Risk Trigger — ' + sourceAssessment.sourceData.label +
      ' has risk score ' + sourceAssessment.riskScore + '/100. ' + sourceAssessment.blockReason);
    return {
      flags, triggers,
      checks:[{ name:'Source Risk Assessment', status:'fail',
        detail:'Score: ' + sourceAssessment.riskScore + '/100 · ' + sourceAssessment.sourceData.label }],
      decision:'MANUAL_REVIEW',
      decisionText:'Manual review — policy source is high-risk (' + sourceAssessment.riskScore + '/100). Review before running vehicle checks.',
      detail, layer:'source',
    };
  }
  checks.push({ name:'Source Risk Assessment', status:'pass',
    detail:'Score: ' + sourceAssessment.riskScore + '/100 · ' + sourceAssessment.sourceData.label + ' · Proceeding to vehicle checks' });

  // ── LAYER 2: Vahan Lookup ─────────────────────────────────────────────────
  const v = VAHAN_DB[c.reg];
  if (!v) {
    return { flags:['Vehicle not found in Vahan'], triggers:[], checks, decision:'HOLD',
      decisionText:'Hold — registration not found in Vahan database', detail, layer:'vahan' };
  }
  checks.push({ name:'Vahan lookup', status:'pass', detail:v.model + ' · Reg. ' + v.year + ' · ' + v.vehicleClass });
  detail.vahan = v;

  // Resolve vehicle class info
  const clsInfo = VEHICLE_CLASSES[v.vehicleClass] || null;
  detail.clsInfo = clsInfo;

  // ── TRIGGER 1: Transfer Count ─────────────────────────────────────────────
  if (v.transfers > 0) {
    checks.push({ name:'Transfer count check', status:'fail',
      detail:v.transfers + ' previous owner(s) detected — stops here' });
    triggers.push('Trigger 1 — Transfer count = ' + v.transfers +
      '. Insurer must personally verify IDV and ownership history before issuing policy.');
    return { flags, triggers, checks, decision:'MANUAL_REVIEW',
      decisionText:'Manual review — vehicle has had ' + v.transfers + ' previous owner(s). Insurer to verify IDV and ownership history.',
      detail, layer:'transfer' };
  }
  checks.push({ name:'Transfer count check', status:'pass', detail:'Zero transfers — first-hand vehicle' });

  // ── TRIGGER 2 GATE: IDV Threshold ────────────────────────────────────────
  if (c.idv < cfg.idvThresh) {
    checks.push({ name:'IDV threshold check (₹' + cfg.idvThresh.toLocaleString('en-IN') + ')',
      status:'skip', detail:fmtMoney(c.idv) + ' is below threshold — no Vahan query cost incurred, auto-approved' });
    return { flags:[], triggers:[], checks, decision:'AUTO_APPROVE',
      decisionText:'Auto-approve — declared IDV ' + fmtMoney(c.idv) + ' is below ₹' +
        cfg.idvThresh.toLocaleString('en-IN') + ' threshold. No Vahan query needed, no further checks required.',
      detail, layer:'threshold' };
  }
  // IDV is above threshold — this is a trigger for manual vehicle verification
  triggers.push('IDV Threshold Trigger — Declared IDV ' + fmtMoney(c.idv) +
    ' exceeds ₹' + cfg.idvThresh.toLocaleString('en-IN') +
    ' threshold. High-value policy — full verification checks are now mandatory before issuance.');
  checks.push({ name:'IDV threshold check (₹' + cfg.idvThresh.toLocaleString('en-IN') + ')',
    status:'fail', detail:fmtMoney(c.idv) + ' exceeds threshold — full verification triggered' });

  // ── CHECK 1: Vehicle Class ────────────────────────────────────────────────
  if (c.cls && c.cls.toLowerCase() !== v.vehicleClass.toLowerCase()) {
    flags.push('Class mismatch — declared "' + c.cls + '" but Vahan shows "' + v.vehicleClass + '"');
    checks.push({ name:'Vehicle class', status:'fail',
      detail:'Declared: ' + c.cls + ' | Vahan: ' + v.vehicleClass });
  } else {
    checks.push({ name:'Vehicle class', status:'pass',
      detail:'Matches Vahan — ' + v.vehicleClass + (clsInfo ? ' (' + clsInfo.label + ')' : '') });
  }

  // ── CHECK 2: YOM ─────────────────────────────────────────────────────────
  const yomDelta = c.yom - v.year;
  detail.yomDelta = yomDelta;
  if (yomDelta > cfg.yomDelta) {
    flags.push('YOM mismatch — declared ' + c.yom + ' but Vahan first registration is ' + v.year + ' (' + yomDelta + '-yr gap)');
    checks.push({ name:'Year of manufacture', status:'fail',
      detail:'Declared: ' + c.yom + ' | Vahan: ' + v.year + ' | Gap: +' + yomDelta + ' yrs' });
  } else {
    checks.push({ name:'Year of manufacture', status:'pass',
      detail:'Declared ' + c.yom + ' — consistent with Vahan (' + v.year + ')' });
  }

  // ── CHECK 3: IDV ─────────────────────────────────────────────────────────
  const compIDV  = computeIDV(v.ex, v.year);
  const mktPrice = MARKET_DB[v.model + '-' + v.year] || null;
  detail.compIDV = compIDV; detail.mktPrice = mktPrice;

  if (compIDV === null) {
    flags.push('IDV unverifiable — vehicle is ' + (CURRENT_YEAR - v.year) +
      ' years old (>5 yrs). IRDAI requires mutual agreement. Manual review required.');
    checks.push({ name:'IDV validation (IRDAI)', status:'fail',
      detail:'Vehicle ' + (CURRENT_YEAR - v.year) + ' yrs old — mutual agreement zone' });
  } else {
    const dev = ((c.idv - compIDV) / compIDV) * 100;
    detail.idvDev = dev;
    if (dev > cfg.idvDev) {
      flags.push('IDV over-declared — ' + fmtMoney(c.idv) + ' declared vs IRDAI computed ' +
        fmtMoney(compIDV) + ' (+' + dev.toFixed(1) + '%, threshold ' + cfg.idvDev + '%)');
      checks.push({ name:'IDV validation (IRDAI)', status:'fail',
        detail:'Declared ' + fmtMoney(c.idv) + ' | Computed ' + fmtMoney(compIDV) + ' | +' + dev.toFixed(1) + '%' });
    } else {
      checks.push({ name:'IDV validation (IRDAI)', status:'pass',
        detail:'Declared ' + fmtMoney(c.idv) + ' | Computed ' + fmtMoney(compIDV) + ' | ' + dev.toFixed(1) + '% — within limit' });
    }
  }
  if (mktPrice) {
    if (c.idv > mktPrice * 1.2) {
      flags.push('IDV above market — ' + fmtMoney(c.idv) + ' declared vs Cars24/CarDekho ' + fmtMoney(mktPrice));
      checks.push({ name:'Market price (Cars24)', status:'fail',
        detail:'Declared ' + fmtMoney(c.idv) + ' | Market ' + fmtMoney(mktPrice) });
    } else {
      checks.push({ name:'Market price (Cars24)', status:'pass',
        detail:'Declared ' + fmtMoney(c.idv) + ' | Market ' + fmtMoney(mktPrice) + ' — within range' });
    }
  }

  // ── CHECK 4: NCB ─────────────────────────────────────────────────────────
  if (c.iib && c.iib !== 'none' && c.ncb > 10) {
    flags.push('NCB fraud — claimed ' + c.ncb + '% NCB but IIB shows a claim in ' + c.iib + '. Entitlement should be 0%.');
    checks.push({ name:'NCB / IIB check', status:'fail', detail:c.ncb + '% claimed | Claim on IIB: ' + c.iib });
  } else {
    checks.push({ name:'NCB / IIB check', status:'pass',
      detail:c.ncb + '% claimed | ' + (c.iib === 'none' ? 'No prior claims on IIB' : 'No conflict') });
  }

  // ── CHECK 5: GVW (Goods Carriers only) ───────────────────────────────────
  if (clsInfo && clsInfo.gvw && v.gvw != null) {
    if (c.declGVW != null) {
      const gvwDev = Math.abs(c.declGVW - v.gvw) / v.gvw * 100;
      if (gvwDev > cfg.gvwDevPct) {
        flags.push('GVW mismatch — declared ' + c.declGVW.toLocaleString('en-IN') +
          ' kg vs Vahan record ' + v.gvw.toLocaleString('en-IN') + ' kg (' + gvwDev.toFixed(1) + '% deviation)');
        checks.push({ name:'GVW check (Goods Carrier)', status:'fail',
          detail:'Declared: ' + c.declGVW.toLocaleString('en-IN') + ' kg | Vahan: ' + v.gvw.toLocaleString('en-IN') + ' kg | ' + gvwDev.toFixed(1) + '% gap' });
      } else {
        checks.push({ name:'GVW check (Goods Carrier)', status:'pass',
          detail:'Declared ' + c.declGVW.toLocaleString('en-IN') + ' kg | Vahan ' + v.gvw.toLocaleString('en-IN') + ' kg — consistent' });
      }
    } else {
      flags.push('GVW not declared — vehicle is a goods carrier (' + v.vehicleClass +
        ', Vahan GVW: ' + v.gvw.toLocaleString('en-IN') + ' kg). Declaration required.');
      checks.push({ name:'GVW check (Goods Carrier)', status:'fail',
        detail:'GVW not declared on application | Vahan shows ' + v.gvw.toLocaleString('en-IN') + ' kg — required for tariff' });
    }
  } else if (clsInfo && !clsInfo.gvw) {
    checks.push({ name:'GVW check', status:'skip', detail:'Not applicable for ' + v.vehicleClass });
  }

  // ── CHECK 6: Seating Capacity ─────────────────────────────────────────────
  if (clsInfo && clsInfo.seating && v.seats != null) {
    if (c.declSeats != null) {
      const seatDiff = Math.abs(c.declSeats - v.seats);
      if (seatDiff > cfg.seatingDev) {
        flags.push('Seating capacity mismatch — declared ' + c.declSeats +
          ' seats vs Vahan record ' + v.seats + ' seats (difference: ' + seatDiff + ')');
        checks.push({ name:'Seating capacity check', status:'fail',
          detail:'Declared: ' + c.declSeats + ' seats | Vahan: ' + v.seats + ' seats | Diff: ' + seatDiff });
      } else {
        checks.push({ name:'Seating capacity check', status:'pass',
          detail:'Declared ' + c.declSeats + ' seats | Vahan ' + v.seats + ' seats — consistent' });
      }
    } else {
      checks.push({ name:'Seating capacity check', status:'skip',
        detail:'Not declared on application | Vahan shows ' + v.seats + ' seats' });
    }
  }

  // ── CHECK 7: PUC & Fitness Certificate ───────────────────────────────────
  if (!v.puc) {
    flags.push('PUC expired — vehicle does not have a valid Pollution Under Control certificate on Vahan');
    checks.push({ name:'PUC Certificate (Vahan)', status:'fail', detail:'PUC expired or not linked on Vahan' });
  } else {
    checks.push({ name:'PUC Certificate (Vahan)', status:'pass', detail:'PUC valid and linked on Vahan' });
  }

  if (v.fitness) {
    const fitnessDate = new Date(v.fitness);
    const today       = new Date('2025-05-13');
    if (fitnessDate < today) {
      flags.push('Fitness certificate expired — commercial vehicle fitness expired on ' + v.fitness);
      checks.push({ name:'Fitness Certificate (CV)', status:'fail', detail:'Expired: ' + v.fitness });
    } else {
      checks.push({ name:'Fitness Certificate (CV)', status:'pass', detail:'Valid until: ' + v.fitness });
    }
  }

  // ── CHECK 8: Pending Challans ─────────────────────────────────────────────
  if (v.challans >= 3) {
    flags.push('High pending challans — ' + v.challans + ' traffic violations pending on Vahan. Indicates high-risk driver behaviour.');
    checks.push({ name:'Traffic challans (Vahan)', status:'fail',
      detail:v.challans + ' pending challans on record — high-risk indicator' });
  } else if (v.challans > 0) {
    checks.push({ name:'Traffic challans (Vahan)', status:'pass',
      detail:v.challans + ' pending challan(s) — within acceptable range' });
  } else {
    checks.push({ name:'Traffic challans (Vahan)', status:'pass', detail:'No pending challans' });
  }

  // ── CHECK 9: Hypothecation ────────────────────────────────────────────────
  if (v.hypo) {
    checks.push({ name:'Hypothecation check', status:'skip',
      detail:'Vehicle under active bank loan — IDV must meet minimum financier requirement. Verify with lender.' });
  }

  // ── CHECK 10: Agent Risk ──────────────────────────────────────────────────
  const ag = AGENTS[c.agent];
  if (ag) {
    detail.agent = ag;
    if (ag.err * 100 > cfg.agentErr) {
      flags.push('High-risk agent — ' + ag.name + ' (' + c.agent + ') has ' +
        (ag.err*100).toFixed(0) + '% historical error rate (threshold: ' + cfg.agentErr + '%)');
      checks.push({ name:'Agent risk check', status:'fail',
        detail:ag.name + ' — ' + (ag.err*100).toFixed(0) + '% error rate (high risk)' });
    } else {
      checks.push({ name:'Agent risk check', status:'pass',
        detail:ag.name + ' — ' + (ag.err*100).toFixed(0) + '% error rate — within limit' });
    }
  }

  // ── FINAL DECISION ────────────────────────────────────────────────────────
  let decision, decisionText;
  if (flags.length === 0) {
    decision = 'AUTO_APPROVE';
    decisionText = 'Auto-approve — no flags raised across all ' + checks.length + ' checks';
  } else if (flags.length >= 3) {
    decision = 'HOLD';
    decisionText = 'Hold — ' + flags.length + ' flags raised. Do not issue policy until full manual review is complete.';
    triggers.push('Trigger 2 — ' + flags.length + ' flags raised across automated checks');
  } else {
    decision = 'MANUAL_REVIEW';
    decisionText = 'Manual review — ' + flags.length + ' flag(s) raised across automated checks';
    triggers.push('Trigger 2 — automated checks raised flag(s)');
  }

  return { flags, triggers, checks, decision, decisionText, detail, layer:'full' };
}
