import { DISCLAIMER } from "./guardrails.js";
import { canonical, newId, sha256 } from "./hash.js";
import { addToIndex, getIndex, getJson, setJson } from "./store.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function unsignedPayload(record) {
  const { hash, html, verified, ...rest } = record;
  return rest;
}

function computeAuditHash(record) {
  return sha256(canonical(unsignedPayload(record)));
}

function verifyAuditRecord(record) {
  if (!record || typeof record !== "object") return { ok: false, reason: "Missing audit record." };
  const expected = computeAuditHash(record);
  if (record.hash !== expected) return { ok: false, reason: "Audit hash does not match the record contents.", expected, actual: record.hash };
  return { ok: true, hash: record.hash };
}

function renderAuditHtml(record) {
  const hits = record.hits ?? [];
  const investigations = record.investigations ?? [];
  return [
    "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\" />",
    "<title>South Shore FinTech — Screening Audit Record</title>",
    "<style>body{font-family:Inter,system-ui,sans-serif;color:#122033;max-width:860px;margin:28px auto;padding:0 20px;line-height:1.5}h1,h2{color:#183058}table{border-collapse:collapse;width:100%}td,th{border:1px solid #e6ebf1;padding:6px 8px;text-align:left;font-size:13px}code{font-size:12px}</style>",
    "</head><body>",
    "<h1>South Shore FinTech — Screening Audit Record</h1>",
    "<p>Record ID: <code>" + escapeHtml(record.id) + "</code><br/>Created: " + escapeHtml(record.createdAt) + "<br/>Hash: <code>" + escapeHtml(record.hash) + "</code><br/>Previous hash: <code>" + escapeHtml(record.previousHash || "genesis") + "</code></p>",
    "<h2>List versions used</h2><ul>" + (record.lists ?? []).map((s) => "<li>" + escapeHtml(s.name) + " — as of " + escapeHtml(s.asOf || "unavailable") + " — " + escapeHtml(String(s.recordCount ?? 0)) + " records" + (s.contentHash ? " — sha256 " + escapeHtml(s.contentHash) : "") + "</li>").join("") + "</ul>",
    "<h2>Inputs</h2><pre>" + escapeHtml(JSON.stringify(record.input ?? {}, null, 2)) + "</pre>",
    "<h2>Screening result</h2><p>Overall: <strong>" + escapeHtml(record.overall) + "</strong></p>",
    "<h2>Hits</h2>" + (hits.length ? "<ul>" + hits.map((h) => "<li>[" + escapeHtml(h.status) + "] " + escapeHtml(h.check) + " — " + escapeHtml(h.why) + "</li>").join("") + "</ul>" : "<p>No hits.</p>"),
    "<h2>Investigator recommendations</h2>" + (investigations.length ? investigations.map((item) => "<p><strong>" + escapeHtml(item.partyRole) + " / " + escapeHtml(item.manifestName) + ":</strong> " + escapeHtml(item.recommendation) + " — " + escapeHtml((item.reasons || []).join(" ")) + "</p>").join("") : "<p>No name hits required investigation.</p>"),
    "<h2>Vessel and ownership</h2><pre>" + escapeHtml(JSON.stringify(record.vessel ?? {}, null, 2)) + "</pre>",
    "<h2>Human sign-off</h2><pre>" + escapeHtml(JSON.stringify(record.signOff ?? { status: "pending" }, null, 2)) + "</pre>",
    "<p>" + escapeHtml(DISCLAIMER) + "</p>",
    "</body></html>",
  ].join("");
}

async function latestAuditHash() {
  const ids = await getIndex("audits");
  if (!ids.length) return "";
  const latest = await getJson("audit/" + ids[0]);
  return latest?.hash || "";
}

async function buildAuditRecord(payload) {
  const previousHash = payload.previousHash ?? (await latestAuditHash());
  const record = {
    id: payload.id || newId("audit"),
    createdAt: payload.createdAt || new Date().toISOString(),
    previousHash,
    lists: payload.lists ?? [],
    listFingerprint: payload.listFingerprint || "",
    input: payload.input ?? {},
    overall: payload.overall || "Needs review",
    hits: payload.hits ?? [],
    screening: payload.screening ?? null,
    investigations: payload.investigations ?? [],
    vessel: payload.vessel ?? null,
    intake: payload.intake ?? null,
    signOff: payload.signOff ?? { status: "pending", required: true },
    disclaimer: DISCLAIMER,
  };
  record.hash = computeAuditHash(record);
  record.html = renderAuditHtml(record);
  return record;
}

async function saveAuditRecord(record) {
  const verified = verifyAuditRecord(record);
  if (!verified.ok) throw new Error(verified.reason);
  await setJson("audit/" + record.id, record);
  await addToIndex("audits", record.id);
  return record;
}

async function loadAuditRecord(id) {
  return getJson("audit/" + id);
}

async function listAuditRecords() {
  const ids = await getIndex("audits");
  const rows = [];
  for (const id of ids) {
    const record = await getJson("audit/" + id);
    if (record) rows.push({ id: record.id, createdAt: record.createdAt, overall: record.overall, hash: record.hash, signOff: record.signOff });
  }
  return rows;
}

export {
  buildAuditRecord,
  computeAuditHash,
  listAuditRecords,
  loadAuditRecord,
  renderAuditHtml,
  saveAuditRecord,
  verifyAuditRecord,
};
