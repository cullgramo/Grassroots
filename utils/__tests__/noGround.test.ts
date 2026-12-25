// A game whose ground nobody has named yet, or that is not on the map yet: what every screen, message and page says.
import { mapFixture, type FixtureRow } from '@/lib/fixtures';
import { DEFAULT_FILTERS, isPlaced, whereLabel, type Fixture } from '@/types/fixture';
import { clubCounty } from '../club';
import { distanceTo, filterFixtures, nearbyUnplaced, offMapSection, toListSections, withinBounds } from '../filterFixtures';
import { fixtureLd, fixtureMeta } from '../seo';
import { shareMessage } from '../share';
import { cardContent } from '../shareCard';
import { fixturePageHtml, previewFor } from '../sharePage';

const now = new Date('2026-06-10T11:00:00Z');
const row: FixtureRow = {
  id: 'r', sport_id: 'hurling', level: 'local', competition: 'League', home_team: 'Birr', away_team: 'Clara', title: null,
  starts_at: '2026-06-13T14:00:00Z', ticketed: false, ticket_url: null, status: 'scheduled', venue: null,
};
const none = mapFixture({ ...row, ground_name: null, ground_county: 'Offaly' })!;
const named = mapFixture({ ...row, id: 'n', ground_name: 'The Callows', ground_county: 'Offaly', starts_at: '2026-06-13T12:00:00Z' })!;
const nowhere = mapFixture({ ...row, id: 'x' })!;
const placed = mapFixture({ ...row, id: 'p', starts_at: '2026-06-13T16:00:00Z', venue: { name: 'Birr GAA', county: 'Offaly', latitude: 53.1, longitude: -7.9 } })!;
const birr = { latitude: 53.1, longitude: -7.9 };
const ids = (list: Fixture[]) => list.map((f) => f.id);

it('reads a row with no venue as a game with no position', () => {
  expect(isPlaced(none)).toBe(false);
  expect(isPlaced(placed)).toBe(true);
  expect([none.venue, none.county, named.venue]).toEqual(['', 'Offaly', 'The Callows']);
});

it('says where in words, and never claims the county of a ground that has not been placed', () => {
  expect([placed, none, named, nowhere].map(whereLabel)).toEqual(['Birr GAA, Offaly', 'Ground to be confirmed, Offaly', 'The Callows', 'Ground to be confirmed']);
});

it('has no distance, is in no part of the map, and is left out of a distance search', () => {
  expect(distanceTo(none, birr)).toBeNull();
  expect(withinBounds(none, { north: 90, south: -90, east: 180, west: -180 })).toBe(false);
  expect(ids(filterFixtures([none, placed], { ...DEFAULT_FILTERS, distanceKm: 10 }, birr, now))).toEqual(['p']);
  expect(ids(filterFixtures([none, placed], { ...DEFAULT_FILTERS, county: 'Offaly' }, null, now))).toEqual(['r', 'p']);
});

it('near me offers the ones in the person’s own county apart', () => {
  const near = { ...DEFAULT_FILTERS, distanceKm: 10 };
  const all = [none, named, nowhere, placed, { ...none, id: 'k', county: 'Kerry' }];
  expect(nearbyUnplaced(all, near, birr, now)).toEqual({ county: 'Offaly', fixtures: [named, none] });
  expect(offMapSection(nearbyUnplaced(all, near, birr, now), true)[0].title).toBe('2 more in Offaly');
  expect(offMapSection(null, true)).toEqual([]);
  expect(nearbyUnplaced(all, near, null, now)).toBeNull();
  expect(nearbyUnplaced(all, { ...near, distanceKm: null }, birr, now)).toBeNull();
  expect(nearbyUnplaced([placed], near, birr, now)).toBeNull();
});

it('nearest first puts them last, under their own heading', () => {
  expect(toListSections([none, placed], 'nearest', birr, now).map((s) => [s.title, ids(s.data)])).toEqual([['Nearest first', ['p']], ['Ground not known yet', ['r']]]);
  expect(toListSections([none], 'nearest', birr, now)).toHaveLength(1);
});

it('a shared message, picture, card and page say the ground is to be confirmed and offer no directions', () => {
  for (const site of ['https://g.test', null]) {
    const text = shareMessage(none, site);
    expect(text).toContain('Ground to be confirmed, Offaly');
    expect(text).not.toMatch(/directions|null/i);
  }
  expect(cardContent(none).where).toBe('Ground to be confirmed, Offaly');
  expect(previewFor(none, 'upcoming').description).toContain('Ground to be confirmed, Offaly');
  const html = fixturePageHtml(none, { id: 'r', origin: 'https://g.test', now });
  expect(html).toContain('Ground to be confirmed, Offaly');
  expect(html).not.toMatch(/Get directions|on the map|google\.com\/maps|null/);
  expect(fixturePageHtml(placed, { id: 'p', origin: 'https://g.test', now })).toContain('Get directions');
});

it('Google is told the county and never a made-up ground or position', () => {
  expect(fixtureMeta(none).description).toBe('League, Hurling in Offaly, ground to be confirmed. Throw-in 15:00. Updated every morning on Grassroots.');
  expect(fixtureMeta(named).description).toContain('Hurling at The Callows.');
  expect(fixtureLd(none, 'u').location).toEqual({ '@type': 'Place', name: 'Offaly', address: { '@type': 'PostalAddress', addressRegion: 'Offaly' } });
  expect(fixtureLd(nowhere, 'u').location).toEqual({ '@type': 'Place', name: 'Ireland', address: { '@type': 'PostalAddress' } });
});

it('a club with no known county has none, not a blank one', () => {
  expect(clubCounty([nowhere], 'Birr')).toBeNull();
});
