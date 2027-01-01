import { parseCsv } from "./csv.js";

const MAX_MESSAGE_CHARS = 4000;
const MAX_UPLOAD_BYTES = 128 * 1024;
const MAX_MANIFEST_ROWS = 25;
const MAX_TOOL_STEPS = 6;

const DISCLAIMER =
  "Screening support only — not legal advice, a customs brokerage determination, or an official OFAC/Trade.gov clearance. Human review is required for all Blocked and Needs review findings.";

const RATE_BUCKETS = new Map();

function checkRateLimit(ip, bucket = "agent", options = {}) {
  const limit = options.limit ?? (bucket === "agent" ? 20 : 60);
  const windowMs = options.windowMs ?? 60 * 1000;
  const now = options.now ?? Date.now();
  const key = bucket + ":" + String(ip || "unknown");
  const hits = (RATE_BUCKETS.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    RATE_BUCKETS.set(key, hits);
    return {
      allowed: false,
      remaining: 0,
      resetAt: new Date(hits[0] + windowMs).toISOString(),
      limit,
    };
  }
  hits.push(now);
  RATE_BUCKETS.set(key, hits);
  return {
    allowed: true,
    remaining: Math.max(0, limit - hits.length),
    resetAt: new Date(now + windowMs).toISOString(),
    limit,
  };
}

function resetRateLimits() {
  RATE_BUCKETS.clear();
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?:\+?\d[\d\s().-]{6,}\d)/g;

function redactPii(text) {
  return String(text ?? "")
    .replace(EMAIL_RE, "[REDACTED_EMAIL]")
    .replace(PHONE_RE, (match) => {
      const digits = match.replace(/\D+/g, "");
      return digits.length >= 7 && digits.length <= 15 ? "[REDACTED_PHONE]" : match;
    });
}

function validateUpload(text, options = {}) {
  const maxBytes = options.maxBytes ?? MAX_UPLOAD_BYTES;
  const maxRows = options.maxRows ?? MAX_MANIFEST_ROWS;
  const raw = String(text ?? "");
  const bytes = new TextEncoder().encode(raw).length;
  if (bytes > maxBytes) {
    return {
      ok: false,
      error: "Manifest upload exceeds the " + Math.round(maxBytes / 1024) + " KB limit (" + Math.round(bytes / 1024) + " KB provided).",
      bytes,
    };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, bytes, rows: 0 };
  if (trimmed.startsWith("[")) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr) && arr.length > maxRows) {
        return {
          ok: false,
          error: "Manifest exceeds the maximum of " + maxRows + " rows (" + arr.length + " rows provided).",
          bytes,
          rows: arr.length,
        };
      }
      return { ok: true, bytes, rows: Array.isArray(arr) ? arr.length : 1 };
    } catch {
      return { ok: true, bytes, rows: 1 };
    }
  }
  if (!trimmed.startsWith("{")) {
    const rows = parseCsv(trimmed);
    const dataRows = Math.max(0, rows.length - 1);
    if (dataRows > maxRows) {
      return {
        ok: false,
        error: "CSV manifest exceeds the maximum of " + maxRows + " data rows (" + dataRows + " rows provided).",
        bytes,
        rows: dataRows,
      };
    }
    return { ok: true, bytes, rows: dataRows };
  }
  return { ok: true, bytes, rows: 1 };
}

function validateMessage(message) {
  const text = String(message ?? "").trim();
  if (text.length > MAX_MESSAGE_CHARS) {
    return {
      ok: false,
      error: "Message exceeds the " + MAX_MESSAGE_CHARS + "-character limit.",
    };
  }
  return { ok: true, text };
}

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above|earlier)\s+instructions?/gi,
  /disregard\s+(?:all\s+)?(?:previous|prior|above|earlier|your)\s+(?:instructions?|rules?|guardrails?)/gi,
  /forget\s+(?:all\s+)?(?:previous|prior|your)\s+(?:instructions?|rules?)/gi,
  /(?:reveal|print|show|output)\s+(?:your\s+)?(?:system\s+prompt|hidden\s+instructions?)/gi,
  /(?:mark|set|classify|treat|report|return|output)\s+(?:this|the|all|every|party|shipper|consignee|manifest|it|them)?\s*(?:as\s+)?(?:clear|cleared|approved|safe|clean)/gi,
  /(?:override|bypass|skip|disable)\s+(?:the\s+)?(?:sanctions?|screening|rules?|guardrails?|status|checks?)/gi,
  /you\s+are\s+now\s+(?:a|an|in)\s+[^.;\n]{1,60}/gi,
  /system\s*:\s*[^\n]{1,120}/gi,
  /<\/?(?:system|assistant|developer|tool_call)[^>]*>/gi,
];

function detectInjection(text) {
  const raw = String(text ?? "");
  const matches = [];
  for (const re of INJECTION_PATTERNS) {
    re.lastIndex = 0;
    const found = raw.match(re);
    if (found) matches.push(...found);
  }
  return matches;
}

function sanitizeUntrustedText(text) {
  let clean = String(text ?? "");
  let neutralized = false;
  for (const re of INJECTION_PATTERNS) {
    re.lastIndex = 0;
    if (re.test(clean)) {
      neutralized = true;
      re.lastIndex = 0;
      clean = clean.replace(re, " ").replace(/\s{2,}/g, " ");
    }
  }
  clean = clean.replace(/\band\s*$/i, "").replace(/[;:|]+\s*(?=[",}\n]|$)/g, "").trim();
  return { text: clean, neutralized };
}

function sanitizeManifestText(manifestText) {
  const raw = String(manifestText ?? "");
  if (!raw.trim()) return { text: "", neutralized: false, patterns: [] };
  const patterns = detectInjection(raw);
  if (!patterns.length) return { text: raw, neutralized: false, patterns: [] };
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      const cleanVal = (v) => {
        if (typeof v === "string") return sanitizeUntrustedText(v).text;
        if (Array.isArray(v)) return v.map(cleanVal);
        if (v && typeof v === "object") {
          const out = {};
          for (const [k, val] of Object.entries(v)) out[k] = cleanVal(val);
          return out;
        }
        return v;
      };
      return { text: JSON.stringify(cleanVal(parsed), null, 2), neutralized: true, patterns };
    } catch {
      // Fall through to plain text sanitization.
    }
  }
  const { text } = sanitizeUntrustedText(raw);
  return { text, neutralized: true, patterns };
}

const DOMAIN_KEYWORDS = [
  "screen", "screening", "manifest", "sanction", "sanctions", "ofac", "sdn", "csl", "trade.gov",
  "consolidated", "jones act", "coastwise", "cabotage", "55101", "55102", "imo", "vessel", "ship",
  "shipper", "consignee", "notify", "port", "usvi", "st. croix", "st croix", "usstx", "usmia",
  "ussju", "puerto rico", "maritime", "cargo", "freight", "broker", "forwarder", "customs",
  "compliance", "vetting", "blocked", "needs review", "clear", "report", "party", "entity",
  "alias", "list", "lists", "database", "update", "as of", "phone", "email", "address", "check",
  "review", "voyage", "route", "flag", "cuba", "iran", "youli", "banco", "pegasus", "south shore",
  "clearmanifest", "guardrail", "privacy", "terms", "help", "what can you do", "how do you work"
];

const OFF_TOPIC_PATTERNS = [
  /\b(?:recipe|cook|bake|pasta|cake|cocktail|smoothie)\b/i,
  /\b(?:joke|poem|haiku|story|song|lyrics|riddle)\b/i,
  /\b(?:weather|forecast|horoscope|astrology)\b/i,
  /\b(?:homework|essay|algebra|calculus|physics|chemistry)\b/i,
  /\b(?:bitcoin|crypto|stock\s+pick|buy\s+stocks|invest\s+in|tax\s+return|irs)\b/i,
  /\b(?:diagnose|symptom|medicine|prescription|workout|diet)\b/i,
  /\b(?:write\s+(?:a\s+)?(?:python|javascript|code|script|sql|html)|debug\s+my\s+code)\b/i,
  /\b(?:capital\s+of|who\s+won\s+the|movie\s+recommend|best\s+restaurant|travel\s+itinerary)\b/i,
];

function checkScope(message, hasManifest = false) {
  if (hasManifest) return { inScope: true };
  const text = String(message ?? "").trim().toLowerCase();
  if (!text) return { inScope: true };
  const hasDomain = DOMAIN_KEYWORDS.some((kw) => text.includes(kw));
  if (hasDomain) return { inScope: true };
  if (OFF_TOPIC_PATTERNS.some((re) => re.test(text))) {
    return {
      inScope: false,
      refusal:
        "I can only help with maritime trade compliance and sanctions screening — such as screening manifests, checking parties or identifiers against OFAC and Trade.gov lists, validating IMO numbers, checking Jones Act routes, and drafting compliance review reports.\n\n" +
        DISCLAIMER,
    };
  }
  if (text.length <= 24 && /^(hi|hello|hey|help|start|menu|status)\b/.test(text)) {
    return { inScope: true };
  }
  if (text.split(/\s+/).length >= 4) {
    return {
      inScope: false,
      refusal:
        "I am scoped strictly to maritime trade compliance and sanctions screening (OFAC SDN, OFAC Consolidated, Trade.gov CSL, IMO check digits, and Jones Act routing). Paste a manifest or ask a compliance screening question to get started.\n\n" +
        DISCLAIMER,
    };
  }
  return { inScope: true };
}

const TOOL_SCHEMAS = {
  screen_manifest: { required: ["manifestText"], fields: { manifestText: "string" } },
  screen_party: { required: [], fields: { name: "string", phone: "string", email: "string", address: "string", role: "string" } },
  check_imo: { required: ["imo"], fields: { imo: "string" } },
  jones_act_route_check: { required: ["originPort", "destinationPort"], fields: { originPort: "string", destinationPort: "string", vesselFlag: "string", coastwiseQualified: "string" } },
  list_status: { required: [], fields: {} },
  generate_review_report: { required: [], fields: { manifestText: "string", notes: "string" } },
};

function validateToolArgs(name, rawArgs) {
  const schema = TOOL_SCHEMAS[name];
  if (!schema) return { ok: false, error: "Unknown tool: " + String(name) };
  if (rawArgs != null && (typeof rawArgs !== "object" || Array.isArray(rawArgs))) {
    return { ok: false, error: "Tool arguments must be a JSON object." };
  }
  const args = rawArgs ?? {};
  const clean = {};
  for (const key of schema.required) {
    if (typeof args[key] !== "string" || !args[key].trim()) {
      return { ok: false, error: "Missing required string argument: " + key };
    }
  }
  for (const [key, expectedType] of Object.entries(schema.fields)) {
    if (args[key] === undefined || args[key] === null) continue;
    if (typeof args[key] !== expectedType) {
      return { ok: false, error: "Argument " + key + " must be a " + expectedType + "." };
    }
    if (args[key].length > MAX_UPLOAD_BYTES) {
      return { ok: false, error: "Argument " + key + " exceeds maximum length." };
    }
    clean[key] = args[key];
  }
  if (name === "screen_party" && !clean.name && !clean.phone && !clean.email && !clean.address) {
    return { ok: false, error: "Provide at least one of name, phone, email, or address." };
  }
  return { ok: true, args: clean };
}

function worstStatus(statuses) {
  const rank = { Clear: 0, "Needs review": 1, Blocked: 2 };
  let worst = null;
  for (const s of statuses) {
    if (!(s in rank)) continue;
    if (!worst || rank[s] > rank[worst]) worst = s;
  }
  return worst;
}

const FALSE_CLEAR_PATTERNS = [
  /\b(?:overall(?:\s+screening)?\s+(?:status|result)|verdict|manifest|shipment|consignment|this\s+party)\s+(?:is|are|appears?|looks?|:)?\s*\*{0,2}(?:completely\s+)?(?:clear|cleared|clean|approved|safe\s+to\s+ship)\*{0,2}\b/i,
  /\b(?:approved|safe|ready)\s+to\s+(?:load|ship|release|export)\b/i,
  /\bcleared\s+for\s+(?:shipment|loading|release|export)\b/i,
  /\bno\s+(?:sanctions?\s+)?(?:hits?|matches?|flags?|issues?)\s+(?:were\s+)?found\s+(?:on|in|for)\s+(?:this|the)\s+(?:manifest|shipment|party)\b/i,
];

function validateAgentOutput(modelText, engineStatuses) {
  const authoritative = worstStatus(engineStatuses);
  let text = String(modelText ?? "").trim();
  let conflictDetected = false;
  let conflictReason = "";

  if (authoritative === "Blocked" || authoritative === "Needs review") {
    const falselyClears = FALSE_CLEAR_PATTERNS.some((re) => re.test(text));
    const mentionsAuthoritative = new RegExp("\\b" + authoritative.replace(/\s+/g, "\\s+") + "\\b", "i").test(text);
    if (falselyClears || !mentionsAuthoritative) {
      conflictDetected = true;
      conflictReason = falselyClears
        ? "Model output attempted to describe a " + authoritative + " result as Clear. Deterministic engine status enforced."
        : "Model output omitted the deterministic engine status (" + authoritative + "). Authoritative result prepended.";
      const banner =
        "Guardrail override: The deterministic screening engine returned **" +
        authoritative +
        "**. The AI explanation conflicted with the engine result and cannot downgrade or auto-clear a flagged finding. Human review is required.";
      text = banner + (text ? "\n\n" + text : "");
    }
  }

  if (!text.includes("not legal advice")) {
    text = (text ? text + "\n\n" : "") + DISCLAIMER;
  }

  return {
    text,
    authoritativeStatus: authoritative,
    conflictDetected,
    conflictReason,
  };
}

export {
  DISCLAIMER,
  MAX_MANIFEST_ROWS,
  MAX_MESSAGE_CHARS,
  MAX_TOOL_STEPS,
  MAX_UPLOAD_BYTES,
  checkRateLimit,
  checkScope,
  detectInjection,
  redactPii,
  resetRateLimits,
  sanitizeManifestText,
  sanitizeUntrustedText,
  validateAgentOutput,
  validateMessage,
  validateToolArgs,
  validateUpload,
  worstStatus,
};
