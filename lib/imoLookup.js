import { validateImo } from "./imo.js";

const USER_AGENT = "SSFT-Screening/1.0 (+https://ssft-dashboard.netlify.app)";

async function lookupSanctionedVessel(imoValue) {
  const imo = validateImo(imoValue);
  if (!imo.valid) {
    return { ok: false, imo: imo.digits, listed: false, reason: imo.reason, source: "IMO check digit" };
  }
  try {
    const response = await fetch("https://sanctionedvessels.org/api/v1/vessels/" + imo.digits, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 404) {
      return {
        ok: true,
        imo: imo.digits,
        listed: false,
        reason: "IMO " + imo.digits + " is not in the Sanctioned Vessels compilation of official lists.",
        source: "Sanctioned Vessels",
        attribution: "Sanctioned Vessels, https://sanctionedvessels.org, CC BY 4.0",
      };
    }
    if (!response.ok) {
      return { ok: false, imo: imo.digits, listed: false, reason: "Sanctioned Vessels lookup returned " + response.status, source: "Sanctioned Vessels" };
    }
    const body = await response.json();
    const listings = body.listings || [];
    const current = listings.filter((row) => String(row.status || "listed").toLowerCase() !== "delisted");
    return {
      ok: true,
      imo: imo.digits,
      listed: current.length > 0,
      name: body.vessel?.name || body.names?.[0] || "",
      listings: current,
      reason: current.length
        ? "IMO " + imo.digits + " is listed by " + current.map((row) => row.authority || row.source || "an official authority").join(", ") + "."
        : "IMO " + imo.digits + " has a Sanctioned Vessels page, but no current listing.",
      source: "Sanctioned Vessels",
      attribution: "Sanctioned Vessels, https://sanctionedvessels.org, CC BY 4.0",
      refreshedAt: body.meta?.data_refreshed_at || "",
    };
  } catch (error) {
    return {
      ok: false,
      imo: imo.digits,
      listed: false,
      reason: "Sanctioned Vessels lookup failed: " + (error instanceof Error ? error.message : "request failed"),
      source: "Sanctioned Vessels",
    };
  }
}

export { lookupSanctionedVessel };
