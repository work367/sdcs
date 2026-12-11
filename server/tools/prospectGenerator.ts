// Worldwide lead generation behind the PIN gate. This is a TypeScript port of
// the integrated Prospect Generator tool (prospect.py v9.0 / its Streamlit
// wrapper): Nominatim geocoding, Overpass queries over an expanding radius,
// OSM category detection, E.164 phone normalisation via libphonenumber-js,
// email extraction, and phone-based deduplication.
import { parsePhoneNumber, type CountryCode } from 'libphonenumber-js';
import { USER_AGENT } from '../config.js';
import { ValidationError } from '../validate.js';

export interface ProspectLead {
  name: string | null;
  category: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  sourceUrl: string;
  websiteMissing: boolean;
}

export interface ProspectResult {
  leads: ProspectLead[];
  stats: { requested: number; returned: number; withPhone: number; withEmail: number; withAddress: number; radiusKm: number; batches: number };
  logs: { level: 'info' | 'error'; message: string }[];
}

/** OSM tag keys scanned for a business category (broad coverage). */
const OSM_CATEGORY_KEYS = ['shop', 'office', 'amenity', 'craft', 'tourism', 'leisure', 'healthcare', 'service', 'rental', 'sport', 'club', 'landuse'];

/** English labels for known OSM values, ported from the original tool. */
const CATEGORIES_EN: Record<string, string> = {
  bakery: 'Bakery',
  butcher: 'Butcher',
  supermarket: 'Supermarket',
  convenience: 'Convenience Store',
  greengrocer: 'Greengrocer',
  fishmonger: 'Fishmonger',
  deli: 'Deli / Delicatessen',
  confectionery: 'Confectionery',
  pastry: 'Pastry Shop',
  beverages: 'Beverages / Off-Licence',
  wine: 'Wine Shop',
  alcohol: 'Alcohol Store',
  tea: 'Tea Shop',
  coffee: 'Coffee Shop',
  chocolate: 'Chocolate Shop',
  cheese: 'Cheese Shop',
  health_food: 'Health Food Store',
  organic: 'Organic Store',
  farm: 'Farm Shop',
  restaurant: 'Restaurant',
  cafe: 'Café / Coffee Shop',
  bar: 'Bar',
  pub: 'Pub',
  fast_food: 'Fast Food',
  food_court: 'Food Court',
  ice_cream: 'Ice Cream Shop',
  biergarten: 'Beer Garden',
  nightclub: 'Nightclub',
  hairdresser: 'Hair Salon',
  beauty: 'Beauty Salon',
  cosmetics: 'Cosmetics Store',
  nail_salon: 'Nail Salon',
  tattoo: 'Tattoo & Piercing Studio',
  massage: 'Massage / Spa',
  tanning_salon: 'Tanning Salon',
  sauna: 'Sauna',
  spa: 'Spa',
  clothes: 'Clothing Store',
  shoes: 'Shoe Store',
  jewelry: 'Jewelry Store',
  optician: 'Optician',
  florist: 'Florist',
  accessories: 'Accessories',
  bag: 'Bag / Luggage Store',
  watches: 'Watch Store',
  fabric: 'Fabric & Textiles',
  sewing: 'Sewing & Craft',
  furniture: 'Furniture Store',
  hardware: 'Hardware Store',
  garden: 'Garden Center',
  kitchen: 'Kitchen Store',
  bathroom: 'Bathroom Store',
  tiles: 'Tiles & Flooring',
  carpet: 'Carpet & Rugs',
  curtain: 'Curtains & Blinds',
  lighting: 'Lighting Store',
  doors: 'Doors & Windows',
  windows: 'Windows Store',
  paint: 'Paint Store',
  heating: 'Heating & Energy',
  agrarian: 'Farm Supply',
  electronics: 'Electronics Store',
  mobile_phone: 'Mobile Phone Store',
  computer: 'Computer Store',
  video_games: 'Video Game Store',
  hifi: 'Hi-Fi / Audio Store',
  appliance: 'Home Appliances',
  books: 'Bookstore',
  stationery: 'Stationery Store',
  newsagent: 'Newsagent / Kiosk',
  music: 'Music Store',
  musical_instrument: 'Musical Instruments',
  art: 'Art Gallery / Shop',
  craft: 'Arts & Crafts Store',
  hobby: 'Hobby Shop',
  toys: 'Toy Store',
  gift: 'Gift Shop',
  antiques: 'Antiques Shop',
  second_hand: 'Second-Hand / Thrift Store',
  collector: 'Collectibles Store',
  cinema: 'Cinema',
  theatre: 'Theatre',
  arts_centre: 'Arts Centre',
  library: 'Library',
  casino: 'Casino',
  escape_game: 'Escape Room',
  bowling_alley: 'Bowling Alley',
  miniature_golf: 'Mini Golf',
  golf_course: 'Golf Course',
  shooting_range: 'Shooting Range',
  climbing: 'Climbing Gym',
  horse_riding: 'Horse Riding',
  ice_rink: 'Ice Rink',
  hackerspace: 'Hackerspace / Makerspace',
  laser_tag: 'Laser Tag',
  fitness_centre: 'Fitness Center / Gym',
  sports_centre: 'Sports Center',
  sports: 'Sports Store',
  outdoor: 'Outdoor & Camping Store',
  dance: 'Dance Studio',
  yoga: 'Yoga / Pilates Studio',
  swimming_pool: 'Swimming Pool',
  sports_hall: 'Sports Hall',
  car: 'Car Dealership',
  car_repair: 'Auto Repair Shop',
  tyres: 'Tire Shop',
  motorcycle: 'Motorcycle Dealer',
  bicycle: 'Bicycle Shop',
  car_wash: 'Car Wash',
  fuel: 'Gas Station',
  car_rental: 'Car Rental',
  vehicle_inspection: 'Vehicle Inspection',
  laundry: 'Laundromat',
  dry_cleaning: 'Dry Cleaning',
  tailor: 'Tailor',
  copyshop: 'Copy / Print Shop',
  travel_agency: 'Travel Agency',
  ticket: 'Ticket Office',
  photo: 'Photography Studio',
  photographer: 'Photographer',
  internet_cafe: 'Internet Café',
  telephone: 'Phone / Communication',
  pawnbroker: 'Pawnbroker',
  locksmith: 'Locksmith',
  key_cutting: 'Key Cutting',
  post_office: 'Post Office',
  marketplace: 'Market',
  driving_school: 'Driving School',
  language_school: 'Language School',
  music_school: 'Music School',
  art_school: 'Art School',
  dancing_school: 'Dancing School',
  childcare: 'Childcare / Daycare',
  kindergarten: 'Kindergarten',
  accountant: 'Accountant',
  lawyer: 'Law Firm',
  notary: 'Notary',
  tax_advisor: 'Tax Advisor',
  insurance: 'Insurance Agency',
  financial: 'Financial Advisor',
  real_estate: 'Real Estate Agency',
  architect: 'Architecture Firm',
  advertising_agency: 'Advertising Agency',
  graphic_design: 'Graphic Design Studio',
  company: 'Company',
  it: 'IT Company',
  consulting: 'Consulting',
  logistics: 'Logistics / Shipping',
  employment_agency: 'Staffing / Recruitment Agency',
  telecommunication: 'Telecom Company',
  research: 'Research Institute',
  association: 'Association / NGO',
  electrician: 'Electrician',
  plumber: 'Plumber',
  carpenter: 'Carpenter',
  painter: 'Painter & Decorator',
  roofer: 'Roofer',
  mason: 'Mason / Bricklayer',
  tiler: 'Tiler',
  glazier: 'Glazier',
  shoemaker: 'Cobbler / Shoe Repair',
  jeweller: 'Jeweller',
  blacksmith: 'Blacksmith',
  potter: 'Potter / Ceramics',
  brewery: 'Brewery',
  winery: 'Winery',
  distillery: 'Distillery',
  signmaker: 'Sign Maker',
  printer: 'Printing Shop',
  engraver: 'Engraver',
  clockmaker: 'Clockmaker',
  watchmaker: 'Watch Repair',
  dentist: 'Dentist',
  doctors: 'General Practitioner',
  pharmacy: 'Pharmacy',
  chemist: 'Chemist / Drugstore',
  veterinary: 'Veterinary Clinic',
  physiotherapist: 'Physiotherapist',
  optometrist: 'Optometrist',
  psychotherapist: 'Psychotherapist / Therapist',
  speech_therapist: 'Speech Therapist',
  chiropractor: 'Chiropractor',
  acupuncturist: 'Acupuncturist',
  podiatrist: 'Podiatrist',
  nurse: 'Nursing Practice',
  midwife: 'Midwife',
  hospital: 'Hospital / Clinic',
  clinic: 'Clinic',
  laboratory: 'Medical Laboratory',
  nursing_home: 'Nursing Home',
  rehabilitation: 'Rehabilitation Center',
  hotel: 'Hotel',
  hostel: 'Hostel',
  guest_house: 'Guest House / B&B',
  motel: 'Motel',
  apartment: 'Holiday Apartments',
  chalet: 'Chalet',
  camp_site: 'Campsite',
  caravan_site: 'Caravan / RV Park',
  attraction: 'Tourist Attraction',
  museum: 'Museum',
  gallery: 'Gallery',
  theme_park: 'Theme Park',
  zoo: 'Zoo',
  aquarium: 'Aquarium',
  bank: 'Bank',
  bureau_de_change: 'Currency Exchange',
  pet: 'Pet Store',
  pet_grooming: 'Pet Grooming',
  trade: 'Trade Supplier',
  wholesale: 'Wholesale',
  electrical: 'Electrical Supplier',
  plumbing: 'Plumbing Supplier',
};

/** Keyword shortcuts accepted in the categories field. */
const KEYWORDS_TO_OSM: Record<string, string[]> = {
  restaurant: ['restaurant'],
  hairdresser: ['hairdresser'],
  hair: ['hairdresser'],
  bakery: ['bakery'],
  butcher: ['butcher'],
  tattoo: ['tattoo'],
  garage: ['car_repair'],
  mechanic: ['car_repair'],
  dentist: ['dentist'],
  pharmacy: ['pharmacy', 'chemist'],
  bar: ['bar', 'pub', 'nightclub'],
  cafe: ['cafe'],
  coffee: ['cafe', 'coffee'],
  hotel: ['hotel', 'guest_house', 'hostel', 'motel'],
  architect: ['architect'],
  lawyer: ['lawyer', 'notary'],
  accountant: ['accountant', 'tax_advisor'],
  florist: ['florist'],
  optician: ['optician', 'optometrist'],
  vet: ['veterinary'],
  doctor: ['doctors', 'clinic'],
  gym: ['fitness_centre', 'sports_centre'],
  yoga: ['yoga'],
  dance: ['dance', 'dancing_school'],
  realtor: ['real_estate'],
  insurance: ['insurance'],
  driving: ['driving_school'],
  laundry: ['laundry', 'dry_cleaning'],
  locksmith: ['locksmith'],
  plumber: ['plumber'],
  electrician: ['electrician'],
  grocery: ['convenience', 'greengrocer', 'supermarket'],
  nail: ['nail_salon'],
  spa: ['spa', 'massage', 'sauna'],
  photographer: ['photographer', 'photo'],
  printer: ['copyshop', 'printer'],
  travel: ['travel_agency'],
  car: ['car', 'car_repair', 'car_rental', 'car_wash'],
  bike: ['bicycle'],
  brewery: ['brewery'],
  winery: ['winery'],
  cinema: ['cinema'],
  museum: ['museum'],
  tailor: ['tailor'],
  therapist: ['psychotherapist', 'physiotherapist'],
  childcare: ['childcare', 'kindergarten'],
  consulting: ['consulting', 'company'],
};

// Failover order favours global mirrors first; overpass.osm.ch serves a
// regional extract (Switzerland plus surroundings) so it stays last — it
// answers valid-but-empty for places outside its region and must never cut
// the chain short for worldwide queries. Mirror health fluctuates (broken DB
// sockets, 504s, shared-IP bans), so runOverpass retries the fast global
// mirrors once more while the time budget allows.
const OVERPASS_ENDPOINTS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.osm.jp/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.osm.ch/api/interpreter',
];
const EMAIL_PATTERN = /[^@\s]+@[^@\s]+\.[^@\s]+/;
const LIMITS = { sample: { min: 1, max: 500 }, startRadiusKm: { min: 1, max: 50 }, maxRadiusKm: { min: 5, max: 150 } };

export interface ProspectRequest {
  place: string;
  countryCode: string;
  sample: number;
  startRadiusKm: number;
  maxRadiusKm: number;
  categories: string[];
  includeWithWebsite: boolean;
  allowNoPhone: boolean;
  allowNoName: boolean;
  allowNoAddress: boolean;
  requireEmail: boolean;
}

export function parseProspectRequest(data: Record<string, unknown>): ProspectRequest {
  const place = String(data.place ?? '').trim();
  if (place.length < 2 || place.length > 120) throw new ValidationError('place must be a city, region or country name (2-120 characters).');
  const countryCode = String(data.countryCode ?? '')
    .trim()
    .toUpperCase();
  if (!/^[A-Z]{2}$/.test(countryCode)) throw new ValidationError('countryCode must be an ISO 3166-1 alpha-2 code, for example US, IN or DE.');
  const bounded = (value: unknown, field: string, min: number, max: number, fallback: number) => {
    const n = value === undefined || value === null || value === '' ? fallback : Number(value);
    if (!Number.isFinite(n) || n < min || n > max) throw new ValidationError(`${field} must be a number between ${min} and ${max}.`);
    return n;
  };
  const startRadiusKm = bounded(data.startRadiusKm, 'startRadiusKm', LIMITS.startRadiusKm.min, LIMITS.startRadiusKm.max, 5);
  const maxRadiusKm = bounded(data.maxRadiusKm, 'maxRadiusKm', LIMITS.maxRadiusKm.min, LIMITS.maxRadiusKm.max, Math.max(startRadiusKm, 100));
  if (maxRadiusKm < startRadiusKm) throw new ValidationError('maxRadiusKm must be greater than or equal to startRadiusKm.');
  const rawCategories = Array.isArray(data.categories) ? data.categories : String(data.categories ?? '').split(/[,;\s]+/);
  const categories = rawCategories
    .map((entry) => String(entry).trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 12);
  return {
    place,
    countryCode,
    sample: bounded(data.sample, 'sample', LIMITS.sample.min, LIMITS.sample.max, 100),
    startRadiusKm,
    maxRadiusKm,
    categories,
    includeWithWebsite: data.includeWithWebsite === true,
    allowNoPhone: data.allowNoPhone === true,
    allowNoName: data.allowNoName === true,
    allowNoAddress: data.allowNoAddress === true,
    requireEmail: data.requireEmail === true,
  };
}

/** Keywords (or raw OSM values) to the set of Overpass category values. */
export function categoryValues(categories: string[]): Set<string> | null {
  if (!categories.length) return null;
  const values = new Set<string>();
  for (const keyword of categories) for (const value of KEYWORDS_TO_OSM[keyword] ?? [keyword]) values.add(value);
  return values;
}

export function geocodeUrl(place: string): string {
  return 'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(place);
}

export function bboxFromCenter(lat: number, lon: number, radiusMeters: number): [number, number, number, number] {
  const dLat = radiusMeters / 111000,
    dLon = radiusMeters / (111000 * Math.cos((lat * Math.PI) / 180));
  return [lat - dLat, lon - dLon, lat + dLat, lon + dLon];
}

export function buildOverpassQuery(bbox: [number, number, number, number], noWebsite: boolean, osmValues: Set<string> | null): string {
  const [south, west, north, east] = bbox;
  const exclude = noWebsite ? "[!'website'][!'contact:website'][!'url'][!'contact:url'][!'website:en'][!'website:fr']" : '';
  const body = OSM_CATEGORY_KEYS.map((key) => {
    const values = osmValues ? [...osmValues] : [null];
    return values
      .map((value) => `node['${key}'${value ? `='${value}'` : ''}]${exclude}(${south},${west},${north},${east});way['${key}'${value ? `='${value}'` : ''}]${exclude}(${south},${west},${north},${east});`)
      .join('');
  }).join('');
  return `[out:json][timeout:60];(${body});out center;`;
}

function normalizePhonePart(part: string, countryCode: string): string | null {
  const trimmed = part.trim();
  if (!trimmed) return null;
  try {
    const number = parsePhoneNumber(trimmed, countryCode as CountryCode);
    if (number && (number.isValid() || number.isPossible())) return number.format('E.164');
  } catch {
    /* fall through to the plain-digit fallback below */
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  if (trimmed.startsWith('+') || digits.startsWith('00')) return '+' + (digits.startsWith('00') ? digits.slice(2) : digits);
  return '+' + digits;
}

export function formatPhone(raw: string | null | undefined, countryCode: string): { joined: string | null; set: Set<string> } {
  if (!raw) return { joined: null, set: new Set() };
  const normalized = raw
    .split(/[;,/]|\n|\s{2,}/)
    .map((part) => normalizePhonePart(part, countryCode))
    .filter((value): value is string => Boolean(value));
  if (!normalized.length) return { joined: null, set: new Set() };
  return { joined: normalized.join('\n'), set: new Set(normalized) };
}

export function formatEmail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const candidate = raw.trim().toLowerCase();
  return EMAIL_PATTERN.test(candidate) ? candidate : null;
}

export function detectCategory(tags: Record<string, string>): string | null {
  for (const key of OSM_CATEGORY_KEYS) {
    const value = tags[key];
    if (!value) continue;
    return CATEGORIES_EN[value] ?? value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return null;
}

export function formatAddress(tags: Record<string, string>): string | null {
  const parts = [tags['addr:housenumber'], tags['addr:street'], tags['addr:city'], tags['addr:postcode'], tags['addr:state'], tags['addr:country']].filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}

export function parseOverpassElements(elements: any[], request: ProspectRequest, seenIds: Set<string>, seenPhones: Set<string>): ProspectLead[] {
  const leads: ProspectLead[] = [];
  for (const element of elements) {
    const tags: Record<string, string> = element?.tags ?? {};
    const id = `osm:${element?.type ?? '?'}/${element?.id ?? ''}`;
    if (seenIds.has(id)) continue;
    const name = tags.name || null;
    const phone = formatPhone(tags.phone || tags['contact:phone'] || tags.tel, request.countryCode);
    const email = formatEmail(tags.email || tags['contact:email']);
    const address = formatAddress(tags);
    if (!request.allowNoPhone && !phone.joined) continue;
    if (!request.allowNoName && !name) continue;
    if (!request.allowNoAddress && !address) continue;
    if (request.requireEmail && !email) continue;
    if ([...phone.set].some((number) => seenPhones.has(number))) continue;
    seenIds.add(id);
    phone.set.forEach((number) => seenPhones.add(number));
    leads.push({
      name,
      category: detectCategory(tags),
      address,
      phone: phone.joined,
      email,
      sourceUrl: `https://www.openstreetmap.org/${element.type}/${element.id}`,
      websiteMissing: !tags.website && !tags['contact:website'] && !tags.url && !tags['contact:url'],
    });
  }
  return leads;
}

async function runOverpass(query: string, deadline: number, fetchImpl: typeof fetch): Promise<{ elements: any[]; endpoint: string }> {
  const failures: string[] = [];
  // Fast global mirrors get a second chance: their most common failure (a 200
  // page carrying "runtime error" while the planet file updates) is transient
  // and often clears within seconds.
  const attempts = [...OVERPASS_ENDPOINTS, ...OVERPASS_ENDPOINTS.slice(0, 3)];
  for (let index = 0; index < attempts.length; index++) {
    const endpoint = attempts[index];
    if (index === OVERPASS_ENDPOINTS.length && failures.length) {
      if (Date.now() > deadline - 12000) break; // no budget left for a retry pass
      await new Promise((resolve) => setTimeout(resolve, 4000));
    }
    if (Date.now() > deadline - 5000) break;
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': USER_AGENT },
        body: 'data=' + encodeURIComponent(query),
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) {
        failures.push(new URL(endpoint).host + ': HTTP ' + response.status);
        continue;
      }
      let data: any;
      try {
        data = await response.json();
      } catch {
        // A broken mirror answers 200 with an HTML/XML error page; skip it.
        failures.push(new URL(endpoint).host + ': returned a non-JSON response');
        continue;
      }
      // Mirrors also reject queries with a 200 JSON body carrying an error
      // (for example a shared-IP ban) or without an elements array; treat
      // those as endpoint failures and try the next mirror.
      if (data.error) {
        failures.push(new URL(endpoint).host + ': ' + String(data.error).slice(0, 140));
        continue;
      }
      if (!Array.isArray(data.elements)) {
        failures.push(new URL(endpoint).host + ': unexpected payload');
        continue;
      }
      if (data.remark && !data.elements.length) {
        failures.push(new URL(endpoint).host + ': ' + String(data.remark));
        continue;
      }
      return { elements: data.elements, endpoint: new URL(endpoint).host };
    } catch (error: any) {
      failures.push(new URL(endpoint).host + ': ' + (error?.message || 'request failed'));
    }
  }
  throw Error(failures.length ? failures.join(' | ') : 'Overpass did not respond.');
}

export async function generateProspects(request: ProspectRequest, fetchImpl: typeof fetch = fetch): Promise<ProspectResult> {
  const logs: ProspectResult['logs'] = [];
  const geoResponse = await fetchImpl(geocodeUrl(request.place), { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!geoResponse.ok) throw Error('OpenStreetMap geocoding is unavailable right now (HTTP ' + geoResponse.status + ').');
  const places = (await geoResponse.json()) as any[];
  if (!places.length) throw new ValidationError(`Place not found: ${request.place}. Use a city with its country, for example "Austin, Texas".`);
  const lat = Number(places[0].lat),
    lon = Number(places[0].lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new ValidationError('Geocoding returned invalid coordinates.');
  logs.push({ level: 'info', message: `Geocoded "${request.place}" to ${lat.toFixed(4)}, ${lon.toFixed(4)}.` });

  const osmValues = categoryValues(request.categories);
  const seenIds = new Set<string>(),
    seenPhones = new Set<string>(),
    leads: ProspectLead[] = [];
  // Serverless functions have a hard wall-clock budget; stop expanding the
  // radius once it is spent and return whatever the batches collected.
  const deadline = Date.now() + 45000;
  let radiusKm = request.startRadiusKm,
    batches = 0;

  while (leads.length < request.sample && radiusKm <= request.maxRadiusKm && Date.now() < deadline) {
    batches++;
    const query = buildOverpassQuery(bboxFromCenter(lat, lon, radiusKm * 1000), !request.includeWithWebsite, osmValues);
    try {
      const outcome = await runOverpass(query, deadline, fetchImpl);
      const before = leads.length;
      leads.push(...parseOverpassElements(outcome.elements, request, seenIds, seenPhones));
      logs.push({ level: 'info', message: `${outcome.elements.length} elements scanned at ${radiusKm} km via ${outcome.endpoint}; ${leads.length - before} new leads (total ${leads.length}/${request.sample}).` });
    } catch (error: any) {
      logs.push({ level: 'error', message: `Overpass query at ${radiusKm} km failed: ${error.message}` });
      break;
    }
    if (leads.length >= request.sample || radiusKm >= request.maxRadiusKm) break;
    radiusKm = Math.min(radiusKm + 10, request.maxRadiusKm);
  }
  if (leads.length < request.sample && Date.now() >= deadline) logs.push({ level: 'info', message: 'Time budget reached; returning the leads collected so far.' });

  const result = leads.slice(0, request.sample);
  return {
    leads: result,
    stats: {
      requested: request.sample,
      returned: result.length,
      withPhone: result.filter((lead) => lead.phone).length,
      withEmail: result.filter((lead) => lead.email).length,
      withAddress: result.filter((lead) => lead.address).length,
      radiusKm,
      batches,
    },
    logs,
  };
}
