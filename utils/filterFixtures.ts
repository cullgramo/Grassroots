import { getSport, type SportId } from '@/constants/sports';
import { countyFor } from '@/data/counties';
import { DEFAULT_FILTERS, isPlaced, type Filters, type Fixture, type UserLocation } from '@/types/fixture';
import { matchesAge } from './ageGroup';
import { countUnlabelled, isWomensCode, matchesGender } from './category';
import { addDays, dayFromKey, startOfDay, weekendRange } from './date';
import { calculateDistance } from './distance';
import { isPlayed } from './played';

export function distanceTo(fixture: Fixture, location: UserLocation | null): number | null {
  if (!location || !isPlaced(fixture)) return null;
  return calculateDistance(location.latitude, location.longitude, fixture.latitude, fixture.longitude);
}

/** The stretch of time the date choice covers, start to end (end not included); nulls mean no limit. */
export function whenRange(filters: Pick<Filters, 'when' | 'day'>, now: Date = new Date()): [Date | null, Date | null] {
  const today = startOfDay(now);
  if (filters.when === 'today') return [today, addDays(today, 1)];
  if (filters.when === 'weekend') return weekendRange(now);
  if (filters.when === 'week') return [today, addDays(today, 7)];
  if (filters.when === 'day') {
    const day = filters.day ? dayFromKey(filters.day) : null;
    if (day) return [day, addDays(day, 1)];
  }
  return [null, null];
}

export function filterFixtures(
  fixtures: Fixture[],
  filters: Filters,
  location: UserLocation | null,
  now: Date = new Date(),
  /** Sports the user follows; used when no sport or group is picked. Empty means every sport. */
  mySports: readonly SportId[] = []
): Fixture[] {
  const [from, to] = whenRange(filters, now);

  // Picking camogie or ladies football alone is already women's games, so a men's choice made elsewhere does not empty it.
  const womensCode = isWomensCode(filters.sport);

  return fixtures
    .filter((f) => {
      // Games already played never show as upcoming, even from a copy of the list saved days ago.
      if (isPlayed(f, now)) return false;
      if (filters.sport) {
        if (f.sport !== filters.sport) return false;
      } else if (filters.group) {
        if (getSport(f.sport).group !== filters.group) return false;
      } else if (!filters.allSports && mySports.length > 0 && !mySports.includes(f.sport)) {
        return false;
      }
      if (!matchesAge(f.ageGroup, filters.age ?? 'all')) return false;
      if (!matchesGender(f, womensCode ? 'all' : filters.gender ?? 'all')) return false;
      if (filters.level && f.level !== filters.level) return false;
      if (filters.county && f.county !== filters.county) return false;
      if (filters.distanceKm != null && location) {
        const km = distanceTo(f, location);
        if (km == null || km > filters.distanceKm) return false;
      }
      const t = new Date(f.startsAt);
      if (from && t < from) return false;
      if (to && t >= to) return false;
      return true;
    })
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
}

/**
 * "Near me" can only hold games with a known ground. These are the rest that might be near: games in the person's own
 * county that are not on the map, for the same dates and sports. Null when near me is not on, or there are none.
 */
export function nearbyUnplaced(
  fixtures: Fixture[],
  filters: Filters,
  location: UserLocation | null,
  now: Date = new Date(),
  mySports: readonly SportId[] = []
): { county: string; fixtures: Fixture[] } | null {
  if (!location || filters.distanceKm == null || filters.county) return null;
  const county = countyFor([], location.latitude, location.longitude);
  const found = filterFixtures(fixtures.filter((f) => !isPlaced(f)), { ...filters, distanceKm: null, county }, null, now, mySports);
  return found.length ? { county, fixtures: found } : null;
}

/** Those games as the last group of a list, with a line saying why they are apart. `more` when others are listed above. */
export function offMapSection(offMap: { county: string; fixtures: Fixture[] } | null, more: boolean): FixtureSection[] {
  if (!offMap) return [];
  const n = offMap.fixtures.length;
  return [{
    title: `${n}${more ? ' more' : ''} in ${offMap.county}`,
    note: n === 1 ? 'We don’t know this ground yet, so we can’t say how far away it is.' : 'We don’t know these grounds yet, so we can’t say how far away they are.',
    data: offMap.fixtures,
  }];
}

/** How many limits are on that differ from the view the app opened on (the baseline). */
export function activeFilterCount(filters: Filters, baseline: Filters = DEFAULT_FILTERS): number {
  return (
    (filters.level !== baseline.level ? 1 : 0) +
    (filters.county !== baseline.county ? 1 : 0) +
    (filters.distanceKm !== baseline.distanceKm ? 1 : 0) +
    (filters.when !== baseline.when || (filters.when === 'day' && filters.day !== baseline.day) ? 1 : 0) +
    ((filters.age ?? 'all') !== (baseline.age ?? 'all') ? 1 : 0) +
    ((filters.gender ?? 'all') !== (baseline.gender ?? 'all') ? 1 : 0)
  );
}

/** How many of the limits kept on the Filters screen (level, age, men or women) differ from the opening view. */
export function screenFilterCount(filters: Filters, baseline: Filters = DEFAULT_FILTERS): number {
  return (
    (filters.level !== baseline.level ? 1 : 0) +
    ((filters.age ?? 'all') !== (baseline.age ?? 'all') ? 1 : 0) +
    ((filters.gender ?? 'all') !== (baseline.gender ?? 'all') ? 1 : 0)
  );
}

/**
 * How many fixtures the other filters let through that have no category. They show under All only,
 * so the filter screen says how many there are rather than hiding them quietly.
 */
export function unlabelledCount(
  fixtures: Fixture[],
  filters: Filters,
  location: UserLocation | null,
  now: Date = new Date(),
  mySports: readonly SportId[] = []
): number {
  return countUnlabelled(filterFixtures(fixtures, { ...filters, gender: 'all' }, location, now, mySports));
}

export interface Bounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export function withinBounds(f: Fixture, b: Bounds): boolean {
  return isPlaced(f) && f.latitude <= b.north && f.latitude >= b.south && f.longitude <= b.east && f.longitude >= b.west;
}

const DISTANCE_STEPS = [5, 10, 25, 50, 100];

/** Next wider search radius to offer when a distance filter returns nothing; null means "any distance". */
export function widerDistance(km: number): number | null {
  return DISTANCE_STEPS.find((d) => d > km) ?? null;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export type Sort = 'time' | 'nearest';

export interface FixtureSection {
  title: string;
  data: Fixture[];
  /** Said under the heading; its rows then each say their own day, since they are not under a day's heading. */
  note?: string;
}

/**
 * The list under one heading per day, each day's fixtures in time order: "Today, Thursday 19 November",
 * "Saturday 21 November". Fixtures arrive in time order, so the days come out in order too.
 */
export function toDaySections(fixtures: Fixture[], now: Date = new Date()): FixtureSection[] {
  const today = startOfDay(now).getTime();
  const sections: (FixtureSection & { at: number })[] = [];
  for (const f of fixtures) {
    const day = startOfDay(new Date(f.startsAt));
    let section = sections[sections.length - 1];
    if (!section || section.at !== day.getTime()) {
      const name = `${DAY_NAMES[day.getDay()]} ${day.getDate()} ${MONTH_NAMES[day.getMonth()]}`;
      section = { at: day.getTime(), title: day.getTime() === today ? `Today, ${name}` : name, data: [] };
      sections.push(section);
    }
    section.data.push(f);
  }
  return sections.map(({ title, data }) => ({ title, data }));
}

/**
 * The list for the chosen order. By time it is a heading per day. Nearest first is one run, closest ground first
 * (earlier game first at the same ground), then any whose ground is not known; without a location there is no "nearest", so it falls back to time.
 */
export function toListSections(fixtures: Fixture[], sort: Sort, location: UserLocation | null, now: Date = new Date()): FixtureSection[] {
  if (sort !== 'nearest' || !location) return toDaySections(fixtures, now);
  const placed = fixtures.filter(isPlaced);
  const rest = fixtures.filter((f) => !isPlaced(f));
  const km = new Map(placed.map((f) => [f.id, distanceTo(f, location)!]));
  const data = [...placed].sort((a, b) => km.get(a.id)! - km.get(b.id)! || a.startsAt.localeCompare(b.startsAt));
  return [{ title: 'Nearest first', data }, { title: 'Ground not known yet', data: rest }].filter((s) => s.data.length > 0);
}

export function describeWhere(filters: Filters, hasLocation: boolean): string {
  if (filters.county) return filters.county;
  if (filters.distanceKm != null && hasLocation) return `Within ${filters.distanceKm}km of you`;
  return 'All Ireland';
}

export function describeWhen(filters: Filters): string {
  const when = { any: 'Any time', today: 'Today', weekend: 'This weekend', week: 'Next 7 days', day: filters.day ?? 'One day' }[filters.when];
  return `${when} · ${filters.level ?? 'All levels'}`;
}

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ');

/** Text search across teams, title, competition, ground, county and sport. Every word typed must appear. */
export function searchFixtures(fixtures: Fixture[], query: string): Fixture[] {
  const words = plain(query).split(' ').filter(Boolean);
  if (words.length === 0) return fixtures;
  return fixtures.filter((f) => {
    const text = plain(
      [f.homeTeam, f.awayTeam, f.title, f.competition, f.venue, f.county, getSport(f.sport).name].filter(Boolean).join(' ')
    );
    return words.every((w) => text.includes(w));
  });
}
