import { emailConfigured, sendWatchEmail } from "./email.js";
import { newId } from "./hash.js";
import { getLists } from "./lists.js";
import { screenManifest } from "./screen.js";
import { addToIndex, getIndex, getJson, setJson } from "./store.js";
import { checkVesselAndOwnership } from "./vesselCheck.js";

function worse(current, next) {
  const rank = { "Not checked": 0, Clear: 0, "Needs review": 1, Blocked: 2 };
  return (rank[next] ?? 1) > (rank[current] ?? 0) ? next : current;
}

async function loadWatchState() {
  return (await getJson("watch/state")) || { fingerprint: "", sources: [], lastCheckedAt: "", lastChangedAt: "" };
}

async function listAlerts() {
  const ids = await getIndex("alerts");
  const rows = [];
  for (const id of ids) {
    const alert = await getJson("alert/" + id);
    if (alert) rows.push(alert);
  }
  return rows;
}

async function raiseAlert(alert) {
  const row = { id: newId("alert"), createdAt: new Date().toISOString(), acknowledged: false, ...alert };
  await setJson("alert/" + row.id, row);
  await addToIndex("alerts", row.id);
  row.email = await sendWatchEmail({
    subject: "South Shore FinTech watch alert",
    text: [row.reason, row.vessel ? "Vessel: " + row.vessel : "", row.overall ? "Status: " + row.overall : ""].filter(Boolean).join("\n"),
  });
  await setJson("alert/" + row.id, row);
  return row;
}

async function acknowledgeAlert(id) {
  const alert = await getJson("alert/" + id);
  if (!alert) throw new Error("Alert not found.");
  alert.acknowledged = true;
  alert.acknowledgedAt = new Date().toISOString();
  await setJson("alert/" + id, alert);
  return alert;
}

async function queueBackgroundRescreen(reason) {
  const base = process.env.URL || process.env.DEPLOY_PRIME_URL || process.env.DEPLOY_URL || "";
  const onNetlify = Boolean(base) || process.env.NETLIFY === "true" || Boolean(process.env.SITE_ID);
  if (!onNetlify || !base) return null;
  const response = await fetch(base.replace(/\/$/, "") + "/.netlify/functions/watch-rescreen", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-ssft-access-code": process.env.SSFT_ACCESS_CODE || "",
    },
    body: JSON.stringify({ reason }),
  });
  if (!response.ok && response.status !== 202) {
    throw new Error("Watch re-screen could not be queued (" + response.status + ").");
  }
  return { queued: true, status: response.status, reason };
}

async function rescreenStoredManifests(reason) {
  const ids = await getIndex("manifests");
  const lists = await getLists(false);
  const results = [];
  for (const id of ids) {
    const stored = await getJson("manifest/" + id);
    if (!stored?.manifest) continue;
    const screening = await screenManifest(stored.manifest);
    const vessel = await checkVesselAndOwnership(stored.manifest, { ownershipStakes: stored.manifest.ownershipStakes || [] });
    const overall = worse(screening.overall, vessel.overall);
    const previous = stored.lastOverall || "Clear";
    stored.lastScreenedAt = screening.checkedAt;
    stored.lastOverall = overall;
    stored.lastFingerprint = lists.fingerprint || "";
    await setJson("manifest/" + id, stored);
    const newlyFlagged = previous === "Clear" && overall !== "Clear";
    const worsened = previous !== "Blocked" && overall === "Blocked";
    if (newlyFlagged || worsened) {
      const alert = await raiseAlert({
        kind: "watch-hit",
        manifestId: id,
        vessel: stored.manifest.vesselName,
        previous,
        overall,
        reason: reason || "Official lists changed and a stored manifest now needs review.",
        screeningOverall: screening.overall,
      });
      results.push({ id, previous, overall, alertId: alert.id });
    } else {
      results.push({ id, previous, overall });
    }
  }
  return { screened: results.length, results, fingerprint: lists.fingerprint, sources: lists.sources };
}

async function runWatch({ forceRescreen = false, trigger = "manual" } = {}) {
  const previous = await loadWatchState();
  const lists = await getLists(true);
  const fingerprint = lists.fingerprint || "";
  const changed = Boolean(previous.fingerprint) && previous.fingerprint !== fingerprint;
  const firstRun = !previous.fingerprint;
  const state = {
    fingerprint,
    sources: lists.sources,
    lastCheckedAt: new Date().toISOString(),
    lastChangedAt: changed ? new Date().toISOString() : previous.lastChangedAt || "",
    trigger,
  };
  await setJson("watch/state", state);

  let rescreen = null;
  if (changed || forceRescreen) {
    const reason = changed ? "OFAC or Trade.gov list fingerprint changed since the last watch run." : "Watch re-screen was requested.";
    rescreen = (await queueBackgroundRescreen(reason)) || (await rescreenStoredManifests(reason));
    if (changed) {
      await raiseAlert({
        kind: "list-change",
        previousFingerprint: previous.fingerprint,
        fingerprint,
        reason: "Official screening lists changed. Stored manifests were re-screened.",
        sources: lists.sources,
      });
    }
  }

  return {
    trigger,
    firstRun,
    changed,
    state,
    rescreen,
    alerts: await listAlerts(),
    email: emailConfigured()
      ? "Watch alerts are also emailed to WATCH_ALERT_EMAIL through Resend."
      : "No email key is configured, so watch alerts stay in the dashboard.",
  };
}

export { acknowledgeAlert, listAlerts, loadWatchState, rescreenStoredManifests, runWatch };
