// What each web page tells Google and chat apps about itself: its title, description and address.
// One place for the wording, so every page reads the same way. Shown by components/PageMeta.tsx.
import { getSport } from '@/constants/sports';
import { COUNTIES } from '@/data/counties';
import { fixtureTitle, isPlaced, whereLabel, type Fixture } from '@/types/fixture';
import { irishParts } from '@/utils/share';

export interface Meta {
  title: string;
  description: string;
  /** The page's own address, from the site root: "/county/offaly". */
  path: string;
}

const SITE = 'Grassroots';
const withSite = (t: string) => `${t} | ${SITE}`;

export const HOME_META: Meta = {
  title: `${SITE}: local sports fixtures across Ireland, on one map`,
  description:
    'Find GAA, soccer, rugby, basketball, racing and more near you. Updated every morning, with more leagues being added.',
  path: '/',
};

/** The app's other fixed pages. Without a title of its own, a page is a blank tab, and a screen reader has no name for it. */
const PAGES = {
  '/list': ['All fixtures', 'Upcoming games across Ireland as a list, soonest first. Search by club, competition or ground.'],
  '/favourites': ['Your favourites', 'The games you saved and the clubs you follow.'],
  '/more': ['More', 'Your sports, your county, reminders and settings.'],
  '/sports': ['Choose your sports', 'Pick the sports you want to see on Grassroots.'],
  '/filters': ['Filters', 'Choose which fixtures to see: sport, date, distance, age group and level.'],
  '/county': ['Choose your county', 'Pick your county to see what is on near you.'],
  '/claim': ['Claim your club', 'Run a club? Claim its page on Grassroots, free.'],
  '/account': ['Your account', 'Sign in to keep your saved fixtures and clubs the same on every device.'],
  '/covered': ['What’s covered', 'Which sports, leagues and counties are on Grassroots today, and what is still to come.'],
  '/credits': ['Credits', 'Where the fixtures, grounds and maps on Grassroots come from.'],
  '/privacy': ['Privacy', 'What Grassroots keeps, why, and how to have it deleted.'],
  '/terms': ['Terms of use', 'The terms for using Grassroots.'],
} as const;

export function pageMeta(path: keyof typeof PAGES): Meta {
  const [title, description] = PAGES[path];
  return { title: withSite(title), description, path };
}

/** "offaly" for Offaly: the county part of a county page's address. */
export const countySlug = (county: string) => county.toLowerCase().replace(/\s+/g, '-');

/** The county a page address names, in its proper spelling, or null for anything that is not a county. */
export function countyFromSlug(slug: string | undefined): string | null {
  const s = (slug ?? '').toLowerCase().trim();
  return COUNTIES.find((c) => countySlug(c) === s) ?? null;
}

export function countyMeta(county: string): Meta {
  return {
    title: withSite(`${county} fixtures this week`),
    description: `Games in ${county} this week: GAA, soccer, rugby and more. Updated every morning.`,
    path: `/county/${countySlug(county)}`,
  };
}

/** A club page. `sport` is the sport family ("gaa", "soccer"), `county` where its games are, when known. */
export function clubMeta(name: string, opts: { county?: string | null; sportLabel?: string | null; group?: string | null } = {}): Meta {
  const what = opts.sportLabel ? `${name} ${opts.sportLabel}` : name;
  return {
    title: withSite(`${what} fixtures`),
    description: `Upcoming ${what} games${opts.county ? ` in ${opts.county}` : ''}, with times, grounds and directions. Free.`,
    path: clubPath(name, opts.group),
  };
}

export const clubPath = (name: string, group?: string | null) =>
  `/club/${encodeURIComponent(name)}${group ? `?sport=${encodeURIComponent(group)}` : ''}`;

/** "Thu 12 Nov": short enough for a search result title. */
function shortDay(startsAt: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Dublin' }).format(new Date(startsAt));
  } catch {
    return new Date(startsAt).toDateString().slice(0, 10);
  }
}

/** A fixture. Its address is the shared-link page (/f/<id>), which is built on the server and readable without the app. */
export function fixtureMeta(f: Fixture): Meta {
  const sport = getSport(f.sport);
  const { time } = irishParts(f.startsAt);
  const start = f.timeTbc ? 'Time to be confirmed.' : `${sport.startWord ?? 'Starts'} ${time}.`;
  const off = f.status === 'cancelled' ? 'Cancelled. ' : f.status === 'postponed' ? 'Postponed. ' : '';
  const where = f.venue ? ` at ${whereLabel(f)}.` : `${f.county ? ` in ${f.county}` : ''}, ground to be confirmed.`;
  return {
    title: withSite(`${fixtureTitle(f)}, ${shortDay(f.startsAt)}`),
    description: `${off}${f.competition ? `${f.competition}, ` : ''}${sport.name}${where} ${start} ${isPlaced(f) ? 'Directions and tickets' : 'Updated every morning'} on Grassroots.`,
    path: `/f/${encodeURIComponent(f.id)}`,
  };
}

/**
 * Whether a fixture's page may appear in Google. Children's games (underage and schools) are kept out: the app still
 * shows them, but search engines are not given a list of where and when children will be.
 */
export const searchable = (f: Pick<Fixture, 'ageGroup'>): boolean => f.ageGroup !== 'underage' && f.ageGroup !== 'schools';

/**
 * The same details in the form the website build reads from a page's `generateMetadata` export. Pages that are built
 * ahead of time (home, the 32 county pages) carry them in their HTML, so Google and chat apps see them without
 * running the app. Pages built in the browser (clubs, fixtures) set them as they load, through components/PageMeta.tsx.
 */
export function toMetadata(meta: Meta, site: string | null) {
  const base = (site ?? '').replace(/\/+$/, '');
  const url = base ? `${base}${meta.path}` : undefined;
  return {
    title: meta.title,
    description: meta.description,
    ...(url ? { alternates: { canonical: url } } : {}),
    openGraph: {
      title: meta.title,
      description: meta.description,
      siteName: SITE,
      type: 'website',
      ...(url ? { url, images: [{ url: `${base}/og.png`, width: 600, height: 600 }] } : {}),
    },
    twitter: { card: 'summary' as const },
  };
}

/** JSON for a <script> tag. "<" is written as an escape, so a team name can never close the tag and inject markup. */
export const jsonLd = (data: object): string => JSON.stringify(data).replace(/</g, '\\u003c');

/** Tells search and answer engines what the site itself is called and is for. On every app page (app/+html.tsx). */
export function siteLd(site: string | null) {
  const base = (site ?? '').replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE,
    description: HOME_META.description,
    inLanguage: 'en-IE',
    ...(base ? { url: `${base}/`, publisher: { '@type': 'Organization', name: SITE, url: `${base}/`, logo: `${base}/og.png` } } : {}),
  };
}

const EVENT_STATUS = { cancelled: 'EventCancelled', postponed: 'EventPostponed' } as const;

/**
 * A fixture as a schema.org SportsEvent, the form Google reads for its event results (date, ground and teams shown in
 * the search page itself). Only facts the page also shows. Callers leave it out where the page is not searchable.
 */
export function fixtureLd(f: Fixture, url: string) {
  const team = (name: string) => ({ '@type': 'SportsTeam', name });
  const teams = f.homeTeam && f.awayTeam ? { homeTeam: team(f.homeTeam), awayTeam: team(f.awayTeam) } : {};
  const status = f.status === 'cancelled' || f.status === 'postponed' ? EVENT_STATUS[f.status] : 'EventScheduled';
  return {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    name: fixtureTitle(f),
    description: fixtureMeta(f).description,
    sport: getSport(f.sport).name,
    // With no start time given, only the day is stated: the clock part of startsAt is then a placeholder.
    startDate: f.timeTbc ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Dublin' }).format(new Date(f.startsAt)) : f.startsAt,
    eventStatus: `https://schema.org/${status}`,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: {
      '@type': 'Place',
      // With no ground named, the county is as close as the page can honestly say. No position is given without one.
      name: f.venue || f.county || 'Ireland',
      address: { '@type': 'PostalAddress', ...(f.county && (isPlaced(f) || !f.venue) ? { addressRegion: f.county } : {}) },
      ...(isPlaced(f) ? { geo: { '@type': 'GeoCoordinates', latitude: f.latitude, longitude: f.longitude } } : {}),
    },
    ...teams,
    ...(f.competition ? { superEvent: { '@type': 'SportsEvent', name: f.competition } } : {}),
    url,
  };
}
