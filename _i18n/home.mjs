// The homepage in every language except Arabic, which has its own strings file (see build.mjs).
//
//   _i18n/languages.json   the languages: name, hreflang, locale, direction, path, web font
//   _i18n/home/keys.txt    key <tab> fragment of index.html, with the text to translate in ⟦ ⟧
//   _i18n/home/<lang>.txt  key <tab> translation
//
// In a translation, <a>…</a> stands for the link in the English text and <code>1</code> for its
// code span: the real tag and code are copied from the English page.

import { untranslated, rewriteLd, absolutize } from './build.mjs';

const lines = (t) => t.split('\n').filter(Boolean).map((l) => { const i = l.indexOf('\t'); return [l.slice(0, i), l.slice(i + 1)]; });
export const parseKeys = (t) => lines(t).map(([key, f]) => [key, f.replace(/\\n/g, '\n')]);

const HREFLANG = /<!-- hreflang -->[\s\S]*?<!-- \/hreflang -->/;
const MENU = /<!-- languages -->[\s\S]*?<!-- \/languages -->/;

export function hreflang(langs, site) {
  const one = (l, path) => `  <link rel="alternate" hreflang="${l}" href="${site}${path}" />`;
  return ['<!-- hreflang -->', ...Object.entries(langs).map(([l, v]) => one(l, v.path)), one('x-default', '/'), '  <!-- /hreflang -->'].join('\n');
}

export function menu(langs, current) {
  const items = Object.entries(langs).map(([l, v]) =>
    `      <li><a href="${v.path}" hreflang="${l}" lang="${v.tag}"${l === current ? ' aria-current="page"' : ''}>${v.name}</a></li>`);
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
export function withLanguages(html, langs, site, current) {
  if (!HREFLANG.test(html) || !MENU.test(html)) throw new Error('index.html lost its <!-- hreflang --> or <!-- languages --> block');
  return html.replace(HREFLANG, () => hreflang(langs, site)).replace(MENU, () => menu(langs, current));
}
export const withoutMenu = (html) => html.replace(MENU, '<!-- languages --><!-- /languages -->');

export function buildHome({ english, keys, strings, lang, langs, cfg, css }) {
  const L = langs[lang];
  const errors = [];
  const tr = new Map(lines(strings));
  let html = withoutMenu(english);

  // Same English page with every slot blanked: anything still readable has no key.
  let blank = html;
  for (const [key, f] of keys) {
    const en = f.replace(/[⟦⟧]/g, '');
    const slot = f.match(/⟦([\s\S]*)⟧/)[1];
    if (!html.includes(en)) { errors.push(`${key}: not found in index.html (English changed?): ${en.slice(0, 120)}`); continue; }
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
  // The post list links to English posts, so it stays English and says so.
  const posts = /<ul class="posts" data-feed=/;
  if (!posts.test(html)) errors.push('index.html has no post list');
  html = html.replace(posts, `<ul class="posts" lang="en" dir="ltr" data-feed=`);
  blank = blank.replace(/<ul class="posts"[\s\S]*?<\/ul>/, ' ');
  for (const [line, words] of untranslated(blank, cfg.allow)) errors.push(`index.html has text without a key: ${words.join(', ')}  ←  "${line}"`);

  // In right-to-left text a trailing () would jump to the front of the name.
  if (L.dir === 'rtl') html = html.replace('inNamespace()</a>', 'inNamespace()&lrm;</a>');
  html = html.replace('<html lang="en">', `<html lang="${L.tag}" dir="${L.dir}">`);
  html = absolutize(html, '/');
  const url = cfg.site + L.path;
  html = html.replace(`<link rel="canonical" href="${cfg.site}/" />`, `<link rel="canonical" href="${url}" />`);
  html = html.replace(`<meta property="og:url" content="${cfg.site}/" />`, `<meta property="og:url" content="${url}" />`);
  html = html.replace('<meta property="og:locale" content="en_US" />', `<meta property="og:locale" content="${L.locale}" />\n  <meta property="og:locale:alternate" content="en_US" />`);
  html = rewriteLd(html, cfg.site, '/', L.path, tr.get('title'), L.tag);
  const font = L.font && `https://fonts.googleapis.com/css2?family=${L.font}&display=swap`;
  const fontTags = font ? `  <link rel="preload" as="style" href="${font}" onload="this.onload=null;this.rel='stylesheet'" />\n  <noscript><link rel="stylesheet" href="${font}" /></noscript>\n` : '';
  if (css) html = html.replace('</head>', () => `${fontTags}  <style id="lang-css">\n${css}\n  </style>\n</head>`);
  html = html.replace(/(<head>\s*)/, `$1<!-- Generated by _i18n/build.mjs from index.html and _i18n/home/${lang}.txt. Edit those, then run: node _i18n/build.mjs -->\n  `);
  return { html: withLanguages(html, langs, cfg.site, lang), errors };
}
