# Devpost FINAL — ShipCheck (Codegeist 2026) — siap tempel
Deadline: 23 Des 2026 03:00 WIB (22 Dec 12:00 PT). Kategori: Apps for
Software Teams. Gate sebelum submit: dev site + token Abang → forge
register/deploy/install → seed demo → video <5 mnt (VIDEO-SCRIPT.md) →
Abang periksa + klik Submit sendiri. Verifikasi 16 Des 2026: test 36/36 PASS
(setelah 3 putaran audit adversarial, AUDIT-20261216.md),
`npm run build` bundle OK (93.7 kB). Belum deploy — jangan klaim live.

## Project name
ShipCheck for Jira

## Tagline (≤200 char)
See which Jira issues will slip — before they slip. Deadline-risk scores
0–100 with plain-language reasons, inside Jira.

## Inspiration
Teams discover missed deadlines in the retro, after they slip. Jira shows
due dates, but combined risk is invisible: an unassigned, stale, blocked,
high-priority issue due tomorrow looks exactly like a healthy one.

## What it does
ShipCheck scores the project's open issues (up to 500, paginated;
the panel warns when counts are partial) 0–100 from due-date
proximity, assignment, priority, days since update, and blockers. The issue
panel groups Critical / At-risk / Watch / Healthy and lists the top risks
with reasons ("overdue by 3d; unassigned; highest priority"), so a lead
knows what to unblock, assign, or renegotiate today — not next sprint.

## How we built it
Atlassian Forge: a Jira issue panel (Custom UI, bundled locally because
Forge CSP blocks CDN scripts) plus a resolver reading Jira via the REST API
enhanced /search/jql endpoint, read-only `read:jira-work` scope only. The
scoring engine is dependency-free deterministic rules — no LLM, no data
leaves Atlassian — with unit tests covering done/overdue/healthy/no-due-date/
blocked/summary cases plus adversarial cases (date-only due-today,
invalid dates, malformed payloads, link direction, pagination;
36/36 passing, including a manifest-structure test pinning the
Forge Custom UI resource path). Demo data is seeded by script:
5 issues (overdue, due-tomorrow, no-date, blocked watch, healthy)
plus one blocked-by link, read back and verified by the seed script.

## Challenges
Forge Custom UI CSP (bundle the bridge, no CDN), the deprecated legacy
search endpoint (moved to enhanced JQL search), and making scores explainable
instead of a black-box number.

## Accomplishments
A working risk radar with reasons, not just numbers; read-only by design;
tested scoring core; seeded demo that shows critical→healthy in one panel.

## What we learned
Explainability beats cleverness for deadline tools: teams act on "blocked by
SHIP-2, unassigned, due tomorrow", not on an opaque 87.

## What's next
Configurable thresholds per project, a project-page dashboard, Slack/Teams
digest of new criticals, and trend history (risk rising vs falling).

## Built with
Atlassian Forge, Jira REST API, JavaScript, esbuild, Node test runner.

## Try it / links (isi setelah deploy)
- Install/demo site: <SHIPCHECK_DEMO_SITE_URL>
- Video (<5 min): <YOUTUBE_OR_VIMEO_URL>
- Screenshots: 1) panel Critical/At-risk counts + top risks; 2) seeded
  issue list vs panel; 3) blocked-by reason close-up.

## Honest limits (tetap di teks bila ditanya juri)
Rule-based v1, fixed thresholds, scans up to 500 open issues per
project (paginated; panel warns when counts are partial), read-only.
