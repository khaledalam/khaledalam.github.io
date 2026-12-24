// node --test _i18n/build.test.mjs   (from the repo root)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build, parseStrings, untranslated } from './build.mjs';

const root = new URL('../', import.meta.url);
const cfg = JSON.parse(readFileSync(new URL('_i18n/pages.json', root), 'utf8'));

test('Arabic pages build cleanly and the files on disk are current', () => {
  const out = build({ write: false });
  for (const [p, html] of Object.entries(out)) assert.equal(readFileSync(new URL(p, root), 'utf8'), html, `${p} is stale: run node _i18n/build.mjs`);
});

test('every English page links to its Arabic twin and back', () => {
  for (const pg of cfg.pages) {
    const en = readFileSync(new URL(pg.src, root), 'utf8');
    const ar = readFileSync(new URL(pg.out, root), 'utf8');
    assert.match(en, new RegExp(`hreflang="ar" href="${cfg.site}${pg.ar}"`));
    assert.match(en, new RegExp(`class="lang-switch" href="${pg.ar}"`));
    assert.match(ar, /<html lang="ar" dir="rtl">/);
    assert.match(ar, new RegExp(`<link rel="canonical" href="${cfg.site}${pg.ar}" />`));
    assert.match(ar, new RegExp(`class="lang-switch" href="${pg.en}" hreflang="en"`));
    for (const lang of ['en', 'x-default']) assert.ok(ar.includes(`hreflang="${lang}" href="${cfg.site}${pg.en}"`), `${pg.out} hreflang ${lang}`);
    assert.ok(!/first book|كتابي الأول/i.test(ar));
  }
});

test('the checker catches English left behind', () => {
  const html = '<html lang="ar"><head><title>عنوان</title></head><body><p>مرحبا Hello world</p><p lang="en">Ignored here</p><code>fine()</code></body></html>';
  const left = untranslated(html, cfg.allow);
  assert.deepEqual([...left.values()].flat(), ['Hello', 'world']);
});

test('the strings file format', () => {
  assert.deepEqual(parseStrings('notes\n@@\n<b>Hi</b>\n==\n<b>أهلاً</b>\n\n@@\na\nb\n==\nج\n'), [['<b>Hi</b>', '<b>أهلاً</b>'], ['a\nb', 'ج']]);
});
