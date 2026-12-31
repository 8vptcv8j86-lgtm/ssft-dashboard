import { cleanText } from "./normalize.js";

// Full list of sovereign states, territories, and common short forms.
const COUNTRY_NAMES = [
  "AFGHANISTAN", "ALBANIA", "ALGERIA", "ANDORRA", "ANGOLA", "ANTIGUA", "BARBUDA", "ARGENTINA",
  "ARMENIA", "AUSTRALIA", "AUSTRIA", "AZERBAIJAN", "BAHAMAS", "BAHRAIN", "BANGLADESH", "BARBADOS",
  "BELARUS", "BELGIUM", "BELIZE", "BENIN", "BHUTAN", "BOLIVIA", "BOSNIA", "HERZEGOVINA", "BOTSWANA",
  "BRAZIL", "BRUNEI", "BULGARIA", "BURKINA", "FASO", "BURUNDI", "CABO", "VERDE", "CAMBODIA",
  "CAMEROON", "CANADA", "CHAD", "CHILE", "CHINA", "COLOMBIA", "COMOROS", "CONGO", "COSTA", "RICA",
  "CROATIA", "CUBA", "CYPRUS", "CZECHIA", "CZECH", "DENMARK", "DJIBOUTI", "DOMINICA", "DOMINICAN",
  "ECUADOR", "EGYPT", "SALVADOR", "EQUATORIAL", "GUINEA", "ERITREA", "ESTONIA", "ESWATINI",
  "ETHIOPIA", "FIJI", "FINLAND", "FRANCE", "GABON", "GAMBIA", "GEORGIA", "GERMANY", "GHANA",
  "GREECE", "GRENADA", "GUATEMALA", "BISSAU", "GUYANA", "HAITI", "HONDURAS", "HUNGARY", "ICELAND",
  "INDIA", "INDONESIA", "IRAN", "IRAQ", "IRELAND", "ISRAEL", "ITALY", "JAMAICA", "JAPAN", "JORDAN",
  "KAZAKHSTAN", "KENYA", "KIRIBATI", "KOREA", "KOSOVO", "KUWAIT", "KYRGYZSTAN", "LAOS", "LATVIA",
  "LEBANON", "LESOTHO", "LIBERIA", "LIBYA", "LIECHTENSTEIN", "LITHUANIA", "LUXEMBOURG",
  "MADAGASCAR", "MALAWI", "MALAYSIA", "MALDIVES", "MALI", "MALTA", "MARSHALL", "MAURITANIA",
  "MAURITIUS", "MEXICO", "MICRONESIA", "MOLDOVA", "MONACO", "MONGOLIA", "MONTENEGRO", "MOROCCO",
  "MOZAMBIQUE", "MYANMAR", "BURMA", "NAMIBIA", "NAURU", "NEPAL", "NETHERLANDS", "HOLLAND",
  "ZEALAND", "NICARAGUA", "NIGER", "NIGERIA", "MACEDONIA", "NORWAY", "OMAN", "PAKISTAN", "PALAU",
  "PALESTINE", "PANAMA", "PAPUA", "PARAGUAY", "PERU", "PHILIPPINES", "POLAND", "PORTUGAL", "QATAR",
  "ROMANIA", "RUSSIA", "RUSSIAN", "RWANDA", "KITTS", "NEVIS", "LUCIA", "VINCENT", "GRENADINES",
  "SAMOA", "MARINO", "TOME", "PRINCIPE", "SAUDI", "ARABIA", "SENEGAL", "SERBIA", "SEYCHELLES",
  "SIERRA", "LEONE", "SINGAPORE", "SLOVAKIA", "SLOVENIA", "SOLOMON", "SOMALIA", "AFRICA", "SPAIN",
  "LANKA", "SUDAN", "SURINAME", "SWEDEN", "SWITZERLAND", "SYRIA", "SYRIAN", "TAIWAN", "TAJIKISTAN",
  "TANZANIA", "THAILAND", "TIMOR", "LESTE", "TOGO", "TONGA", "TRINIDAD", "TOBAGO", "TUNISIA",
  "TURKEY", "TURKIYE", "TURKMENISTAN", "TUVALU", "UGANDA", "UKRAINE", "EMIRATES", "UAE", "BRITAIN",
  "KINGDOM", "USA", "URUGUAY", "UZBEKISTAN", "VANUATU", "VATICAN", "VENEZUELA", "VIETNAM", "YEMEN",
  "ZAMBIA", "ZIMBABWE", "HONG", "KONG", "HONGKONG", "MACAU", "MACAO", "PUERTO", "USVI", "VIRGIN",
  "ARUBA", "CURACAO", "CAYMAN", "BERMUDA", "GIBRALTAR", "JERSEY", "GUERNSEY", "CRIMEA", "DONETSK",
  "LUHANSK"
];

// Address structural words that appear in list addresses but are not place names.
const ADDRESS_NOISE = new Set([
  "STREET", "STR", "ROAD", "AVENUE", "AVE", "BLVD", "BOULEVARD", "FLOOR", "ROOM", "UNIT", "SUITE",
  "BUILDING", "BLDG", "DISTRICT", "PROVINCE", "CITY", "TOWN", "VILLAGE", "OFFICE", "BOX", "POST",
  "LANE", "WAY", "DRIVE", "PARK", "CENTER", "CENTRE", "PLAZA", "TOWER", "BLOCK", "SECTOR", "AREA",
  "ZONE", "PORT", "NORTH", "SOUTH", "EAST", "WEST", "NEW", "OLD", "CENTRAL", "UPPER", "LOWER",
  "NEAR", "MAIN", "HIGH", "BANK", "NATIONAL", "INTERNATIONAL", "TRADING", "COMPANY", "LIMITED",
  "CORP", "CORPORATION", "GROUP", "SERVICES", "SHIPPING", "LOGISTICS", "HOLDING", "REPUBLIC",
  "STATE", "FEDERAL", "ISLAMIC", "DEMOCRATIC", "PEOPLES", "UNITED", "STATES", "ISLAND", "ISLANDS",
  "FREE", "INDUSTRIAL", "COMMERCIAL", "BUSINESS", "TRADE", "COMPLEX", "HOUSE", "HALL", "COURT",
  "SQUARE", "GARDEN", "GARDENS", "ESTATE", "NUMBER", "APT", "APARTMENT", "LEVEL", "GROUND", "BASE",
  "REGION", "COUNTY", "PREFECTURE", "MUNICIPALITY", "TERRITORY", "OBLAST", "KRAI", "RAYON",
  "ULITSA", "PROSPEKT", "PEREULOK", "SHOSSE", "DOM", "KORPUS", "STROYENIE", "KVARTIRA", "OFIS",
  "CALLE", "AVENIDA", "CARRERA", "PISO", "EDIFICIO", "COLONIA", "CENTRO", "RUE", "PLACE", "QUAI",
  "STRASSE", "PLATZ", "WEG", "RING", "ALLEE", "VIA", "PIAZZA", "CORSO", "SOKAK", "CADDESI",
  "MAHALLESI", "KAPI", "KAT", "DAIRE", "NO", "THE", "AND", "FOR", "DEL", "LOS", "LAS", "DES",
  "SAN", "SANTA", "SAINT", "ST", "AL", "EL", "LA", "DE", "OF", "IN", "AT", "BY", "TO", "FROM"
]);

const BASE_LOCATIONS = new Set([
  ...COUNTRY_NAMES,
  "BRANCH", "HEADQUARTERS", "HQ", "OFFSHORE"
]);

// Derive place tokens dynamically from the loaded lists' address fields,
// combined with the full country list.
function buildLocationSet(entries) {
  const locations = new Set(BASE_LOCATIONS);
  const counts = new Map();
  for (const entry of entries) {
    const seen = new Set();
    for (const address of entry.addresses ?? []) {
      const segments = String(address).split(",").map((s) => s.trim()).filter(Boolean);
      // City, province/state, and country sit in the trailing segments of an address.
      for (const seg of segments.slice(-3)) {
        const cleaned = cleanText(seg);
        if (!cleaned) continue;
        for (const tok of cleaned.split(" ")) {
          if (tok.length < 3 || /\d/.test(tok) || ADDRESS_NOISE.has(tok)) continue;
          seen.add(tok);
        }
      }
    }
    for (const tok of seen) counts.set(tok, (counts.get(tok) ?? 0) + 1);
  }
  const minCount = entries.length > 500 ? 3 : 1;
  for (const [tok, count] of counts) {
    if (count >= minCount) locations.add(tok);
  }
  return locations;
}

export {
  BASE_LOCATIONS,
  buildLocationSet
};
