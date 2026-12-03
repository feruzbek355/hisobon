// HISOBON integratsiyalari: do'konda ishlab turgan tizimlardan ma'lumot olish.
//  - webhook : tashqi tizim POST /api/ingest ga o'zi yuboradi (X-Api-Key)
//  - csv     : ilovada fayl o'qiladi, ustunlar moslashtiriladi, POST /api/integrations/import
//  - 1c      : 1C:Enterprise OData (REST) dan davriy o'qish
//  - sql     : PostgreSQL / MySQL / MS SQL / SQLite bazasidan SELECT so'rovlar bilan davriy o'qish (faqat o'qish)
// Barcha manbalar bitta normalizatsiyadan o'tadi: savdolar `sales` jadvaliga, mahsulot/qoldiq o'zgarishlari esa
// `inbox` orqali ilovaga yetkaziladi (do'kon hujjatini faqat ilova yozadi — to'qnashuv bo'lmaydi).
import crypto from 'node:crypto';
import fs from 'node:fs';
import { makeCipher } from './secret.mjs';

export function registerIntegrations(core) {
  const { db, route, fail, id, sha, now, getData, saveSales, dataDir } = core;

  db.exec(`
  CREATE TABLE IF NOT EXISTS integrations (
    id TEXT PRIMARY KEY, account_id TEXT NOT NULL, type TEXT NOT NULL, name TEXT, store_id TEXT, config_enc TEXT,
    key_hash TEXT, key_prefix TEXT, interval_min INTEGER DEFAULT 15, enabled INTEGER DEFAULT 1, status TEXT, last_sync INTEGER,
    last_error TEXT, cursor INTEGER, stats TEXT, created_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_integrations_acc ON integrations(account_id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_integrations_key ON integrations(key_hash);
  CREATE TABLE IF NOT EXISTS integration_logs (id TEXT PRIMARY KEY, integration_id TEXT, account_id TEXT, t INTEGER, level TEXT, message TEXT, stats TEXT);
  CREATE INDEX IF NOT EXISTS idx_intlogs ON integration_logs(integration_id, t);
  CREATE TABLE IF NOT EXISTS ext_map (account_id TEXT, integration_id TEXT, code TEXT, product_id TEXT, PRIMARY KEY (account_id, integration_id, code));
  CREATE TABLE IF NOT EXISTS inbox (seq INTEGER PRIMARY KEY AUTOINCREMENT, account_id TEXT NOT NULL, integration_id TEXT, kind TEXT, json TEXT, created_at INTEGER);
  CREATE INDEX IF NOT EXISTS idx_inbox_acc ON inbox(account_id, seq);
  `);

  // ---------- maxfiy sozlamalarni shifrlash (AES-256-GCM, server/secret.mjs) ----------
  const { enc, dec } = makeCipher(dataDir);
  const SECRET_FIELDS = ['password', 'pass'];
  const maskCfg = (cfg) => Object.fromEntries(Object.entries(cfg || {}).map(([k, v]) => [k, SECRET_FIELDS.includes(k) && v ? '••••••' : v]));

  const TYPES = ['webhook', 'csv', '1c', 'sql', 'rest'];
  const PULL = ['1c', 'sql', 'rest'];
  const getInt = (accId, iid) => {
    const r = db.prepare('SELECT * FROM integrations WHERE id = ? AND account_id = ?').get(String(iid || ''), accId);
    if (!r) fail(404, 'Integratsiya topilmadi');
    return r;
  };
  const pub = (r) => ({
    id: r.id, type: r.type, name: r.name, storeId: r.store_id, interval: r.interval_min, enabled: !!r.enabled, status: r.status || 'new',
    lastSync: r.last_sync, lastError: r.last_error, cursor: r.cursor, stats: r.stats ? JSON.parse(r.stats) : null, createdAt: r.created_at,
    keyPrefix: r.key_prefix || undefined, config: maskCfg(dec(r.config_enc)),
  });
  const log = (r, level, message, stats) => {
    db.prepare('INSERT INTO integration_logs (id, integration_id, account_id, t, level, message, stats) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id(), r.id, r.account_id, now(), level, String(message).slice(0, 1000), stats ? JSON.stringify(stats) : null);
    db.prepare("DELETE FROM integration_logs WHERE integration_id = ? AND id NOT IN (SELECT id FROM integration_logs WHERE integration_id = ? ORDER BY t DESC LIMIT 300)").run(r.id, r.id);
  };

  // ---------- normalizatsiya ----------
  const num = (v) => {
    if (typeof v === 'number') return v;
    if (v === null || v === undefined || v === '') return NaN;
    const s = String(v).replace(/[\s ']/g, '').replace(/,(?=\d{1,2}$)/, '.').replace(/,/g, '');
    return Number(s);
  };
  const toTime = (v) => {
    if (v instanceof Date) return v.getTime();
    if (typeof v === 'number') return v < 1e12 ? v * 1000 : v; // sekund yoki millisekund
    const s = String(v || '').trim();
    if (!s) return NaN;
    let m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/); // 31.12.2026 14:05
    if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime();
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/); // 2026-12-31 14:05 (mahalliy vaqt)
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime();
    return Date.parse(s);
  };
  const PAY = {
    naqd: 'naqd', cash: 'naqd', 'наличные': 'naqd', 'нал': 'naqd', karta: 'karta', card: 'karta', 'карта': 'karta', 'безнал': 'karta', 'безналичные': 'karta', terminal: 'karta', humo: 'karta', uzcard: 'karta',
    qr: 'qr', click: 'qr', payme: 'qr', uzum: 'qr', online: 'qr', hisobdan: 'hisobdan', credit: 'hisobdan', debt: 'hisobdan', nasiya: 'hisobdan', qarz: 'hisobdan', 'долг': 'hisobdan', 'кредит': 'hisobdan',
  };
  const payOf = (v) => PAY[String(v || '').trim().toLowerCase()] || 'naqd';
  const truthy = (v) => v === true || v === 1 || /^(1|true|yes|ha|да|return|qaytarish|возврат)$/i.test(String(v ?? '').trim());
  const pick = (o, ...keys) => { for (const k of keys) { if (o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k]; const lk = Object.keys(o).find((x) => x.toLowerCase() === k.toLowerCase()); if (lk && o[lk] !== undefined && o[lk] !== null && o[lk] !== '') return o[lk]; } return undefined; };

  /** Bitta sinxronlash/import uchun mahsulot va filial moslashtiruvchi */
  function makeResolver(r) {
    const doc = getData(r.account_id).data;
    const products = doc?.kind === 'biz' ? doc.products || [] : [];
    const stores = doc?.kind === 'biz' ? doc.stores || [] : [];
    const byBarcode = new Map(products.filter((p) => p.barcode).map((p) => [String(p.barcode), p.id]));
    const byName = new Map(products.map((p) => [String(p.name).trim().toLowerCase(), p.id]));
    const known = new Set(products.map((p) => p.id));
    const cfg = dec(r.config_enc);
    const storeMap = cfg.storeMap || {};
    const getMap = db.prepare('SELECT product_id FROM ext_map WHERE account_id = ? AND integration_id = ? AND code = ?');
    const putMap = db.prepare('INSERT OR REPLACE INTO ext_map (account_id, integration_id, code, product_id) VALUES (?, ?, ?, ?)');
    const inboxSt = db.prepare('INSERT INTO inbox (account_id, integration_id, kind, json, created_at) VALUES (?, ?, ?, ?, ?)');
    const created = new Set();
    const stats = { productsCreated: 0, productsUpdated: 0, stock: 0 };
    const queue = (kind, obj) => inboxSt.run(r.account_id, r.id, kind, JSON.stringify(obj), now());
    const store = (ext) => {
      if (ext === undefined || ext === null || ext === '') return r.store_id || stores[0]?.id || 's1';
      const k = String(ext);
      if (storeMap[k]) return storeMap[k];
      const s = stores.find((x) => x.id === k || x.name.toLowerCase() === k.toLowerCase());
      return s?.id || r.store_id || stores[0]?.id || 's1';
    };
    const product = (it) => {
      const code = it.code !== undefined && it.code !== null && it.code !== '' ? String(it.code) : '';
      const barcode = it.barcode ? String(it.barcode) : '';
      const name = it.name ? String(it.name).trim() : '';
      const key = code || barcode || name.toLowerCase();
      if (!key) return null;
      const hit = getMap.get(r.account_id, r.id, key);
      if (hit) return hit.product_id;
      let pid = (barcode && byBarcode.get(barcode)) || (name && byName.get(name.toLowerCase())) || (code && known.has(code) ? code : null);
      if (!pid) {
        pid = 'x' + sha(r.id + '|' + key).slice(0, 12);
        if (!known.has(pid) && !created.has(pid)) {
          created.add(pid);
          stats.productsCreated++;
          queue('product', { id: pid, name: name || `Mahsulot ${key}`, barcode: barcode || undefined, category: it.category || 'Boshqa', unit: it.unit || 'dona', sell: num(it.price) || 0, buy: num(it.cost) || 0, ext: key, src: r.type });
        }
      }
      putMap.run(r.account_id, r.id, key, pid);
      return pid;
    };
    return { store, product, queue, stats };
  }

  /** Standart sxema: { sales: [...], products: [...], stock: [...] } — har qanday manbadan keladi */
  function ingest(r, payload) {
    const res = makeResolver(r);
    const out = { sales: 0, skipped: 0, products: 0, stock: 0, errors: [] };
    // mahsulotlar
    for (const p of (Array.isArray(payload.products) ? payload.products : []).slice(0, 50000)) {
      const pid = res.product({ code: pick(p, 'code', 'id', 'product_code', 'sku', 'artikul'), barcode: pick(p, 'barcode', 'shtrix', 'ean'), name: pick(p, 'name', 'product_name', 'title'), category: pick(p, 'category'), unit: pick(p, 'unit'), price: pick(p, 'price', 'sell'), cost: pick(p, 'cost', 'buy', 'purchase_price') });
      if (!pid) { out.errors.push(`Mahsulot kodi/nomi yo'q`); continue; }
      const upd = { id: pid };
      const price = num(pick(p, 'price', 'sell')), cost = num(pick(p, 'cost', 'buy', 'purchase_price'));
      if (Number.isFinite(price)) upd.sell = price;
      if (Number.isFinite(cost)) upd.buy = cost;
      const nm = pick(p, 'name', 'product_name', 'title'); if (nm) upd.name = String(nm);
      const cat = pick(p, 'category'); if (cat) upd.category = String(cat);
      const bc = pick(p, 'barcode', 'shtrix', 'ean'); if (bc) upd.barcode = String(bc);
      res.queue('product', upd);
      out.products++;
      const st = pick(p, 'stock', 'qty', 'quantity');
      if (st !== undefined && Number.isFinite(num(st))) { res.queue('stock', { p: pid, s: res.store(pick(p, 'store', 'store_code', 'filial')), qty: num(st) }); out.stock++; }
    }
    // qoldiqlar
    for (const x of (Array.isArray(payload.stock) ? payload.stock : []).slice(0, 100000)) {
      const pid = res.product({ code: pick(x, 'code', 'product_code', 'sku', 'id'), barcode: pick(x, 'barcode'), name: pick(x, 'name', 'product_name') });
      const q = num(pick(x, 'qty', 'quantity', 'stock'));
      if (!pid || !Number.isFinite(q)) { out.errors.push('Qoldiq qatori noto\'g\'ri'); continue; }
      res.queue('stock', { p: pid, s: res.store(pick(x, 'store', 'store_code', 'filial')), qty: q });
      out.stock++;
    }
    // savdolar
    const sales = [];
    for (const s of (Array.isArray(payload.sales) ? payload.sales : []).slice(0, 50000)) {
      const ext = pick(s, 'id', 'receipt_id', 'uuid', 'number');
      const t = toTime(pick(s, 't', 'time', 'date', 'sold_at', 'created_at'));
      const lines = Array.isArray(s.items) ? s.items : Array.isArray(s.lines) ? s.lines : [];
      if (!ext || !Number.isFinite(t)) { out.skipped++; if (out.errors.length < 20) out.errors.push(`Chek ID yoki sana noto'g'ri (${ext ?? '—'})`); continue; }
      const ret = truthy(pick(s, 'return', 'is_return', 'ret', 'refund'));
      const items = [];
      for (const l of lines) {
        const pid = res.product({ code: pick(l, 'code', 'product_code', 'sku', 'product_id'), barcode: pick(l, 'barcode'), name: pick(l, 'name', 'product_name'), price: pick(l, 'price'), cost: pick(l, 'cost') });
        let q = num(pick(l, 'qty', 'quantity', 'count'));
        let pr = num(pick(l, 'price'));
        const sum = num(pick(l, 'sum', 'total', 'line_total', 'amount'));
        if (!Number.isFinite(pr) && Number.isFinite(sum) && q) pr = sum / q;
        if (!pid || !Number.isFinite(q) || !q) continue;
        if (ret && q > 0) q = -q;
        items.push({ p: pid, q, pr: Number.isFinite(pr) ? pr : 0 });
      }
      if (!items.length) { out.skipped++; continue; }
      let total = num(pick(s, 'total', 'receipt_total', 'sum', 'amount'));
      const lineSum = items.reduce((a, i) => a + i.q * i.pr, 0);
      if (!Number.isFinite(total)) total = lineSum;
      if (ret && total > 0) total = -total;
      const disc = num(pick(s, 'discount', 'disc'));
      const pays = Array.isArray(s.payments) ? s.payments.map((p) => ({ k: payOf(pick(p, 'type', 'method', 'k')), a: num(pick(p, 'amount', 'a', 'sum')) || 0 })).filter((p) => p.a) : undefined;
      sales.push({
        id: `${r.id}:${ext}`, ext: String(ext), s: res.store(pick(s, 'store', 'store_code', 'filial', 'shop')), t, items, total, no: Math.round(num(pick(s, 'no', 'number', 'receipt_no')) || 0) || 0,
        pay: pays?.length ? [...pays].sort((a, b) => b.a - a.a)[0].k : payOf(pick(s, 'payment', 'pay', 'payment_type')), pays, disc: Number.isFinite(disc) ? Math.abs(disc) : undefined,
        ret: ret || undefined, cashier: pick(s, 'cashier', 'kassir') ? String(pick(s, 'cashier', 'kassir')) : undefined,
      });
    }
    if (sales.length) { const sv = saveSales(r.account_id, sales, r.type === '1c' ? '1c' : r.type); out.sales = sv.saved; out.skipped += sv.skipped; }
    out.productsCreated = res.stats.productsCreated;
    out.maxT = sales.reduce((m, s) => Math.max(m, s.t), 0) || null;
    return out;
  }

  // ---------- 1C OData ----------
  const ONEC_DEFAULTS = {
    productsEntity: 'Catalog_Номенклатура', pId: 'Ref_Key', pCode: 'Code', pName: 'Description', pBarcode: '', pPrice: '', pCost: '',
    salesEntity: 'Document_ЧекККМ', sId: 'Ref_Key', sDate: 'Date', sNo: 'Number', sTotal: 'СуммаДокумента', sStore: '', sReturnEntity: 'Document_ЧекККМВозврат',
    lines: 'Товары', lProduct: 'Номенклатура_Key', lQty: 'Количество', lPrice: 'Цена', lSum: 'Сумма', postedFilter: 'Posted eq true',
  };
  async function odata(cfg, entity, query) {
    const base = String(cfg.url || '').replace(/\/$/, '');
    if (!/^https?:\/\//.test(base)) fail(400, "1C manzili http(s):// bilan boshlanishi kerak (…/odata/standard.odata)");
    const u = `${base}/${encodeURIComponent(entity)}?$format=json${query ? '&' + query : ''}`;
    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), 30000);
    try {
      const r = await fetch(u, { signal: ctrl.signal, headers: { Accept: 'application/json', ...(cfg.user ? { Authorization: 'Basic ' + Buffer.from(`${cfg.user}:${cfg.password || ''}`).toString('base64') } : {}) } });
      if (r.status === 401) fail(400, "1C: login yoki parol noto'g'ri (401)");
      if (r.status === 404) fail(400, `1C: "${entity}" topilmadi (404). OData'da bu obyekt nashr qilinganini tekshiring`);
      if (!r.ok) fail(400, `1C javobi: ${r.status} ${(await r.text()).slice(0, 200)}`);
      const j = await r.json();
      return Array.isArray(j.value) ? j.value : [];
    } catch (e) {
      if (e.name === 'AbortError') fail(400, '1C 30 soniyada javob bermadi');
      if (e.status) throw e;
      fail(400, `1C ga ulanib bo'lmadi: ${e.message}`);
    } finally { clearTimeout(tm); }
  }
  async function odataAll(cfg, entity, query, max = 100000) {
    const out = [];
    for (let skip = 0; skip < max; skip += 1000) {
      const page = await odata(cfg, entity, `${query ? query + '&' : ''}$top=1000&$skip=${skip}`);
      out.push(...page);
      if (page.length < 1000) break;
    }
    return out;
  }
  const isoLocal = (t) => { const d = new Date(t); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
  async function pull1c(r, since) {
    const c = { ...ONEC_DEFAULTS, ...dec(r.config_enc) };
    const products = (await odataAll(c, c.productsEntity, '')).map((x) => ({ code: x[c.pId] ?? x[c.pCode], barcode: c.pBarcode ? x[c.pBarcode] : undefined, name: x[c.pName], price: c.pPrice ? x[c.pPrice] : undefined, cost: c.pCost ? x[c.pCost] : undefined }));
    const flt = `$filter=${encodeURIComponent(`${c.sDate} ge datetime'${isoLocal(since)}'${c.postedFilter ? ' and ' + c.postedFilter : ''}`)}&$orderby=${encodeURIComponent(c.sDate)}`;
    const map = (x, ret) => ({
      id: (ret ? 'R' : '') + x[c.sId], t: x[c.sDate], no: x[c.sNo], total: x[c.sTotal], store: c.sStore ? x[c.sStore] : undefined, return: ret,
      items: (x[c.lines] || []).map((l) => ({ code: l[c.lProduct], qty: l[c.lQty], price: l[c.lPrice], sum: l[c.lSum] })),
    });
    const sales = (await odataAll(c, c.salesEntity, flt)).map((x) => map(x, false));
    if (c.sReturnEntity) {
      try { sales.push(...(await odataAll(c, c.sReturnEntity, flt)).map((x) => map(x, true))); } catch { /* qaytarish hujjati nashr qilinmagan bo'lishi mumkin */ }
    }
    return { products, sales };
  }

  // ---------- SQL ----------
  const DIALECTS = ['postgres', 'mysql', 'mssql', 'sqlite'];
  const readOnly = (q) => {
    const s = String(q || '').trim().replace(/^\(+/, '');
    if (!s) return '';
    if (!/^(select|with)\b/i.test(s) || /;\s*\S/.test(s) || /\b(insert|update|delete|drop|alter|truncate|create|grant|merge|exec)\b/i.test(s.replace(/'[^']*'/g, ''))) fail(400, "Faqat bitta SELECT (yoki WITH … SELECT) so'rovga ruxsat beriladi");
    return s.replace(/;\s*$/, '');
  };
  async function sqlRun(cfg, query, since) {
    const q = readOnly(query);
    if (!q) return [];
    const d = cfg.dialect;
    if (!DIALECTS.includes(d)) fail(400, "Baza turi noto'g'ri");
    const sinceDate = new Date(since);
    const need = (mod) => import(mod).catch(() => fail(400, `Server'da "${mod}" drayveri o'rnatilmagan. Server papkasida: npm install ${mod}`));
    if (d === 'sqlite') {
      const { DatabaseSync } = await import('node:sqlite');
      if (!cfg.file || !fs.existsSync(cfg.file)) fail(400, 'SQLite fayli topilmadi');
      const x = new DatabaseSync(cfg.file, { readOnly: true });
      try { return x.prepare(q.replace(/:since\b/g, '?')).all(...(q.includes(':since') ? [isoLocal(since).replace('T', ' ')] : [])); } finally { x.close(); }
    }
    if (d === 'postgres') {
      const { default: pg } = await need('pg');
      const c = new pg.Client({ host: cfg.host, port: Number(cfg.port) || 5432, database: cfg.database, user: cfg.user, password: cfg.password, ssl: cfg.ssl ? { rejectUnauthorized: false } : undefined, connectionTimeoutMillis: 15000, statement_timeout: 60000 });
      await c.connect();
      try { await c.query('SET TRANSACTION READ ONLY').catch(() => {}); return (await c.query(q.replace(/:since\b/g, '$1'), q.includes(':since') ? [sinceDate] : [])).rows; } finally { await c.end(); }
    }
    if (d === 'mysql') {
      const mysql = await need('mysql2/promise');
      const c = await mysql.createConnection({ host: cfg.host, port: Number(cfg.port) || 3306, database: cfg.database, user: cfg.user, password: cfg.password, ssl: cfg.ssl ? {} : undefined, connectTimeout: 15000, dateStrings: false });
      try { const [rows] = await c.query(q.replace(/:since\b/g, '?'), q.includes(':since') ? [sinceDate] : []); return rows; } finally { await c.end(); }
    }
    const { default: mssql } = await need('mssql');
    const pool = await mssql.connect({ server: cfg.host, port: Number(cfg.port) || 1433, database: cfg.database, user: cfg.user, password: cfg.password, options: { encrypt: !!cfg.ssl, trustServerCertificate: true }, connectionTimeout: 15000, requestTimeout: 60000 });
    try { const rq = pool.request(); if (q.includes(':since')) rq.input('since', mssql.DateTime, sinceDate); return (await rq.query(q.replace(/:since\b/g, '@since'))).recordset; } finally { await pool.close(); }
  }
  /** SQL natijasi: savdo so'rovi har bir chek qatorini qaytaradi — receipt_id bo'yicha guruhlanadi */
  function groupSqlSales(rows) {
    const m = new Map();
    for (const row of rows) {
      const rid = pick(row, 'receipt_id', 'check_id', 'id');
      if (rid === undefined) continue;
      let s = m.get(rid);
      if (!s) {
        s = { id: rid, t: pick(row, 'sold_at', 'date', 'created_at', 't'), no: pick(row, 'receipt_no', 'number'), store: pick(row, 'store', 'store_code', 'filial'), total: pick(row, 'receipt_total'),
          payment: pick(row, 'payment', 'payment_type'), return: pick(row, 'is_return', 'return'), discount: pick(row, 'discount'), cashier: pick(row, 'cashier'), items: [] };
        m.set(rid, s);
      }
      s.items.push({ code: pick(row, 'product_code', 'sku', 'product_id'), barcode: pick(row, 'barcode'), name: pick(row, 'product_name', 'name'), qty: pick(row, 'qty', 'quantity'), price: pick(row, 'price'), sum: pick(row, 'line_total', 'sum') });
    }
    return [...m.values()];
  }
  async function pullSql(r, since) {
    const c = dec(r.config_enc);
    const [salesRows, products, stock] = [await sqlRun(c, c.salesQuery, since), await sqlRun(c, c.productsQuery, since), await sqlRun(c, c.stockQuery, since)];
    return { sales: groupSqlSales(salesRows.slice(0, 200000)), products, stock };
  }

  // ---------- Universal REST ulagich (Zimzim va API'si bor boshqa kassa dasturlari) ----------
  // Tizimning hujjatiga ko'ra sozlanadi: manzil, avtorizatsiya, sahifalash va javob maydonlari. Hech bir tizim formati taxmin qilinmaydi.
  const getPath = (obj, p) => {
    if (!p) return obj;
    let cur = obj;
    for (const k of String(p).split('.').filter(Boolean)) { if (cur === null || cur === undefined) return undefined; cur = cur[k]; }
    return cur;
  };
  const fmtSince = (t, f) => (f === 'unix' ? String(Math.floor(t / 1000)) : f === 'unixms' ? String(t) : f === 'date' ? isoLocal(t).slice(0, 10) : f === 'datetime' ? isoLocal(t).replace('T', ' ') : new Date(t).toISOString());
  async function restFetch(c, rawPath, vars) {
    const base = String(c.baseUrl || '').replace(/\/$/, '');
    if (!/^https?:\/\//.test(base)) fail(400, "API manzili http(s):// bilan boshlanishi kerak");
    let pth = String(rawPath || '');
    for (const [k, v] of Object.entries(vars)) pth = pth.split(`{${k}}`).join(encodeURIComponent(String(v)));
    const u = new URL(/^https?:/.test(pth) ? pth : base + (pth.startsWith('/') ? '' : '/') + pth);
    const headers = { Accept: 'application/json' };
    try { Object.assign(headers, c.extraHeaders ? (typeof c.extraHeaders === 'string' ? JSON.parse(c.extraHeaders) : c.extraHeaders) : {}); } catch { fail(400, "Qo'shimcha sarlavhalar JSON formatida bo'lishi kerak"); }
    if (c.authType === 'bearer') headers.Authorization = `Bearer ${c.password || ''}`;
    if (c.authType === 'basic') headers.Authorization = 'Basic ' + Buffer.from(`${c.user || ''}:${c.password || ''}`).toString('base64');
    if (c.authType === 'header') headers[c.authName || 'X-Api-Key'] = c.password || '';
    if (c.authType === 'query') u.searchParams.set(c.authName || 'api_key', c.password || '');
    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), 30000);
    try {
      const res = await fetch(u, { headers, signal: ctrl.signal });
      if (res.status === 401 || res.status === 403) fail(400, `API avtorizatsiyasi rad etildi (${res.status}) — kalit yoki login/parolni tekshiring`);
      if (!res.ok) fail(400, `API javobi ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return await res.json();
    } catch (e) {
      if (e.name === 'AbortError') fail(400, 'API 30 soniyada javob bermadi');
      if (e.status) throw e;
      fail(400, `API'ga ulanib bo'lmadi: ${e.message}`);
    } finally { clearTimeout(tm); }
  }
  /** Bitta manba (savdo / mahsulot / qoldiq) bo'yicha barcha sahifalarni o'qish */
  async function restList(c, pathKey, itemsKey, since, maxPages = 200) {
    if (!c[pathKey]) return [];
    const out = [];
    const size = Number(c.pageSize) || 100;
    let page = Number(c.startPage ?? 1), offset = 0, cursor = '';
    for (let i = 0; i < maxPages; i++) {
      const vars = { since: fmtSince(since, c.dateFormat), until: fmtSince(now(), c.dateFormat), page, offset, limit: size, cursor };
      let pth = c[pathKey];
      const add = (q) => (pth += (pth.includes('?') ? '&' : '?') + q);
      if (c.pageMode === 'page' && !pth.includes('{page}')) add(`${c.pageParam || 'page'}={page}&${c.sizeParam || 'limit'}={limit}`);
      if (c.pageMode === 'offset' && !pth.includes('{offset}')) add(`${c.pageParam || 'offset'}={offset}&${c.sizeParam || 'limit'}={limit}`);
      if (c.pageMode === 'cursor' && cursor && !pth.includes('{cursor}')) add(`${c.pageParam || 'cursor'}={cursor}`);
      const json = await restFetch(c, pth, vars);
      const items = getPath(json, c[itemsKey]);
      if (!Array.isArray(items)) fail(400, `"${c[itemsKey] || '(ildiz)'}" yo'lida ro'yxat topilmadi. Javob kalitlari: ${Object.keys(json || {}).join(', ')}`);
      out.push(...items);
      if (c.pageMode === 'page') { if (items.length < size) break; page++; }
      else if (c.pageMode === 'offset') { if (items.length < size) break; offset += items.length; }
      else if (c.pageMode === 'cursor') { cursor = getPath(json, c.cursorPath || 'next') || ''; if (!cursor || !items.length) break; }
      else break;
    }
    return out;
  }
  async function pullRest(r, since) {
    const c = dec(r.config_enc);
    const g = (o, k) => (c[k] ? getPath(o, c[k]) : undefined);
    const sales = (await restList(c, 'salesPath', 'salesItems', since)).map((x) => ({
      id: g(x, 'sId'), t: g(x, 'sDate'), no: g(x, 'sNo'), total: g(x, 'sTotal'), store: g(x, 'sStore'), payment: g(x, 'sPayment'), return: g(x, 'sReturn'), discount: g(x, 'sDiscount'), cashier: g(x, 'sCashier'),
      items: (g(x, 'sLines') || []).map((l) => ({ code: g(l, 'lCode'), barcode: g(l, 'lBarcode'), name: g(l, 'lName'), qty: g(l, 'lQty'), price: g(l, 'lPrice'), sum: g(l, 'lSum') })),
    }));
    const products = (await restList(c, 'productsPath', 'productsItems', since)).map((x) => ({ code: g(x, 'pCode'), barcode: g(x, 'pBarcode'), name: g(x, 'pName'), category: g(x, 'pCategory'), price: g(x, 'pPrice'), cost: g(x, 'pCost'), stock: g(x, 'pStock'), store: g(x, 'pStore') }));
    const stock = (await restList(c, 'stockPath', 'stockItems', since)).map((x) => ({ code: g(x, 'kCode'), barcode: g(x, 'kBarcode'), store: g(x, 'kStore'), qty: g(x, 'kQty') }));
    return { sales, products, stock };
  }

  // ---------- sinxronlash ----------
  const running = new Set();
  async function sync(r, manual = false) {
    if (!PULL.includes(r.type)) fail(400, 'Bu integratsiya turida davriy sinxronlash yo\'q');
    if (running.has(r.id)) fail(409, 'Sinxronlash allaqachon ketmoqda');
    running.add(r.id);
    const cfg = dec(r.config_enc);
    const since = Math.max(0, (r.cursor || now() - (Number(cfg.initialDays) || 90) * 864e5) - 3600000); // 1 soat ustma-ust — takror chek upsert bilan yo'qoladi
    db.prepare("UPDATE integrations SET status = 'syncing' WHERE id = ?").run(r.id);
    try {
      const payload = r.type === '1c' ? await pull1c(r, since) : r.type === 'rest' ? await pullRest(r, since) : await pullSql(r, since);
      const res = ingest(r, payload);
      const cursor = Math.max(r.cursor || 0, res.maxT || 0) || null;
      const stats = { ...res, errors: res.errors.slice(0, 10), at: now(), manual };
      db.prepare("UPDATE integrations SET status = 'ok', last_sync = ?, last_error = NULL, cursor = COALESCE(?, cursor), stats = ? WHERE id = ?").run(now(), cursor, JSON.stringify(stats), r.id);
      log(r, res.errors.length ? 'warn' : 'info', `Sinxronlandi: ${res.sales} chek, ${res.products} mahsulot, ${res.stock} qoldiq${res.productsCreated ? `, ${res.productsCreated} yangi mahsulot` : ''}${res.skipped ? `, ${res.skipped} o'tkazib yuborildi` : ''}`, stats);
      return stats;
    } catch (e) {
      const msg = e.message || String(e);
      db.prepare("UPDATE integrations SET status = 'error', last_sync = ?, last_error = ? WHERE id = ?").run(now(), msg.slice(0, 500), r.id);
      log(r, 'error', msg);
      throw e;
    } finally { running.delete(r.id); }
  }
  // fon rejalashtiruvchi: har daqiqada muddati kelgan pull-integratsiyalarni ishga tushiradi
  setInterval(() => {
    const due = db.prepare("SELECT * FROM integrations WHERE enabled = 1 AND type IN ('1c','sql','rest') AND (last_sync IS NULL OR last_sync + interval_min * 60000 <= ?)").all(now());
    (async () => { for (const r of due) { try { await sync(r); } catch { /* jurnalga yozilgan */ } } })();
  }, 60000).unref();

  // ---------- marshrutlar ----------
  const needBiz = (ctx) => { if (ctx.acc.type !== 'biz') fail(403, "Faqat do'kon hisobi uchun"); };
  const newKey = () => 'hk_' + crypto.randomBytes(24).toString('base64url');
  const cleanCfg = (type, cfg, old = {}) => {
    const c = { ...old };
    for (const [k, v] of Object.entries(cfg || {})) { if (SECRET_FIELDS.includes(k) && (v === '••••••' || v === '')) continue; c[k] = v; }
    if (type === 'sql') { if (c.dialect && !DIALECTS.includes(c.dialect)) fail(400, "Baza turi noto'g'ri"); for (const k of ['salesQuery', 'productsQuery', 'stockQuery']) if (c[k]) readOnly(c[k]); }
    return c;
  };

  route('GET', '/api/integrations', (b, ctx) => {
    needBiz(ctx);
    return { integrations: db.prepare('SELECT * FROM integrations WHERE account_id = ? ORDER BY created_at').all(ctx.acc.id).map(pub), defaults: { '1c': ONEC_DEFAULTS } };
  }, true);
  route('POST', '/api/integrations', (b, ctx) => {
    needBiz(ctx);
    if (!TYPES.includes(b.type)) fail(400, "Integratsiya turi noto'g'ri");
    const iid = 'int_' + id(6);
    const key = b.type === 'webhook' ? newKey() : null;
    db.prepare('INSERT INTO integrations (id, account_id, type, name, store_id, config_enc, key_hash, key_prefix, interval_min, enabled, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)')
      .run(iid, ctx.acc.id, b.type, String(b.name || b.type).slice(0, 80), b.storeId || null, enc(cleanCfg(b.type, b.config)), key ? sha(key) : null, key ? key.slice(0, 10) : null, Math.max(5, Number(b.interval) || 15), 'new', now());
    const r = getInt(ctx.acc.id, iid);
    log(r, 'info', 'Integratsiya yaratildi');
    return { integration: pub(r), apiKey: key };
  }, true);
  route('POST', '/api/integrations/update', (b, ctx) => {
    needBiz(ctx);
    const r = getInt(ctx.acc.id, b.id);
    const cfg = b.config ? cleanCfg(r.type, b.config, dec(r.config_enc)) : dec(r.config_enc);
    db.prepare('UPDATE integrations SET name = ?, store_id = ?, config_enc = ?, interval_min = ?, enabled = ? WHERE id = ?')
      .run(String(b.name ?? r.name).slice(0, 80), b.storeId !== undefined ? b.storeId || null : r.store_id, enc(cfg), Math.max(5, Number(b.interval ?? r.interval_min) || 15), b.enabled === undefined ? r.enabled : b.enabled ? 1 : 0, r.id);
    return { integration: pub(getInt(ctx.acc.id, r.id)) };
  }, true);
  route('POST', '/api/integrations/delete', (b, ctx) => {
    needBiz(ctx);
    const r = getInt(ctx.acc.id, b.id);
    for (const t of ['integration_logs', 'ext_map']) db.prepare(`DELETE FROM ${t} WHERE integration_id = ?`).run(r.id);
    if (b.withSales) db.prepare('DELETE FROM sales WHERE account_id = ? AND id LIKE ?').run(ctx.acc.id, `${r.id}:%`);
    db.prepare('DELETE FROM integrations WHERE id = ?').run(r.id);
    return { ok: true };
  }, true);
  route('POST', '/api/integrations/rotate-key', (b, ctx) => {
    needBiz(ctx);
    const r = getInt(ctx.acc.id, b.id);
    if (r.type !== 'webhook') fail(400, 'API kalit faqat webhook uchun');
    const key = newKey();
    db.prepare('UPDATE integrations SET key_hash = ?, key_prefix = ? WHERE id = ?').run(sha(key), key.slice(0, 10), r.id);
    log(r, 'info', 'API kalit yangilandi');
    return { apiKey: key };
  }, true);
  // Ulanishni tekshirish: namunaviy qatorlar va maydon nomlarini qaytaradi (moslashtirishga yordam)
  route('POST', '/api/integrations/test', async (b, ctx) => {
    needBiz(ctx);
    const base = b.id ? getInt(ctx.acc.id, b.id) : null;
    const type = base?.type || b.type;
    const cfg = cleanCfg(type, b.config || {}, base ? dec(base.config_enc) : {});
    const since = now() - 7 * 864e5;
    if (type === '1c') {
      const c = { ...ONEC_DEFAULTS, ...cfg };
      const p = await odata(c, c.productsEntity, '$top=3');
      const s = await odata(c, c.salesEntity, '$top=2');
      return { ok: true, message: `1C ulandi: ${c.productsEntity} va ${c.salesEntity} o'qildi`, samples: { products: p, sales: s }, fields: { products: Object.keys(p[0] || {}), sales: Object.keys(s[0] || {}), lines: Object.keys(((s[0] || {})[c.lines] || [])[0] || {}) } };
    }
    if (type === 'rest') {
      const out = {};
      for (const [pk, ik] of [['salesPath', 'salesItems'], ['productsPath', 'productsItems'], ['stockPath', 'stockItems']]) {
        if (!cfg[pk]) continue;
        const items = await restList(cfg, pk, ik, since, 1);
        out[pk] = { rows: items.length, fields: Object.keys(items[0] || {}), sample: items.slice(0, 2) };
      }
      if (!Object.keys(out).length) fail(400, "Kamida bitta manzil (savdolar, mahsulotlar yoki qoldiq) kiriting");
      return { ok: true, message: "API'ga ulanildi", samples: out };
    }
    if (type === 'sql') {
      const out = {};
      for (const k of ['salesQuery', 'productsQuery', 'stockQuery']) if (cfg[k]) { const rows = await sqlRun(cfg, cfg[k], since); out[k] = { rows: rows.length, columns: Object.keys(rows[0] || {}), sample: rows.slice(0, 3) }; }
      if (!Object.keys(out).length) fail(400, "Kamida bitta SELECT so'rov kiriting");
      return { ok: true, message: 'Bazaga ulanildi', samples: out };
    }
    fail(400, "Bu tur uchun tekshirish yo'q");
  }, true);
  route('POST', '/api/integrations/sync', async (b, ctx) => {
    needBiz(ctx);
    return { stats: await sync(getInt(ctx.acc.id, b.id), true), integration: pub(getInt(ctx.acc.id, b.id)) };
  }, true);
  route('GET', '/api/integrations/logs', (b, ctx) => {
    needBiz(ctx);
    const r = getInt(ctx.acc.id, b.id);
    return { logs: db.prepare('SELECT t, level, message, stats FROM integration_logs WHERE integration_id = ? ORDER BY t DESC LIMIT 100').all(r.id).map((l) => ({ ...l, stats: l.stats ? JSON.parse(l.stats) : null })) };
  }, true);
  // CSV/Excel import (ilovada o'qilgan va ustunlari moslashtirilgan qatorlar)
  route('POST', '/api/integrations/import', (b, ctx) => {
    needBiz(ctx);
    const r = getInt(ctx.acc.id, b.id);
    const res = ingest(r, { sales: b.sales, products: b.products, stock: b.stock });
    const stats = { ...res, errors: res.errors.slice(0, 10), at: now(), manual: true };
    db.prepare("UPDATE integrations SET status = 'ok', last_sync = ?, last_error = NULL, stats = ? WHERE id = ?").run(now(), JSON.stringify(stats), r.id);
    log(r, res.errors.length ? 'warn' : 'info', `Import: ${res.sales} chek, ${res.products} mahsulot, ${res.stock} qoldiq${res.skipped ? `, ${res.skipped} o'tkazib yuborildi` : ''}`, stats);
    return { stats };
  }, true);
  // Webhook: tashqi kassa dasturi o'zi yuboradi
  route('POST', '/api/ingest', (b, ctx) => {
    const key = String(ctx.req.headers['x-api-key'] || '').trim() || String(ctx.req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!key.startsWith('hk_')) fail(401, 'X-Api-Key sarlavhasi kerak');
    const r = db.prepare('SELECT * FROM integrations WHERE key_hash = ?').get(sha(key));
    if (!r || r.type !== 'webhook') fail(401, "API kalit noto'g'ri");
    if (!r.enabled) fail(403, "Integratsiya o'chirilgan");
    const res = ingest(r, b);
    const stats = { ...res, errors: res.errors.slice(0, 10), at: now() };
    db.prepare("UPDATE integrations SET status = 'ok', last_sync = ?, last_error = NULL, stats = ? WHERE id = ?").run(now(), JSON.stringify(stats), r.id);
    log(r, res.errors.length ? 'warn' : 'info', `Webhook: ${res.sales} chek, ${res.products} mahsulot, ${res.stock} qoldiq${res.skipped ? `, ${res.skipped} rad etildi` : ''}`, stats);
    return { ok: true, accepted: { sales: res.sales, products: res.products, stock: res.stock }, skipped: res.skipped, errors: stats.errors };
  });
  // Ilova uchun: integratsiyalardan kelgan mahsulot va qoldiq o'zgarishlari
  route('GET', '/api/inbox', (b, ctx) => {
    needBiz(ctx);
    const rows = db.prepare('SELECT seq, kind, json FROM inbox WHERE account_id = ? AND seq > ? ORDER BY seq LIMIT 5000').all(ctx.acc.id, Math.max(0, Number(b.after) || 0));
    return { items: rows.map((x) => ({ seq: x.seq, kind: x.kind, ...JSON.parse(x.json) })), last: rows.length ? rows[rows.length - 1].seq : Number(b.after) || 0, more: rows.length === 5000 };
  }, true);
  route('POST', '/api/inbox/ack', (b, ctx) => {
    needBiz(ctx);
    db.prepare('DELETE FROM inbox WHERE account_id = ? AND seq <= ?').run(ctx.acc.id, Number(b.upto) || 0);
    return { ok: true };
  }, true);

  return { ingest };
}
