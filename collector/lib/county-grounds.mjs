// The county GAA grounds, found by name whatever sponsor or language a source writes them in.
// "Laois Hire O'Moore Park, Portlaoise", "Cedral St Conleth's Park, Newbridge" and "Páirc an Chrócaigh" are grounds
// everyone knows, but the directory (grounds.json) is keyed by the exact name and the source's area, so each new
// sponsor or a provincial list naming another province's ground left the game out. Positions come from the GAA's
// own pitch list (gaa-pitches.json, the county board's entry), so nothing here needs a map search.
//
// Each rule must be unmistakable: where two county grounds share a name (Cusack Park in Ennis and Mullingar, the
// Gaelic Grounds in Limerick and Drogheda) the town or county must be written too, and a club ground with a similar
// name (Rory O'Moore Park in Belturbet, Dr Croke Park in Ballyclough) is ruled out.
import { readFileSync } from 'node:fs';
import { norm } from './util.mjs';

const GAA = new Set(['hurling', 'gaelic-football', 'camogie', 'ladies-football']);

// [county board's club name in the pitch list, its pitch name there, what the venue must match, what it must not]
const RULES = [
  ['Antrim GAA', 'Casement Park', /\bcasement park\b/],
  ['Armagh GAA', 'Athletic Grounds', /\bathletic grounds\b.*\barmagh\b|\barmagh\b.*\bathletic grounds\b/],
  ['Carlow GAA', 'Dr. Cullen Park', /\bcullen park\b/],
  ['Cavan GAA', 'Breffni Park', /\bbreffni park\b/],
  ['Clare GAA', 'Cusack Park (Ennis)', /\bpairc chiosog\b|\bcusack park\b.*\b(ennis|clare)\b/],
  ['Cork GAA', 'Páirc Uí Chaoimh', /\bpairc ui chaoimh\b/],
  ['Cork GAA', 'Páirc Uí Rinn', /\bpairc ui rinn\b/],
  ['Derry GAA', 'Páirc na gCeilteach', /\bpairc na gceilteach\b|\bceltic park\b.*\bderry\b/],
  ['Derry GAA Centre of Excellence', 'Owenbeg, Dungiven', /\bowenbeg\b/],
  ['Donegal GAA', 'Fr Tierney Park', /\b(fr|father) tierney park\b/],
  ['Donegal GAA', 'MacCumhail Park', /\bmac ?cumhaill? park\b/],
  ['Donegal GAA', "O'Donnell Park", /\bo donnell park\b.*\bletterkenny\b|\bletterkenny\b.*\bo donnell park\b/],
  ['Down GAA', 'Páirc Esler', /\bpairc esler\b|\besler park\b/],
  ['Dublin GAA', 'Croke Park', /\bcroke park\b|\bpairc an chrocaigh\b/, /\bdr croke\b/],
  ['Dublin GAA', 'Parnell Park', /\bparnell park\b.*\b(dublin|donnycarney)\b|^parnell park$/],
  ['Fermanagh GAA', 'Brewster Park', /\bbrewster park\b/],
  ['Galway GAA', 'Pearse Stadium', /\bpearse stadium\b/],
  ['Galway GAA', "St Jarlath's Park", /\btuam stadium\b|\bst jarlath s park\b/],
  ['Kerry GAA', 'Austin Stack Park', /\baustin stack park\b/],
  ['Kerry GAA', 'Fitzgerald Stadium', /\bfitzgerald stadium\b/],
  ['Kildare GAA', "St Conleth's Park", /\bst conleth s (park|newbridge)\b/],
  ['Kilkenny GAA', 'Nowlan Park', /\bnowlan park\b/],
  ['Laois GAA', "O'Moore Park", /\bo moore park\b/, /\brory\b/],
  ['Leitrim GAA', 'Páirc Seán Mac Diarmada', /\bsean mac ?diarmada\b/],
  ['Limerick GAA', 'Gaelic Grounds', /\bgaelic grounds\b.*\blimerick\b|\blimerick\b.*\bgaelic grounds\b/],
  ['Louth GAA', 'Gaelic Grounds', /\bgaelic grounds\b.*\bdrogheda\b|\bdrogheda\b.*\bgaelic grounds\b/],
  ['Longford GAA', 'Pearse Park', /\bpearse park\b.*\blongford\b|\blongford\b.*\bpearse park\b/],
  ['Mayo GAA', 'MacHale Park', /\bmachale park\b/],
  ['Meath GAA', 'Páirc Tailteann', /\bpairc tailteann\b/],
  ['Monaghan GAA', "St Tiernach's Park", /\bst tiernach s park\b/],
  ['Offaly GAA', "O'Connor Park", /\bo connor park\b.*\b(tullamore|offaly)\b/],
  ['Offaly GAA', "St Brendan's Park", /\bst brendan s park\b.*\bbirr\b/],
  ['Roscommon GAA', 'Dr. Hyde Park', /\bdr hyde park\b|\bhyde park\b.*\broscommon\b/],
  ['Sligo GAA', 'Markievicz Park', /\bmarkievicz park\b/],
  ['Tipperary GAA', 'Semple Stadium', /\bsemple stadium\b/],
  ['Tyrone GAA', 'Healy Park', /\bhealy park\b/],
  ['Waterford GAA', 'Fraher Field', /\bfraher field\b/],
  ['Waterford GAA', 'Walsh Park', /\bwalsh park\b/],
  ['Westmeath GAA', 'Cusack Park (Mullingar)', /\bcusack park\b.*\b(mullingar|westmeath)\b/],
  ['Wexford GAA', 'Wexford Park', /\bwexford park\b/],
  ['Wicklow GAA', 'Aughrim County Ground', /\baughrim\b.*\bcounty grounds?\b|\bcounty grounds?\b.*\baughrim\b/],
];

let table;
function rules() {
  if (table) return table;
  const pitches = JSON.parse(readFileSync(new URL('../gaa-pitches.json', import.meta.url), 'utf8'));
  table = RULES.map(([club, pitch, match, not]) => {
    const p = pitches.find((x) => x.club === club && x.pitch === pitch);
    if (!p) throw new Error(`county-grounds: ${club} / ${pitch} is not in gaa-pitches.json`);
    const name = pitch.replace(/ \((.+)\)$/, ', $1');
    return { match, not, ground: { name, county: p.county, latitude: p.latitude, longitude: p.longitude, how: `county ground, by name (GAA pitch list: ${club}, ${pitch})` } };
  });
  return table;
}

/** The county ground a GAA fixture's venue names, or null. Only for GAA games: another sport's "Walsh Park" is not this one. */
export function countyGround(f) {
  if (!GAA.has(f.sport) || !f.venue) return null;
  const v = norm(f.venue);
  const hits = rules().filter((r) => r.match.test(v) && !(r.not && r.not.test(v)));
  // Two rules matching one venue means it is not unmistakable after all.
  return hits.length === 1 ? { ...hits[0].ground } : null;
}
