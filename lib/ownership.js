function asPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n > 1 && n <= 100 ? n : n <= 1 ? n * 100 : Math.min(n, 100);
}

function normalizeStake(stake) {
  return {
    owner: String(stake?.owner ?? stake?.name ?? "").trim(),
    percent: asPercent(stake?.percent ?? stake?.ownership ?? stake?.share),
    blocked: Boolean(stake?.blocked),
    via: stake?.via ? String(stake.via).trim() : "",
    source: stake?.source ? String(stake.source).trim() : "reviewer",
  };
}

function aggregateOwnership(stakes, options = {}) {
  const threshold = options.threshold ?? 50;
  const rows = (stakes ?? []).map(normalizeStake).filter((row) => row.owner);
  const blockedRows = rows.filter((row) => row.blocked);
  const blockedPercent = blockedRows.reduce((sum, row) => sum + row.percent, 0);
  const triggered = blockedPercent + 1e-9 >= threshold;
  return {
    threshold,
    stakes: rows,
    blockedOwners: blockedRows,
    blockedPercent: Math.round(blockedPercent * 100) / 100,
    triggered,
    coverage:
      "OFAC 50 Percent Rule: an entity owned 50 percent or more in aggregate by blocked persons is itself blocked, even if the entity is not named on a list. Automated ownership graphs from commercial datasets are not loaded. Enter ownership stakes from the bill of lading, registry extract, or customer file.",
  };
}

function parseOwnershipText(text) {
  const stakes = [];
  const raw = String(text ?? "");
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(/^\s*(.+?)\s*[-,:]\s*(\d+(?:\.\d+)?)\s*%?\s*(blocked|listed|sdn)?/i);
    if (!match) continue;
    stakes.push({
      owner: match[1].trim(),
      percent: Number(match[2]),
      blocked: Boolean(match[3]),
      source: "reviewer",
    });
  }
  return stakes;
}

export { aggregateOwnership, parseOwnershipText };
