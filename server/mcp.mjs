// HISOBON tashqi API: shaxsiy tokenlar, REST v1 va MCP (Model Context Protocol) serveri.
// AI-mijozlar (Claude va boshqalar) va tashqi tizimlar do'kon hisobotini shu orqali so'raydi.
// Hisob-kitob ilovadagi bilan bir xil: shared/analytics.ts (Node 24 TypeScript'ni to'g'ridan-to'g'ri ishga tushiradi).
import crypto from 'node:crypto';
import * as A from '../shared/analytics.ts';
import { generateSales } from '../shared/demo.ts';

const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const DAY = 864e5;

export function registerMcp(core) {
  const { db, route, fail, id, sha, now, getData, getAccount } = core;
  db.exec(`CREATE TABLE IF NOT EXISTS api_tokens (id TEXT PRIMARY KEY, account_id TEXT NOT NULL, name TEXT, token_hash TEXT UNIQUE, prefix TEXT, created_at INTEGER, last_used INTEGER);`);

  // ---------- ma'lumotlar to'plami (kesh bilan) ----------
  const cache = new Map();
  function dataset(accId) {
    const d = getData(accId);
    const data = d.data;
    if (!data || data.kind !== 'biz') fail(400, "Do'kon ma'lumotlari hali yaratilmagan");
    const maxSeq = db.prepare('SELECT MAX(seq) m FROM sales WHERE account_id = ?').get(accId)?.m || 0;
    const key = `${d.version}|${maxSeq}|${new Date().toDateString()}`;
    const c = cache.get(accId);
    if (c && c.key === key) return c.ds;
    const stored = db.prepare('SELECT json FROM sales WHERE account_id = ? ORDER BY t').all(accId).map((r) => JSON.parse(r.json));
    const demo = data.demo ? generateSales(data.stores, data.products) : [];
    const sales = A.sortSales(demo.length ? [...demo, ...stored] : stored);
    const ds = { stores: data.stores || [], products: data.products || [], sales, expenses: data.expenses || [], company: data.settings?.company || '' };
    cache.set(accId, { key, ds });
    return ds;
  }

  // ---------- parametrlar ----------
  const startOfDay = (t) => { const x = new Date(t); x.setHours(0, 0, 0, 0); return x.getTime(); };
  const parseDay = (s, end) => {
    const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) fail(400, `Sana formati YYYY-MM-DD bo'lishi kerak: ${s}`);
    const t = new Date(+m[1], +m[2] - 1, +m[3]).getTime();
    return end ? t + DAY - 1 : t;
  };
  function scopeOf(ds, a = {}) {
    const n = now(), today = startOfDay(n);
    let from, to = n;
    if (a.from || a.to) { from = a.from ? parseDay(a.from) : today - 29 * DAY; to = a.to ? parseDay(a.to, true) : n; }
    else {
      const p = String(a.period || '30d');
      const d0 = new Date(n);
      if (p === 'today') from = today;
      else if (p === 'yesterday') { from = today - DAY; to = today - 1; }
      else if (/^\d+d$/.test(p)) from = today - (parseInt(p, 10) - 1) * DAY;
      else if (p === 'month') from = new Date(d0.getFullYear(), d0.getMonth(), 1).getTime();
      else if (p === 'lastMonth') { from = new Date(d0.getFullYear(), d0.getMonth() - 1, 1).getTime(); to = new Date(d0.getFullYear(), d0.getMonth(), 1).getTime() - 1; }
      else if (p === 'quarter') from = new Date(d0.getFullYear(), Math.floor(d0.getMonth() / 3) * 3, 1).getTime();
      else if (p === 'year') from = new Date(d0.getFullYear(), 0, 1).getTime();
      else fail(400, "period: today | yesterday | 7d | 30d | 90d | month | lastMonth | quarter | year");
    }
    if (from > to) fail(400, "from sanasi to dan keyin bo'lmasligi kerak");
    let storeId = 'all';
    if (a.store && a.store !== 'all') {
      const q = String(a.store).toLowerCase();
      const st = ds.stores.find((s) => s.id === a.store || s.name.toLowerCase() === q) || ds.stores.find((s) => s.name.toLowerCase().includes(q));
      if (!st) fail(400, `Filial topilmadi: ${a.store}. Mavjudlari: ${ds.stores.map((s) => s.name).join(', ')}`);
      storeId = st.id;
    }
    return { from, to, storeId };
  }
  const iso = (t) => { const d = new Date(t); const p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const r0 = (n) => Math.round(n);
  const r1 = (n) => Math.round(n * 10) / 10;
  const scopeInfo = (ds, sc) => ({ from: iso(sc.from), to: iso(sc.to), store: sc.storeId === 'all' ? 'Barcha filiallar' : ds.stores.find((s) => s.id === sc.storeId)?.name, currency: 'UZS' });
  const kpiOut = (k) => ({ revenue: r0(k.revenue), grossProfit: r0(k.grossProfit), marginPct: r1(k.margin), receipts: k.receipts, avgCheck: r0(k.avgCheck), units: r1(k.units), returns: r0(k.returns), returnRatePct: r1(k.returnRate), discount: r0(k.discount), expenses: r0(k.opex), netProfit: r0(k.netProfit) });

  // ---------- vositalar (MCP tools va REST v1 uchun bir xil) ----------
  const P = {
    period: { type: 'string', description: "Davr: today, yesterday, 7d, 30d, 90d, month, lastMonth, quarter, year (standart: 30d). from/to berilsa e'tiborsiz qoldiriladi." },
    from: { type: 'string', description: 'Boshlanish sanasi YYYY-MM-DD (ixtiyoriy)' },
    to: { type: 'string', description: 'Tugash sanasi YYYY-MM-DD (ixtiyoriy)' },
    store: { type: 'string', description: "Filial ID yoki nomi; berilmasa — barcha filiallar bo'yicha umumiy" },
  };
  const TOOLS = [
    { name: 'list_stores', description: "Do'kon egasining barcha filiallari (ID, nom, shahar, faolligi).", inputSchema: { type: 'object', properties: {} },
      run: (ds) => ({ company: ds.company, stores: ds.stores.map((s) => ({ id: s.id, name: s.name, city: s.city, active: s.active })) }) },
    { name: 'get_report', description: "To'liq hisobot: asosiy ko'rsatkichlar (oldingi teng davr bilan solishtirib), avtomatik xulosa va tavsiyalar, filiallar, kategoriyalar, prognoz va ma'lumot sifati.", inputSchema: { type: 'object', properties: { ...P } },
      run: (ds, a) => {
        const sc = scopeOf(ds, a); const r = A.fullReport(ds, sc);
        return { scope: scopeInfo(ds, sc), kpis: kpiOut(r.kpis.cur), previous: kpiOut(r.kpis.prev), changePct: Object.fromEntries(['revenue', 'grossProfit', 'receipts', 'avgCheck', 'netProfit'].map((k) => [k, r1(r.kpis.delta[k])])),
          insights: r.insights, stores: r.stores.map((s) => ({ name: s.name, revenue: r0(s.revenue), sharePct: r1(s.share), changePct: r1(s.delta), receipts: s.receipts, marginPct: r1(s.margin) })),
          categories: r.categories.slice(0, 10).map((c) => ({ category: c.category, revenue: r0(c.revenue), sharePct: r1(c.share) })),
          forecastNext14Days: r0(r.forecast.total), forecastErrorPct: r.forecast.mape, dataQualityScore: r.quality.score, dataQualityIssues: r.quality.issues.map((i) => `${i.title}: ${i.count}`) };
      } },
    { name: 'sales_summary', description: "Savdo ko'rsatkichlari, kun/filial/kategoriya bo'yicha guruhlash bilan.", inputSchema: { type: 'object', properties: { ...P, group_by: { type: 'string', enum: ['none', 'day', 'store', 'category'], description: 'Guruhlash (standart: none)' } } },
      run: (ds, a) => {
        const sc = scopeOf(ds, a); const c = A.compare(ds, sc); const g = a.group_by || 'none';
        const out = { scope: scopeInfo(ds, sc), totals: kpiOut(c.cur), changePct: { revenue: r1(c.delta.revenue), receipts: r1(c.delta.receipts), avgCheck: r1(c.delta.avgCheck) } };
        if (g === 'day') out.byDay = A.daily(ds, sc).map((d) => ({ date: d.key, revenue: r0(d.revenue), receipts: d.receipts, profit: r0(d.profit) }));
        if (g === 'store') out.byStore = A.byStore(ds, sc).map((s) => ({ store: s.name, revenue: r0(s.revenue), sharePct: r1(s.share), changePct: r1(s.delta), receipts: s.receipts, avgCheck: r0(s.avgCheck), marginPct: r1(s.margin), netProfit: r0(s.netProfit) }));
        if (g === 'category') out.byCategory = A.byCategory(ds, sc).map((x) => ({ category: x.category, revenue: r0(x.revenue), profit: r0(x.profit), sharePct: r1(x.share) }));
        return out;
      } },
    { name: 'top_products', description: "Eng ko'p sotilgan (yoki eng foydali) mahsulotlar.", inputSchema: { type: 'object', properties: { ...P, by: { type: 'string', enum: ['revenue', 'qty', 'profit'] }, limit: { type: 'number', description: '1–100, standart 10' } } },
      run: (ds, a) => { const sc = scopeOf(ds, a); const by = a.by || 'revenue'; const rows = A.abcXyz(ds, sc).sort((x, y) => y[by] - x[by]).slice(0, Math.min(100, Math.max(1, Number(a.limit) || 10)));
        return { scope: scopeInfo(ds, sc), by, products: rows.map((x) => ({ name: x.name, category: x.category, qty: r1(x.qty), revenue: r0(x.revenue), profit: r0(x.profit), sharePct: r1(x.share), abc: x.abc, xyz: x.xyz })) }; } },
    { name: 'abc_analysis', description: "ABC (tushumga hissa: A=80%, B=15%, C=5%) va XYZ (talab barqarorligi) tahlili.", inputSchema: { type: 'object', properties: { ...P, limit: { type: 'number' } } },
      run: (ds, a) => { const sc = scopeOf(ds, a); const rows = A.abcXyz(ds, sc); const mx = {}; rows.forEach((x) => (mx[x.abc + x.xyz] = (mx[x.abc + x.xyz] || 0) + 1));
        return { scope: scopeInfo(ds, sc), matrix: mx, products: rows.slice(0, Math.min(500, Number(a.limit) || 50)).map((x) => ({ name: x.name, abc: x.abc, xyz: x.xyz, revenue: r0(x.revenue), sharePct: r1(x.share), cumulativePct: r1(x.cum), demandCV: x.cv })) }; } },
    { name: 'forecast', description: "Keyingi kunlar tushum prognozi (hafta kuni mavsumiyligi + chiziqli trend), 80% oraliq va model xatosi bilan.", inputSchema: { type: 'object', properties: { store: P.store, days: { type: 'number', description: '1–60, standart 14' } } },
      run: (ds, a) => { const sc = scopeOf(ds, { store: a.store }); const f = A.forecast(ds, { storeId: sc.storeId, days: Math.min(60, Math.max(1, Number(a.days) || 14)) });
        return { store: scopeInfo(ds, sc).store, total: r0(f.total), weeklyTrendPct: f.weeklyTrend, modelErrorPct: f.mape, days: f.points.map((p) => ({ date: iso(p.day), value: p.value, low: p.lo, high: p.hi })), weekdaySeasonality: Object.fromEntries(A.WEEKDAYS_SHORT.map((w, i) => [w, f.seasonality[i]])) }; } },
    { name: 'stock_status', description: "Zaxira salomatligi: tugagan, 7 kundan kamga yetadigan, sotilmayotgan va ortiqcha zaxira (muzlagan kapital).", inputSchema: { type: 'object', properties: { store: P.store, status: { type: 'string', enum: ['problem', 'all', 'stockout', 'risk', 'dead', 'overstock'], description: 'standart: problem' } } },
      run: (ds, a) => { const sc = scopeOf(ds, { store: a.store }); const st = a.status || 'problem'; const rows = A.stockHealth(ds, sc.storeId).filter((x) => st === 'all' || (st === 'problem' ? x.status !== 'ok' : x.status === st));
        return { store: scopeInfo(ds, sc).store, frozenCapital: r0(rows.reduce((s, x) => s + x.frozen, 0)), items: rows.slice(0, 300).map((x) => ({ name: x.name, status: x.status, stock: x.stock, unit: x.unit, avgDailySales: x.avgDaily, daysOfCover: x.daysCover, frozenCapital: r0(x.frozen) })) }; } },
    { name: 'anomalies', description: "Odatdan tashqari holatlar: tushum keskin tushishi/oshishi, savdo bo'lmagan kunlar, mahsulot sotuvi tushishi, qaytarish va chegirmalar ko'payishi.", inputSchema: { type: 'object', properties: { ...P } },
      run: (ds, a) => { const sc = scopeOf(ds, a); return { scope: scopeInfo(ds, sc), anomalies: A.anomalies(ds, sc).map((x) => ({ severity: x.severity, kind: x.kind, title: x.title, text: x.text, date: x.day ? iso(x.day) : undefined, value: x.value !== undefined ? r1(x.value) : undefined, expected: x.expected !== undefined ? r1(x.expected) : undefined })) }; } },
    { name: 'compare_stores', description: "Filiallarni bir-biri bilan solishtirish (tushum, ulush, o'zgarish, chek, marja, qaytarish, sof foyda).", inputSchema: { type: 'object', properties: { period: P.period, from: P.from, to: P.to } },
      run: (ds, a) => { const sc = scopeOf(ds, a); return { scope: scopeInfo(ds, sc), stores: A.byStore(ds, sc).map((s) => ({ rank: s.rank, store: s.name, revenue: r0(s.revenue), sharePct: r1(s.share), changePct: r1(s.delta), receipts: s.receipts, avgCheck: r0(s.avgCheck), marginPct: r1(s.margin), returnRatePct: r1(s.returnRate), netProfit: r0(s.netProfit) })) }; } },
    { name: 'sales_by_time', description: "Hafta kuni va soat bo'yicha tushum taqsimoti, eng gavjum vaqt.", inputSchema: { type: 'object', properties: { ...P } },
      run: (ds, a) => { const sc = scopeOf(ds, a); const h = A.heatmap(ds, sc); return { scope: scopeInfo(ds, sc), busiest: { weekday: A.WEEKDAYS_SHORT[h.best.wd], hour: h.best.h }, byWeekday: Object.fromEntries(A.WEEKDAYS_SHORT.map((w, i) => [w, r0(h.byWeekday[i])])), byHour: Object.fromEntries(h.byHour.map((v, i) => [`${i}:00`, r0(v)]).filter(([, v]) => v)) }; } },
    { name: 'data_quality', description: "Hisobot to'g'riligini tekshirish: tannarxsiz mahsulotlar, noma'lum mahsulotlar, manfiy qoldiq, takror cheklar, savdo kelmagan kunlar va h.k.", inputSchema: { type: 'object', properties: { ...P } },
      run: (ds, a) => { const sc = scopeOf(ds, a); const q = A.dataQuality(ds, sc); return { scope: scopeInfo(ds, sc), score: q.score, issues: q.issues }; } },
    { name: 'profit_and_loss', description: "Foyda va zarar hisoboti (P&L): tushum, chegirma, qaytarish, sof tushum, tannarx, yalpi foyda, xarajatlar turi bo'yicha, sof foyda va marjalar — oylar yoki filiallar kesimida.", inputSchema: { type: 'object', properties: { ...P, by: { type: 'string', enum: ['month', 'store'], description: "Ustunlar: month (oylar, standart) yoki store (filiallar)" } } },
      run: (ds, a) => {
        const sc = scopeOf(ds, { period: a.period || 'quarter', from: a.from, to: a.to, store: a.store });
        const p = A.pnl(ds, sc, a.by === 'store' ? 'store' : 'month');
        return { scope: scopeInfo(ds, sc), by: p.by, columns: p.columns.map((c) => c.label), rows: p.rows.map((r) => ({ line: r.label, values: r.values.map((v) => (r.kind === 'pct' ? r1(v) : r0(v))), total: r.kind === 'pct' ? r1(r.total) : r0(r.total) })), estimatedCostSharePct: p.unknownCostShare,
          note: p.unknownCostShare > 0 ? `Savdoning ${p.unknownCostShare}% i bo'yicha tannarx noma'lum — sotuv narxining 75% i deb olingan` : undefined };
      } },
    { name: 'find_product', description: "Mahsulotni nom, shtrix-kod yoki ID bo'yicha topish: narx, tannarx, filiallar bo'yicha qoldiq va oxirgi 30 kun sotuvi.", inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
      run: (ds, a) => {
        const q = String(a.query || '').toLowerCase().trim();
        if (!q) fail(400, 'query kerak');
        const list = ds.products.filter((p) => p.id === a.query || p.barcode === a.query || p.name.toLowerCase().includes(q)).slice(0, 10);
        const since = now() - 30 * DAY;
        const sold = {};
        for (let i = ds.sales.length - 1; i >= 0 && ds.sales[i].t >= since; i--) for (const it of ds.sales[i].items) sold[it.p] = (sold[it.p] || 0) + it.q;
        return { products: list.map((p) => ({ id: p.id, name: p.name, barcode: p.barcode, category: p.category, unit: p.unit, price: p.sell, cost: p.buy, stock: Object.fromEntries(Object.entries(p.stock || {}).map(([s, v]) => [ds.stores.find((x) => x.id === s)?.name || s, v])), sold30d: r1(sold[p.id] || 0) })) };
      } },
  ];
  const toolMap = Object.fromEntries(TOOLS.map((t) => [t.name, t]));

  // ---------- tokenlar ----------
  const tokenAccount = (req) => {
    const tok = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim() || String(req.headers['x-api-key'] || '').trim();
    if (!tok.startsWith('hs_')) return null;
    const row = db.prepare('SELECT * FROM api_tokens WHERE token_hash = ?').get(sha(tok));
    if (!row) return null;
    db.prepare('UPDATE api_tokens SET last_used = ? WHERE id = ?').run(now(), row.id);
    const acc = getAccount(row.account_id);
    return acc && acc.type === 'biz' ? acc : null;
  };
  route('GET', '/api/tokens', (b, ctx) => ({ tokens: db.prepare('SELECT id, name, prefix, created_at, last_used FROM api_tokens WHERE account_id = ? ORDER BY created_at DESC').all(ctx.acc.id) }), true);
  route('POST', '/api/tokens', (b, ctx) => {
    if (ctx.acc.type !== 'biz') fail(403, "Faqat do'kon hisobi uchun");
    if (db.prepare('SELECT COUNT(*) n FROM api_tokens WHERE account_id = ?').get(ctx.acc.id).n >= 20) fail(400, "Ko'pi bilan 20 ta token");
    const token = 'hs_' + crypto.randomBytes(24).toString('base64url');
    const tid = id(8);
    db.prepare('INSERT INTO api_tokens (id, account_id, name, token_hash, prefix, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(tid, ctx.acc.id, String(b.name || 'API token').slice(0, 60), sha(token), token.slice(0, 10), now());
    return { token, id: tid };
  }, true);
  route('POST', '/api/tokens/delete', (b, ctx) => { db.prepare('DELETE FROM api_tokens WHERE id = ? AND account_id = ?').run(String(b.id), ctx.acc.id); return { ok: true }; }, true);

  // ---------- REST v1: GET /api/v1/<vosita>?parametrlar ----------
  route('GET', '/api/v1/tools', () => ({ tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) }));
  for (const t of TOOLS) {
    route('GET', `/api/v1/${t.name}`, (b, ctx) => {
      const acc = tokenAccount(ctx.req);
      if (!acc) fail(401, "API token kerak: Authorization: Bearer hs_... (Sozlamalar → API va MCP)");
      return t.run(dataset(acc.id), b);
    });
  }

  // ---------- MCP (Streamable HTTP, JSON-RPC 2.0) ----------
  const rpcErr = (rid, code, message) => ({ jsonrpc: '2.0', id: rid ?? null, error: { code, message } });
  async function handleRpc(msg, acc) {
    if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return rpcErr(msg?.id, -32600, 'Invalid Request');
    const isNote = msg.id === undefined || msg.id === null;
    const p = msg.params || {};
    try {
      switch (msg.method) {
        case 'initialize': {
          const v = PROTOCOLS.includes(p.protocolVersion) ? p.protocolVersion : PROTOCOLS[0];
          return { jsonrpc: '2.0', id: msg.id, result: {
            protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'hisobon', title: 'HISOBON — do\'kon tahlili', version: '1.0.0' },
            instructions: "HISOBON do'kon(lar)ining savdo hisobotlari va statistik tahlili. Summalar so'mda (UZS). Davr uchun period (7d, 30d, month...) yoki from/to (YYYY-MM-DD), filial uchun store parametridan foydalaning. Avval list_stores yoki get_report chaqiring.",
          } };
        }
        case 'notifications/initialized': case 'notifications/cancelled': return null;
        case 'ping': return { jsonrpc: '2.0', id: msg.id, result: {} };
        case 'tools/list': return { jsonrpc: '2.0', id: msg.id, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } };
        case 'tools/call': {
          const t = toolMap[p.name];
          if (!t) return rpcErr(msg.id, -32602, `Noma'lum vosita: ${p.name}`);
          try {
            const result = t.run(dataset(acc.id), p.arguments || {});
            return { jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }], structuredContent: result, isError: false } };
          } catch (e) {
            return { jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: `Xato: ${e.message}` }], isError: true } };
          }
        }
        default:
          if (isNote) return null;
          return rpcErr(msg.id, -32601, `Method not found: ${msg.method}`);
      }
    } catch (e) { return isNote ? null : rpcErr(msg.id, -32603, e.message); }
  }
  route('POST', '/mcp', async (b, ctx) => {
    const acc = tokenAccount(ctx.req);
    if (!acc) return { __raw: { status: 401, headers: { 'WWW-Authenticate': 'Bearer realm="hisobon"' }, body: rpcErr(null, -32001, "Avtorizatsiya kerak: Authorization: Bearer hs_... (HISOBON → Sozlamalar → API va MCP)") } };
    const batch = Array.isArray(b);
    const out = (await Promise.all((batch ? b : [b]).map((m) => handleRpc(m, acc)))).filter(Boolean);
    if (!out.length) return { __raw: { status: 202 } };
    const headers = (batch ? b : [b]).some((m) => m?.method === 'initialize') ? { 'Mcp-Session-Id': crypto.randomUUID() } : {};
    return { __raw: { status: 200, headers, body: batch ? out : out[0] } };
  });
  route('GET', '/mcp', () => ({ __raw: { status: 405, headers: { Allow: 'POST' }, body: { error: 'Bu server SSE oqimini qo\'llamaydi — POST /mcp ishlating' } } }));
  route('DELETE', '/mcp', () => ({ __raw: { status: 204 } }));

  return { TOOLS, dataset };
}
