#!/usr/bin/env node
/**
 * ReleaseGuard AI — Native Model Context Protocol (MCP) Server for Codegeist 2026
 * Allows Cursor, Claude Code, Windsurf, and Antigravity to query live Jira Sprint risk,
 * inspect ticket readiness, and read/write the Architecture Decision Ledger over stdio JSON-RPC 2.0.
 */

import readline from 'node:readline';
import {
  auditIssueReadiness,
  analyzeSprintRisk,
  queryDecisionLedger,
} from '../src/engine/riskEngine.js';
import { SAMPLE_SPRINT, INITIAL_DECISIONS } from '../src/data/sampleWorkspace.js';

const SERVER_INFO = { name: 'releaseguard-ai-mcp', version: '1.0.0' };
const PROTOCOL_VERSION = '2024-11-05';

let sprintState = structuredClone(SAMPLE_SPRINT);
let decisionsState = structuredClone(INITIAL_DECISIONS);

const TOOLS = [
  {
    name: 'get_sprint_risk_radar',
    description:
      'Compute the deterministic 0-100 Release Readiness Score, Go/No-Go verdict, dependency blocker graph, and prioritized tactical checklist for the active Jira sprint.',
    inputSchema: {
      type: 'object',
      properties: {
        projectKey: {
          type: 'string',
          description: 'Jira project key (default PAY)',
          default: 'PAY',
        },
      },
    },
  },
  {
    name: 'audit_issue_readiness',
    description:
      'Audit a single Jira issue for missing Acceptance Criteria, unresolved blockers, missing rollback plans, and generate ready-to-paste Gherkin AC.',
    inputSchema: {
      type: 'object',
      properties: {
        issueKey: {
          type: 'string',
          description: 'Jira issue key (e.g. PAY-401, PAY-409)',
        },
      },
      required: ['issueKey'],
    },
  },
  {
    name: 'query_decision_ledger',
    description:
      'Search the ReleaseGuard Architecture Decision Ledger (ADRs) so your AI coding agent respects team architecture constraints before editing code.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Keyword, issue key, or component name (e.g. stripe, fx, oauth)',
        },
      },
    },
  },
  {
    name: 'record_architecture_decision',
    description:
      'Log a new Architecture Decision Record (ADR) linked to a Jira issue directly from your IDE / AI coding agent.',
    inputSchema: {
      type: 'object',
      properties: {
        issueKey: { type: 'string', description: 'Related Jira issue key (e.g. PAY-409)' },
        component: { type: 'string', description: 'System component (e.g. billing-webhooks)' },
        title: { type: 'string', description: 'Concise decision title' },
        rationale: { type: 'string', description: 'Why this architecture decision was chosen' },
        owner: { type: 'string', description: 'Decision owner / author' },
      },
      required: ['issueKey', 'title', 'rationale'],
    },
  },
];

function send(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

function executeTool(name, args = {}) {
  switch (name) {
    case 'get_sprint_risk_radar': {
      const report = analyzeSprintRisk({
        ...sprintState,
        projectKey: String(args.projectKey || sprintState.projectKey).toUpperCase(),
      });
      return report;
    }
    case 'audit_issue_readiness': {
      const key = String(args.issueKey || '').toUpperCase();
      const issue = sprintState.issues.find((i) => i.key === key);
      if (!issue) {
        throw new Error(`Issue ${key} not found in active sprint. Available: ${sprintState.issues.map((i) => i.key).join(', ')}`);
      }
      return auditIssueReadiness(issue);
    }
    case 'query_decision_ledger': {
      const matches = queryDecisionLedger(decisionsState, args.query || '');
      return { totalMatches: matches.length, decisions: matches };
    }
    case 'record_architecture_decision': {
      const entry = {
        id: `ADR-0${41 + decisionsState.length}`,
        issueKey: String(args.issueKey).toUpperCase(),
        component: String(args.component || 'platform'),
        title: String(args.title),
        rationale: String(args.rationale),
        owner: String(args.owner || 'AI Coding Agent'),
        approvedAt: new Date().toISOString().slice(0, 10),
        status: 'Approved',
      };
      decisionsState.unshift(entry);
      return { recorded: true, entry, totalDecisions: decisionsState.length };
    }
    default:
      throw new Error(`Unknown MCP tool: ${name}`);
  }
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const msg = JSON.parse(trimmed);
    const { id, method, params } = msg;
    if (id === undefined || id === null) return;

    if (method === 'initialize') {
      return send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
    }
    if (method === 'ping') {
      return send({ jsonrpc: '2.0', id, result: {} });
    }
    if (method === 'tools/list') {
      return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    }
    if (method === 'tools/call') {
      try {
        const result = executeTool(params?.name, params?.arguments || {});
        return send({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
            isError: false,
          },
        });
      } catch (err) {
        return send({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: `Error: ${err.message}` }],
            isError: true,
          },
        });
      }
    }
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (err) {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: err.message } });
  }
});
