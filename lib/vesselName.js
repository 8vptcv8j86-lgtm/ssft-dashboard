const FORM_LABEL = /^(voy\.?\s*no\.?(\s+flag)?|flag|destination intermodal|vessel terminal|port of (loading|discharge|unloading)|place of receipt|carrier\s*\/\s*vessel.*|essel|vessel|shipper|consignee|notify party|gross weight|measurement)$/i;

// Form labels and column headings that OCR or text parsing can drop into the vessel field.
const LABEL_ONLY = /^(vessel\s*name|name\s*of\s*(the\s*)?vessel|voyage|voy|carrier|imo|imo\s*(no|number)\.?|vessel\s*\/?\s*voy(age)?\.?\s*(no\.?)?|vessel\s*(and|&)\s*voyage(\s*(no|number)\.?)?|ocean\s*vessel|exporting\s*carrier|pre[-\s]*carriage(\s*by)?|place\s*of\s*(receipt|delivery)|forwarding\s*agent|export\s*references?|booking(\s*(no|number)\.?)?|b\/?l(\s*(no|number)\.?)?|bill\s*of\s*lading(\s*(no|number)\.?)?|flag\s*of\s*vessel|vessel\s*flag|port\s*of.*|laden\s*on\s*board.*|freight.*|marks\s*(and|&)\s*(nos|numbers)\.?|description\s*of\s*(goods|packages).*|no\.?\s*of\s*(pkgs|packages).*|point\s*(and\s*country\s*)?of\s*origin.*|not\s*stated.*|unknown|n\/a)$/i;
const LABEL_PHRASE = /\b(voy\.?\s*no|voyage\s*(no|number)|vessel\s*name|name\s*of\s*(the\s*)?vessel|exporting\s*carrier|pre[-\s]*carriage|place\s*of\s*(receipt|delivery)|port\s*of\s*(loading|discharge|unloading)|export\s*references?|forwarding\s*agent|b\/?l\s*(no|number)|booking\s*(no|number)|laden\s*on\s*board|notify\s*party|gross\s*weight)\b/i;

function isReadableVesselName(value) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return false;
  if (FORM_LABEL.test(text)) return false;
  if (LABEL_ONLY.test(text)) return false;
  if (LABEL_PHRASE.test(text)) return false;
  if (/^(voy|voyage)\b/i.test(text) && /\b(no|number|flag)\b/i.test(text)) return false;
  if (/voy\.?\s*no/i.test(text) && /flag/i.test(text)) return false;
  if (/destination intermodal|vessel terminal/i.test(text)) return false;
  if (!/[A-Za-z]{2,}/.test(text)) return false;
  return true;
}

function unreadVesselReason() {
  return "Vessel name couldn't be read";
}

export { isReadableVesselName, unreadVesselReason };
