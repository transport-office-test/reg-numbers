(function () {
  var root = document.documentElement;
  function setCookie(name, value) {
    document.cookie = name + '=' + encodeURIComponent(value) + ';path=/;max-age=' + (3600 * 24 * 365) + ';samesite=lax';
  }
  var btn = document.getElementById('themeBtn');
  function paint() { if (btn) btn.textContent = root.getAttribute('data-theme') === 'light' ? '☀' : '☾'; }
  paint();
  if (btn) btn.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
    setCookie('theme', next);
    paint();
  });

  document.querySelectorAll('.upload').forEach(function (box) {
    var input = box.querySelector('input[type=file]');
    var preview = box.querySelector('.up-preview');
    var img = preview ? preview.querySelector('img') : null;
    var clear = box.querySelector('.up-clear');
    if (!input || !preview) return;
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (!f) { box.classList.remove('has-file'); preview.hidden = true; return; }
      img.src = URL.createObjectURL(f);
      preview.hidden = false;
      box.classList.add('has-file');
    });
    if (clear) clear.addEventListener('click', function () { input.value = ''; box.classList.remove('has-file'); preview.hidden = true; });
  });
})();
