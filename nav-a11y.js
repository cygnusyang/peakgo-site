/* Phone menu keyboard trap.
   system.js opens the sheet and gives Escape back to the toggle, but nothing puts
   the focus inside the sheet: with the panel covering the page, Tab walked the
   hidden links behind it (WCAG 2.4.3 / 2.4.7). This adds the two missing halves:
   focus into the panel on open, and a cycle that keeps Tab inside panel + toggle.
   No script, no trap; without JS the sheet never opens, so nothing regresses. */
(function () {
  var nav = document.querySelector('header.nav');
  if (!nav) { return; }
  var toggle = nav.querySelector('.nav__toggle');
  var panel = nav.querySelector('.nav__links');
  if (!toggle || !panel) { return; }

  /* Only what a finger could actually hit: the sheet covers the page, so a Tab stop is real only
     if the element is on top at its own centre. This is also the assertion the review used. */
  function focusables() {
    var els = nav.querySelectorAll('a[href], button:not([disabled]), input, select, textarea');
    return Array.prototype.filter.call(els, function (el) {
      if (!el.getClientRects().length) { return false; }
      if (getComputedStyle(el).visibility === 'hidden') { return false; }
      var r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) { return false; }
      var hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!hit && (el === hit || el.contains(hit) || hit.contains(el));
    });
  }

  var wasOpen = nav.classList.contains('is-open');
  new MutationObserver(function () {
    var open = nav.classList.contains('is-open');
    if (open === wasOpen) { return; }
    wasOpen = open;
    if (open) {
      /* the sheet's own first item, not the logo the ring happens to start on */
      var list = focusables();
      var inPanel = list.filter(function (el) { return panel.contains(el); });
      var first = inPanel[0] || list[0];
      if (first) { first.focus(); }
    }
  }).observe(nav, { attributes: true, attributeFilter: ['class'] });

  document.addEventListener('keydown', function (e) {
    if (!nav.classList.contains('is-open') || e.key !== 'Tab') { return; }
    var ring = focusables();
    if (ring.indexOf(toggle) === -1) { ring.push(toggle); }   // the toggle is already in the list when visible
    var at = ring.indexOf(document.activeElement);
    if (at === -1) { e.preventDefault(); ring[0].focus(); return; }
    if (e.shiftKey && at === 0) { e.preventDefault(); ring[ring.length - 1].focus(); }
    else if (!e.shiftKey && at === ring.length - 1) { e.preventDefault(); ring[0].focus(); }
  });
})();
