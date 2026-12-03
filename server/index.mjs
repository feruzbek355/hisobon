// HISOBON backend — Node.js (qo'shimcha kutubxonalarsiz), ma'lumotlar bazasi: SQLite (node:sqlite)
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import zlib from 'node:zlib';
import { registerIntegrations } from './integrations.mjs';
import { registerMcp } from './mcp.mjs';
import { registerAi } from './ai.mjs';
import { makeCipher, sign } from './secret.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
loadEnv(path.join(__dirname, '.env'));

const PORT = Number(process.env.PORT || 4000);
const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'data', 'hisobon.db');
const SMS_ENABLED = !!(process.env.ESKIZ_EMAIL && process.env.ESKIZ_PASSWORD);
const TG_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
// Dev rejim: SMS provayder sozlanmagan bo'lsa, kod javobda qaytariladi (ekranda ko'rsatiladi)
const DEV_CODES = process.env.DEV_CODES ? process.env.DEV_CODES === '1' : !SMS_ENABLED;
const DEV_PAYMENTS = process.env.DEV_PAYMENTS ? process.env.DEV_PAYMENTS === '1' : true;
const SESSION_DAYS = 30;

fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
const db = new DatabaseSync(DB_FILE);
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT UNIQUE NOT NULL, email TEXT, pass_hash TEXT NOT NULL,
  type TEXT NOT NULL, variant TEXT, created_at INTEGER NOT NULL, telegram_chat_id TEXT, referred_by TEXT, promo_used TEXT
);
CREATE TABLE IF NOT EXISTS data (account_id TEXT PRIMARY KEY, json TEXT, version INTEGER NOT NULL DEFAULT 0, updated_at INTEGER);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, account_id TEXT NOT NULL, created_at INTEGER, expires_at INTEGER);
CREATE TABLE IF NOT EXISTS otps (id TEXT PRIMARY KEY, target TEXT, purpose TEXT, code_hash TEXT, expires_at INTEGER, attempts INTEGER DEFAULT 0, used INTEGER DEFAULT 0, created_at INTEGER);
CREATE TABLE IF NOT EXISTS verifications (token TEXT PRIMARY KEY, target TEXT, purpose TEXT, expires_at INTEGER);
CREATE TABLE IF NOT EXISTS invoices (id TEXT PRIMARY KEY, account_id TEXT, plan TEXT, months INTEGER, amount INTEGER, method TEXT, status TEXT, created_at INTEGER, paid_at INTEGER);
CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, kind TEXT, account_id TEXT, name TEXT, phone TEXT, email TEXT, text TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, account_id TEXT, channel TEXT, target TEXT, text TEXT, status TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS sales (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, account_id TEXT NOT NULL, id TEXT NOT NULL, store_id TEXT, t INTEGER NOT NULL,
  total REAL NOT NULL, src TEXT, json TEXT NOT NULL, UNIQUE(account_id, id)
);
CREATE INDEX IF NOT EXISTS idx_sales_acc_t ON sales(account_id, t);
CREATE TABLE IF NOT EXISTS agent_orders (
  id TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL, account_id TEXT NOT NULL, agent_id TEXT, agent_json TEXT, company TEXT,
  items_json TEXT, status TEXT NOT NULL, response_json TEXT, created_at INTEGER, updated_at INTEGER
);
`);

// ---------- yordamchilar ----------
function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const now = () => Date.now();
const id = (n = 12) => crypto.randomBytes(n).toString('base64url');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
}
function checkPassword(pw, stored) {
  const [salt, h] = String(stored).split(':');
  if (!salt || !h) return false;
  const a = crypto.scryptSync(pw, salt, 64);
  const b = Buffer.from(h, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const normPhone = (p) => {
  const d = String(p || '').replace(/\D/g, '');
  if (d.length === 9) return `+998${d}`;
  if (d.length === 12 && d.startsWith('998')) return `+${d}`;
  return '';
};
const normTarget = (t) => (String(t).includes('@') ? String(t).trim().toLowerCase() : normPhone(t));
const validPassword = (pw) => typeof pw === 'string' && pw.length >= 8 && /[a-z]/i.test(pw) && /\d/.test(pw);
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, message) => { throw new HttpError(status, message); };

const publicAccount = (a) => a && ({
  id: a.id, name: a.name, phone: a.phone, email: a.email || undefined, type: a.type, variant: a.variant || undefined,
  createdAt: a.created_at, telegramLinked: !!a.telegram_chat_id, refCode: a.id.slice(0, 6),
});
const getAccount = (idv) => db.prepare('SELECT * FROM accounts WHERE id = ?').get(idv);
const findByLogin = (login) => {
  const t = normTarget(login);
  if (!t) return null;
  return db.prepare(t.includes('@') ? 'SELECT * FROM accounts WHERE lower(email) = ?' : 'SELECT * FROM accounts WHERE phone = ?').get(t);
};
function getData(accountId) {
  const r = db.prepare('SELECT json, version, updated_at FROM data WHERE account_id = ?').get(accountId);
  return r ? { data: r.json ? JSON.parse(r.json) : null, version: r.version, updatedAt: r.updated_at } : { data: null, version: 0, updatedAt: null };
}
function putData(accountId, data) {
  const cur = db.prepare('SELECT version FROM data WHERE account_id = ?').get(accountId);
  const version = (cur?.version || 0) + 1;
  const json = data === null ? null : JSON.stringify(data);
  if (cur) db.prepare('UPDATE data SET json = ?, version = ?, updated_at = ? WHERE account_id = ?').run(json, version, now(), accountId);
  else db.prepare('INSERT INTO data (account_id, json, version, updated_at) VALUES (?, ?, ?, ?)').run(accountId, json, version, now());
  return { version, updatedAt: now() };
}
function createSession(accountId) {
  const token = id(32);
  db.prepare('INSERT INTO sessions (token, account_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(sha(token), accountId, now(), now() + SESSION_DAYS * 864e5);
  return token;
}
function sessionPayload(acc) {
  const token = createSession(acc.id);
  return { token, account: publicAccount(acc), ...getData(acc.id) };
}

// ---------- tashqi kanallar ----------
let eskizToken = null;
async function sendSms(phone, text) {
  if (!SMS_ENABLED) { console.log(`[SMS dev] ${phone}: ${text}`); return 'dev'; }
  try {
    if (!eskizToken) {
      const fd = new FormData(); fd.append('email', process.env.ESKIZ_EMAIL); fd.append('password', process.env.ESKIZ_PASSWORD);
      const r = await fetch('https://notify.eskiz.uz/api/auth/login', { method: 'POST', body: fd });
      eskizToken = (await r.json())?.data?.token;
    }
    const fd = new FormData();
    fd.append('mobile_phone', phone.replace('+', '')); fd.append('message', text); fd.append('from', process.env.ESKIZ_FROM || '4546');
    const r = await fetch('https://notify.eskiz.uz/api/message/sms/send', { method: 'POST', headers: { Authorization: `Bearer ${eskizToken}` }, body: fd });
    if (r.status === 401) eskizToken = null;
    return r.ok ? 'sent' : 'failed';
  } catch (e) { console.error('SMS xato', e.message); return 'failed'; }
}
async function sendTelegram(chatId, text) {
  if (!TG_TOKEN) { console.log(`[Telegram dev] ${chatId}: ${text}`); return 'dev'; }
  try {
    const r = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chatId, text }) });
    return r.ok ? 'sent' : 'failed';
  } catch (e) { console.error('Telegram xato', e.message); return 'failed'; }
}
function logNotification(accountId, channel, target, text, status) {
  db.prepare('INSERT INTO notifications (id, account_id, channel, target, text, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id(), accountId, channel, target, text, status, now());
}

// ---------- tasdiqlash kodlari (OTP) ----------
const PURPOSES = ['register', 'login', 'reset'];
async function sendOtp({ target, purpose, channel }) {
  const t = normTarget(target);
  if (!t) fail(400, "Telefon raqam yoki email noto'g'ri");
  if (!PURPOSES.includes(purpose)) fail(400, 'Noma\'lum maqsad');
  const exists = t.includes('@') ? db.prepare('SELECT id FROM accounts WHERE lower(email) = ?').get(t) : db.prepare('SELECT id FROM accounts WHERE phone = ?').get(t);
  if (purpose === 'register' && exists) fail(409, "Bu raqam allaqachon ro'yxatdan o'tgan");
  if ((purpose === 'reset') && !exists) fail(404, 'Bunday foydalanuvchi topilmadi');
  const recent = db.prepare('SELECT created_at FROM otps WHERE target = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1').get(t, purpose);
  if (recent && now() - recent.created_at < 30_000) fail(429, 'Kodni qayta yuborish uchun biroz kuting');
  const code = String(crypto.randomInt(100000, 1000000));
  db.prepare('INSERT INTO otps (id, target, purpose, code_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id(), t, purpose, sha(code + t), now() + 5 * 60_000, now());
  const text = `HISOBON tasdiqlash kodi: ${code}. Kodni hech kimga bermang.`;
  let status = 'dev';
  if (channel === 'telegram' && exists && !t.includes('@')) {
    const acc = db.prepare('SELECT telegram_chat_id FROM accounts WHERE phone = ?').get(t);
    if (acc?.telegram_chat_id) status = await sendTelegram(acc.telegram_chat_id, text);
  } else if (!t.includes('@')) status = await sendSms(t, text);
  else console.log(`[Email dev] ${t}: ${text}`);
  return { ok: true, target: t, expiresIn: 300, delivery: status, ...(DEV_CODES ? { devCode: code } : {}) };
}
function verifyOtp({ target, purpose, code }) {
  const t = normTarget(target);
  const row = db.prepare('SELECT * FROM otps WHERE target = ? AND purpose = ? AND used = 0 ORDER BY created_at DESC LIMIT 1').get(t, purpose);
  if (!row || row.expires_at < now()) fail(400, 'Kod eskirgan. Yangi kod oling');
  if (row.attempts >= 5) fail(429, "Urinishlar soni tugadi. Yangi kod oling");
  if (row.code_hash !== sha(String(code) + t)) {
    db.prepare('UPDATE otps SET attempts = attempts + 1 WHERE id = ?').run(row.id);
    fail(400, "Kod noto'g'ri");
  }
  db.prepare('UPDATE otps SET used = 1 WHERE id = ?').run(row.id);
  const token = id(24);
  db.prepare('INSERT INTO verifications (token, target, purpose, expires_at) VALUES (?, ?, ?, ?)').run(token, t, purpose, now() + 15 * 60_000);
  return { verifyToken: token, target: t };
}
function consumeVerification(token, purpose, target) {
  const v = db.prepare('SELECT * FROM verifications WHERE token = ?').get(String(token || ''));
  if (!v || v.purpose !== purpose || v.expires_at < now() || (target && v.target !== normTarget(target))) fail(401, 'Tasdiqlash muddati tugagan. Qaytadan urinib ko\'ring');
  db.prepare('DELETE FROM verifications WHERE token = ?').run(v.token);
  return v.target;
}

// ---------- tariflar ----------
const PRICES = { start: 99000, standard: 199000, business: 299000, premium: 29000, pro: 59000, free: 0 };
const discount = (months) => (months >= 24 ? 0.7 : months >= 12 ? 0.8 : months >= 3 ? 0.9 : 1);
const PROMOS = { HISOBON2026: { days: 30 }, AISTORM: { days: 14 } };
function applyPlan(accountId, plan, months) {
  const { data } = getData(accountId);
  if (!data) fail(400, "Ma'lumotlar hali yaratilmagan");
  const until = Math.max(now(), data.settings?.planUntil || 0) + months * 30 * 864e5;
  data.settings = { ...data.settings, plan, planUntil: until };
  return { data, ...putData(accountId, data) };
}

// ---------- demo hisoblar ----------
function seedDemo() {
  const demos = [
    { id: 'demo-small', name: 'AI Storm', phone: '+998901112233', email: 'info@aistorm.uz', type: 'biz', variant: 'small' },
    { id: 'demo-personal', name: 'AI Storm User', phone: '+998907654321', email: 'user@aistorm.uz', type: 'personal', variant: null },
    { id: 'demo-biz', name: 'AI Storm Group', phone: '+998901234567', email: 'group@aistorm.uz', type: 'biz', variant: 'corp' },
    { id: 'demo-agent', name: 'Jasur Rahimov', phone: '+998901112244', email: 'agent@aistorm.uz', type: 'agent', variant: null },
  ];
  for (const d of demos) {
    if (getAccount(d.id)) continue;
    db.prepare('INSERT INTO accounts (id, name, phone, email, pass_hash, type, variant, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(d.id, d.name, d.phone, d.email, hashPassword('demo1234'), d.type, d.variant, now());
    putData(d.id, null); // ma'lumotlarni ilova birinchi kirishda demo generatordan yaratadi
  }
}
seedDemo();

// ---------- marshrutlar ----------
const routes = [];
const route = (method, p, handler, auth = false) => routes.push({ method, p, handler, auth });

route('GET', '/api/health', () => ({ ok: true, name: 'HISOBON API', devCodes: DEV_CODES, devPayments: DEV_PAYMENTS, sms: SMS_ENABLED, telegram: !!TG_TOKEN }));

route('POST', '/api/otp/send', (b) => sendOtp(b));
route('POST', '/api/otp/verify', (b) => verifyOtp(b));

route('POST', '/api/auth/register', (b) => {
  const phone = consumeVerification(b.verifyToken, 'register', b.phone);
  const name = String(b.name || '').trim();
  if (name.length < 3) fail(400, "Ism-familiyani to'liq kiriting");
  if (!validPassword(b.password)) fail(400, 'Parol kamida 8 belgi, harf va raqamdan iborat bo\'lsin');
  const email = b.email ? String(b.email).trim().toLowerCase() : null;
  if (email && !/^\S+@\S+\.\S+$/.test(email)) fail(400, "Email formati noto'g'ri");
  if (email && db.prepare('SELECT id FROM accounts WHERE lower(email) = ?').get(email)) fail(409, 'Bu email band');
  if (db.prepare('SELECT id FROM accounts WHERE phone = ?').get(phone)) fail(409, "Bu raqam allaqachon ro'yxatdan o'tgan");
  const type = ['personal', 'agent'].includes(b.type) ? b.type : 'biz';
  const variant = type === 'biz' ? (b.variant === 'corp' ? 'corp' : 'small') : null;
  const ref = b.ref ? db.prepare('SELECT id FROM accounts WHERE substr(id, 1, 6) = ?').get(String(b.ref)) : null;
  const accId = id(9);
  db.prepare('INSERT INTO accounts (id, name, phone, email, pass_hash, type, variant, created_at, referred_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(accId, name, phone, email, hashPassword(b.password), type, variant, now(), ref?.id || null);
  putData(accId, b.data ?? null);
  return sessionPayload(getAccount(accId));
});

route('POST', '/api/auth/login', (b) => {
  const acc = findByLogin(b.login);
  if (!acc) fail(404, 'Bunday foydalanuvchi topilmadi');
  if (!checkPassword(String(b.password || ''), acc.pass_hash)) fail(401, "Parol noto'g'ri");
  return sessionPayload(acc);
});

// Telegram / Google / SMS orqali kodli kirish
route('POST', '/api/auth/otp-login', (b) => {
  const t = consumeVerification(b.verifyToken, 'login', b.target);
  const acc = findByLogin(t);
  if (!acc) fail(404, "Bu raqam/email bilan hisob topilmadi. Avval ro'yxatdan o'ting");
  return sessionPayload(acc);
});

route('POST', '/api/auth/reset', (b) => {
  const t = consumeVerification(b.verifyToken, 'reset', b.target);
  if (!validPassword(b.password)) fail(400, "Parol kamida 8 belgi, harf va raqamdan iborat bo'lsin");
  const acc = findByLogin(t);
  if (!acc) fail(404, 'Foydalanuvchi topilmadi');
  db.prepare('UPDATE accounts SET pass_hash = ? WHERE id = ?').run(hashPassword(b.password), acc.id);
  db.prepare('DELETE FROM sessions WHERE account_id = ?').run(acc.id);
  return sessionPayload(acc);
});

route('POST', '/api/auth/logout', (b, ctx) => { db.prepare('DELETE FROM sessions WHERE token = ?').run(sha(ctx.token)); return { ok: true }; }, true);

route('GET', '/api/me', (b, ctx) => ({ account: publicAccount(ctx.acc), ...getData(ctx.acc.id) }), true);
route('PATCH', '/api/me', (b, ctx) => {
  const name = b.name !== undefined ? String(b.name).trim() : ctx.acc.name;
  if (name.length < 2) fail(400, 'Ism juda qisqa');
  const email = b.email !== undefined ? (b.email ? String(b.email).trim().toLowerCase() : null) : ctx.acc.email;
  if (email && !/^\S+@\S+\.\S+$/.test(email)) fail(400, "Email formati noto'g'ri");
  if (email && db.prepare('SELECT id FROM accounts WHERE lower(email) = ? AND id <> ?').get(email, ctx.acc.id)) fail(409, 'Bu email band');
  db.prepare('UPDATE accounts SET name = ?, email = ? WHERE id = ?').run(name, email, ctx.acc.id);
  return { account: publicAccount(getAccount(ctx.acc.id)) };
}, true);
route('POST', '/api/me/password', (b, ctx) => {
  if (!checkPassword(String(b.old || ''), ctx.acc.pass_hash)) fail(400, "Joriy parol noto'g'ri");
  if (!validPassword(b.new)) fail(400, "Yangi parol kamida 8 belgi, harf va raqamdan iborat bo'lsin");
  db.prepare('UPDATE accounts SET pass_hash = ? WHERE id = ?').run(hashPassword(b.new), ctx.acc.id);
  return { ok: true };
}, true);
route('DELETE', '/api/me', (b, ctx) => {
  for (const t of ['data', 'sessions', 'invoices', 'notifications', 'sales', 'integrations', 'integration_logs', 'ext_map', 'inbox', 'api_tokens']) db.prepare(`DELETE FROM ${t} WHERE account_id = ?`).run(ctx.acc.id);
  db.prepare('DELETE FROM accounts WHERE id = ?').run(ctx.acc.id);
  return { ok: true };
}, true);

// ---------- savdolar (alohida jadval: kassa, integratsiyalar, importlar) ----------
const PAY_TYPES = ['naqd', 'karta', 'qr', 'hisobdan'];
const SALE_SOURCES = ['pos', 'csv', '1c', 'sql', 'webhook', 'rest', 'manual'];
function cleanSale(x, defSrc) {
  if (!x || typeof x !== 'object') return null;
  const id = String(x.id || '').slice(0, 120);
  const t = Number(x.t);
  if (!id || !Number.isFinite(t) || t <= 0) return null;
  const items = (Array.isArray(x.items) ? x.items : []).slice(0, 500).map((i) => ({ p: String(i.p || '').slice(0, 120), q: Number(i.q) || 0, pr: Number(i.pr) || 0 })).filter((i) => i.p && i.q);
  if (!items.length) return null;
  const sale = {
    id, s: String(x.s || 's1').slice(0, 60), t: Math.round(t), items,
    total: Number.isFinite(Number(x.total)) ? Number(x.total) : items.reduce((a, i) => a + i.q * i.pr, 0),
    pay: PAY_TYPES.includes(x.pay) ? x.pay : 'naqd', no: Math.round(Number(x.no) || 0),
    src: SALE_SOURCES.includes(x.src) ? x.src : defSrc,
  };
  for (const k of ['customerId', 'ref', 'shift', 'cashier', 'ext']) if (x[k]) sale[k] = String(x[k]).slice(0, 120);
  if (x.ret) sale.ret = true;
  if (Number(x.disc)) sale.disc = Number(x.disc);
  if (Array.isArray(x.pays)) sale.pays = x.pays.slice(0, 4).filter((p) => PAY_TYPES.includes(p.k)).map((p) => ({ k: p.k, a: Number(p.a) || 0 }));
  return sale;
}
const upsertSaleStmt = () => db.prepare('INSERT OR REPLACE INTO sales (account_id, id, store_id, t, total, src, json) VALUES (?, ?, ?, ?, ?, ?, ?)');
function saveSales(accountId, list, defSrc) {
  const st = upsertSaleStmt();
  let saved = 0, skipped = 0;
  db.exec('BEGIN');
  try {
    for (const x of list) {
      const sale = cleanSale(x, defSrc);
      if (!sale) { skipped++; continue; }
      st.run(accountId, sale.id, sale.s, sale.t, sale.total, sale.src, JSON.stringify(sale));
      saved++;
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return { saved, skipped };
}
route('POST', '/api/sales', (b, ctx) => {
  if (ctx.acc.type !== 'biz') fail(403, "Faqat do'kon hisobi uchun");
  const list = Array.isArray(b.sales) ? b.sales : [];
  if (!list.length) fail(400, "Savdolar ro'yxati bo'sh");
  if (list.length > 20000) fail(413, "Bir so'rovda 20 000 tadan ortiq savdo yuborib bo'lmaydi");
  return saveSales(ctx.acc.id, list, 'pos');
}, true);
// Bosqichma-bosqich yuklash: mijoz oxirgi olgan seq dan keyingilarini oladi
route('GET', '/api/sales', (b, ctx) => {
  const after = Math.max(0, Number(b.after) || 0);
  const limit = Math.min(20000, Math.max(1, Number(b.limit) || 10000));
  const rows = db.prepare('SELECT seq, json FROM sales WHERE account_id = ? AND seq > ? ORDER BY seq LIMIT ?').all(ctx.acc.id, after, limit);
  const count = db.prepare('SELECT COUNT(*) n FROM sales WHERE account_id = ?').get(ctx.acc.id).n;
  return { sales: rows.map((r) => JSON.parse(r.json)), last: rows.length ? rows[rows.length - 1].seq : after, more: rows.length === limit, count };
}, true);

registerIntegrations({ db, route, fail, id, sha, now, getData, saveSales, dataDir: path.dirname(DB_FILE) });
const mcp = registerMcp({ db, route, fail, id, sha, now, getData, getAccount });
registerAi({ db, route, fail, now, dataDir: path.dirname(DB_FILE), tools: mcp.TOOLS, dataset: mcp.dataset });

route('PUT', '/api/data', (b, ctx) => {
  if (!b.data || typeof b.data !== 'object' || !['biz', 'personal', 'agent'].includes(b.data.kind)) fail(400, "Ma'lumot formati noto'g'ri");
  if (b.data.kind !== (ctx.acc.type === 'biz' ? 'biz' : ctx.acc.type)) fail(400, 'Hisob turi mos emas');
  return putData(ctx.acc.id, b.data);
}, true);

// ---------- to'lovlar ----------
route('POST', '/api/billing/checkout', (b, ctx) => {
  const plan = String(b.plan || '');
  const months = Math.max(1, Math.min(24, Number(b.months) || 1));
  if (!(plan in PRICES)) fail(400, "Noma'lum tarif");
  if (plan === 'enterprise') fail(400, "Enterprise tarifi uchun so'rov qoldiring");
  const amount = Math.round(PRICES[plan] * months * discount(months));
  if (amount === 0) return { invoice: null, ...applyPlan(ctx.acc.id, plan, 1200) };
  const inv = { id: 'INV-' + id(5).toUpperCase(), account_id: ctx.acc.id, plan, months, amount, method: String(b.method || 'Click'), status: 'pending', created_at: now() };
  db.prepare('INSERT INTO invoices (id, account_id, plan, months, amount, method, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(inv.id, inv.account_id, inv.plan, inv.months, inv.amount, inv.method, inv.status, inv.created_at);
  return { invoice: inv, devPayments: DEV_PAYMENTS };
}, true);
// Haqiqiy to'lov tizimi (Click/Payme) ulanmaguncha — test to'lovini tasdiqlash
route('POST', '/api/billing/confirm', (b, ctx) => {
  if (!DEV_PAYMENTS) fail(403, "To'lov tizimi orqali tasdiqlanishi kerak");
  const inv = db.prepare('SELECT * FROM invoices WHERE id = ? AND account_id = ?').get(String(b.invoiceId), ctx.acc.id);
  if (!inv) fail(404, 'Invoys topilmadi');
  if (inv.status === 'paid') fail(400, "Invoys allaqachon to'langan");
  db.prepare("UPDATE invoices SET status = 'paid', paid_at = ? WHERE id = ?").run(now(), inv.id);
  return { invoice: { ...inv, status: 'paid' }, ...applyPlan(ctx.acc.id, inv.plan, inv.months) };
}, true);
route('POST', '/api/billing/cancel', (b, ctx) => {
  db.prepare("UPDATE invoices SET status = 'cancelled' WHERE id = ? AND account_id = ? AND status = 'pending'").run(String(b.invoiceId), ctx.acc.id);
  return { ok: true };
}, true);
route('GET', '/api/billing/invoices', (b, ctx) => ({ invoices: db.prepare('SELECT * FROM invoices WHERE account_id = ? ORDER BY created_at DESC LIMIT 50').all(ctx.acc.id) }), true);
route('POST', '/api/promo/apply', (b, ctx) => {
  const code = String(b.code || '').trim().toUpperCase();
  const promo = PROMOS[code];
  if (!promo) fail(404, 'Promokod topilmadi');
  const used = String(ctx.acc.promo_used || '').split(',').filter(Boolean);
  if (used.includes(code)) fail(400, 'Bu promokod allaqachon ishlatilgan');
  const { data } = getData(ctx.acc.id);
  if (!data) fail(400, "Ma'lumotlar hali yaratilmagan");
  data.settings = { ...data.settings, planUntil: Math.max(now(), data.settings?.planUntil || 0) + promo.days * 864e5 };
  db.prepare('UPDATE accounts SET promo_used = ? WHERE id = ?').run([...used, code].join(','), ctx.acc.id);
  return { days: promo.days, data, ...putData(ctx.acc.id, data) };
}, true);
route('GET', '/api/referrals', (b, ctx) => {
  const rows = db.prepare('SELECT a.id, (SELECT COUNT(*) FROM invoices i WHERE i.account_id = a.id AND i.status = \'paid\') AS paid FROM accounts a WHERE referred_by = ?').all(ctx.acc.id);
  const active = rows.filter((r) => r.paid > 0).length;
  const sum = db.prepare("SELECT COALESCE(SUM(i.amount),0) AS s FROM invoices i JOIN accounts a ON a.id = i.account_id WHERE a.referred_by = ? AND i.status = 'paid'").get(ctx.acc.id).s;
  return { invited: rows.length, active, commission: Math.round(sum * 0.2), code: ctx.acc.id.slice(0, 6) };
}, true);

// ---------- xabarlar ----------
route('POST', '/api/contact', (b) => {
  const text = String(b.text || '').trim();
  if (text.length < 5) fail(400, 'Xabar matnini kiriting');
  if (!b.phone && !b.email) fail(400, 'Telefon yoki email kiriting');
  const kind = ['contact', 'lead', 'support'].includes(b.kind) ? b.kind : 'contact';
  db.prepare('INSERT INTO messages (id, kind, account_id, name, phone, email, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id(), kind, null, String(b.name || ''), String(b.phone || ''), String(b.email || ''), text, now());
  console.log(`[${kind}] ${b.name || ''} ${b.phone || ''} ${b.email || ''}: ${text}`);
  return { ok: true };
});
route('POST', '/api/support', (b, ctx) => {
  const text = String(b.text || '').trim();
  if (text.length < 5) fail(400, 'Savolingizni batafsil yozing');
  const kind = b.kind === 'lead' ? 'lead' : 'support';
  db.prepare('INSERT INTO messages (id, kind, account_id, name, phone, email, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id(), kind, ctx.acc.id, ctx.acc.name, ctx.acc.phone, ctx.acc.email || '', text, now());
  console.log(`[${kind}] ${ctx.acc.name}: ${text}`);
  return { ok: true, ticket: 'T-' + id(4).toUpperCase() };
}, true);
route('GET', '/api/support', (b, ctx) => ({ messages: db.prepare("SELECT id, kind, text, created_at FROM messages WHERE account_id = ? ORDER BY created_at DESC LIMIT 20").all(ctx.acc.id) }), true);

route('POST', '/api/notify/sms', async (b, ctx) => {
  const list = (Array.isArray(b.recipients) ? b.recipients : []).slice(0, 200);
  if (!list.length) fail(400, "Qabul qiluvchilar yo'q");
  let sent = 0, failed = 0;
  for (const r of list) {
    const phone = normPhone(r.phone);
    const text = String(r.text || b.text || '').slice(0, 480);
    if (!phone || !text) { failed++; continue; }
    const st = await sendSms(phone, text);
    logNotification(ctx.acc.id, 'sms', phone, text, st);
    st === 'failed' ? failed++ : sent++;
  }
  return { sent, failed, dev: !SMS_ENABLED };
}, true);
route('POST', '/api/telegram/link', async (b, ctx) => {
  const chatId = String(b.chatId || '').trim();
  if (!/^-?\d{4,}$/.test(chatId)) fail(400, "Chat ID noto'g'ri (faqat raqamlar)");
  db.prepare('UPDATE accounts SET telegram_chat_id = ? WHERE id = ?').run(chatId, ctx.acc.id);
  const st = await sendTelegram(chatId, `✅ HISOBON: ${ctx.acc.name} hisobi Telegram'ga ulandi.`);
  logNotification(ctx.acc.id, 'telegram', chatId, 'link', st);
  return { ok: true, delivery: st, account: publicAccount(getAccount(ctx.acc.id)) };
}, true);
route('POST', '/api/telegram/unlink', (b, ctx) => {
  db.prepare('UPDATE accounts SET telegram_chat_id = NULL WHERE id = ?').run(ctx.acc.id);
  return { ok: true, account: publicAccount(getAccount(ctx.acc.id)) };
}, true);
route('POST', '/api/telegram/send', async (b, ctx) => {
  if (!ctx.acc.telegram_chat_id) fail(400, 'Telegram ulanmagan');
  const text = String(b.text || '').slice(0, 3500);
  if (!text) fail(400, "Matn bo'sh");
  const st = await sendTelegram(ctx.acc.telegram_chat_id, text);
  logNotification(ctx.acc.id, 'telegram', ctx.acc.telegram_chat_id, text, st);
  return { delivery: st };
}, true);
route('GET', '/api/notifications', (b, ctx) => ({ items: db.prepare('SELECT channel, target, text, status, created_at FROM notifications WHERE account_id = ? ORDER BY created_at DESC LIMIT 50').all(ctx.acc.id) }), true);

// ---------- agentlar (yetkazib beruvchi xodimlari) ----------
// agent_phone ustuni: agent o'z kabinetida (hisob turi "agent") so'rovlarni telefon raqami orqali ko'radi
try { db.exec('ALTER TABLE agent_orders ADD COLUMN agent_phone TEXT'); } catch { /* ustun allaqachon bor */ }
db.exec('CREATE INDEX IF NOT EXISTS idx_agent_orders_phone ON agent_orders(agent_phone)');

const agentOrderOut = (o) => {
  if (!o) return o;
  const agent = JSON.parse(o.agent_json || '{}');
  return {
    id: o.id, token: o.token, agentId: o.agent_id, supplierId: agent.supplierId || '', status: o.status, createdAt: o.created_at, updatedAt: o.updated_at,
    items: JSON.parse(o.items_json || '[]'), response: o.response_json ? JSON.parse(o.response_json) : null,
  };
};
const fmtN = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
function agentText({ company, agentName, items, link, hasCabinet }) {
  const lines = items.slice(0, 12).map((i) => `• ${i.name}${i.store ? ` (${i.store})` : ''}: qoldiq ${fmtN(i.stock)} ${i.unit}, kunlik o'rtacha sotuv ${i.avgDaily} ${i.unit} → olib kelish tavsiya: ${fmtN(i.suggested)} ${i.unit}`);
  return [`HISOBON: Hurmatli ${agentName}!`, `"${company}" omborida quyidagi mahsulotlar kamaydi:`, ...lines,
    items.length > 12 ? `...va yana ${items.length - 12} ta` : '', `Buyurtmani tasdiqlash: ${link}`,
    hasCabinet ? "Yoki HISOBON agent kabinetingizga kiring." : ''].filter(Boolean).join('\n');
}
const cleanItems = (arr) => (Array.isArray(arr) ? arr : []).slice(0, 100).map((i) => ({
  p: String(i.p), s: String(i.s || ''), name: String(i.name || '').slice(0, 80), unit: String(i.unit || 'dona').slice(0, 10), store: String(i.store || '').slice(0, 60),
  stock: Number(i.stock) || 0, min: Number(i.min) || 0, avgDaily: Number(i.avgDaily) || 0, avgPurchase: Number(i.avgPurchase) || 0, suggested: Math.max(0, Math.round(Number(i.suggested) || 0)),
}));
const agentAccount = (phone) => phone && db.prepare("SELECT * FROM accounts WHERE phone = ? AND type = 'agent'").get(phone);

// ---------- Yetkazib beruvchi kompaniya tizimiga ulanish (agentlarning o'z buyurtma ilovasi) ----------
// Har bir yetkazib beruvchi uchun: URL, avtorizatsiya sarlavhasi va HMAC imzo siri. HISOBON buyurtmani JSON qilib POST qiladi:
//   { event, sentAt, data } ; sarlavhalar: X-Hisobon-Event, X-Hisobon-Signature: sha256=<HMAC(body, secret)>
// Kompaniya tizimi darhol javobda { status: 'tasdiqlandi' | 'rad', items: [{p, s, confirmed}], deliveryDate, note } qaytarishi
// yoki keyinroq data.respond.url ga { token, status, ... } yuborishi mumkin.
db.exec(`CREATE TABLE IF NOT EXISTS supplier_apis (
  account_id TEXT NOT NULL, supplier_id TEXT NOT NULL, url TEXT NOT NULL, auth_enc TEXT, secret_enc TEXT, enabled INTEGER DEFAULT 1,
  last_status TEXT, last_at INTEGER, last_error TEXT, PRIMARY KEY (account_id, supplier_id)
);`);
const cipher = makeCipher(path.dirname(DB_FILE));
async function pushToSupplier(row, event, data) {
  const body = JSON.stringify({ event, sentAt: new Date().toISOString(), data });
  const auth = cipher.dec(row.auth_enc);
  const secret = cipher.dec(row.secret_enc).secret || '';
  const headers = { 'Content-Type': 'application/json', 'X-Hisobon-Event': event, 'X-Hisobon-Signature': `sha256=${sign(body, secret)}` };
  if (auth.name && auth.value) headers[auth.name] = auth.value;
  const ctrl = new AbortController();
  const tm = setTimeout(() => ctrl.abort(), 15000);
  let status = 'failed', reply = null, error = null;
  try {
    const res = await fetch(row.url, { method: 'POST', headers, body, signal: ctrl.signal });
    const text = await res.text();
    try { reply = text ? JSON.parse(text) : null; } catch { reply = null; }
    status = res.ok ? 'sent' : 'failed';
    if (!res.ok) error = `HTTP ${res.status}: ${text.slice(0, 200)}`;
  } catch (e) { error = e.name === 'AbortError' ? '15 soniyada javob bermadi' : e.message; }
  finally { clearTimeout(tm); }
  db.prepare('UPDATE supplier_apis SET last_status = ?, last_at = ?, last_error = ? WHERE account_id = ? AND supplier_id = ?').run(status, now(), error, row.account_id, row.supplier_id);
  logNotification(row.account_id, 'supplier-api', row.url, `${event}: ${status}${error ? ' — ' + error : ''}`, status);
  return { status, reply, error };
}
const supOut = (r) => r && ({ supplierId: r.supplier_id, url: r.url, enabled: !!r.enabled, authName: cipher.dec(r.auth_enc).name || '', hasAuth: !!cipher.dec(r.auth_enc).value, lastStatus: r.last_status, lastAt: r.last_at, lastError: r.last_error });
route('GET', '/api/supplier-apis', (b, ctx) => ({ apis: db.prepare('SELECT * FROM supplier_apis WHERE account_id = ?').all(ctx.acc.id).map(supOut) }), true);
route('POST', '/api/supplier-apis', (b, ctx) => {
  if (ctx.acc.type !== 'biz') fail(403, "Faqat do'kon hisobi uchun");
  const url = String(b.url || '').trim();
  if (!/^https?:\/\/\S+$/.test(url)) fail(400, "Manzil http(s):// bilan boshlanishi kerak");
  if (!b.supplierId) fail(400, 'Yetkazib beruvchi tanlanmagan');
  const old = db.prepare('SELECT * FROM supplier_apis WHERE account_id = ? AND supplier_id = ?').get(ctx.acc.id, String(b.supplierId));
  const oldAuth = old ? cipher.dec(old.auth_enc) : {};
  const auth = { name: String(b.authName ?? oldAuth.name ?? '').trim(), value: b.authValue ? String(b.authValue) : oldAuth.value || '' };
  let secret = old ? cipher.dec(old.secret_enc).secret : null;
  let fresh = null;
  if (!secret || b.rotateSecret) { secret = 'whs_' + crypto.randomBytes(24).toString('base64url'); fresh = secret; }
  db.prepare('INSERT OR REPLACE INTO supplier_apis (account_id, supplier_id, url, auth_enc, secret_enc, enabled, last_status, last_at, last_error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(ctx.acc.id, String(b.supplierId), url, cipher.enc(auth), cipher.enc({ secret }), b.enabled === false ? 0 : 1, old?.last_status || null, old?.last_at || null, old?.last_error || null);
  return { api: supOut(db.prepare('SELECT * FROM supplier_apis WHERE account_id = ? AND supplier_id = ?').get(ctx.acc.id, String(b.supplierId))), secret: fresh };
}, true);
route('POST', '/api/supplier-apis/delete', (b, ctx) => { db.prepare('DELETE FROM supplier_apis WHERE account_id = ? AND supplier_id = ?').run(ctx.acc.id, String(b.supplierId)); return { ok: true }; }, true);
route('POST', '/api/supplier-apis/test', async (b, ctx) => {
  const row = db.prepare('SELECT * FROM supplier_apis WHERE account_id = ? AND supplier_id = ?').get(ctx.acc.id, String(b.supplierId));
  if (!row) fail(404, 'Avval manzilni saqlang');
  const r = await pushToSupplier(row, 'ping', { company: ctx.acc.name, message: 'HISOBON ulanish tekshiruvi' });
  if (r.status !== 'sent') fail(400, `Kompaniya tizimi javob bermadi: ${r.error}`);
  return { ok: true, reply: r.reply };
}, true);

route('POST', '/api/agents/notify', async (b, ctx) => {
  const a = b.agent || {};
  const items = cleanItems(b.items);
  if (!items.length) fail(400, "Kam qolgan mahsulotlar yo'q");
  if (!a.name) fail(400, "Agent ko'rsatilmagan");
  const phone = normPhone(a.phone);
  const chat = /^-?\d{4,}$/.test(String(a.telegram || '')) ? String(a.telegram) : '';
  const cabinet = agentAccount(phone);
  const supApi = a.supplierId ? db.prepare('SELECT * FROM supplier_apis WHERE account_id = ? AND supplier_id = ? AND enabled = 1').get(ctx.acc.id, String(a.supplierId)) : null;
  if (!(a.sms && phone) && !(a.tg && chat) && !cabinet && !supApi) fail(400, "Agentda xabar yuborish kanali yo'q (telefon, Telegram, agent kabineti yoki kompaniya tizimi API)");
  const oid = String(b.orderId || id());
  const token = id(16);
  const company = String(b.company || ctx.acc.name).slice(0, 80);
  const base = String(b.portalBase || '').replace(/\/$/, '') || 'http://localhost:8081';
  const link = `${base}/?agent=${token}`;
  db.prepare('INSERT INTO agent_orders (id, token, account_id, agent_id, agent_json, company, items_json, status, created_at, updated_at, agent_phone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(oid, token, ctx.acc.id, String(a.id || ''), JSON.stringify({ name: a.name, phone, supplier: String(a.supplier || ''), supplierId: String(a.supplierId || '') }), company, JSON.stringify(items), 'yuborildi', now(), now(), phone || null);
  const text = agentText({ company, agentName: a.name, items, link, hasCabinet: !!cabinet });
  const delivery = {};
  if (a.sms && phone) { delivery.sms = await sendSms(phone, text.slice(0, 900)); logNotification(ctx.acc.id, 'agent-sms', phone, text, delivery.sms); }
  if (a.tg && chat) { delivery.telegram = await sendTelegram(chat, text); logNotification(ctx.acc.id, 'agent-telegram', chat, text, delivery.telegram); }
  if (cabinet) {
    delivery.cabinet = 'sent';
    logNotification(cabinet.id, 'app', phone, `Yangi so'rov: "${company}" — ${items.length} ta mahsulot`, 'saved');
    if (cabinet.telegram_chat_id && !(a.tg && chat === cabinet.telegram_chat_id)) await sendTelegram(cabinet.telegram_chat_id, text);
  }
  // Yetkazib beruvchi kompaniyaning o'z tizimi (agentlar ishlatadigan buyurtma ilovasi) — API orqali
  if (supApi) {
    const r = await pushToSupplier(supApi, 'order.created', { order: { id: oid, company, items, createdAt: now(), agent: { name: a.name, phone } }, respond: { url: `${ctx.apiBase}/api/agent-portal/respond`, token }, portalLink: link });
    delivery.api = r.status;
    if (r.reply && ['tasdiqlandi', 'rad'].includes(r.reply.status)) {
      try { const o = db.prepare('SELECT * FROM agent_orders WHERE id = ?').get(oid); await respondOrder(o, r.reply); delivery.api = 'answered'; } catch (e) { delivery.apiError = e.message; }
    }
  }
  return { id: oid, token, link, delivery, dev: !SMS_ENABLED };
}, true);
route('GET', '/api/agents/orders', (b, ctx) => ({
  orders: db.prepare('SELECT * FROM agent_orders WHERE account_id = ? ORDER BY created_at DESC LIMIT 300').all(ctx.acc.id).map(agentOrderOut),
}), true);
route('POST', '/api/agents/orders/status', (b, ctx) => {
  if (!['yetkazildi', 'bekor'].includes(b.status)) fail(400, "Holat noto'g'ri");
  const o = db.prepare('SELECT * FROM agent_orders WHERE id = ? AND account_id = ?').get(String(b.id), ctx.acc.id);
  if (!o) fail(404, 'Buyurtma topilmadi');
  db.prepare('UPDATE agent_orders SET status = ?, updated_at = ? WHERE id = ?').run(b.status, now(), o.id);
  const sup = JSON.parse(o.agent_json || '{}').supplierId;
  const api = sup ? db.prepare('SELECT * FROM supplier_apis WHERE account_id = ? AND supplier_id = ? AND enabled = 1').get(ctx.acc.id, sup) : null;
  if (api) pushToSupplier(api, b.status === 'yetkazildi' ? 'order.delivered' : 'order.cancelled', { order: { id: o.id, status: b.status } }).catch(() => {});
  return { order: agentOrderOut(db.prepare('SELECT * FROM agent_orders WHERE id = ?').get(o.id)) };
}, true);
// Qaysi agentlarning HISOBON'da shaxsiy kabineti bor (telefon bo'yicha)
route('POST', '/api/agents/lookup', (b) => {
  const phones = (Array.isArray(b.phones) ? b.phones : []).slice(0, 200).map(normPhone).filter(Boolean);
  const out = {};
  for (const p of phones) { const a = agentAccount(p); if (a) out[p] = a.name; }
  return { registered: out };
}, true);

// Agent javobi (portal havolasi yoki agent kabineti orqali)
async function respondOrder(o, b) {
  if (o.status !== 'yuborildi' && o.status !== 'tasdiqlandi') fail(409, 'Bu buyurtma yopilgan');
  const status = b.status === 'rad' ? 'rad' : 'tasdiqlandi';
  const items = JSON.parse(o.items_json || '[]');
  const qty = {};
  for (const i of Array.isArray(b.items) ? b.items : []) qty[`${i.p}|${i.s || ''}`] = Math.max(0, Math.round(Number(i.confirmed) || 0));
  const response = {
    items: items.map((i) => ({ p: i.p, s: i.s, confirmed: status === 'rad' ? 0 : qty[`${i.p}|${i.s || ''}`] ?? i.suggested })),
    deliveryDate: String(b.deliveryDate || '').slice(0, 40), note: String(b.note || '').slice(0, 300), at: now(),
  };
  if (status === 'tasdiqlandi' && !response.items.some((i) => i.confirmed > 0)) fail(400, 'Kamida bitta mahsulot miqdorini kiriting');
  db.prepare('UPDATE agent_orders SET status = ?, response_json = ?, updated_at = ? WHERE id = ?').run(status, JSON.stringify(response), now(), o.id);
  const agent = JSON.parse(o.agent_json || '{}');
  const owner = getAccount(o.account_id);
  const msg = status === 'rad'
    ? `HISOBON: Agent ${agent.name} buyurtmani rad etdi.${response.note ? ' Izoh: ' + response.note : ''}`
    : `HISOBON: Agent ${agent.name} buyurtmani tasdiqladi — ${response.items.filter((i) => i.confirmed > 0).length} ta mahsulot, yetkazish: ${response.deliveryDate || "ko'rsatilmagan"}.`;
  if (owner?.telegram_chat_id) logNotification(owner.id, 'telegram', owner.telegram_chat_id, msg, await sendTelegram(owner.telegram_chat_id, msg));
  else logNotification(o.account_id, 'app', '', msg, 'saved');
  return { ok: true, status, response };
}

// Agent portali (login talab qilinmaydi — faqat maxfiy havola orqali)
const portalOrder = (token) => {
  const o = token && db.prepare('SELECT * FROM agent_orders WHERE token = ?').get(String(token));
  if (!o) fail(404, "Havola noto'g'ri yoki eskirgan");
  return o;
};
route('GET', '/api/agent-portal', (b) => {
  const o = portalOrder(b.token);
  const agent = JSON.parse(o.agent_json || '{}');
  return { id: o.id, company: o.company, agent: { name: agent.name, supplier: agent.supplier }, items: JSON.parse(o.items_json || '[]'), status: o.status, createdAt: o.created_at, response: o.response_json ? JSON.parse(o.response_json) : null };
});
route('POST', '/api/agent-portal/respond', (b) => respondOrder(portalOrder(b.token), b));

// Agent kabineti (hisob turi "agent"): telefon raqamiga yuborilgan barcha so'rovlar
const needAgent = (ctx) => { if (ctx.acc.type !== 'agent') fail(403, 'Bu bo\'lim faqat agentlar uchun'); };
route('GET', '/api/agent/orders', (b, ctx) => {
  needAgent(ctx);
  const rows = db.prepare('SELECT * FROM agent_orders WHERE agent_phone = ? ORDER BY created_at DESC LIMIT 500').all(ctx.acc.phone);
  return {
    orders: rows.map((o) => {
      const owner = getAccount(o.account_id);
      const agent = JSON.parse(o.agent_json || '{}');
      return { ...agentOrderOut(o), token: undefined, company: o.company, ownerId: o.account_id, ownerPhone: owner?.phone || '', supplier: agent.supplier || '' };
    }),
  };
}, true);
route('POST', '/api/agent/respond', (b, ctx) => {
  needAgent(ctx);
  const o = db.prepare('SELECT * FROM agent_orders WHERE id = ? AND agent_phone = ?').get(String(b.id), ctx.acc.phone);
  if (!o) fail(404, "So'rov topilmadi");
  return respondOrder(o, b);
}, true);

// Demo agent uchun namunaviy so'rovlar (do'kon egasi: demo-biz)
function seedAgentDemo() {
  const phone = '+998901112244';
  if (db.prepare('SELECT id FROM agent_orders WHERE agent_phone = ? LIMIT 1').get(phone)) return;
  const H = 3600000, D = 864e5, t0 = now();
  const it = (p, s, name, stock, min, avgDaily, avgPurchase, suggested, store) => ({ p, s, name, unit: 'dona', store, stock, min, avgDaily, avgPurchase, suggested });
  const agentJson = JSON.stringify({ name: 'Jasur Rahimov', phone, supplier: 'Mega Distribyutor', supplierId: 'u3' });
  const rows = [
    ['demo-biz', 'AI Storm Group MChJ', 'yetkazildi', t0 - 25 * D, [it('p17', 's2', 'Qahva 250 g', 3, 10, 1.2, 28, 30, 'Storm Minimarket')], 'Ertaga'],
    ['demo-biz', 'AI Storm Group MChJ', 'yetkazildi', t0 - 12 * D, [it('p1', 's1', 'Coca-Cola 1.5 l', 18, 50, 9.4, 32, 120, 'Termiz Market'), it('p2', 's2', 'Pepsi 1.5 l', 22, 50, 7.1, 30, 100, 'Storm Minimarket')], 'Bugun'],
    ['demo-biz', 'AI Storm Group MChJ', 'tasdiqlandi', t0 - 2 * D, [it('p11', 's3', 'Mineral suv 0.5 l', 21, 50, 8.3, 40, 150, 'Sohil Supermarket'), it('p21', 's1', 'Sharbat 1 l', 7, 20, 2.9, 25, 60, 'Termiz Market')], 'Ertaga'],
    ['demo-biz', 'AI Storm Group MChJ', 'yuborildi', t0 - 3 * H, [it('p10', 's2', 'Choy "Beta" 100 g', 0, 20, 1.6, 22, 40, 'Storm Minimarket'), it('p17', 's2', 'Qahva 250 g', 4, 10, 0.9, 18, 20, 'Storm Minimarket')], ''],
  ];
  for (const [acc, company, status, t, items, when] of rows) {
    const response = status === 'yuborildi' ? null : JSON.stringify({ items: items.map((i) => ({ p: i.p, s: i.s, confirmed: i.suggested })), deliveryDate: when, note: '', at: t + 2 * H });
    db.prepare('INSERT INTO agent_orders (id, token, account_id, agent_id, agent_json, company, items_json, status, response_json, created_at, updated_at, agent_phone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id(), id(16), acc, 'ag1', agentJson, company, JSON.stringify(items), status, response, t, t + 2 * H, phone);
  }
}
seedAgentDemo();

// ---------- HTTP server ----------
const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Api-Key, Mcp-Session-Id, Mcp-Protocol-Version');
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, 'http://x');
  // Android ilovasini yuklab olish (QR kod shu manzilga olib boradi)
  if (req.method === 'GET' && ['/apk', '/download', '/HISOBON.apk'].includes(url.pathname)) {
    const file = path.join(__dirname, 'public', 'HISOBON.apk');
    if (!fs.existsSync(file)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('APK hali tayyor emas'); }
    const size = fs.statSync(file).size;
    res.writeHead(200, { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Length': size, 'Content-Disposition': 'attachment; filename="HISOBON.apk"' });
    return fs.createReadStream(file).pipe(res);
  }
  const send = (status, body) => {
    const json = JSON.stringify(body);
    // katta javoblar (savdolar ro'yxati) gzip bilan siqiladi
    if (json.length > 32_000 && /gzip/.test(String(req.headers['accept-encoding'] || ''))) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
      return res.end(zlib.gzipSync(json));
    }
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(json);
  };
  try {
    const r = routes.find((x) => x.method === req.method && x.p === url.pathname);
    if (!r) return send(404, { error: 'Topilmadi' });
    let body = req.method === 'GET' ? Object.fromEntries(url.searchParams) : {};
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const chunks = [];
      let size = 0;
      for await (const c of req) { size += c.length; if (size > 20 * 1024 * 1024) fail(413, 'Juda katta so\'rov'); chunks.push(c); }
      const raw = Buffer.concat(chunks).toString('utf8');
      body = raw ? JSON.parse(raw) : {};
    }
    const ctx = { req, query: url.searchParams, apiBase: `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers['x-forwarded-host'] || req.headers.host}` };
    if (r.auth === true) {
      const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      const s = token && db.prepare('SELECT * FROM sessions WHERE token = ?').get(sha(token));
      if (!s || s.expires_at < now()) fail(401, 'Sessiya tugagan. Qaytadan kiring');
      ctx.acc = getAccount(s.account_id);
      if (!ctx.acc) fail(401, 'Hisob topilmadi');
      ctx.token = token;
    }
    const out = await r.handler(body, ctx);
    // modul maxsus javob qaytarishi mumkin (MCP: 202, sarlavhalar)
    if (out && out.__raw) {
      res.writeHead(out.__raw.status || 200, { 'Content-Type': 'application/json; charset=utf-8', ...(out.__raw.headers || {}) });
      return res.end(out.__raw.body === undefined ? '' : JSON.stringify(out.__raw.body));
    }
    send(200, out);
  } catch (e) {
    if (e instanceof HttpError) return send(e.status, { error: e.message });
    if (e instanceof SyntaxError) return send(400, { error: "JSON formati noto'g'ri" });
    console.error(e);
    send(500, { error: 'Server xatosi' });
  }
});

server.listen(PORT, () => {
  console.log(`HISOBON API: http://localhost:${PORT}  (dev kodlar: ${DEV_CODES ? 'ha' : "yo'q"}, SMS: ${SMS_ENABLED ? 'Eskiz' : 'dev'}, Telegram: ${TG_TOKEN ? 'bot' : 'dev'})`);
});
