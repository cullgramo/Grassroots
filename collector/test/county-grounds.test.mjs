// County GAA grounds found by name, whatever the sponsor. Nothing here touches the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { countyGround } from '../lib/county-grounds.mjs';
import { gather, leftOutReasons } from '../lib/build.mjs';

const at = (venue, sport = 'gaelic-football') => countyGround({ venue, sport });

test('sponsor names and Irish names from the daily report find the county ground', () => {
  // Every one of these was in "Grounds to place" on 29 Nov 2026.
  const cases = {
    "Laois Hire O'Moore Park, Portlaoise": 'Laois',
    'Heartland Credit Union Páirc Seán MacDiarmada': 'Leitrim',
    'Zimmer Biomet Páirc Chíosóg, Ennis': 'Clare',
    'Páirc an Chrócaigh': 'Dublin',
    'ECC Pearse Stadium, Salthill': 'Galway',
    "Cedral St Conleth's Park, Newbridge": 'Kildare',
    'Find Insurance Owenbeg': 'Derry',
    'Markievicz Park, Sligo': 'Sligo',
    "O'Donnell Park, Letterkenny": 'Donegal',
    'BOX-IT Athletic Grounds, Armagh': 'Armagh',
    'SuperValu Páirc Uí Chaoimh': 'Cork',
    'FBD Semple Stadium': 'Tipperary',
    'TEG Cusack Park, Mullingar': 'Westmeath',
  };
  for (const [venue, county] of Object.entries(cases)) assert.equal(at(venue)?.county, county, venue);
  assert.equal(at('Páirc an Chrócaigh').name, 'Croke Park');
  assert.equal(at('Zimmer Biomet Páirc Chíosóg, Ennis').name, 'Cusack Park, Ennis');
});

test('look-alike club grounds and shared names are not taken for a county ground', () => {
  assert.equal(at("Rory O'Moore Park Belturbet"), null); // Cavan club ground
  assert.equal(at('Dr Croke Park, Ballyclough'), null); // Cork club ground
  assert.equal(at('Cusack Park'), null); // Ennis or Mullingar: not said
  assert.equal(at('Gaelic Grounds'), null); // Limerick or Drogheda: not said
  assert.equal(at('Pearse Park'), null);
  assert.equal(at('McGovern Park, Ruislip'), null); // London: not ours to place
  assert.equal(at('Corrigan Park'), null); // a club ground, left to the directory
});

test('only GAA games use the county grounds', () => {
  assert.equal(at('Walsh Park', 'soccer'), null);
  assert.equal(at('Walsh Park', 'hurling')?.county, 'Waterford');
  assert.equal(at('Semple Stadium', 'camogie')?.county, 'Tipperary');
});

test('the run report counts fixtures left out by reason', () => {
  const r = (reason) => ({ reason });
  assert.deepEqual(leftOutReasons([r('No ground given'), r('Ground not placed on the map yet'), r('Ground not placed on the map yet (the directory put it in Cork, outside Kerry, so it needs checking)'), r('No ground given')]),
    [['No ground given', 2], ['Ground not placed on the map yet', 2]]);
});

test('a daily run places a game at a sponsor-named county ground the directory does not hold', async () => {
  const source = { name: 'Fake', pages: [{ url: 'data:text/plain,x' }], read: () => [
    { ref: 'a', sport: 'hurling', level: 'senior', category: null, competition: 'League', home: 'Laois', away: 'Offaly', date: '2999-01-02', time: '14:00', venue: "Laois Hire O'Moore Park, Portlaoise", area: 'Leinster', url: 'http://x' },
    { ref: 'b', sport: 'hurling', level: 'senior', category: null, competition: 'League', home: 'Cavan', away: 'Leitrim', date: '2999-01-02', time: '14:00', venue: 'Somewhere Unknown', area: 'Ulster', url: 'http://x' },
  ] };
  const { fixtures, leftOut } = await gather({ sources: { fake: source }, grounds: {} });
  assert.equal(fixtures.length, 1);
  assert.equal(fixtures[0].ground.name, "O'Moore Park");
  assert.equal(leftOut.length, 1);
});
