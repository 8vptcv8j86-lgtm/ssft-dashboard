import { parseCsv } from "./csv.js";
const FIELD_ALIASES = {
  vesselName: ["vesselname", "vessel", "vessel_name", "ship"],
  imo: ["imo", "imonumber", "imo_number"],
  shipper: ["shipper", "shippername", "shipper_name"],
  consignee: ["consignee", "consigneename", "consignee_name"],
  notifyParty: ["notifyparty", "notify", "notify_party"],
  originPort: ["originport", "origin", "origin_port", "pol", "portofloading"],
  destinationPort: ["destinationport", "destination", "destination_port", "pod", "portofdischarge"],
  vesselFlag: ["vesselflag", "flag", "vessel_flag"],
  coastwiseQualified: ["coastwisequalified", "coastwise", "coastwise_qualified"],
  phone: ["phone", "phonenumber", "phone_number", "telephone", "tel", "contactphone"],
  email: ["email", "emailaddress", "email_address", "contactemail"],
  address: ["address", "streetaddress", "street_address", "partyaddress"],
  shipperPhone: ["shipperphone", "shipper_phone"],
  shipperEmail: ["shipperemail", "shipper_email"],
  shipperAddress: ["shipperaddress", "shipper_address"],
  consigneePhone: ["consigneephone", "consignee_phone"],
  consigneeEmail: ["consigneeemail", "consignee_email"],
  consigneeAddress: ["consigneeaddress", "consignee_address"],
  notifyPartyPhone: ["notifypartyphone", "notify_party_phone", "notifyphone"],
  notifyPartyEmail: ["notifypartyemail", "notify_party_email", "notifyemail"],
  notifyPartyAddress: ["notifypartyaddress", "notify_party_address", "notifyaddress"],
  vesselOwner: ["vesselowner", "vessel_owner", "owner"],
  vesselManager: ["vesselmanager", "vessel_manager", "manager"]
};
const OPTIONAL_FIELDS = [
  "phone",
  "email",
  "address",
  "shipperPhone",
  "shipperEmail",
  "shipperAddress",
  "consigneePhone",
  "consigneeEmail",
  "consigneeAddress",
  "notifyPartyPhone",
  "notifyPartyEmail",
  "notifyPartyAddress",
  "vesselOwner",
  "vesselManager"
];
function keyify(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}
function pick(record, field) {
  for (const alias of FIELD_ALIASES[field]) {
    const value = record[alias];
    if (value?.trim()) return value.trim();
  }
  return "";
}
function asQualified(value) {
  const normalized = value.trim().toLowerCase();
  if (["yes", "y", "true", "qualified"].includes(normalized)) return "yes";
  if (["no", "n", "false", "unqualified"].includes(normalized)) return "no";
  return "unknown";
}
function fromRecord(record) {
  const vesselName = pick(record, "vesselName");
  const shipper = pick(record, "shipper");
  const consignee = pick(record, "consignee");
  const originPort = pick(record, "originPort");
  const destinationPort = pick(record, "destinationPort");
  if (!vesselName || !shipper || !consignee || !originPort || !destinationPort) {
    throw new Error(
      "Manifest needs vessel name, shipper, consignee, origin port, and destination port."
    );
  }
  const manifest = {
    vesselName,
    imo: pick(record, "imo") || void 0,
    shipper,
    consignee,
    notifyParty: pick(record, "notifyParty") || void 0,
    originPort,
    destinationPort,
    vesselFlag: pick(record, "vesselFlag") || void 0,
    coastwiseQualified: asQualified(pick(record, "coastwiseQualified"))
  };
  for (const field of OPTIONAL_FIELDS) {
    const value = pick(record, field);
    if (value) manifest[field] = value;
  }
  return manifest;
}
function recordFromObject(value) {
  const record = {};
  for (const [key, raw] of Object.entries(value)) {
    if (raw == null) continue;
    record[keyify(key)] = String(raw);
  }
  return record;
}
function parseManifestText(text) {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Paste or upload a CSV or JSON manifest first.");
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed);
    const row = Array.isArray(parsed) ? parsed[0] : parsed;
    if (!row || typeof row !== "object") throw new Error("JSON manifest must be an object.");
    return fromRecord(recordFromObject(row));
  }
  const rows = parseCsv(trimmed);
  if (rows.length < 2) throw new Error("CSV manifest needs a header row and one data row.");
  const headers = rows[0].map(keyify);
  const record = {};
  headers.forEach((header, index) => {
    record[header] = rows[1][index] ?? "";
  });
  return fromRecord(record);
}
export {
  parseManifestText
};
