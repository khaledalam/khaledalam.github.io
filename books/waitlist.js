// Book waitlist form (khaledalam.net/books/*). Posts to the Cloudflare Worker at
// views.khaledalam.net/waitlist/subscribe. Without JavaScript the form still
// posts there and the Worker redirects back with the result in the URL hash.
(function () {
  "use strict";
  var form = document.querySelector("form[data-waitlist]");
  var stringsEl = document.getElementById("waitlist-strings");
  if (!form || !stringsEl) return;
  var t = JSON.parse(stringsEl.textContent);
  var input = form.querySelector('input[name="email"]');
  var button = form.querySelector('button[type="submit"]');
  var status = document.getElementById("waitlist-status");
  var buttonText = button.textContent;

  // Same rules as the server (counter/src/waitlist.js in the blog repo).
  var INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
  var EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
  function normalize(v) {
    return String(v || "").normalize("NFKC").replace(INVISIBLE, "").trim().toLowerCase();
  }
  function valid(e) {
    if (e.length > 254 || !EMAIL_RE.test(e)) return false;
    var local = e.split("@")[0], domain = e.split("@")[1];
    if (local.length > 64 || local.charAt(0) === "." || local.slice(-1) === "." || local.indexOf("..") !== -1) return false;
    return /[a-z]{2,}$/i.test(domain);
  }

  function showError(key) {
    status.className = "form-status error";
    status.textContent = t[key] || t.server_error;
    input.setAttribute("aria-invalid", key === "empty" || key === "invalid_email" ? "true" : "false");
    input.focus();
  }
  function showDone(state) {
    var p = document.createElement("p");
    p.className = "done";
    p.setAttribute("role", "status");
    p.setAttribute("tabindex", "-1");
    p.textContent = state === "pending" ? t.successPending : t.success;
    form.replaceWith(p);
    p.focus();
  }

  input.addEventListener("input", function () {
    if (input.getAttribute("aria-invalid") === "true") {
      input.removeAttribute("aria-invalid");
      status.textContent = "";
      status.className = "form-status";
    }
  });

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (button.disabled) return;
    var email = normalize(input.value);
    if (!email) return showError("empty");
    if (!valid(email)) return showError("invalid_email");

    button.disabled = true;
    button.textContent = t.submitting;
    status.className = "form-status";
    status.textContent = "";

    fetch(form.action, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email,
        book: form.elements.book.value,
        lang: form.elements.lang.value,
        source: location.href,
        consent: true,
        website: form.elements.website.value
      })
    })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; });
      })
      .then(function (res) {
        if (res.ok && res.d.ok) {
          if (typeof gtag === "function") gtag("event", "sign_up", { method: "book_waitlist", book: form.elements.book.value });
          return showDone(res.d.status);
        }
        showError(res.d.error === "invalid_email" || res.d.error === "rate_limited" ? res.d.error : "server_error");
      })
      .catch(function () { showError("server_error"); })
      .then(function () {
        button.disabled = false;
        button.textContent = buttonText;
      });
  });

  // Result of a no-JavaScript submission, passed back in the hash by the Worker.
  var h = location.hash.match(/^#(subscribed|error)-([a-z_]+)$/);
  if (h) {
    history.replaceState(null, "", location.pathname + location.search);
    if (h[1] === "subscribed") showDone(h[2]);
    else showError(h[2] === "invalid_email" || h[2] === "rate_limited" ? h[2] : "server_error");
  }
})();
