// The smoke test: does a website build actually work once it is served? A build can pass every other check and still
// publish a blank page. Run on every pull request against a local copy, and after every publish against the live site.
// Usage: node collector/smoke.mjs <address>, for example https://grassroots.expo.app
// It only reads pages. It never fills in a form, so nothing is saved or counted.
import { pathToFileURL } from 'node:url';

const HTML = 'text/html';
/** Each page that must work: its status, its kind, and words that prove it is the real page and not an empty shell. */
export const PAGES = [
  { path: '/', status: 200, type: HTML, has: ['<title>Grassroots', 'application/ld+json', 'rel="manifest"'] },
  { path: '/list', status: 200, type: HTML, has: ['<title>All fixtures'] },
  { path: '/county/offaly', status: 200, type: HTML, has: ['<title>Offaly fixtures', 'rel="canonical"'] },
  { path: '/covered', status: 200, type: HTML, has: ['<title>What’s covered', 'Gaelic games'] },
  { path: '/claim', status: 200, type: HTML, has: ['<title>Claim your club'] },
  { path: '/account', status: 200, type: HTML, has: ['<title>Your account'] },
  { path: '/f/not-a-fixture', status: 404, type: HTML, has: ['no longer listed', 'noindex'] },
  { path: '/no-such-page', status: 404, type: HTML, has: [] },
  { path: '/robots.txt', status: 200, type: 'text/plain', has: ['Sitemap:', 'Disallow: /account'] },
  { path: '/sitemap.xml', status: 200, type: 'xml', has: ['<urlset', '/county/offaly'] },
  { path: '/manifest.webmanifest', status: 200, type: 'json', has: ['Grassroots'] },
  { path: '/og.png', status: 200, type: 'image/png', has: [] },
];
/**
 * The browser protections set in app.json, each with words its value must hold. X-Frame-Options is not listed: Expo's
 * hosting left it off the first preview (December 2026). frame-ancestors does the same job, so that is what is checked.
 */
export const HEADERS = {
  'strict-transport-security': 'max-age=',
  'x-content-type-options': 'nosniff',
  'content-security-policy': 'frame-ancestors',
  'referrer-policy': 'strict-origin',
};

/** Everything wrong with the site at `base`, as plain sentences. An empty list means it works. */
export async function smoke(base, fetchImpl = fetch) {
  const root = base.replace(/\/+$/, '');
  const problems = [];
  const get = async (path) => {
    const res = await fetchImpl(root + path, { signal: AbortSignal.timeout(20_000) });
    return { status: res.status, headers: res.headers, body: await res.text() };
  };
  const seen = {};
  await Promise.all(
    PAGES.map(async ({ path, status, type, has }) => {
      try {
        const res = (seen[path] = await get(path));
        if (res.status !== status) return problems.push(`${path} answered ${res.status}, not ${status}`);
        const kind = res.headers.get('content-type') ?? 'nothing';
        if (!kind.includes(type)) problems.push(`${path} came back as ${kind}, not ${type}`);
        for (const words of has) if (!res.body.includes(words)) problems.push(`${path} is missing ${words}`);
      } catch (e) {
        problems.push(`${path} did not load: ${e?.message ?? e}`);
      }
    }),
  );

  const home = seen['/'];
  if (home?.status === 200) {
    for (const [name, words] of Object.entries(HEADERS)) if (!home.headers.get(name)?.includes(words)) problems.push(`/ is missing the ${name} header (${words})`);
    // The app's own code: if one of these files is missing, the page is there but nothing on it works.
    const scripts = [...home.body.matchAll(/<script[^>]+src="(\/[^"]+\.js)"/g)].map((m) => m[1]);
    if (!scripts.length) problems.push('/ loads no app code');
    for (const src of scripts) {
      const status = await get(src).then((r) => r.status, () => 'nothing');
      if (status !== 200) problems.push(`the app code ${src} answered ${status}`);
    }
  }

  // One real fixture, when the database gave the sitemap any: the page people share and Google lists.
  const fixture = seen['/sitemap.xml']?.body.match(/\/f\/[0-9a-f-]{36}/)?.[0];
  if (fixture) {
    const res = await get(fixture).catch(() => null);
    if (res?.status !== 200) problems.push(`${fixture} answered ${res?.status ?? 'nothing'}, not 200`);
    else if (!res.body.includes('"SportsEvent"')) problems.push(`${fixture} is missing its event details for Google`);
  }
  return problems.sort();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv[2];
  if (!base) {
    console.error('Usage: node collector/smoke.mjs <address>');
    process.exit(2);
  }
  // A new address answers 404 until the host's servers all know it. The first preview still did after 20 seconds, so
  // a failure is tried again for a little over two minutes before it counts.
  const WAITS = [10, 20, 40, 60];
  let problems = [];
  for (let attempt = 1; attempt <= WAITS.length + 1; attempt++) {
    problems = await smoke(base);
    if (!problems.length) break;
    console.log(`Try ${attempt}: ${problems.length} problem(s).`);
    if (attempt <= WAITS.length) await new Promise((r) => setTimeout(r, WAITS[attempt - 1] * 1000));
  }
  for (const p of problems) console.log(`${process.env.GITHUB_ACTIONS ? '::error::' : ''}${p}`);
  console.log(problems.length ? `${base} is not working properly.` : `${base} works: ${PAGES.length} pages, the app code and the security headers.`);
  process.exit(problems.length ? 1 : 0);
}
