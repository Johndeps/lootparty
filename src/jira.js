// Pure Jira-mapping helpers for the Forge resolver — no @forge imports,
// so pagination, link direction and malformed payloads are unit-testable
// without a live Atlassian site.

// Project keys come from panel context, but they are interpolated into
// JQL: accept only a plain key shape so a hostile/odd value can never
// break out of `project = <key>` into a wider query.
function isValidProjectKey(key) {
  return typeof key === "string" && /^[A-Za-z][A-Za-z0-9_]{0,19}$/.test(key);
}

// Blocked-by extraction. Per Atlassian's issue-linking model, when the
// fetched issue "is blocked by" X, the link carries `inwardIssue: X`
// and is labelled with type.inward. The reverse link (this issue blocks
// Y) carries `outwardIssue: Y` and must NOT count as blocked.
const DONE_NAMES = new Set([
  "done", "closed", "resolved", "completed", "cancelled", "canceled",
]);

// A blocker that is already Done no longer blocks anything; counting it
// inflates risk forever after the blocker ships. The linked issue in a
// search payload carries fields.status; when that is absent we cannot
// prove it is done, so the blocker still counts.
function blockerIsDone(inwardIssue) {
  const status = inwardIssue.fields && typeof inwardIssue.fields === "object"
    ? inwardIssue.fields.status : null;
  if (!status || typeof status !== "object") return false;
  const category = status.statusCategory && typeof status.statusCategory === "object"
    ? status.statusCategory.key : "";
  const name = typeof status.name === "string" ? status.name.trim().toLowerCase() : "";
  return (typeof category === "string" && category.trim().toLowerCase() === "done") ||
    DONE_NAMES.has(name);
}

function extractBlockedBy(issuelinks) {
  if (!Array.isArray(issuelinks)) return [];
  const keys = issuelinks
    .filter((l) => {
      if (!l || typeof l !== "object" || !l.type || typeof l.type !== "object") return false;
      // Accept the default inward label, or the link-type name "Blocks"
      // (admins/locales may rename the label; direction still comes from
      // inwardIssue, so a reverse "blocks" link never counts).
      const inward = typeof l.type.inward === "string"
        ? l.type.inward.trim().toLowerCase() : "";
      const typeName = typeof l.type.name === "string"
        ? l.type.name.trim().toLowerCase() : "";
      if (inward !== "is blocked by" && typeName !== "blocks") return false;
      return l.inwardIssue && typeof l.inwardIssue === "object" &&
        typeof l.inwardIssue.key === "string" && l.inwardIssue.key.trim() &&
        !blockerIsDone(l.inwardIssue);
    })
    .map((l) => l.inwardIssue.key.trim());
  return [...new Set(keys)];
}

// Map one raw Jira search issue to the scoring shape. Every field is
// optional in real payloads; a missing `fields`/`status` object must
// degrade, not throw and blank the whole panel.
function mapJiraIssue(issue) {
  const i = issue && typeof issue === "object" ? issue : {};
  const f = i.fields && typeof i.fields === "object" ? i.fields : {};
  const status = f.status && typeof f.status === "object" ? f.status : {};
  const category = status.statusCategory && typeof status.statusCategory === "object"
    ? status.statusCategory : {};
  return {
    key: typeof i.key === "string" ? i.key : "?",
    summary: typeof f.summary === "string" ? f.summary : "",
    status: typeof status.name === "string" ? status.name : "",
    statusCategory: typeof category.key === "string" ? category.key : "",
    dueDate: typeof f.duedate === "string" && f.duedate.trim() ? f.duedate : null,
    // An assignee object without displayName (privacy settings can hide
    // it) is still assigned; counting it unassigned adds a false +20.
    assignee: f.assignee && typeof f.assignee === "object"
      ? (typeof f.assignee.displayName === "string" && f.assignee.displayName.trim()
          ? f.assignee.displayName
          : typeof f.assignee.accountId === "string" && f.assignee.accountId.trim()
            ? f.assignee.accountId
            : Object.keys(f.assignee).length > 0 ? "assigned" : null)
      : null,
    priority: f.priority && typeof f.priority.name === "string"
      ? f.priority.name : null,
    updatedAt: typeof f.updated === "string" && f.updated.trim() ? f.updated : null,
    blockedBy: extractBlockedBy(f.issuelinks),
  };
}

// Follow enhanced-search pagination (nextPageToken / isLast) instead of
// silently scoring only the first page. `fetchPage(token)` resolves to
// the parsed response body. Caps at maxIssues and reports truncation
// honestly; a repeated token stops the loop instead of spinning.
async function collectPages(fetchPage, maxIssues = 500) {
  const cap = Number.isFinite(maxIssues) && maxIssues >= 0
    ? Math.floor(maxIssues) : 500;
  // Bound the PAGE count too: empty or all-duplicate pages with fresh
  // tokens never grow `issues`, so the issue cap alone cannot stop an
  // unbounded loop that hangs the resolver and blanks the panel.
  const MAX_PAGES = 50;
  let pages = 0;
  const issues = [];
  const seenTokens = new Set();
  // Pages can overlap when issues change mid-scan; the same key twice
  // would double-count in the panel totals and duplicate in the top 10.
  const seenKeys = new Set();
  let token = null;
  let truncated = false;
  for (;;) {
    if (pages >= MAX_PAGES) { truncated = true; break; }
    pages++;
    const data = await fetchPage(token);
    const page = data && Array.isArray(data.issues) ? data.issues : [];
    for (const issue of page) {
      const k = issue && typeof issue === "object" && typeof issue.key === "string"
        ? issue.key : null;
      if (k && seenKeys.has(k)) continue;
      if (issues.length >= cap) { truncated = true; break; }
      if (k) seenKeys.add(k);
      issues.push(issue);
    }
    const next = data && typeof data.nextPageToken === "string" && data.nextPageToken
      ? data.nextPageToken : null;
    if (!truncated && next && !(data && data.isLast) && issues.length >= cap) {
      truncated = true;
    }
    if (truncated || !next || (data && data.isLast)) break;
    if (seenTokens.has(next)) { truncated = true; break; }
    seenTokens.add(next);
    token = next;
  }
  return { issues, truncated };
}

module.exports = { isValidProjectKey, extractBlockedBy, mapJiraIssue, collectPages };
