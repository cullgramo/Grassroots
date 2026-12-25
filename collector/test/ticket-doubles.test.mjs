// Ticketmaster's copy of a game another source lists is shown once. Nothing here touches the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gather, notReadThisRun, storedAsFixtures, ticketGround, ticketMatcher } from '../lib/build.mjs';
import { ticketmasterStats } from '../lib/watchdog.mjs';

const game = (o) => ({ ref: 'a', sport: 'ice-hockey', level: 'top', category: null, competition: 'Elite League', home: 'Belfast Giants', away: 'Cardiff Devils', date: '2999-01-02', time: '19:00', venue: 'Arena One', area: 'Ulster', url: 'http://x', ...o });
const grounds = { 'Ulster|arena one|': { name: 'Arena One', county: 'Antrim', latitude: 54.6, longitude: -5.9 } };
const working = { name: 'Working', pages: [{ url: 'data:text/plain,x', text: 'x' }], read: () => [game({ ref: 'w', home: 'Glentoran', away: 'Linfield', sport: 'soccer' })] };
const broken = { name: 'Broken', pages: [{ url: 'http://giants.example/fixtures', text: 'x' }], read: () => { throw new Error('answered 504'); } };
// The Ticketmaster listing of the game the broken source usually lists, and what the database holds for that source.
const listing = { sport_id: 'ice-hockey', home_team: 'Belfast Giants', away_team: 'Cardiff Devils', starts_at: '2999-01-02T19:00:00+00:00', ticket_url: 'http://tickets' };
const storedRows = [{ sport_id: 'ice-hockey', home_team: 'Belfast Giants', away_team: 'Cardiff Devils', starts_at: '2999-01-02T19:00:00+00:00', time_known: true, ticket_url: null }];

test('a source whose page failed is named as not read; one that read cleanly is not', async () => {
  const gathered = await gather({ sources: { working, broken }, grounds });
  assert.deepEqual(notReadThisRun(gathered), ['broken']);
});

test('the stored games of a source that failed still stop Ticketmaster showing them a second time', async () => {
  const gathered = await gather({ sources: { working, broken }, grounds });
  // Without the stored games the copy is not recognised: this is what happened on 20 Nov 2026.
  assert.equal(ticketMatcher(gathered.fixtures)(listing), false);
  assert.equal(ticketMatcher([...gathered.fixtures, ...storedAsFixtures(storedRows)])(listing), true);
});

test('a Ticketmaster game nobody else lists is still shown', async () => {
  const gathered = await gather({ sources: { working, broken }, grounds });
  const other = { ...listing, home_team: 'Ireland', away_team: 'Latvia' };
  assert.equal(ticketMatcher([...gathered.fixtures, ...storedAsFixtures(storedRows)])(other), false);
});

test('the watchdog counts everything Ticketmaster returned, not only what was left after other sources', () => {
  const s = ticketmasterStats({ importable: 25, listedByAnotherSource: 26, saved: 25, errors: [] });
  assert.equal(s.found, 51);
  assert.equal(s.placed, 51);
  assert.equal(s.saved, 25);
  // One day with a source down (0 listed elsewhere) and one with it back give the same figure.
  assert.equal(ticketmasterStats({ importable: 51, listedByAnotherSource: 0, saved: 51, errors: [] }).found, 51);
});

// Real listings from the accuracy check of 24 Dec 2026.
const croke = { latitude: 53.36087, longitude: -6.25101 };
const placed = (sport, home, away, startsAt, ground = croke) => ({ sport, home, away, startsAt, ground, timeKnown: true });
const titled = (sport_id, title, starts_at, venue = croke) => ({ sport_id, title, home_team: null, away_team: null, starts_at, venue, ticket_url: 'http://tickets' });

test('one ticket to two games is left out when both are listed, and both get its link', () => {
  const games = [placed('gaelic-football', 'Meath', 'Roscommon', '2027-03-14T13:15:00Z'), placed('gaelic-football', 'Dublin', 'Down', '2027-03-14T15:30:00Z')];
  const t = titled('gaelic-football', 'Dublin V Down & Meath V Roscommon - Allianz Football League Round 6', '2027-03-14T13:15:00Z');
  assert.equal(ticketMatcher(games)(t), true);
  assert.deepEqual(games.map((g) => g.ticketUrl), ['http://tickets', 'http://tickets']);
});

test('one ticket to two games is kept when either is missing, so no game is lost', () => {
  const games = [placed('gaelic-football', 'Meath', 'Roscommon', '2027-03-14T13:15:00Z')];
  assert.equal(ticketMatcher(games)(titled('gaelic-football', 'Dublin V Down & Meath V Roscommon - Allianz Football League Round 6', '2027-03-14T13:15:00Z')), false);
  assert.equal(games[0].ticketUrl, undefined);
});

test('a finals day is left out only when two or more games are listed at that ground', () => {
  const affidea = { latitude: 54.57666, longitude: -5.90452 };
  const games = [placed('rugby', 'Carrickfergus RFC', 'Limavady RFC', '2026-12-28T12:00:00Z', affidea), placed('rugby', 'Ballynahinch RFC', 'Instonians RFC', '2026-12-28T17:15:00Z', affidea)];
  const t = titled('rugby', 'Club Finals Day 2026', '2026-12-28T12:00:00Z', { latitude: 54.57768, longitude: -5.90384 });
  assert.equal(ticketMatcher(games)(t), true);
  assert.equal(ticketMatcher(games.slice(0, 1))(t), false);
  assert.equal(ticketMatcher(games)({ ...t, title: 'Rugby Festival' }), false);
});

test('a side written differently is the same game at the same ground and minute, not otherwise', () => {
  const laya = { latitude: 53.3257, longitude: -6.22958 };
  const games = [placed('rugby', 'Leinster Rugby', 'Pau', '2027-01-09T17:30:00Z', laya)];
  const t = { sport_id: 'rugby', home_team: 'Leinster', away_team: 'Section Paloise', title: null, starts_at: '2027-01-09T17:30:00.000Z', venue: laya, ticket_url: 'http://tickets' };
  assert.equal(ticketMatcher(games)(t), true);
  assert.equal(ticketMatcher(games)({ ...t, starts_at: '2027-01-09T15:00:00Z' }), false);
  assert.equal(ticketMatcher(games)({ ...t, venue: croke }), false);
});

test('county grounds take our own position, not the one Ticketmaster gives', () => {
  const at = (name, county, sport_id = 'gaelic-football') => ticketGround({ sport_id, venue: { name, county, latitude: 54.58719, longitude: -5.93289 } });
  assert.equal(at('BOX-IT Athletic Grounds', 'Armagh').latitude.toFixed(2), '54.34');
  assert.equal(at('Walsh Park', 'Waterford', 'hurling').longitude.toFixed(2), '-7.13');
  assert.equal(at('Inniskeen Grattans Gaelic Football Club', 'Monaghan'), null);
  assert.equal(at('Walsh Park', 'Waterford', 'soccer'), null);
});

test('the hand-added club semi-finals are placed in Limerick and Cavan', async () => {
  const source = await import('../sources/club-finals-snapshot.mjs');
  const { fixtures } = await gather({ sources: { source }, now: new Date('2026-12-24T12:00:00Z') });
  assert.deepEqual(fixtures.map((f) => [f.home, f.ground.county, f.startsAt.slice(0, 16)]), [['Nemo Rangers', 'Limerick', '2027-01-03T13:30'], ['Crossmaglen Rangers', 'Cavan', '2027-01-03T15:30']]);
});
