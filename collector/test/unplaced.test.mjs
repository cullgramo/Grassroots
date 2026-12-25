// Games whose ground is missing or not on the map yet: saved and listed anyway, never twice, never from a source that
// must have a ground. Nothing here touches the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gather, ticketMatcher } from '../lib/build.mjs';
import { makeDb, saveUnplaced } from '../lib/save.mjs';

const source = (rows, more = {}) => ({ name: 'Fake', pages: [{ url: 'data:text/plain,x' }], read: () => rows, ...more });
const game = (o) => ({ ref: 'a', sport: 'hurling', level: 'local', category: null, competition: 'League', home: 'Birr', away: 'Coolderry', date: '2999-01-02', time: '15:00', venue: 'Ground One', area: 'Leinster', countyHint: 'Offaly', url: 'http://x', ...o });
const grounds = { 'Leinster|ground one|': { name: 'Ground One', county: 'Offaly', latitude: 53.1, longitude: -7.9 } };
const from = (sources, existing = []) => gather({ sources, grounds, existing });

test('a game with no ground, or one not placed yet, is kept apart with its county and what the source called the ground', async () => {
  const { fixtures, unplaced, live, leftOut } = await from({ fake: source([
    game({}),
    game({ ref: 'b', home: 'Tullamore', away: 'Clara', venue: '' }),
    game({ ref: 'c', home: 'Ferbane', away: 'Belmont', venue: 'Nowhere', countyHint: null }),
    game({ ref: 'd', home: 'Shinrone', away: 'Seir Kieran', venue: 'Venue TBC' }),
  ]) });
  assert.deepEqual(fixtures.map((f) => f.ref), ['fake-a']);
  assert.deepEqual(unplaced.map((f) => [f.ref, f.groundName, f.groundCounty]), [['fake-b', null, 'Offaly'], ['fake-d', null, 'Offaly'], ['fake-c', 'Nowhere', null]]);
  assert.equal(unplaced[0].startsAt, '2999-01-02T15:00:00.000Z');
  // Still counted as listed by the source, and still reported so its ground can be placed.
  assert.deepEqual(live.fake.sort(), ['fake-a', 'fake-b', 'fake-c', 'fake-d']);
  assert.equal(leftOut.length, 3);
});

test('a copy with a ground always wins, even from a source read later and with the names written differently', async () => {
  const { fixtures, unplaced } = await from({
    first: source([game({ venue: '' }), game({ ref: 'b', home: 'St Rynaghs GAA', away: 'Kinnitty', venue: '' })]),
    second: source([game({}), game({ ref: 'z', home: 'St. Rynaghs Hurling', away: 'Kinnitty Offaly' })]),
  });
  assert.equal(fixtures.length, 2);
  assert.deepEqual(unplaced, []);
});

test('two teams from the same two clubs, in one source at one time, are two games', async () => {
  const { unplaced } = await from({ fake: source([game({ venue: '', home: 'Birr A', away: 'Coolderry A' }), game({ ref: 'b', venue: '', home: 'Birr B', away: 'Coolderry B' })]) });
  assert.equal(unplaced.length, 2);
});

test('a provincial game relayed by a county board with one side in Irish is not listed again', async () => {
  const { unplaced } = await from({
    'leinster-gaa': source([game({ competition: 'Senior Championship' })]),
    'county-gaa': source([game({ ref: 'r', competition: 'AIB Leinster Club SHC', home: 'Biorra', venue: '' })]),
  });
  assert.deepEqual(unplaced, []);
});

test('a hand-entered copy already in the database is not listed again', async () => {
  const existing = [{ source: 'admin', source_ref: 'x', sport_id: 'hurling', home_team: 'Birr', away_team: 'Coolderry', starts_at: '2999-01-02T15:00:00+00:00' }];
  const { unplaced, replaced } = await from({ fake: source([game({ venue: '' })]) }, existing);
  assert.deepEqual(unplaced, []);
  assert.equal(replaced.size, 0);
});

test('byes, held sources and sources that need a ground are never listed without one', async () => {
  const { unplaced } = await from({
    fake: source([game({ venue: '', away: 'Bye' })]),
    held: source([game({ venue: '', home: 'One' })], { hold: true }),
    abroad: source([game({ venue: '', home: 'Two' })], { needsGround: true }),
  });
  assert.deepEqual(unplaced, []);
});

test('Ticketmaster’s copy, which has a ground, takes the place of one without', async () => {
  const { fixtures, unplaced } = await from({ fake: source([game({ venue: '' })]) });
  const listed = ticketMatcher([...fixtures, ...unplaced]);
  assert.equal(listed({ sport_id: 'hurling', home_team: 'Birr', away_team: 'Coolderry', starts_at: '2999-01-02T15:00:00Z', ticket_url: 'http://t' }), false);
  assert.equal(unplaced[0].superseded, true);
});

test('saving writes them with no venue; before migration 0016 they are skipped, and any other failure is raised', async () => {
  const { unplaced } = await from({ fake: source([game({ venue: 'Nowhere' })]) });
  const calls = [];
  const answer = (ok, text) => async (url, init) => { calls.push([new URL(url).pathname.split('/').pop(), JSON.parse(init.body)]); const fine = ok || !url.includes('/fixtures'); return { ok: fine, status: fine ? 200 : 400, json: async () => JSON.parse(init.body), text: async () => text }; };
  assert.equal(await saveUnplaced(makeDb('https://db.test', 'k', answer(true, '')), unplaced), 1);
  assert.deepEqual(calls.map((c) => c[0]), ['sports', 'fixtures']);
  const row = calls[1][1][0];
  assert.deepEqual([row.venue_id, row.ground_name, row.ground_county, row.source_ref], [null, 'Nowhere', 'Offaly', 'fake-a']);
  assert.equal(await saveUnplaced(makeDb('https://db.test', 'k', answer(false, `{"code":"PGRST204","message":"Could not find the 'ground_county' column of 'fixtures' in the schema cache"}`)), unplaced), null);
  await assert.rejects(saveUnplaced(makeDb('https://db.test', 'k', answer(false, 'nope')), unplaced), /nope/);
});
