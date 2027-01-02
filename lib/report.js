import { DISCLAIMER } from "./guardrails.js";

function recommendedNextStep(overall, hits) {
  if (overall === "Blocked") {
    return "HOLD SHIPMENT IMMEDIATELY. Do not load, release, or process payment. Escalate to a human compliance officer to verify the listed party and identifiers against official OFAC/Trade.gov records before taking any action.";
  }
  if (overall === "Needs review") {
    const hasImo = hits.some((h) => h.matchType === "Invalid IMO" || h.matchType === "Incomplete record");
    const hasJones = hits.some((h) => h.check.toLowerCase().includes("jones act"));
    const parts = ["Hold for human compliance review before proceeding."];
    if (hits.some((h) => /sanctions|phone|email|address/i.test(h.check))) {
      parts.push("Compare full legal name, aliases, address, phone, email, and ownership details against the cited official list entry.");
    }
    if (hasImo) parts.push("Verify the vessel 7-digit IMO number with the carrier or registry.");
    if (hasJones) parts.push("Confirm vessel coastwise qualification under 46 U.S.C. 55102 with the carrier.");
    return parts.join(" ");
  }
  return "No list hits or routing flags were returned on the submitted fields. Retain this record with the shipment file and confirm any missing identifiers (such as beneficial owners, phones, emails, or addresses) under your standard compliance procedure.";
}

function clearVerdictReason(screeningReport) {
  if (screeningReport?.reason) return screeningReport.reason;
  return "Vessel was read and the parties screened clean.";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseListAndProgram(matched) {
  const first = String(matched ?? "").split(";")[0]?.trim() ?? "";
  const [left] = first.split("—");
  const parts = (left ?? "").split("/").map((s) => s.trim()).filter(Boolean);
  return {
    list: parts[0] || "Official screening list",
    program: parts[1] || "—",
  };
}

function generateReviewReport(screeningReport, notes = "") {
  const manifest = screeningReport.manifest ?? {};
  const lines = screeningReport.lines ?? [];
  const overall = screeningReport.overall ?? "Needs review";
  const checkedAt = screeningReport.checkedAt ?? new Date().toISOString();
  const hits = lines
    .filter((l) => l.status !== "Clear" && l.status !== "Not checked")
    .map((l) => {
      const { list, program } = parseListAndProgram(l.matched);
      return {
        check: l.check,
        status: l.status,
        list,
        program,
        matchType: l.flag,
        reason: l.why,
        matched: l.matched,
        note: l.note,
      };
    });

  const parties = [
    { role: "Vessel", name: manifest.vesselName || "—", imo: manifest.imo || "—" },
    { role: "Shipper", name: manifest.shipper || "—", phone: manifest.shipperPhone || manifest.phone || "", email: manifest.shipperEmail || manifest.email || "", address: manifest.shipperAddress || manifest.address || "" },
    { role: "Consignee", name: manifest.consignee || "—", phone: manifest.consigneePhone || "", email: manifest.consigneeEmail || "", address: manifest.consigneeAddress || "" },
    { role: "Notify party", name: manifest.notifyParty || "—", phone: manifest.notifyPartyPhone || "", email: manifest.notifyPartyEmail || "", address: manifest.notifyPartyAddress || "" },
  ];

  const nextStep = recommendedNextStep(overall, hits);
  const humanSignOff = {
    required: overall !== "Clear",
    reviewerName: "____________________________",
    date: "________________",
    decision: "[ ] Hold / Escalate   [ ] Cleared after verification",
    notes: notes ? String(notes).trim() : "",
  };

  const mdLines = [
    "# South Shore FinTech — Compliance Review Report",
    "",
    "- **Overall Status:** " + overall,
    ...(overall === "Clear" ? ["- **Clear reason:** " + clearVerdictReason(screeningReport)] : []),
    "- **Checked At:** " + checkedAt,
    "- **Vessel / IMO:** " + (manifest.vesselName || "—") + " (IMO: " + (manifest.imo || "not provided") + ")",
    "- **Route:** " + (manifest.originPort || "—") + " -> " + (manifest.destinationPort || "—"),
    "",
    "## Parties Screened",
    ...parties.map((p) => {
      const extra = [p.imo && p.role === "Vessel" ? "IMO " + p.imo : "", p.phone ? "Phone: " + p.phone : "", p.email ? "Email: " + p.email : "", p.address ? "Address: " + p.address : ""].filter(Boolean).join(" | ");
      return "- **" + p.role + ":** " + p.name + (extra ? " (" + extra + ")" : "");
    }),
    "",
    "## Findings (" + hits.length + " flagged)",
  ];

  if (hits.length === 0) {
    mdLines.push("- No Blocked or Needs review hits were returned on the submitted fields.");
  } else {
    for (const h of hits) {
      mdLines.push(
        "- **[" + h.status + "] " + h.check + "**",
        "  - **Match Type:** " + h.matchType,
        "  - **List / Program:** " + h.list + " / " + h.program,
        "  - **Reason:** " + h.reason,
        "  - **Matched:** " + h.matched
      );
    }
  }

  mdLines.push(
    "",
    "## Official Lists Loaded",
    ...(screeningReport.lists ?? []).map((s) => "- " + s.name + ": " + (s.ok ? s.recordCount.toLocaleString() + " records (as of " + s.asOf + ")" : "Unavailable — " + s.error)),
    "",
    "## Recommended Next Step",
    nextStep,
    "",
    "## Human Compliance Sign-Off",
    "- **Human Review Required:** " + (humanSignOff.required ? "Yes (mandatory for Blocked / Needs review)" : "Standard archival review"),
    "- **Reviewer Name:** " + humanSignOff.reviewerName,
    "- **Date / Time:** " + humanSignOff.date,
    "- **Decision:** " + humanSignOff.decision,
    ...(humanSignOff.notes ? ["- **Reviewer Notes:** " + humanSignOff.notes] : []),
    "",
    "---",
    "*" + DISCLAIMER + "*"
  );

  const markdown = mdLines.join("\n");

  const hitsHtml = hits.length === 0
    ? "<p>No Blocked or Needs review hits were returned on the submitted fields.</p>"
    : hits.map((h) =>
        '<div class="hit"><strong>[' + escapeHtml(h.status) + "] " + escapeHtml(h.check) + "</strong><br/>" +
        "Match type: " + escapeHtml(h.matchType) + "<br/>" +
        "List / Program: " + escapeHtml(h.list) + " / " + escapeHtml(h.program) + "<br/>" +
        "Reason: " + escapeHtml(h.reason) + "<br/>" +
        "Matched: " + escapeHtml(h.matched) + "</div>"
      ).join("");

  const html = [
    "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\" />",
    "<title>South Shore FinTech — Compliance Review Report</title>",
    "<style>body{font-family:Inter,system-ui,sans-serif;color:#122033;max-width:820px;margin:28px auto;padding:0 20px;line-height:1.5}h1,h2{color:#183058}h2{border-bottom:1px solid #e6ebf1;padding-bottom:4px;margin-top:22px;font-size:16px}.badge{display:inline-block;padding:4px 10px;border-radius:999px;font-weight:800;font-size:12px}.Blocked{background:#fee2e2;color:#b91c1c}.Needs{background:#fef3c7;color:#b45309}.Clear{background:#dcfce7;color:#15803d}.hit{border:1px solid #e6ebf1;border-radius:8px;padding:10px 12px;margin:8px 0}.signoff{background:#f8fafc;border:1px solid #e6ebf1;border-radius:8px;padding:12px}.disclaimer{font-size:12px;color:#64748b;margin-top:24px;border-top:1px solid #e6ebf1;padding-top:12px}</style>",
    "</head><body>",
    "<h1>South Shore FinTech — Compliance Review Report</h1>",
    "<p><span class=\"badge " + escapeHtml(overall.split(" ")[0]) + "\">" + escapeHtml(overall) + "</span> &nbsp; Checked at " + escapeHtml(checkedAt) + "</p>",
    "<p><strong>Vessel:</strong> " + escapeHtml(manifest.vesselName || "—") + " (IMO: " + escapeHtml(manifest.imo || "not provided") + ") &nbsp;|&nbsp; <strong>Route:</strong> " + escapeHtml(manifest.originPort || "—") + " &rarr; " + escapeHtml(manifest.destinationPort || "—") + "</p>",
    "<h2>Parties Screened</h2><ul>" + parties.map((p) => "<li><strong>" + escapeHtml(p.role) + ":</strong> " + escapeHtml(p.name) + "</li>").join("") + "</ul>",
    "<h2>Findings (" + hits.length + " flagged)</h2>" + hitsHtml,
    "<h2>Recommended Next Step</h2><p>" + escapeHtml(nextStep) + "</p>",
    "<h2>Human Compliance Sign-Off</h2><div class=\"signoff\"><p><strong>Human Review Required:</strong> " + (humanSignOff.required ? "Yes (mandatory)" : "Standard archival review") + "</p><p><strong>Reviewer Name:</strong> " + escapeHtml(humanSignOff.reviewerName) + " &nbsp;&nbsp; <strong>Date:</strong> " + escapeHtml(humanSignOff.date) + "</p><p><strong>Decision:</strong> " + escapeHtml(humanSignOff.decision) + "</p></div>",
    "<p class=\"disclaimer\">" + escapeHtml(DISCLAIMER) + "</p></body></html>",
  ].join("");

  return {
    overall,
    checkedAt,
    route: { originPort: manifest.originPort || "", destinationPort: manifest.destinationPort || "" },
    parties,
    hits,
    lists: screeningReport.lists ?? [],
    recommendedNextStep: nextStep,
    humanSignOff,
    disclaimer: DISCLAIMER,
    markdown,
    html,
  };
}

export {
  generateReviewReport
};
