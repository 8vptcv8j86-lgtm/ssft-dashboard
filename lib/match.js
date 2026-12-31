import { cleanText, normalizeName, splitParentheticals } from "./normalize.js";

// Words that carry little identifying weight on their own. A shared generic word
// never creates a partial match by itself.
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
  "SHIPPING", "MARITIME", "NAVIGATION", "AGENCY", "AGENCIES", "BROKERS", "BROKER", "SAMPLE", "MV",
  "MT", "MS", "SS", "TIDE", "MACHINE", "MACHINERY", "PRODUCTS", "PRODUCTION", "MANUFACTURING",
  "ELECTRONICS", "ELECTRONIC", "PHARMA", "MEDICAL", "MOTORS", "AUTO", "STEEL", "METAL", "METALS",
  "CHEMICAL", "CHEMICALS", "TEXTILE", "TEXTILES", "PLASTIC", "PLASTICS", "PACKAGING", "PAPER"
]);

// Place names that can trail a party name on a manifest ("..., Havana", "- Tehran").
const LOCATIONS = new Set([
  "HAVANA", "CUBA", "TEHRAN", "IRAN", "CARACAS", "VENEZUELA", "MOSCOW", "RUSSIA", "PYONGYANG", "KOREA",
  "DAMASCUS", "SYRIA", "BEIRUT", "LEBANON", "DUBAI", "SHARJAH", "AJMAN", "ABU", "DHABI", "EMIRATES",
  "UAE", "ISTANBUL", "TURKEY", "TURKIYE", "BEIJING", "SHANGHAI", "SHENZHEN", "GUANGZHOU", "GUANGDONG",
  "HUIZHOU", "NINGBO", "QINGDAO", "TIANJIN", "DALIAN", "XIAMEN", "CHINA", "HONG", "KONG", "HONGKONG",
  "MINSK", "BELARUS", "CARACAS", "PANAMA", "KINGSTON", "JAMAICA", "MIAMI", "FLORIDA", "YEMEN", "SANAA",
  "KHARTOUM", "SUDAN", "TRIPOLI", "LIBYA", "BAGHDAD", "IRAQ", "KABUL", "AFGHANISTAN", "KARACHI",
  "LAHORE", "PAKISTAN", "RANGOON", "YANGON", "MYANMAR", "BURMA", "HARARE", "ZIMBABWE", "MANAGUA",
  "NICARAGUA", "MOGADISHU", "SOMALIA", "CAIRO", "EGYPT", "DOHA", "QATAR", "KUWAIT", "RIYADH", "JEDDAH",
  "SAUDI", "ARABIA", "AMMAN", "JORDAN", "TASHKENT", "UZBEKISTAN", "ALMATY", "KAZAKHSTAN", "BAKU",
  "AZERBAIJAN", "TBILISI", "GEORGIA", "YEREVAN", "ARMENIA", "KYIV", "KIEV", "UKRAINE", "DONETSK",
  "LUHANSK", "SEVASTOPOL", "CRIMEA", "SIMFEROPOL", "ODESSA", "BELGRADE", "SERBIA", "TEHRAN", "MASHHAD",
  "ISFAHAN", "TABRIZ", "BANDAR", "ABBAS", "BUSHEHR", "QESHM", "KISH", "LATIN", "AMERICA", "EUROPE",
  "ASIA", "AFRICA", "OFFSHORE", "BRANCH", "OFFICE", "HEADQUARTERS", "HQ", "CITY", "PROVINCE", "STATE",
  "REPUBLIC", "ISLAND", "STREET", "ROAD", "AVENUE", "ZONE", "FREE", "PORT", "LTD"
]);

// Common personal-name tokens. An exact hit on a name built only from these is
// not enough to block without corroborating data.
const COMMON_PERSON = new Set([
  "MOHAMMED", "MOHAMED", "MOHAMMAD", "MUHAMMAD", "MUHAMMED", "MOHAMAD", "MOHD", "MAHMOUD", "MAHMUD",
  "AHMED", "AHMAD", "AHMET", "ALI", "ALY", "HASSAN", "HASAN", "HUSSEIN", "HUSSAIN", "HUSAIN", "HOSEIN",
  "OMAR", "UMAR", "OTHMAN", "OSMAN", "IBRAHIM", "EBRAHIM", "YOUSSEF", "YOUSEF", "YOUSEF", "YUSUF",
  "KHALID", "KHALED", "ABDUL", "ABDEL", "ABD", "RAHMAN", "KARIM", "KAREEM", "SAID", "SAEED", "SALEH",
  "SALAH", "HAMZA", "BILAL", "TARIQ", "TARIK", "SAMI", "SAMIR", "ADEL", "ADIL", "NABIL", "JAMAL",
  "KAMAL", "RASHID", "RASHEED", "MUSTAFA", "MOSTAFA", "ISMAIL", "ABBAS", "ABDULLAH", "ABDALLAH",
  "FATIMA", "AISHA", "AYESHA", "MARYAM", "MARIAM", "ZAINAB", "KHADIJA", "NOUR", "NOOR", "NUR",
  "MARIA", "JOSE", "JUAN", "CARLOS", "LUIS", "JORGE", "PEDRO", "MIGUEL", "ANGEL", "MANUEL", "FRANCISCO",
  "ANTONIO", "JESUS", "RAFAEL", "RAMON", "DIEGO", "SERGIO", "FERNANDO", "RICARDO", "ROBERTO", "EDUARDO",
  "ALEJANDRO", "DANIEL", "DAVID", "PABLO", "OSCAR", "RAUL", "MARIO", "VICTOR", "HUGO", "ANA", "CARMEN",
  "ROSA", "LAURA", "PATRICIA", "ELENA", "ISABEL", "LUCIA", "SOFIA", "CLAUDIA", "ANDREA", "PAULA",
  "RODRIGUEZ", "GONZALEZ", "HERNANDEZ", "GARCIA", "MARTINEZ", "LOPEZ", "PEREZ", "SANCHEZ", "RAMIREZ",
  "TORRES", "FLORES", "RIVERA", "GOMEZ", "DIAZ", "CRUZ", "MORALES", "REYES", "ORTIZ", "GUTIERREZ",
  "CHAVEZ", "RAMOS", "RUIZ", "MENDOZA", "JIMENEZ", "CASTRO", "ROMERO", "ALVAREZ", "VASQUEZ", "MORENO",
  "HERRERA", "MEDINA", "AGUILAR", "CASTILLO", "VARGAS", "FERNANDEZ", "SILVA", "SANTOS", "ROJAS",
  "JOHN", "SMITH", "JAMES", "MICHAEL", "ROBERT", "WILLIAM", "MARY", "JONES", "BROWN", "DAVIS",
  "MILLER", "WILSON", "MOORE", "TAYLOR", "ANDERSON", "THOMAS", "JACKSON", "WHITE", "HARRIS", "MARTIN",
  "THOMPSON", "JOHNSON", "WILLIAMS", "LEE", "CHEN", "WANG", "LI", "ZHANG", "LIU", "KIM", "PARK",
  "SINGH", "KHAN", "IVAN", "IVANOV", "SERGEI", "SERGEY", "ALEXANDER", "VLADIMIR", "DMITRY", "DMITRI",
  "PETROV", "SMIRNOV", "NIKOLAI", "ANDREI", "ANDREY", "ALEXEI", "MIKHAIL"
]);

const PARTICLES = new Set(["DE", "DEL", "LA", "LAS", "EL", "LOS", "DA", "DO", "DI", "DU", "VAN", "VON", "Y", "E", "AL", "BIN", "IBN", "THE", "OF", "AND"]);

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
  return String(entry.name ?? "").includes(",");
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
  const add = (key, entry) => {
    if (!key) return;
    const bucket = index.get(key);
    if (bucket) bucket.push(entry);
    else index.set(key, [entry]);
  };
  const addCandidate = (entry, text, normalized, isAlias) => {
    if (!normalized) return;
    const toks = normalized.split(" ").filter(Boolean);
    const cand = {
      entry,
      text,
      normalized,
      tokens: toks,
      tokenSet: new Set(toks),
      isAlias,
      person: isPerson(entry)
    };
    const id = candidates.length;
    candidates.push(cand);
    const seen = new Set();
    for (const tok of toks) {
      if (tok.length < 2 || seen.has(tok)) continue;
      seen.add(tok);
      df.set(tok, (df.get(tok) ?? 0) + 1);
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
    add(entry.normalized, entry);
    addCandidate(entry, entry.name, entry.normalized, false);
    entry.normalizedAliases.forEach((alias, i) => {
      add(alias, entry);
      addCandidate(entry, entry.aliases[i] ?? alias, alias, true);
    });
  }
  index.meta = { candidates, tokenIndex, prefixIndex, df, size: candidates.length };
  return index;
}

function weightOf(token, meta) {
  const df = meta.df.get(token) ?? 0;
  return Math.log((meta.size + 1) / (df + 1)) + 0.5;
}

function isCommonPersonName(cand, meta) {
  if (!cand.person) return false;
  const toks = significant(cand.tokens);
  if (!toks.length || toks.length > 4) return false;
  const large = meta.size > 5000;
  return toks.every((t) => COMMON_PERSON.has(t) || (large && (meta.df.get(t) ?? 0) >= 60));
}

function displayName(cand) {
  return cand.isAlias ? cand.text : cand.entry.name;
}

// Compare query tokens with candidate tokens. Each token pair is exact, a
// one-letter spelling variant (long tokens only), or unmatched.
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
  // Prefer a non-alias primary record when both exist.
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

// Progressively drop trailing place words: "BANCO NACIONAL DE CUBA HAVANA CUBA"
// -> "BANCO NACIONAL DE CUBA HAVANA" -> "BANCO NACIONAL DE CUBA".
function trailingLocationVariants(tokens) {
  const variants = [];
  let end = tokens.length;
  while (end > 2 && LOCATIONS.has(tokens[end - 1])) {
    end -= 1;
    const kept = tokens.slice(0, end);
    if (significant(kept).length >= 2) variants.push(kept);
  }
  let start = 0;
  while (start < tokens.length - 2 && LOCATIONS.has(tokens[start])) start += 1;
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

// A renamed company often keeps its city in the new name ("Huizhou Youli Fushi").
// Only raise a distinctive-word match when another word in the query appears in
// the listed party's own address, so a shared rare word alone is not enough.
function addressCorroborates(qTokens, shared, entry) {
  const addresses = entry.addresses ?? [];
  if (!addresses.length) return false;
  const addressTokens = new Set();
  for (const address of addresses) for (const tok of cleanText(address).split(" ")) if (tok.length >= 3) addressTokens.add(tok);
  return qTokens.some((tok) => tok.length >= 3 && !shared.includes(tok) && !PARTICLES.has(tok) && addressTokens.has(tok));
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

  // 2. Same tokens in a different order, or with a legal suffix difference.
  const qKey = sortedKey(qTokens);
  // 3. Listed name plus leading/trailing location words.
  const strippedVariants = trailingLocationVariants(qTokens);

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
        cand: { entry, text: entry.normalized === strippedNorm ? entry.name : strippedNorm, normalized: strippedNorm, tokens: strippedTokens, isAlias: entry.normalized !== strippedNorm, person: isPerson(entry) },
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
    const distinctiveShared = exactPairs.filter((t) => t.length >= 4 && !GENERIC.has(t) && !LOCATIONS.has(t) && (meta.df.get(t) ?? 0) <= 3);
    let score = 0;
    let reason = "";
    if (qCov >= 0.85 && cCov >= 0.85 && significant(qTokens).length >= 2) {
      // Nearly all of both names line up, with a spelling variant.
      score = 0.8 + 0.1 * Math.min(qCov, cCov);
      reason = fuzzy ? "spelling" : "tokens";
    } else if (cCov >= 0.9 && significant(cand.tokens).length >= 2 && qCov >= 0.5 && containsContiguous(qTokens, cand.tokens)) {
      // The whole listed name appears inside a longer query.
      score = 0.75;
      reason = "contains-listed";
    } else if (qCov >= 0.9 && significant(qTokens).length >= 2 && cCov >= 0.5 && distinctiveShared.length >= 1) {
      // The whole query appears inside a longer listed name.
      score = 0.7;
      reason = "partial";
    } else if (distinctiveShared.length >= 1 && !cand.person && addressCorroborates(qTokens, distinctiveShared, cand.entry)) {
      // A rare, distinctive token is shared, as with a renamed company.
      score = 0.6 + 0.05 * distinctiveShared.length;
      reason = "distinctive-token";
    }
    if (!score) continue;
    // Common personal names never outrank a distinctive match, but they can still be reviewed.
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
