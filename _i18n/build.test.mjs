// node --test _i18n/build.test.mjs   (from the repo root)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build, parseStrings, untranslated } from './build.mjs';

const root = new URL('../', import.meta.url);
const cfg = JSON.parse(readFileSync(new URL('_i18n/pages.json', root), 'utf8'));

test('translated pages build cleanly and the files on disk are current', () => {
  const out = build({ write: false });
  for (const [p, html] of Object.entries(out)) assert.equal(readFileSync(new URL(p, root), 'utf8'), html, `${p} is stale: run node _i18n/build.mjs`);
});

test('every English page links to its Arabic twin and back', () => {
  for (const pg of cfg.pages) {
    const en = readFileSync(new URL(pg.src, root), 'utf8');
    const ar = readFileSync(new URL(pg.out, root), 'utf8');
    assert.match(en, new RegExp(`hreflang="ar" href="${cfg.site}${pg.ar}"`));
    assert.match(en, new RegExp(pg.menu ? `<a href="${pg.ar}" hreflang="ar"` : `class="lang-switch" href="${pg.ar}"`));
    assert.match(ar, /<html lang="ar" dir="rtl">/);
    assert.match(ar, new RegExp(`<link rel="canonical" href="${cfg.site}${pg.ar}" />`));
    assert.match(ar, new RegExp(pg.menu ? `<a href="${pg.en}" hreflang="en"` : `class="lang-switch" href="${pg.en}" hreflang="en"`));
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

test('the homepage exists in every language, and all versions point at each other', () => {
  const langs = JSON.parse(readFileSync(new URL('_i18n/languages.json', root), 'utf8'));
  const sitemap = readFileSync(new URL('sitemap.xml', root), 'utf8');
  for (const [lang, L] of Object.entries(langs)) {
    const html = readFileSync(new URL('.' + L.path + 'index.html', root), 'utf8');
    assert.match(html, new RegExp(`<html lang="${L.tag}"`), lang);
    assert.ok(html.includes(`<link rel="canonical" href="${cfg.site}${L.path}" />`), `${lang} canonical`);
    assert.ok(html.includes(`<meta property="og:locale" content="${L.locale}" />`), `${lang} locale`);
    assert.ok(sitemap.includes(`<loc>${cfg.site}${L.path}</loc>`), `${lang} sitemap`);
    for (const [o, O] of Object.entries(langs)) {
      assert.ok(html.includes(`hreflang="${o}" href="${cfg.site}${O.path}" />`), `${lang} hreflang ${o}`);
      assert.ok(html.includes(`<a href="${O.path}" hreflang="${o}"`), `${lang} menu ${o}`);
    }
    assert.equal(html.match(/aria-current="page"/g).length, 1, `${lang} current item`);
    for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(m[1]);
  }
});
