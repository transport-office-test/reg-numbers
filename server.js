'use strict';
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const DEMO = process.env.DEMO_MODE === '1';
const db = DEMO ? require('./demo-store') : require('./db');
const V = require('./views');
if (DEMO) V.setDemo(true);

const app = express();
const PORT = process.env.PORT || 3000;
const SECRET = process.env.SESSION_SECRET || 'dev-only-secret';
const PREVIEW_KEY = process.env.PREVIEW_ADMIN_KEY || '';
const COOKIE = 'rsid';

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.urlencoded({ extended: false, limit: '2mb' }));
app.use(express.static(__dirname + '/public', { maxAge: '1h' }));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 2, fields: 12 } });

/* ---------- session ---------- */
function cookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(p => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return body + '.' + mac;
}
function verify(token) {
  if (!token) return null;
  const i = token.lastIndexOf('.');
  if (i < 0) return null;
  const body = token.slice(0, i), mac = token.slice(i + 1);
  const want = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (mac.length !== want.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (p.exp && Date.now() > p.exp) return null;
    return p;
  } catch (e) { return null; }
}
function session(req) { return verify(cookies(req)[COOKIE]); }
function setSession(res, req, payload) {
  res.cookie(COOKIE, sign(Object.assign({ exp: Date.now() + 7 * 24 * 3600 * 1000 }, payload)), {
    httpOnly: true, sameSite: 'lax', secure: !!req.secure, maxAge: 7 * 24 * 3600 * 1000, path: '/'
  });
}
function isAdmin(req) {
  if (DEMO) return true;
  const s = session(req);
  return !!(s && s.role === 'admin');
}
function theme(req) {
  const t = cookies(req).theme;
  return t === 'light' ? 'light' : 'dark';
}

/* ---------- password ---------- */
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return 'scrypt$' + salt + '$' + crypto.scryptSync(pw, salt, 64).toString('hex');
}
function checkPassword(pw, stored) {
  if (!stored) return false;
  const parts = String(stored).split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const calc = crypto.scryptSync(pw, parts[1], 64).toString('hex');
  const a = Buffer.from(calc, 'hex'), b = Buffer.from(parts[2], 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---------- helpers ---------- */
const AR_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };
function normPhone(raw) {
  let s = String(raw || '').replace(/[٠-٩۰-۹]/g, d => AR_DIGITS[d] || d).replace(/[^\d+]/g, '');
  if (s.startsWith('+')) s = s.slice(1);
  if (s.startsWith('0020')) s = s.slice(4);
  else if (s.startsWith('20') && s.length === 12) s = s.slice(2);
  if (/^1\d{9}$/.test(s)) s = '0' + s;
  return s;
}
function validPhone(p) { return /^01[0125]\d{8}$/.test(p); }
function sniff(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return 'image/png';
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}
function totalNumbers() {
  return db.getSetting('total_numbers', '100').then(v => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) && n > 0 && n <= 2000 ? n : 100;
  });
}
const rate = new Map();
function rateLimited(ip, max, windowMs) {
  const now = Date.now();
  const rec = rate.get(ip) || { count: 0, reset: now + windowMs };
  if (now > rec.reset) { rec.count = 0; rec.reset = now + windowMs; }
  rec.count++;
  rate.set(ip, rec);
  return rec.count > max;
}

/* ---------- public ---------- */
app.get('/', async (req, res, next) => {
  try {
    const [total, regs] = await Promise.all([totalNumbers(), db.listAll()]);
    res.send(V.home({ total, regs, theme: theme(req) }));
  } catch (e) { next(e); }
});

app.get('/register', async (req, res, next) => {
  try {
    const num = parseInt(req.query.num, 10);
    const total = await totalNumbers();
    if (!Number.isFinite(num) || num < 1 || num > total) return res.status(404).send(V.message({ theme: theme(req), title: 'رقم غير موجود', text: 'اختار رقم من الصفحة الرئيسية.' }));
    const rec = await db.getByNum(num);
    if (rec) return res.status(409).send(V.message({ theme: theme(req), title: 'الرقم محجوز', text: 'الرقم ده اتسجل قبل كده. اختار رقم تاني.' }));
    res.send(V.register({ num, theme: theme(req) }));
  } catch (e) { next(e); }
});

app.post('/register', upload.fields([{ name: 'id_front', maxCount: 1 }, { name: 'id_back', maxCount: 1 }]), async (req, res, next) => {
  try {
    const ip = req.ip || 'x';
    if (rateLimited(ip, 30, 10 * 60 * 1000)) return res.status(429).send(V.message({ theme: theme(req), title: 'محاولات كتير', text: 'جرّب تاني بعد شوية.' }));
    const num = parseInt(req.body.num, 10);
    const name = String(req.body.name || '').trim().replace(/\s+/g, ' ');
    const phone = normPhone(req.body.phone);
    const email = String(req.body.email || '').trim();
    const total = await totalNumbers();
    const errors = [];
    if (!Number.isFinite(num) || num < 1 || num > total) errors.push('الرقم غير صحيح.');
    if (name.length < 5) errors.push('اكتب الاسم بالكامل.');
    if (!validPhone(phone)) errors.push('رقم التليفون لازم يكون 11 رقم ويبدأ بـ 01.');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.push('الإيميل مش صحيح.');
    const f = (req.files || {}).id_front && req.files.id_front[0];
    const b = (req.files || {}).id_back && req.files.id_back[0];
    const ft = f ? sniff(f.buffer) : null;
    const bt = b ? sniff(b.buffer) : null;
    if (!DEMO) {
      if (!f || !ft) errors.push('ارفع صورة البطاقة (وش) — JPG أو PNG.');
      if (!b || !bt) errors.push('ارفع صورة البطاقة (ظهر) — JPG أو PNG.');
    }
    if (!errors.length) {
      const dup = await db.findByPhone(phone);
      if (dup) errors.push('رقم التليفون ده مسجل بالفعل بالرقم ' + dup.num + '.');
    }
    if (!errors.length) {
      const taken = await db.getByNum(num);
      if (taken) errors.push('الرقم ' + num + ' اتحجز في نفس اللحظة. اختار رقم تاني.');
    }
    if (errors.length) {
      return res.status(400).send(V.register({ num: Number.isFinite(num) ? num : 1, theme: theme(req), values: { name, phone, email }, errors }));
    }
    const rec = await db.insertRegistration({ num, name, phone, email, front: { data: f ? f.buffer : null, type: ft }, back: { data: b ? b.buffer : null, type: bt } });
    if (DEMO) return res.send(V.success({ rec: { num, name, phone, email }, theme: theme(req) }));
    res.redirect(303, '/done/' + rec.num);
  } catch (e) {
    if (e && e.code === 'TAKEN') return res.status(409).send(V.message({ theme: theme(req), title: 'الرقم محجوز', text: 'حد تاني خد الرقم ده. اختار رقم تاني.' }));
    next(e);
  }
});

app.get('/done/:num', async (req, res, next) => {
  try {
    const rec = await db.getByNum(parseInt(req.params.num, 10));
    if (!rec) return res.redirect('/');
    res.send(V.success({ rec, theme: theme(req) }));
  } catch (e) { next(e); }
});

app.get('/lookup', (req, res) => res.send(V.lookup({ theme: theme(req) })));
app.post('/lookup', async (req, res, next) => {
  try {
    const phone = normPhone(req.body.phone);
    const rec = validPhone(phone) ? await db.findByPhone(phone) : null;
    res.send(V.lookup({ theme: theme(req), result: rec, phone, error: rec ? '' : 'مفيش تسجيل بالرقم ده.' }));
  } catch (e) { next(e); }
});

/* ---------- admin ---------- */
app.get('/admin', async (req, res, next) => {
  try {
    if (!isAdmin(req)) {
      if (PREVIEW_KEY && req.query.k === PREVIEW_KEY) { setSession(res, req, { role: 'admin' }); return res.redirect('/admin'); }
      return res.send(V.adminLogin({ theme: theme(req) }));
    }
    const [total, regs] = await Promise.all([totalNumbers(), db.listAll()]);
    res.send(V.adminHome({ total, regs, theme: theme(req), q: String(req.query.q || '') }));
  } catch (e) { next(e); }
});

app.post('/admin/login', async (req, res, next) => {
  try {
    const ip = req.ip || 'x';
    if (rateLimited('login:' + ip, 12, 15 * 60 * 1000)) return res.status(429).send(V.adminLogin({ theme: theme(req), error: 'محاولات كتير، استنى شوية.' }));
    const user = String(req.body.username || '').trim();
    const pass = String(req.body.password || '');
    const [u, h] = await Promise.all([db.getSetting('admin_user', ''), db.getSetting('admin_hash', '')]);
    if (user && user === u && checkPassword(pass, h)) {
      setSession(res, req, { role: 'admin', u: user });
      return res.redirect(303, '/admin');
    }
    res.status(401).send(V.adminLogin({ theme: theme(req), error: 'اسم المستخدم أو كلمة السر غلط.', user }));
  } catch (e) { next(e); }
});

app.get('/admin/logout', (req, res) => { res.clearCookie(COOKIE, { path: '/' }); res.redirect('/'); });

app.get('/admin/n/:num', async (req, res, next) => {
  try {
    if (!isAdmin(req)) return res.redirect('/admin');
    const rec = await db.getByNum(parseInt(req.params.num, 10));
    if (!rec) return res.status(404).send(V.message({ theme: theme(req), title: 'الرقم فاضي', text: 'مفيش حد سجل الرقم ده لسه.' }));
    res.send(V.adminRecord({ rec, theme: theme(req) }));
  } catch (e) { next(e); }
});

app.get('/admin/photo/:num/:side', async (req, res, next) => {
  try {
    if (!isAdmin(req)) return res.status(403).end();
    const side = req.params.side === 'back' ? 'back' : 'front';
    const p = await db.getPhoto(parseInt(req.params.num, 10), side);
    if (!p || !p.data) return res.status(404).end();
    res.set('Content-Type', p.type || 'image/jpeg');
    res.set('Cache-Control', 'private, no-store');
    res.send(Buffer.isBuffer(p.data) ? p.data : Buffer.from(p.data));
  } catch (e) { next(e); }
});

app.post('/admin/n/:num/edit', async (req, res, next) => {
  try {
    if (!isAdmin(req)) return res.redirect('/admin');
    const num = parseInt(req.params.num, 10);
    const name = String(req.body.name || '').trim().replace(/\s+/g, ' ');
    const phone = normPhone(req.body.phone);
    const email = String(req.body.email || '').trim();
    if (name.length >= 5 && validPhone(phone)) await db.updateRegistration(num, { name, phone, email });
    res.redirect(303, '/admin/n/' + num);
  } catch (e) { next(e); }
});

app.post('/admin/n/:num/delete', async (req, res, next) => {
  try {
    if (!isAdmin(req)) return res.redirect('/admin');
    await db.deleteRegistration(parseInt(req.params.num, 10));
    res.redirect(303, '/admin');
  } catch (e) { next(e); }
});

app.post('/admin/settings', async (req, res, next) => {
  try {
    if (!isAdmin(req)) return res.redirect('/admin');
    const n = parseInt(req.body.total, 10);
    if (Number.isFinite(n) && n >= 1 && n <= 2000) await db.setSetting('total_numbers', n);
    res.redirect(303, '/admin');
  } catch (e) { next(e); }
});

app.get('/admin/export.csv', async (req, res, next) => {
  try {
    if (!isAdmin(req)) return res.redirect('/admin');
    const regs = await db.listAll();
    const rows = [['الرقم', 'الاسم', 'التليفون', 'الإيميل', 'تاريخ التسجيل']];
    regs.forEach(r => rows.push([r.num, r.name, r.phone, r.email || '', new Date(r.created_at).toISOString()]));
    const csv = '\uFEFF' + rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="registrations.csv"');
    res.send(csv);
  } catch (e) { next(e); }
});

app.get('/healthz', (req, res) => res.type('text').send('ok'));

app.use((err, req, res, next) => {
  console.error(err && err.stack || err);
  res.status(500).send(V.message({ theme: theme(req), title: 'حصل خطأ', text: 'جرّب تاني بعد شوية.' }));
});

db.init().then(async () => {
  if (DEMO) { console.log('DEMO MODE: no data is stored'); return app.listen(PORT, () => console.log('listening on ' + PORT)); }
  if (!(await db.getSetting('admin_user', ''))) await db.setSetting('admin_user', process.env.ADMIN_USER || 'admin');
  if (!(await db.getSetting('admin_hash', ''))) await db.setSetting('admin_hash', hashPassword(process.env.ADMIN_PASS || 'preview1234'));
  app.listen(PORT, () => console.log('listening on ' + PORT));
}).catch(e => { console.error(e); process.exit(1); });
