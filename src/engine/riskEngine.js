/**
 * ReleaseGuard AI — Deterministic Sprint Risk & Readiness Engine
 * 100% pure zero-dependency ES module: runs identically inside Atlassian Forge runtime,
 * local MCP server, demo server, and automated unit tests.
 */

const HIGH_RISK_KEYWORDS = [
  'migration', 'schema', 'drop table', 'auth', 'oauth', 'payment', 'billing',
  'stripe', 'webhook', 'encryption', 'security', 'permission', 'rbac', 'deploy',
];

const AC_MARKERS = [
  'acceptance criteria', 'given ', 'when ', 'then ', '- [ ]', '* [ ]',
  'done when', 'definition of done', 'expected behavior', 'ac:',
];

const ROLLBACK_MARKERS = [
  'rollback', 'feature flag', 'kill switch', 'canary', 'revert', 'fallback', 'toggle',
];

export function auditIssueReadiness(issue) {
  const key = String(issue.key || 'UNKNOWN');
  const summary = String(issue.summary || '');
  const description = String(issue.description || '');
  const text = `${summary}\n${description}`.toLowerCase();
  const status = String(issue.status || 'To Do');
  const priority = String(issue.priority || 'Medium');
  const storyPoints = issue.storyPoints ?? null;
  const assignee = issue.assignee || null;
  const daysInStatus = Number(issue.daysInStatus || 0);
  const blockers = Array.isArray(issue.blockedBy) ? issue.blockedBy : [];
  const openBlockers = blockers.filter((b) => String(b.status || '').toLowerCase() !== 'done');

  const findings = [];
  let penalty = 0;

  // 1. Acceptance Criteria completeness
  const hasAC = AC_MARKERS.some((m) => text.includes(m));
  if (!hasAC) {
    penalty += 28;
    findings.push({
      code: 'MISSING_AC',
      severity: 'high',
      title: 'Missing testable Acceptance Criteria',
      detail: 'No explicit Given/When/Then or checklist criteria found in issue description.',
      fixAction: 'Attach deterministic Gherkin acceptance checklist before sprint lock.',
    });
  }

  // 2. Unresolved upstream blockers
  if (openBlockers.length > 0) {
    const pts = Math.min(35, openBlockers.length * 20);
    penalty += pts;
    findings.push({
      code: 'UNRESOLVED_BLOCKER',
      severity: 'critical',
      title: `Blocked by ${openBlockers.length} unfinished upstream ticket(s)`,
      detail: `Open dependencies: ${openBlockers.map((b) => `${b.key} (${b.status})`).join(', ')}.`,
      fixAction: 'Resolve or decouple upstream dependencies before release cut.',
    });
  }

  // 3. High-risk change without rollback / feature-flag guard
  const matchedRiskTerms = HIGH_RISK_KEYWORDS.filter((k) => text.includes(k));
  const hasRollback = ROLLBACK_MARKERS.some((m) => text.includes(m));
  if (matchedRiskTerms.length > 0 && !hasRollback) {
    penalty += 22;
    findings.push({
      code: 'MISSING_ROLLBACK_PLAN',
      severity: 'high',
      title: 'High-risk surface lacks rollback or feature-flag plan',
      detail: `Sensitive keywords detected (${matchedRiskTerms.slice(0, 4).join(', ')}) with no rollback/feature-flag strategy.`,
      fixAction: 'Document explicit rollback steps or gate behind a feature flag.',
    });
  }

  // 4. Unassigned ownership
  if (!assignee) {
    penalty += 15;
    findings.push({
      code: 'UNASSIGNED_OWNER',
      severity: 'medium',
      title: 'No owner assigned',
      detail: 'Ticket is in active sprint scope without a single accountable owner.',
      fixAction: 'Assign a DRI (Directly Responsible Individual) immediately.',
    });
  }

  // 5. Missing effort estimate
  if (storyPoints === null || storyPoints === undefined || Number(storyPoints) <= 0) {
    penalty += 10;
    findings.push({
      code: 'UNESTIMATED_EFFORT',
      severity: 'low',
      title: 'Missing story points / effort estimate',
      detail: 'Unestimated scope distorts sprint velocity and burn-down forecasting.',
      fixAction: 'Estimate effort (1–8 points) or split if >8.',
    });
  }

  // 6. Stale / stuck in progress
  if (daysInStatus >= 5 && status.toLowerCase() !== 'done') {
    penalty += 12;
    findings.push({
      code: 'STALE_IN_PROGRESS',
      severity: 'medium',
      title: `Stalled for ${daysInStatus} days in "${status}"`,
      detail: 'Extended dwell time signals hidden technical or review bottlenecks.',
      fixAction: 'Escalate in daily standup or break into smaller mergeable PRs.',
    });
  }

  const readinessScore = Math.max(5, Math.min(100, 100 - penalty));
  const riskLevel =
    readinessScore < 50 ? 'critical' : readinessScore < 75 ? 'warning' : 'ready';

  const suggestedAC = buildSuggestedAC(summary, matchedRiskTerms);

  return {
    key,
    summary,
    status,
    priority,
    assignee: assignee || 'Unassigned',
    storyPoints: storyPoints ?? 0,
    daysInStatus,
    readinessScore,
    riskLevel,
    openBlockers,
    matchedRiskTerms,
    findings,
    suggestedAC,
  };
}

function buildSuggestedAC(summary, riskTerms) {
  const cleanTitle = summary.trim() || 'the target feature';
  const lines = [
    `### Auto-Generated Acceptance Criteria (ReleaseGuard AI)`,
    `- [ ] **Given** an authenticated user on the target workflow, **When** executing "${cleanTitle}", **Then** the expected state persists with zero unhandled errors.`,
    `- [ ] **Negative Path**: Invalid inputs or upstream timeouts return a structured error response without corrupting data.`,
    `- [ ] **Observability**: Key latency and failure metrics emit structured logs with correlation IDs.`,
  ];
  if (riskTerms.length > 0) {
    lines.push(
      `- [ ] **Rollback / Guardrail (${riskTerms.slice(0, 3).join(', ')})**: Change is gated behind a feature flag and verified with a documented 1-command rollback procedure.`
    );
  }
  return lines.join('\n');
}

export function analyzeSprintRisk(sprintPayload) {
  const sprintName = sprintPayload.sprintName || 'Active Sprint';
  const projectKey = sprintPayload.projectKey || 'CORE';
  const releaseDate = sprintPayload.releaseDate || '2026-12-18';
  const issues = Array.isArray(sprintPayload.issues) ? sprintPayload.issues : [];

  const audited = issues.map(auditIssueReadiness);
  const avgScore = audited.length
    ? Math.round(audited.reduce((acc, i) => acc + i.readinessScore, 0) / audited.length)
    : 100;

  const criticalCount = audited.filter((i) => i.riskLevel === 'critical').length;
  const warningCount = audited.filter((i) => i.riskLevel === 'warning').length;
  const readyCount = audited.filter((i) => i.riskLevel === 'ready').length;

  // Extra penalty for multiple critical issues in same release window
  const releaseReadinessScore = Math.max(
    8,
    Math.min(100, avgScore - criticalCount * 6)
  );

  const verdict =
    releaseReadinessScore >= 80 && criticalCount === 0
      ? 'GO'
      : releaseReadinessScore >= 55
        ? 'CAUTION'
        : 'HOLD';

  // Dependency graph edges
  const dependencyEdges = [];
  for (const item of audited) {
    for (const blk of item.openBlockers) {
      dependencyEdges.push({
        from: blk.key,
        fromStatus: blk.status,
        to: item.key,
        toSummary: item.summary,
        severity: 'blocking',
      });
    }
  }

  // Prioritized tactical checklist for today
  const tacticalChecklist = audited
    .filter((i) => i.findings.length > 0)
    .sort((a, b) => a.readinessScore - b.readinessScore)
    .slice(0, 5)
    .map((i) => ({
      issueKey: i.key,
      readinessScore: i.readinessScore,
      riskLevel: i.riskLevel,
      topFinding: i.findings[0].title,
      action: i.findings[0].fixAction,
    }));

  const metricBreakdown = {
    acCoveragePct: audited.length
      ? Math.round(
          (audited.filter((i) => !i.findings.some((f) => f.code === 'MISSING_AC')).length /
            audited.length) *
            100
        )
      : 100,
    rollbackCoveragePct: audited.length
      ? Math.round(
          (audited.filter((i) => !i.findings.some((f) => f.code === 'MISSING_ROLLBACK_PLAN')).length /
            audited.length) *
            100
        )
      : 100,
    unblockedPct: audited.length
      ? Math.round(
          (audited.filter((i) => i.openBlockers.length === 0).length / audited.length) * 100
        )
      : 100,
    ownershipPct: audited.length
      ? Math.round(
          (audited.filter((i) => i.assignee !== 'Unassigned').length / audited.length) * 100
        )
      : 100,
  };

  return {
    projectKey,
    sprintName,
    releaseDate,
    releaseReadinessScore,
    verdict,
    counts: {
      total: audited.length,
      critical: criticalCount,
      warning: warningCount,
      ready: readyCount,
    },
    metricBreakdown,
    dependencyEdges,
    tacticalChecklist,
    issues: audited.sort((a, b) => a.readinessScore - b.readinessScore),
    auditedAt: new Date().toISOString(),
  };
}

export function queryDecisionLedger(decisions, query = '') {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return decisions;
  return decisions.filter((d) =>
    `${d.id} ${d.issueKey} ${d.component} ${d.title} ${d.rationale} ${d.owner}`
      .toLowerCase()
      .includes(q)
  );
}
