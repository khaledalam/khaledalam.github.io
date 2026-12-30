// Counts interest in a book: page views, opening "where to buy", and presses on a shop's link.
// It sends the book, the page language and the kind of site the visitor came from. No cookie, no visitor id.
// Visitors who send Do Not Track or Global Privacy Control are not counted.
(function () {
  "use strict";
  var box = document.querySelector("details[data-interest]");
  if (!box || navigator.doNotTrack === "1" || navigator.globalPrivacyControl) return;
  // Copies of the page on other hosts never add to the real numbers.
  var local = location.hostname === "localhost";
  if (location.hostname !== "khaledalam.net" && !local) return;
  var endpoint = local ? "http://localhost:8787/events" : box.dataset.endpoint;

  var SITES = [
    ["instagram", /(^|\.)instagram\.com$|instagram\.android/], ["tiktok", /(^|\.)tiktok\.com$|musically/], ["facebook", /(^|\.)(facebook|fb|messenger)\.(com|me)$|facebook\.katana/],
    ["youtube", /(^|\.)(youtube\.com|youtu\.be)$/], ["linkedin", /(^|\.)(linkedin\.com|lnkd\.in)$|linkedin\.android/], ["x", /(^|\.)(t\.co|twitter\.com|x\.com)$/],
    ["whatsapp", /(^|\.)(whatsapp\.com|wa\.me)$/], ["telegram", /(^|\.)(telegram\.org|t\.me)$|telegram\.messenger/], ["chatgpt", /(^|\.)(chatgpt|openai)\.com$/],
    ["bing", /(^|\.)bing\.com$/], ["google", /(^|\.)google\.[a-z.]+$|googlequicksearchbox/], ["blog", /^blog\.khaledalam\.net$/], ["website", /^(www\.)?khaledalam\.net$/]
  ];
  function source() {
    // A link can name its source: ?utm_source=instagram
    var named = (new URLSearchParams(location.search).get("utm_source") || "").toLowerCase();
    if (SITES.some(function (s) { return s[0] === named; })) return named;
    if (!document.referrer) return "direct";
    var host = "";
    try { host = new URL(document.referrer).hostname; } catch (e) {}
    var hit = SITES.filter(function (s) { return s[1].test(host); })[0];
    return hit ? hit[0] : "other";
  }

  var from = source();
  function count(event, target) {
    // The same browser counts once in ten minutes for each thing, so a reload or a second press adds nothing.
    var key = "interest:" + [box.dataset.book, box.dataset.lang, event, target || ""].join(":");
    try {
      if (Date.now() - Number(localStorage.getItem(key) || 0) < 600000) return;
      localStorage.setItem(key, String(Date.now()));
    } catch (e) {}
    var body = JSON.stringify({ book: box.dataset.book, lang: box.dataset.lang, event: event, target: target, source: from });
    // keepalive lets it finish while a shop's page opens.
    fetch(endpoint, { method: "POST", body: body, keepalive: true }).catch(function () {});
  }

  count("view");
  box.addEventListener("toggle", function () { if (box.open) count("details"); });
  box.addEventListener("click", function (e) {
    var a = e.target.closest("a[data-shop]");
    if (a) count("shop", a.dataset.shop);
  });
})();
