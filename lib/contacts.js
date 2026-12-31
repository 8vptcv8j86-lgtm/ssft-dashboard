import { cleanText } from "./normalize.js";

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

function phoneDigits(value) {
  return String(value ?? "").replace(/\D+/g, "");
}

function normalizeEmail(value) {
  return String(value ?? "").trim().toLowerCase();
}

function normalizeAddress(value) {
  return cleanText(value).replace(/\bNO\b/g, " ").replace(/\s+/g, " ").trim();
}

function dedupeEntries(entries) {
  const seen = new Set();
  const out = [];
  for (const entry of entries) {
    const key = entry.normalized || entry.name;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
  }
  return out;
}

function buildContactIndex(entries) {
  const emails = new Map();
  const phones = [];
  const addresses = [];
  const addEmail = (email, entry) => {
    const key = normalizeEmail(email);
    if (!key) return;
    const bucket = emails.get(key);
    if (bucket) bucket.push(entry);
    else emails.set(key, [entry]);
  };
  for (const entry of entries) {
    for (const email of entry.emails ?? []) addEmail(email, entry);
    for (const phone of entry.phones ?? []) {
      const digits = phoneDigits(phone);
      if (digits.length >= 7) phones.push({ digits, entry });
    }
    for (const address of entry.addresses ?? []) {
      const normalized = normalizeAddress(address);
      const toks = normalized.split(" ").filter(Boolean);
      // Only street-level addresses are useful; a bare city would match everyone there.
      if (toks.length >= 4 && /\d/.test(normalized)) addresses.push({ normalized, tokens: new Set(toks), entry, address });
    }
  }
  return { emails, phones, addresses };
}

function phonesMatch(a, b) {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  // Allow a missing country code, but only for substantial numbers.
  return short.length >= 9 && long.endsWith(short) && long.length - short.length <= 4;
}

function addressScore(queryTokens, listed) {
  let shared = 0;
  let digitsShared = false;
  for (const tok of queryTokens) {
    if (listed.tokens.has(tok)) {
      shared += 1;
      if (/\d/.test(tok)) digitsShared = true;
    }
  }
  const coverage = shared / Math.max(1, Math.min(queryTokens.size, listed.tokens.size));
  return { coverage, digitsShared, shared };
}

// Pull emails and phone-like numbers out of free text such as a party name field.
function extractContacts(text) {
  const value = String(text ?? "");
  const emails = [...new Set((value.match(EMAIL_RE) ?? []).map(normalizeEmail))];
  const phones = [];
  for (const m of value.matchAll(/\+?\d[\d\s().-]{6,}\d/g)) {
    const digits = phoneDigits(m[0]);
    if (digits.length >= 8 && digits.length <= 15) phones.push(digits);
  }
  return { emails, phones };
}

function matchEmails(email, contactIndex) {
  const hits = contactIndex.emails.get(normalizeEmail(email));
  return hits?.length ? dedupeEntries(hits) : [];
}

function matchEmail(email, contactIndex) {
  return matchEmails(email, contactIndex)[0] ?? null;
}

function matchPhones(phone, contactIndex) {
  const digits = phoneDigits(phone);
  if (digits.length < 7) return [];
  const matches = contactIndex.phones
    .filter((item) => phonesMatch(digits, item.digits))
    .map((item) => item.entry);
  return dedupeEntries(matches);
}

function matchPhone(phone, contactIndex) {
  return matchPhones(phone, contactIndex)[0] ?? null;
}

function matchAddress(address, contactIndex) {
  const normalized = normalizeAddress(address);
  const toks = new Set(normalized.split(" ").filter(Boolean));
  if (toks.size < 4 || !/\d/.test(normalized)) return null;
  const exactHits = [];
  let best = null;
  for (const listed of contactIndex.addresses) {
    if (listed.normalized === normalized) {
      exactHits.push(listed);
      continue;
    }
    const { coverage, digitsShared, shared } = addressScore(toks, listed);
    if (digitsShared && shared >= 4 && coverage >= 0.75 && (!best || coverage > best.coverage)) {
      best = { entry: listed.entry, entries: [listed.entry], address: listed.address, exact: false, coverage };
    }
  }
  if (exactHits.length) {
    const entries = dedupeEntries(exactHits.map((h) => h.entry));
    return { entry: entries[0], entries, address: exactHits[0].address, exact: true };
  }
  return best;
}

export {
  buildContactIndex,
  extractContacts,
  matchAddress,
  matchEmail,
  matchEmails,
  matchPhone,
  matchPhones,
  normalizeAddress,
  phoneDigits
};
