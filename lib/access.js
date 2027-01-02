import { createHash, timingSafeEqual } from "node:crypto";
import { checkRateLimit } from "./guardrails.js";
import { getIp } from "./http.js";

const COOKIE = "ssft_access";
const HEADER = "x-ssft-access-code";
const NINETY_DAYS = 90 * 24 * 60 * 60;

function configuredCode() {
  return String(process.env.SSFT_ACCESS_CODE || "");
}

function safeEqual(left, right) {
  const a = createHash("sha256").update(String(left ?? "")).digest();
  const b = createHash("sha256").update(String(right ?? "")).digest();
  return timingSafeEqual(a, b);
}

function headerValue(headers, name) {
  if (!headers) return "";
  const direct = headers[name] ?? headers[name.toLowerCase()] ?? headers[name.toUpperCase()];
  if (Array.isArray(direct)) return String(direct[0] ?? "");
  if (direct) return String(direct);
  const found = Object.entries(headers).find(([key]) => key.toLowerCase() === name.toLowerCase());
  if (!found) return "";
  return Array.isArray(found[1]) ? String(found[1][0] ?? "") : String(found[1] ?? "");
}

function readCookie(headers, name) {
  const raw = headerValue(headers, "cookie");
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 0) continue;
    if (trimmed.slice(0, eq) === name) {
      try {
        return decodeURIComponent(trimmed.slice(eq + 1));
      } catch {
        return trimmed.slice(eq + 1);
      }
    }
  }
  return "";
}

function presentedCode(req) {
  const headers = req?.headers || {};
  return headerValue(headers, HEADER) || readCookie(headers, COOKIE);
}

function accessAllowed(req) {
  const expected = configuredCode();
  if (!expected) return false;
  const presented = presentedCode(req);
  if (!presented) return false;
  return safeEqual(presented, expected);
}

function deny(res) {
  res.status(401).json({ error: "Access code required." });
}

function cookieHeader(value, maxAge = NINETY_DAYS) {
  return COOKIE + "=" + encodeURIComponent(value) + "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=" + maxAge;
}

function clearCookieHeader() {
  return COOKIE + "=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";
}

function loginRateLimit(req) {
  return checkRateLimit(getIp(req), "login", { limit: 10, windowMs: 15 * 60 * 1000 });
}

function requireAccess(req, res) {
  if (accessAllowed(req)) return true;
  deny(res);
  return false;
}

export {
  COOKIE,
  HEADER,
  NINETY_DAYS,
  accessAllowed,
  clearCookieHeader,
  configuredCode,
  cookieHeader,
  deny,
  headerValue,
  loginRateLimit,
  presentedCode,
  requireAccess,
  safeEqual,
};
