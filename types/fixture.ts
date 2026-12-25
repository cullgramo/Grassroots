import type { GroupId, SportId } from '@/constants/sports';
import type { AgeFilter, AgeGroup } from '@/utils/ageGroup';
import type { Category, GenderFilter } from '@/utils/category';

export type Level = 'Local' | 'Top level';
export type FixtureStatus = 'scheduled' | 'postponed' | 'cancelled' | 'finished';
/** 'day' is one chosen day, named in Filters.day. */
export type When = 'any' | 'today' | 'weekend' | 'week' | 'day';

export interface Fixture {
  id: string;
  sport: SportId;
  level: Level;
  competition: string;
  /** Matches have two teams; events (a race meeting, a road race) have a title instead. */
  homeTeam?: string;
  awayTeam?: string;
  title?: string;
  /** Empty when no ground has been named yet. */
  venue: string;
  /** Empty when the source does not say. For a game that is not on the map it is the county the game belongs to. */
  county: string;
  /** Null when the ground is not known, or not on the map yet. */
  latitude: number | null;
  longitude: number | null;
  startsAt: string;
  ticketed: boolean;
  ticketUrl?: string;
  /** True when the source gives the day but not the start time; the clock part of startsAt is then a placeholder. */
  timeTbc?: boolean;
  /**
   * True when the league gave no ground and this is the home club's own ground: likely, but not confirmed.
   * The app says so wherever it shows the venue alone.
   */
  venueUnconfirmed?: boolean;
  /** Missing means scheduled. */
  status?: FixtureStatus;
  /** Read from the competition's name; missing means adult. */
  ageGroup?: AgeGroup;
  /** "U14", "Minor" and the like, when the name states one. */
  ageLabel?: string;
  /** Who plays, when the source says. Missing means not stated; the app never guesses it. */
  category?: Category;
  /** Which reader or feed supplied it ("county-gaa", "nifl-snapshot"). */
  source?: string;
  /** The page it was read from, when the source gives one. */
  sourceUrl?: string;
  /** When the daily collector last found it on its source (ISO time). */
  checkedAt?: string;
}

export function fixtureTitle(f: Pick<Fixture, 'title' | 'homeTeam' | 'awayTeam'>): string {
  if (f.homeTeam && f.awayTeam) return `${f.homeTeam} v ${f.awayTeam}`;
  return f.title ?? f.homeTeam ?? 'Fixture';
}

/** A game whose ground is known, so it can have a pin, a distance and directions. */
export type PlacedFixture = Fixture & { latitude: number; longitude: number };

export const isPlaced = (f: Fixture): f is PlacedFixture => f.latitude != null && f.longitude != null;

/**
 * Where a game is, in words. A ground we could not place is given by name alone: the county we hold is the one the game
 * belongs to, and an away game's ground may be in another.
 */
export function whereLabel(f: Fixture): string {
  if (f.venue && !isPlaced(f)) return f.venue;
  return [f.venue || 'Ground to be confirmed', f.county].filter(Boolean).join(', ');
}

export interface UserLocation {
  latitude: number;
  longitude: number;
}

export interface Filters {
  /** A whole group, e.g. all four GAA codes. */
  group: GroupId | null;
  /** One sport inside the chosen group. */
  sport: SportId | null;
  level: Level | null;
  county: string | null;
  distanceKm: number | null;
  when: When;
  /** The chosen day when `when` is 'day', as the phone's own calendar date: "2026-11-21". */
  day?: string | null;
  /** Show every sport, not only the ones the user follows. */
  allSports?: boolean;
  age: AgeFilter;
  /** Men & Boys, Women & Girls, or both. Fixtures with no category show under All only. */
  gender: GenderFilter;
}

export const DEFAULT_FILTERS: Filters = {
  group: null,
  sport: null,
  level: null,
  county: null,
  distanceKm: null,
  when: 'any',
  age: 'all',
  gender: 'all',
};

/** The view the app opens on: within 10 km of the user and this weekend. Age and gender come from the user's own choices. */
export const openingFilters = (age: AgeFilter = 'all', gender: GenderFilter = 'all'): Filters => ({ ...DEFAULT_FILTERS, when: 'weekend', distanceKm: 10, age, gender });
