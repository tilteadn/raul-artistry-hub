
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

// Only the artist's site may call this from a browser. Extra origins (a
// preview deployment, say) can be added, comma-separated, in the
// ALLOWED_ORIGINS secret without touching the code.
const DEFAULT_ORIGINS = [
  "https://raulalvarezpintura.es",
  "https://www.raulalvarezpintura.es",
  "http://localhost:8080",
];
const ALLOWED_ORIGINS = new Set([
  ...DEFAULT_ORIGINS,
  ...(Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
]);

const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.has(origin) ? origin : DEFAULT_ORIGINS[0],
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
});

type GeoResult = { country: string; country_code: string; city?: string; region?: string };

// Per-instance caches; both reset on cold start. Bounded so a stream of
// distinct IPs cannot grow memory without limit.
const MAX_ENTRIES = 1000;
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours
const ipCache = new Map<string, GeoResult & { timestamp: number }>();

// Each visitor needs one lookup per browser session; far more than that
// from one IP is someone using this as a free geolocation service.
const RATE_WINDOW = 60 * 60 * 1000; // 1 hour
const RATE_LIMIT = 30;
const hits = new Map<string, { count: number; start: number }>();

const remember = <V>(map: Map<string, V>, key: string, value: V) => {
  map.delete(key);
  map.set(key, value);
  if (map.size > MAX_ENTRIES) {
    // Maps iterate in insertion order: the first key is the oldest.
    map.delete(map.keys().next().value as string);
  }
};

const rateLimited = (ip: string, now: number): boolean => {
  const entry = hits.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW) {
    remember(hits, ip, { count: 1, start: now });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
};

const json = (body: unknown, origin: string | null, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });

const UNKNOWN: GeoResult = { country: "Unknown", country_code: "XX" };

// Note on privacy: nothing here logs the visitor's IP or the location the
// providers return. Only failures are logged, without personal data.
async function lookup(ip: string): Promise<GeoResult | null> {
  // Primary service (ipapi.co)
  try {
    const response = await fetch(`https://ipapi.co/${ip}/json/`);
    if (response.ok) {
      const data = await response.json();
      if (!data.error) {
        return {
          country: data.country_name || "Unknown",
          country_code: data.country_code || "XX",
          city: data.city,
          region: data.region,
        };
      }
      console.warn("ipapi.co returned an error response");
    } else {
      console.warn(`ipapi.co responded ${response.status}`);
    }
  } catch (_error) {
    console.warn("ipapi.co request failed");
  }

  // Fallback (ipinfo.io)
  try {
    const response = await fetch(`https://ipinfo.io/${ip}/json`);
    if (response.ok) {
      const data = await response.json();
      return {
        country: data.country ? getCountryName(data.country) : "Unknown",
        country_code: data.country || "XX",
        city: data.city,
        region: data.region,
      };
    }
    console.warn(`ipinfo.io responded ${response.status}`);
  } catch (_error) {
    console.warn("ipinfo.io request failed");
  }

  // Final fallback (geolocation-db.com)
  try {
    const response = await fetch(`https://geolocation-db.com/json/${ip}`);
    if (response.ok) {
      const data = await response.json();
      return {
        country: data.country_name || "Unknown",
        country_code: data.country_code || "XX",
        city: data.city,
        region: data.state,
      };
    }
    console.warn(`geolocation-db.com responded ${response.status}`);
  } catch (_error) {
    console.warn("geolocation-db.com request failed");
  }

  return null;
}

serve(async (req) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders(origin) });
  }

  // Browsers always send Origin on these cross-site calls. Anything else is
  // not the site asking.
  if (!origin || !ALLOWED_ORIGINS.has(origin)) {
    return json({ ...UNKNOWN, error: "Origin not allowed" }, origin, 403);
  }

  try {
    // Supabase puts the client IP first in x-forwarded-for.
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "127.0.0.1";
    const now = Date.now();

    if (rateLimited(ip, now)) {
      return json({ ...UNKNOWN, error: "Too many requests" }, origin, 429);
    }

    const cached = ipCache.get(ip);
    if (cached && now - cached.timestamp < CACHE_TTL) {
      const { timestamp: _t, ...result } = cached;
      return json(result, origin);
    }

    const result = await lookup(ip);
    if (!result) {
      console.warn("All geolocation services failed");
      // Cached too, so a failing provider is not hammered by the same IP.
      remember(ipCache, ip, { ...UNKNOWN, timestamp: now });
      return json({ ...UNKNOWN, error: "All geolocation services failed" }, origin);
    }

    remember(ipCache, ip, { ...result, timestamp: now });
    return json(result, origin);
  } catch (_error) {
    console.error("Unexpected error in detect-country");
    // 200 so the visit is still recorded, as Unknown.
    return json({ ...UNKNOWN, error: "Internal error" }, origin);
  }
});


// Helper function to convert country codes to country names
function getCountryName(countryCode: string): string {
  const countries: Record<string, string> = {
    "AF": "Afghanistan", "AX": "Åland Islands", "AL": "Albania", "DZ": "Algeria",
    "AS": "American Samoa", "AD": "Andorra", "AO": "Angola", "AI": "Anguilla",
    "AQ": "Antarctica", "AG": "Antigua and Barbuda", "AR": "Argentina", "AM": "Armenia",
    "AW": "Aruba", "AU": "Australia", "AT": "Austria", "AZ": "Azerbaijan",
    "BS": "Bahamas", "BH": "Bahrain", "BD": "Bangladesh", "BB": "Barbados",
    "BY": "Belarus", "BE": "Belgium", "BZ": "Belize", "BJ": "Benin",
    "BM": "Bermuda", "BT": "Bhutan", "BO": "Bolivia", "BA": "Bosnia and Herzegovina",
    "BW": "Botswana", "BV": "Bouvet Island", "BR": "Brazil", "IO": "British Indian Ocean Territory",
    "BN": "Brunei Darussalam", "BG": "Bulgaria", "BF": "Burkina Faso", "BI": "Burundi",
    "KH": "Cambodia", "CM": "Cameroon", "CA": "Canada", "CV": "Cape Verde",
    "KY": "Cayman Islands", "CF": "Central African Republic", "TD": "Chad", "CL": "Chile",
    "CN": "China", "CX": "Christmas Island", "CC": "Cocos (Keeling) Islands", "CO": "Colombia",
    "KM": "Comoros", "CG": "Congo", "CD": "Congo, Democratic Republic", "CK": "Cook Islands",
    "CR": "Costa Rica", "CI": "Cote D'Ivoire", "HR": "Croatia", "CU": "Cuba",
    "CY": "Cyprus", "CZ": "Czech Republic", "DK": "Denmark", "DJ": "Djibouti",
    "DM": "Dominica", "DO": "Dominican Republic", "EC": "Ecuador", "EG": "Egypt",
    "SV": "El Salvador", "GQ": "Equatorial Guinea", "ER": "Eritrea", "EE": "Estonia",
    "ET": "Ethiopia", "FK": "Falkland Islands", "FO": "Faroe Islands", "FJ": "Fiji",
    "FI": "Finland", "FR": "France", "GF": "French Guiana", "PF": "French Polynesia",
    "TF": "French Southern Territories", "GA": "Gabon", "GM": "Gambia", "GE": "Georgia",
    "DE": "Germany", "GH": "Ghana", "GI": "Gibraltar", "GR": "Greece",
    "GL": "Greenland", "GD": "Grenada", "GP": "Guadeloupe", "GU": "Guam",
    "GT": "Guatemala", "GG": "Guernsey", "GN": "Guinea", "GW": "Guinea-Bissau",
    "GY": "Guyana", "HT": "Haiti", "HM": "Heard Island & Mcdonald Islands", "VA": "Holy See (Vatican)",
    "HN": "Honduras", "HK": "Hong Kong", "HU": "Hungary", "IS": "Iceland",
    "IN": "India", "ID": "Indonesia", "IR": "Iran", "IQ": "Iraq",
    "IE": "Ireland", "IM": "Isle Of Man", "IL": "Israel", "IT": "Italy",
    "JM": "Jamaica", "JP": "Japan", "JE": "Jersey", "JO": "Jordan",
    "KZ": "Kazakhstan", "KE": "Kenya", "KI": "Kiribati", "KR": "Korea",
    "KW": "Kuwait", "KG": "Kyrgyzstan", "LA": "Lao People's Democratic Republic", "LV": "Latvia",
    "LB": "Lebanon", "LS": "Lesotho", "LR": "Liberia", "LY": "Libyan Arab Jamahiriya",
    "LI": "Liechtenstein", "LT": "Lithuania", "LU": "Luxembourg", "MO": "Macao",
    "MK": "Macedonia", "MG": "Madagascar", "MW": "Malawi", "MY": "Malaysia",
    "MV": "Maldives", "ML": "Mali", "MT": "Malta", "MH": "Marshall Islands",
    "MQ": "Martinique", "MR": "Mauritania", "MU": "Mauritius", "YT": "Mayotte",
    "MX": "Mexico", "FM": "Micronesia", "MD": "Moldova", "MC": "Monaco",
    "MN": "Mongolia", "ME": "Montenegro", "MS": "Montserrat", "MA": "Morocco",
    "MZ": "Mozambique", "MM": "Myanmar", "NA": "Namibia", "NR": "Nauru",
    "NP": "Nepal", "NL": "Netherlands", "AN": "Netherlands Antilles", "NC": "New Caledonia",
    "NZ": "New Zealand", "NI": "Nicaragua", "NE": "Niger", "NG": "Nigeria",
    "NU": "Niue", "NF": "Norfolk Island", "MP": "Northern Mariana Islands", "NO": "Norway",
    "OM": "Oman", "PK": "Pakistan", "PW": "Palau", "PS": "Palestine",
    "PA": "Panama", "PG": "Papua New Guinea", "PY": "Paraguay", "PE": "Peru",
    "PH": "Philippines", "PN": "Pitcairn", "PL": "Poland", "PT": "Portugal",
    "PR": "Puerto Rico", "QA": "Qatar", "RE": "Reunion", "RO": "Romania",
    "RU": "Russian Federation", "RW": "Rwanda", "BL": "Saint Barthelemy", "SH": "Saint Helena",
    "KN": "Saint Kitts And Nevis", "LC": "Saint Lucia", "MF": "Saint Martin", "PM": "Saint Pierre And Miquelon",
    "VC": "Saint Vincent And Grenadines", "WS": "Samoa", "SM": "San Marino", "ST": "Sao Tome And Principe",
    "SA": "Saudi Arabia", "SN": "Senegal", "RS": "Serbia", "SC": "Seychelles",
    "SL": "Sierra Leone", "SG": "Singapore", "SK": "Slovakia", "SI": "Slovenia",
    "SB": "Solomon Islands", "SO": "Somalia", "ZA": "South Africa", "GS": "South Georgia And Sandwich Islands",
    "ES": "Spain", "LK": "Sri Lanka", "SD": "Sudan", "SR": "Suriname",
    "SJ": "Svalbard And Jan Mayen", "SZ": "Swaziland", "SE": "Sweden", "CH": "Switzerland",
    "SY": "Syrian Arab Republic", "TW": "Taiwan", "TJ": "Tajikistan", "TZ": "Tanzania",
    "TH": "Thailand", "TL": "Timor-Leste", "TG": "Togo", "TK": "Tokelau",
    "TO": "Tonga", "TT": "Trinidad And Tobago", "TN": "Tunisia", "TR": "Turkey",
    "TM": "Turkmenistan", "TC": "Turks And Caicos Islands", "TV": "Tuvalu", "UG": "Uganda",
    "UA": "Ukraine", "AE": "United Arab Emirates", "GB": "United Kingdom", "US": "United States",
    "UM": "United States Outlying Islands", "UY": "Uruguay", "UZ": "Uzbekistan", "VU": "Vanuatu",
    "VE": "Venezuela", "VN": "Vietnam", "VG": "Virgin Islands, British", "VI": "Virgin Islands, U.S.",
    "WF": "Wallis And Futuna", "EH": "Western Sahara", "YE": "Yemen", "ZM": "Zambia", "ZW": "Zimbabwe"
  };
  
  return countries[countryCode] || countryCode || "Unknown";
}
