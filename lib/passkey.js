import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { accessAllowed, configuredCode, headerValue, safeEqual } from "./access.js";
import { getJson, setJson } from "./store.js";

const CREDENTIALS_KEY = "auth/passkeys";
const WINDOW_KEY = "auth/enroll-window";
const CHALLENGE_KEY = "auth/challenge";
const WINDOW_MS = 30 * 60 * 1000;
const CHALLENGE_MS = 5 * 60 * 1000;
const RP_NAME = "South Shore FinTech";

function requestHost(req) {
  const headers = req?.headers || {};
  const raw = headerValue(headers, "x-forwarded-host") || headerValue(headers, "host") || "ssft-dashboard.netlify.app";
  return String(raw).split(",")[0].trim().split(":")[0];
}

function requestOrigin(req) {
  const headers = req?.headers || {};
  const host = headerValue(headers, "x-forwarded-host") || headerValue(headers, "host") || "ssft-dashboard.netlify.app";
  const proto = headerValue(headers, "x-forwarded-proto") || (String(host).includes("localhost") || String(host).startsWith("127.") ? "http" : "https");
  return proto.split(",")[0].trim() + "://" + String(host).split(",")[0].trim();
}

function encodeKey(bytes) {
  return Buffer.from(bytes).toString("base64url");
}

function decodeKey(value) {
  return new Uint8Array(Buffer.from(String(value), "base64url"));
}

async function loadCredentials() {
  const rows = await getJson(CREDENTIALS_KEY);
  return Array.isArray(rows) ? rows : [];
}

async function saveCredentials(rows) {
  await setJson(CREDENTIALS_KEY, rows);
  return rows;
}

function publicCredential(row) {
  return {
    id: row.id,
    publicKey: decodeKey(row.publicKey),
    counter: Number(row.counter || 0),
    transports: row.transports || [],
  };
}

async function enrollWindowOpen(now = Date.now()) {
  const window = await getJson(WINDOW_KEY);
  return Boolean(window?.expiresAt && Date.parse(window.expiresAt) > now);
}

async function openEnrollWindow(now = Date.now()) {
  const row = { openedAt: new Date(now).toISOString(), expiresAt: new Date(now + WINDOW_MS).toISOString() };
  await setJson(WINDOW_KEY, row);
  return row;
}

async function closeEnrollWindow() {
  await setJson(WINDOW_KEY, { expiresAt: new Date(0).toISOString() });
}

function presentedEnrollCode(req) {
  const body = req?.body && typeof req.body === "object" ? req.body : {};
  return String(body.code ?? body.accessCode ?? headerValue(req?.headers || {}, "x-ssft-access-code") ?? "");
}

function enrollCodeAccepted(req) {
  const expected = configuredCode();
  if (!expected) return false;
  if (accessAllowed(req)) return true;
  const presented = presentedEnrollCode(req);
  return Boolean(presented) && safeEqual(presented, expected);
}

async function enrollmentAllowed(req) {
  if (accessAllowed(req)) return true;
  const credentials = await loadCredentials();
  return credentials.length === 0 && (await enrollWindowOpen());
}

async function saveChallenge(kind, challenge) {
  await setJson(CHALLENGE_KEY, {
    kind,
    challenge,
    expiresAt: new Date(Date.now() + CHALLENGE_MS).toISOString(),
  });
}

async function takeChallenge(kind) {
  const row = await getJson(CHALLENGE_KEY);
  await setJson(CHALLENGE_KEY, null);
  if (!row || row.kind !== kind || !row.challenge) return "";
  if (Date.parse(row.expiresAt) <= Date.now()) return "";
  return row.challenge;
}

async function registrationOptions(req) {
  const rpID = requestHost(req);
  const existing = await loadCredentials();
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID,
    userName: "owner",
    userDisplayName: "South Shore FinTech owner",
    attestationType: "none",
    excludeCredentials: existing.map((row) => ({ id: row.id, transports: row.transports })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "required",
      authenticatorAttachment: "platform",
    },
  });
  await saveChallenge("register", options.challenge);
  return options;
}

async function verifyRegistration(req, response) {
  const expectedChallenge = await takeChallenge("register");
  if (!expectedChallenge) throw new Error("Passkey registration expired. Start again.");
  const verification = await verifyRegistrationResponse({
    response,
    expectedChallenge,
    expectedOrigin: requestOrigin(req),
    expectedRPID: requestHost(req),
    requireUserVerification: true,
  });
  if (!verification.verified || !verification.registrationInfo) {
    throw new Error("Passkey registration could not be verified.");
  }
  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  const rows = await loadCredentials();
  if (rows.some((row) => row.id === credential.id)) return rows;
  rows.push({
    id: credential.id,
    publicKey: encodeKey(credential.publicKey),
    counter: credential.counter,
    transports: response?.response?.transports || credential.transports || [],
    deviceType: credentialDeviceType,
    backedUp: credentialBackedUp,
    createdAt: new Date().toISOString(),
  });
  await saveCredentials(rows);
  await closeEnrollWindow();
  return rows;
}

async function authenticationOptions(req) {
  const credentials = await loadCredentials();
  if (!credentials.length) {
    const error = new Error("No passkey is registered yet.");
    error.statusCode = 400;
    throw error;
  }
  const options = await generateAuthenticationOptions({
    rpID: requestHost(req),
    allowCredentials: credentials.map((row) => ({ id: row.id, transports: row.transports })),
    userVerification: "required",
  });
  await saveChallenge("login", options.challenge);
  return options;
}

async function verifyAuthentication(req, response) {
  const expectedChallenge = await takeChallenge("login");
  if (!expectedChallenge) throw new Error("Passkey sign-in expired. Start again.");
  const credentials = await loadCredentials();
  const stored = credentials.find((row) => row.id === response?.id);
  if (!stored) throw new Error("Unknown passkey.");
  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge,
    expectedOrigin: requestOrigin(req),
    expectedRPID: requestHost(req),
    credential: publicCredential(stored),
    requireUserVerification: true,
  });
  if (!verification.verified) throw new Error("Passkey sign-in could not be verified.");
  stored.counter = verification.authenticationInfo.newCounter;
  await saveCredentials(credentials);
  return stored;
}

export {
  authenticationOptions,
  closeEnrollWindow,
  enrollCodeAccepted,
  enrollWindowOpen,
  enrollmentAllowed,
  loadCredentials,
  openEnrollWindow,
  registrationOptions,
  requestHost,
  requestOrigin,
  saveCredentials,
  verifyAuthentication,
  verifyRegistration,
};
