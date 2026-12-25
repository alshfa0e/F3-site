/* f3.sa home: carries the visitor's choice or text to the assistant page.
   Nothing is sent from here. The text stays in this tab's own storage until the assistant page reads and removes it. */
(function () {
  'use strict';
  var KEY = 'f3-ask';
  var form = document.getElementById('ask-form'), q = document.getElementById('ask-q');
  function go(url, text) {
    try { sessionStorage.setItem(KEY, text.slice(0, 600)); } catch (e) { /* the assistant page opens empty */ }
    location.href = url;
  }
  document.querySelectorAll('a[data-ask]').forEach(function (a) {
    a.addEventListener('click', function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return;
      ev.preventDefault();
      go(a.getAttribute('href'), a.getAttribute('data-ask'));
    });
  });
  if (form && q) form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var v = q.value.trim();
    if (!v) { q.focus(); return; }
    q.value = '';
    go(form.getAttribute('action'), v);
  });
})();
