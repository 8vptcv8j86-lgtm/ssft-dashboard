const SAMPLE_MANIFESTS = [
  {
    id: "blocked",
    label: "Blocked sample",
    summary: "Exact SDN-listed entity name on the consignee line.",
    manifest: {
      vesselName: "MV Harbor Lantern",
      imo: "9123453",
      shipper: "Sample Tide Exports",
      consignee: "BANCO NACIONAL DE CUBA",
      notifyParty: "Christiansted Sample Brokers",
      originPort: "USMIA",
      destinationPort: "USSTX",
      vesselFlag: "Panama",
      coastwiseQualified: "unknown"
    }
  },
  {
    id: "near-name",
    label: "Near-name sample",
    summary: "Misspelled listed entity name that should land in Needs review.",
    manifest: {
      vesselName: "MV Sample Star",
      imo: "9234563",
      shipper: "Island Sample Foods",
      consignee: "Banco Nacionel de Cuba",
      notifyParty: "San Juan Sample Notify",
      originPort: "CNSHA",
      destinationPort: "USSTX",
      vesselFlag: "Liberia",
      coastwiseQualified: "unknown"
    }
  },
  {
    id: "clean",
    label: "Clean sample",
    summary: "Fictional parties on a Miami to St. Croix voyage.",
    manifest: {
      vesselName: "MV Harbor Lantern",
      imo: "9345673",
      shipper: "Sample Tide Exports",
      consignee: "Northstar Sample Trading",
      notifyParty: "Christiansted Sample Brokers",
      originPort: "USMIA",
      destinationPort: "USSTX",
      vesselFlag: "Panama",
      coastwiseQualified: "unknown"
    }
  }
];
export {
  SAMPLE_MANIFESTS
};
