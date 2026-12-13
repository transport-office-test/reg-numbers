'use strict';
const DATABASE_URL = process.env.DATABASE_URL || '';
const isPg = /^postgres(ql)?:\/\//.test(DATABASE_URL);
let pool = null, sdb = null;

function init() {
  if (isPg) {
    const { Pool } = require('pg');
    pool = new Pool({ connectionString: DATABASE_URL, ssl: /localhost|127\.0\.0\.1/.test(DATABASE_URL) ? false : { rejectUnauthorized: false }, max: 5 });
    return pool.query(`CREATE TABLE IF NOT EXISTS registrations (
      id SERIAL PRIMARY KEY,
      num INTEGER UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      id_front BYTEA,
      id_front_type TEXT,
      id_back BYTEA,
      id_back_type TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`).then(() => pool.query(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`));
  }
  const { DatabaseSync } = require('node:sqlite');
  sdb = new DatabaseSync(process.env.SQLITE_PATH || './data.db');
  sdb.exec(`CREATE TABLE IF NOT EXISTS registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    num INTEGER UNIQUE NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    id_front BLOB,
    id_front_type TEXT,
    id_back BLOB,
    id_back_type TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  sdb.exec(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`);
  return Promise.resolve();
}

async function getSetting(key, dflt) {
  if (isPg) { const r = await pool.query('SELECT value FROM settings WHERE key=$1', [key]); return r.rows.length ? r.rows[0].value : dflt; }
  const r = sdb.prepare('SELECT value FROM settings WHERE key=?').get(key);
  return r ? r.value : dflt;
}

async function setSetting(key, value) {
  if (isPg) { await pool.query('INSERT INTO settings (key,value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value', [key, String(value)]); return; }
  sdb.prepare('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, String(value));
}

async function listAll() {
  if (isPg) { const r = await pool.query('SELECT num,name,phone,email,created_at FROM registrations ORDER BY num'); return r.rows; }
  return sdb.prepare('SELECT num,name,phone,email,created_at FROM registrations ORDER BY num').all();
}

async function getByNum(num) {
  if (isPg) { const r = await pool.query('SELECT num,name,phone,email,created_at FROM registrations WHERE num=$1', [num]); return r.rows[0] || null; }
  return sdb.prepare('SELECT num,name,phone,email,created_at FROM registrations WHERE num=?').get(num) || null;
}

async function findByPhone(phone) {
  if (isPg) { const r = await pool.query('SELECT num,name,phone,email,created_at FROM registrations WHERE phone=$1', [phone]); return r.rows[0] || null; }
  return sdb.prepare('SELECT num,name,phone,email,created_at FROM registrations WHERE phone=?').get(phone) || null;
}

async function getPhoto(num, side) {
  const col = side === 'back' ? 'id_back' : 'id_front';
  const tcol = side === 'back' ? 'id_back_type' : 'id_front_type';
  if (isPg) {
    const r = await pool.query(`SELECT ${col} AS data, ${tcol} AS type FROM registrations WHERE num=$1`, [num]);
    if (!r.rows.length) return null;
    return { data: r.rows[0].data, type: r.rows[0].type };
  }
  const r = sdb.prepare(`SELECT ${col} AS data, ${tcol} AS type FROM registrations WHERE num=?`).get(num);
  if (!r) return null;
  return { data: r.data ? Buffer.from(r.data) : null, type: r.type };
}

async function insertRegistration(o) {
  if (isPg) {
    try {
      const r = await pool.query(
        `INSERT INTO registrations (num,name,phone,email,id_front,id_front_type,id_back,id_back_type)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING num,name,phone,email,created_at`,
        [o.num, o.name, o.phone, o.email || null, o.front.data, o.front.type, o.back.data, o.back.type]);
      return r.rows[0];
    } catch (err) {
      if (err.code === '23505') { const e2 = new Error('taken'); e2.code = 'TAKEN'; throw e2; }
      throw err;
    }
  }
  try {
    sdb.prepare('INSERT INTO registrations (num,name,phone,email,id_front,id_front_type,id_back,id_back_type) VALUES (?,?,?,?,?,?,?,?)')
      .run(o.num, o.name, o.phone, o.email || null, o.front.data, o.front.type, o.back.data, o.back.type);
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) { const e2 = new Error('taken'); e2.code = 'TAKEN'; throw e2; }
    throw err;
  }
  return getByNum(o.num);
}

async function updateRegistration(num, o) {
  if (isPg) { await pool.query('UPDATE registrations SET name=$2, phone=$3, email=$4 WHERE num=$1', [num, o.name, o.phone, o.email || null]); return; }
  sdb.prepare('UPDATE registrations SET name=?, phone=?, email=? WHERE num=?').run(o.name, o.phone, o.email || null, num);
}

async function deleteRegistration(num) {
  if (isPg) { await pool.query('DELETE FROM registrations WHERE num=$1', [num]); return; }
  sdb.prepare('DELETE FROM registrations WHERE num=?').run(num);
}

module.exports = { init, getSetting, setSetting, listAll, getByNum, findByPhone, getPhoto, insertRegistration, updateRegistration, deleteRegistration };
