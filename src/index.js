// Forge resolver — runs on Atlassian's platform after `forge deploy`.
// NOT yet tested against a live Atlassian site (needs developer account).
// Mapping/pagination logic lives in ./jira (pure, unit-tested).
const Resolver = require("@forge/resolver").default;
const api = require("@forge/api").default;
const { route } = require("@forge/api");
const { summarize } = require("./risk");
const { isValidProjectKey, mapJiraIssue, collectPages } = require("./jira");

const resolver = new Resolver();
const MAX_ISSUES = 500;

resolver.define("getRisk", async (req) => {
  const project = req.context?.extension?.project?.key;
  if (!project) return { error: "no project in panel context" };
  if (!isValidProjectKey(project)) return { error: "unrecognized project key" };
  const jql = `project = ${project} AND statusCategory != Done ORDER BY duedate ASC`;
  const fields = "summary,status,duedate,assignee,priority,updated,issuelinks";
  try {
    // Enhanced search endpoint; the legacy /rest/api/3/search is gone.
    // Follow nextPageToken so counts cover the project, not page one;
    // cap at MAX_ISSUES and surface truncation to the panel.
    const { issues: raw, truncated } = await collectPages(async (token) => {
      const path = token
        ? route`/rest/api/3/search/jql?jql=${jql}&maxResults=100&fields=${fields}&nextPageToken=${token}`
        : route`/rest/api/3/search/jql?jql=${jql}&maxResults=100&fields=${fields}`;
      const res = await api.asApp().requestJira(path);
      if (!res.ok) throw new Error(`Jira search failed (${res.status})`);
      return res.json();
    }, MAX_ISSUES);
    const issues = raw.map(mapJiraIssue);
    return { ...summarize(issues), scanned: issues.length, truncated };
  } catch (e) {
    return { error: e && e.message ? e.message : "Jira search failed" };
  }
});

exports.handler = resolver.getDefinitions();
