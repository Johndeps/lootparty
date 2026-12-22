// ShipCheck issue panel (Custom UI) — bundled to static/bundle.js by esbuild.
// Forge CSP blocks CDN scripts, so @forge/bridge must ship inside the bundle.
import { invoke } from "@forge/bridge";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
const num = (v) => (Number.isFinite(v) ? v : 0);

async function main() {
  const out = document.getElementById("out");
  try {
    const r = await invoke("getRisk");
    if (!r || typeof r !== "object") throw new Error("empty response");
    if (r.error) {
      out.innerHTML = `<p>ShipCheck could not read this project: ${esc(r.error)}</p>`;
      return;
    }
    const counts = r.counts && typeof r.counts === "object" ? r.counts : {};
    const top = Array.isArray(r.top) ? r.top : [];
    const rows = top.map((i) => {
      const issue = i && typeof i === "object" ? i : {};
      const reasons = Array.isArray(issue.reasons) ? issue.reasons : [];
      return `<p><b>${esc(issue.key || "?")}</b> ${esc(issue.summary || "")} — ` +
        `${num(issue.score)}/100 (${esc(issue.level || "watch")}): ${esc(reasons.join("; "))}</p>`;
    }).join("");
    const scanned = Number.isFinite(r.scanned)
      ? `<p>Scanned ${r.scanned} open issue${r.scanned === 1 ? "" : "s"}` +
        (r.truncated ? " (project larger than scan cap — counts are partial)" : "") + `.</p>`
      : "";
    out.innerHTML =
      `<p>Critical: ${num(counts.critical)} · At-risk: ${num(counts["at-risk"])} · ` +
      `Watch: ${num(counts.watch)} · Healthy: ${num(counts.healthy)}</p>` +
      scanned +
      (rows || "<p>No open issues — nothing at risk.</p>");
  } catch (e) {
    out.innerHTML = `<p>ShipCheck failed to load: ${esc((e && e.message) || e)}</p>`;
  }
}

main();
