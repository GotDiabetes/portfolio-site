/* ==========================================================================
   The coach pages' live line: "Next open lesson: Sat 9 AM · 15 open hours
   this week", read from the coach's own Cal.com calendar through the Worker
   (/slots is Isaac's, /slots/alexis is Alexis's), the way the front page's
   hero says Isaac's (features.js). Each [data-next-open] names its feed.
   With no script or no Worker the line stays hidden. With nothing open in
   the next ten days it says its data-none, where it has one (the cards on
   /coaches/, whose Book button would open an empty calendar), and else
   stays hidden too. These pages are in English only, so the words are too.
   ========================================================================== */
(function () {
  "use strict";
  var meta = document.querySelector('meta[name="jev-endpoint"]');
  var base = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "http://localhost:8787" : meta ? meta.content.replace(/\/+$/, "") : "";
  var lines = document.querySelectorAll("[data-next-open]");
  if (!base || !window.fetch || !lines.length) return;

  Array.prototype.forEach.call(lines, function (el) {
    fetch(base + el.getAttribute("data-next-open"), { headers: { "Accept": "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (s) {
        if (s && s.next === null && el.hasAttribute("data-none")) {
          el.textContent = el.getAttribute("data-none");
          el.classList.add("is-none");
          el.hidden = false;
        }
        if (!s || !s.next) return;
        var at = new Date(s.next), opts = { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" };
        /* The calendar opens ten days ahead: from six days out a weekday
           alone could mean this week's, so say the date too. */
        if (at - Date.now() > 6 * 864e5) { opts.month = "short"; opts.day = "numeric"; }
        var when = new Intl.DateTimeFormat("en", opts).format(at).replace(/:00(?=\s?[AP]M)/, "");
        var text = "Next open lesson: " + when;
        if (s.week > 1) text += " · " + s.week + " open hours this week";
        else if (s.week === 1) text += " · 1 open hour this week";
        el.textContent = text;
        el.hidden = false;
      })
      .catch(function () {});
  });
})();
