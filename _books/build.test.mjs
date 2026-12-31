// node --test _books/build.test.mjs   (from the repo root)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  build, validate, renderLibrary, renderLanding, formatPublicationDate, addToSitemap,
} from './build.mjs';

const data = JSON.parse(readFileSync(new URL('./books.json', import.meta.url), 'utf8'));
const i18n = JSON.parse(readFileSync(new URL('./i18n.json', import.meta.url), 'utf8'));
const freedom = data.books.find((b) => b.slug === 'freedom');
// The same book once its cover, length and format are confirmed.
const { draft, coverReady, ...confirmed } = { ...freedom, pages: 125 };
const confirmedData = { ...data, books: [confirmed] };
const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

test('books.json is valid', () => {
  assert.deepEqual(validate(data, i18n), []);
});

test('validate catches a broken record', () => {
  const bad = { books: [{ slug: 'Bad Slug', status: 'soon', publicationDate: 'Jan 2027', editions: { fr: { path: 'x' } } }] };
  const errors = validate(bad, i18n);
  assert.ok(errors.some((e) => e.includes('slug')));
  assert.ok(errors.some((e) => e.includes('status')));
  assert.ok(errors.some((e) => e.includes('publicationDate')));
  assert.ok(errors.some((e) => e.includes('no i18n strings')));
  assert.ok(errors.some((e) => e.includes('missing displayTitle')));
});

test('publication date reads as the copy expects', () => {
  assert.equal(formatPublicationDate('2027-01', 'ar-u-nu-latn'), 'يناير 2027');
  assert.equal(formatPublicationDate('2027-01', 'en-US'), 'January 2027');
});

test('generated files on disk are up to date with the data', () => {
  const files = build({ write: false });
  for (const [path, html] of Object.entries(files)) {
    if (path === 'sitemap.xml') continue;
    assert.equal(readFileSync(new URL('../' + path, import.meta.url), 'utf8'), html, `${path} is stale: run node _books/build.mjs`);
  }
});

test('Freedom landing page: Arabic RTL, exact copy, SEO, and nothing extra', () => {
  const html = renderLanding(data, i18n, freedom, 'ar', 'v');
  assert.match(html, /<html lang="ar" dir="rtl">/);
  for (const s of [
    'قريباً — يناير 2027', 'لا تكن عبداً لشيء', 'لا للأشخاص، لا للأشياء، لا للأماكن', 'كتاب جديد عن الحرية التي تبدأ من الداخل.',
    'أين تجد الكتاب؟', 'عرض تفاصيل الشراء', '<p>سنعلن قريباً عن أماكن البيع.</p>', 'href="/ar/#newsletter"',
  ]) assert.ok(html.includes(s), s);
  assert.match(html, /<title>لا تكن عبداً لشيء \| قريباً<\/title>/);
  assert.match(html, /<meta name="description" content="كتاب جديد قريباً في يناير 2027." \/>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/khaledalam.net\/books\/freedom\/" \/>/);
  assert.match(html, /<meta property="og:locale" content="ar_AR" \/>/);
  assert.match(html, /<meta property="og:image" content="https:\/\/khaledalam.net\/books\/freedom\/og.jpg" \/>/);
  assert.match(html, /hreflang="en" href="https:\/\/khaledalam.net\/en\/books\/freedom\/"/);
  assert.match(html, /<a class="edition" href="\/en\/books\/freedom\/" hreflang="en" lang="en">English<\/a>/);
  assert.match(html, /<a href="\/ar\/books\/">الكتب<\/a>/, 'Arabic crumbs go to the Arabic library');
  assert.match(html, /<a class="home" href="\/ar\/">خالد علام<\/a>/);
  assert.ok(!html.includes('Khaled Alam</a>'), 'Arabic page names the author in Arabic');
  assert.ok(!/\$|USD|AED|EGP|جنيه/i.test(html.replace(/<script[\s\S]*?<\/script>/g, '')), 'no price');
  assert.equal(ld(html).length, 1);
  assert.ok(ld(html)[0]['@graph'].some((n) => n['@type'] === 'Book' && n.author['@id'] === 'https://khaledalam.net/#person'));
  // nothing is sold or collected on the page itself
  assert.ok(!/<form|stripe|checkout|type="email"/i.test(html));
  assert.match(html, /<script src="\/books\/interest.js\?v=v" defer>/);
});

test('library: one card per record, from the data alone', () => {
  const html = renderLibrary(data, i18n);
  assert.equal((html.match(/<li class="book">/g) || []).length, data.books.length);
  for (const s of ['<h1>Books by Khaled Alam</h1>', 'Arabic first, with English editions to follow.', 'Love sincerely.', 'href="/en/books/freedom/#where-to-buy">Where to buy</a>', 'https://www.tiktok.com/@khaledalamspace', 'Freedom', 'لا تكن عبداً لشيء', 'Do Not Be a Slave to Anything', 'Coming soon', 'January 2027', 'href="/en/books/freedom/"', 'English edition planned'])
    assert.ok(html.includes(s), s);
  assert.match(html, /<link rel="canonical" href="https:\/\/khaledalam.net\/books\/" \/>/);
  const graph = ld(html)[0]['@graph'];
  assert.equal(graph[0].mainEntity.itemListElement.length, data.books.length);

  const two = { ...data, books: [...data.books, { ...freedom, slug: 'second', displayTitle: 'Second', landingPageUrl: '/books/second/', status: 'published', editions: {} }] };
  const html2 = renderLibrary(two, i18n);
  assert.equal((html2.match(/<li class="book">/g) || []).length, 2);
  assert.ok(html2.includes('Available now'));
  assert.ok(!/first book/i.test(html));
});

test('an English edition adds its own page and hreflang on both', () => {
  const en = {
    ...freedom,
    editions: {
      ...freedom.editions,
      en: { path: '/en/books/freedom/', title: 'Do Not Be a Slave to Anything', seoTitle: 'Do Not Be a Slave to Anything | Coming soon', seoDescription: 'A new book, coming January 2027.' },
    },
  };
  const ar = renderLanding(data, i18n, en, 'ar', 'v');
  const enHtml = renderLanding(data, i18n, en, 'en', 'v');
  assert.match(enHtml, /<html lang="en" dir="ltr">/);
  assert.match(enHtml, /<link rel="canonical" href="https:\/\/khaledalam.net\/en\/books\/freedom\/" \/>/);
  assert.match(enHtml, /data-book="freedom" data-lang="en"/);
  for (const h of [ar, enHtml]) {
    assert.match(h, /hreflang="ar" href="https:\/\/khaledalam.net\/books\/freedom\/"/);
    assert.match(h, /hreflang="en" href="https:\/\/khaledalam.net\/en\/books\/freedom\/"/);
  }
});

test('English edition of Freedom: honest about which edition comes first', () => {
  const html = renderLanding(data, i18n, freedom, 'en', 'v');
  for (const s of ['Arabic edition · January 2027 · English edition to follow', 'Do Not Be a Slave to Anything', 'Not to people, not to things, not to places',
    'See buying details', 'href="/#newsletter"', 'href="/books/">Books</a>', 'href="/books/freedom/" hreflang="ar" lang="ar">العربية</a>'])
    assert.ok(html.includes(s), s);
  assert.ok(!html.includes('Coming soon — January 2027'), 'the English edition is not dated January 2027');
  assert.ok(!/first book/i.test(html));
});

test('Arabic library: RTL, Arabic titles, links to the Arabic edition', () => {
  const html = renderLibrary(data, i18n, 'ar');
  assert.match(html, /<html lang="ar" dir="rtl">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/khaledalam.net\/ar\/books\/" \/>/);
  for (const s of ['<h1>كتب خالد علام</h1>', 'عن المؤلف', 'href="/books/freedom/#where-to-buy">أين تجد الكتاب؟</a>', '<a href="/books/freedom/">لا تكن عبداً لشيء</a>', 'متوقع في', 'يناير 2027', 'النسخة الإنجليزية قادمة',
    'hreflang="en" href="https://khaledalam.net/books/"', '<a href="/books/" hreflang="en" lang="en">English</a>', 'href="/ar/">→ خالد علام'])
    assert.ok(html.includes(s), s);
  const en = renderLibrary(data, i18n, 'en');
  assert.ok(en.includes('href="/en/books/freedom/">Freedom</a>'), 'English library links to the English edition');
  assert.ok(en.includes('<a href="/ar/books/" hreflang="ar" lang="ar">العربية</a>'));
});

test('where to buy: a placeholder until there are shops, then their links', () => {
  assert.ok(!renderLanding(data, i18n, { ...freedom, whereToBuy: undefined }, 'ar', 'v').includes('data-shop'));
  const shop = { id: 'my-shop', name: { ar: 'مكتبة', en: 'Shop <1>' }, url: 'https://shop.example/a?b=1&c=2', price: { ar: '١٠٠', en: 'EGP 100' } };
  const out = { ...freedom, whereToBuy: { publisher: { ar: 'دار', en: 'House' }, shops: [shop, { id: 'fair', name: { ar: 'المعرض', en: 'Book fair' } }] } };
  const html = renderLanding(data, i18n, out, 'en', 'v');
  assert.ok(html.includes('<a href="https://shop.example/a?b=1&amp;c=2" target="_blank" rel="noopener" data-shop="my-shop">Shop &lt;1&gt;</a><span class="shop-note">EGP 100</span>'));
  assert.ok(html.includes('<b>Book fair</b>') && html.includes('Publisher: House'));
  assert.ok(!html.includes('<p>The shops will be announced soon.</p>'));
  assert.deepEqual(validate({ ...data, books: [out] }, i18n), []);
  const bad = { ...freedom, whereToBuy: { shops: [{ id: 'Bad Id', name: { ar: 'x' }, url: 'javascript:1' }] } };
  assert.equal(validate({ ...data, books: [bad] }, i18n).length, 3);
});

test('sitemap update is idempotent', () => {
  const xml = '<urlset>\n</urlset>';
  const once = addToSitemap(xml, [{ loc: 'https://x/books/', priority: '0.8' }], '2026-12-18');
  assert.equal(addToSitemap(once, [{ loc: 'https://x/books/', priority: '0.8' }], '2027-01-01'), once);
});

test('every page shows the Arabic cover until there is an English edition; share pictures follow the language', () => {
  assert.ok(renderLanding(confirmedData, i18n, confirmed, 'en', 'v').includes('src="/books/freedom/cover-560.webp"'));
  assert.ok(renderLanding(confirmedData, i18n, confirmed, 'en', 'v').includes('content="https://khaledalam.net/en/books/freedom/og.jpg"'));
  assert.ok(renderLanding(confirmedData, i18n, confirmed, 'ar', 'v').includes('src="/books/freedom/cover-560.webp"'));
  assert.ok(renderLibrary(confirmedData, i18n, 'en').includes('src="/books/freedom/cover-560.webp"'));
  assert.ok(renderLibrary(confirmedData, i18n, 'ar').includes('src="/books/freedom/cover-560.webp"'));
});

test('a draft book shows placeholders, never the unconfirmed cover, length or format', () => {
  const langs = Object.keys(JSON.parse(readFileSync(new URL('../_i18n/languages.json', import.meta.url), 'utf8')));
  const d = { ...data, books: [{ ...confirmed, draft: true, draftOgImage: { ar: '/a.jpg', en: '/e.jpg' } }] };
  const pages = [...langs.map((l) => [l, renderLibrary(d, i18n, l)]), ...['ar', 'en'].map((l) => [l, renderLanding(d, i18n, d.books[0], l, 'v')])];
  for (const [l, html] of pages) {
    assert.ok(html.includes(`>${i18n[l].coverSoon}</span>`), `${l} cover placeholder`);
    assert.ok(!/cover(-560)?\.webp|\/og\.jpg|numberOfPages|bookFormat|undefined/.test(html), `${l} leaks an unconfirmed detail`);
  }
  for (const l of langs) assert.equal(renderLibrary(d, i18n, l).split(`<dd>${i18n[l].toBeAnnounced}</dd>`).length - 1, 2, l);
});

test('a draft book with a ready cover shows the cover, and still no length or format', () => {
  for (const html of [renderLibrary(data, i18n, 'en'), renderLanding(data, i18n, freedom, 'ar', 'v'), renderLanding(data, i18n, freedom, 'en', 'v')]) {
    assert.ok(html.includes('src="/books/freedom/cover-560.webp"') && html.includes('/og.jpg'));
    assert.ok(!/cover-soon|og-soon|numberOfPages|bookFormat|undefined/.test(html));
  }
});

test('a confirmed book shows its cover, length and format', () => {
  const html = renderLibrary(confirmedData, i18n);
  for (const s of ['125 pages', 'Printed book', '"numberOfPages": 125']) assert.ok(html.includes(s), s);
  assert.ok(!html.includes('cover-soon'));
  assert.match(renderLanding(confirmedData, i18n, confirmed, 'ar', 'v'), /width="1000" height="1419"/);
});

test('Both landing pages carry the self-hosted author video', () => {
  const ar = renderLanding(data, i18n, freedom, 'ar', 'v');
  assert.match(ar, /<video controls playsinline preload="none" poster="\/books\/freedom\/media\/announcement-ar-poster.webp"/);
  assert.ok(ar.includes('<source src="/books/freedom/media/announcement-ar.mp4" type="video/mp4" />'));
  assert.ok(ld(ar)[0]['@graph'].some((n) => n['@type'] === 'VideoObject' && n.duration === 'PT11S' && n.inLanguage === 'ar'));
  assert.ok(!/tiktok\.com\/embed|instagram\.com\/embed/.test(ar), 'no third-party embed');
  const en = renderLanding(data, i18n, freedom, 'en', 'v');
  assert.ok(en.includes('<source src="/books/freedom/media/announcement-ar.mp4" type="video/mp4" />'));
  assert.ok(ld(en)[0]['@graph'].some((n) => n['@type'] === 'VideoObject' && n.inLanguage === 'ar'));
});

test('the library exists in every language and leads to an edition the reader can use', () => {
  const langs = JSON.parse(readFileSync(new URL('../_i18n/languages.json', import.meta.url), 'utf8'));
  for (const [lang, L] of Object.entries(langs)) {
    const html = renderLibrary(data, i18n, lang);
    assert.ok(html.includes(`<link rel="canonical" href="https://khaledalam.net${L.path}books/" />`), lang);
    assert.ok(!html.includes('undefined'), `${lang} has a missing string`);
    assert.ok(html.includes(`href="${lang === 'ar' ? '/books/freedom/' : '/en/books/freedom/'}"`), `${lang} book link`);
    for (const b of data.books) assert.ok(b.tagline[lang] && b.shortDescription[lang] && b.coverImage.alt[lang], `${lang} ${b.slug}`);
  }
});
