function scoreOcrText(text, confidence) {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  const letters = (clean.match(/[A-Za-z]/g) || []).length;
  const conf = Number(confidence);
  const lowConfidence = (Number.isFinite(conf) && conf > 0 && conf < 60) || letters < 40;
  return {
    text: String(text ?? "").trim(),
    confidence: Number.isFinite(conf) ? Math.round(conf) : null,
    letters,
    lowConfidence,
    message: lowConfidence
      ? "OCR confidence is low or the scan has too little readable text. Upload a clearer scan, a PNG/JPEG of each page, or paste the text."
      : "",
  };
}

async function preprocessImage(buffer) {
  // Keep the original bytes, and also try a high-contrast grayscale copy when the
  // runtime can decode the image. If decoding fails, OCR still runs on the original.
  try {
    const { createRequire } = await import("node:module");
    const require = createRequire(import.meta.url);
    // Optional native decoder. Netlify may not have it; OCR still works without it.
    const sharp = require("sharp");
    return await sharp(buffer).grayscale().normalize().sharpen().png().toBuffer();
  } catch {
    return buffer;
  }
}

export { preprocessImage, scoreOcrText };
