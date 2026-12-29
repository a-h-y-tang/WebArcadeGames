// Static server for the production build, with no fallbacks or proxies, so a
// missing file is a real 404 just as it would be on the hosting provider.
const express = require('express');
const { readFileSync } = require('fs');
const path = require('path');

const port = Number(process.env.PORT || 4300);
const root = path.join(__dirname, '../dist/game-browser/browser');

// Cloudflare reads response headers from the build's _headers file. Do the same
// here for the site-wide "/*" rule, the only kind the site uses.
function readSiteHeaders() {
  const lines = readFileSync(path.join(root, '_headers'), 'utf8')
    .split('\n')
    .filter((line) => line.trim() && !line.startsWith('#'));
  const [rule, ...headers] = lines;
  if (rule !== '/*' || headers.some((line) => !/^\s+[\w-]+: \S/.test(line))) {
    throw new Error('serve-dist.js only understands a single "/*" rule in _headers');
  }
  return Object.fromEntries(
    headers.map((line) => {
      const colon = line.indexOf(':');
      return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
    }),
  );
}

const siteHeaders = readSiteHeaders();
const app = express();
app.use((_req, res, next) => {
  res.set(siteHeaders);
  next();
});
app.use(express.static(root));
app.listen(port, () => console.log(`Serving production build on http://localhost:${port}`));
