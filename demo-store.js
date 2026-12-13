'use strict';
// Preview store: fictional people, sample (watermarked) ID images, no real storage.
const fs = require('fs');
const path = require('path');
const people = [
  { num: 1, name: 'أحمد سامي عبد الله', phone: '01000000001', email: 'ahmed@example.com', created_at: '2026-12-13T09:10:00Z' },
  { num: 2, name: 'محمود عبد الرحمن سيد', phone: '01000000002', email: '', created_at: '2026-12-13T09:22:00Z' },
  { num: 3, name: 'مصطفى كامل حسن', phone: '01000000003', email: '', created_at: '2026-12-13T09:40:00Z' },
  { num: 5, name: 'سارة إبراهيم فؤاد', phone: '01000000005', email: 'sara@example.com', created_at: '2026-12-13T10:05:00Z' },
  { num: 8, name: 'هدير أشرف علي', phone: '01000000008', email: '', created_at: '2026-12-13T10:31:00Z' },
  { num: 12, name: 'كريم سمير فتحي', phone: '01000000012', email: '', created_at: '2026-12-13T11:02:00Z' },
  { num: 17, name: 'نورا محمود أحمد', phone: '01000000017', email: 'nora@example.com', created_at: '2026-12-13T11:20:00Z' }
];
const front = fs.readFileSync(path.join(__dirname, 'public/demo/front.png'));
const back = fs.readFileSync(path.join(__dirname, 'public/demo/back.png'));
module.exports = {
  demo: true,
  init: async () => {},
  getSetting: async (k, d) => (k === 'total_numbers' ? '100' : d),
  setSetting: async () => {},
  listAll: async () => people.map(p => ({ ...p })),
  getByNum: async (n) => people.find(p => p.num === n) || null,
  findByPhone: async (ph) => people.find(p => p.phone === ph) || null,
  getPhoto: async (n, side) => (people.find(p => p.num === n) ? { data: side === 'back' ? back : front, type: 'image/png' } : null),
  insertRegistration: async (o) => ({ num: o.num, name: o.name, phone: o.phone, email: o.email, created_at: new Date().toISOString() }),
  updateRegistration: async () => {},
  deleteRegistration: async () => {}
};
