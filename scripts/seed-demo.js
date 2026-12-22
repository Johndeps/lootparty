// Seed demo issues for the ShipCheck video. Run AFTER forge install.
// Usage (token via env only, never in chat or files):
//   JIRA_SITE=shipcheck-demo.atlassian.net JIRA_EMAIL=you@example.com \
//   JIRA_API_TOKEN=... PROJECT_KEY=SHIP node scripts/seed-demo.js
// Creates 5 issues covering critical / at-risk / watch / healthy, including
// one "is blocked by" link. Idempotent-ish: re-running creates duplicates,
// so run once per fresh project.
const { JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN, PROJECT_KEY } = process.env;
if (!JIRA_SITE || !JIRA_EMAIL || !JIRA_API_TOKEN || !PROJECT_KEY) {
  console.error("Set JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN, PROJECT_KEY env vars.");
  process.exit(1);
}
const auth = "Basic " + Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString("base64");
const base = `https://${JIRA_SITE}/rest/api/3`;
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

async function myself() {
  const res = await fetch(base + "/myself", { headers: { Authorization: auth, Accept: "application/json" } });
  if (!res.ok) throw new Error(`/myself -> ${res.status}`);
  return (await res.json()).accountId;
}
async function call(path, body) {
  const res = await fetch(base + path, {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${JSON.stringify(data).slice(0, 300)}`);
  return data;
}

async function issue(summary, fields = {}) {
  const created = await call("/issue", {
    fields: {
      project: { key: PROJECT_KEY },
      issuetype: { name: "Task" },
      summary,
      ...fields,
    },
  });
  console.log("created", created.key, summary);
  return created.key;
}

(async () => {
  const me = await myself();
  const mine = { assignee: { accountId: me } };
  // Critical: overdue + unassigned + highest priority.
  await issue("Payment gateway migration", { duedate: day(-3), priority: { name: "Highest" } });
  // Critical/at-risk: due tomorrow, unassigned, high priority.
  const api = await issue("Public API v2 launch checklist", { duedate: day(1), priority: { name: "High" } });
  // At-risk: no due date, unassigned.
  await issue("Refactor billing reports");
  // Watch: due in 5 days, assigned to reporter by default creation? leave unassigned is +20;
  // assign via assignee omitted on purpose only for the ones above.
  const docs = await issue("Write onboarding docs", { duedate: day(5), ...mine });
  // Healthy: due in 30 days.
  await issue("Q1 roadmap draft", { duedate: day(30), ...mine });
  // Blocked: docs is blocked by the API launch issue.
  await call("/issueLink", {
    type: { name: "Blocks" },
    inwardIssue: { key: docs },
    outwardIssue: { key: api },
  });
  console.log("linked", docs, "is blocked by", api);
  // Read the link back before recording: Jira's inward/outward naming is
  // famously confusing, so verify the panel's blocked-by reason will
  // actually fire (docs must carry an inwardIssue pointing at the API
  // issue) instead of discovering a reversed link on camera.
  const check = await fetch(`${base}/issue/${docs}?fields=issuelinks`, {
    headers: { Authorization: auth, Accept: "application/json" },
  });
  if (check.ok) {
    const links = ((await check.json()).fields || {}).issuelinks || [];
    const seen = links.some((l) => l && l.inwardIssue && l.inwardIssue.key === api);
    console.log(seen
      ? `verified: ${docs} shows inwardIssue ${api} (blocked-by reason will fire)`
      : `WARNING: ${docs} does not show inwardIssue ${api}; check link direction in Jira UI before recording`);
  } else {
    console.log(`WARNING: link read-back failed (${check.status}); verify direction in Jira UI`);
  }
  console.log("Seed done. Open any issue in", PROJECT_KEY, "and check the ShipCheck panel.");
})().catch((e) => { console.error(e.message); process.exit(1); });
