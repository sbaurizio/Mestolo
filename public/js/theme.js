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

  window.mestoloTheme = {
    pref: function () { return pref; },
    current: effective,
    set: function (value) {
      pref = value === 'light' || value === 'dark' ? value : 'auto';
      try {
        localStorage.setItem(KEY, pref);
      } catch (e) {
        // Storage blocked: the choice simply lasts until the app is closed.
      }
      apply();
    },
  };
})();
