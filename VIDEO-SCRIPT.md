# ShipCheck demo video script (<5 min, target ~2:30)

Record after: forge deploy + install on dev site + seed-demo.js run.
Screen: Jira project board → open one issue → ShipCheck panel visible.

## 0:00–0:20 Hook
"Every team discovers a missed deadline in the retro — after it slips.
Jira shows due dates, but an unassigned, blocked, high-priority issue due
tomorrow looks exactly like a healthy one. ShipCheck fixes that."

## 0:20–0:50 Problem on screen
Show the seeded project list: payment migration (overdue), API launch
(due tomorrow), billing refactor (no due date). "Which of these slips
first? From this list, you can't tell."

## 0:50–1:50 Demo
Open an issue, show the ShipCheck panel: Critical / At-risk / Watch counts,
top risks with scores and plain-language reasons ("overdue by 3d;
unassigned; highest priority"). Point at the blocked-by reason.
"Open issues scored 0 to 100 from due date, assignment, priority,
staleness and blockers — with the reasons, not just a number."

## 1:50–2:20 How it works
"Built on Atlassian Forge: an issue panel plus a resolver reading Jira
through the REST API, read-only scope. The scoring engine is deterministic
rules — no LLM, no data leaves Atlassian — and unit-tested, 36 of 36 passing."

## 2:20–2:40 Close
"ShipCheck: see which Jira issues will slip, before they slip.
Built for Codegeist 2026, Apps for Software Teams."
