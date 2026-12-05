/**
 * Realistic enterprise Jira Sprint + Architecture Decision Ledger dataset
 * Used for offline demo preview, local MCP testing, and Codegeist judge evaluation mode.
 */

export const SAMPLE_SPRINT = {
  projectKey: 'PAY',
  sprintName: 'Sprint 42 — Q4 Checkout & Billing v3.2',
  releaseDate: '2026-12-18',
  issues: [
    {
      key: 'PAY-401',
      summary: 'Migrate Stripe webhook signature verification to v2 signing keys',
      description:
        'Update webhook handler in billing-service to verify v2 headers. Needs rollout before Q4 peak traffic.',
      status: 'In Progress',
      priority: 'Highest',
      assignee: 'Elena Rostova',
      storyPoints: 5,
      daysInStatus: 6,
      blockedBy: [
        { key: 'SEC-118', status: 'In Review', summary: 'Rotate Vault webhook secrets in prod-us-east' },
      ],
    },
    {
      key: 'PAY-409',
      summary: 'Schema migration: add multi-currency ledger precision column',
      description:
        'Alter invoices table to store 6-decimal FX rates for EU/UK enterprise settlements.',
      status: 'To Do',
      priority: 'High',
      assignee: null,
      storyPoints: null,
      daysInStatus: 4,
      blockedBy: [
        { key: 'PAY-401', status: 'In Progress', summary: 'Migrate Stripe webhook signature verification' },
      ],
    },
    {
      key: 'PAY-415',
      summary: 'Add OAuth token refresh retry guard for enterprise SSO users',
      description:
        'Acceptance Criteria:\n- [ ] Given an expired OAuth token, When API call returns 401, Then refresh once with jitter backoff.\n- [ ] Feature flag oauth_retry_v2 controls rollout with instant kill switch.',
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
      description:
        'Reduce initial checkout bundle by 110KB. Acceptance Criteria:\n- [ ] Given EU shopper opens checkout, When tax preview loads, Then LCP stays under 1.8s.\n- [ ] Canary toggle enabled for 10% rollout.',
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
      description:
        'Customers asked to regenerate PDFs after updating EU VAT ID. Hook into account settings save handler.',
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
      description:
        'Ensure Finance Viewer cannot trigger refunds or modify payout IBAN. Done when:\n- [ ] Given Finance Viewer role, When calling POST /refunds, Then HTTP 403 returned.\n- [ ] Rollback via permission policy snapshot.',
      status: 'In Progress',
      priority: 'Highest',
      assignee: 'Elena Rostova',
      storyPoints: 2,
      daysInStatus: 1,
      blockedBy: [],
    },
  ],
};

export const INITIAL_DECISIONS = [
  {
    id: 'ADR-041',
    issueKey: 'PAY-401',
    component: 'billing-webhooks',
    title: 'Dual-key webhook validation window during Stripe secret rotation',
    rationale:
      'Keep both legacy and v2 signing secrets valid for 72 hours behind feature flag `stripe_sig_v2` to avoid dropping in-flight enterprise renewal webhooks.',
    owner: 'Elena Rostova',
    approvedAt: '2026-12-02',
    status: 'Approved',
  },
  {
    id: 'ADR-042',
    issueKey: 'PAY-409',
    component: 'fx-ledger-db',
    title: 'Expand-and-contract zero-downtime migration for 6-decimal FX rates',
    rationale:
      'Avoid blocking ALTER TABLE locks on 42M invoice rows; add nullable column first, dual-write for 48h, backfill in batches of 5k, then switch reads.',
    owner: 'Platform DBA Guild',
    approvedAt: '2026-12-04',
    status: 'Approved',
  },
  {
    id: 'ADR-043',
    issueKey: 'PAY-415',
    component: 'sso-auth',
    title: 'Single-flight mutex for concurrent OAuth refresh requests',
    rationale:
      'Prevent token revocation storms when 4+ parallel dashboard widgets hit 401 simultaneously.',
    owner: 'Marcus Vance',
    approvedAt: '2026-12-05',
    status: 'Approved',
  },
];
