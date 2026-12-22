const { test } = require("node:test");
const assert = require("node:assert");
const { isValidProjectKey, extractBlockedBy, mapJiraIssue, collectPages } = require("../src/jira");

test("project key validation blocks JQL breakout", () => {
  assert.equal(isValidProjectKey("SHIP"), true);
  assert.equal(isValidProjectKey("A1_B"), true);
  assert.equal(isValidProjectKey("SHIP OR project = SECRET"), false);
  assert.equal(isValidProjectKey('SHIP"'), false);
  assert.equal(isValidProjectKey(""), false);
  assert.equal(isValidProjectKey(null), false);
  assert.equal(isValidProjectKey("1SHIP"), false);
});

test("blocked-by uses inwardIssue; reverse link does not count", () => {
  const links = [
    { type: { inward: "is blocked by", outward: "blocks" }, inwardIssue: { key: "SHIP-2" } },
    { type: { inward: "is blocked by", outward: "blocks" }, outwardIssue: { key: "SHIP-3" } },
    { type: { inward: "is depended on by" }, inwardIssue: { key: "SHIP-4" } },
    { type: { inward: "is blocked by" }, inwardIssue: { key: "SHIP-2" } },
    null, "junk", { type: null, inwardIssue: { key: "SHIP-5" } },
  ];
  assert.deepEqual(extractBlockedBy(links), ["SHIP-2"]);
  assert.deepEqual(extractBlockedBy(undefined), []);
});

test("mapJiraIssue survives missing fields/status", () => {
  assert.deepEqual(mapJiraIssue(null).key, "?");
  const m = mapJiraIssue({ key: "SHIP-1" });
  assert.equal(m.status, "");
  assert.equal(m.dueDate, null);
  assert.deepEqual(m.blockedBy, []);
  const full = mapJiraIssue({
    key: "SHIP-7",
    fields: {
      summary: "Launch", duedate: "2026-12-20", updated: "2026-12-15T00:00:00Z",
      status: { name: "In Progress", statusCategory: { key: "indeterminate" } },
      assignee: { displayName: "Ana" }, priority: { name: "High" },
      issuelinks: [{ type: { inward: "is blocked by" }, inwardIssue: { key: "SHIP-2" } }],
    },
  });
  assert.equal(full.assignee, "Ana");
  assert.equal(full.statusCategory, "indeterminate");
  assert.deepEqual(full.blockedBy, ["SHIP-2"]);
});

test("collectPages follows nextPageToken until isLast", async () => {
  const pages = {
    null: { issues: [{ key: "P-1" }], nextPageToken: "t2", isLast: false },
    t2: { issues: [{ key: "P-2" }], nextPageToken: "t3", isLast: false },
    t3: { issues: [{ key: "P-3" }], isLast: true },
  };
  const { issues, truncated } = await collectPages(async (t) => pages[String(t)], 500);
  assert.deepEqual(issues.map((i) => i.key), ["P-1", "P-2", "P-3"]);
  assert.equal(truncated, false);
});

test("collectPages caps and reports truncation honestly", async () => {
  const fetchPage = async () => ({
    issues: [{ key: "P-1" }, { key: "P-2" }, { key: "P-3" }],
    nextPageToken: "more", isLast: false,
  });
  const { issues, truncated } = await collectPages(fetchPage, 2);
  assert.equal(issues.length, 2);
  assert.equal(truncated, true);
});

test("collectPages stops on a repeated token instead of looping", async () => {
  let calls = 0;
  const fetchPage = async () => {
    calls++;
    return { issues: [{ key: `P-${calls}` }], nextPageToken: "same", isLast: false };
  };
  const { truncated } = await collectPages(fetchPage, 500);
  assert.equal(truncated, true);
  assert.ok(calls <= 3);
});

test("collectPages tolerates a malformed page body", async () => {
  const { issues, truncated } = await collectPages(async () => null, 500);
  assert.deepEqual(issues, []);
  assert.equal(truncated, false);
});

// --- Adversarial audit round 2 (16 Dec 2026, deadline 22 Dec PT) ---
test("a Done blocker no longer counts as blocking", () => {
  const links = [
    { type: { name: "Blocks", inward: "is blocked by" },
      inwardIssue: { key: "SHIP-2", fields: { status: { name: "Done", statusCategory: { key: "done" } } } } },
    { type: { name: "Blocks", inward: "is blocked by" },
      inwardIssue: { key: "SHIP-3", fields: { status: { name: "In Progress", statusCategory: { key: "indeterminate" } } } } },
    // No status in payload: cannot prove done, still counts.
    { type: { name: "Blocks", inward: "is blocked by" }, inwardIssue: { key: "SHIP-4" } },
  ];
  assert.deepEqual(extractBlockedBy(links), ["SHIP-3", "SHIP-4"]);
});
test("renamed/localized inward label still matches via link-type name", () => {
  const links = [
    { type: { name: "Blocks", inward: "menunggu" }, inwardIssue: { key: "SHIP-2" } },
    // Reverse direction with the same type name must not count.
    { type: { name: "Blocks", inward: "menunggu" }, outwardIssue: { key: "SHIP-3" } },
  ];
  assert.deepEqual(extractBlockedBy(links), ["SHIP-2"]);
});
test("collectPages de-duplicates overlapping pages by key", async () => {
  let p = 0;
  const fetchPage = async () => (++p === 1
    ? { issues: [{ key: "P-1" }, { key: "P-2" }], nextPageToken: "t2", isLast: false }
    : { issues: [{ key: "P-2" }, { key: "P-3" }], isLast: true });
  const { issues, truncated } = await collectPages(fetchPage, 500);
  assert.deepEqual(issues.map((i) => i.key), ["P-1", "P-2", "P-3"]);
  assert.equal(truncated, false);
});
test("collectPages survives a nonsense cap instead of scanning unbounded", async () => {
  const fetchPage = async () => ({ issues: [{ key: "P-1" }], isLast: true });
  const { issues } = await collectPages(fetchPage, NaN);
  assert.equal(issues.length, 1);
});
test("mapJiraIssue drops non-string dates instead of passing junk through", () => {
  const m = mapJiraIssue({ key: "SHIP-9", fields: { duedate: true, updated: 123 } });
  assert.equal(m.dueDate, null);
  assert.equal(m.updatedAt, null);
});

// --- Adversarial audit round 3 (16 Dec 2026, pre-deploy hardening) ---
test("assignee without displayName is still assigned", () => {
  const byId = mapJiraIssue({ key: "S-1", fields: { assignee: { accountId: "abc123" } } });
  assert.equal(byId.assignee, "abc123");
  const bare = mapJiraIssue({ key: "S-2", fields: { assignee: { self: "https://x" } } });
  assert.equal(bare.assignee, "assigned");
  assert.equal(mapJiraIssue({ key: "S-3", fields: { assignee: null } }).assignee, null);
  assert.equal(mapJiraIssue({ key: "S-4", fields: { assignee: {} } }).assignee, null);
});
test("collectPages bounds empty-page token streams instead of hanging", async () => {
  let calls = 0;
  const fetchPage = async () => ({ issues: [], nextPageToken: `t${++calls}`, isLast: false });
  const { issues, truncated } = await collectPages(fetchPage, 500);
  assert.deepEqual(issues, []);
  assert.equal(truncated, true);
  assert.ok(calls <= 50, `calls=${calls}`);
});
test("manifest Custom UI resource path is a directory containing index.html", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const root = path.join(__dirname, "..");
  const manifest = fs.readFileSync(path.join(root, "manifest.yml"), "utf8");
  const m = manifest.match(/resources:\s*\n\s*- key: main[\s\S]*?\n\s*path: (\S+)/);
  assert.ok(m, "resource path found");
  const resourceDir = path.join(root, m[1]);
  assert.ok(fs.statSync(resourceDir).isDirectory(), `${m[1]} is a directory`);
  assert.ok(fs.existsSync(path.join(resourceDir, "index.html")), "index.html inside");
  assert.ok(fs.existsSync(path.join(resourceDir, "bundle.js")), "bundle.js inside");
});
