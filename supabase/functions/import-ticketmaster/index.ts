// Imports ticketed sports fixtures on the island of Ireland from Ticketmaster (including Universe listings)
// into the fixtures table. Runs inside Supabase. Needs two secrets: TICKETMASTER_KEY and IMPORT_SECRET.
// Call with the body {"secret": "<IMPORT_SECRET>"}. Add "dry": true to see what would be imported without saving.

// deno-lint-ignore no-explicit-any
declare const Deno: any;

type Json = Record<string, any>;

// Runs in two places: as a Supabase function (Deno) and from the daily collector (Node).
// deno-lint-ignore no-explicit-any
declare const process: any;
const env = (name: string): string | undefined => (typeof Deno !== 'undefined' ? Deno.env.get(name) : process.env[name]);

export interface ImportedFixture {
  sport_id: string;
  level: 'top' | 'local';
  competition: string;
  home_team: string | null;
  away_team: string | null;
  title: string | null;
  starts_at: string;
  ticketed: true;
  ticket_url: string;
  status: 'scheduled' | 'postponed' | 'cancelled';
  approval: 'approved';
  source: 'ticketmaster';
  source_ref: string;
  source_url: string;
  venue: { name: string; county: string; latitude: number; longitude: number };
}

const EVENT_SPORTS = new Set(['athletics', 'golf', 'horse-racing', 'boxing']);

/** Ticketmaster genre or sub-genre name, lower-cased, to our sport id. */
const GENRES: Record<string, string> = {
  hurling: 'hurling',
  camogie: 'camogie',
  'gaelic football': 'gaelic-football',
  'gaelic games': 'gaelic-football',
  'international rules': 'gaelic-football',
  gaa: 'gaelic-football',
  soccer: 'soccer',
  rugby: 'rugby',
  'rugby union': 'rugby',
  'rugby league': 'rugby',
  // Ticketmaster's "Hockey" is ice hockey; field hockey is named as such.
  hockey: 'ice-hockey',
  'ice hockey': 'ice-hockey',
  'field hockey': 'hockey',
  basketball: 'basketball',
  cricket: 'cricket',
  'athletic races': 'athletics',
  'track & field': 'athletics',
  athletics: 'athletics',
  golf: 'golf',
  'horse racing': 'horse-racing',
  equestrian: 'horse-racing',
  boxing: 'boxing',
};

/** Words in an event name that settle the sport whatever the genre says. */
const STRONG_HINTS: [RegExp, string][] = [
  [/\bcamogie\b/i, 'camogie'],
  [/\b(ladies football|lgfa)\b/i, 'ladies-football'],
  [/\bladies\b[^:]*\bfootball\b/i, 'ladies-football'],
  [/\bhurling\b/i, 'hurling'],
  [/\bfield hockey\b/i, 'hockey'],
];
/** Used only when the genre is one we do not recognise, as with listings created by clubs. */
const WEAK_HINTS: [RegExp, string][] = [
  // Championship codes such as SHC, JBFC and PIFC: optional "premier", a grade, an optional A to C, then the sport.
  [/\bp?[sijm][a-c]?hc\b/i, 'hurling'],
  [/\bp?[sijm][a-c]?fc\b/i, 'gaelic-football'],
  [/\b(gaelic football|gaa|football championship|football final)\b/i, 'gaelic-football'],
  [/\bsoccer\b/i, 'soccer'],
  [/\brugby\b/i, 'rugby'],
  [/\bbasketball\b/i, 'basketball'],
  [/\bcricket\b/i, 'cricket'],
  [/\bboxing\b/i, 'boxing'],
  [/\b(5k|10k|half marathon|marathon|road race|fun run)\b/i, 'athletics'],
  [/\b(racecourse|raceday|race day)\b/i, 'horse-racing'],
];
/**
 * Extra hints for listings created by clubs and county boards, tried last. There, a fixture called
 * "football" is Gaelic football unless it names itself as soccer.
 */
const CLUB_HINTS: [RegExp, string][] = [
  [/\b(fai|afc|fc|league of ireland|schoolboys?|schoolgirls?)\b/i, 'soccer'],
  [/\bladies\b/i, 'ladies-football'],
  [/\b(football|clg|gaels)\b/i, 'gaelic-football'],
];
const NOT_SPORT_SEGMENTS = new Set(['Music', 'Arts & Theatre', 'Film']);

export function sportFor(event: Json, clubListing = false): string | null {
  const c = (event.classifications ?? [])[0] ?? {};
  if (NOT_SPORT_SEGMENTS.has(c.segment?.name)) return null;
  const name = event.name ?? '';
  for (const [pattern, sport] of STRONG_HINTS) if (pattern.test(name)) return sport;
  for (const genre of [c.subGenre?.name, c.genre?.name]) {
    const sport = genre && GENRES[String(genre).toLowerCase()];
    if (sport) return sport;
  }
  for (const [pattern, sport] of WEAK_HINTS) if (pattern.test(name)) return sport;
  if (clubListing) for (const [pattern, sport] of CLUB_HINTS) if (pattern.test(name)) return sport;
  return null;
}

// Clubs also sell dinner dances, draws and camps through the same ticketing. Those are not fixtures.
const NOT_A_FIXTURE =
  /\b(dinner|dance|lotto|draw|raffle|membership|quiz|golf classic|camp|gala|awards?|social|concert|fundraiser|fundraising|training|registration|bingo|ball|night out|tour|coaching|course|workshop)\b/i;
const FIXTURE_WORDS = /\b(final|semi|quarter|championship|league|round|cup|shield|fixture|match|game|derby|meeting|races)\b/i;

// A lounge, suite, parking space or package sold beside a game. It has its own, earlier start time, so listing it would
// show the same game twice at two times. The game's own listing carries the tickets.
export const ADD_ON = /\b(lounge|hospitality|suite|vip|corporate|package|parking|car park|upgrade|pre[- ]?match (meal|dining)|dining)\b/i;

const TEAM_SPLIT = /\s+(?:v|vs|vs\.|v\.)\s+/i;

/** True when a club-created listing reads like a sporting fixture rather than a social event. */
export function looksLikeFixture(name: string): boolean {
  return !NOT_A_FIXTURE.test(name) && (TEAM_SPLIT.test(name) || FIXTURE_WORDS.test(name));
}

// Approximate centre of each county: a last resort when Ticketmaster does not name the county.
const COUNTIES: [string, number, number][] = [
  ['Antrim', 54.86, -6.28], ['Armagh', 54.3, -6.6], ['Carlow', 52.72, -6.83], ['Cavan', 53.98, -7.3],
  ['Clare', 52.86, -8.98], ['Cork', 51.97, -8.73], ['Derry', 54.93, -6.9], ['Donegal', 54.92, -7.95],
  ['Down', 54.35, -5.93], ['Dublin', 53.35, -6.27], ['Fermanagh', 54.35, -7.63], ['Galway', 53.35, -8.85],
  ['Kerry', 52.12, -9.7], ['Kildare', 53.2, -6.8], ['Kilkenny', 52.58, -7.22], ['Laois', 53.0, -7.4],
  ['Leitrim', 54.12, -8.0], ['Limerick', 52.5, -8.75], ['Longford', 53.73, -7.72], ['Louth', 53.9, -6.5],
  ['Mayo', 53.9, -9.3], ['Meath', 53.62, -6.7], ['Monaghan', 54.15, -6.95], ['Offaly', 53.23, -7.6],
  ['Roscommon', 53.75, -8.25], ['Sligo', 54.15, -8.6], ['Tipperary', 52.65, -7.9], ['Tyrone', 54.6, -7.2],
  ['Waterford', 52.2, -7.6], ['Westmeath', 53.53, -7.45], ['Wexford', 52.45, -6.6], ['Wicklow', 52.98, -6.4],
];
const COUNTY_NAMES = new Map(COUNTIES.map(([name]) => [name.toLowerCase(), name]));
COUNTY_NAMES.set('londonderry', 'Derry');
COUNTY_NAMES.set('belfast', 'Antrim');

export function countyFor(venue: Json, latitude: number, longitude: number): string {
  for (const raw of [venue.state?.name, venue.city?.name]) {
    const cleaned = String(raw ?? '').toLowerCase().replace(/^(co\.?|county)\s+/, '').trim();
    const match = COUNTY_NAMES.get(cleaned);
    if (match) return match;
  }
  let best = COUNTIES[0];
  let bestDistance = Infinity;
  for (const county of COUNTIES) {
    const d = (county[1] - latitude) ** 2 + ((county[2] - longitude) * 0.6) ** 2;
    if (d < bestDistance) [best, bestDistance] = [county, d];
  }
  return best[0];
}

/**
 * Splits "Nations Championship 2026 - Ireland v Fiji" into a competition and two teams.
 * Returns null for anything that is not exactly one fixture, such as "A v B & C v D".
 */
export function splitTeams(name: string): { competition: string; home: string; away: string } | null {
  const segments = name.split(/\s+[-–—]\s+|:\s+/).map((s) => s.trim()).filter(Boolean);
  const pairs = segments.map((s) => s.split(TEAM_SPLIT).map((p) => p.trim()));
  const matches = pairs.map((p, i) => (p.length === 2 && p[0] && p[1] ? i : -1)).filter((i) => i >= 0);
  if (matches.length !== 1 || pairs.some((p) => p.length > 2)) return null;
  const at = matches[0];
  return {
    competition: segments.filter((_, i) => i !== at).join(' - '),
    home: pairs[at][0],
    away: pairs[at][1],
  };
}

// Sellers also list passes, multi-game packs, gift cards and hospitality add-ons. Those are not fixtures.
const NOT_ONE_FIXTURE =
  /\b(gift card|voucher|game pass|\d+ day pass|season tickets?|game pack|pack|package|bundle|membership|hospitality|share a suite|parking)\b/i;

// Ticketmaster's stand-in for "no ground given", pinned in Dublin city centre. Season tickets and whole rounds are sold there.
const NOT_A_GROUND = /\bgeneric venue\b/i;

// One day sold as several kinds of ticket: "Dublin Horse Show 2027 - Seated Tickets" and "- General Admission Tickets".
const TICKET_KIND = /\s+[-–—]\s+(seated|standing|general admission|reserved seating)( tickets?)?$/i;

const tidy = (text: unknown) => String(text ?? '').replace(/\s+/g, ' ').trim();

/** Converts one Ticketmaster event, or says why it was skipped. */
// Sports figures also tour theatres; those shows are tagged as sport but are not fixtures.
const TALK_SHOW = /\b(an? (audience|evening|night|afternoon) with|in conversation|q\s?(&|and)\s?a|live on stage|book tour|podcast live)\b/i;

export function mapEvent(event: Json, level: 'top' | 'local' = 'top'): { fixture: ImportedFixture } | { skipped: string } {
  const name = tidy(event.name);
  if (NOT_ONE_FIXTURE.test(name)) return { skipped: 'a pass, pack or gift card, not a fixture' };
  if (TALK_SHOW.test(name)) return { skipped: 'a talk or stage show, not a fixture' };
  if (ADD_ON.test(name)) return { skipped: 'hospitality or an add-on to a game, not the game itself' };
  const sport = sportFor(event, level === 'local');
  if (!sport) {
    const c = (event.classifications ?? [])[0] ?? {};
    return { skipped: `sport not covered: ${c.genre?.name ?? 'unknown'} / ${c.subGenre?.name ?? 'unknown'}` };
  }
  const start = event.dates?.start ?? {};
  if (!start.dateTime || start.dateTBD || start.dateTBA || start.timeTBA) return { skipped: 'no confirmed start time' };
  const venue = (event._embedded?.venues ?? [])[0];
  if (NOT_A_GROUND.test(venue?.name ?? '')) return { skipped: 'no real ground given, so not one fixture' };
  const latitude = Number(venue?.location?.latitude);
  const longitude = Number(venue?.location?.longitude);
  const venueName = tidy(venue?.name);
  if (!venueName || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return { skipped: 'venue has no map position' };
  if (latitude < 51 || latitude > 56 || longitude < -11 || longitude > -5.4) return { skipped: 'outside Ireland' };
  if (!event.url || !/^https?:\/\//i.test(event.url)) return { skipped: 'no ticket link' };

  const code = event.dates?.status?.code;
  const teams = EVENT_SPORTS.has(sport) ? null : splitTeams(name);
  return {
    fixture: {
      sport_id: sport,
      level,
      competition: teams?.competition ?? '',
      home_team: teams ? teams.home : null,
      away_team: teams ? teams.away : null,
      title: teams ? null : name.replace(TICKET_KIND, ''),
      starts_at: new Date(start.dateTime).toISOString(),
      ticketed: true,
      ticket_url: event.url,
      status: code === 'cancelled' ? 'cancelled' : code === 'postponed' ? 'postponed' : 'scheduled',
      approval: 'approved',
      source: 'ticketmaster',
      source_ref: event.id,
      source_url: event.url,
      venue: { name: venueName, county: countyFor(venue, latitude, longitude), latitude, longitude },
    },
  };
}

// Words searched for on Universe. A listing only has to match one.
const UNIVERSE_KEYWORDS = [
  'GAA', 'LGFA', 'football', 'hurling', 'camogie', 'championship', 'final', 'league', 'cup',
  'rugby', 'soccer', 'basketball', 'hockey', 'cricket', 'boxing',
];

// The Republic by country code, and Northern Ireland by distance from mid-Ulster (it is listed under GB).
const AREAS = ['countryCode=IE', 'latlong=54.62,-6.7&radius=85&unit=km'];

async function fetchEvents(key: string, filter: string, errors: string[]): Promise<Json[]> {
  const events = new Map<string, Json>();
  const from = new Date().toISOString().slice(0, 19) + 'Z';
  for (const area of AREAS) {
    for (let page = 0; page < 5; page++) {
      const url =
        `https://app.ticketmaster.com/discovery/v2/events.json?apikey=${encodeURIComponent(key)}` +
        `&${filter}&${area}&startDateTime=${from}&sort=date,asc&size=200&page=${page}`;
      // Ticketmaster allows five requests a second; stay well under it.
      await new Promise((r) => setTimeout(r, Number(env('IMPORT_DELAY_MS') ?? 220)));
      const res = await fetch(url);
      if (!res.ok) {
        // One failed search should not lose the others.
        errors.push(`${filter} ${area} page ${page}: Ticketmaster answered ${res.status}: ${(await res.text()).slice(0, 160)}`);
        break;
      }
      const body = await res.json();
      for (const e of body._embedded?.events ?? []) events.set(e.id, e);
      const pages = body.page?.totalPages ?? 1;
      if (page === 4 && pages > 5) errors.push(`${filter} ${area}: more than 1,000 listings, only the soonest 1,000 were read`);
      if (page + 1 >= pages) break;
    }
  }
  return [...events.values()];
}

async function db(path: string, body: unknown, prefer: string): Promise<Json[]> {
  const base = env('SUPABASE_URL');
  const key = env('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const res = await fetch(`${base}/rest/v1/${path}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: prefer },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Database answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

/**
 * Removes upcoming imported fixtures that this run did not see again, so listings withdrawn by the
 * seller disappear. Every fixture just saved has a fresh updated_at, so anything older is stale.
 */
async function removeStale(runStarted: string): Promise<number> {
  const base = env('SUPABASE_URL');
  const key = env('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  // Two minutes of slack, in case this function's clock and the database's differ slightly.
  const cutoff = new Date(new Date(runStarted).getTime() - 120_000).toISOString();
  const filter = `source=eq.ticketmaster&updated_at=lt.${encodeURIComponent(cutoff)}&starts_at=gt.${encodeURIComponent(runStarted)}`;
  const res = await fetch(`${base}/rest/v1/fixtures?${filter}`, {
    method: 'DELETE',
    headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: 'return=representation' },
  });
  if (!res.ok) throw new Error(`Database answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()).length;
}


/**
 * A venue is a name, a county and a place: its position in thousandths of a degree, cut (not rounded), so two grounds
 * that share a name stay two venues (migration 0005). Matches the database's generated "place" column exactly.
 */
const roundCoord = (n: number) => Number(Number(n).toFixed(5));
const placeOf = (lat: number, lon: number) => {
  const cut = (n: number) => String(parseInt(roundCoord(n).toFixed(5).replace('.', '').slice(0, -2), 10));
  return `${cut(lat)},${cut(lon)}`;
};

type Venue = ImportedFixture['venue'];

/** Saves the venues and returns each fixture's venue id. Falls back to the old name-and-county key until migration 0005 is run. */
async function saveVenues(fixtures: ImportedFixture[]): Promise<(f: ImportedFixture) => string | undefined> {
  const at = (v: Venue): Venue => ({ ...v, latitude: roundCoord(v.latitude), longitude: roundCoord(v.longitude) });
  const newKey = (v: Venue) => `${v.name}|${v.county}|${placeOf(v.latitude, v.longitude)}`;
  const oldKey = (v: Venue) => `${v.name}|${v.county}`;
  const rows = (key: (v: Venue) => string) => new Map(fixtures.map((f) => [key(at(f.venue)), at(f.venue)]));
  const prefer = 'resolution=merge-duplicates,return=representation';
  try {
    const saved = await db('venues?on_conflict=name,county,place', [...rows(newKey).values()], prefer);
    const ids = new Map(saved.map((v) => [`${v.name}|${v.county}|${v.place ?? placeOf(v.latitude, v.longitude)}`, v.id]));
    return (f) => ids.get(newKey(at(f.venue)));
  } catch (e) {
    if (!/42703|42P10|no unique or exclusion constraint|venues\.place/i.test(String((e as Error).message))) throw e;
    const saved = await db('venues?on_conflict=name,county', [...rows(oldKey).values()], prefer);
    const ids = new Map(saved.map((v) => [oldKey(v as Venue), v.id]));
    return (f) => ids.get(oldKey(f.venue));
  }
}

async function save(fixtures: ImportedFixture[]): Promise<number> {
  if (fixtures.length === 0) return 0;
  const venueId = await saveVenues(fixtures);
  const rows = fixtures.map(({ venue, ...rest }) => ({ ...rest, venue_id: venueId({ venue } as ImportedFixture) }));
  const written = await db('fixtures?on_conflict=source,source_ref', rows, 'resolution=merge-duplicates,return=representation');
  return written.length;
}

const describe = (f: ImportedFixture) => ({
  what: f.title ?? `${f.home_team} v ${f.away_team}`,
  competition: f.competition || undefined,
  sport: f.sport_id,
  when: f.starts_at,
  where: `${f.venue.name}, ${f.venue.county}`,
});

/** The same titled event at the same place and minute, sold as two kinds of ticket, is one event. The lowest id is kept, so it does not flip between runs. */
export function oncePerEvent(fixtures: ImportedFixture[]): ImportedFixture[] {
  const kept = new Map<string, ImportedFixture>();
  for (const f of [...fixtures].sort((a, b) => (a.source_ref < b.source_ref ? -1 : 1))) {
    const key = f.title ? `${f.title.toLowerCase()}|${f.starts_at}|${f.venue.name}` : f.source_ref;
    if (!kept.has(key)) kept.set(key, f);
  }
  const once = new Set(kept.values());
  return fixtures.filter((f) => once.has(f));
}

/** Runs the whole import and returns the report. */
/**
 * @param options.knownGround our own position for the ground a fixture names, or null. Ticketmaster's can be wrong: it put
 *   Armagh's Athletic Grounds in Belfast.
 * @param options.alreadyListed called for each fixture found. When another source already lists the same game, the caller
 *   returns true (after taking the ticket link for its own copy), and this copy is not saved, so the game shows once.
 */
export async function runImport(key: string, dry: boolean, options: { alreadyListed?: (f: ImportedFixture) => boolean; knownGround?: (f: ImportedFixture) => { latitude: number; longitude: number } | null } = {}): Promise<Json> {
  const runStarted = new Date().toISOString();
  const errors: string[] = [];
  const fixtures = new Map<string, ImportedFixture>();
  const skipped: Record<string, { count: number; examples: string[] }> = {};
  const skip = (reason: string, name: string) => {
    const entry = (skipped[reason] ??= { count: 0, examples: [] });
    entry.count++;
    if (entry.examples.length < 5) entry.examples.push(name);
  };

  // Pass 1: everything Ticketmaster tags as sport, from its own listings and Universe's.
  const tagged = await fetchEvents(key, 'classificationName=sports&source=ticketmaster,universe', errors);
  for (const event of tagged) {
    const result = mapEvent(event);
    if ('fixture' in result) fixtures.set(event.id, result.fixture);
    else skip(result.skipped, event.name);
  }

  // Pass 2: Universe, which is where clubs and county boards list. It holds thousands of unrelated
  // listings, so search it by sporting words instead of reading everything.
  const universe = new Map<string, Json>();
  const byKeyword: Record<string, number> = {};
  for (const keyword of UNIVERSE_KEYWORDS) {
    const hits = await fetchEvents(key, `source=universe&keyword=${encodeURIComponent(keyword)}`, errors);
    byKeyword[keyword] = hits.length;
    for (const e of hits) universe.set(e.id, e);
  }
  const taggedIds = new Set(tagged.map((t) => t.id));
  const universeFixtures: ImportedFixture[] = [];
  const unknownSport = new Set<string>();
  const otherReasons: Record<string, number> = {};
  let notFixtures = 0;
  for (const event of universe.values()) {
    if (taggedIds.has(event.id)) continue;
    if (!looksLikeFixture(event.name ?? '')) {
      notFixtures++;
      continue;
    }
    const result = mapEvent(event, 'local');
    if ('fixture' in result) {
      fixtures.set(event.id, result.fixture);
      universeFixtures.push(result.fixture);
    } else if (result.skipped.startsWith('sport not covered')) {
      unknownSport.add(event.name);
    } else {
      otherReasons[result.skipped] = (otherReasons[result.skipped] ?? 0) + 1;
    }
  }

  const everyOne = oncePerEvent([...fixtures.values()]);
  for (const f of everyOne) {
    const ours = options.knownGround?.(f);
    if (ours) f.venue = { ...f.venue, latitude: ours.latitude, longitude: ours.longitude };
  }
  const all = options.alreadyListed ? everyOne.filter((f) => !options.alreadyListed!(f)) : everyOne;
  const listedElsewhere = everyOne.length - all.length;
  const bySport: Record<string, number> = {};
  for (const f of all) bySport[f.sport_id] = (bySport[f.sport_id] ?? 0) + 1;
  const saved = dry ? 0 : await save(all);
  // Only tidy up after a clean, non-empty run: a failed search must not wipe good fixtures.
  const removed = !dry && errors.length === 0 && saved > 0 ? await removeStale(runStarted) : 0;
  return {
    dryRun: dry,
    found: tagged.length,
    importable: all.length,
    listedByAnotherSource: listedElsewhere,
    saved,
    removedAsNoLongerListed: removed,
    bySport,
    skipped,
    universe: {
      found: universe.size,
      byKeyword,
      importable: universeFixtures.length,
      examples: universeFixtures.slice(0, 25).map(describe),
      ignoredAsNotFixtures: notFixtures,
      fixtureLikeButSportUnknown: [...unknownSport].slice(0, 40),
      skippedForOtherReasons: otherReasons,
    },
    errors,
    examples: all.slice(0, 8).map(describe),
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body, null, 2), { status, headers: { 'Content-Type': 'application/json' } });

if (typeof Deno !== 'undefined') {
  Deno.serve(async (req: Request) => {
    const secret = (env('IMPORT_SECRET') ?? '').trim();
    // The phrase may come as a header (for the scheduler) or in the JSON body (easier from the dashboard).
    const body: Json = await req.json().catch(() => ({}));
    const given = String(req.headers.get('x-import-secret') ?? body?.secret ?? '').trim();
    if (!secret) return json({ error: 'IMPORT_SECRET is not set. Add it under Edge Functions > Secrets, then send again.' }, 500);
    if (!given) return json({ error: 'No secret arrived. Send a body like {"secret": "your phrase", "dry": true}.' }, 401);
    if (given !== secret) {
      return json({ error: `The secret sent (${given.length} characters) does not match IMPORT_SECRET.` }, 401);
    }
    const key = env('TICKETMASTER_KEY');
    if (!key) return json({ error: 'TICKETMASTER_KEY secret is not set' }, 500);
    const dry = new URL(req.url).searchParams.has('dry') || body?.dry === true || body?.dry === 1;
    try {
      return json(await runImport(key, dry));
    } catch (e) {
      return json({ error: String((e as Error).message ?? e) }, 502);
    }
  });
}
