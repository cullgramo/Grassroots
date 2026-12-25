// Reads every public-page source, places each fixture on the map from the grounds directory, and works out
// what is ready to save. Shared by make-sql.mjs (writes a SQL file) and run.mjs (saves straight to the database).
import { readFileSync } from 'node:fs';
import { SOURCES, collect } from '../look.mjs';
import { homeGroundKey, loadGrounds, slotFor } from './grounds.mjs';
import { countyGround } from './county-grounds.mjs';
import { COUNTIES, countyFor } from '../../data/counties.ts';
import { irishTimeToIso, norm } from './util.mjs';

const words = (t) => norm(t).split(' ').filter((w) => w.length >= 5);

let clubAliases;
/** Other names for a club, from clubs.json entries that list `aliases`, as normalised name -> the club's normalised name. */
function aliasMap() {
  if (!clubAliases) {
    clubAliases = new Map();
    try {
      const { clubs = [] } = JSON.parse(readFileSync(new URL('../clubs.json', import.meta.url), 'utf8'));
      for (const c of clubs) for (const a of c.aliases ?? []) clubAliases.set(teamKey(a, null), teamKey(c.name, null));
    } catch { /* no club list: names are compared as written */ }
  }
  return clubAliases;
}

/**
 * A team's name as compared between sources: "Dr. Crokes (Kerry)" and "Dr Crokes GAA" are the same side. The
 * county in brackets (provincial lists add it) and a trailing GAA/CLG/club word are dropped; a club's other
 * names (clubs.json `aliases`) become its main one.
 */
export function teamKey(name, aliases = aliasMap()) {
  const key = norm(String(name ?? '').replace(/\([^)]*\)/g, ' ')).replace(/( (gaa|clg|gac|club|gaa club))+$/, '').trim();
  return aliases?.get(key) ?? key;
}

/** The same game from any source: sport, day, the two sides in either order, and the category. */
export function gameKey(f, aliases) {
  const sides = [teamKey(f.home ?? f.title, aliases), teamKey(f.away ?? '', aliases)].sort();
  return `${f.sport}|${f.date}|${sides[0]}|${sides[1]}|${f.category ?? ''}`;
}

/**
 * @param {{ existing?: object[], sources?: Record<string, any>, grounds?: Record<string, any>, now?: Date }} [options]
 *   existing: fixtures already in the database (for hand-loaded copies to replace); sources and grounds can be swapped in tests.
 * @returns fixtures ready to save, fixtures left out (with the reason), per-source lists of every ref still listed
 *   (`live`: only for sources whose pages were all read), page problems, and the ids of hand-loaded fixtures to replace.
 *   `unplaced`: games that cannot be put on the map, to be listed without a position. They are in `leftOut` as well, so
 *   the report still says which grounds to place.
 */
// A county board's page is mostly its own clubs playing at home. A bare village name ("Adamstown", "Castletown")
// is not unique across a province, so when the directory put one in another county than the board's, and nothing
// checked it by hand, it is held for checking instead of guessed. A named park or ground is not affected.
const HOME_COUNTY_BOARDS = new Set(['county-gaa', 'cork-gaa', 'waterford-gaa']);
const CHECKED = /^(checked by hand|coordinates|address supplied|postcode|home club search, address matches)/i;
// Guards that apply to every source, whatever its own reader lets through. A wrong fixture is worse than a missing one.
// A side that is not a team yet: a bye, or the winner of a game still to be played.
const NOT_A_TEAM = /^(bye|tbc|tba|tbd|to be (confirmed|decided)|team\s*[12]|(winners?|losers?|runners?[- ]up)(\s+(of|sf|qf|semi|quarter|final|game|match|group|pool|tie|round)\b.*|\s+\S{0,2}\d.*)?)$/i;
// A knockout slot written out in full, as water polo does: "S/F 1 - Winner Grp A", "R/up Grp B", "Loser QF2".
const KNOCKOUT_SLOT = /\b(winners?|losers?|r\/up|runners?[- ]?up)\s+(of\s+)?(grp|group|pool|s\/?f|q\/?f|semi|quarter|game|match|tie)\b/i;
// A ground that is not a ground yet ("Venue TBC"). Some feeds give one shared placeholder record, with a map position.
const NOT_A_GROUND = /^(venue\s*)?(tbc|tba|tbd|to be (confirmed|decided|announced))$|\b(venue|ground|pitch)\s+(tbc|tba|tbd)\b/i;
const NEUTRAL = /\bfinals?\b|\bsemi/i;
// The four provincial councils' own sources, and what counts as a county board's source.
const PROVINCIAL_COUNCILS = new Set(['munster-gaa', 'leinster-gaa', 'ulster-gaa', 'connacht-gaa']);
const isCountyBoard = (key) => key === 'county-gaa' || (/-gaa$/.test(key) && !PROVINCIAL_COUNCILS.has(key));
const NAMES_A_PROVINCE = /\b(munster|leinster|ulster|connacht)\b/i;
const SAME_PITCH_KM = 0.5;
const kmApart = (a, b) => Math.hypot((a.latitude - b.latitude) * 111.2, (a.longitude - b.longitude) * 111.2 * Math.cos((a.latitude * Math.PI) / 180));
// A named ground outside Ireland (Leinster at Vilamoura, a county side at Ruislip). It can never be placed on our map, and
// "not on the map yet" would be wrong, so it is not listed either. Only the places sources have named so far.
const ABROAD = /\b(portugal|spain|france|italy|england|scotland|wales|london|ruislip|manchester|birmingham|glasgow|edinburgh|cardiff|new york|usa)\b/i;
// Entries on an events calendar that are not something to go and watch.
const NOT_AN_EVENT = /\b(awards?|agm|congress|conference|webinar|workshop|seminar|course|board meeting|training|camp)\b/i;
/** The county a source says a game belongs to, if it says one. Never worked out from the teams' names. */
const countyOf = (f) => [f.countyHint, f.county, f.area].find((c) => COUNTIES.includes(c)) ?? null;
const isBareName = (venue) => !venue.includes(',') && venue.trim().split(/\s+/).length <= 2 && !/park|p[aá]irc|gaa|gac|club|field|grounds|college|school|university/i.test(venue);

export async function gather({ existing = [], sources = SOURCES, grounds = loadGrounds(), now = new Date() } = {}) {
  const fixtures = [];
  const leftOut = [];
  const replaced = new Set();
  const live = {};
  const problems = {};
  const found = {};
  // The same game can be listed by two sources (a national list and a provincial one); the first copy is kept.
  const seen = new Set();
  // Games with no ground, or one the directory does not hold: looked at once every source has been read.
  const waiting = [];
  // A held source (`hold` on the source) is collected and saved hidden: its fixtures are not shown in the app until the
  // owner publishes it. Held sources are read last, so a held copy of a game can never displace a published one.
  const ordered = Object.entries(sources).sort((a, b) => Number(Boolean(a[1].hold)) - Number(Boolean(b[1].hold)));
  for (const [key, source] of ordered) {
    const held = Boolean(source.hold);
    const { upcoming, problems: pageProblems } = await collect(source, now);
    found[key] = upcoming.length;
    if (pageProblems.length) problems[key] = pageProblems;
    // Only tidy away a source's old fixtures when every one of its pages was read.
    if (pageProblems.length === 0 && upcoming.length > 0) live[key] = [];
    for (const f of upcoming) {
      const leave = (reason) => leftOut.push({ source: source.name, date: f.date, time: f.time ?? '', home: f.home, away: f.away, title: f.title, venue: f.venue, area: f.area, sport: f.sport, competition: f.competition ?? '', countyHint: f.countyHint ?? '', reason });
      if ([f.home, f.away].some((t) => t != null && (NOT_A_TEAM.test(String(t).trim()) || KNOCKOUT_SLOT.test(String(t))))) { leave('Not a fixture yet (a bye, or a side still to be decided)'); continue; }
      // No games are played in Ireland on Christmas Day; a source that lists one is parking a postponed game there.
      if (/-12-25$/.test(f.date ?? '')) { leave('Placeholder date (25 December)'); continue; }
      if (f.venue && NOT_A_GROUND.test(f.venue.trim())) { f.venue = ''; f.latitude = null; f.longitude = null; }
      const wait = () => {
        // `needsGround` on a source, a held source, and a ground abroad: not listed unless the ground is known.
        if (held || source.needsGround || ABROAD.test(f.venue ?? '')) return;
        if (!(f.home && f.away) && NOT_AN_EVENT.test(f.title ?? '')) return;
        waiting.push({ ...f, source: key, ref: `${key}-${f.ref}`, startsAt: f.startsAt ?? irishTimeToIso(f.date, f.time ?? '12:00'), timeKnown: Boolean(f.startsAt || f.time), ground: null, groundName: f.venue || null, groundCounty: countyOf(f) });
      };
      // A home-and-away league that gives no ground: the home club's own ground is used, if the directory holds it,
      // and the fixture is marked as not confirmed. Never for a final or semi-final, which may be on neutral ground.
      let homeGround = null;
      if (!f.venue) {
        const k = source.homeGrounds && f.home && !NEUTRAL.test(f.competition ?? '') ? homeGroundKey(f) : null;
        homeGround = k ? grounds[k] ?? null : null;
        if (!homeGround) { leave(k ? 'No ground given (the home club\'s ground is not in the directory yet)' : 'No ground given'); wait(); continue; }
      }
      // A fixture with a day but no time is still shown, marked "Time TBC" and stored at midday.
      const timeKnown = Boolean(f.startsAt || f.time);
      const found_ = homeGround ?? grounds[slotFor(f, grounds)] ?? countyGround(f) ?? (f.latitude != null ? { name: f.venue, county: f.county, latitude: f.latitude, longitude: f.longitude } : null);
      if (!found_) { leave('Ground not placed on the map yet'); wait(); continue; }
      // Every ground needs a county; if the map did not name one, the nearest county is used.
      const ground = { ...found_, county: found_.county || countyFor([], found_.latitude, found_.longitude) };
      if (HOME_COUNTY_BOARDS.has(key) && f.countyHint && ground.county !== f.countyHint && isBareName(f.venue) && !CHECKED.test(found_.how ?? '')) { leave(`Ground not placed on the map yet (the directory put it in ${ground.county}, outside ${f.countyHint}, so it needs checking)`); wait(); continue; }
      // The category is part of the key: the same two clubs meet on the same day in a men's and a women's league.
      const game = gameKey(f);
      if (seen.has(game)) { leave('Already listed by another source'); continue; }
      seen.add(game);
      const startsAt = f.startsAt ?? irishTimeToIso(f.date, f.time ?? '12:00');
      const ref = `${key}-${f.ref}`;
      live[key]?.push(ref);
      for (const e of held ? [] : existing) {
        if (e.source !== 'admin' || e.sport_id !== f.sport || e.starts_at.slice(0, 10) !== startsAt.slice(0, 10)) continue;
        const theirs = [...words(e.home_team ?? ''), ...words(e.away_team ?? '')];
        const shares = (t) => words(t ?? '').some((w) => theirs.includes(w));
        const both = shares(f.home ?? f.title) && shares(f.away ?? f.title);
        // One side matching is enough when the two start at the same minute: a hand-entered "Aghada v Gaultier" and
        // a council's "Áth Fhada v Gaultier" are one game, and Irish spellings defeat a match on both sides.
        const sameStart = Date.parse(e.starts_at) === Date.parse(startsAt);
        if (both || (sameStart && (shares(f.home) || shares(f.away)))) replaced.add(e.source_ref);
      }
      fixtures.push({ ...f, source: key, ref, startsAt, ground, timeKnown, venueConfirmed: !homeGround, held });
    }
  }
  // A county board often relays a provincial championship game on its own page, with the clubs written differently
  // (in Irish, or without the county), so the two do not look like one game by name. The same sport, the same start
  // and the same ground as the provincial council's own listing is the same game; the council's version is kept.
  const council = fixtures.filter((f) => PROVINCIAL_COUNCILS.has(f.source));
  const kept = fixtures.filter((f) => {
    if (!isCountyBoard(f.source) || !NAMES_A_PROVINCE.test(f.competition ?? '')) return true;
    const relayed = council.some((p) => p.sport === f.sport && Date.parse(p.startsAt) === Date.parse(f.startsAt) && kmApart(p.ground, f.ground) <= SAME_PITCH_KM);
    if (!relayed) return true;
    leftOut.push({ source: sources[f.source]?.name ?? f.source, date: f.date, time: f.time ?? '', home: f.home, away: f.away, title: f.title, venue: f.venue, area: f.area, sport: f.sport, competition: f.competition ?? '', countyHint: f.countyHint ?? '', reason: 'Already listed by another source' });
    if (live[f.source]) live[f.source] = live[f.source].filter((r) => r !== f.ref);
    return false;
  });
  // A copy with a ground always wins, from any source; so does one entered by hand. Between two copies without a ground,
  // the one that names its county is kept, since only that one can be shown on a county's page.
  // Known gap: a stored game of a source that failed today is not compared, so it can show twice until the next run.
  const byHand = existing.filter((e) => e.source === 'admin').map((e) => ({ ...storedAsFixtures([e])[0], source: 'admin' }));
  const unplaced = [];
  for (const f of waiting.sort((a, b) => Number(!a.groundCounty) - Number(!b.groundCounty))) {
    const game = gameKey(f);
    if (seen.has(game) || [...kept, ...byHand, ...unplaced].some((g) => sameGame(g, f))) continue;
    seen.add(game);
    live[f.source]?.push(f.ref);
    unplaced.push(f);
  }
  return { fixtures: kept, unplaced, leftOut, live, problems, found, replaced };
}

// Words that say what kind of side it is, not which side: they must not make two different games look like one.
const SIDE_GENERIC = new Set(['rugby', 'football', 'hurling', 'camogie', 'hockey', 'club', 'united', 'city', 'town', 'rovers', 'celtic', 'athletic', 'ladies', 'women', 'womens', 'mens', 'senior', 'junior', 'giants', 'university', 'college']);
const sideWords = (t) => { const all = norm(t ?? '').split(' ').filter((w) => w.length >= 4); const own = all.filter((w) => !SIDE_GENERIC.has(w)); return own.length ? own : all; };
const sameSide = (a, b) => { const theirs = sideWords(b); return sideWords(a).some((w) => theirs.includes(w)); };
const irishDay = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Dublin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

/** Our own position for the county ground a Ticketmaster listing names, or null: Ticketmaster's own can be miles out. */
export const ticketGround = (t) => countyGround({ sport: t.sport_id, venue: `${t.venue.name}, ${t.venue.county}` });

const FINALS_DAY = /\bfinals day\b/i;
/** The games a title such as "Dublin V Down & Meath V Roscommon - Allianz League" names, as [home, away] pairs; [] if it is not that. */
function gamesInTitle(title) {
  const part = title.split(/\s+[-–—]\s+|:\s+/).find((s) => s.includes('&') && /\sv\s/i.test(s));
  const games = (part ?? '').split('&').map((g) => g.trim().split(/\s+vs?\.?\s+/i));
  return games.length > 1 && games.every((g) => g.length === 2) ? games : [];
}

/**
 * Whether two sources' copies are one game though the names are written differently: the same sport and start with both
 * sides alike, or a county board relaying a provincial game with one side in Irish. Within one source, two games are
 * two games ("Birr A v Coolderry A" and "Birr B v Coolderry B" at the same time).
 */
function sameGame(a, b) {
  if (a.source === b.source || a.sport !== b.sport || !a.home || !a.away || !b.home || !b.away) return false;
  if (irishDay(a.startsAt) !== irishDay(b.startsAt) || (a.category && b.category && a.category !== b.category)) return false;
  const sameStart = Date.parse(a.startsAt) === Date.parse(b.startsAt);
  const bothSides = (sameSide(a.home, b.home) && sameSide(a.away, b.away)) || (sameSide(a.home, b.away) && sameSide(a.away, b.home));
  if (bothSides && (sameStart || !a.timeKnown || !b.timeKnown)) return true;
  const relayed = [a, b].some((f) => PROVINCIAL_COUNCILS.has(f.source)) && [a, b].some((f) => isCountyBoard(f.source) && NAMES_A_PROVINCE.test(f.competition ?? ''));
  return relayed && sameStart && a.timeKnown && (sameSide(a.home, b.home) || sameSide(a.away, b.away));
}

/**
 * Finds, among fixtures from `gather`, the game or games a Ticketmaster listing sells: same sport, same day in Ireland, and
 *  - the same two sides in either order, starting within three hours of each other (when both give a time); or
 *  - one side the same, at the same ground and minute (the other is written differently: "Section Paloise" is Pau); or
 *  - for one ticket to several games, every game its title names, or, for a "Finals Day", two or more games at that ground.
 * When found, those fixtures take the listing's ticket link, so each game is shown once and its tickets are still there.
 * A listing with any game we do not have is kept, so no game is lost.
 * @returns a function for runImport's `alreadyListed`.
 */
export function ticketMatcher(fixtures) {
  const byDay = new Map();
  for (const f of fixtures) {
    // A held fixture is hidden, so it must not stand in for a ticket listing that would otherwise be shown.
    if (!f.home || !f.away || f.held) continue;
    const k = `${f.sport}|${irishDay(f.startsAt)}`;
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(f);
  }
  const samePair = (f, home, away) => (sameSide(f.home, home) && sameSide(f.away, away)) || (sameSide(f.home, away) && sameSide(f.away, home));
  const sameGround = (f, t) => Boolean(f.ground && t.venue) && kmApart(f.ground, t.venue) <= SAME_PITCH_KM;
  const gamesSold = (t) => {
    const that = byDay.get(`${t.sport_id}|${irishDay(t.starts_at)}`) ?? [];
    if (t.home_team && t.away_team) {
      const hoursApart = (f) => Math.abs(new Date(f.startsAt) - new Date(t.starts_at)) / 3_600_000;
      const hit = that.find((f) => samePair(f, t.home_team, t.away_team) && (!f.timeKnown || hoursApart(f) <= 3))
        ?? that.find((f) => f.timeKnown && hoursApart(f) === 0 && sameGround(f, t) && [f.home, f.away].some((s) => sameSide(s, t.home_team) || sameSide(s, t.away_team)));
      return hit ? [hit] : [];
    }
    const named = gamesInTitle(t.title ?? '').map(([home, away]) => that.find((f) => samePair(f, home, away)));
    if (named.length) return named.every(Boolean) ? named : [];
    const there = FINALS_DAY.test(t.title ?? '') ? that.filter((f) => sameGround(f, t)) : [];
    return there.length > 1 ? there : [];
  };
  return (t) => {
    const hits = gamesSold(t);
    // Our copy has no ground (`unplaced` from gather) and Ticketmaster's has: theirs is shown and ours is dropped.
    const noGround = hits.filter((f) => f.ground === null);
    for (const f of noGround) f.superseded = true;
    if (noGround.length) return false;
    for (const hit of hits) if ((!hit.ticketUrl || hit.ticketUrlGeneral) && t.ticket_url) { hit.ticketUrl = t.ticket_url; hit.ticketUrlGeneral = false; }
    return hits.length > 0;
  };
}

/**
 * The sources whose pages were not all read in this run, or that gave nothing. Their fixtures already in the database
 * stay on show (nothing is tidied away for a source that was not fully read), so they still count as "already listed".
 */
export const notReadThisRun = (gathered) => Object.keys(gathered.found).filter((key) => !(key in gathered.live));

/**
 * Stored fixtures in the shape `ticketMatcher` reads. On 20 Nov 2026 the Belfast Giants' site failed for one run; its
 * 24 games were not among the fixtures read, so Ticketmaster's copies were not recognised and showed as second listings
 * until the next run. Giving the matcher the stored games of any source that could not be read prevents that.
 */
export const storedAsFixtures = (rows) => rows.map((r) => ({ sport: r.sport_id, home: r.home_team, away: r.away_team, startsAt: r.starts_at, timeKnown: r.time_known !== false, ticketUrl: r.ticket_url ?? null }));

/** The database row for a fixture from `gather`, without its venue (the caller adds venue_id). */
export function toRow(f) {
  return {
    sport_id: f.sport, level: f.level, category: f.category ?? null, competition: f.competition ?? null,
    home_team: f.home ?? null, away_team: f.away ?? null, title: f.title ?? null, time_known: f.timeKnown,
    venue_confirmed: f.venueConfirmed !== false,
    starts_at: f.startsAt, ticketed: Boolean(f.ticketUrl), ticket_url: f.ticketUrl ?? null,
    // 'pending' rows are hidden by the database's own rule: the public can read approved fixtures only.
    status: f.status ?? 'scheduled', approval: f.held ? 'pending' : 'approved', source: f.source, source_ref: f.ref, source_url: f.url ?? null,
  };
}

/** Grounds the readers saw but the directory cannot place, with how many fixtures each holds, biggest first. */
export function unplacedGrounds(leftOut) {
  const counts = new Map();
  for (const r of leftOut) {
    if (!r.reason.startsWith('Ground not placed on the map yet')) continue;
    const k = `${r.venue} (${r.source})`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}

/** Why fixtures were left out, with how many for each reason, biggest first. The reason's detail in brackets is dropped. */
export function leftOutReasons(leftOut) {
  const counts = new Map();
  for (const r of leftOut) {
    const k = r.reason.replace(/ \(.*\)$/, '');
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}
