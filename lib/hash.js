import { createHash } from "node:crypto";

function canonical(value) {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((item) => canonical(item === undefined ? null : item)).join(",") + "]";
  const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
  return "{" + keys.map((key) => JSON.stringify(key) + ":" + canonical(value[key])).join(",") + "}";
}

function sha256(value) {
  const text = typeof value === "string" ? value : canonical(value);
  return createHash("sha256").update(text).digest("hex");
}

function newId(prefix = "id") {
  return prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
}

export { canonical, newId, sha256 };
