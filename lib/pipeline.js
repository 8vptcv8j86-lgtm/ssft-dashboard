import { buildAuditRecord, saveAuditRecord } from "./audit.js";
import { newId } from "./hash.js";
import { intakeDocument } from "./intake.js";
import { investigateHits } from "./investigate.js";
import { getLists } from "./lists.js";
import { generateReviewReport } from "./report.js";
import { screenManifest } from "./screen.js";
import { addToIndex, getIndex, getJson, setJson } from "./store.js";
import { suggestOwnership } from "./ownershipLookup.js";
import { checkVesselAndOwnership } from "./vesselCheck.js";
import { applyIncompleteChecks, incompleteCheckReasons } from "./verdict.js";

function worse(current, next) {
  const rank = { "Not checked": 0, Clear: 0, "Needs review": 1, Blocked: 2 };
  if (!next) return current;
  return (rank[next] ?? 1) > (rank[current] ?? 0) ? next : current;
}

async function runReviewPipeline(input = {}) {
  const listsReady = getLists().catch(() => null);
  const intake = input.manifest
    ? {
        sourceType: "manifest",
        filename: input.filename || "",
        extractedText: JSON.stringify(input.manifest),
        fields: input.manifest,
        manifest: input.manifest,
        missing: [],
        warnings: [],
        ocrUsed: false,
      }
    : await intakeDocument(input);

  const corrections = input.corrections && typeof input.corrections === "object" ? input.corrections : {};
  if (Object.keys(corrections).length) {
    intake.fields = { ...(intake.fields || {}), ...corrections };
    if (!intake.manifest) {
      try {
        const { parseManifestText } = await import("./parseManifest.js");
        intake.manifest = parseManifestText(JSON.stringify(intake.fields));
        intake.missing = [];
      } catch {
        intake.manifest = null;
      }
    }
  }

  if (!intake.manifest) {
    const item = {
      id: newId("queue"),
      createdAt: new Date().toISOString(),
      status: "needs-intake",
      intake,
      error: [
        "Intake could not find vessel, shipper, consignee, origin port, and destination port.",
        (intake.warnings || []).join(" "),
        intake.missing?.length ? "Missing: " + intake.missing.join(", ") + "." : "",
        "Correct the fields and rerun.",
      ].filter(Boolean).join(" "),
    };
    await setJson("queue/" + item.id, item);
    await addToIndex("queue", item.id);
    return item;
  }

  const manifest = {
    ...intake.manifest,
    ...Object.fromEntries(Object.entries(corrections).filter(([, value]) => String(value ?? "").trim())),
    vesselOwner: input.vesselOwner || intake.manifest.vesselOwner || intake.fields?.vesselOwner,
    vesselManager: input.vesselManager || intake.manifest.vesselManager || intake.fields?.vesselManager,
    ownershipStakes: input.ownershipStakes || intake.manifest.ownershipStakes || [],
    cargo: intake.manifest.cargo || intake.fields?.cargo || "",
  };

  const screening = await screenManifest(manifest);
  const investigation = await investigateHits(screening);
  const ownershipLookup = await suggestOwnership(manifest);
  const vessel = await checkVesselAndOwnership(manifest, {
    ownershipStakes: manifest.ownershipStakes,
    ownershipSuggestions: ownershipLookup.suggestions,
    ownershipCoverage: ownershipLookup.coverage,
  });
  vessel.ownershipLookup = ownershipLookup;
  const lists = await getLists();
  const combined = [screening.overall, vessel.overall].reduce((status, next) => worse(status, next), "Clear");
  const overall = applyIncompleteChecks(combined, manifest, screening);
  const gaps = incompleteCheckReasons(manifest, screening);
  const reason = overall === "Needs review" && combined === "Clear" && gaps.length
    ? "Needs review because some checks did not happen: " + gaps.join(", ") + "."
    : screening.reason;
  const report = generateReviewReport({ ...screening, overall, reason }, input.notes || "");
  const hits = (screening.lines ?? []).filter((line) => line.status !== "Clear");

  const audit = await buildAuditRecord({
    lists: screening.lists,
    listFingerprint: lists.fingerprint || "",
    input: { filename: input.filename || "", sourceType: intake.sourceType, manifest, extractedText: intake.extractedText },
    overall,
    hits,
    screening,
    investigations: investigation.investigations,
    vessel,
    intake: { sourceType: intake.sourceType, warnings: intake.warnings, ocrUsed: intake.ocrUsed, missing: intake.missing },
    signOff: { status: "pending", required: true },
  });
  await saveAuditRecord(audit);

  const storedManifest = {
    id: newId("mnf"),
    createdAt: new Date().toISOString(),
    manifest,
    lastScreenedAt: screening.checkedAt,
    lastOverall: overall,
    lastFingerprint: lists.fingerprint || "",
    auditId: audit.id,
  };
  await setJson("manifest/" + storedManifest.id, storedManifest);
  await addToIndex("manifests", storedManifest.id);

  const item = {
    id: newId("queue"),
    createdAt: new Date().toISOString(),
    status: "awaiting-signoff",
    overall,
    reason: reason || "",
    intake,
    manifest,
    screening,
    investigation,
    vessel,
    report,
    auditId: audit.id,
    manifestId: storedManifest.id,
  };
  await setJson("queue/" + item.id, item);
  await addToIndex("queue", item.id);
  return item;
}

// Reports saved before the missing-data rules can still say Clear. Re-read them
// on display without rewriting the stored record or its audit hash.
function reviewStoredItem(item) {
  if (!item || item.overall !== "Clear" || !item.manifest) return item;
  const overall = applyIncompleteChecks(item.overall, item.manifest, item.screening);
  if (overall === item.overall) return item;
  const gaps = incompleteCheckReasons(item.manifest, item.screening);
  return {
    ...item,
    storedOverall: item.overall,
    overall,
    reason: "Needs review because some checks did not happen: " + gaps.join(", ") + ".",
  };
}

async function listQueue() {
  const ids = await getIndex("queue");
  const rows = [];
  for (const id of ids) {
    const item = await getJson("queue/" + id);
    if (item) rows.push(reviewStoredItem(item));
  }
  return rows;
}

async function loadQueueItem(id) {
  return reviewStoredItem(await getJson("queue/" + id));
}

async function signOffQueueItem(id, signOff) {
  const item = await loadQueueItem(id);
  if (!item) throw new Error("Queue item not found.");
  const reviewerName = String(signOff?.reviewerName ?? "").trim();
  const decision = String(signOff?.decision ?? "").trim();
  const reason = String(signOff?.reason ?? signOff?.notes ?? "").trim();
  if (!reviewerName) throw new Error("Reviewer name is required.");
  if (!decision) throw new Error("A decision is required.");
  if (!reason) throw new Error("A reason is required for the audit file.");
  const record = {
    status: "signed",
    required: true,
    reviewerName,
    decision,
    reason,
    signedAt: new Date().toISOString(),
  };
  item.signOff = record;
  item.status = "signed-off";
  await setJson("queue/" + id, item);

  if (item.auditId) {
    const { loadAuditRecord, saveAuditRecord, buildAuditRecord } = await import("./audit.js");
    const previous = await loadAuditRecord(item.auditId);
    if (previous) {
      const signed = await buildAuditRecord({
        lists: previous.lists,
        listFingerprint: previous.listFingerprint,
        input: previous.input,
        overall: previous.overall,
        hits: previous.hits,
        screening: previous.screening,
        investigations: previous.investigations,
        vessel: previous.vessel,
        intake: previous.intake,
        signOff: record,
        previousHash: previous.hash,
      });
      await saveAuditRecord(signed);
      item.signedAuditId = signed.id;
      item.audit = signed;
    }
  }
  await setJson("queue/" + id, item);
  return item;
}

export { listQueue, loadQueueItem, runReviewPipeline, signOffQueueItem };
