// Builds scoolyz.com: the static pages in site/ and the Windows download page.
//
//   node build.mjs          -> _site/      (what GitHub Pages publishes)
//   node build.mjs --dev    -> _site-dev/  (local testing with serve.mjs)
//
// Schools are not listed here. The apps find a school by its code only, one code at a time, from the Scoolyz
// Control Center (https://manage.scoolyz.com/api/v1/schools/<code>); no list of schools exists anywhere public.
// No dependencies: plain Node 20+.

import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));

/**
 * /download/windows: the link schools give families for the Windows app. GitHub Pages cannot answer with a 302, so
 * this is a page that forwards to the installer named in updates/latest.json (or says it is not out yet).
 */
export function downloadPage(latest) {
  const url = latest?.platforms?.['windows-x86_64']?.url;
  const safe = typeof url === 'string' && /^https:\/\/scoolyz\.com\/updates\/Scoolyz_[0-9A-Za-z.+-]+_x64-setup\.exe$/.test(url);
  const head = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Scoolyz for Windows</title><link rel="stylesheet" href="/assets/site.css">';
  if (!safe) {
    return `${head}</head><body><main><section class="card"><h1>Scoolyz for Windows</h1><p>The Windows app is not available yet. Use Scoolyz in your browser, at your school's address.</p></section></main></body></html>\n`;
  }
  return `${head}<meta http-equiv="refresh" content="0; url=${url}"></head><body><main><section class="card"><h1>Scoolyz for Windows</h1><p>Your download should start. If it doesn't, <a href="${url}">download Scoolyz ${String(latest.version ?? '')}</a>.</p></section></main></body></html>\n`;
}

function writeDownloadPage(siteDir, out) {
  let latest = null;
  try {
    latest = JSON.parse(readFileSync(join(siteDir, 'updates', 'latest.json'), 'utf8'));
  } catch {
    // No Windows release published yet.
  }
  const dir = join(out, 'download', 'windows');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), downloadPage(latest));
}

function main() {
  const dev = process.argv.includes('--dev');
  const out = join(ROOT, dev ? '_site-dev' : '_site');
  const siteDir = join(ROOT, 'site');

  rmSync(out, { recursive: true, force: true });
  cpSync(siteDir, out, { recursive: true });
  writeDownloadPage(siteDir, out);
  // GitHub Pages: serve files as they are (no Jekyll), so folders starting with "_" or "." would also work.
  writeFileSync(join(out, '.nojekyll'), '');
  // The custom domain. With "Source: GitHub Actions" GitHub reads it from Settings -> Pages, not from this file;
  // it is here so the published site says which domain it belongs to, whichever way Pages is set up.
  if (!dev) writeFileSync(join(out, 'CNAME'), 'scoolyz.com\n');
  console.log(`site -> ${out}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
