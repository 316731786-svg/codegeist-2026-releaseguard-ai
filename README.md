# ReleaseGuard AI — Jira Sprint Risk Radar, Rovo Coach & Atlassian MCP Server

> **Built for Codegeist 2026 ("Build with context. Ship with confidence.")**
> Target Tracks: **Apps for Software Teams** • **Best App with Atlassian MCP** • **Best Rovo Agents** • **Best Marketplace Published App**

ReleaseGuard AI prevents broken releases by combining **deterministic Jira sprint risk auditing (0–100)**, a **Rovo Readiness Agent** that auto-drafts missing Acceptance Criteria & rollback guardrails, a **Decision Ledger (ADRs)**, and a **native Model Context Protocol (MCP) server** so external AI coding assistants (**Cursor, Claude Code, Windsurf**) check Jira release context before merging code.

## Key Capabilities

1. **Deterministic Release Readiness Gauge (0–100 + GO / CAUTION / HOLD)**: Audits every active Jira ticket against 6 zero-hallucination guardrails (Acceptance Criteria, Unresolved Upstream Blockers, High-Risk Surface Rollback Plans, DRI Ownership, Story Point Estimation, Stale Dwell Time).
2. **One-Click Rovo Auto-Fix AC**: Drafts ready-to-paste Gherkin Acceptance Criteria and rollback checklists for sensitive billing/auth/schema tickets.
3. **Critical-Path Blocker Dependency Graph**: Visualizes cross-ticket release blockers (`SEC-118 → PAY-401 → PAY-409`) directly inside Jira.
4. **Architecture Decision Ledger (ADRs) + Native MCP Server**: Exposes 4 JSON-RPC 2.0 MCP tools (`get_sprint_risk_radar`, `audit_issue_readiness`, `query_decision_ledger`, `record_architecture_decision`) so local IDEs stay synced with Jira architecture decisions.

## Run Locally (Zero External Dependencies — Node.js 18+)

```bash
# Run full automated test suite (Risk Engine + MCP stdio + HTTP Demo)
npm test

# Launch interactive Custom UI Dashboard (http://localhost:3099)
npm run demo

# Run standalone MCP Server over stdio for Cursor / Claude Code
npm run mcp
```

## Deploy to Atlassian Jira Cloud (Forge)

```bash
npm install -g @forge/cli
forge login
forge register
forge deploy
forge install
```
