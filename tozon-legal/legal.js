(function () {
  function applyLang(lang) {
    var safe = lang === 'tg' ? 'tg' : 'ru';
    document.documentElement.lang = safe;
    document.querySelectorAll('[data-lang]').forEach(function (el) {
      el.classList.toggle('hidden', el.getAttribute('data-lang') !== safe);
    });
    document.querySelectorAll('[data-set-lang]').forEach(function (btn) {
      var active = btn.getAttribute('data-set-lang') === safe;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    var titleAttr = document.body.getAttribute('data-title-' + safe);
    if (titleAttr) document.title = titleAttr;
  }

  document.addEventListener('DOMContentLoaded', function () {
    var initial = 'ru';
    try {
      var q = new URLSearchParams(window.location.search).get('lang');
      if (q === 'tg' || q === 'ru') initial = q;
    } catch (_) {
      initial = 'ru';
    }
    applyLang(initial);
    document.querySelectorAll('[data-set-lang]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyLang(btn.getAttribute('data-set-lang'));
      });
    });
  });
})();
