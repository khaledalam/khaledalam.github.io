// The homepage, CV and inflation pages in every language except Arabic, which has its own strings files (see build.mjs).
//
//   _i18n/languages.json   the languages: name, hreflang, locale, direction, path, web font
//   _i18n/<page>/keys.txt    key <tab> fragment of the English page, with the text to translate in ⟦ ⟧
//   _i18n/<page>/<lang>.txt  key <tab> translation
//
// In a translation, <a>…</a> stands for the link in the English text and <code>1</code> for its
// code span: the real tag and code are copied from the English page.

import { untranslated, rewriteLd, absolutize } from './build.mjs';

export const lines = (t) => t.split('\n').filter(Boolean).map((l) => { const i = l.indexOf('\t'); return [l.slice(0, i), l.slice(i + 1)]; });
export const parseKeys = (t) => lines(t).map(([key, f]) => [key, f.replace(/\\n/g, '\n')]);

const HREFLANG = /<!-- hreflang -->[\s\S]*?<!-- \/hreflang -->/;
const MENU = /<!-- languages -->[\s\S]*?<!-- \/languages -->/;

export function hreflang(langs, site, sub = '') {
  const one = (l, path) => `  <link rel="alternate" hreflang="${l}" href="${site}${path}" />`;
  return ['<!-- hreflang -->', ...Object.entries(langs).map(([l, v]) => one(l, v.path + sub)), one('x-default', '/' + sub), '  <!-- /hreflang -->'].join('\n');
}

export function menu(langs, current, sub = '') {
  const items = Object.entries(langs).map(([l, v]) =>
    `      <li><a href="${v.path}${sub}" hreflang="${l}" lang="${v.tag}"${l === current ? ' aria-current="page"' : ''}>${v.name}</a></li>`);
  return `<!-- languages -->
  <details class="lang-menu">
    <summary><span class="sr-only" lang="en">Language: </span>${langs[current].name}</summary>
    <ul>
${items.join('\n')}
    </ul>
  </details>
  <script>document.addEventListener('click',function(e){var d=document.querySelector('.lang-menu');if(d&&!d.contains(e.target))d.open=false})</script>
  <!-- /languages -->`;
}

// Puts the generated blocks into a page; an absent block is an error, not a silent no-op.
export function withLanguages(html, langs, site, current, sub = '') {
  if (!HREFLANG.test(html) || !MENU.test(html)) throw new Error((sub || 'the homepage') + ' lost its <!-- hreflang --> or <!-- languages --> block');
  return html.replace(HREFLANG, () => hreflang(langs, site, sub)).replace(MENU, () => menu(langs, current, sub));
}
export const withoutMenu = (html) => html.replace(MENU, '<!-- languages --><!-- /languages -->');

const BLOG = 'https://blog.khaledalam.net/';

// The blog has every post in every language at /<lang>/<slug>/: link there, never to the English post.
export const blogLinks = (body, lang) => body.replace(/href="https:\/\/blog\.khaledalam\.net\/?((?:[a-z0-9-]+\/)?)"/g, (_, slug) => `href="${BLOG}${lang}/${slug}"`);

// The post list: translated titles (posts.json), local dates and the feed of this language.
export function postList(html, lang, tag, titles) {
  const errors = [];
  const out = html.replace(/<ul class="posts"[^>]*>([\s\S]*?)<\/ul>/, (_, items) => `<ul class="posts" data-feed="${BLOG}${lang}/feed.xml">` +
    items.replace(/<li><a href="[^"]*\/([a-z0-9-]+)\/">[\s\S]*?<\/a><time datetime="([^"]*)">[^<]*<\/time>/g, (_, slug, date) => {
      const title = titles[slug]?.[lang];
      if (!title) errors.push(`${lang}: _i18n/home/posts.json has no title for ${slug}`);
      const when = new Date(date).toLocaleDateString(lang === 'ar' ? 'ar-u-nu-latn' : tag, { month: 'short', year: 'numeric', timeZone: 'UTC' });
      return `<li><a href="${BLOG}${lang}/${slug}/">${String(title).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</a><time datetime="${date}">${when}</time>`;
    }) + '</ul>');
  return { html: out, errors };
}

export function buildTranslated({ page, english, keys, strings, lang, langs, cfg, css, titles, head = '' }) {
  const sub = page.sub;
  const L = langs[lang];
  const errors = [];
  const tr = new Map(lines(strings));
  let html = withoutMenu(english);

  // Same English page with every slot blanked: anything still readable has no key.
  let blank = html;
  for (const [key, f] of keys) {
    const en = f.replace(/[⟦⟧]/g, '');
    const slot = f.match(/⟦([\s\S]*)⟧/)[1];
    if (!html.includes(en)) { errors.push(`${key}: not found in ${page.src} (English changed?): ${en.slice(0, 120)}`); continue; }
    let t = tr.get(key);
    if (!t) { errors.push(`${lang}: no translation for ${key}`); continue; }
    const link = slot.match(/<a [^>]*>/);
    const code = slot.match(/<code>[\s\S]*?<\/code>/);
    if (!!link !== t.includes('<a>') || !!code !== t.includes('<code>1</code>')) errors.push(`${lang}: ${key} lost its link or code`);
    if (link) t = t.replace('<a>', () => link[0]);
    if (code) t = t.replace('<code>1</code>', () => code[0]);
    if (/="⟦/.test(f) && t.includes('"')) errors.push(`${lang}: ${key} has a double quote inside an attribute`);
    html = html.split(en).join(f.replace(/⟦[\s\S]*⟧/, () => t));
    blank = blank.split(en).join(f.replace(/⟦[\s\S]*⟧/, ' '));
  }
  if (!sub && !html.includes('<ul class="posts" data-feed=')) errors.push('index.html has no post list');
  blank = blank.replace(/<ul class="posts"[\s\S]*?<\/ul>/, ' ');
  for (const [line, words] of untranslated(blank, cfg.allow)) errors.push(`${page.src} has text without a key: ${words.join(', ')}  ←  "${line}"`);

  // In right-to-left text a trailing () would jump to the front of the name.
  if (L.dir === 'rtl') html = html.replace('inNamespace()</a>', 'inNamespace()&lrm;</a>');
  html = html.replace('<html lang="en">', `<html lang="${L.tag}" dir="${L.dir}">`);
  html = absolutize(html, '/' + sub);
  const en = cfg.site + '/' + sub;
  const url = cfg.site + L.path + sub;
  html = html.replace(`<link rel="canonical" href="${en}" />`, `<link rel="canonical" href="${url}" />`);
  html = html.replace(`<meta property="og:url" content="${en}" />`, `<meta property="og:url" content="${url}" />`);
  html = html.replace('<meta property="og:locale" content="en_US" />', `<meta property="og:locale" content="${L.locale}" />\n  <meta property="og:locale:alternate" content="en_US" />`);
  html = rewriteLd(html, cfg.site, '/' + sub, L.path + sub, tr.get('title') || tr.get('listTitle'), L.tag);
  // Links in the body go to the pages that exist in this language.
  const at = html.indexOf('</head>');
  let body = html.slice(at);
  for (const to of cfg.translated) for (const from of [`/${to}`, `${cfg.site}/${to}`]) body = body.split(`href="${from}"`).join(`href="${L.path}${to}"`);
  if (L.dir === 'rtl') body = body.replace('>← Khaled Alam</a>', '>→ Khaled Alam</a>');
  const list = postList(blogLinks(body, lang), lang, L.tag, titles);
  errors.push(...list.errors);
  html = html.slice(0, at) + list.html;
  if (head) html = html.replace('</head>', () => head + '</head>');
  const font = L.font && `https://fonts.googleapis.com/css2?family=${L.font}&display=swap`;
  const fontTags = font ? `  <link rel="preload" as="style" href="${font}" onload="this.onload=null;this.rel='stylesheet'" />\n  <noscript><link rel="stylesheet" href="${font}" /></noscript>\n` : '';
  if (css) html = html.replace('</head>', () => `${fontTags}  <style id="lang-css">\n${css}\n  </style>\n</head>`);
  html = html.replace(/(<head>\s*)/, `$1<!-- Generated by _i18n/build.mjs from ${page.src} and _i18n/${page.dir}/${lang}.txt. Edit those, then run: node _i18n/build.mjs -->\n  `);
  return { html: withLanguages(html, langs, cfg.site, lang, sub), errors };
}

// The inflation page builds its interface in a script; it reads these strings and names from window.I18N.
export function inflationHead({ strings, english, lang, langs, iso, regions, overrides }) {
  const L = langs[lang];
  const all = Object.fromEntries(lines(strings));
  const en = Object.fromEntries(lines(english));
  const errors = [];
  const marks = (s) => (s.match(/\{\d\}|<\/?a\d?>|\|/g) || []).sort().join();
  const t = {};
  for (const [k, v] of Object.entries(en)) {
    if (!all[k]) errors.push(`${lang}: inflation has no ${k}`);
    else if (marks(v) !== marks(all[k])) errors.push(`${lang}: inflation ${k} has different placeholders`);
    t[k] = all[k];
  }
  const dn = new Intl.DisplayNames([L.tag], { type: 'region', fallback: 'none' });
  const countries = Object.fromEntries(Object.entries(iso).map(([a3, a2]) => [a3, dn.of(a2)]).filter(([, n]) => n));
  // Names that should match the wording of the English page rather than the Unicode data.
  for (const [a3, byLang] of Object.entries(overrides)) if (byLang[lang]) countries[a3] = byLang[lang];
  const zip = (names, list) => Object.fromEntries(names.map((n, i) => [n, list[i]]));
  const names = { countries, regions: zip(regions, all.regions.split('|')), income: zip(en.income.split('|'), all.income.split('|')), sources: {} };
  const json = JSON.stringify({ lang: L.tag, t, names }).replace(/</g, '\\u003c');
  return { head: `  <script>window.I18N = ${json};</script>\n`, errors };
}
