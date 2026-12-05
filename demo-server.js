/**
 * Zero-dependency local interactive server for ReleaseGuard AI (Codegeist 2026)
 * Lets judges and demo recordings run the exact Custom UI + live Risk Engine + Rovo Auto-Fix + MCP simulator locally.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  auditIssueReadiness,
  analyzeSprintRisk,
  queryDecisionLedger,
} from './src/engine/riskEngine.js';
import { SAMPLE_SPRINT, INITIAL_DECISIONS } from './src/data/sampleWorkspace.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATIC_DIR = path.join(__dirname, 'static', 'dashboard');
const PORT = Number(process.env.PORT || 3099);

let sprintState = structuredClone(SAMPLE_SPRINT);
let decisionsState = structuredClone(INITIAL_DECISIONS);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);

  if (url.pathname === '/api/sprint' && req.method === 'GET') {
    return sendJson(res, 200, analyzeSprintRisk(sprintState));
  }

  if (url.pathname === '/api/autofix' && req.method === 'POST') {
    const body = await readBody(req);
    const key = String(body.issueKey || '').toUpperCase();
    const issue = sprintState.issues.find((i) => i.key === key);
    if (!issue) return sendJson(res, 404, { error: 'Issue not found' });
    const audited = auditIssueReadiness(issue);
    if (!issue.description.includes('Auto-Generated Acceptance Criteria')) {
      issue.description = `${issue.description}\n\n${audited.suggestedAC}`;
    }
    if (!issue.assignee) issue.assignee = 'Elena Rostova (Auto-Assigned DRI)';
    if (!issue.storyPoints) issue.storyPoints = 3;
    return sendJson(res, 200, {
      fixedIssue: auditIssueReadiness(issue),
      sprint: analyzeSprintRisk(sprintState),
    });
  }

  if (url.pathname === '/api/reset' && req.method === 'POST') {
    sprintState = structuredClone(SAMPLE_SPRINT);
    decisionsState = structuredClone(INITIAL_DECISIONS);
    return sendJson(res, 200, {
      sprint: analyzeSprintRisk(sprintState),
      decisions: decisionsState,
    });
  }

  if (url.pathname === '/api/decisions' && req.method === 'GET') {
    const q = url.searchParams.get('q') || '';
    return sendJson(res, 200, {
      decisions: queryDecisionLedger(decisionsState, q),
    });
  }

  if (url.pathname === '/api/decisions' && req.method === 'POST') {
    const body = await readBody(req);
    const entry = {
      id: `ADR-0${41 + decisionsState.length}`,
      issueKey: String(body.issueKey || 'PAY-401').toUpperCase(),
      component: String(body.component || 'billing-core'),
      title: String(body.title || 'New Architecture Decision').trim(),
      rationale: String(body.rationale || '').trim(),
      owner: String(body.owner || 'Staff Engineer'),
      approvedAt: new Date().toISOString().slice(0, 10),
      status: 'Approved',
    };
    decisionsState.unshift(entry);
    return sendJson(res, 200, { entry, decisions: decisionsState });
  }

  if (url.pathname === '/api/mcp-simulate' && req.method === 'POST') {
    const body = await readBody(req);
    const tool = body.tool || 'get_sprint_risk_radar';
    const args = body.arguments || {};
    let payload;
    if (tool === 'get_sprint_risk_radar') {
      const r = analyzeSprintRisk(sprintState);
      payload = {
        verdict: r.verdict,
        releaseReadinessScore: r.releaseReadinessScore,
        counts: r.counts,
        tacticalChecklist: r.tacticalChecklist,
      };
    } else if (tool === 'audit_issue_readiness') {
      const target =
        sprintState.issues.find((i) => i.key === String(args.issueKey || 'PAY-401').toUpperCase()) ||
        sprintState.issues[0];
      payload = auditIssueReadiness(target);
    } else {
      payload = { decisions: queryDecisionLedger(decisionsState, args.query || '') };
    }
    return sendJson(res, 200, {
      jsonrpc: '2.0',
      id: Date.now(),
      tool,
      result: payload,
    });
  }

  // Static dashboard files
  const relPath = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
  const fullPath = path.join(STATIC_DIR, relPath);
  if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
    const ext = path.extname(fullPath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(fullPath).pipe(res);
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, () => {
  console.log(`ReleaseGuard AI Demo running at http://localhost:${PORT}`);
});
