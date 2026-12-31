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

function matchEmail(email, contactIndex) {
  const hits = contactIndex.emails.get(normalizeEmail(email));
  return hits?.length ? hits[0] : null;
}

function matchPhone(phone, contactIndex) {
  const digits = phoneDigits(phone);
  if (digits.length < 7) return null;
  const hit = contactIndex.phones.find((item) => phonesMatch(digits, item.digits));
  return hit ? hit.entry : null;
}

function matchAddress(address, contactIndex) {
  const normalized = normalizeAddress(address);
  const toks = new Set(normalized.split(" ").filter(Boolean));
  if (toks.size < 4 || !/\d/.test(normalized)) return null;
  let best = null;
  for (const listed of contactIndex.addresses) {
    if (listed.normalized === normalized) return { entry: listed.entry, address: listed.address, exact: true };
    const { coverage, digitsShared, shared } = addressScore(toks, listed);
    if (digitsShared && shared >= 4 && coverage >= 0.75 && (!best || coverage > best.coverage)) {
      best = { entry: listed.entry, address: listed.address, exact: false, coverage };
    }
  }
  return best;
}

export {
  buildContactIndex,
  extractContacts,
  matchAddress,
  matchEmail,
  matchPhone,
  normalizeAddress,
  phoneDigits
};
