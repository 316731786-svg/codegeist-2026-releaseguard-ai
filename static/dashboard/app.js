// ReleaseGuard AI Dashboard Controller
// 100% Atlassian Forge CSP-compliant (zero inline event handlers) + dual-mode (Local API or Forge Cloud sandbox)

let latestSprint = null;
let useLocalApi = true;

const FALLBACK_SPRINT_SEED = {
  projectKey: 'PAY',
  sprintName: 'Sprint 42 — Q4 Checkout & Billing v3.2',
  releaseDate: '2026-12-18',
  issues: [
    {
      key: 'PAY-401',
      summary: 'Migrate Stripe webhook signature verification to v2 signing keys',
      description: 'Update webhook handler in billing-service to verify v2 headers. Needs rollout before Q4 peak traffic.',
      status: 'In Progress',
      priority: 'Highest',
      assignee: 'Elena Rostova',
      storyPoints: 5,
      daysInStatus: 6,
      blockedBy: [{ key: 'SEC-118', status: 'In Review', summary: 'Rotate Vault webhook secrets in prod-us-east' }],
    },
    {
      key: 'PAY-409',
      summary: 'Schema migration: add multi-currency ledger precision column',
      description: 'Alter invoices table to store 6-decimal FX rates for EU/UK enterprise settlements.',
      status: 'To Do',
      priority: 'High',
      assignee: null,
      storyPoints: null,
      daysInStatus: 4,
      blockedBy: [{ key: 'PAY-401', status: 'In Progress', summary: 'Migrate Stripe webhook signature verification' }],
    },
    {
      key: 'PAY-415',
      summary: 'Add OAuth token refresh retry guard for enterprise SSO users',
      description: 'Acceptance Criteria:\n- [ ] Given an expired OAuth token, When API call returns 401, Then refresh once.\n- [ ] Feature flag oauth_retry_v2 controls rollout with instant kill switch.',
      status: 'In Review',
      priority: 'High',
      assignee: 'Marcus Vance',
      storyPoints: 3,
      daysInStatus: 2,
      blockedBy: [],
    },
    {
      key: 'PAY-422',
      summary: 'Checkout latency optimization: lazy-load tax breakdown modal',
      description: 'Acceptance Criteria:\n- [ ] Given EU shopper opens checkout, When tax preview loads, Then LCP stays under 1.8s.\n- [ ] Canary toggle enabled for 10% rollout.',
      status: 'Done',
      priority: 'Medium',
      assignee: 'Aisha Patel',
      storyPoints: 3,
      daysInStatus: 1,
      blockedBy: [],
    },
    {
      key: 'PAY-428',
      summary: 'Enable automated VAT invoice PDF regeneration on billing address change',
      description: 'Customers asked to regenerate PDFs after updating EU VAT ID. Hook into account settings save handler.',
      status: 'In Progress',
      priority: 'Medium',
      assignee: 'Liam Chen',
      storyPoints: 5,
      daysInStatus: 7,
      blockedBy: [],
    },
    {
      key: 'PAY-431',
      summary: 'Audit RBAC permissions for Billing Admin vs Finance Viewer roles',
      description: 'Done when:\n- [ ] Given Finance Viewer role, When calling POST /refunds, Then HTTP 403 returned.\n- [ ] Rollback via permission policy snapshot.',
      status: 'In Progress',
      priority: 'Highest',
      assignee: 'Elena Rostova',
      storyPoints: 2,
      daysInStatus: 1,
      blockedBy: [],
    },
  ],
};

const FALLBACK_DECISIONS_SEED = [
  {
    id: 'ADR-041',
    issueKey: 'PAY-401',
    component: 'billing-webhooks',
    title: 'Dual-key webhook validation window during Stripe secret rotation',
    rationale: 'Keep both legacy and v2 signing secrets valid for 72 hours behind feature flag stripe_sig_v2 to avoid dropping in-flight enterprise renewal webhooks.',
    owner: 'Elena Rostova',
    approvedAt: '2026-12-02',
  },
  {
    id: 'ADR-042',
    issueKey: 'PAY-409',
    component: 'fx-ledger-db',
    title: 'Expand-and-contract zero-downtime migration for 6-decimal FX rates',
    rationale: 'Avoid blocking ALTER TABLE locks on 42M invoice rows; add nullable column first, dual-write for 48h, backfill in batches of 5k.',
    owner: 'Platform DBA Guild',
    approvedAt: '2026-12-04',
  },
  {
    id: 'ADR-043',
    issueKey: 'PAY-415',
    component: 'sso-auth',
    title: 'Single-flight mutex for concurrent OAuth refresh requests',
    rationale: 'Prevent token revocation storms when 4+ parallel dashboard widgets hit 401 simultaneously.',
    owner: 'Marcus Vance',
    approvedAt: '2026-12-05',
  },
];

let clientSprintState = JSON.parse(JSON.stringify(FALLBACK_SPRINT_SEED));
let clientDecisions = JSON.parse(JSON.stringify(FALLBACK_DECISIONS_SEED));

const HIGH_RISK_KW = ['migration', 'schema', 'auth', 'oauth', 'payment', 'billing', 'stripe', 'webhook', 'security', 'permission', 'rbac'];
const AC_KW = ['acceptance criteria', 'given ', 'when ', 'then ', '- [ ]', 'done when'];
const RB_KW = ['rollback', 'feature flag', 'kill switch', 'canary', 'revert', 'toggle'];

function clientAuditIssue(issue) {
  const text = `${issue.summary}\n${issue.description}`.toLowerCase();
  const openBlockers = (issue.blockedBy || []).filter((b) => String(b.status).toLowerCase() !== 'done');
  const findings = [];
  let penalty = 0;
  if (!AC_KW.some((m) => text.includes(m))) {
    penalty += 28;
    findings.push({ code: 'MISSING_AC', severity: 'high', title: 'Missing testable Acceptance Criteria', detail: 'No Given/When/Then or checklist criteria found.', fixAction: 'Attach deterministic Gherkin acceptance checklist.' });
  }
  if (openBlockers.length) {
    penalty += Math.min(35, openBlockers.length * 20);
    findings.push({ code: 'UNRESOLVED_BLOCKER', severity: 'critical', title: `Blocked by ${openBlockers.length} unfinished upstream ticket(s)`, detail: openBlockers.map((b) => `${b.key} (${b.status})`).join(', '), fixAction: 'Resolve upstream dependencies before release cut.' });
  }
  const risks = HIGH_RISK_KW.filter((k) => text.includes(k));
  if (risks.length && !RB_KW.some((m) => text.includes(m))) {
    penalty += 22;
    findings.push({ code: 'MISSING_ROLLBACK_PLAN', severity: 'high', title: 'High-risk surface lacks rollback or feature-flag plan', detail: `Keywords: ${risks.slice(0, 4).join(', ')}`, fixAction: 'Gate behind a feature flag and document rollback steps.' });
  }
  if (!issue.assignee) {
    penalty += 15;
    findings.push({ code: 'UNASSIGNED_OWNER', severity: 'medium', title: 'No owner assigned', detail: 'No single accountable owner.', fixAction: 'Assign a DRI immediately.' });
  }
  if (!issue.storyPoints) {
    penalty += 10;
    findings.push({ code: 'UNESTIMATED_EFFORT', severity: 'low', title: 'Missing story points estimate', detail: 'Unestimated scope distorts sprint burn-down.', fixAction: 'Estimate effort (1-8 pts).' });
  }
  if ((issue.daysInStatus || 0) >= 5 && String(issue.status).toLowerCase() !== 'done') {
    penalty += 12;
    findings.push({ code: 'STALE_IN_PROGRESS', severity: 'medium', title: `Stalled for ${issue.daysInStatus} days in "${issue.status}"`, detail: 'Extended dwell time signals bottleneck.', fixAction: 'Escalate in standup or split PR.' });
  }
  const readinessScore = Math.max(5, Math.min(100, 100 - penalty));
  const riskLevel = readinessScore < 50 ? 'critical' : readinessScore < 75 ? 'warning' : 'ready';
  return {
    ...issue,
    assignee: issue.assignee || 'Unassigned',
    storyPoints: issue.storyPoints || 0,
    readinessScore,
    riskLevel,
    openBlockers,
    findings,
  };
}

function clientAnalyzeSprint(sp) {
  const audited = sp.issues.map(clientAuditIssue);
  const avg = Math.round(audited.reduce((a, b) => a + b.readinessScore, 0) / Math.max(1, audited.length));
  const critical = audited.filter((i) => i.riskLevel === 'critical').length;
  const warning = audited.filter((i) => i.riskLevel === 'warning').length;
  const ready = audited.filter((i) => i.riskLevel === 'ready').length;
  const score = Math.max(8, Math.min(100, avg - critical * 6));
  const verdict = score >= 80 && critical === 0 ? 'GO' : score >= 55 ? 'CAUTION' : 'HOLD';
  const edges = [];
  for (const it of audited) {
    for (const b of it.openBlockers) {
      edges.push({ from: b.key, fromStatus: b.status, to: it.key, toSummary: it.summary });
    }
  }
  return {
    projectKey: sp.projectKey,
    sprintName: sp.sprintName,
    releaseDate: sp.releaseDate,
    releaseReadinessScore: score,
    verdict,
    counts: { total: audited.length, critical, warning, ready },
    metricBreakdown: {
      acCoveragePct: Math.round((audited.filter((i) => !i.findings.some((f) => f.code === 'MISSING_AC')).length / audited.length) * 100),
      rollbackCoveragePct: Math.round((audited.filter((i) => !i.findings.some((f) => f.code === 'MISSING_ROLLBACK_PLAN')).length / audited.length) * 100),
      unblockedPct: Math.round((audited.filter((i) => i.openBlockers.length === 0).length / audited.length) * 100),
      ownershipPct: Math.round((audited.filter((i) => i.assignee !== 'Unassigned').length / audited.length) * 100),
    },
    dependencyEdges: edges,
    tacticalChecklist: audited.filter((i) => i.findings.length).sort((a, b) => a.readinessScore - b.readinessScore).slice(0, 5).map((i) => ({
      issueKey: i.key,
      readinessScore: i.readinessScore,
      riskLevel: i.riskLevel,
      topFinding: i.findings[0].title,
      action: i.findings[0].fixAction,
    })),
    issues: audited.sort((a, b) => a.readinessScore - b.readinessScore),
  };
}

function scoreColor(score) {
  if (score >= 80) return '#10b981';
  if (score >= 55) return '#f59e0b';
  return '#f43f5e';
}

function scoreToneClass(score) {
  if (score >= 80) return 'go';
  if (score >= 55) return 'caution';
  return 'hold';
}

function renderSprint(data) {
  latestSprint = data;
  document.getElementById('sprintMeta').textContent = `${data.projectKey} • ${data.sprintName}`;
  document.getElementById('releaseDateTag').textContent = `Target: ${data.releaseDate}`;

  const verdictEl = document.getElementById('verdictBadge');
  verdictEl.textContent = `VERDICT: ${data.verdict}`;
  verdictEl.className = `pill ${data.verdict === 'GO' ? 'pill-go' : data.verdict === 'CAUTION' ? 'pill-caution' : 'pill-hold'}`;

  const score = data.releaseReadinessScore;
  const col = scoreColor(score);
  const tone = scoreToneClass(score);
  const scoreEl = document.getElementById('gaugeScore');
  scoreEl.textContent = score;
  scoreEl.className = `gauge-score text-${tone}`;

  const circumference = 2 * Math.PI * 74;
  const circle = document.getElementById('gaugeCircle');
  circle.setAttribute('stroke', col);
  circle.setAttribute('stroke-dashoffset', String(circumference * (1 - score / 100)));

  document.getElementById('cntCritical').textContent = data.counts.critical;
  document.getElementById('cntWarning').textContent = data.counts.warning;
  document.getElementById('cntReady').textContent = data.counts.ready;

  const m = data.metricBreakdown;
  const bars = [
    { label: 'Acceptance Criteria Coverage', val: m.acCoveragePct },
    { label: 'Rollback & Feature-Flag Guardrails', val: m.rollbackCoveragePct },
    { label: 'Unblocked Dependency Chain', val: m.unblockedPct },
    { label: 'Clear DRI Ownership', val: m.ownershipPct },
  ];
  document.getElementById('coverageBars').innerHTML = bars
    .map((b) => {
      const bTone = scoreToneClass(b.val);
      return `<div class="metric-row"><div class="metric-head"><span>${b.label}</span><strong class="text-${bTone}">${b.val}%</strong></div><progress class="metric-progress prog-${bTone}" max="100" value="${b.val}"></progress></div>`;
    })
    .join('');

  const tacEl = document.getElementById('tacticalList');
  tacEl.innerHTML = data.tacticalChecklist.length
    ? data.tacticalChecklist.map((t) => `<div class="tactical-item ${t.riskLevel === 'warning' ? 'warning' : ''}"><strong>${t.issueKey} (Score ${t.readinessScore}) — ${t.topFinding}</strong><p>${t.action}</p></div>`).join('')
    : '<div class="status-ok-msg">✓ All sprint tickets meet release guardrails. Ready to ship!</div>';

  document.getElementById('issueList').innerHTML = data.issues
    .map((it) => {
      const pillCls = it.riskLevel === 'ready' ? 'pill-go' : it.riskLevel === 'warning' ? 'pill-caution' : 'pill-hold';
      const findingsHtml = it.findings.length
        ? it.findings.map((f) => `<div class="finding-chip ${f.severity}"><strong>[${f.severity.toUpperCase()}] ${f.title}</strong><span>${f.detail} → <em>${f.fixAction}</em></span></div>`).join('')
        : '<div class="status-ok-sm">✓ All deterministic checks passed (AC, Rollback, Ownership, Unblocked)</div>';

      return `
        <div class="issue-card">
          <div class="issue-top">
            <div>
              <div><span class="issue-key">${it.key}</span><span class="issue-title">${it.summary}</span></div>
              <div class="issue-meta">
                <span>Status: <strong>${it.status}</strong></span>
                <span>Priority: <strong>${it.priority}</strong></span>
                <span>Owner: <strong>${it.assignee}</strong></span>
                <span>Points: <strong>${it.storyPoints || 'Unestimated'}</strong></span>
                <span>Dwell: <strong>${it.daysInStatus}d</strong></span>
              </div>
            </div>
            <div class="issue-actions">
              <span class="pill ${pillCls}">Score ${it.readinessScore}/100</span>
              ${it.findings.length ? `<button class="btn-fix" data-fix-key="${it.key}">✨ Rovo Auto-Fix AC</button>` : ''}
            </div>
          </div>
          <div class="findings-wrap">${findingsHtml}</div>
        </div>`;
    })
    .join('');

  renderBlockerGraph(data.dependencyEdges);
}

function renderBlockerGraph(edges) {
  const container = document.getElementById('blockerGraph');
  if (!edges.length) {
    container.innerHTML = '<div class="status-ok-msg">✓ Zero unresolved cross-ticket blockers in this sprint.</div>';
    return;
  }
  const height = Math.max(150, edges.length * 86 + 30);
  const svgRows = edges
    .map((e, idx) => {
      const y = 44 + idx * 80;
      return `<g>
        <rect x="20" y="${y - 24}" width="210" height="48" rx="10" fill="#1e1b4b" stroke="#f43f5e" stroke-width="1.5"/>
        <text x="36" y="${y - 4}" fill="#fb7185" font-size="13" font-weight="700">${e.from}</text>
        <text x="36" y="${y + 14}" fill="#94a3b8" font-size="11">Upstream Status: ${e.fromStatus}</text>
        <line x1="230" y1="${y}" x2="360" y2="${y}" stroke="#f43f5e" stroke-width="2" stroke-dasharray="6,4"/>
        <polygon points="360,${y - 5} 372,${y} 360,${y + 5}" fill="#f43f5e"/>
        <text x="262" y="${y - 8}" fill="#fda4af" font-size="11" font-weight="700">BLOCKS</text>
        <rect x="376" y="${y - 24}" width="440" height="48" rx="10" fill="#0f172a" stroke="#38bdf8" stroke-width="1.5"/>
        <text x="392" y="${y - 4}" fill="#7dd3fc" font-size="13" font-weight="700">${e.to}</text>
        <text x="392" y="${y + 14}" fill="#cbd5e1" font-size="11">${e.toSummary.slice(0, 58)}</text>
      </g>`;
    })
    .join('');
  container.innerHTML = `<svg width="840" height="${height}" viewBox="0 0 840 ${height}">${svgRows}</svg>`;
}

function renderDecisions(list) {
  const el = document.getElementById('adrList');
  if (!list.length) {
    el.innerHTML = '<div class="status-empty-msg">No matching architecture decisions found.</div>';
    return;
  }
  el.innerHTML = list
    .map((d) => `<div class="adr-card"><div class="adr-head"><div><span class="issue-key">${d.id}</span><span class="pill pill-mcp">${d.issueKey}</span><span class="adr-component">${d.component}</span></div><span class="text-dim">${d.approvedAt}</span></div><strong class="adr-title">${d.title}</strong><p class="adr-rationale">${d.rationale}</p><div class="adr-owner">Approved by ${d.owner}</div></div>`)
    .join('');
}

async function autoFix(issueKey) {
  if (useLocalApi) {
    const resp = await fetch('/api/autofix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ issueKey }),
    });
    const data = await resp.json();
    if (data.sprint) renderSprint(data.sprint);
    return;
  }
  const issue = clientSprintState.issues.find((i) => i.key === issueKey);
  if (issue) {
    issue.description += '\n\nAcceptance Criteria:\n- [ ] Given target workflow, When executed, Then verified cleanly.\n- [ ] Feature flag rollback verified.';
    if (!issue.assignee) issue.assignee = 'Elena Rostova (Auto-Assigned DRI)';
    if (!issue.storyPoints) issue.storyPoints = 3;
    renderSprint(clientAnalyzeSprint(clientSprintState));
  }
}

document.getElementById('issueList').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-fix-key]');
  if (btn) autoFix(btn.dataset.fixKey);
});

document.getElementById('fixAllBtn').addEventListener('click', async () => {
  if (!latestSprint) return;
  for (const it of latestSprint.issues) {
    if (it.findings.length > 0) await autoFix(it.key);
  }
});

document.getElementById('resetBtn').addEventListener('click', async () => {
  if (useLocalApi) {
    const resp = await fetch('/api/reset', { method: 'POST' });
    const data = await resp.json();
    renderSprint(data.sprint);
    renderDecisions(data.decisions);
    return;
  }
  clientSprintState = JSON.parse(JSON.stringify(FALLBACK_SPRINT_SEED));
  clientDecisions = JSON.parse(JSON.stringify(FALLBACK_DECISIONS_SEED));
  renderSprint(clientAnalyzeSprint(clientSprintState));
  renderDecisions(clientDecisions);
});

document.getElementById('adrSearch').addEventListener('input', async (e) => {
  const q = e.target.value;
  if (useLocalApi) {
    const resp = await fetch(`/api/decisions?q=${encodeURIComponent(q)}`);
    const data = await resp.json();
    renderDecisions(data.decisions || []);
    return;
  }
  const low = q.toLowerCase();
  renderDecisions(clientDecisions.filter((d) => `${d.id} ${d.issueKey} ${d.component} ${d.title} ${d.rationale}`.toLowerCase().includes(low)));
});

document.getElementById('addAdrBtn').addEventListener('click', async () => {
  const title = document.getElementById('adrTitle').value.trim();
  const rationale = document.getElementById('adrRationale').value.trim();
  if (!title || !rationale) return;
  const payload = {
    issueKey: document.getElementById('adrIssue').value || 'PAY-409',
    component: document.getElementById('adrComponent').value || 'platform',
    title,
    rationale,
    owner: document.getElementById('adrOwner').value || 'Staff Engineer',
  };
  document.getElementById('adrTitle').value = '';
  document.getElementById('adrRationale').value = '';
  if (useLocalApi) {
    const resp = await fetch('/api/decisions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await resp.json();
    renderDecisions(data.decisions || []);
    return;
  }
  clientDecisions.unshift({ id: `ADR-0${41 + clientDecisions.length}`, ...payload, approvedAt: new Date().toISOString().slice(0, 10) });
  renderDecisions(clientDecisions);
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

document.querySelectorAll('.mcp-trigger').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const tool = btn.dataset.tool;
    const args = {};
    if (btn.dataset.issue) args.issueKey = btn.dataset.issue;
    if (btn.dataset.query) args.query = btn.dataset.query;
    if (useLocalApi) {
      const resp = await fetch('/api/mcp-simulate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool, arguments: args }) });
      document.getElementById('mcpOutput').textContent = JSON.stringify(await resp.json(), null, 2);
      return;
    }
    const r = clientAnalyzeSprint(clientSprintState);
    let result;
    if (tool === 'get_sprint_risk_radar') result = { verdict: r.verdict, releaseReadinessScore: r.releaseReadinessScore, counts: r.counts, tacticalChecklist: r.tacticalChecklist };
    else if (tool === 'audit_issue_readiness') result = r.issues.find((i) => i.key === args.issueKey) || r.issues[0];
    else result = { decisions: clientDecisions.filter((d) => `${d.title} ${d.rationale}`.toLowerCase().includes((args.query || '').toLowerCase())) };
    document.getElementById('mcpOutput').textContent = JSON.stringify({ jsonrpc: '2.0', id: Date.now(), tool, result }, null, 2);
  });
});

async function loadAll() {
  try {
    const [sprintResp, decResp] = await Promise.all([fetch('/api/sprint'), fetch('/api/decisions')]);
    if (!sprintResp.ok || !decResp.ok) throw new Error('Forge sandbox mode');
    renderSprint(await sprintResp.json());
    const dec = await decResp.json();
    renderDecisions(dec.decisions || []);
  } catch {
    useLocalApi = false;
    renderSprint(clientAnalyzeSprint(clientSprintState));
    renderDecisions(clientDecisions);
  }
}

loadAll();
