// The All-Ireland senior club football semi-finals of 3 January 2027, added by hand on 24 December 2026: gaa.ie is not read,
// and Ticketmaster sells both as one listing with no real ground. A copy from any other source wins (this is read after them).
// Delete this file, and its line in look.mjs, once the games are played.
export const name = 'All-Ireland club semi-finals (snapshot)';
export const pages = [{ url: 'https://www.the42.ie/all-ireland-club-football-semi-final-fixtures-7259929-Dec2026/', text: '' }];

const GAMES = [
  // Positions: GAA pitch list (Limerick GAA, Gaelic Grounds) and grounds.json (Kingspan Breffni, Cavan).
  { home: 'Nemo Rangers', away: 'Salthill-Knocknacarra', time: '13:30', venue: 'TUS Gaelic Grounds, Limerick', county: 'Limerick', latitude: 52.670097, longitude: -8.656504 },
  { home: 'Crossmaglen Rangers', away: 'Cuala', time: '15:30', venue: 'Kingspan Breffni, Cavan', county: 'Cavan', latitude: 53.9817, longitude: -7.36043 },
];

export function read(_body, page) {
  return GAMES.map((g) => ({
    ref: `${g.home}-${g.away}-2027-01-03`.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    sport: 'gaelic-football', level: 'top', category: 'men', competition: 'AIB All-Ireland Senior Club Football Championship - Semi-Final',
    title: null, date: '2027-01-03', postcode: null, area: 'Ireland', countyHint: null,
    ticketUrl: 'https://am.ticketmaster.com/gaa/aibfbclub', url: page.url, ...g,
  }));
}
