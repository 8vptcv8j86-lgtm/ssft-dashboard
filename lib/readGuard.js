const SCREENED_FIELDS = ["vesselName", "imo", "shipper", "consignee", "notifyParty", "originPort", "destinationPort"];

function compact(value) {
  return String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function fieldSupported(value, sourceText) {
  const needle = compact(value);
  if (needle.length < 2) return false;
  return compact(sourceText).includes(needle);
}

function quoteSupported(quote, sourceText) {
  const needle = compact(quote);
  if (needle.length < 2) return false;
  return compact(sourceText).includes(needle);
}

function readQuotedField(entry, sourceText) {
  if (entry == null) return "";
  if (typeof entry === "string") return fieldSupported(entry, sourceText) ? entry.trim() : "";
  const value = String(entry.value ?? "").trim();
  const quote = String(entry.quote ?? "").trim();
  const confidence = Number(entry.confidence);
  if (!value || !quote) return "";
  if (!Number.isFinite(confidence) || confidence < 0.6) return "";
  if (!quoteSupported(quote, sourceText)) return "";
  if (!fieldSupported(value, quote) && !fieldSupported(value, sourceText)) return "";
  return value;
}

function dropUnsupportedFields(fields, sourceText) {
  const kept = { ...(fields || {}) };
  const dropped = [];
  for (const key of SCREENED_FIELDS) {
    const value = String(kept[key] ?? "").trim();
    if (!value) continue;
    if (!fieldSupported(value, sourceText)) {
      kept[key] = "";
      dropped.push(key);
    }
  }
  return { fields: kept, dropped };
}

async function imageReadability(buffer) {
  try {
    const { createCanvas, loadImage } = await import("@napi-rs/canvas");
    const image = await loadImage(Buffer.from(buffer));
    const width = Math.max(1, image.width);
    const height = Math.max(1, image.height);
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    let sum = 0;
    let dark = 0;
    let count = 0;
    for (let i = 0; i < pixels.length; i += 16) {
      const luminance = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
      sum += luminance;
      if (luminance < 12) dark += 1;
      count += 1;
    }
    const mean = count ? sum / count : 0;
    const darkShare = count ? dark / count : 1;
    const unreadable = mean < 22 || darkShare > 0.97;
    return { unreadable, mean, darkShare };
  } catch {
    return { unreadable: false, mean: null, darkShare: null };
  }
}

export {
  SCREENED_FIELDS,
  dropUnsupportedFields,
  fieldSupported,
  imageReadability,
  readQuotedField,
};
