// Generates the Books pages from _books/books.json + _books/i18n.json.
//
//   node _books/build.mjs        (from the repo root)
//
// Writes:
//   books/index.html                      the library
//   <edition.path>index.html              one landing page per book edition
//                                         (/books/freedom/, later /en/books/freedom/)
//   sitemap.xml                           adds any book URL that is missing
//
// _books/ starts with an underscore, so GitHub Pages (Jekyll) does not publish it.
// The generated HTML is committed; there is no build step on Pages.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hreflang, menu } from '../_i18n/home.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// "2027-01" -> "يناير 2027" / "January 2027"; "2027-01-15" -> full date.
export function formatPublicationDate(value, locale) {
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const opts = d ? { day: 'numeric', month: 'long', year: 'numeric' } : m ? { month: 'long', year: 'numeric' } : { year: 'numeric' };
  // Strip bidi marks some ICU versions insert, so the text matches the copy exactly.
  return new Intl.DateTimeFormat(locale, { ...opts, timeZone: 'UTC' }).format(date).replace(/[\u200E\u200F\u061C]/g, '');
}

const VALID_STATUS = new Set(['coming-soon', 'published']);

export function validate(data, i18n) {
  const errors = [];
  const slugs = new Set();
  for (const b of data.books) {
    const at = `book "${b.slug}"`;
    if (!/^[a-z0-9-]+$/.test(b.slug || '')) errors.push(`${at}: slug must be lowercase letters, digits, dashes`);
    if (slugs.has(b.slug)) errors.push(`${at}: duplicate slug`);
    slugs.add(b.slug);
    for (const k of ['displayTitle', 'titleAr', 'coverImage', 'publicationDate', 'status', 'availableLanguages', 'landingPageUrl']) {
      if (b[k] === undefined || b[k] === null || b[k] === '') errors.push(`${at}: missing ${k}`);
    }
    if (!VALID_STATUS.has(b.status)) errors.push(`${at}: status must be coming-soon or published`);
    if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(b.publicationDate || '')) errors.push(`${at}: publicationDate must be YYYY, YYYY-MM or YYYY-MM-DD`);
    if (b.coverImage && !(b.coverImage.width && b.coverImage.height)) errors.push(`${at}: coverImage needs width and height`);
    for (const [lang, ed] of Object.entries(b.editions || {})) {
      // Most languages only have the library strings; a landing page also needs the signup ones.
      if (!i18n[lang]?.signupHeading) errors.push(`${at}: no i18n strings for edition language "${lang}"`);
      if (!/^\/.*\/$/.test(ed.path || '')) errors.push(`${at}: edition ${lang} path must start and end with /`);
      for (const k of ['title', 'seoTitle', 'seoDescription']) if (!ed[k]) errors.push(`${at}: edition ${lang} missing ${k}`);
    }
  }
  return errors;
}

// ---------- shared fragments ----------

const ANALYTICS = `
  <!-- Google Analytics (async, never blocks rendering). No page views are sent for visitors who send Do Not Track or Global Privacy Control. -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-1VE9JR3KNR"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag() { dataLayer.push(arguments); }
    if (navigator.doNotTrack !== "1" && !navigator.globalPrivacyControl) {
      gtag("js", new Date());
      gtag("config", "G-1VE9JR3KNR");
    }
  </script>`;

const TAWK = `
  <!-- tawk.to live chat: visitor and chat alerts go to the tawk.to mobile app. -->
  <script>
    var Tawk_API = Tawk_API || {}, Tawk_LoadStart = new Date();
    (function () {
      var s = document.createElement("script");
      s.async = true;
      s.src = "https://embed.tawk.to/6abde2ec5a394b3443302b74/1k3qrsqrl";
      s.charset = "UTF-8";
      s.setAttribute("crossorigin", "*");
      document.body.appendChild(s);
    })();
  </script>`;

function fontLinks(families) {
  const href = `https://fonts.googleapis.com/css2?${families.map((f) => 'family=' + f).join('&')}&display=swap`;
  return `<link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="preload" as="style" href="${esc(href)}" onload="this.onload=null;this.rel='stylesheet'" />
  <noscript><link rel="stylesheet" href="${esc(href)}" /></noscript>`;
}

function socialMeta({ site, url, title, description, locale, altLocales = [], image, imageAlt, type = 'website' }) {
  return `<link rel="canonical" href="${esc(url)}" />
  <meta property="og:type" content="${type}" />
  <meta property="og:site_name" content="Khaled Alam" />
  <meta property="og:locale" content="${locale}" />
${altLocales.map((l) => `  <meta property="og:locale:alternate" content="${l}" />\n`).join('')}  <meta property="og:url" content="${esc(url)}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:image" content="${esc(site + image.src)}" />
  <meta property="og:image:width" content="${image.width}" />
  <meta property="og:image:height" content="${image.height}" />
  <meta property="og:image:alt" content="${esc(imageAlt)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:site" content="@KhaledAlamXYZ" />
  <meta name="twitter:creator" content="@KhaledAlamXYZ" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${esc(site + image.src)}" />`;
}

const jsonLd = (obj) =>
  `<script type="application/ld+json">\n${JSON.stringify(obj, null, 2).replace(/</g, '\\u003c')}\n  </script>`;

// An edition can override the book's cover and social image (the English edition has its own cover).
export const coverFor = (b, lang) => ({ ...b.coverImage, ...(b.editions?.[lang]?.coverImage || {}) });
export const ogFor = (b, lang) => ({
  ...b.ogImage,
  ...(b.editions?.[lang]?.ogImage || {}),
  ...(b.draft && b.draftOgImage ? { src: b.draftOgImage[lang] || b.draftOgImage.en } : {}),
});

// While a book is a draft its cover, length and format are not confirmed, so the pages show placeholders.
const coverAlt = (b, lang, t) =>
  b.draft ? `${lang === 'ar' ? b.titleAr : b.titleEn || b.titleAr}: ${t.coverSoon}` : b.coverImage.alt[lang] || b.coverImage.alt.en;

const coverPlaceholder = (title, t, attrs = '') => `<div class="cover-soon"${attrs}>
            <span class="cs-title">${esc(title)}</span>
            <span class="cs-note">${esc(t.coverSoon)}</span>
          </div>`;

const COVER_SOON_CSS = `
    .cover-soon { position: relative; container-type: inline-size; width: 100%; aspect-ratio: 148 / 210; display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 12%; text-align: center; background: var(--paper); color: var(--forest); border-radius: 2px;
      box-shadow: 0 28px 50px -18px rgba(0, 0, 0, .6), 0 10px 18px -10px rgba(0, 0, 0, .5); }
    .cover-soon::before { content: ""; position: absolute; inset: 5%; border: 1px dashed var(--gold); border-radius: 2px; }
    .cs-title { font-family: var(--display); font-weight: 700; font-size: 1.6rem; font-size: 12cqi; line-height: 1.4; }
    .cs-note { margin-top: 1.1em; padding-top: 1.1em; border-top: 1px solid var(--gold); font-size: 14px; font-weight: 600; line-height: 1.6; color: var(--gold-text); }`;

// ---------- /books ----------

// One library page per UI language: /books/ (English) and /ar/books/ (Arabic).
// The library page exists in every language of the site; a book's own page only in its editions.
const LANGUAGES = JSON.parse(read('_i18n/languages.json'));
export const LIBRARY_LANGS = Object.keys(LANGUAGES);

export function renderLibrary(data, i18n, lang = 'en') {
  const t = i18n[lang];
  const isAr = lang === 'ar';
  const rtl = t.dir === 'rtl';
  // Scripts where letter-spacing, capitals and slanted type do not work.
  const plain = ['ar', 'ur', 'hi', 'bn', 'zh'].includes(lang);
  const family = LANGUAGES[lang].family;
  const { site } = data;
  const url = site + t.libraryPath;
  const first = data.books[0];
  // A book's link goes to the edition in this page's language when there is one.
  // Readers of the other languages get the English edition.
  const editionFor = (b) => b.editions?.[lang] || (isAr ? undefined : b.editions?.en);
  const bookPath = (b) => editionFor(b)?.path || b.landingPageUrl;

  const cards = data.books
    .map((b, i) => {
      const published = b.status === 'published';
      const status = published ? t.published : t.comingSoon;
      const date = formatPublicationDate(b.publicationDate, t.locale);
      const langs = [
        ...b.availableLanguages.map((l) => t.languageNames[l] || l),
        ...(b.plannedLanguages || []).map((l) => t.plannedEdition.replace('{lang}', t.languageNames[l] || l)),
      ].join(' · ');
      const c = coverFor(b, lang);
      const ed = editionFor(b);
      const href = bookPath(b);
      const enTitle = b.titleEn
        ? `            <p class="title-en" lang="en" dir="ltr">${esc(b.titleEn)}${b.titleEnIsWorking ? ` <span class="note" lang="${lang}" dir="${t.dir}">(${esc(t.workingTitle)})</span>` : ''}</p>\n`
        : '';
      const head = isAr
        ? `            <h2><a href="${esc(href)}">${esc(b.titleAr)}</a></h2>
${b.subtitleAr ? `            <p class="subtitle">${esc(b.subtitleAr)}</p>\n` : ''}${enTitle}`
        : `            <h2><a href="${esc(href)}">${esc(b.displayTitle)}</a></h2>
            <p class="title-ar" lang="ar" dir="rtl">${esc(b.titleAr)}</p>
${b.titleEn ? `            <p class="subtitle">${esc(b.titleEn)}${b.titleEnIsWorking ? ` <span class="note">(${esc(t.workingTitle)})</span>` : ''}</p>\n` : ''}`;
      const tagline = b.tagline?.[lang] ? `            <p class="tagline">${esc(b.tagline[lang])}</p>\n` : '';
      const desc = b.shortDescription?.[lang] ? `            <p class="desc">${esc(b.shortDescription[lang])}</p>\n` : '';
      const details = [
        [t.detailRelease, `<time datetime="${esc(b.publicationDate)}">${published ? '' : esc(t.expected) + ' '}${esc(date)}</time>`],
        [t.detailLanguage, esc(langs)],
        ...(b.draft ? [[t.detailFormat, esc(t.toBeAnnounced)], [t.detailPages, esc(t.toBeAnnounced)]] : []),
        ...(!b.draft && b.format ? [[t.detailFormat, esc(t.formatNames[b.format] || b.format)]] : []),
        ...(!b.draft && b.pages ? [[t.detailPages, esc(t.pagesUnit.replace('{n}', b.pages))]] : []),
      ]
        .map(([k, v]) => `              <div><dt>${esc(k)}</dt><dd>${v}</dd></div>`)
        .join('\n');
      // The call to action follows the edition: buy once it is on sale, otherwise the waitlist.
      const cta = published && ed?.buy
        ? [t.ctaBuy, `${href}#buy-heading`]
        : !published && ed?.waitlist
          ? [t.ctaWaitlist, `${href}#signup-heading`]
          : [t.ctaMore, href];
      return `      <li class="book">
        <a class="cover" href="${esc(href)}" tabindex="-1" aria-hidden="true">
          ${b.draft
            ? coverPlaceholder(ed?.title || (isAr ? b.titleAr : b.titleEn || b.titleAr), t, isAr ? '' : ' lang="en" dir="ltr"').replace('<span class="cs-note">', `<span class="cs-note" lang="${LANGUAGES[lang].tag}" dir="${t.dir}">`)
            : `<img src="${esc(c.srcSmall || c.src)}" alt="" width="${c.width}" height="${c.height}"${i > 0 ? ' loading="lazy"' : ' fetchpriority="high"'} decoding="async" />`}
        </a>
        <div class="meta">
          <p class="status"><span class="pill${published ? ' live' : ''}">${esc(status)}</span></p>
${head}${tagline}${desc}            <dl class="details">
${details}
            </dl>
            <p class="actions"><a class="btn" href="${esc(cta[1])}">${esc(cta[0])}</a>${cta[0] !== t.ctaMore ? `<a class="more" href="${esc(href)}">${esc(t.ctaMore)} <span aria-hidden="true">${rtl ? '←' : '→'}</span></a>` : ''}</p>
        </div>
      </li>`;
    })
    .join('\n');

  const social = (data.social || [])
    .map((s) => `<li><a href="${esc(s.url)}" rel="me noopener" target="_blank">${esc(s.name)}</a></li>`)
    .join('');
  const about = `
    <section class="author" aria-labelledby="author-heading">
      <img class="photo" src="/books/author.webp?v=2" alt="${esc(t.home)}" width="480" height="600" loading="lazy" decoding="async" />
      <div>
        <h2 id="author-heading">${esc(t.aboutHeading)}</h2>
        <p>${esc(t.aboutText)} <a href="${t.homePath}">${esc(t.aboutMore)}</a></p>
${social ? `        <p class="follow-label">${esc(t.follow)}</p>\n        <ul class="social">${social}</ul>\n` : ''}      </div>
    </section>`;

  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${url}#webpage`,
        url,
        name: t.books,
        description: t.booksSeoDescription,
        inLanguage: LANGUAGES[lang].tag,
        isPartOf: { '@id': `${site}/#website` },
        author: { '@id': `${site}/#person` },
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: data.books.map((b, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: site + bookPath(b),
            name: isAr ? b.titleAr : b.displayTitle,
          })),
        },
      },
      ...data.books.map((b) => ({
        '@type': 'Book',
        '@id': `${site}${b.landingPageUrl}#book`,
        name: b.titleAr,
        ...(b.titleEn ? { alternateName: b.titleEn } : {}),
        url: site + b.landingPageUrl,
        ...(b.draft ? {} : { image: site + b.coverImage.src }),
        author: { '@id': `${site}/#person` },
        inLanguage: b.availableLanguages,
        ...(!b.draft && b.format === 'pdf' ? { bookFormat: 'https://schema.org/EBook' } : {}),
        ...(!b.draft && b.pages ? { numberOfPages: b.pages } : {}),
        ...(b.status === 'published' ? { datePublished: b.publicationDate } : {}),
      })),
    ],
  };

  const alternates = hreflang(LANGUAGES, site, 'books/');

  const display = isAr ? "'Amiri', 'Noto Naskh Arabic', serif" : `'Cormorant Garamond', ${family ? `'${family}', ` : ''}Georgia, serif`;
  const text = isAr ? "'Noto Naskh Arabic', 'Amiri', Tahoma, serif" : `'Montserrat', ${family ? `'${family}', ` : ''}-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', 'Segoe UI', sans-serif`;
  const fonts = isAr
    ? ['Amiri:wght@400;700', 'Noto+Naskh+Arabic:wght@400;500;600']
    : ['Cormorant+Garamond:ital,wght@0,500;0,600;1,500', 'Montserrat:wght@400;500;600', 'Amiri:wght@400;700', ...(LANGUAGES[lang].font ? [LANGUAGES[lang].font] : [])];

  return `<!doctype html>
<html lang="${LANGUAGES[lang].tag}"${rtl ? ' dir="rtl"' : ''}>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <!-- Generated by _books/build.mjs from _books/books.json. Edit those, then run: node _books/build.mjs -->
  <title>${esc(t.booksSeoTitle)}</title>
  <link rel="icon" href="/logo.png" type="image/png" sizes="256x256" />
  <link rel="apple-touch-icon" href="/logo.png" />
  <meta name="description" content="${esc(t.booksSeoDescription)}" />
  <meta name="author" content="Khaled Alam" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
  <meta name="theme-color" content="#f6f1e4" />
  ${socialMeta({
    site,
    url,
    title: t.booksSeoTitle,
    description: t.booksSeoDescription,
    locale: t.ogLocale,
    altLocales: LIBRARY_LANGS.filter((l) => l !== lang).map((l) => i18n[l].ogLocale),
    image: first ? ogFor(first, lang) : { src: '/og.png', width: 1200, height: 630 },
    imageAlt: first ? coverAlt(first, lang, t) : t.home,
  })}
  ${alternates}
  ${jsonLd(ld)}

  ${fontLinks(fonts)}
  <style>
    :root {
      --forest: #1f3b2f; --forest-deep: #162a21; --ivory: #f6f1e4; --paper: #fbf8f0; --gold: #b39459; --gold-light: #d9c08a; --gold-text: #7a6230;
      --charcoal: #23262a; --muted: #55584f; --line: #ddd2b8;
      --display: ${display}; --text: ${text};
      color-scheme: light;
    }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--ivory); color: var(--charcoal); font-family: var(--text); -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
    a { color: inherit; }
    :focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; }
    .wrap { max-width: 1040px; margin: 0 auto; padding: 28px 24px 64px; }

    .top { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    .back { font-family: 'Montserrat', 'Noto Naskh Arabic', -apple-system, sans-serif; font-size: 14px; font-weight: 500; color: var(--muted); text-decoration: none; }
    .back:hover { color: var(--forest); }
    .lang-menu { --card: var(--paper); --rule: var(--line); --heading: var(--charcoal); --link: var(--forest); position: relative; font-family: 'Montserrat', 'Noto Naskh Arabic', -apple-system, sans-serif; z-index: 11; font-size: 13px; font-weight: 500; line-height: 1.5; }
    .lang-menu summary {
      height: 30px; padding: 0 12px; border-radius: 15px; background: var(--card); border: 1px solid var(--rule); color: var(--muted);
      display: inline-flex; align-items: center; gap: 6px; cursor: pointer; list-style: none; float: inline-end;
    }
    .lang-menu summary::-webkit-details-marker { display: none; }
    .lang-menu summary::after { content: ""; width: 6px; height: 6px; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: translateY(-2px) rotate(45deg); }
    .lang-menu summary:hover, .lang-menu[open] summary { color: var(--heading); }
    .lang-menu ul {
      position: absolute; top: 36px; inset-inline-end: 0; margin: 0; padding: 6px; list-style: none; min-width: 170px;
      max-height: calc(100vh - 80px); overflow-y: auto; background: var(--card); border: 1px solid var(--rule); border-radius: 12px; box-shadow: 0 8px 24px rgba(0, 0, 0, .12);
    }
    .lang-menu li { margin: 0; padding: 0; }
    .lang-menu li a { display: block; padding: 6px 12px; border-radius: 8px; color: var(--heading); text-align: start; }
    .lang-menu li a:hover { background: var(--rule); text-decoration: none; }
    .lang-menu li a[aria-current] { color: var(--link); font-weight: 600; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

${lang === 'ur' ? '    h1, .book h2, .intro, .meta p, .author p, .author h2 { line-height: 2.1 !important; }\n' : ''}    header { margin: 56px 0 40px; max-width: 40rem; }
    .eyebrow { margin: 0 0 14px; display: flex; align-items: center; gap: 12px; font-size: ${isAr ? '15px' : '13px'}; font-weight: 600; letter-spacing: ${plain ? '0' : '.14em'}; text-transform: uppercase; color: var(--gold-text); }
    .eyebrow::before { content: ""; width: 28px; height: 1px; background: var(--gold); }
    h1 { margin: 0; font-family: var(--display); font-weight: ${isAr ? 700 : 600}; font-size: clamp(2.4rem, 7vw, 3.6rem); line-height: 1.2; color: var(--forest); }
    .intro { margin: 14px 0 0; font-size: 1.05rem; line-height: 1.8; color: var(--muted); }

    .shelf { list-style: none; margin: 0; padding: 0; display: grid; gap: 28px; }
    .book { display: grid; grid-template-columns: minmax(0, 1fr); gap: 32px; justify-items: center; padding: 40px 24px; border-radius: 6px; color: var(--ivory);
      background: radial-gradient(120% 90% at ${rtl ? '85%' : '15%'} 0%, #2b4d3d 0%, var(--forest) 55%, var(--forest-deep) 100%);
      box-shadow: 0 30px 60px -30px rgba(22, 42, 33, .55); }
    .cover { display: block; width: min(62vw, 250px); }
    .cover img { display: block; width: 100%; height: auto; border-radius: 2px; background: var(--forest-deep); transition: transform .3s ease;
      box-shadow: 0 1px 0 rgba(255, 255, 255, .06) inset, 0 30px 50px -18px rgba(0, 0, 0, .7), 0 10px 18px -10px rgba(0, 0, 0, .5); }
    .cover:hover img { transform: translateY(-4px); }
    .cover { text-decoration: none; }${data.books.some((b) => b.draft) ? COVER_SOON_CSS : ''}
    .meta { width: 100%; max-width: 34rem; }
    .meta p { margin: 0; }
    .pill { display: inline-block; padding: 3px 12px; border: 1px solid var(--gold); border-radius: 25px; font-family: 'Montserrat', 'Noto Naskh Arabic', sans-serif;
      font-weight: 600; font-size: ${isAr ? '13px' : '11px'}; letter-spacing: ${plain ? '0' : '.08em'}; text-transform: uppercase; color: var(--gold-light); }
    .pill.live { background: var(--gold); border-color: var(--gold); color: var(--forest-deep); }
    .book h2 { margin: 16px 0 0; font-family: var(--display); font-weight: ${isAr ? 700 : 600}; font-size: clamp(2.2rem, 6vw, 3.2rem); line-height: 1.25; color: var(--ivory); }
    .book h2 a { text-decoration: none; }
    .book h2 a:hover { color: var(--gold-light); }
    .title-ar { margin-top: 6px !important; font-family: 'Amiri', 'Noto Naskh Arabic', serif; font-weight: 700; font-size: 1.6rem; line-height: 1.6; color: var(--gold-light); text-align: ${rtl ? 'right' : 'left'}; }
    .subtitle { margin-top: 4px !important; font-family: var(--display); font-size: ${isAr ? '1.3rem' : '1.2rem'}; line-height: 1.6; color: rgba(246, 241, 228, .8); }
    .title-en { margin-top: 6px !important; font-family: 'Cormorant Garamond', Georgia, serif; font-style: italic; font-size: 1.15rem; color: rgba(246, 241, 228, .75); text-align: start; }
    .note { white-space: nowrap; font-family: var(--text); font-style: normal; font-size: .75rem; color: rgba(246, 241, 228, .6); }
    .tagline { margin-top: 22px !important; padding-inline-start: 16px; border-inline-start: 2px solid var(--gold); font-family: var(--display);
      font-style: ${plain ? 'normal' : 'italic'}; font-size: ${isAr ? '1.25rem' : '1.3rem'}; line-height: 1.7; color: var(--ivory); }
    .desc { margin-top: 18px !important; font-size: 1rem; line-height: 1.9; color: rgba(246, 241, 228, .85); }
    .details { margin: 26px 0 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 24px; padding-top: 22px; border-top: 1px solid rgba(217, 192, 138, .25); }
    .details dt { font-family: 'Montserrat', 'Noto Naskh Arabic', sans-serif; font-size: ${isAr ? '13px' : '11px'}; font-weight: 600; letter-spacing: ${plain ? '0' : '.1em'}; text-transform: uppercase; color: var(--gold-light); }
    .details dd { margin: 4px 0 0; font-size: .95rem; line-height: 1.6; color: var(--ivory); }
    .actions { margin-top: 30px !important; display: flex; flex-wrap: wrap; align-items: center; gap: 14px 24px; }
    .btn { display: inline-flex; align-items: center; height: 50px; padding: 0 28px; border-radius: 3px; background: var(--gold); color: var(--forest-deep);
      font-weight: 600; font-size: 1rem; text-decoration: none; transition: background .15s; }
    .btn:hover { background: var(--gold-light); }
    .more { font-weight: 500; font-size: .98rem; color: var(--ivory); text-decoration: none; border-bottom: 1px solid rgba(246, 241, 228, .35); padding-bottom: 2px; }
    .more:hover { border-color: var(--gold-light); color: var(--gold-light); }

    .author { margin-top: 56px; display: grid; grid-template-columns: 132px minmax(0, 1fr); gap: 22px; align-items: start; padding: 28px; background: var(--paper); border: 1px solid var(--line); border-radius: 6px; }
    .photo { display: block; width: 132px; height: auto; aspect-ratio: 4 / 5; border-radius: 4px; object-fit: cover; box-shadow: 0 10px 24px -12px rgba(0, 0, 0, .45); }
    .author h2 { margin: 0; font-family: var(--display); font-weight: ${isAr ? 700 : 600}; font-size: 1.5rem; line-height: 1.4; color: var(--forest); }
    .author p { margin: 6px 0 0; font-size: 1rem; line-height: 1.85; color: var(--muted); }
    .author p a { color: var(--forest); font-weight: 600; text-decoration: none; border-bottom: 1px solid var(--gold); }
    .follow-label { margin-top: 16px !important; font-size: .85rem !important; font-weight: 600; color: var(--gold-text) !important; }
    .social { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
    .social a { display: inline-flex; align-items: center; height: 34px; padding: 0 14px; border: 1px solid var(--line); border-radius: 17px; background: var(--ivory);
      font-family: 'Montserrat', sans-serif; font-size: 13px; font-weight: 500; color: var(--charcoal); text-decoration: none; }
    .social a:hover { border-color: var(--gold); color: var(--forest); }

    footer { margin-top: 48px; padding-top: 20px; border-top: 1px solid var(--line); font-size: 13px; color: var(--muted); }
    footer a { text-decoration: none; }
    footer a:hover { color: var(--forest); }

    @media (min-width: 820px) {
      .book { grid-template-columns: 300px minmax(0, 1fr); gap: 56px; align-items: center; justify-items: start; padding: 56px; }
      .cover { width: 300px; }
    }
    @media (max-width: 520px) {
      .wrap { padding: 20px 16px 48px; }
      header { margin: 36px 0 28px; }
      .author { grid-template-columns: 92px minmax(0, 1fr); padding: 20px; gap: 16px; }
      .photo { width: 92px; }
      .btn { width: 100%; justify-content: center; }
    }
    @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
  </style>
${ANALYTICS}
</head>
<body>
  <div class="wrap">
    <div class="top"><a class="back" href="${t.homePath}">${rtl ? '→' : '←'} ${esc(t.home)}</a>${menu(LANGUAGES, lang, 'books/')}</div>
    <header>
      <p class="eyebrow">${esc(t.booksEyebrow)}</p>
      <h1>${esc(t.booksHeading)}</h1>
      <p class="intro">${esc(t.booksIntro)}</p>
    </header>
    <main>
      <ul class="shelf">
${cards}
      </ul>
${about}
    </main>
    <footer><a href="${t.homePath}">© ${esc(t.home)}</a></footer>
  </div>
${TAWK}
</body>
</html>
`;
}

// ---------- /books/<slug>/ (one per edition) ----------

export function renderLanding(data, i18n, book, lang, assetVersion) {
  const t = i18n[lang];
  const ed = book.editions[lang];
  const { site } = data;
  const url = site + ed.path;
  const date = formatPublicationDate(book.publicationDate, t.locale);
  const status = book.status === 'published' ? t.published : t.comingSoon;
  const announce = ed.announce || (book.status === 'published' ? status : `${status} — ${date}`);
  const c = coverFor(book, lang);
  const editions = Object.entries(book.editions);
  const alternates =
    editions.length > 1
      ? editions.map(([l, e]) => `  <link rel="alternate" hreflang="${l}" href="${esc(site + e.path)}" />`).join('\n') +
        `\n  <link rel="alternate" hreflang="x-default" href="${esc(site + book.landingPageUrl)}" />\n`
      : '';
  const isAr = lang === 'ar';
  const otherEditions = editions
    .filter(([l]) => l !== lang)
    .map(([l, e]) => `<a class="edition" href="${esc(e.path)}" hreflang="${l}" lang="${l}">${esc(i18n[l].languageName)}</a>`)
    .join('');

  // Strings the browser script needs, in this page's language only.
  const clientStrings = {
    empty: t.errors.empty,
    invalid_email: t.errors.invalid_email,
    rate_limited: t.errors.rate_limited,
    server_error: t.errors.server_error,
    success: t.success,
    successPending: t.successPending,
    submitting: t.submitting,
  };

  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${url}#webpage`,
        url,
        name: ed.seoTitle,
        description: ed.seoDescription,
        inLanguage: lang,
        isPartOf: { '@id': `${site}/#website` },
        breadcrumb: { '@id': `${url}#breadcrumb` },
        mainEntity: { '@id': `${site}${book.landingPageUrl}#book` },
      },
      {
        '@type': 'Book',
        '@id': `${site}${book.landingPageUrl}#book`,
        name: book.titleAr,
        ...(book.titleEn ? { alternateName: book.titleEn } : {}),
        url: site + book.landingPageUrl,
        ...(book.draft ? {} : { image: site + book.coverImage.src }),
        author: { '@id': `${site}/#person` },
        inLanguage: book.availableLanguages,
        ...(book.status === 'published' ? { datePublished: book.publicationDate } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${url}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t.home, item: site + t.homePath },
          { '@type': 'ListItem', position: 2, name: t.books, item: site + t.libraryPath },
          { '@type': 'ListItem', position: 3, name: ed.title, item: url },
        ],
      },
    ],
  };

  const fonts = isAr ? ['Amiri:wght@400;700', 'Noto+Naskh+Arabic:wght@400;500;600'] : ['Cormorant+Garamond:wght@500;600', 'Montserrat:wght@400;500;600'];
  const display = isAr ? "'Amiri', 'Noto Naskh Arabic', serif" : "'Cormorant Garamond', Georgia, serif";
  const text = isAr ? "'Noto Naskh Arabic', 'Amiri', Tahoma, serif" : "'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

  // Shown once the book is out and the edition has a price label (the price itself lives in Stripe).
  const buy = book.status === 'published' && ed.buy && data.storeCheckoutEndpoint
    ? `
      <section class="signup buy" aria-labelledby="buy-heading">
        <h2 id="buy-heading">${esc(t.buyHeading)}</h2>
        <p class="signup-text">${esc(t.buyText.replace('{format}', ed.buy.format || 'PDF'))}</p>
        <form action="${esc(data.storeCheckoutEndpoint)}" method="post" data-buy>
          <input type="hidden" name="book" value="${esc(book.slug)}" />
          <input type="hidden" name="lang" value="${esc(lang)}" />
          <div class="field"><button type="submit">${esc(t.buyButton)}${ed.buy.priceLabel ? ` <span class="amount">${esc(ed.buy.priceLabel)}</span>` : ''}</button></div>
          <p class="privacy">${esc(t.buyNote)}</p>
        </form>
      </section>`
    : '';
  const signup = ed.waitlist && book.status !== 'published'
    ? `
      <section class="signup" aria-labelledby="signup-heading">
        <h2 id="signup-heading">${esc(t.signupHeading)}</h2>
        <p class="signup-text" id="signup-text">${esc(ed.signupText || t.signupText)}</p>
        <form class="waitlist" action="${esc(data.waitlistEndpoint)}" method="post" novalidate data-waitlist>
          <input type="hidden" name="book" value="${esc(book.slug)}" />
          <input type="hidden" name="lang" value="${esc(lang)}" />
          <input type="hidden" name="source" value="${esc(url)}" />
          <input type="hidden" name="consent" value="1" />
          <!-- Honeypot: off-screen rather than display:none, which some bots skip. -->
          <div class="hp" aria-hidden="true"><label>Website <input type="text" name="website" tabindex="-1" autocomplete="off" /></label></div>
          <div class="field">
            <label class="sr-only" for="waitlist-email">${esc(t.emailLabel)}</label>
            <input id="waitlist-email" type="email" name="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false"
              required maxlength="254" dir="ltr" placeholder="${esc(t.emailPlaceholder)}" aria-describedby="signup-text waitlist-status" />
            <button type="submit">${esc(t.submit)}</button>
          </div>
          <p class="privacy">${esc(t.privacy)}</p>
          <p class="form-status" id="waitlist-status" role="status" aria-live="polite"></p>
        </form>
        <script type="application/json" id="waitlist-strings">${JSON.stringify(clientStrings).replace(/</g, '\\u003c')}</script>
      </section>`
    : '';

  // A short video from the author, self-hosted (no third-party embed). Loads nothing until played.
  const v = ed.video;
  const video = v
    ? `
      <section class="reel" aria-labelledby="reel-heading">
        <h2 id="reel-heading">${esc(t.videoHeading)}</h2>
        <video controls playsinline preload="none" poster="${esc(v.poster)}" width="${v.width}" height="${v.height}">
          <source src="${esc(v.src)}" type="video/mp4" />
        </video>
      </section>`
    : '';
  if (v) {
    ld['@graph'].push({
      '@type': 'VideoObject',
      '@id': `${url}#video`,
      name: v.name,
      description: v.description,
      thumbnailUrl: site + v.poster,
      contentUrl: site + v.src,
      uploadDate: v.uploadDate,
      duration: v.duration,
      inLanguage: v.inLanguage ?? lang,
      author: { '@id': `${site}/#person` },
    });
  }

  return `<!doctype html>
<html lang="${lang}" dir="${t.dir}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <!-- Generated by _books/build.mjs from _books/books.json. Edit those, then run: node _books/build.mjs -->
  <title>${esc(ed.seoTitle)}</title>
  <link rel="icon" href="/logo.png" type="image/png" sizes="256x256" />
  <link rel="apple-touch-icon" href="/logo.png" />
  <meta name="description" content="${esc(ed.seoDescription)}" />
  <meta name="author" content="Khaled Alam" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
  <meta name="theme-color" content="#1f3b2f" />
${alternates}  ${socialMeta({
    site,
    url,
    title: ed.seoTitle,
    description: ed.seoDescription,
    locale: t.ogLocale,
    altLocales: editions.filter(([l]) => l !== lang).map(([l]) => i18n[l].ogLocale),
    image: ogFor(book, lang),
    imageAlt: coverAlt(book, lang, t),
    type: 'book',
  })}
  <meta property="book:author" content="${site}/" />
  ${jsonLd(ld)}

${book.draft ? '' : `  <link rel="preload" as="image" href="${esc(c.srcSmall)}" imagesrcset="${esc(c.srcSmall)} 560w, ${esc(c.src)} 1000w" imagesizes="(min-width: 900px) 380px, 62vw" fetchpriority="high" />\n`}  ${fontLinks(fonts)}
  <style>
    :root {
      --forest: #1f3b2f; --forest-deep: #162a21; --ivory: #f6f1e4; --paper: #fbf8f0; --gold: #b39459; --gold-text: #7a6230;
      --charcoal: #23262a; --muted: #55584f; --line: #ddd2b8; --error: #9b2c1f;
      --display: ${display}; --text: ${text};
      color-scheme: light;
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; }
    body { background: var(--ivory); color: var(--charcoal); font-family: var(--text); -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
    a { color: inherit; }
    :focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; }
    .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }

    .page { min-height: 100vh; min-height: 100svh; display: grid; grid-template-columns: minmax(0, 1fr); }

    /* The artwork side: deep forest, the cover as the one image on the page. */
    .art { position: relative; overflow: hidden; background: var(--forest); color: var(--ivory); display: flex; flex-direction: column; align-items: center; padding: 20px 24px 48px; }
    .crumbs { align-self: stretch; display: flex; justify-content: space-between; gap: 16px; font-size: 14px; }
    .crumbs a { text-decoration: none; color: rgba(246, 241, 228, .78); padding: 6px 0; }
    .crumbs a:hover { color: var(--ivory); }
    .crumbs-end { display: flex; gap: 18px; }
    .crumbs .edition { font-family: 'Montserrat', 'Noto Naskh Arabic', -apple-system, sans-serif; font-size: 13px; font-weight: 500; }
    .crumbs .home { font-family: 'Montserrat', 'Noto Naskh Arabic', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 13px; font-weight: 500; letter-spacing: .02em; }
    .cover { margin: 28px 0 0; width: min(62vw, 280px); }
    .cover img { display: block; width: 100%; height: auto; aspect-ratio: ${c.width} / ${c.height}; background: var(--forest-deep); border-radius: 2px;
      box-shadow: 0 1px 0 rgba(255, 255, 255, .06) inset, 0 28px 50px -18px rgba(0, 0, 0, .6), 0 10px 18px -10px rgba(0, 0, 0, .5); }
${book.draft ? COVER_SOON_CSS + '\n    .draft-note { margin: 18px 0 0; font-size: .95rem; line-height: 1.8; color: var(--muted); }' : ''}

    /* The words side. */
    .content { display: flex; flex-direction: column; padding: 48px 24px 32px; }
    .intro { width: 100%; max-width: 34rem; margin: 0 auto; }
    .announce { margin: 0 0 18px; display: flex; align-items: center; gap: 12px; font-size: 15px; font-weight: 600; color: var(--gold-text); }
    .announce::before { content: ""; width: 28px; height: 1px; background: var(--gold); }
    h1 { margin: 0; font-family: var(--display); font-weight: 700; font-size: clamp(2.5rem, 9vw, 4.1rem); line-height: 1.25; color: var(--forest); }
    .subtitle { margin: 10px 0 0; font-family: var(--display); font-size: clamp(1.2rem, 4.2vw, 1.5rem); line-height: 1.7; color: var(--muted); }
    .rule { display: block; width: 56px; height: 1px; margin: 28px 0; background: var(--gold); }
    .teaser { margin: 0; font-size: clamp(1.1rem, 3.6vw, 1.28rem); line-height: 1.9; }

    .signup { margin-top: 44px; padding-top: 32px; border-top: 1px solid var(--line); }
    .signup h2 { margin: 0; font-family: var(--display); font-weight: 700; font-size: 1.55rem; line-height: 1.5; color: var(--forest); }
    .signup-text { margin: 6px 0 20px; font-size: 1.02rem; line-height: 1.9; color: var(--muted); }
    .field { display: flex; flex-wrap: wrap; gap: 10px; }
    .field input { flex: 1 1 15rem; min-width: 0; height: 52px; padding: 0 16px; font: inherit; font-size: 16px; color: var(--charcoal); background: var(--paper);
      border: 1px solid #c9bd9f; border-radius: 3px; transition: border-color .15s; }
    /* Addresses are typed left-to-right; the placeholder still reads in the page's direction. */
    .field input:placeholder-shown { direction: ${t.dir}; }
    .field input::placeholder { color: #8a8676; opacity: 1; }
    .field input:hover { border-color: #a99b78; }
    .field input:focus-visible { outline: 2px solid var(--gold); outline-offset: 1px; border-color: var(--forest); }
    .field input[aria-invalid="true"] { border-color: var(--error); }
    .field button { flex: 0 0 auto; height: 52px; padding: 0 24px; font: inherit; font-size: 1.02rem; font-weight: 600; color: var(--ivory); background: var(--forest);
      border: 0; border-radius: 3px; cursor: pointer; transition: background .15s; }
    .field button:hover { background: var(--forest-deep); }
    .field button[disabled] { cursor: progress; opacity: .75; }
    .buy .field button { padding: 0 32px; }
    .buy .amount { margin-inline-start: 10px; padding-inline-start: 12px; border-inline-start: 1px solid rgba(246, 241, 228, .35); font-weight: 500; }
    .privacy { margin: 12px 0 0; font-size: .9rem; color: var(--muted); }
    .form-status { margin: 12px 0 0; font-size: 1rem; line-height: 1.8; min-height: 1.8em; }
    .form-status.error { color: var(--error); }
    .done { margin: 0; padding: 18px 20px; font-size: 1.08rem; line-height: 1.9; color: var(--forest); background: var(--paper); border: 1px solid var(--line); border-inline-start: 3px solid var(--gold); border-radius: 3px; }
    @media (max-width: 520px) { .field button { flex-basis: 100%; } }
    .hp { position: absolute; inset-inline-start: -10000px; width: 1px; height: 1px; overflow: hidden; }

    .reel { margin-top: 44px; padding-top: 32px; border-top: 1px solid var(--line); }
    .reel h2 { margin: 0 0 18px; font-family: var(--display); font-weight: 700; font-size: 1.55rem; line-height: 1.5; color: var(--forest); }
    .reel video { display: block; width: min(100%, 320px); height: auto; aspect-ratio: 9 / 16; background: var(--forest-deep); border-radius: 6px;
      box-shadow: 0 24px 44px -22px rgba(0, 0, 0, .55); }
    .foot { width: 100%; max-width: 34rem; margin: 56px auto 0; font-size: 13px; color: var(--muted); display: flex; gap: 8px 18px; flex-wrap: wrap; }
    .foot a { text-decoration: none; }
    .foot a:hover { color: var(--forest); text-decoration: underline; }

    @media (min-width: 900px) {
      .page { grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); }
      .art { position: sticky; top: 0; height: 100vh; height: 100svh; padding: 28px 40px; justify-content: flex-start; }
      .cover { margin: auto 0; width: min(380px, 30vw, 62vh); }
      .content { padding: 64px 56px 40px; justify-content: center; }
      .foot { margin-top: 72px; }
    }
    @media (min-width: 1400px) { .content { padding-inline: 96px; } }
    @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
  </style>
${ANALYTICS}
</head>
<body>
  <div class="page">
    <div class="art">
      <nav class="crumbs" aria-label="${esc(t.navLabel)}">
        <a href="${t.libraryPath}">${esc(t.books)}</a>
        <span class="crumbs-end">${otherEditions}<a class="home" href="${t.homePath}">${esc(t.home)}</a></span>
      </nav>
      <figure class="cover">
        ${book.draft
          ? coverPlaceholder(ed.title, t, ` role="img" aria-label="${esc(coverAlt(book, lang, t))}"`)
          : `<img src="${esc(c.srcSmall)}" srcset="${esc(c.srcSmall)} 560w, ${esc(c.src)} 1000w" sizes="(min-width: 900px) 380px, 62vw"
          width="${c.width}" height="${c.height}" alt="${esc(c.alt[lang] || c.alt.en)}" fetchpriority="high" decoding="async" />`}
      </figure>
    </div>

    <main class="content">
      <div class="intro">
        <p class="announce">${esc(announce)}</p>
        <h1>${esc(ed.title)}</h1>
${ed.subtitle ? `        <p class="subtitle">${esc(ed.subtitle)}</p>\n` : ''}        <span class="rule" aria-hidden="true"></span>
${ed.teaser ? `        <p class="teaser">${esc(ed.teaser)}</p>\n` : ''}${book.draft && t.draftNote ? `        <p class="draft-note">${esc(t.draftNote)}</p>\n` : ''}${buy}${signup}${video}
      </div>
      <footer class="foot">
        <a href="${t.homePath}">© ${esc(t.home)}</a>
        <a href="${t.libraryPath}">${esc(t.books)}</a>
      </footer>
    </main>
  </div>
${signup ? `  <script src="/books/waitlist.js?v=${assetVersion}" defer></script>\n` : ''}${TAWK}
</body>
</html>
`;
}

// ---------- sitemap ----------

export function addToSitemap(xml, urls, today) {
  let out = xml;
  for (const { loc, priority } of urls) {
    if (out.includes(`<loc>${loc}</loc>`)) continue;
    out = out.replace(
      '</urlset>',
      `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>${priority}</priority>\n  </url>\n</urlset>`,
    );
  }
  return out;
}

// ---------- main ----------

export function build({ write = true } = {}) {
  const data = JSON.parse(read('_books/books.json'));
  const i18n = JSON.parse(read('_books/i18n.json'));
  const errors = validate(data, i18n);
  if (errors.length) throw new Error('books.json is invalid:\n  ' + errors.join('\n  '));

  const assetVersion = createHash('sha256').update(read('books/waitlist.js')).digest('hex').slice(0, 10);
  const files = {};
  const urls = [];
  for (const lang of LIBRARY_LANGS) {
    files[i18n[lang].libraryPath.slice(1) + 'index.html'] = renderLibrary(data, i18n, lang);
    urls.push({ loc: data.site + i18n[lang].libraryPath, priority: '0.8' });
  }
  for (const book of data.books) {
    for (const lang of Object.keys(book.editions || {})) {
      const path = book.editions[lang].path;
      files[path.slice(1) + 'index.html'] = renderLanding(data, i18n, book, lang, assetVersion);
      urls.push({ loc: data.site + path, priority: '0.7' });
    }
  }
  const today = new Date().toISOString().slice(0, 10);
  files['sitemap.xml'] = addToSitemap(read('sitemap.xml'), urls, today);

  if (write) {
    for (const [p, html] of Object.entries(files)) {
      mkdirSync(dirname(join(ROOT, p)), { recursive: true });
      writeFileSync(join(ROOT, p), html);
      console.log('wrote', p);
    }
  }
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) build();
