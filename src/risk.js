// ShipCheck core logic — pure, dependency-free, unit-tested.
// Scores Jira issues for deadline risk so a team sees what will slip
// BEFORE it slips. No LLM, no external calls: deterministic rules.
//
// Adversarial hardening (16 Dec 2026 audit):
// - Jira `duedate` is date-only (YYYY-MM-DD): it means "due that day", not
//   midnight UTC, so due-today must not read as already overdue.
// - Invalid dates must never silently score as healthy.
// - Malformed input (null issue, string blockedBy, padded status, ...)
//   must degrade to an explicit reason, never throw and kill the panel.

const DAY = 86400000;
const DONE_STATUSES = new Set([
  "done", "closed", "resolved", "completed", "cancelled", "canceled",
]);

const norm = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");
const text = (v) => (typeof v === "string" ? v : v == null ? "" : String(v));

// Parse a due date. Returns ms epoch, or NaN when unparseable.
// Date-only values resolve to the END of that UTC day (23:59:59.999),
// because Jira due dates carry no time-of-day. Impossible calendar
// dates (2026-02-31) are rejected instead of rolling into March.
// Only ISO-shaped strings are dates here. Anything else (boolean true
// coercing to epoch 1970, an array, an ambiguous "01/02/2026") is
// unreadable, never silently reinterpreted into a bogus deadline.
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

// JS Date silently rolls impossible dates over (2026-02-31 -> 3 Mar) in
// BOTH date-only and datetime forms; validate the calendar components
// ourselves so impossible values are unreadable, never reinterpreted.
function validCalendarDate(y, mo, d) {
  const check = new Date(Date.UTC(y, mo - 1, d));
  return check.getUTCFullYear() === y && check.getUTCMonth() === mo - 1 &&
    check.getUTCDate() === d;
}

function parseDueDate(value) {
  if (typeof value !== "string") return NaN;
  const v = value.trim();
  const m = v.match(ISO_DATE);
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (!validCalendarDate(y, mo, d)) return NaN;
    return Date.UTC(y, mo - 1, d) + DAY - 1;
  }
  const dt = v.match(ISO_DATETIME);
  if (!dt) return NaN;
  if (!validCalendarDate(Number(dt[1]), Number(dt[2]), Number(dt[3])) ||
      Number(dt[4]) > 23 || Number(dt[5]) > 59 ||
      (dt[6] !== undefined && Number(dt[6]) > 59)) return NaN;
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? t : NaN;
}

function parseTimestamp(value) {
  if (typeof value !== "string") return NaN;
  const v = value.trim();
  const m = v.match(ISO_DATE);
  if (m) {
    if (!validCalendarDate(Number(m[1]), Number(m[2]), Number(m[3]))) return NaN;
  } else {
    const dt = v.match(ISO_DATETIME);
    if (!dt) return NaN;
    if (!validCalendarDate(Number(dt[1]), Number(dt[2]), Number(dt[3])) ||
        Number(dt[4]) > 23 || Number(dt[5]) > 59 ||
        (dt[6] !== undefined && Number(dt[6]) > 59)) return NaN;
  }
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? t : NaN;
}

// Accept an array of keys, a single key string, or junk; return clean,
// de-duplicated string keys.
function normalizeBlockedBy(value) {
  const list = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  return [...new Set(list.map((v) => text(v).trim()).filter(Boolean))];
}

function scoreIssue(issue, now = Date.now()) {
  const at = Number.isFinite(now) ? now : Date.now();
  if (!issue || typeof issue !== "object") {
    return {
      key: "?", summary: "", score: 25, level: "watch",
      reasons: ["malformed issue data"],
    };
  }
  const key = text(issue.key) || "?";
  const summary = text(issue.summary);
  const status = norm(issue.status);
  const category = norm(issue.statusCategory);
  if (DONE_STATUSES.has(status) || category === "done") {
    return { key, summary, score: 0, level: "done", reasons: ["already done"] };
  }

  const reasons = [];
  let score = 0;

  if (!issue.dueDate || (typeof issue.dueDate === "string" && !issue.dueDate.trim())) {
    score += 25; reasons.push("no due date set");
  } else {
    const due = parseDueDate(issue.dueDate);
    if (!Number.isFinite(due)) {
      // Unknown deadline is a risk signal, not a clean bill of health.
      score += 25; reasons.push("due date unreadable");
    } else {
      const days = (due - at) / DAY;
      if (days < 0) {
        score += 60;
        reasons.push(days > -1 ? "overdue (<1d)" : `overdue by ${Math.floor(-days)}d`);
      } else if (days <= 1) { score += 45; reasons.push("due within 24h"); }
      else if (days <= 3) { score += 30; reasons.push(`due in ${Math.ceil(days)}d`); }
      else if (days <= 7) { score += 15; reasons.push(`due in ${Math.ceil(days)}d`); }
    }
  }

  if (!text(issue.assignee).trim()) { score += 20; reasons.push("unassigned"); }

  const prio = norm(issue.priority);
  // Cover both Jira priority schemes: Highest/High/... and the classic
  // Blocker/Critical/Major/Minor/Trivial set.
  if (prio === "highest" || prio === "critical" || prio === "blocker") { score += 15; reasons.push(`${prio} priority`); }
  else if (prio === "high" || prio === "major") { score += 10; reasons.push(`${prio} priority`); }

  // Freshness unknown (missing) is the same risk signal as unreadable;
  // a timestamp far in the future is a data/clock anomaly, not proof of
  // activity — neither may silently score as freshly updated. (24h of
  // future tolerance absorbs ordinary clock skew.)
  if (!issue.updatedAt || (typeof issue.updatedAt === "string" && !issue.updatedAt.trim())) {
    score += 8; reasons.push("update time unknown");
  } else {
    const updated = parseTimestamp(issue.updatedAt);
    if (!Number.isFinite(updated)) {
      score += 8; reasons.push("update time unreadable");
    } else if (updated - at > DAY) {
      score += 8; reasons.push("update time in future");
    } else {
      const staleDays = (at - updated) / DAY;
      if (staleDays >= 7) { score += 15; reasons.push(`no update in ${Math.floor(staleDays)}d`); }
      else if (staleDays >= 3) { score += 8; reasons.push(`no update in ${Math.floor(staleDays)}d`); }
    }
  }

  // An issue cannot block itself; a self-reference is bad link data.
  const blockedBy = normalizeBlockedBy(issue.blockedBy).filter((k) => k !== key);
  if (blockedBy.length > 0) {
    score += 15;
    const shown = blockedBy.slice(0, 5).join(", ");
    const extra = blockedBy.length > 5 ? ` +${blockedBy.length - 5} more` : "";
    reasons.push(`blocked by ${shown}${extra}`);
  }

  score = Math.max(0, Math.min(score, 100));
  const level = score >= 60 ? "critical" : score >= 35 ? "at-risk" : score >= 15 ? "watch" : "healthy";
  return { key, summary, score, level, reasons };
}

function summarize(issues, now = Date.now()) {
  const list = Array.isArray(issues) ? issues : [];
  // Deterministic order: score desc, then key asc, so ties (and the
  // top-10 cut) never depend on Jira's return order.
  const scored = list.map((i) => scoreIssue(i, now))
    .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  const counts = { critical: 0, "at-risk": 0, watch: 0, healthy: 0, done: 0 };
  for (const s of scored) counts[s.level]++;
  return { counts, top: scored.slice(0, 10), scored };
}

module.exports = { scoreIssue, summarize, parseDueDate, normalizeBlockedBy };
