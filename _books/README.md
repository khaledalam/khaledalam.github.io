# Books

`/books/` (library) and `/books/<slug>/` (one landing page per book edition) are
generated from this folder. The folder starts with `_`, so GitHub Pages (Jekyll)
does not publish it.

```
_books/books.json    every book: one record per book
_books/i18n.json     every user-facing string, per language (ar, en)
_books/build.mjs     writes books/index.html, each edition's page, and sitemap entries
_books/build.test.mjs
books/interest.js    counts views, "See buying details" and shop links (served)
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
4. Add the slug to `BOOKS` in the Worker (blog repo: `counter/src/waitlist.js`) and deploy it, or its views and
   presses are not counted.
5. `node _books/build.mjs`, commit, push.

## Where to buy

The book is sold by shops, not by this site. While `shops` is empty the page says the shops and price will be announced.

```json
"whereToBuy": {
  "publisher": { "ar": "…", "en": "…" },
  "shops": [
    { "id": "shop-name", "name": { "ar": "…", "en": "…" }, "url": "https://…",
      "price": { "ar": "…", "en": "…" }, "note": { "ar": "…", "en": "…" } }
  ]
}
```

- `url`, `price`, `note` and `publisher` are optional. A shop without `url` is shown as plain text.
- `id` names the shop in the statistics. Never change it.
- Views, "See buying details" and shop presses are counted by the Worker (`counter/src/events.js` in the blog repo) and shown
  in the private dashboard. To label a link you share, add `?utm_source=instagram` (or tiktok, facebook, youtube, linkedin, x, whatsapp, telegram).

The email newsletter is on the homepage (`#newsletter`, script `/newsletter.js`).

## Draft books (cover, length and format not confirmed)

`"coverReady": true` on a draft book shows its real cover and `og.jpg`; only length and format stay "To be announced".
Without `coverReady`, `"draft": true` replaces its cover with a "Cover coming soon" placeholder and shows
"To be announced" for format and length on every page. When they are confirmed: replace the cover
and `og.jpg` files, set the cover's width/height/alt and `pages` in `books.json`, delete `draft`,
`coverReady` and `draftOgImage`, then run `node _books/build.mjs`.

## At launch

Set `status` to `published` (the label becomes "Available now"), fill in `whereToBuy`, rebuild, push.
Then send the launch email to the people who asked for it, from the Worker admin page (see the counter README).
