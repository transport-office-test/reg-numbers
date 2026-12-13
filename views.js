'use strict';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FONT = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">`;
let DEMO = false;
const setDemo = (v) => { DEMO = !!v; };
const FAVICON = `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%230b1a36'/%3E%3Ctext x='32' y='44' font-size='34' text-anchor='middle' fill='%2325d0b4' font-family='Arial'%3E%23%3C/text%3E%3C/svg%3E">`;


function fmtWhen(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const date = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }).format(d);
  const time = new Intl.DateTimeFormat('ar-EG', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(d);
  return date + ' — ' + time;
}

function shell({ title, theme, body, cls = '' }) {
  return `<!doctype html>
<html lang="ar" dir="rtl" data-theme="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#070f22">
<title>${esc(title)}</title>
${FONT}${FAVICON}
<link rel="stylesheet" href="/styles.css?v=1">
</head>
<body class="${cls}">
${DEMO ? '<div class="demo-banner">معاينة — بيانات تجريبية، ومفيش أي بيانات حقيقية بتتحفظ</div>' : ''}
${body}
<script src="/client.js?v=1" defer></script>
</body>
</html>`;
}

function topbar({ right = '' }) {
  return `<header class="topbar">
  <div class="brand">
    <span class="brand-mark">#</span>
    <span class="brand-txt"><b>تسجيل الأرقام</b><i>سجّل رقمك وبياناتك</i></span>
  </div>
  <div class="topbar-actions">${right}<button class="icon-btn" id="themeBtn" type="button" aria-label="تبديل الألوان">☾</button></div>
</header>`;
}

function statChips(stats) {
  return `<div class="chips">
    <div class="chip"><b>${stats.available}</b><span>رقم متاح</span></div>
    <div class="chip ok"><b>${stats.taken}</b><span>تم تسجيله</span></div>
    <div class="chip ghost"><b>${stats.total}</b><span>إجمالي الأرقام</span></div>
  </div>`;
}

function numbersGrid(total, byNum, mode) {
  let out = '<div class="grid">';
  for (let n = 1; n <= total; n++) {
    const rec = byNum.get(n);
    if (mode === 'admin') {
      out += `<a class="num${rec ? ' taken' : ''}" href="/admin/n/${n}">
        <b>${n}</b><span class="st">${rec ? esc(shortName(rec.name)) : 'فاضي'}</span></a>`;
    } else if (rec) {
      out += `<div class="num taken"><b>${n}</b><span class="st">محجوز ✓</span></div>`;
    } else {
      out += `<a class="num" href="/register?num=${n}"><b>${n}</b><span class="st">متاح</span></a>`;
    }
  }
  return out + '</div>';
}

function shortName(name) {
  const p = String(name || '').trim().split(/\s+/);
  return p.slice(0, 2).join(' ');
}

function home({ total, regs, theme }) {
  const byNum = new Map(regs.map(r => [r.num, r]));
  const stats = { total, taken: regs.length, available: Math.max(0, total - regs.length) };
  const body = `
${topbar({ right: '' })}
<main class="wrap">
  <section class="hero">
    <h1>اختار رقمك وسجّل</h1>
    <p>دوس على أي رقم فاضي، اكتب اسمك ورقم تليفونك، وارفع صورة البطاقة (وش وظهر). الإيميل اختياري.</p>
    ${statChips(stats)}
  </section>
  <section class="panel">
    <div class="panel-head"><h2>الأرقام</h2><span class="hint">اضغط على رقم متاح للتسجيل</span></div>
    ${numbersGrid(total, byNum, 'public')}
  </section>
  <div class="foot-links">
    <a href="/lookup">سجلت قبل كده ومش متأكد من رقمك؟</a>
  </div>
</main>`;
  return shell({ title: 'تسجيل الأرقام', theme, body });
}

function field({ label, name, type = 'text', value = '', placeholder = '', hint = '', required = false, extra = '' }) {
  return `<label class="field">
    <span class="lab">${esc(label)}${required ? ' <i>*</i>' : ' <em>اختياري</em>'}</span>
    <input type="${type}" name="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${required ? 'required' : ''} ${extra}>
    ${hint ? `<span class="hint">${esc(hint)}</span>` : ''}
  </label>`;
}

function uploadBox({ label, name, side }) {
  return `<div class="upload" data-side="${side}">
    <label class="up-label">
      <span class="up-icon">📷</span>
      <span class="up-txt"><b>${esc(label)}</b><i>صورة واضحة، JPG أو PNG</i></span>
      <input type="file" name="${name}" accept="image/jpeg,image/png,image/webp" required>
    </label>
    <div class="up-preview" hidden><img alt=""><button type="button" class="up-clear">تغيير</button></div>
  </div>`;
}

function register({ num, theme, values = {}, errors = [] }) {
  const body = `
${topbar({ right: `<a class="pill-link" href="/">رجوع</a>` })}
<main class="wrap">
  <section class="hero compact">
    <span class="num-badge">${num}</span>
    <h1>تسجيل الرقم ${num}</h1>
    <p>املا البيانات زي ما هي في البطاقة، وصوّر البطاقة من وش وظهر.</p>
  </section>
  ${errors.length ? `<div class="alert">${errors.map(x => `<div>• ${esc(x)}</div>`).join('')}</div>` : ''}
  <form class="panel form" method="post" action="/register" enctype="multipart/form-data" novalidate>
    <input type="hidden" name="num" value="${num}">
    ${field({ label: 'الاسم بالكامل', name: 'name', value: values.name, placeholder: 'زي ما هو مكتوب في البطاقة', required: true })}
    ${field({ label: 'رقم التليفون', name: 'phone', value: values.phone, placeholder: '01xxxxxxxxx', required: true, type: 'tel', extra: 'inputmode="numeric"' })}
    ${field({ label: 'الإيميل', name: 'email', value: values.email, placeholder: 'name@example.com', type: 'email', extra: 'inputmode="email"' })}
    <div class="up-grid">
      ${uploadBox({ label: 'صورة البطاقة — وش', name: 'id_front', side: 'front' })}
      ${uploadBox({ label: 'صورة البطاقة — ظهر', name: 'id_back', side: 'back' })}
    </div>
    <button class="btn primary" type="submit">تأكيد التسجيل</button>
    <p class="tiny">${DEMO ? 'دي معاينة: الصور مش بتترفع على السيرفر ولا بتتحفظ.' : 'بياناتك وصور البطاقة بتتحفظ عند المسؤول بس، ومش بتظهر لحد تاني.'}</p>
  </form>
</main>`;
  return shell({ title: `تسجيل الرقم ${num}`, theme, body });
}

function success({ rec, theme }) {
  const body = `
${topbar({})}
<main class="wrap center">
  <section class="panel done">
    <div class="tick">✓</div>
    <h1>${DEMO ? 'تم التسجيل (معاينة)' : 'تم التسجيل'}</h1>
    <p class="muted">${DEMO ? 'شكل الرسالة اللي هتظهر للمستخدم بعد التسجيل — في المعاينة مفيش بيانات محفوظة.' : 'احتفظ بالرقم ده، هو رقمك في الكشف.'}</p>
    <div class="big-num">${rec.num}</div>
    <div class="done-info">
      <div><span>الاسم</span><b>${esc(rec.name)}</b></div>
      <div><span>التليفون</span><b dir="ltr">${esc(rec.phone)}</b></div>
      ${rec.email ? `<div><span>الإيميل</span><b dir="ltr">${esc(rec.email)}</b></div>` : ''}
    </div>
    <a class="btn ghost" href="/">تمام</a>
  </section>
</main>`;
  return shell({ title: 'تم التسجيل', theme, body });
}

function lookup({ theme, result = null, error = '', phone = '' }) {
  const body = `
${topbar({ right: `<a class="pill-link" href="/">رجوع</a>` })}
<main class="wrap">
  <section class="hero compact"><h1>استعلام عن رقمك</h1><p>اكتب رقم التليفون اللي سجلت بيه.</p></section>
  ${error ? `<div class="alert">${esc(error)}</div>` : ''}
  ${result ? `<section class="panel done">
      <div class="big-num">${result.num}</div>
      <div class="done-info"><div><span>الاسم</span><b>${esc(result.name)}</b></div></div>
    </section>` : ''}
  <form class="panel form" method="post" action="/lookup">
    ${field({ label: 'رقم التليفون', name: 'phone', value: phone, placeholder: '01xxxxxxxxx', required: true, type: 'tel', extra: 'inputmode="numeric"' })}
    <button class="btn primary" type="submit">اعرف رقمي</button>
  </form>
</main>`;
  return shell({ title: 'استعلام عن رقمك', theme, body });
}

function adminLogin({ theme, error = '', user = '' }) {
  const body = `
${topbar({ right: `<a class="pill-link" href="/">الموقع</a>` })}
<main class="wrap narrow">
  <section class="hero compact"><h1>دخول المسؤول</h1><p>الشاشة دي للمسؤول بس.</p></section>
  ${error ? `<div class="alert">${esc(error)}</div>` : ''}
  <form class="panel form" method="post" action="/admin/login">
    ${field({ label: 'اسم المستخدم', name: 'username', value: user, required: true })}
    ${field({ label: 'كلمة السر', name: 'password', type: 'password', required: true })}
    <button class="btn primary" type="submit">دخول</button>
  </form>
</main>`;
  return shell({ title: 'دخول المسؤول', theme, body });
}

function adminHome({ total, regs, theme, q = '' }) {
  const byNum = new Map(regs.map(r => [r.num, r]));
  const stats = { total, taken: regs.length, available: Math.max(0, total - regs.length) };
  const filtered = q ? regs.filter(r => (r.name + ' ' + r.phone + ' ' + r.num + ' ' + (r.email || '')).toLowerCase().includes(q.toLowerCase())) : regs;
  const body = `
${topbar({ right: `<a class="pill-link" href="/admin/logout">خروج</a>` })}
<main class="wrap">
  <section class="hero compact">
    <h1>لوحة المتابعة</h1>
    <p>دوس على أي رقم تشوف صاحبه وكل اللي رفعه.</p>
    ${statChips(stats)}
  </section>
  <section class="panel">
    <div class="panel-head">
      <h2>الأرقام</h2>
      <form class="search" method="get" action="/admin">
        <input name="q" value="${esc(q)}" placeholder="ابحث بالاسم أو التليفون أو الرقم">
        <button class="btn small" type="submit">بحث</button>
      </form>
    </div>
    ${q ? `<div class="results">${filtered.length ? filtered.map(r => `<a class="res" href="/admin/n/${r.num}"><span class="res-num">${r.num}</span><span class="res-name">${esc(r.name)}</span><span class="res-ph" dir="ltr">${esc(r.phone)}</span></a>`).join('') : '<p class="muted">مفيش نتائج.</p>'}</div>` : ''}
    ${numbersGrid(total, byNum, 'admin')}
  </section>
  <section class="panel">
    <div class="panel-head"><h2>إعدادات</h2></div>
    <form class="inline-form" method="post" action="/admin/settings">
      <label class="field slim"><span class="lab">عدد الأرقام في الصفحة</span><input type="number" name="total" min="1" max="2000" value="${total}"></label>
      <button class="btn small" type="submit">حفظ</button>
      <a class="btn small ghost" href="/admin/export.csv">تنزيل Excel (CSV)</a>
    </form>
  </section>
</main>`;
  return shell({ title: 'لوحة المتابعة', theme, body });
}

function adminRecord({ rec, theme }) {
  const body = `
${topbar({ right: `<a class="pill-link" href="/admin">رجوع</a>` })}
<main class="wrap narrow">
  <section class="hero compact">
    <span class="num-badge">${rec.num}</span>
    <h1>${esc(rec.name)}</h1>
    <p class="muted">اتسجل في ${fmtWhen(rec.created_at)}</p>
    ${DEMO ? '<span class="demo-chip">بيانات تجريبية — مش شخص حقيقي</span>' : ''}
  </section>
  <section class="panel">
    <div class="done-info wide">
      <div><span>التليفون</span><b dir="ltr"><a href="tel:${esc(rec.phone)}">${esc(rec.phone)}</a></b></div>
      <div><span>الإيميل</span><b dir="ltr">${rec.email ? esc(rec.email) : '—'}</b></div>
    </div>
  </section>
  <section class="panel">
    <div class="panel-head"><h2>صور البطاقة</h2></div>
    <div class="photos">
      <figure><a href="${DEMO ? '/demo/front.png' : '/admin/photo/' + rec.num + '/front'}" target="_blank" rel="noopener"><img src="${DEMO ? '/demo/front.png' : '/admin/photo/' + rec.num + '/front'}" alt="البطاقة وش" loading="lazy"></a><figcaption>وش البطاقة — اضغط للتكبير</figcaption></figure>
      <figure><a href="${DEMO ? '/demo/back.png' : '/admin/photo/' + rec.num + '/back'}" target="_blank" rel="noopener"><img src="${DEMO ? '/demo/back.png' : '/admin/photo/' + rec.num + '/back'}" alt="البطاقة ظهر" loading="lazy"></a><figcaption>ظهر البطاقة — اضغط للتكبير</figcaption></figure>
    </div>
  </section>
  ${DEMO ? '' : `<section class="panel">
    <form class="form" method="post" action="/admin/n/${rec.num}/edit">
      ${field({ label: 'الاسم', name: 'name', value: rec.name, required: true })}
      ${field({ label: 'التليفون', name: 'phone', value: rec.phone, required: true, type: 'tel' })}
      ${field({ label: 'الإيميل', name: 'email', value: rec.email || '', type: 'email' })}
      <button class="btn" type="submit">حفظ التعديل</button>
    </form>
    <form method="post" action="/admin/n/${rec.num}/delete" onsubmit="return confirm('متأكد إنك عايز تحذف تسجيل الرقم ${rec.num}؟')">
      <button class="btn danger" type="submit">حذف التسجيل وفك الرقم</button>
    </form>
  </section>`}
</main>`;
  return shell({ title: `الرقم ${rec.num}`, theme, body });
}

function message({ theme, title, text }) {
  const body = `${topbar({ right: `<a class="pill-link" href="/">الرئيسية</a>` })}
<main class="wrap center"><section class="panel done"><h1>${esc(title)}</h1><p class="muted">${esc(text)}</p></section></main>`;
  return shell({ title, theme, body });
}

module.exports = { setDemo, shell, home, register, success, lookup, adminLogin, adminHome, adminRecord, message };
