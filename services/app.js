/* f3.sa/services — two tools, both run in the visitor's browser. Nothing is sent anywhere. */
(function () {
  'use strict';
  var d = document;
  var EN = d.documentElement.lang === 'en'; // the English home uses the same file
  function L(ar, en) { return EN ? en : ar; }
  d.documentElement.classList.add('js');
  function $(id) { return d.getElementById(id); }
  function num(n, dec) { return n.toLocaleString('en-US', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 }); }
  function ops(n) { // Arabic number agreement for «عملية»
    if (EN) return num(n) + (n === 1 ? ' sale' : ' sales');
    var t = n % 100;
    if (n === 0) return 'لا عمليات';
    if (n === 1) return 'عملية واحدة';
    if (n === 2) return 'عمليتان';
    if (t >= 3 && t <= 10) return num(n) + ' عمليات';
    return num(n) + ' عملية';
  }

  /* ---------- 1. the page checks itself ---------- */
  function setCheck(key, value, note, ok) {
    var row = $('c-' + key), cell = $('v-' + key);
    if (!row || !cell) return;
    cell.textContent = value;
    if (note) { var s = d.createElement('small'); s.textContent = note; cell.appendChild(s); }
    row.classList.add(ok ? 'ok' : 'bad');
  }

  function selfCheck() {
    var p = window.performance, nav = null, res = [];
    try {
      nav = p.getEntriesByType('navigation')[0] || null;
      res = p.getEntriesByType('resource') || [];
    } catch (e) { nav = null; }

    var ms = null;
    if (nav) ms = (nav.loadEventEnd || nav.loadEventStart || nav.domContentLoadedEventEnd) - nav.startTime;
    if (ms && ms > 0) {
      var fast = ms < 4000;
      setCheck('load', num(ms / 1000, 2) + L(' ث', ' s'), fast ? L('أقل من حد 4 ثوانٍ', 'Under the 4-second limit') : L('تجاوز حد 4 ثوانٍ على اتصالك الآن', 'Over the 4-second limit on your connection now'), fast);
      var ruler = $('ruler'), fill = $('ruler-fill');
      if (!fast) ruler.classList.add('warn');
      fill.style.width = Math.max(2, Math.min(100, ms / 40)) + '%';
    } else {
      setCheck('load', L('غير متاح في هذا المتصفح', 'Not available in this browser'), '', true);
    }

    var bytes = 0, files = 0, third = 0, i, r;
    var all = (nav ? [nav] : []).concat(res);
    for (i = 0; i < all.length; i++) {
      r = all[i];
      bytes += r.encodedBodySize || 0;
      files++;
      try { if (new URL(r.name, location.href).origin !== location.origin) third++; } catch (e) { /* skip */ }
    }
    if (bytes > 0) setCheck('size', num(Math.round(bytes / 1024)) + L(' كيلوبايت', ' KB'), L('عدد الملفات: ', 'Files: ') + num(files), true);
    else setCheck('size', L('غير متاح في هذا المتصفح', 'Not available in this browser'), '', true);

    setCheck('third', num(third), third === 0 ? L('كل الملفات من الموقع نفسه', 'All files come from this site') : L('من جهات خارجية', 'From other sites'), third === 0);
    var secure = location.protocol === 'https:';
    setCheck('https', secure ? L('نعم', 'Yes') : L('لا', 'No'), '', secure);
  }

  if (d.readyState === 'complete') setTimeout(selfCheck, 300);
  else window.addEventListener('load', function () { setTimeout(selfCheck, 300); });

  /* ---------- 2. peak hours from a sales file ---------- */
  var DAYS = EN ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var SEP = L('، ', ', ');
  var ORDER = [6, 0, 1, 2, 3, 4, 5]; // the week as read in Saudi Arabia: Saturday first
  var MAX_BYTES = 15 * 1024 * 1024;

  function hourLabel(h) { var x = h % 12 === 0 ? 12 : h % 12; return x + ' ' + (h < 12 ? L('ص', 'am') : L('م', 'pm')); }

  function digits(s) {
    return String(s).replace(/[\u0660-\u0669]/g, function (c) { return c.charCodeAt(0) - 0x0660; })
                    .replace(/[\u06F0-\u06F9]/g, function (c) { return c.charCodeAt(0) - 0x06F0; });
  }
  var reD1 = /(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/;
  var reD2 = /(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/;
  var reT = /(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(AM|PM|ص|م)?/i;

  function getDate(s) {
    var m = reD1.exec(s);
    if (m) return [+m[1], +m[2], +m[3]];
    m = reD2.exec(s);
    if (!m) return null;
    var a = +m[1], b = +m[2];
    if (b > 12 && a <= 12) return [+m[3], a, b]; // month first
    return [+m[3], b, a];                         // day first
  }
  function getHour(s) {
    var m = reT.exec(s);
    if (!m) return null;
    var h = +m[1], ap = (m[3] || '').toLowerCase();
    if (ap) {
      var pm = ap === 'pm' || ap === 'م';
      if (pm && h < 12) h += 12;
      if (!pm && h === 12) h = 0;
    }
    return h >= 0 && h < 24 ? h : null;
  }

  function splitRows(text) {
    var first = text.slice(0, text.indexOf('\n') > -1 ? text.indexOf('\n') : text.length);
    var seps = [',', ';', '\t', '|'], sep = ',', best = -1, i, n;
    for (i = 0; i < seps.length; i++) { n = first.split(seps[i]).length; if (n > best) { best = n; sep = seps[i]; } }
    var rows = [], row = [], cell = '', q = false, c;
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function analyse(text) {
    var rows = splitRows(digits(text));
    if (rows.length < 2) return { error: 'nodate' };
    var width = 0, i, j;
    for (i = 0; i < Math.min(rows.length, 50); i++) width = Math.max(width, rows[i].length);
    var sample = rows.slice(1, 201), dOk = [], tOk = [], v;
    for (j = 0; j < width; j++) { dOk[j] = 0; tOk[j] = 0; }
    for (i = 0; i < sample.length; i++) for (j = 0; j < width; j++) {
      v = sample[i][j]; if (!v) continue;
      if (getDate(v)) dOk[j]++;
      if (getHour(v) !== null) tOk[j]++;
    }
    var need = Math.max(1, sample.length * 0.6), dCol = -1, tCol = -1, bestD = 0, bestT = 0;
    for (j = 0; j < width; j++) {
      if (dOk[j] >= need && dOk[j] > bestD) { bestD = dOk[j]; dCol = j; }
      if (tOk[j] >= need && tOk[j] > bestT) { bestT = tOk[j]; tCol = j; }
    }
    if (dCol < 0 || tCol < 0) return { error: 'nodate' };

    var grid = [], read = 0, hijri = 0, dt, h, wd;
    for (i = 0; i < 7; i++) { grid[i] = []; for (j = 0; j < 24; j++) grid[i][j] = 0; }
    for (i = 1; i < rows.length; i++) {
      dt = getDate(rows[i][dCol] || ''); h = getHour(rows[i][tCol] || '');
      if (!dt || h === null) continue;
      if (dt[0] < 1900) { hijri++; continue; }
      wd = new Date(dt[0], dt[1] - 1, dt[2]).getDay();
      if (isNaN(wd)) continue;
      grid[wd][h]++; read++;
    }
    if (!read) return { error: hijri ? 'hijri' : 'nodate' };
    return { grid: grid, read: read, total: rows.length - 1 };
  }

  function demoGrid() {
    var seed = 2612, grid = [], dday, h, base;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (dday = 0; dday < 7; dday++) {
      grid[dday] = [];
      for (h = 0; h < 24; h++) {
        base = 0;
        if (h >= 6 && h <= 9) base = 14;          // morning
        if (h >= 10 && h <= 15) base = 6;
        if (h >= 16 && h <= 19) base = 18;
        if (h >= 20 && h <= 22) base = 30;        // evening
        if (h === 23) base = 12;
        if (dday === 4 || dday === 5) base *= 1.5; // Thursday and Friday
        grid[dday][h] = Math.round(base * (0.75 + rnd() * 0.5));
      }
    }
    return grid;
  }

  function show(grid, title, readLine) {
    var heat = $('peak-heat'), facts = $('peak-facts'), max = 0, i, j, k, dTot = [], topD = 0, topH = 0, cell, lvl, el;
    for (i = 0; i < 7; i++) { dTot[i] = 0; for (j = 0; j < 24; j++) { dTot[i] += grid[i][j]; if (grid[i][j] > max) { max = grid[i][j]; topD = i; topH = j; } } }
    heat.textContent = '';
    heat.appendChild(d.createElement('span'));
    for (j = 0; j < 24; j += 3) { el = d.createElement('span'); el.className = 'h'; el.textContent = hourLabel(j); heat.appendChild(el); }
    for (k = 0; k < 7; k++) {
      i = ORDER[k];
      el = d.createElement('span'); el.className = 'd'; el.textContent = DAYS[i]; heat.appendChild(el);
      for (j = 0; j < 24; j++) {
        cell = d.createElement('span');
        lvl = grid[i][j] === 0 ? 0 : Math.max(1, Math.ceil(grid[i][j] / max * 4));
        cell.className = 'c' + (lvl ? ' l' + lvl : '');
        cell.title = DAYS[i] + SEP + hourLabel(j) + ': ' + num(grid[i][j]);
        heat.appendChild(cell);
      }
    }
    var busy = 0, calm = 0;
    for (i = 1; i < 7; i++) { if (dTot[i] > dTot[busy]) busy = i; if (dTot[i] < dTot[calm]) calm = i; }
    var lines = [
      [L('ساعة الذروة', 'Peak hour'), DAYS[topD] + SEP + hourLabel(topH) + ' (' + ops(max) + ')'],
      [L('أكثر الأيام حركة', 'Busiest day'), DAYS[busy] + ' (' + ops(dTot[busy]) + ')'],
      [L('أهدأ الأيام', 'Quietest day'), DAYS[calm] + ' (' + ops(dTot[calm]) + ')']
    ];
    if (readLine) lines.push([L('الصفوف المقروءة', 'Rows read'), readLine]);
    facts.textContent = '';
    for (i = 0; i < lines.length; i++) {
      el = d.createElement('li');
      var b = d.createElement('b'); b.textContent = lines[i][0] + ': ';
      el.appendChild(b); el.appendChild(d.createTextNode(lines[i][1]));
      facts.appendChild(el);
    }
    heat.setAttribute('aria-label', title + L('. ساعة الذروة: ', '. Peak hour: ') + lines[0][1]);
    $('peak-title').textContent = title;
    $('peak-err').hidden = true;
    $('peak-out').hidden = false;
  }

  var ERR = EN ? {
    excel: 'This is an Excel file. Save it as CSV, then choose it.',
    big: 'The file is larger than 15 MB. Export a shorter period, then choose it.',
    nodate: 'No column in the file has the date and time of each sale. Export the file from your sales system with both.',
    hijri: 'The dates in the file are Hijri. Export it with Gregorian dates, then choose it.',
    read: 'The file could not be read. Export it again, then choose it.'
  } : {
    excel: 'هذا ملف Excel. احفظه بصيغة CSV، ثم اختره.',
    big: 'حجم الملف أكبر من 15 ميغابايت. صدّر ملفاً لفترة أقصر، ثم اختره.',
    nodate: 'لا يوجد في الملف عمود فيه تاريخ العملية ووقتها. صدّر الملف من نظام البيع وفيه تاريخ كل عملية ووقتها.',
    hijri: 'التواريخ في الملف هجرية. صدّر الملف بالتاريخ الميلادي، ثم اختره.',
    read: 'تعذّرت قراءة الملف. صدّره من جديد، ثم اختره.'
  };
  function fail(code) {
    var e = $('peak-err');
    e.textContent = ERR[code] || ERR.read;
    e.hidden = false;
    $('peak-out').hidden = true;
  }

  var input = $('peak-file'), demo = $('peak-demo');
  if (input) input.addEventListener('change', function () {
    var f = input.files && input.files[0];
    if (!f) return;
    if (/\.xlsx?$/i.test(f.name)) return fail('excel');
    if (f.size > MAX_BYTES) return fail('big');
    var fr = new FileReader();
    fr.onerror = function () { fail('read'); };
    fr.onload = function () {
      var out;
      try { out = analyse(String(fr.result)); } catch (e) { return fail('read'); }
      if (out.error) return fail(out.error);
      show(out.grid, L('أوقات الذروة في ملفك', 'Peak times in your file'), num(out.read) + L(' من ', ' of ') + num(out.total));
    };
    fr.readAsText(f);
    input.value = '';
  });
  if (demo) demo.addEventListener('click', function () {
    show(demoGrid(), L('أوقات الذروة في البيانات التوضيحية', 'Peak times in the sample data'), '');
  });

  window.f3Peak = { analyse: analyse }; // kept for the page's own tests
})();
