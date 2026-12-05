let latestSprint = null;

function scoreColor(score) {
  if (score >= 80) return '#10b981';
  if (score >= 55) return '#f59e0b';
  return '#f43f5e';
}

function renderSprint(data) {
  latestSprint = data;
  document.getElementById('sprintMeta').textContent = `${data.projectKey} • ${data.sprintName}`;
  document.getElementById('releaseDateTag').textContent = `Target: ${data.releaseDate}`;

  const verdictEl = document.getElementById('verdictBadge');
  verdictEl.textContent = `VERDICT: ${data.verdict}`;
  verdictEl.className = `pill ${
    data.verdict === 'GO' ? 'pill-go' : data.verdict === 'CAUTION' ? 'pill-caution' : 'pill-hold'
  }`;

  const score = data.releaseReadinessScore;
  const col = scoreColor(score);
  const scoreEl = document.getElementById('gaugeScore');
  scoreEl.textContent = score;
  scoreEl.style.color = col;

  const circumference = 2 * Math.PI * 74;
  const circle = document.getElementById('gaugeCircle');
  circle.style.stroke = col;
  circle.style.strokeDashoffset = circumference * (1 - score / 100);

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
    .map(
      (b) => `
      <div class="metric-row">
        <div class="metric-head"><span>${b.label}</span><strong style="color:${scoreColor(b.val)}">${b.val}%</strong></div>
        <div class="bar-bg"><div class="bar-fill" style="width:${b.val}%;background:${scoreColor(b.val)};"></div></div>
      </div>`
    )
    .join('');

  const tacEl = document.getElementById('tacticalList');
  if (!data.tacticalChecklist.length) {
    tacEl.innerHTML = '<div style="color:#34d399;font-size:13px;">✓ All sprint tickets meet release guardrails. Ready to ship!</div>';
  } else {
    tacEl.innerHTML = data.tacticalChecklist
      .map(
        (t) => `
        <div class="tactical-item ${t.riskLevel === 'warning' ? 'warning' : ''}">
          <strong>${t.issueKey} (Score ${t.readinessScore}) — ${t.topFinding}</strong>
          <p>${t.action}</p>
        </div>`
      )
      .join('');
  }

  document.getElementById('issueList').innerHTML = data.issues
    .map((it) => {
      const pillCls =
        it.riskLevel === 'ready' ? 'pill-go' : it.riskLevel === 'warning' ? 'pill-caution' : 'pill-hold';
      const findingsHtml = it.findings.length
        ? it.findings
            .map(
              (f) => `
              <div class="finding-chip ${f.severity}">
                <strong>[${f.severity.toUpperCase()}] ${f.title}</strong>
                <span>${f.detail} → <em>${f.fixAction}</em></span>
              </div>`
            )
            .join('')
        : '<div style="font-size:12px;color:#34d399;margin-top:8px;">✓ All deterministic checks passed (AC, Rollback, Ownership, Unblocked)</div>';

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
            <div style="display:flex;gap:8px;align-items:center;">
              <span class="pill ${pillCls}">Score ${it.readinessScore}/100</span>
              ${
                it.findings.length
                  ? `<button class="btn-fix" onclick="autoFix('${it.key}')">✨ Rovo Auto-Fix AC</button>`
                  : ''
              }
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
    container.innerHTML = '<div style="color:#34d399;font-size:13px;">✓ Zero unresolved cross-ticket blockers in this sprint.</div>';
    return;
  }
  const height = Math.max(150, edges.length * 86 + 30);
  const svgRows = edges
    .map((e, idx) => {
      const y = 44 + idx * 80;
      return `
        <g>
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
    el.innerHTML = '<div style="color:var(--muted);font-size:13px;">No matching architecture decisions found.</div>';
    return;
  }
  el.innerHTML = list
    .map(
      (d) => `
      <div class="adr-card">
        <div class="adr-head">
          <div><span class="issue-key">${d.id}</span><span class="pill pill-mcp">${d.issueKey}</span> <span style="color:var(--muted);margin-left:6px;">${d.component}</span></div>
          <span style="color:var(--dim);">${d.approvedAt}</span>
        </div>
        <strong style="font-size:14px;display:block;margin-bottom:4px;">${d.title}</strong>
        <p style="font-size:12px;color:var(--muted);">${d.rationale}</p>
        <div style="font-size:11px;color:#34d399;margin-top:6px;">Approved by ${d.owner}</div>
      </div>`
    )
    .join('');
}

async function loadAll() {
  const [sprintResp, decResp] = await Promise.all([fetch('/api/sprint'), fetch('/api/decisions')]);
  renderSprint(await sprintResp.json());
  const dec = await decResp.json();
  renderDecisions(dec.decisions || []);
}

window.autoFix = async (issueKey) => {
  const resp = await fetch('/api/autofix', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ issueKey }),
  });
  const data = await resp.json();
  if (data.sprint) renderSprint(data.sprint);
};

document.getElementById('fixAllBtn').addEventListener('click', async () => {
  if (!latestSprint) return;
  for (const it of latestSprint.issues) {
    if (it.findings.length > 0) {
      await window.autoFix(it.key);
    }
  }
});

document.getElementById('resetBtn').addEventListener('click', async () => {
  const resp = await fetch('/api/reset', { method: 'POST' });
  const data = await resp.json();
  renderSprint(data.sprint);
  renderDecisions(data.decisions);
});

document.getElementById('adrSearch').addEventListener('input', async (e) => {
  const resp = await fetch(`/api/decisions?q=${encodeURIComponent(e.target.value)}`);
  const data = await resp.json();
  renderDecisions(data.decisions || []);
});

document.getElementById('addAdrBtn').addEventListener('click', async () => {
  const title = document.getElementById('adrTitle').value.trim();
  const rationale = document.getElementById('adrRationale').value.trim();
  if (!title || !rationale) return alert('Title and rationale are required.');
  const resp = await fetch('/api/decisions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      issueKey: document.getElementById('adrIssue').value,
      component: document.getElementById('adrComponent').value,
      title,
      rationale,
      owner: document.getElementById('adrOwner').value,
    }),
  });
  const data = await resp.json();
  document.getElementById('adrTitle').value = '';
  document.getElementById('adrRationale').value = '';
  renderDecisions(data.decisions || []);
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
    const resp = await fetch('/api/mcp-simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool, arguments: args }),
    });
    const json = await resp.json();
    document.getElementById('mcpOutput').textContent = JSON.stringify(json, null, 2);
  });
});

loadAll();
