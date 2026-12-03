// node --test test/
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { downloadPage } from '../build.mjs';

const ROOT = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

test('the repository lists no schools: no schools.json, no logos', () => {
  assert.equal(existsSync(join(ROOT, 'schools.json')), false);
  assert.equal(existsSync(join(ROOT, 'site', 'logos')), false);
});

// Kept only for iOS 1.0.0: remove with site/directory/ after iOS 1.0.1 with the Control Center lookup is live.
test('directory/ holds the demo school only, as iOS 1.0.0 reads it', () => {
  const dir = join(ROOT, 'site', 'directory');
  const demo = { code: 'demo', name: 'Scoolyz Demo School', name_ar: 'مدرسة سكوليز التجريبية', url: 'https://demo.scoolyz.com' };
  const read = (file) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  assert.deepEqual(readdirSync(dir).sort(), ['demo.json', 'index.json']);
  assert.deepEqual(read('demo.json'), { ...demo, min_desktop_version: null, min_mobile_version: null });
  assert.deepEqual(read('index.json'), { schools: [demo] });
});

test('the Windows download page forwards only to a scoolyz.com installer', () => {
  const ok = downloadPage({ version: '1.2.0', platforms: { 'windows-x86_64': { url: 'https://scoolyz.com/updates/Scoolyz_1.2.0_x64-setup.exe' } } });
  assert.match(ok, /url=https:\/\/scoolyz\.com\/updates\/Scoolyz_1\.2\.0_x64-setup\.exe/);
  assert.doesNotMatch(downloadPage(null), /refresh/);
  assert.doesNotMatch(downloadPage({ platforms: { 'windows-x86_64': { url: 'https://evil.example/x.exe' } } }), /refresh/);
});

// Every page and script of the public site (site/), as visitors get them.
function siteFiles(dir = join(ROOT, 'site')) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? siteFiles(join(dir, d.name)) : [join(dir, d.name)]));
}

test('no page of the site fetches a school list or the old directory, and none shows the old contact address', () => {
  for (const file of siteFiles().filter((f) => /\.(html|js|css|json)$/.test(f))) {
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /index\.json/, `${file} mentions the school list`);
    assert.doesNotMatch(text, /\/directory\//, `${file} uses the old directory`);
    assert.doesNotMatch(text, /rabihmtd@/, `${file} still shows the old address`);
  }
});

test('the terms of use exist in en/ar, link each other, and every footer links them', () => {
  const root = join(ROOT, 'site');
  for (const [page, lang, other, heading] of [
    ['terms/index.html', 'en', 'https://scoolyz.com/terms/ar/', 'Terms of use'],
    ['terms/ar/index.html', 'ar', 'https://scoolyz.com/terms/', 'شروط الاستخدام'],
  ]) {
    const html = readFileSync(join(root, page), 'utf8');
    assert.match(html, new RegExp(`<html lang="${lang}"`), page);
    assert.ok(html.includes(`href="${other}"`), `${page} links its other language`);
    assert.ok(html.includes(`<h1>${heading}</h1>`), page);
    assert.ok(html.includes('mailto:haidarmortada30@gmail.com'), page);
    assert.ok(html.includes(lang === 'en' ? 'the courts of Beirut, Lebanon' : 'محاكم بيروت، لبنان'), `${page} names the governing law and courts`);
    assert.doesNotMatch(html, /DRAFT|مسودّة/, `${page} is final`);
  }
  for (const [page, href] of [
    ['privacy/index.html', '/terms/'], ['privacy/ar/index.html', '/terms/ar/'],
    ['delete-account/index.html', '/terms/'], ['delete-account/ar/index.html', '/terms/ar/'],
  ]) {
    const footer = readFileSync(join(root, page), 'utf8').split('<footer>')[1] ?? '';
    assert.ok(footer.includes(`href="${href}"`), `${page} footer links ${href}`);
  }
});

test('the deletion form asks for a school code (en/ar), looks it up one code at a time, and never lists schools', () => {
  const root = join(ROOT, 'site');
  for (const [page, label, unknown] of [
    ['delete-account/index.html', 'School code', "We couldn't find that school code. Check it with your school."],
    ['delete-account/ar/index.html', 'رمز المدرسة', 'لم نجد رمز المدرسة هذا. تحقّق منه لدى مدرستك.'],
  ]) {
    const html = readFileSync(join(root, page), 'utf8');
    assert.match(html, /<input id="school"/, page);
    assert.doesNotMatch(html, /<select id="school"/, page);
    assert.ok(html.includes(`<label for="school">${label}</label>`), page);
    assert.ok(html.includes(unknown.replace("'", "\'")) || html.includes(unknown), page);
    assert.ok(html.includes('haidarmortada30@gmail.com'), page);
  }
  const js = readFileSync(join(root, 'assets/delete-account.js'), 'utf8');
  assert.match(js, /https:\/\/manage\.scoolyz\.com\/api\/v1\/schools\//);
  assert.match(js, /\$\{LOOKUP\}\$\{encodeURIComponent\(code\)\}/);
  assert.doesNotMatch(js, /index\.json|<option|createElement\('option'\)/);
  assert.match(js, /const TO = 'haidarmortada30@gmail\.com'/);
});

test('the home page (en/ar) forwards to demo.scoolyz.com; the other pages stay', () => {
  const root = join(ROOT, 'site');
  for (const page of ['index.html', 'ar/index.html']) {
    const html = readFileSync(join(root, page), 'utf8');
    assert.ok(html.includes('<meta http-equiv="refresh" content="0; url=https://demo.scoolyz.com/">'), page);
    assert.ok(html.includes("location.replace('https://demo.scoolyz.com/')"), page);
  }
  for (const page of ['privacy/index.html', 'privacy/ar/index.html', 'terms/index.html', 'terms/ar/index.html', 'delete-account/index.html', 'delete-account/ar/index.html']) {
    assert.doesNotMatch(readFileSync(join(root, page), 'utf8'), /http-equiv="refresh"/, page);
  }
});
