function firstMatch(text, patterns) {
  for (const re of patterns) {
    const hit = String(text ?? "").match(re);
    if (hit?.[1]) return hit[1].trim().replace(/[.;]+$/, "");
  }
  return "";
}

function parseListRemarks(remarks) {
  const text = String(remarks ?? "");
  const dob = firstMatch(text, [/\bDOB\s*[:\-]?\s*([^;]+)/i, /\bDate of Birth\s*[:\-]?\s*([^;]+)/i]);
  const pob = firstMatch(text, [/\bPOB\s*[:\-]?\s*([^;]+)/i, /\bPlace of Birth\s*[:\-]?\s*([^;]+)/i]);
  const nationality = firstMatch(text, [
    /\bnationality\s*[:\-]?\s*([^;]+)/i,
    /\bcitizen(?:ship)?\s*[:\-]?\s*([^;]+)/i,
    /\bnational(?:ity)? of\s+([^;]+)/i,
  ]);
  const imoHit = text.match(/\bIMO\s*[:#]?\s*(\d{7})\b/i);
  const ids = [];
  for (const re of [
    /\bPassport\s*[:#]?\s*([^;]+)/gi,
    /\bNational ID(?: No\.?)?\s*[:#]?\s*([^;]+)/gi,
    /\bCedula(?: No\.?)?\s*[:#]?\s*([^;]+)/gi,
    /\bTax ID(?: No\.?)?\s*[:#]?\s*([^;]+)/gi,
    /\bRegistration(?: ID| Number| No\.?)?\s*[:#]?\s*([^;]+)/gi,
    /\bVessel Registration Identification\s*[:#]?\s*([^;]+)/gi,
  ]) {
    for (const match of text.matchAll(re)) {
      const value = match[1]?.trim();
      if (value) ids.push(value.replace(/[.;]+$/, ""));
    }
  }
  const linkedTo = [];
  for (const re of [
    /\bLinked To:\s*([^;]+)/gi,
    /\bOwned or controlled by\s+([^;]+)/gi,
    /\b(?:subsidiary|affiliate) of\s+([^;]+)/gi,
  ]) {
    for (const match of text.matchAll(re)) {
      const value = match[1]?.trim();
      if (value) linkedTo.push(value.replace(/[.;]+$/, ""));
    }
  }
  return {
    dob,
    pob,
    nationality,
    vesselImo: imoHit ? imoHit[1] : "",
    ids: [...new Set(ids)],
    linkedTo: [...new Set(linkedTo)],
  };
}

export { parseListRemarks };
