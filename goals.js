// Sends the site's goals to Google Analytics: cv_download and book_click. Newsletter sign-ups are sent by newsletter.js (sign_up).
// Nothing is sent for visitors who send Do Not Track or Global Privacy Control.
(function () {
  "use strict";
  if (typeof gtag !== "function" || navigator.doNotTrack === "1" || navigator.globalPrivacyControl) return;
  var lang = document.documentElement.lang;
  function book(path) { return (path.match(/^\/(?:[a-z]{2}\/)?books\/([^/]+)\/$/) || [])[1]; }
  var here = book(location.pathname);
  function send(name, data) {
    data.page_language = lang;
    gtag("event", name, data);
  }

  function click(e) {
    // "auxclick" also reports the right button, which opens a menu and follows no link.
    if (e.type === "auxclick" && e.button !== 1) return;
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    if (a.dataset.shop) return send("book_click", { book: here, action: "shop", shop: a.dataset.shop });
    if (a.hostname !== location.hostname) return;
    if (/^\/Khaled-Alam-CV\.pdf$/.test(a.pathname)) return send("cv_download", {});
    var to = book(a.pathname);
    // A language switch on the book's own page is not interest in the book.
    if (to && to !== here) send("book_click", { book: to, action: "page" });
  }
  document.addEventListener("click", click);
  document.addEventListener("auxclick", click);

  var box = document.querySelector("details[data-interest]");
  if (box) box.addEventListener("toggle", function () { if (box.open) send("book_click", { book: here, action: "details" }); });
})();
