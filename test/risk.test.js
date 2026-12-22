const { test } = require("node:test");
const assert = require("node:assert");
const { scoreIssue, summarize } = require("../src/risk");
const NOW = new Date("2026-12-15T12:00:00Z").getTime();
const d = (n) => new Date(NOW + n * 86400000).toISOString();

test("done issue scores 0", () => {
  assert.equal(scoreIssue({ key: "A-1", status: "Done" }, NOW).level, "done");
});
test("overdue unassigned highest = critical", () => {
  const r = scoreIssue({ key: "A-2", status: "In Progress", dueDate: d(-2), priority: "Highest" }, NOW);
  assert.equal(r.level, "critical"); assert.ok(r.score >= 90);
});
test("healthy future assigned issue", () => {
  const r = scoreIssue({ key: "A-3", status: "To Do", dueDate: d(20), assignee: "x", updatedAt: d(0) }, NOW);
  assert.equal(r.level, "healthy");
});
test("no due date + stale = at-risk or worse", () => {
  const r = scoreIssue({ key: "A-4", status: "To Do", assignee: "x", updatedAt: d(-10) }, NOW);
  assert.ok(r.score >= 35);
});
test("blocked adds risk and reason", () => {
  const r = scoreIssue({ key: "A-5", status: "To Do", dueDate: d(2), assignee: "x", blockedBy: ["A-9"] }, NOW);
  assert.ok(r.reasons.some((x) => x.includes("blocked")));
});
test("summarize sorts desc and counts", () => {
  const s = summarize([
    { key: "B-1", status: "Done" },
    { key: "B-2", status: "To Do", dueDate: d(-1) },
    { key: "B-3", status: "To Do", dueDate: d(30), assignee: "x", updatedAt: d(0) },
  ], NOW);
  assert.equal(s.top[0].key, "B-2");
  assert.equal(s.counts.done, 1);
});

// --- Adversarial audit 16 Dec 2026: defects found by probing, now pinned ---
test("due today (Jira date-only) is due-soon, not overdue", () => {
  const r = scoreIssue({ key: "C-1", status: "To Do", dueDate: "2026-12-15", assignee: "x", updatedAt: d(0) }, NOW);
  assert.equal(r.score, 45);
  assert.ok(r.reasons.includes("due within 24h"));
});
test("due yesterday (date-only) is overdue", () => {
  const r = scoreIssue({ key: "C-2", status: "To Do", dueDate: "2026-12-14", assignee: "x", updatedAt: d(0) }, NOW);
  assert.equal(r.score, 60);
  assert.ok(r.reasons[0].startsWith("overdue"));
});
test("invalid due date never scores healthy", () => {
  const r = scoreIssue({ key: "C-3", status: "To Do", dueDate: "not-a-date", assignee: "x", updatedAt: d(0) }, NOW);
  assert.equal(r.score, 25);
  assert.ok(r.reasons.includes("due date unreadable"));
});
test("impossible calendar date is unreadable, not rolled over", () => {
  const r = scoreIssue({ key: "C-4", status: "To Do", dueDate: "2026-02-31", assignee: "x", updatedAt: d(0) }, NOW);
  assert.ok(r.reasons.includes("due date unreadable"));
});
test("padded / cancelled / category-done statuses are done", () => {
  assert.equal(scoreIssue({ key: "C-5", status: " Done ", dueDate: d(-9) }, NOW).level, "done");
  assert.equal(scoreIssue({ key: "C-6", status: "Cancelled", dueDate: d(-9) }, NOW).level, "done");
  assert.equal(scoreIssue({ key: "C-7", status: "Shipped", statusCategory: "done", dueDate: d(-9) }, NOW).level, "done");
});
test("malformed input degrades instead of throwing", () => {
  assert.equal(scoreIssue(null, NOW).level, "watch");
  const r = scoreIssue({ key: "C-8", status: "To Do", dueDate: d(2), assignee: "  ", blockedBy: "C-9" }, NOW);
  assert.ok(r.reasons.some((x) => x.includes("blocked by C-9")));
  assert.ok(r.reasons.includes("unassigned"));
  assert.equal(summarize("junk", NOW).scored.length, 0);
  assert.equal(summarize([null, undefined], NOW).counts.watch, 2);
});
test("invalid updatedAt is flagged, not treated as fresh", () => {
  const r = scoreIssue({ key: "C-10", status: "To Do", dueDate: d(30), assignee: "x", updatedAt: "junk" }, NOW);
  assert.equal(r.score, 8);
  assert.ok(r.reasons.includes("update time unreadable"));
});
test("overdue by an hour does not claim a full day", () => {
  const r = scoreIssue({ key: "C-11", status: "To Do", dueDate: new Date(NOW - 3600000).toISOString(), assignee: "x" }, NOW);
  assert.ok(r.reasons.includes("overdue (<1d)"));
});
test("summarize tie-break is deterministic by key", () => {
  const mk = (key) => ({ key, status: "To Do", dueDate: d(-1), assignee: "x", updatedAt: d(0) });
  const s = summarize([mk("D-9"), mk("D-1"), mk("D-5")], NOW);
  assert.deepEqual(s.scored.map((x) => x.key), ["D-1", "D-5", "D-9"]);
});
test("many blockers are capped in the reason text", () => {
  const blockedBy = Array.from({ length: 8 }, (_, i) => `E-${i}`);
  const r = scoreIssue({ key: "E-9", status: "To Do", dueDate: d(2), assignee: "x", blockedBy }, NOW);
  assert.ok(r.reasons.some((x) => x.includes("+3 more")));
});

// --- Adversarial audit round 2 (16 Dec 2026, deadline 22 Dec PT) ---
test("future or missing updatedAt never scores as fresh", () => {
  const base = { key: "F-1", status: "To Do", dueDate: d(30), assignee: "x" };
  const future = scoreIssue({ ...base, updatedAt: d(365) }, NOW);
  assert.equal(future.score, 8);
  assert.ok(future.reasons.includes("update time in future"));
  const missing = scoreIssue({ ...base, updatedAt: null }, NOW);
  assert.equal(missing.score, 8);
  assert.ok(missing.reasons.includes("update time unknown"));
  // Small clock skew (1h ahead) is still fresh, not an anomaly.
  const skew = scoreIssue({ ...base, updatedAt: new Date(NOW + 3600000).toISOString() }, NOW);
  assert.equal(skew.score, 0);
});
test("non-ISO / non-string due dates are unreadable, not coerced", () => {
  const base = { key: "F-2", status: "To Do", assignee: "x", updatedAt: d(0) };
  for (const dueDate of [true, ["2026-12-14"], "01/02/2026", 86400000]) {
    const r = scoreIssue({ ...base, dueDate }, NOW);
    assert.ok(r.reasons.includes("due date unreadable"), String(dueDate));
    assert.equal(r.score, 25);
  }
  // Jira's own updated format (+0000, no colon) still parses as fresh.
  const jiraFmt = scoreIssue({ ...base, dueDate: d(30), updatedAt: "2026-12-15T12:00:00.000+0000" }, NOW);
  assert.equal(jiraFmt.score, 0);
});
test("an issue cannot block itself", () => {
  const r = scoreIssue({ key: "F-3", status: "To Do", dueDate: d(30), assignee: "x", updatedAt: d(0), blockedBy: ["F-3"] }, NOW);
  assert.equal(r.score, 0);
  assert.ok(!r.reasons.some((x) => x.includes("blocked")));
});

// --- Adversarial audit round 3 (16 Dec 2026, pre-deploy hardening) ---
test("impossible DATETIME is unreadable, not rolled into next month", () => {
  const base = { key: "G-1", status: "To Do", assignee: "x", updatedAt: d(0) };
  for (const dueDate of ["2026-02-31T12:00:00Z", "2026-04-31T12:00:00+0700",
                         "2026-12-15T24:00:00Z", "2026-12-15T12:60:00Z"]) {
    const r = scoreIssue({ ...base, dueDate }, NOW);
    assert.ok(r.reasons.includes("due date unreadable"), dueDate);
    assert.equal(r.score, 25, dueDate);
  }
  const badUpdated = scoreIssue({ ...base, dueDate: d(30), updatedAt: "2026-02-31" }, NOW);
  assert.ok(badUpdated.reasons.includes("update time unreadable"));
});
test("classic Blocker/Major priorities carry risk weight", () => {
  const base = { key: "G-2", status: "To Do", dueDate: d(30), assignee: "x", updatedAt: d(0) };
  assert.equal(scoreIssue({ ...base, priority: "Blocker" }, NOW).score, 15);
  assert.equal(scoreIssue({ ...base, priority: "Major" }, NOW).score, 10);
});
