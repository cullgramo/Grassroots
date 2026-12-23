// The smoke test must fail when the site is broken, not only pass when it works.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HEADERS, PAGES, smoke } from '../smoke.mjs';

const FIXTURE = '/f/38d431f3-9bca-4cc8-9e34-7fd63b516dc4';
const types = { xml: 'application/xml', json: 'application/manifest+json' };

/** A pretend website in which every page is right, apart from what `broken` changes. */
function site(broken = {}) {
  const pages = Object.fromEntries(PAGES.map((p) => [p.path, { status: p.status, type: types[p.type] ?? p.type, body: p.has.join(' ') }]));
  pages['/'].body += '<script src="/_expo/entry.js" defer></script>';
  pages['/_expo/entry.js'] = { status: 200, type: 'text/javascript', body: '' };
  pages['/sitemap.xml'].body += `<loc>https://x${FIXTURE}</loc>`;
  pages[FIXTURE] = { status: 200, type: 'text/html', body: '{"@type":"SportsEvent"}' };
  Object.assign(pages, broken);
  return async (url) => {
    const p = pages[new URL(url).pathname];
    if (!p) throw new Error('connection refused');
    return new Response(p.body, { status: p.status, headers: { 'content-type': p.type, ...(p.bare ? {} : Object.fromEntries(HEADERS.map((h) => [h, 'set']))) } });
  };
}
const run = (broken) => smoke('https://x/', site(broken));

test('a working site has no problems', async () => {
  assert.deepEqual(await run(), []);
});

test('a page that is down, empty or the wrong status is named', async () => {
  assert.deepEqual(await run({ '/list': { status: 500, type: 'text/html', body: '' } }), ['/list answered 500, not 200']);
  assert.deepEqual(await run({ '/list': { status: 200, type: 'text/html', body: '' } }), ['/list is missing <title>All fixtures']);
  assert.match((await run({ '/og.png': undefined }))[0], /^\/og\.png did not load/);
});

test('missing app code, security headers and event details are caught', async () => {
  assert.deepEqual(await run({ '/_expo/entry.js': { status: 404, type: 'text/html', body: '' } }), ['the app code /_expo/entry.js answered 404']);
  const body = PAGES[0].has.join(' ') + '<script src="/_expo/entry.js"></script>';
  assert.equal((await run({ '/': { status: 200, type: 'text/html', body, bare: true } })).length, HEADERS.length);
  assert.deepEqual(await run({ [FIXTURE]: { status: 200, type: 'text/html', body: '' } }), [`${FIXTURE} is missing its event details for Google`]);
});
