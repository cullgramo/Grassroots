/**
 * What Grassroots lists today, in plain words, for the "What's covered" page. Written by hand from the sources in
 * collector/look.mjs and the notes in collector/COVERAGE.md: when a source is added, dropped or switched off, change it
 * here too, so the page never promises a league we do not have. Last checked 25 December 2026.
 */
export const COVERAGE: { sport: string; listed: string; notYet?: string }[] = [
  {
    sport: 'Gaelic games',
    listed: 'Most county boards and all four provinces, mainly adult games.',
    notYet: 'most underage and many club games. No live fixtures from Armagh, Leitrim, Limerick, Longford or Louth.',
  },
  {
    sport: 'Soccer',
    listed: 'About a dozen leagues, including the DDSL, Galway FA, Munster Senior League and Donegal Junior League.',
    notYet: 'League of Ireland, SFAI and leagues only on FAI Connect.',
  },
  { sport: 'Rugby', listed: 'Club rugby in the four provinces, plus the professional sides.' },
  { sport: 'Basketball', listed: 'National League and National Cup.', notYet: 'local area boards, schools and colleges.' },
  { sport: 'Hockey', listed: 'Top divisions only.', notYet: 'most provincial and schools games.' },
  { sport: 'Racing', listed: 'Horse racing and greyhound meetings.' },
  { sport: 'Running', listed: 'Road races.', notYet: 'track and field, cross country, parkrun.' },
  { sport: 'Also listed, in season', listed: 'Cricket, bowls, ice hockey, water polo, volleyball, netball, rowing, motorsport and Olympic handball.' },
  { sport: 'Not started', listed: 'Cycling, triathlon, rounders and road bowling.' },
];
