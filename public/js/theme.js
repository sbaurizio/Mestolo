// Loaded as a blocking script in <head> so the right theme is applied before the first paint.
// The choice is a per-device convenience kept in localStorage: 'auto' (follow the phone), 'light' or 'dark'.
(function () {
  var KEY = 'mestolo-theme';
  var pref = 'auto';
  try {
    pref = localStorage.getItem(KEY) || 'auto';
  } catch (e) {
    pref = 'auto';
  }
  var media = window.matchMedia('(prefers-color-scheme: dark)');

  function effective() {
    return pref === 'light' || pref === 'dark' ? pref : media.matches ? 'dark' : 'light';
  }

  function apply() {
    var theme = effective();
    document.documentElement.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#1A1110' : '#FFF8F5');
    document.dispatchEvent(new CustomEvent('mestolo-theme'));
  }

  apply();
  media.addEventListener('change', apply);

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // The new theme grows as a circle from (x, y): from the sun/moon button, or the screen centre.
  function applyAnimated(x, y) {
    var before = document.documentElement.getAttribute('data-theme');
    if (!document.startViewTransition || reduceMotion.matches || before === effective()) {
      apply();
      return;
    }
    if (typeof x !== 'number') {
      x = window.innerWidth / 2;
      y = window.innerHeight / 2;
    }
    var radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    var transition = document.startViewTransition(apply);
    transition.ready.then(function () {
      document.documentElement.animate(
        { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'] },
        { duration: 450, easing: 'cubic-bezier(.2, 0, 0, 1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(function () {});
  }

  window.mestoloTheme = {
    pref: function () { return pref; },
    current: effective,
    // origin: optional {x, y} in viewport pixels where the reveal starts.
    set: function (value, origin) {
      pref = value === 'light' || value === 'dark' ? value : 'auto';
      try {
        localStorage.setItem(KEY, pref);
      } catch (e) {
        // Storage blocked: the choice simply lasts until the app is closed.
      }
      applyAnimated(origin && origin.x, origin && origin.y);
    },
  };
})();
