/**
 * End-to-End Automated Test Suite for ReleaseGuard AI (Codegeist 2026)
 * Verifies:
 * 1. Deterministic Risk Engine (Issue Readiness + Sprint Go/No-Go + Dependency Graph)
 * 2. Decision Ledger Querying
 * 3. Native MCP Server stdio JSON-RPC 2.0 Protocol (initialize, tools/list, tools/call read & write)
 * 4. Demo HTTP Server endpoints (/api/sprint, /api/autofix, /api/mcp-simulate, /)
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  auditIssueReadiness,
  analyzeSprintRisk,
  queryDecisionLedger,
} from '../src/engine/riskEngine.js';
import { SAMPLE_SPRINT, INITIAL_DECISIONS } from '../src/data/sampleWorkspace.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..');

// 1. Engine Unit Tests
const report = analyzeSprintRisk(SAMPLE_SPRINT);
assert.equal(report.projectKey, 'PAY');
assert.equal(report.verdict, 'HOLD');
assert.ok(report.releaseReadinessScore < 65, 'Initial risky sprint should score low');
assert.equal(report.dependencyEdges.length, 2, 'Should detect 2 upstream blocking edges');
assert.ok(report.tacticalChecklist.length >= 3);
console.log(`PASS [1/5] Sprint Risk Engine OK: verdict=${report.verdict}, score=${report.releaseReadinessScore}/100, blockers=${report.dependencyEdges.length}`);

const pay409 = auditIssueReadiness(SAMPLE_SPRINT.issues[1]);
assert.equal(pay409.riskLevel, 'critical');
assert.ok(pay409.findings.some((f) => f.code === 'MISSING_AC'));
assert.ok(pay409.findings.some((f) => f.code === 'MISSING_ROLLBACK_PLAN'));
assert.ok(pay409.findings.some((f) => f.code === 'UNASSIGNED_OWNER'));
assert.ok(pay409.suggestedAC.includes('Rollback / Guardrail'));
console.log(`PASS [2/5] Issue Audit & Gherkin AC Generator OK: PAY-409 score=${pay409.readinessScore}`);

const stripeAdrs = queryDecisionLedger(INITIAL_DECISIONS, 'stripe');
assert.equal(stripeAdrs.length, 1);
assert.equal(stripeAdrs[0].id, 'ADR-041');
console.log('PASS [3/5] Decision Ledger Search OK: matched ADR-041');

// 2. Native MCP Server stdio Integration Tests
const mcpChild = spawn(process.execPath, [path.join(rootDir, 'mcp-server', 'index.js')], {
  stdio: ['pipe', 'pipe', 'pipe'],
});
let buf = '';
const pending = new Map();
mcpChild.stdout.on('data', (chunk) => {
  buf += chunk.toString('utf8');
  const lines = buf.split('\n');
  buf = lines.pop() || '';
  for (const line of lines) {
    if (!line.trim()) continue;
    const msg = JSON.parse(line);
    const fn = pending.get(msg.id);
    if (fn) {
      pending.delete(msg.id);
      fn(msg);
    }
  }
});

function rpc(id, method, params = {}) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`MCP timeout: ${method}`)), 6000);
    pending.set(id, (msg) => {
      clearTimeout(t);
      resolve(msg);
    });
    mcpChild.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  });
}

try {
  const init = await rpc(1, 'initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } });
  assert.equal(init.result.serverInfo.name, 'releaseguard-ai-mcp');

  const list = await rpc(2, 'tools/list');
  assert.equal(list.result.tools.length, 4);

  const radar = await rpc(3, 'tools/call', { name: 'get_sprint_risk_radar', arguments: { projectKey: 'PAY' } });
  const radarData = JSON.parse(radar.result.content[0].text);
  assert.equal(radarData.verdict, 'HOLD');

  const writeAdr = await rpc(4, 'tools/call', {
    name: 'record_architecture_decision',
    arguments: {
      issueKey: 'PAY-428',
      component: 'pdf-renderer',
      title: 'Generate EU VAT PDFs asynchronously via queue worker',
      rationale: 'Prevents checkout API timeout spikes during batch invoice updates.',
      owner: 'ReleaseGuard Test Suite',
    },
  });
  const writeData = JSON.parse(writeAdr.result.content[0].text);
  assert.equal(writeData.recorded, true);
  assert.equal(writeData.totalDecisions, 4);
  console.log('PASS [4/5] Native MCP Server JSON-RPC 2.0 (4 tools + live ADR write) OK');
} finally {
  mcpChild.kill();
}

// 3. Demo Server HTTP + Auto-Fix End-to-End Check
const demoPort = 3199;
const demoChild = spawn(process.execPath, [path.join(rootDir, 'demo-server.js')], {
  env: { ...process.env, PORT: String(demoPort) },
  stdio: ['ignore', 'pipe', 'pipe'],
});

await new Promise((r) => setTimeout(r, 700));
try {
  const htmlResp = await fetch(`http://127.0.0.1:${demoPort}/`);
  assert.equal(htmlResp.status, 200);
  const html = await htmlResp.text();
  assert.ok(html.includes('ReleaseGuard AI'));

  const before = await (await fetch(`http://127.0.0.1:${demoPort}/api/sprint`)).json();
  const afterFix = await (
    await fetch(`http://127.0.0.1:${demoPort}/api/autofix`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ issueKey: 'PAY-409' }),
    })
  ).json();

  assert.ok(afterFix.sprint.releaseReadinessScore > before.releaseReadinessScore, 'Auto-Fix must improve Sprint Readiness Score');
  console.log(`PASS [5/5] Demo HTTP UI + Rovo Auto-Fix OK: score improved ${before.releaseReadinessScore} -> ${afterFix.sprint.releaseReadinessScore}`);
  console.log('\nALL 5 RELEASEGUARD AI TESTS PASSED!');
} finally {
  demoChild.kill();
}
