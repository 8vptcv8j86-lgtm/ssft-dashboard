function getIp(req) {
  const h = req.headers || {};
  const forwarded = h["x-nf-client-connection-ip"] || h["x-forwarded-for"] || h["x-real-ip"];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return raw ? String(raw).split(",")[0].trim() : "unknown";
}

function parseBody(body) {
  if (!body) return {};
  if (typeof body === "string") {
    try {
      return JSON.parse(body);
    } catch {
      return { text: body };
    }
  }
  return body;
}

export { getIp, parseBody };
