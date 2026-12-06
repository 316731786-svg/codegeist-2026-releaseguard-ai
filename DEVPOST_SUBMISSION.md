# Codegeist 2026 Devpost 提交全套物料（ReleaseGuard AI）

> **参赛地址**：https://codegeist2026.devpost.com/
> **截止日期**：2026 年 12 月 22 日
> **目标奖池**：主赛道 Software Teams（`$15,000` / `$8,000` / `$5,000`）+ 特别奖 `Best App with Atlassian MCP`（`$1,500` × 6）+ `Best Rovo Agents`（`$1,500` × 6）+ `Best Marketplace Published App`（`$1,500` × 6）

---

## 一、Devpost 英文标题与简介（直接粘贴）

- **Project Title**: `ReleaseGuard AI — Sprint Risk Radar, Rovo Coach & Native MCP Server`
- **Tagline (≤100 chars)**: `Ship Jira releases with confidence: deterministic 0-100 risk audits, Rovo AC auto-fix & IDE MCP context.`

## 二、Devpost 英文 Story 正文（直接粘贴）

```markdown
## Inspiration
Most production outages don't happen because engineers forgot how to write code — they happen because **context leaked between Jira planning and IDE execution**: a billing or schema migration ticket entered the sprint without Acceptance Criteria, lacked a feature-flag rollback plan, or hid behind an unmerged security dependency, while the developer's AI coding assistant (Cursor / Claude Code) had zero visibility into team architecture decisions.

## What it does
**ReleaseGuard AI** embeds a zero-hallucination release safety layer across Jira Cloud, Rovo, and local AI IDEs:
1. **Deterministic Release Readiness Radar (0–100 + GO/CAUTION/HOLD)**: Evaluates active Jira sprint tickets across 6 engineering guardrails (Acceptance Criteria coverage, unresolved blockers, sensitive-surface rollback guardrails, DRI ownership, estimation, and dwell time).
2. **Rovo Readiness Sentinel (`rovo:agent` + `rovo:action`)**: Audits tickets on demand and auto-generates testable Gherkin Acceptance Criteria + rollback checklists in one click.
3. **Interactive Blocker Dependency Graph**: Highlights cross-issue blocking chains (`SEC-118 → PAY-401 → PAY-409`) before release freeze.
4. **Architecture Decision Ledger (ADRs) + Native MCP Server**: Exposes 4 standard JSON-RPC 2.0 MCP tools (`get_sprint_risk_radar`, `audit_issue_readiness`, `query_decision_ledger`, `record_architecture_decision`) so Cursor, Claude Code, and Windsurf can query Jira release guardrails and record new ADRs directly from the developer's editor.

## How we built it
- **Atlassian Forge (`manifest.yml`, `jira:projectPage`, `jira:issuePanel`, `rovo:agent`, `action`)**: Serverless Jira Cloud integration using Jira REST API v3 and Forge App Storage.
- **Deterministic Risk Engine (`src/engine/riskEngine.js`)**: Pure, zero-dependency, unit-tested scoring engine shared across Forge Cloud, Rovo Actions, and the MCP Server so scores are 100% reproducible.
- **High-Craft Custom UI Dashboard**: Linear-inspired dark telemetry cockpit featuring an animated SVG readiness gauge, live Rovo Auto-Fix, SVG blocker graph, Decision Ledger, and an embedded Live MCP Inspector.
- **Native MCP Server (`mcp-server/index.js`)**: Zero-dependency stdio JSON-RPC 2.0 server verified with end-to-end automated integration tests.
```

---

## 三、3 分钟高分参赛视频逐秒分镜脚本（录屏即可，无需出镜）

1. **0:00–0:30（痛点引入）**：打开 `http://localhost:3099`（或 Jira Cloud Forge 面板），展示仪表盘初始红色的 **`HOLD` (40/100)** 状态，指出 `PAY-401`（Stripe 密钥迁移缺回滚）和 `PAY-409`（数据库 Schema 迁移无负责人+无 AC）。
2. **0:30–1:15（核心互动高潮）**：切换到 Ticket Readiness Matrix，点击 `PAY-409` 的 **`✨ Rovo Auto-Fix AC`**，观众肉眼看到 Gherkin AC + Rollback Guardrail 自动补全、顶部环形仪表盘平滑跳升！再点顶部 **`✨ Rovo Auto-Fix Top Risks`** 展示全盘从红变绿。
3. **1:15–1:55（阻塞链 + 决策账本）**：点 **Blocker Dependency Graph** 展示 `SEC-118 → PAY-401 → PAY-409` 红线阻塞链；点 **Decision Ledger** 新增一条真实 ADR 并搜索过滤。
4. **1:55–2:40（拿 `$1,500` MCP 特别奖的关键画面！）**：点 **Live MCP IDE Inspector**，依次触发 `get_sprint_risk_radar` 和 `query_decision_ledger("stripe")`，展示实时返回给 Cursor / Claude Code 的结构化 JSON-RPC 2.0 载荷；顺便在终端跑一下 `npm test` 展示 5/5 绿色通过！
5. **2:40–3:00（商业价值收尾）**：总结“Build with context, ship with confidence — Ready for Atlassian Marketplace”。

---

## 四、Atlassian Cloud 实测部署凭证 & 拿奖最后一步清单
- **GitHub 开源仓库**：`https://github.com/316731786-svg/codegeist-2026-releaseguard-ai`
- **Atlassian Forge App ID**：`ari:cloud:ecosystem::app/97f330fe-1000-4b6c-8103-8840745e8e26`（Developer Space：`ReleaseGuard Studio`）
- **云端部署状态**：✅ `development` 与 `production`（v2.0.0）均已通过 `forge lint`（0 报错）并成功部署，已获官方 **Runs on Atlassian** 资格认证！
- **已安装 Jira Cloud 测试站点**：`https://316731786.atlassian.net`（Installation ID：`2a10efbb-939c-4b88-95a6-c857b959ea24`）
- **评委分享安装链接生成后台**：`https://developer.atlassian.com/console/myapps/97f330fe-1000-4b6c-8103-8840745e8e26/manage/distribution`

### 仅剩最后 1 步即可交卷参赛（12 月 22 日前）：
1. 按上方「三、3 分钟高分参赛视频逐秒分镜脚本」录屏 3 分钟（直接在 `https://316731786.atlassian.net` 的 ReleaseGuard AI Radar 页面或本地 `http://localhost:3099` 录均可）并上传 YouTube（设为 Public 或 Unlisted）。
2. 打开 `https://codegeist2026.devpost.com/`，粘贴上方标题、简介、Story、YouTube 链接、GitHub 仓库链接及 Distribution 分享安装链接，提交即可冲击 `$120,000` 奖池！
