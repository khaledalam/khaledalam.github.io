# Arabic pages (`/ar/`)

The English pages are the source. `node _i18n/build.mjs` writes their Arabic copies:

| English | Arabic | Translations |
|---|---|---|
| `index.html` | `ar/index.html` | `_i18n/ar/home.txt` (+ `home.css`) |
| `cv/index.html` | `ar/cv/index.html` | `_i18n/ar/cv.txt` (+ `cv.css`) |

## The other languages

`/zh/ /hi/ /es/ /fr/ /bn/ /pt/ /id/ /ur/ /ru/` are built from the English homepage, CV page and inflation page by the
same command (`home.mjs`; the list of pages is `translatedPages` in `pages.json`):

- `languages.json`: the list of languages. It also drives the language menu and the hreflang tags.
- `<page>/keys.txt` (`home`, `cv`, `inflation`): each text on the English page, marked with `⟦ ⟧`, and its key.
- `<page>/<lang>.txt`: the translation of each key.
- `home/posts.json`: titles of the five posts in the homepage's static list, per language (Arabic too). Changing that list in
  `index.html` needs the new titles here. Links to the blog are pointed at `/<lang>/` by the build.
- `inflation/en.txt`: reference for the strings the inflation page's script uses (`{0}` `{1}` are slots, `|` separates lists).
  Country names come from Unicode data through `inflation/iso.json`; `inflation/overrides.json` changes single names.

New or changed English text makes the build fail until `keys.txt`, the Arabic file and every `<lang>.txt` are updated.
To add a language: add it to `languages.json`, write the three `<lang>.txt` files, and add it to `_books/i18n.json` and `_books/books.json`.

The books pages (`/<lang>/books/`, `/en/books/freedom/`) come from `_books/build.mjs` instead.
The privacy and terms pages are in English only.

## Editing a page

1. Edit the English page as usual.
2. Run `node _i18n/build.mjs`.
   - If you changed a sentence that has a translation, the build names it ("not found ... English changed?"):
     update the `@@` fragment and its `==` translation in `_i18n/ar/<page>.txt`.
   - If you added new English text, the build lists it as "untranslated": add a `@@`/`==` pair for it.
   - Names that stay in Latin script (companies, products, tech) go in `allow` in `pages.json`.
3. Run `node --test _i18n/build.test.mjs` and commit both the English and the Arabic files.

Never edit `ar/*.html` by hand: the next build overwrites it.

## Adding a page

Add an entry to `pages` in `pages.json`, add to the English page an `hreflang` trio
(`en`, `ar`, `x-default`) and `<a class="lang-switch" href="/ar/…/" hreflang="ar" lang="ar">العربية</a>`,
then write its `_i18n/ar/<page>.txt`.
