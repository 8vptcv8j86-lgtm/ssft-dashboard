function envGet(name) {
  if (typeof process !== "undefined" && process.env?.[name]) return process.env[name];
  try {
    return globalThis.Netlify?.env?.get?.(name) || "";
  } catch {
    return "";
  }
}

function emailConfigured() {
  return Boolean(envGet("RESEND_API_KEY") && envGet("WATCH_ALERT_EMAIL"));
}

async function sendWatchEmail({ subject, text }) {
  if (!emailConfigured()) {
    return { sent: false, reason: "Email is not configured. In-app alerts still work." };
  }
  const from = envGet("EMAIL_FROM") || "South Shore FinTech <beth.t@example.com>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + envGet("RESEND_API_KEY"),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [envGet("WATCH_ALERT_EMAIL")],
      subject,
      text,
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    return { sent: false, reason: "Resend returned " + response.status + ": " + detail.slice(0, 180) };
  }
  return { sent: true };
}

export { emailConfigured, sendWatchEmail };
