// Adds Google Tag Manager (or a plain Google Analytics tag) to every page of the
// production build: the game browser (index.html) and each game's index.html.
// The ID is SITE_TAG_ID below: the site's GA4 measurement ID. It is not a secret: it is visible in every page's
// source. A GOOGLE_TAG_ID environment variable overrides it (the tests use a fake
// one), and GOOGLE_TAG_ID=off builds the site with no analytics.
//   GTM-XXXXXXX   Google Tag Manager container (what wholesomefun.org uses)
//   G-XXXXXXXXXX  Google Analytics 4 measurement ID, loaded directly
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, '../dist/game-browser/browser');
const SITE_TAG_ID = 'G-ZBLFZHT2ZM';
const id = (process.env.GOOGLE_TAG_ID || SITE_TAG_ID).trim();

if (id === 'off') {
  console.log('GOOGLE_TAG_ID=off: building without Google Analytics.');
  process.exit(0);
}

let loader;
let setup;
if (/^GTM-[A-Z0-9]{4,12}$/.test(id)) {
  loader = `https://www.googletagmanager.com/gtm.js?id=${id}`;
  setup = `window.dataLayer = window.dataLayer || [];
window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
`;
} else if (/^G-[A-Z0-9]{4,20}$/.test(id)) {
  // Google signals and ad personalisation are off: the site only needs visitor
  // counts and where they come from, and many visitors are children.
  loader = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  setup = `window.dataLayer = window.dataLayer || [];
function gtag() { dataLayer.push(arguments); }
gtag('js', new Date());
gtag('config', '${id}', { allow_google_signals: false, allow_ad_personalization_signals: false });
`;
} else {
  console.error(`GOOGLE_TAG_ID "${id}" is not a Google tag ID (expected GTM-XXXXXXX or G-XXXXXXXXXX).`);
  process.exit(1);
}

// Kept in its own file so pages need no inline script.
writeFileSync(join(site, 'analytics.js'), setup);
const tag = `<script src="/analytics.js"></script>\n<script async src="${loader}"></script>\n`;

const pages = [join(site, 'index.html')];
const gamesDir = join(site, 'games');
for (const dir of readdirSync(gamesDir)) {
  const page = join(gamesDir, dir, 'index.html');
  if (existsSync(page)) pages.push(page);
}

for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  if (!html.includes('</head>')) {
    console.error(`${page} has no </head> to add the Google tag to.`);
    process.exit(1);
  }
  writeFileSync(page, html.replace('</head>', tag + '</head>'));
}
console.log(`Added the Google tag (${id}) to ${pages.length} pages.`);
