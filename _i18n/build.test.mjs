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

test('every page exists in every language, and all versions point at each other', () => {
  const langs = JSON.parse(readFileSync(new URL('_i18n/languages.json', root), 'utf8'));
  const sitemap = readFileSync(new URL('sitemap.xml', root), 'utf8');
  for (const { sub } of cfg.translatedPages) for (const [lang, L] of Object.entries(langs)) {
    const at = `${lang} /${sub}`;
    const html = readFileSync(new URL('.' + L.path + sub + 'index.html', root), 'utf8');
    assert.match(html, new RegExp(`<html lang="${L.tag}"`), at);
    assert.ok(html.includes(`<link rel="canonical" href="${cfg.site}${L.path}${sub}" />`), `${at} canonical`);
    assert.ok(html.includes(`<meta property="og:locale" content="${L.locale}" />`), `${at} locale`);
    assert.ok(sitemap.includes(`<loc>${cfg.site}${L.path}${sub}</loc>`), `${at} sitemap`);
    for (const [o, O] of Object.entries(langs)) {
      assert.ok(html.includes(`hreflang="${o}" href="${cfg.site}${O.path}${sub}" />`), `${at} hreflang ${o}`);
      assert.ok(html.includes(`<a href="${O.path}${sub}" hreflang="${o}"`), `${at} menu ${o}`);
    }
    assert.equal(html.match(/aria-current="page"/g).length, 1, `${at} current item`);
    for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(m[1]);
  }
});

test('translated homepages link to the blog in their own language', () => {
  const langs = JSON.parse(readFileSync(new URL('_i18n/languages.json', root), 'utf8'));
  for (const [lang, L] of Object.entries(langs)) {
    if (lang === 'en') continue;
    const html = readFileSync(new URL('.' + L.path + 'index.html', root), 'utf8');
    const links = [...html.matchAll(/(?:href|data-feed)="https:\/\/blog\.khaledalam\.net([^"]*)"/g)].map((m) => m[1]);
    assert.ok(links.length > 10, lang);
    for (const l of links) assert.ok(l.startsWith(`/${lang}/`), `${lang}: ${l}`);
    const list = html.match(/<ul class="posts"[\s\S]*?<\/ul>/)[0];
    assert.equal(list.match(/<li>/g).length, 5, lang);
    assert.ok(!list.includes('undefined') && !list.includes('lang="en"'), lang);
  }
});

test('the inflation page has every country name in every language', () => {
  const langs = JSON.parse(readFileSync(new URL('_i18n/languages.json', root), 'utf8'));
  const codes = Object.keys(JSON.parse(readFileSync(new URL('inflation-rate/data.json', root), 'utf8')).countries);
  for (const [lang, L] of Object.entries(langs)) {
    if (lang === 'en' || lang === 'ar') continue;
    const html = readFileSync(new URL('.' + L.path + 'inflation-rate/index.html', root), 'utf8');
    const { names } = JSON.parse(html.match(/window\.I18N = (.*);<\/script>/)[1]);
    assert.deepEqual(codes.filter((c) => !names.countries[c]), [], lang);
  }
});
