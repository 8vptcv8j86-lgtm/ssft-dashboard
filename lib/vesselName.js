const FORM_LABEL = /^(voy\.?\s*no\.?(\s+flag)?|flag|destination intermodal|vessel terminal|port of (loading|discharge|unloading)|place of receipt|carrier\s*\/\s*vessel.*|essel|vessel|shipper|consignee|notify party|gross weight|measurement)$/i;

function isReadableVesselName(value) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return false;
  if (FORM_LABEL.test(text)) return false;
  if (/voy\.?\s*no/i.test(text) && /flag/i.test(text)) return false;
  if (/destination intermodal|vessel terminal/i.test(text)) return false;
  if (!/[A-Za-z]{2,}/.test(text)) return false;
  return true;
}

function unreadVesselReason() {
  return "Vessel name couldn't be read";
}

export { isReadableVesselName, unreadVesselReason };
