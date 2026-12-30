// Builds the translated pages of khaledalam.net from the English ones.
// The Arabic pages are described below; the homepage in the other languages is in home.mjs.
//
//   node _i18n/build.mjs          (from the repo root)
//
// The English page is the source of truth. For each page in _i18n/pages.json:
//   1. take the English HTML,
//   2. replace every translated fragment listed in _i18n/ar/<page>.txt,
//   3. switch the page to Arabic: lang/dir, canonical, Open Graph locale, Arabic font,
//      RTL style overrides, internal links to their /ar/ versions, JSON-LD,
//   4. refuse to write the page if any English text is left untranslated,
//      or if a listed English fragment no longer exists (the English page changed).
//
// _i18n/ starts with an underscore, so GitHub Pages (Jekyll) does not publish it.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addToSitemap } from '../_books/build.mjs';
import { buildTranslated, inflationHead, parseKeys, withLanguages, withoutMenu, postList } from './home.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

// "@@" starts an English fragment, "==" starts its Arabic replacement.
export function parseStrings(text) {
  const pairs = [];
  const blocks = text.split(/^@@[ \t]*$/m).slice(1);
  for (const b of blocks) {
    const i = b.search(/^==[ \t]*$/m);
    if (i < 0) throw new Error('fragment without "==" line:\n' + b.slice(0, 200));
    const en = b.slice(0, i).replace(/^\n/, '').replace(/\n$/, '');
    const ar = b.slice(i).replace(/^==[ \t]*\n?/, '').replace(/\n+$/, '');
    if (!en) throw new Error('empty English fragment before:\n' + ar.slice(0, 120));
    pairs.push([en, ar]);
  }
  return pairs;
}

const count = (s, sub) => s.split(sub).length - 1;

// Visible text that still contains Latin words, ignoring allowed names and anything marked lang="en".
export function untranslated(html, allow) {
  let t = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<code[\s\S]*?<\/code>/gi, ' ')
    .replace(/<head>[\s\S]*?<\/head>/i, (h) => {
      // In <head> only the human-readable bits count.
      const keep = [...h.matchAll(/<title>([\s\S]*?)<\/title>|<meta (?:name|property)="(?:description|og:title|og:description|og:image:alt|twitter:title|twitter:description|twitter:image:alt)" content="([^"]*)"/g)];
      return ' ' + keep.map((m) => m[1] || m[2]).join(' \n ') + ' ';
    });
  // Drop whole elements marked as English (no nesting of the same tag inside them on these pages).
  for (let i = 0; i < 5; i++) t = t.replace(/<(?!html\b)([a-z0-9]+)\b[^>]*\blang="en"[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  // aria-label / alt / title / placeholder are read out, so they count as text.
  const attrs = [...t.matchAll(/\s(?:aria-label|alt|title|placeholder)="([^"]*)"/g)].map((m) => m[1]).join(' \n ');
  t = t.replace(/<[^>]+>/g, ' \n ') + ' \n ' + attrs;
  t = t.replace(/&[a-z#0-9]+;/gi, ' ');
  const allowed = new Set(allow.map((w) => w.toLowerCase()));
  const leftovers = new Map();
  for (const line of t.split('\n')) {
    const words = line.match(/[A-Za-z][A-Za-z0-9.+#'’_-]*[A-Za-z0-9+#]|[A-Za-z]/g) || [];
    const bad = words.filter((w) => w.length > 1 && !allowed.has(w.toLowerCase()) && !/^[A-Z0-9.+#-]+$/.test(w) && !/\.(com|net|org|dev|io)$/i.test(w));
    if (bad.length) leftovers.set(line.trim().slice(0, 140), bad);
  }
  return leftovers;
}

export function absolutize(html, pagePath) {
  // Relative src/href resolve differently one folder deeper, so make them root-relative.
  return html.replace(/\b(src|href|imagesrcset)="(?!https?:|\/|#|mailto:|data:|tel:)([^"]+)"/g, (m, attr, v) => {
    const u = new URL(v, 'https://x' + pagePath);
    return `${attr}="${u.pathname}${u.search}${u.hash}"`;
  });
}

export function rewriteLd(html, site, enPath, arPath, arTitle, lang = 'ar') {
  return html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/, (m, body) => {
    const data = JSON.parse(body);
    const graph = data['@graph'] || [data];
    const enUrl = site + enPath;
    const arUrl = site + arPath;
    // WebSite and Person are defined once, on the English homepage; the Arabic page only refers to them.
    const keep = graph.filter((n) => !['WebSite', 'Person'].includes(n['@type']) && String(n['@id'] || '').startsWith(enUrl + '#'));
    const ids = new Set(keep.map((n) => n['@id']));
    const remap = (v) => (typeof v === 'string' && ids.has(v) ? v.replace(enUrl + '#', arUrl + '#') : v === enUrl ? arUrl : v);
    const walk = (o) =>
      Array.isArray(o) ? o.map(walk) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, walk(remap(v))])) : remap(o);
    const out = keep.map((n) => {
      const c = walk(n);
      c.inLanguage = lang;
      if (['WebPage', 'ProfilePage', 'CollectionPage'].includes(c['@type'])) c.name = arTitle;
      return c;
    });
    const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': out }, null, 2).replace(/</g, '\\u003c');
    return `<script type="application/ld+json">\n${json}\n  </script>`;
  });
}

export function buildPage(cfg, page) {
  const site = cfg.site;
  let html = page.menu ? withoutMenu(read(page.src)) : read(page.src);
  const errors = [];

  // 1. translations
  const pairs = parseStrings(read(page.strings));
  for (const [en, ar] of pairs) {
    const n = count(html, en);
    if (n === 0) errors.push(`not found in ${page.src} (English changed?):\n    ${en.slice(0, 160)}`);
    html = html.split(en).join(ar);
  }

  // 2. language, direction, URLs
  html = html.replace(/<html lang="en"[^>]*>/, '<html lang="ar" dir="rtl">');
  html = absolutize(html, page.en);
  const enUrl = site + page.en;
  const arUrl = site + page.ar;
  html = html.replace(`<link rel="canonical" href="${enUrl}" />`, `<link rel="canonical" href="${arUrl}" />`);
  html = html.replace(`<meta property="og:url" content="${enUrl}" />`, `<meta property="og:url" content="${arUrl}" />`);
  html = html.replace('<meta property="og:locale" content="en_US" />', '<meta property="og:locale" content="ar_AR" />\n  <meta property="og:locale:alternate" content="en_US" />');
  if (!page.menu && !html.includes(`hreflang="ar" href="${arUrl}"`)) errors.push(`${page.src} is missing <link rel="alternate" hreflang="ar" href="${arUrl}" />`);
  // Visible links only: the hreflang tags in <head> must keep naming the English page.
  const bodyAt = html.indexOf('</head>');
  const head = html.slice(0, bodyAt);
  let body = html.slice(bodyAt);
  for (const [from, to] of Object.entries(cfg.linkMap)) {
    body = body.split(`href="${from}"`).join(`href="${to}"`);
    body = body.split(`href="${site}${from}"`).join(`href="${to}"`);
  }
  html = head + body;
  // After the link map, so the switch keeps pointing at the English page.
  html = html.replace(/<a class="lang-switch" href="[^"]*" hreflang="ar" lang="ar">العربية<\/a>/, `<a class="lang-switch" href="${page.en}" hreflang="en" lang="en">English</a>`);
  if (!page.menu && !html.includes('class="lang-switch" href="' + page.en + '"')) errors.push(`${page.src} has no language switch`);
  html = html.replace(/ data-feed="[^"]*"/g, cfg.arFeed ? ` data-feed="${cfg.arFeed}"` : '');

  // 3. JSON-LD, font, RTL styles
  const arTitle = (html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
  html = rewriteLd(html, site, page.en, page.ar, arTitle);
  const css = read('_i18n/rtl.css') + (page.css ? '\n' + read(page.css) : '');
  const font = cfg.arabicFont;
  html = html.replace(
    '</head>',
    `  <link rel="preload" as="style" href="${font}" onload="this.onload=null;this.rel='stylesheet'" />\n  <noscript><link rel="stylesheet" href="${font}" /></noscript>\n  <style id="rtl">\n${css}\n  </style>\n</head>`,
  );
  html = html.replace(/(<head>\s*)/, `$1<!-- Generated by _i18n/build.mjs from ${page.src}. Edit the English page and _i18n/, then run: node _i18n/build.mjs -->\n  `);

  // 4. checks
  const left = untranslated(html, cfg.allow);
  for (const [line, words] of left) errors.push(`untranslated in ${page.out}: ${words.join(', ')}  ←  "${line}"`);
  // The language menu goes in last: its names are not Arabic, and its links must not be remapped.
  if (page.menu) html = withLanguages(html, JSON.parse(read('_i18n/languages.json')), site, 'ar', page.en.slice(1));
  const list = postList(html, 'ar', 'ar', JSON.parse(read('_i18n/home/posts.json')));
  errors.push(...list.errors);
  return { html: list.html, errors };
}

export function build({ write = true, only } = {}) {
  const cfg = JSON.parse(read('_i18n/pages.json'));
  const out = {};
  const errors = [];
  const langs = JSON.parse(read('_i18n/languages.json'));
  const urls = cfg.pages.map((pg) => ({ loc: cfg.site + pg.ar, priority: pg.ar === '/ar/' ? '1.0' : '0.8' }));
  if (!only) {
    const opt = (p) => (existsSync(join(ROOT, p)) ? read(p) : '');
    for (const page of cfg.translatedPages) {
      // The English page carries the same generated language menu and hreflang tags.
      const english = withLanguages(read(page.src), langs, cfg.site, 'en', page.sub);
      out[page.src] = english;
      const keys = parseKeys(read(`_i18n/${page.dir}/keys.txt`));
      for (const lang of Object.keys(langs)) {
        if (lang === 'en' || lang === 'ar') continue;
        const strings = read(`_i18n/${page.dir}/${lang}.txt`);
        const rtl = langs[lang].dir === 'rtl' ? read('_i18n/rtl.css') + read(`_i18n/ar/${page.dir}.css`) : '';
        let head = '';
        if (page.dir === 'inflation') {
          const h = inflationHead({ strings, english: read('_i18n/inflation/en.txt'), lang, langs, iso: JSON.parse(read('_i18n/inflation/iso.json')), regions: page.regions, overrides: JSON.parse(read('_i18n/inflation/overrides.json')) });
          head = h.head;
          errors.push(...h.errors);
        }
        const r = buildTranslated({ page, english, keys, strings, lang, langs, cfg, titles: JSON.parse(read('_i18n/home/posts.json')), head, css: rtl + opt(`_i18n/home/${lang}.css`) });
        errors.push(...r.errors);
        out[langs[lang].path.slice(1) + page.sub + 'index.html'] = r.html;
        urls.push({ loc: cfg.site + langs[lang].path + page.sub, priority: page.sub ? '0.7' : '0.9' });
      }
    }
  }
  for (const page of cfg.pages) {
    if (only && page.out !== only) continue;
    const r = buildPage(cfg, page);
    errors.push(...r.errors);
    out[page.out] = r.html;
  }
  if (errors.length) {
    const e = new Error('i18n build failed:\n  ' + errors.join('\n  '));
    e.errors = errors;
    throw e;
  }
  if (write) {
    if (!only) {
      const today = new Date().toISOString().slice(0, 10);
      out['sitemap.xml'] = addToSitemap(read('sitemap.xml'), urls, today);
    }
    for (const [p, html] of Object.entries(out)) {
      mkdirSync(dirname(join(ROOT, p)), { recursive: true });
      writeFileSync(join(ROOT, p), html);
      console.log('wrote', p);
    }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    build({ only: process.argv[2] });
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
