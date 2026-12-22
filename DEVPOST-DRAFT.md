# Devpost draft — ShipCheck (Codegeist 2026, Apps for Software Teams)
Tagline: See which Jira issues will slip — before they slip.
Problem: teams discover missed deadlines in the retro, not before. Jira shows
due dates, but not combined risk: an unassigned, stale, blocked, high-priority
issue due in 2 days looks the same as a healthy one.
What it does: ShipCheck scores every open issue 0–100 (due-date proximity,
unassigned, priority, days since update, blockers), groups critical/at-risk/
watch, and lists the top risks with plain-language reasons inside Jira.
Built with: Atlassian Forge (issue panel + resolver), Jira REST API,
dependency-free scoring engine with unit tests (23/23 pass).
Honest limits: rule-based v1; thresholds fixed; read-only by design.
