# Books

`/books/` (library) and `/books/<slug>/` (one landing page per book edition) are
generated from this folder. The folder starts with `_`, so GitHub Pages (Jekyll)
does not publish it.

```
_books/books.json    every book: one record per book
_books/i18n.json     every user-facing string, per language (ar, en)
_books/build.mjs     writes books/index.html, each edition's page, and sitemap entries
_books/build.test.mjs
books/waitlist.js    the signup form script (served)
books/<slug>/        cover.webp (1000w), cover-560.webp, og.jpg (1200x630)
```

```bash
node _books/build.mjs          # regenerate after any edit here
node --test _books/build.test.mjs   # checks the data and that generated pages are current
```

## Add a book

1. Put `cover.webp`, `cover-560.webp` and a landscape 1200×630 `og.jpg` in
   `books/<slug>/`. Record the cover's real width/height.
2. Append a record to `books.json` (copy `freedom`). `status` is `coming-soon` or
   `published`; `publicationDate` is `YYYY`, `YYYY-MM` or `YYYY-MM-DD`.
3. Under `editions`, add one entry per language that has a landing page.
   `waitlist: true` shows the signup form (only while `coming-soon`).
4. If it has a waitlist, add the slug to `BOOKS` in the Worker
   (`blog repo: counter/src/waitlist.js`) and deploy it, or signups are rejected.
5. `node _books/build.mjs`, commit, push.

## Draft books (cover, length and format not confirmed)

`"draft": true` on a book replaces its cover with a "Cover coming soon" placeholder and shows
"To be announced" for format and length on every page. When they are confirmed: replace the cover
and `og.jpg` files, set the cover's width/height/alt and `pages` in `books.json`, delete `draft` and
`draftOgImage`, then run `node _books/build.mjs`.

## Add the English edition of Freedom

1. In `books.json` → `freedom.editions`, add
   `"en": { "path": "/en/books/freedom/", "waitlist": true, "title": …, "subtitle": …, "teaser": …, "seoTitle": …, "seoDescription": … }`
   and move `"en"` from `plannedLanguages` to `availableLanguages`. Update `titleEn` / `subtitleEn`
   (and drop `titleEnIsWorking`) once the translation is final.
2. Adjust the English strings in `i18n.json` if needed.
3. In the Worker, set `BOOKS.freedom.langs` to `['ar', 'en']` and deploy.
4. `node _books/build.mjs`: it writes `/en/books/freedom/index.html`, adds
   `hreflang` alternates to both pages, and adds it to the sitemap.

## At launch

Set `status` to `published` (the form disappears and the label becomes
"Available now"), add where to buy or read in the edition copy, rebuild, push.
Then send the announcement from the Worker admin page (see the counter README).
