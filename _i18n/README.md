# Arabic pages (`/ar/`)

The English pages are the source. `node _i18n/build.mjs` writes their Arabic copies:

| English | Arabic | Translations |
|---|---|---|
| `index.html` | `ar/index.html` | `_i18n/ar/home.txt` (+ `home.css`) |
| `cv/index.html` | `ar/cv/index.html` | `_i18n/ar/cv.txt` (+ `cv.css`) |

## The homepage in the other languages

`/zh/ /hi/ /es/ /fr/ /bn/ /pt/ /id/ /ur/ /ru/` are built from `index.html` by the same command (`home.mjs`):

- `languages.json`: the list of languages. It also drives the language menu and the hreflang tags on every homepage.
- `home/keys.txt`: each text on the English homepage, marked with `⟦ ⟧`, and its key.
- `home/<lang>.txt`: the translation of each key.

New or changed English text makes the build fail until `keys.txt`, `ar/home.txt` and every `home/<lang>.txt` are updated.
To add a language: add it to `languages.json` and write `home/<lang>.txt`.

The books pages (`/ar/books/`, `/en/books/freedom/`) come from `_books/build.mjs` instead.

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
