const RULES = [
  { id: "cuba", label: "Cuba", pattern: /\b(cuba|cuban|havana|habana|cienfuegos|mariel|santiago de cuba|manicaragua|villa clara)\b/i, reason: "Cuba-related: check license/exemption" },
  { id: "iran", label: "Iran", pattern: /\b(iran|iranian|tehran|bandar abbas)\b/i, reason: "Iran-related: check license/exemption" },
  { id: "dprk", label: "North Korea", pattern: /\b(north korea|dprk|pyongyang|nampo)\b/i, reason: "North Korea-related: check license/exemption" },
  { id: "syria", label: "Syria", pattern: /\b(syria|syrian|damascus|latakia|tartus)\b/i, reason: "Syria-related: check license/exemption" },
  { id: "crimea", label: "Crimea", pattern: /\b(crimea|crimean|sevastopol|simferopol)\b/i, reason: "Crimea-related: check license/exemption" },
  { id: "donetsk", label: "so-called Donetsk People's Republic", pattern: /\b(donetsk people's republic|so-called dnr|\bdnr\b)\b/i, reason: "Donetsk region-related: check license/exemption" },
  { id: "luhansk", label: "so-called Luhansk People's Republic", pattern: /\b(luhansk people's republic|lugansk people's republic|so-called lnr|\blnr\b)\b/i, reason: "Luhansk region-related: check license/exemption" },
];

function jurisdictionHits(manifest, extraText = "") {
  const haystack = [
    manifest.shipper,
    manifest.consignee,
    manifest.notifyParty,
    manifest.shipperAddress,
    manifest.consigneeAddress,
    manifest.notifyPartyAddress,
    manifest.originPort,
    manifest.destinationPort,
    manifest.cargo,
    extraText,
  ].filter(Boolean).join("\n");
  return RULES.filter((rule) => rule.pattern.test(haystack)).map((rule) => ({
    id: rule.id,
    label: rule.label,
    reason: rule.reason,
  }));
}

export { RULES, jurisdictionHits };
