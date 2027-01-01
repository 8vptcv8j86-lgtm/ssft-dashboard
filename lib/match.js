import { buildLocationSet } from "./locations.js";
import { cleanText, normalizeName, splitParentheticals } from "./normalize.js";

// Common English and commercial words that carry little identifying weight on their own.
// They still participate in exact and multi-word matches, but never trigger a
// single-word partial ("distinctive-token") match by themselves.
const GENERIC = new Set([
  "THE", "AND", "FOR", "DEL", "LOS", "LAS", "DES", "BIN", "IBN",
  "SERVICES", "SERVICE", "DELIVERY", "TRADING", "TRADE", "TRADERS", "SHIPPING", "INTERNATIONAL",
  "LOGISTICS", "MARINE", "GROUP", "HOLDING", "HOLDINGS", "INDUSTRIAL", "INDUSTRIES", "INDUSTRY",
  "COMMERCIAL", "GLOBAL", "GENERAL", "IMPORT", "IMPORTS", "EXPORT", "EXPORTS", "ENTERPRISE",
  "ENTERPRISES", "LIMITED", "COMPANY", "CORPORATION", "TRANSPORT", "TRANSPORTATION", "LINES", "LINE",
  "EXPRESS", "FREIGHT", "CARGO", "SUPPLY", "SUPPLIES", "SOLUTIONS", "SYSTEMS", "TECHNOLOGY",
  "TECHNOLOGIES", "DEVELOPMENT", "INVESTMENT", "INVESTMENTS", "PARTNERS", "BANK", "BANCO", "NATIONAL",
  "ISLAND", "ISLANDS", "CITY", "PORT", "OCEAN", "STAR", "SEA", "SUN", "BLUE", "SKY", "GOLDEN", "NEW",
  "ROYAL", "GRAND", "PACIFIC", "ATLANTIC", "CARIBBEAN", "EAST", "WEST", "NORTH", "SOUTH", "MIDDLE",
  "WORLDWIDE", "UNIVERSAL", "UNITED", "AMERICAN", "FIRST", "PETROLEUM", "OIL", "GAS", "ENERGY",
  "FOODS", "FOOD", "CONSTRUCTION", "ENGINEERING", "PROJECTS", "RESOURCES", "MANAGEMENT", "CONSULTING",
  "CAPITAL", "FINANCIAL", "FINANCE", "EXCHANGE", "TRAVEL", "AIR", "AIRLINES", "AIRWAYS", "SHIPYARD",
  "MARITIME", "NAVIGATION", "AGENCY", "AGENCIES", "BROKERS", "BROKER", "SAMPLE", "MV", "MT", "MS",
  "SS", "TIDE", "MACHINE", "MACHINERY", "PRODUCTS", "PRODUCTION", "MANUFACTURING", "ELECTRONICS",
  "ELECTRONIC", "PHARMA", "MEDICAL", "MOTORS", "AUTO", "STEEL", "METAL", "METALS", "CHEMICAL",
  "CHEMICALS", "TEXTILE", "TEXTILES", "PLASTIC", "PLASTICS", "PACKAGING", "PAPER",
  "NORTHSTAR", "SUNRISE", "SUNSET", "HARBOR", "HARBOUR", "LANTERN", "HORIZON", "SUMMIT", "APEX",
  "PREMIER", "PIONEER", "VANGUARD", "MERIDIAN", "COMPASS", "ANCHOR", "BEACON", "CREST", "CROWN",
  "EAGLE", "FALCON", "PHOENIX", "LIBERTY", "FREEDOM", "VICTORY", "PRIORITY", "DIRECT", "METRO",
  "COAST", "COASTAL", "VALLEY", "RIDGE", "CREEK", "RIVER", "LAKE", "BRIDGE", "GATEWAY", "NETWORK",
  "SOURCE", "POINT", "CORE", "EDGE", "PEAK", "WAVE", "WIND", "CLOUD", "LIGHT", "SILVER", "GOLD",
  "DIAMOND", "PEARL", "EMERALD", "RUBY", "CRYSTAL", "ALPHA", "OMEGA", "DELTA", "SIGMA", "PRIME",
  "SELECT", "CHOICE", "QUALITY", "VALUE", "TRUST", "SHIELD", "GUARD", "SAFE", "SECURE", "RAPID",
  "SWIFT", "QUICK", "SMART", "TROPICAL", "VENTURES", "VENTURE", "MARKETING", "DISTRIBUTION",
  "DISTRIBUTORS", "WHOLESALE", "RETAIL", "FREIGHTWAYS", "FORWARDING", "CUSTOMS", "TERMINAL"
]);

// Minimal fallback set of common personal names for small fixtures where
// frequency statistics from the full official lists are not available.
const COMMON_PERSON_FALLBACK = new Set([
  "MOHAMMED", "MOHAMED", "MOHAMMAD", "MUHAMMAD", "AHMED", "AHMAD", "ALI", "HASSAN", "HUSSEIN",
  "OMAR", "IBRAHIM", "YOUSSEF", "KHALID", "ABDULLAH", "FATIMA", "MARIA", "JOSE", "JUAN", "CARLOS",
  "LUIS", "JORGE", "PEDRO", "MIGUEL", "ANTONIO", "RODRIGUEZ", "GONZALEZ", "HERNANDEZ", "GARCIA",
  "MARTINEZ", "LOPEZ", "PEREZ", "SANCHEZ", "RAMIREZ", "JOHN", "SMITH", "JAMES", "MICHAEL", "ROBERT",
  "WILLIAM", "MARY", "JONES", "BROWN", "DAVIS", "MILLER", "WILSON", "CHEN", "WANG", "ZHANG", "LIU",
  "IVAN", "IVANOV", "SERGEI", "ALEXANDER", "VLADIMIR", "DMITRY", "PETROV"
]);

const PARTICLES = new Set([
  "DE", "DEL", "LA", "LAS", "EL", "LOS", "DA", "DO", "DI", "DU", "VAN", "VON",
  "Y", "E", "AL", "BIN", "IBN", "THE", "OF", "AND"
]);

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i += 1) {
    let last = i;
    prev[0] = i + 1;
    for (let j = 0; j < b.length; j += 1) {
      const next = prev[j + 1];
      const cost = a[i] === b[j] ? 0 : 1;
      prev[j + 1] = Math.min(prev[j + 1] + 1, prev[j] + 1, last + cost);
      last = next;
    }
  }
  return prev[b.length];
}

function jaroWinkler(a, b) {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const am = new Array(a.length).fill(false);
  const bm = new Array(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i += 1) {
    for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j += 1) {
      if (!bm[j] && a[i] === b[j]) {
        am[i] = bm[j] = true;
        matches += 1;
        break;
      }
    }
  }
  if (!matches) return 0;
  let t = 0;
  let k = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (!am[i]) continue;
    while (!bm[k]) k += 1;
    if (a[i] !== b[k]) t += 1;
    k += 1;
  }
  t /= 2;
  const jaro = (matches / a.length + matches / b.length + (matches - t) / matches) / 3;
  let prefix = 0;
  while (prefix < 4 && prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix += 1;
  return jaro + prefix * 0.1 * (1 - jaro);
}

function isPerson(entry) {
  const type = String(entry.entryType ?? "").toLowerCase();
  if (type === "individual") return true;
  if (type === "entity" || type === "vessel" || type === "aircraft") return false;
  const name = String(entry.name ?? "");
  if (name.includes(",")) return true;
  const tokens = name.toUpperCase().replace(/[^A-Z\s]/g, " ").split(/\s+/).filter(Boolean);
  const company = /\b(LTD|LLC|INC|CORP|CO|SA|PLC|GMBH|LIMITED|COMPANY|CORPORATION)\b/;
  return tokens.length >= 2 && tokens.length <= 4 && !company.test(name.toUpperCase());
}

function significant(tokens) {
  return tokens.filter((t) => t.length > 1 && !PARTICLES.has(t));
}

function buildExactIndex(entries) {
  const index = new Map();
  const candidates = [];
  const tokenIndex = new Map();
  const prefixIndex = new Map();
  const df = new Map();
  const personDf = new Map();
  let personCount = 0;

  const add = (key, entry) => {
    if (!key) return;
    const bucket = index.get(key);
    if (bucket) bucket.push(entry);
    else index.set(key, [entry]);
  };

  const addCandidate = (entry, text, normalized, isAlias, person) => {
    if (!normalized) return;
    const toks = normalized.split(" ").filter(Boolean);
    const cand = {
      entry,
      text,
      normalized,
      tokens: toks,
      tokenSet: new Set(toks),
      isAlias,
      person
    };
    const id = candidates.length;
    candidates.push(cand);
    const seen = new Set();
    for (const tok of toks) {
      if (tok.length < 2 || seen.has(tok)) continue;
      seen.add(tok);
      df.set(tok, (df.get(tok) ?? 0) + 1);
      if (person) personDf.set(tok, (personDf.get(tok) ?? 0) + 1);
      let bucket = tokenIndex.get(tok);
      if (!bucket) tokenIndex.set(tok, bucket = []);
      bucket.push(id);
      if (tok.length >= 3) {
        const p = tok.slice(0, 3);
        let pb = prefixIndex.get(p);
        if (!pb) prefixIndex.set(p, pb = []);
        pb.push(id);
      }
    }
  };

  for (const entry of entries) {
    const person = isPerson(entry);
    if (person) personCount += 1;
    add(entry.normalized, entry);
    addCandidate(entry, entry.name, entry.normalized, false, person);
    entry.normalizedAliases.forEach((alias, i) => {
      add(alias, entry);
      addCandidate(entry, entry.aliases[i] ?? alias, alias, true, person);
    });
  }

  const locations = buildLocationSet(entries);
  index.meta = {
    candidates,
    tokenIndex,
    prefixIndex,
    df,
    personDf,
    personCount,
    locations,
    size: candidates.length
  };
  return index;
}

function weightOf(token, meta) {
  const df = meta.df.get(token) ?? 0;
  return Math.log((meta.size + 1) / (df + 1)) + 0.5;
}

// Frequency-driven common personal name detection using the loaded lists'
// individual-name token counts, with a small fallback for unit-test fixtures.
function isCommonPersonName(cand, meta) {
  if (!cand.person) return false;
  const toks = significant(cand.tokens);
  if (!toks.length || toks.length > 4) return false;
  if (meta.personCount >= 500) {
    const minFreq = Math.max(15, Math.floor(meta.personCount * 0.001));
    return toks.every((t) => (meta.personDf.get(t) ?? 0) >= minFreq || COMMON_PERSON_FALLBACK.has(t));
  }
  return toks.every((t) => COMMON_PERSON_FALLBACK.has(t));
}

function displayName(cand) {
  return cand.isAlias ? cand.text : cand.entry.name;
}

function alignTokens(qTokens, cand) {
  const used = new Set();
  const pairs = [];
  let fuzzy = false;
  qTokens.forEach((qt, qi) => {
    let best = -1;
    let bestSim = 0;
    cand.tokens.forEach((ct, ci) => {
      if (used.has(ci)) return;
      let sim = 0;
      if (ct === qt) sim = 1;
      else if (qt.length >= 5 && ct.length >= 5 && Math.abs(qt.length - ct.length) <= 1 && levenshtein(qt, ct) === 1) sim = 0.95;
      if (sim > bestSim) {
        bestSim = sim;
        best = ci;
      }
    });
    if (best >= 0) {
      used.add(best);
      if (bestSim < 1) fuzzy = true;
      pairs.push({ qi, ci: best, sim: bestSim });
    }
  });
  return { pairs, fuzzy, usedCand: used };
}

function sortedKey(tokens) {
  return [...tokens].sort().join(" ");
}

function classifyExact(query, cand, kind, meta, corroboration) {
  const confirmed = Array.isArray(corroboration) && corroboration.some((entry) => entry === cand.entry || entry.name === cand.entry.name);
  const common = isCommonPersonName(cand, meta) && !confirmed;
  if (common) {
    return {
      entry: cand.entry,
      matchedName: displayName(cand),
      kind: "common-name",
      score: 1,
      reason: "common"
    };
  }
  return {
    entry: cand.entry,
    matchedName: displayName(cand),
    kind,
    score: 1
  };
}

function findExact(key, index) {
  const bucket = index.get(key);
  if (!bucket?.length) return null;
  return bucket;
}

function queryVariants(query) {
  const { base, inside } = splitParentheticals(query);
  const variants = [];
  const push = (text, stripped) => {
    const n = normalizeName(text);
    if (n && !variants.some((v) => v.normalized === n)) variants.push({ normalized: n, stripped });
  };
  push(query, false);
  if (inside.length) push(base, true);
  return { variants, parenthetical: inside.map(normalizeName).filter(Boolean) };
}

// Progressively drop trailing or leading place words derived from the loaded
// lists' addresses and the full country list.
function trailingLocationVariants(tokens, locations) {
  const variants = [];
  let end = tokens.length;
  while (end > 2 && locations.has(tokens[end - 1])) {
    end -= 1;
    const kept = tokens.slice(0, end);
    if (significant(kept).length >= 2) variants.push(kept);
  }
  let start = 0;
  while (start < tokens.length - 2 && locations.has(tokens[start])) start += 1;
  if (start > 0) {
    const kept = tokens.slice(start);
    if (significant(kept).length >= 2) variants.push(kept);
  }
  return variants;
}

function containsContiguous(haystack, needle) {
  if (!needle.length || needle.length > haystack.length) return false;
  for (let i = 0; i + needle.length <= haystack.length; i += 1) {
    if (needle.every((tok, k) => haystack[i + k] === tok)) return true;
  }
  return false;
}

function addressCorroborates(qTokens, shared, entry) {
  const addresses = entry.addresses ?? [];
  if (!addresses.length) return false;
  const addressTokens = new Set();
  for (const address of addresses) {
    for (const tok of cleanText(address).split(" ")) {
      if (tok.length >= 3) addressTokens.add(tok);
    }
  }
  return qTokens.some((tok) => tok.length >= 3 && !shared.includes(tok) && !PARTICLES.has(tok) && addressTokens.has(tok));
}

function isDistinctiveRareToken(token, meta) {
  if (token.length < 4) return false;
  if (/^\d+$/.test(token)) return false;
  if (GENERIC.has(token)) return false;
  if (meta.locations.has(token)) return false;
  if (COMMON_PERSON_FALLBACK.has(token)) return false;
  const freq = meta.df.get(token) ?? 0;
  const maxFreq = meta.size > 500 ? 3 : 1;
  return freq > 0 && freq <= maxFreq;
}

function matchName(query, entries, exactIndex, options = {}) {
  const meta = exactIndex.meta ?? buildExactIndex(entries).meta;
  const corroboration = Array.isArray(options.corroboration) ? options.corroboration : [];
  const { variants } = queryVariants(query);
  if (!variants.length) return null;

  // 1. Exact normalized match on the full name or an alias.
  for (const variant of variants) {
    const bucket = findExact(variant.normalized, exactIndex);
    if (bucket) {
      const entry = bucket[0];
      const aliasHit = entry.normalized !== variant.normalized;
      const cand = meta.candidates.find((c) => c.entry === entry && c.normalized === variant.normalized) ?? {
        entry,
        text: variant.normalized,
        normalized: variant.normalized,
        tokens: variant.normalized.split(" "),
        isAlias: aliasHit,
        person: isPerson(entry)
      };
      const hit = classifyExact(variant.normalized, cand, aliasHit ? "alias" : "exact", meta, corroboration);
      if (variant.stripped) hit.note = "parenthetical";
      return hit;
    }
  }

  const primary = variants[variants.length - 1];
  const qTokens = primary.normalized.split(" ").filter(Boolean);

  // 2. Same tokens in a different order.
  const qKey = sortedKey(qTokens);
  // 3. Listed name plus leading/trailing location words.
  const strippedVariants = trailingLocationVariants(qTokens, meta.locations);

  const exactPool = [];
  for (const cand of meta.candidates) {
    if (cand.tokens.length === qTokens.length && sortedKey(cand.tokens) === qKey && significant(cand.tokens).length >= 2) {
      exactPool.push({ cand, kind: "reordered" });
    }
  }
  for (const strippedTokens of strippedVariants) {
    if (exactPool.length) break;
    const strippedNorm = strippedTokens.join(" ");
    const bucket = exactIndex.get(strippedNorm);
    if (bucket?.length) {
      const entry = bucket.find((e) => e.normalized === strippedNorm) ?? bucket[0];
      exactPool.push({
        cand: {
          entry,
          text: entry.normalized === strippedNorm ? entry.name : strippedNorm,
          normalized: strippedNorm,
          tokens: strippedTokens,
          isAlias: entry.normalized !== strippedNorm,
          person: isPerson(entry)
        },
        kind: "location"
      });
      break;
    }
    const strippedKey = sortedKey(strippedTokens);
    for (const cand of meta.candidates) {
      if (cand.tokens.length === strippedTokens.length && sortedKey(cand.tokens) === strippedKey) {
        exactPool.push({ cand, kind: "location" });
        break;
      }
    }
  }
  if (exactPool.length) {
    exactPool.sort((a, b) => Number(isCommonPersonName(a.cand, meta)) - Number(isCommonPersonName(b.cand, meta)));
    const { cand, kind } = exactPool[0];
    const hit = classifyExact(primary.normalized, cand, cand.isAlias && kind !== "reordered" ? "alias" : kind === "reordered" ? "reordered" : "location", meta, corroboration);
    if (hit.kind !== "common-name" && kind === "location") hit.kind = "location";
    if (hit.kind !== "common-name" && kind === "reordered") hit.kind = "reordered";
    return hit;
  }

  // 4. Token-based partial and fuzzy matching over candidates that share a token or token prefix.
  const ids = new Set();
  for (const tok of new Set(qTokens)) {
    if (tok.length < 2) continue;
    for (const id of meta.tokenIndex.get(tok) ?? []) ids.add(id);
    if (tok.length >= 5) for (const id of meta.prefixIndex.get(tok.slice(0, 3)) ?? []) ids.add(id);
  }
  const qSig = significant(qTokens);
  const qWeight = qSig.reduce((sum, t) => sum + weightOf(t, meta), 0) || 1;
  let best = null;
  for (const id of ids) {
    const cand = meta.candidates[id];
    const { pairs, fuzzy } = alignTokens(qTokens, cand);
    if (!pairs.length) continue;
    const matchedQ = pairs.map((p) => qTokens[p.qi]).filter((t) => t.length > 1 && !PARTICLES.has(t));
    const matchedWeight = matchedQ.reduce((sum, t) => sum + weightOf(t, meta), 0);
    const cSig = significant(cand.tokens);
    const cWeight = cSig.reduce((sum, t) => sum + weightOf(t, meta), 0) || 1;
    const matchedC = pairs.map((p) => cand.tokens[p.ci]).filter((t) => t.length > 1 && !PARTICLES.has(t));
    const matchedCWeight = matchedC.reduce((sum, t) => sum + weightOf(t, meta), 0);
    const qCov = matchedWeight / qWeight;
    const cCov = matchedCWeight / cWeight;
    const exactPairs = pairs.filter((p) => p.sim === 1).map((p) => qTokens[p.qi]);
    const distinctiveShared = exactPairs.filter((t) => isDistinctiveRareToken(t, meta));
    let score = 0;
    let reason = "";
    if (qCov >= 0.85 && cCov >= 0.85 && significant(qTokens).length >= 2) {
      score = 0.8 + 0.1 * Math.min(qCov, cCov);
      reason = fuzzy ? "spelling" : "tokens";
    } else if (cCov >= 0.9 && significant(cand.tokens).length >= 2 && qCov >= 0.5 && containsContiguous(qTokens, cand.tokens)) {
      score = 0.75;
      reason = "contains-listed";
    } else if (qCov >= 0.9 && significant(qTokens).length >= 2 && cCov >= 0.5 && distinctiveShared.length >= 1) {
      score = 0.7;
      reason = "partial";
    } else if (distinctiveShared.length >= 1 && !cand.person) {
      // A rare, distinctive token shared with a listed entity triggers review
      // even without address corroboration (e.g. "Youli Fushi").
      // One shared word is not enough when the other name has extra words,
      // and a company must not match a vessel or a person on one token.
      const role = String(options.role ?? "").toLowerCase();
      const listedType = String(cand.entry.entryType ?? "").toLowerCase();
      const singleWordOverlap = distinctiveShared.length === 1 && qSig.length >= 2 && (cSig.length <= 1 || cand.person || role === "vessel");
      const typeClash =
        (role === "vessel" && listedType && listedType !== "vessel") ||
        (role === "vessel" && cand.person) ||
        (role && role !== "vessel" && listedType === "vessel" && qSig.length >= 2) ||
        (cand.person && qSig.length >= 2);
      if (!singleWordOverlap && !typeClash) {
        const addrBoost = addressCorroborates(qTokens, distinctiveShared, cand.entry) ? 0.05 : 0;
        score = 0.6 + 0.05 * distinctiveShared.length + addrBoost;
        reason = "distinctive-token";
      }
    } else if (distinctiveShared.length >= 1 && cand.person && qSig.length <= 1) {
      const addrBoost = addressCorroborates(qTokens, distinctiveShared, cand.entry) ? 0.05 : 0;
      score = 0.6 + addrBoost;
      reason = "distinctive-token";
    }
    if (!score) continue;
    if (isCommonPersonName(cand, meta)) score -= 0.02;
    if (!best || score > best.score) {
      best = {
        entry: cand.entry,
        matchedName: displayName(cand),
        kind: "fuzzy",
        score: Math.min(score, 0.95),
        reason
      };
    }
  }
  return best;
}

export {
  buildExactIndex,
  jaroWinkler,
  levenshtein,
  matchName
};
