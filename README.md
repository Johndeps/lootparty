# ShipCheck for Jira — Codegeist 2026 entry (draft, not submitted)

Deadline risk radar for Jira projects: scores open issues (up to 500, paginated) 0–100 from
due date, assignment, priority, staleness and blockers, and shows the team
what will slip before it slips. Deterministic rules, no LLM, no data leaves
Atlassian (Forge app, `read:jira-work` scope only).

## Status (15 Dec 2026)
- Core scoring (`src/risk.js`) + Jira mapping/pagination (`src/jira.js`):
  **36/36 unit tests pass** (`npm test`, re-run 16 Dec 2026 after three
  adversarial audit rounds — see AUDIT-20261216.md).
- Forge manifest + resolver + issue panel: deploy-audited 15 Dec (package.json
  + deps installed, panel bridge bundled locally — CDN blocked by Forge CSP,
  enhanced /search/jql endpoint, error handling, XSS escaping).
  Forge CLI 16.1.0 installed locally. **Not yet deployed** — waiting on the
  owner's free Cloud dev site + API token (see LANGKAH-ABANG.md).
- Seed script (scripts/seed-demo.js) and video script (VIDEO-SCRIPT.md) ready.
- Category: Apps for Software Teams. Deadline: 22 Dec 2026 12:00 PT
  (= 23 Dec 2026 03:00 WIB).

## Deploy (after account exists)
1. `npm i -g @forge/cli && forge login`
2. `forge register` (fills app id in manifest.yml), `npm i @forge/api @forge/resolver`
3. `forge deploy && forge install` on a free Atlassian Cloud dev site,
   seed demo issues (overdue / unassigned / blocked), record <5 min video.
4. Submit on Devpost with install link + video + this README.
