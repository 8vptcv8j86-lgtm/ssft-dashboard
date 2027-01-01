import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const MEMORY = new Map();
const FILE_PATH = path.join(process.cwd(), ".data", "ssft-store.json");

function storeMode() {
  if (process.env.SSFT_STORE === "memory") return "memory";
  if (process.env.NETLIFY === "true" || process.env.NETLIFY_LOCAL === "true" || process.env.NETLIFY_BLOBS_CONTEXT) {
    return "blobs";
  }
  return "file";
}

async function blobStore() {
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name: "ssft-dashboard", consistency: "strong" });
}

async function readFileStore() {
  try {
    const raw = await readFile(FILE_PATH, "utf8");
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function writeFileStore(data) {
  await mkdir(path.dirname(FILE_PATH), { recursive: true });
  await writeFile(FILE_PATH, JSON.stringify(data, null, 2));
}

async function getJson(key) {
  const mode = storeMode();
  if (mode === "memory") return MEMORY.has(key) ? MEMORY.get(key) : null;
  if (mode === "blobs") {
    try {
      const store = await blobStore();
      const value = await store.get(key, { type: "json" });
      return value ?? null;
    } catch (error) {
      console.warn("Blob read fallback:", error instanceof Error ? error.message : String(error));
    }
  }
  const data = await readFileStore();
  return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
}

async function setJson(key, value) {
  const mode = storeMode();
  if (mode === "memory") {
    MEMORY.set(key, value);
    return value;
  }
  if (mode === "blobs") {
    try {
      const store = await blobStore();
      await store.setJSON(key, value);
      return value;
    } catch (error) {
      console.warn("Blob write fallback:", error instanceof Error ? error.message : String(error));
    }
  }
  const data = await readFileStore();
  data[key] = value;
  await writeFileStore(data);
  return value;
}

async function deleteKey(key) {
  const mode = storeMode();
  if (mode === "memory") {
    MEMORY.delete(key);
    return;
  }
  if (mode === "blobs") {
    try {
      const store = await blobStore();
      await store.delete(key);
      return;
    } catch (error) {
      console.warn("Blob delete fallback:", error instanceof Error ? error.message : String(error));
    }
  }
  const data = await readFileStore();
  delete data[key];
  await writeFileStore(data);
}

async function listKeys(prefix = "") {
  const mode = storeMode();
  if (mode === "memory") return [...MEMORY.keys()].filter((key) => key.startsWith(prefix)).sort();
  if (mode === "blobs") {
    try {
      const store = await blobStore();
      const listed = await store.list({ prefix });
      return (listed.blobs ?? []).map((blob) => blob.key).sort();
    } catch (error) {
      console.warn("Blob list fallback:", error instanceof Error ? error.message : String(error));
    }
  }
  const data = await readFileStore();
  return Object.keys(data).filter((key) => key.startsWith(prefix)).sort();
}

async function getIndex(name) {
  const value = await getJson("index/" + name);
  return Array.isArray(value) ? value : [];
}

async function setIndex(name, ids) {
  const unique = [...new Set(ids)];
  await setJson("index/" + name, unique);
  return unique;
}

async function addToIndex(name, id) {
  const ids = await getIndex(name);
  if (!ids.includes(id)) ids.unshift(id);
  return setIndex(name, ids);
}

function resetMemoryStore() {
  MEMORY.clear();
}

export { addToIndex, deleteKey, getIndex, getJson, listKeys, resetMemoryStore, setIndex, setJson };
