// HISOBON statistik tahlil dvigateli ("AI tahlil" ning asosi).
// Ilova (ekranlar, PDF hisobot) va server (MCP, REST API) bir xil hisob-kitobdan foydalanadi — raqamlar hamma joyda bir xil.
// Til modeli ishlatilmaydi: prognoz, ABC/XYZ, anomaliya, zaxira salomatligi, ma'lumot sifati va matnli xulosalar qoidaga asoslangan.
import type { Expense, Product, Sale, Store } from '../src/types.ts';
import { DAY, dayKey, groupSum, mean, round, startOfDay, stdev, sumBy } from './core.ts';

export type Dataset = { stores: Store[]; products: Product[]; sales: Sale[]; expenses?: Expense[] };
export type Scope = { from: number; to: number; storeId?: string };

const ALL = (s?: string) => !s || s === 'all';
export const WEEKDAYS_SHORT = ['Yak', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];

/** Savdolar vaqt bo'yicha tartiblangan deb hisoblanadi (ikkilik qidiruv) */
export function salesIn(sales: Sale[], from: number, to: number, storeId?: string) {
  let lo = 0, hi = sales.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (sales[m].t < from) lo = m + 1; else hi = m; }
  const out: Sale[] = [];
  for (let i = lo; i < sales.length && sales[i].t <= to; i++) if (ALL(storeId) || sales[i].s === storeId) out.push(sales[i]);
  return out;
}
export const sortSales = (s: Sale[]) => (s.every((x, i) => !i || s[i - 1].t <= x.t) ? s : [...s].sort((a, b) => a.t - b.t));
const pmapOf = (ds: Dataset) => { const m: Record<string, Product> = {}; ds.products.forEach((p) => (m[p.id] = p)); return m; };
const stockOf = (p: Product, storeId?: string) => (ALL(storeId) ? sumBy(Object.values(p.stock), (x) => x) : p.stock[storeId!] || 0);
const prevScope = (sc: Scope): Scope => { const len = sc.to - sc.from + 1; return { from: sc.from - len, to: sc.from - 1, storeId: sc.storeId }; };
const pct = (cur: number, prev: number) => (prev ? ((cur - prev) / Math.abs(prev)) * 100 : cur ? 100 : 0);

// ---------- Asosiy ko'rsatkichlar ----------
export type Kpis = {
  revenue: number; cogs: number; grossProfit: number; margin: number; receipts: number; avgCheck: number; units: number;
  returns: number; returnCount: number; returnRate: number; discount: number; opex: number; netProfit: number; itemsPerReceipt: number; unknownCost: number;
};
export function kpis(ds: Dataset, sc: Scope, pm = pmapOf(ds)): Kpis {
  const ss = salesIn(ds.sales, sc.from, sc.to, sc.storeId);
  let revenue = 0, cogs = 0, units = 0, returns = 0, returnCount = 0, discount = 0, receipts = 0, lines = 0, unknownCost = 0;
  for (const s of ss) {
    revenue += s.total;
    discount += s.disc || 0;
    if (s.ret) { returns += -s.total; returnCount++; } else { receipts++; lines += s.items.length; }
    for (const i of s.items) {
      units += i.q;
      const p = pm[i.p];
      if (p && p.buy > 0) cogs += i.q * p.buy; else { cogs += i.q * i.pr * 0.75; unknownCost += i.q * i.pr; }
    }
  }
  const opex = sumBy((ds.expenses || []).filter((e) => e.t >= sc.from && e.t <= sc.to && (ALL(sc.storeId) || e.s === sc.storeId)), (e) => e.amount);
  const grossProfit = revenue - cogs;
  return {
    revenue, cogs, grossProfit, margin: revenue ? (grossProfit / revenue) * 100 : 0, receipts, avgCheck: receipts ? (revenue + returns) / receipts : 0, units,
    returns, returnCount, returnRate: revenue + returns ? (returns / (revenue + returns)) * 100 : 0, discount, opex, netProfit: grossProfit - opex,
    itemsPerReceipt: receipts ? lines / receipts : 0, unknownCost,
  };
}
export function compare(ds: Dataset, sc: Scope) {
  const pm = pmapOf(ds);
  const cur = kpis(ds, sc, pm), prev = kpis(ds, prevScope(sc), pm);
  const delta = Object.fromEntries(Object.keys(cur).map((k) => [k, pct((cur as any)[k], (prev as any)[k])])) as Record<keyof Kpis, number>;
  return { cur, prev, delta };
}

// ---------- Kunlik qator ----------
export function daily(ds: Dataset, sc: Scope, pm = pmapOf(ds)) {
  const days: { day: number; key: string; revenue: number; receipts: number; profit: number }[] = [];
  const idx: Record<string, number> = {};
  for (let d = startOfDay(sc.from); d <= sc.to; d += DAY) {
    const day = startOfDay(d + 3 * 3600000); // yozgi vaqtga chidamli
    if (days.length && days[days.length - 1].day === day) continue;
    idx[dayKey(day)] = days.length;
    days.push({ day, key: dayKey(day), revenue: 0, receipts: 0, profit: 0 });
  }
  for (const s of salesIn(ds.sales, sc.from, sc.to, sc.storeId)) {
    const r = days[idx[dayKey(s.t)]];
    if (!r) continue;
    r.revenue += s.total;
    if (!s.ret) r.receipts++;
    r.profit += s.total - sumBy(s.items, (i) => i.q * (pm[i.p]?.buy || i.pr * 0.75));
  }
  return days;
}

// ---------- Filiallar ----------
export function byStore(ds: Dataset, sc: Scope) {
  const pm = pmapOf(ds);
  const rows = ds.stores.filter((s) => s.active).map((st) => {
    const one = { ...sc, storeId: st.id };
    const cur = kpis(ds, one, pm), prev = kpis(ds, prevScope(one), pm);
    return { id: st.id, name: st.name, city: st.city, ...cur, delta: pct(cur.revenue, prev.revenue), share: 0, rank: 0 };
  });
  const total = sumBy(rows, (r) => r.revenue);
  rows.sort((a, b) => b.revenue - a.revenue).forEach((r, i) => { r.share = total ? (r.revenue / total) * 100 : 0; r.rank = i + 1; });
  return rows;
}

export function byCategory(ds: Dataset, sc: Scope) {
  const pm = pmapOf(ds);
  const items = salesIn(ds.sales, sc.from, sc.to, sc.storeId).flatMap((s) => s.items);
  const rev = groupSum(items, (i) => pm[i.p]?.category || 'Boshqa', (i) => i.q * i.pr);
  const prof = groupSum(items, (i) => pm[i.p]?.category || 'Boshqa', (i) => i.q * (i.pr - (pm[i.p]?.buy || i.pr * 0.75)));
  const total = sumBy(Object.values(rev), (x) => x);
  return Object.entries(rev).map(([category, revenue]) => ({ category, revenue, profit: prof[category] || 0, share: total ? (revenue / total) * 100 : 0 })).sort((a, b) => b.revenue - a.revenue);
}

// ---------- ABC / XYZ ----------
export type AbcRow = { id: string; name: string; category: string; qty: number; revenue: number; profit: number; share: number; cum: number; abc: 'A' | 'B' | 'C'; cv: number; xyz: 'X' | 'Y' | 'Z' };
export function abcXyz(ds: Dataset, sc: Scope): AbcRow[] {
  const pm = pmapOf(ds);
  const weeks = Math.max(1, Math.ceil((sc.to - sc.from + 1) / (7 * DAY)));
  const m: Record<string, { qty: number; revenue: number; profit: number; wk: number[] }> = {};
  for (const s of salesIn(ds.sales, sc.from, sc.to, sc.storeId)) {
    const w = Math.min(weeks - 1, Math.floor((s.t - sc.from) / (7 * DAY)));
    for (const i of s.items) {
      const r = (m[i.p] ||= { qty: 0, revenue: 0, profit: 0, wk: Array(weeks).fill(0) });
      r.qty += i.q; r.revenue += i.q * i.pr; r.profit += i.q * (i.pr - (pm[i.p]?.buy || i.pr * 0.75)); r.wk[w] += i.q;
    }
  }
  const total = sumBy(Object.values(m), (r) => Math.max(0, r.revenue));
  let cum = 0;
  return Object.entries(m).filter(([, r]) => r.revenue > 0).sort((a, b) => b[1].revenue - a[1].revenue).map(([id, r]) => {
    const share = total ? (r.revenue / total) * 100 : 0;
    cum += share;
    const mu = mean(r.wk), cv = mu ? stdev(r.wk) / mu : 9;
    return {
      id, name: pm[id]?.name || id, category: pm[id]?.category || 'Boshqa', qty: r.qty, revenue: r.revenue, profit: r.profit, share, cum,
      abc: cum - share < 80 ? 'A' : cum - share < 95 ? 'B' : 'C', cv: round(cv, 2), xyz: cv < 0.5 ? 'X' : cv < 1 ? 'Y' : 'Z',
    } as AbcRow;
  });
}

// ---------- Hafta kuni × soat ----------
export function heatmap(ds: Dataset, sc: Scope) {
  const rev = Array.from({ length: 7 }, () => Array(24).fill(0));
  const cnt = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const s of salesIn(ds.sales, sc.from, sc.to, sc.storeId)) {
    if (s.ret) continue;
    const d = new Date(s.t);
    rev[d.getDay()][d.getHours()] += s.total;
    cnt[d.getDay()][d.getHours()]++;
  }
  let best = { wd: 0, h: 0, v: -1 };
  rev.forEach((row, wd) => row.forEach((v, h) => { if (v > best.v) best = { wd, h, v }; }));
  const byHour = Array.from({ length: 24 }, (_, h) => sumBy(rev, (r) => r[h]));
  const byWeekday = rev.map((r) => sumBy(r, (x) => x));
  return { rev, cnt, best, byHour, byWeekday };
}

// ---------- Prognoz (hafta kuni mavsumiyligi + chiziqli trend) ----------
export function forecast(ds: Dataset, opts: { storeId?: string; days?: number; history?: number; now?: number } = {}) {
  const now = opts.now ?? Date.now();
  const H = opts.history ?? 56, F = opts.days ?? 14;
  const end = startOfDay(now) - 1; // bugun hali tugamagan — tarixga kiritilmaydi
  const hist = daily(ds, { from: startOfDay(end) - (H - 1) * DAY, to: end, storeId: opts.storeId });
  const fit = (series: typeof hist) => {
    const vals = series.map((d) => d.revenue);
    const avg = mean(vals) || 1;
    const idx = Array(7).fill(1).map((_, w) => { const v = series.filter((d) => new Date(d.day).getDay() === w).map((d) => d.revenue); return v.length ? mean(v) / avg : 1; });
    const des = series.map((d) => d.revenue / (idx[new Date(d.day).getDay()] || 1));
    const n = des.length, xs = des.map((_, i) => i), mx = mean(xs), my = mean(des);
    let num = 0, den = 0;
    for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (des[i] - my); den += (xs[i] - mx) ** 2; }
    const b = den ? num / den : 0, a = my - b * mx;
    const resid = des.map((y, i) => y - (a + b * i));
    return { idx, a, b, n, sd: stdev(resid) };
  };
  const m = fit(hist);
  const last = hist.length ? hist[hist.length - 1].day : startOfDay(now);
  const points = Array.from({ length: F }, (_, k) => {
    const day = startOfDay(last + (k + 1) * DAY + 3 * 3600000);
    const s = m.idx[new Date(day).getDay()] || 1;
    const base = Math.max(0, m.a + m.b * (m.n + k));
    return { day, value: Math.round(base * s), lo: Math.round(Math.max(0, (base - 1.28 * m.sd) * s)), hi: Math.round((base + 1.28 * m.sd) * s) };
  });
  // aniqlik: oxirgi 7 kunni yashirib, qolgan tarix bo'yicha bashorat qilib solishtiramiz (MAPE)
  let mape: number | null = null;
  if (hist.length >= 28) {
    const train = hist.slice(0, -7), test = hist.slice(-7), mt = fit(train);
    const errs = test.map((d, k) => { const p = Math.max(0, mt.a + mt.b * (mt.n + k)) * (mt.idx[new Date(d.day).getDay()] || 1); return d.revenue ? Math.abs(d.revenue - p) / d.revenue : 0; });
    mape = round(mean(errs) * 100, 1);
  }
  const weeklyTrend = m.b * 7 / Math.max(1, mean(hist.map((d) => d.revenue))) * 100; // haftalik o'sish, %
  return { history: hist, points, total: sumBy(points, (p) => p.value), mape, weeklyTrend: round(weeklyTrend, 1), seasonality: m.idx.map((x) => round(x, 2)) };
}

// ---------- Zaxira salomatligi ----------
export type StockRow = { id: string; name: string; unit: string; stock: number; avgDaily: number; daysCover: number | null; status: 'stockout' | 'risk' | 'ok' | 'overstock' | 'dead'; frozen: number; lastSale: number | null };
export function stockHealth(ds: Dataset, storeId?: string, now = Date.now()): StockRow[] {
  const from = now - 30 * DAY;
  const qty: Record<string, number> = {}, last: Record<string, number> = {};
  for (const s of ds.sales) {
    if (!ALL(storeId) && s.s !== storeId) continue;
    for (const i of s.items) {
      if (s.t >= from && s.t <= now) qty[i.p] = (qty[i.p] || 0) + i.q;
      if (i.q > 0 && (!last[i.p] || s.t > last[i.p])) last[i.p] = s.t;
    }
  }
  return ds.products.map((p) => {
    const stock = stockOf(p, storeId);
    const avgDaily = (qty[p.id] || 0) / 30;
    const daysCover = avgDaily > 0 ? stock / avgDaily : null;
    const status: StockRow['status'] = stock <= 0 ? 'stockout' : avgDaily <= 0 ? 'dead' : daysCover! < 7 ? 'risk' : daysCover! > 90 ? 'overstock' : 'ok';
    return { id: p.id, name: p.name, unit: p.unit, stock, avgDaily: round(avgDaily, 2), daysCover: daysCover === null ? null : round(daysCover, 1), status, frozen: status === 'dead' || status === 'overstock' ? Math.max(0, stock) * (p.buy || 0) : 0, lastSale: last[p.id] || null };
  });
}

// ---------- Anomaliyalar ----------
export type Anomaly = { kind: 'revenue_drop' | 'revenue_spike' | 'product_drop' | 'returns' | 'discount' | 'no_sales'; severity: 'warn' | 'risk' | 'info'; storeId?: string; day?: number; productId?: string; title: string; text: string; value?: number; expected?: number };
export function anomalies(ds: Dataset, sc: Scope, now = Date.now()): Anomaly[] {
  const out: Anomaly[] = [];
  const stores = ALL(sc.storeId) ? ds.stores.filter((s) => s.active) : ds.stores.filter((s) => s.id === sc.storeId);
  const lookFrom = Math.max(sc.from, startOfDay(now) - 13 * DAY);
  for (const st of stores) {
    const hist = daily(ds, { from: lookFrom - 28 * DAY, to: Math.min(sc.to, startOfDay(now) - 1), storeId: st.id });
    for (let i = 28; i < hist.length; i++) {
      const d = hist[i];
      if (d.day < lookFrom) continue;
      const same = [hist[i - 7], hist[i - 14], hist[i - 21], hist[i - 28]].map((x) => x.revenue).sort((a, b) => a - b);
      const exp = (same[1] + same[2]) / 2; // o'sha hafta kunlarining medianasi
      if (exp < 1) continue;
      const dev = (d.revenue - exp) / exp;
      if (d.revenue === 0 && exp > 0) out.push({ kind: 'no_sales', severity: 'risk', storeId: st.id, day: d.day, title: `${st.name}: savdo yo'q`, text: `${dayKey(d.day)} kuni birorta savdo qayd etilmagan (odatda ~${som(exp)}). Kassa yoki integratsiya ishlamagan bo'lishi mumkin.`, value: 0, expected: exp });
      else if (dev <= -0.4) out.push({ kind: 'revenue_drop', severity: dev <= -0.6 ? 'risk' : 'warn', storeId: st.id, day: d.day, title: `${st.name}: tushum keskin kamaydi`, text: `${dayKey(d.day)} kuni tushum odatdagidan ${Math.round(-dev * 100)}% past bo'ldi.`, value: d.revenue, expected: exp });
      else if (dev >= 0.6) out.push({ kind: 'revenue_spike', severity: 'info', storeId: st.id, day: d.day, title: `${st.name}: tushum odatdan baland`, text: `${dayKey(d.day)} kuni tushum odatdagidan ${Math.round(dev * 100)}% yuqori bo'ldi — sababini aniqlab, takrorlash mumkin.`, value: d.revenue, expected: exp });
    }
  }
  // mahsulot bo'yicha: oxirgi 14 kun sotuv tezligi oldingi 28 kunga nisbatan keskin tushgan, ammo zaxira bor
  const pm = pmapOf(ds);
  const t0 = startOfDay(now);
  const rate = (from: number, to: number) => { const m: Record<string, number> = {}; salesIn(ds.sales, from, to, sc.storeId).forEach((s) => s.items.forEach((i) => (m[i.p] = (m[i.p] || 0) + i.q))); return m; };
  const recent = rate(t0 - 14 * DAY, t0 - 1), before = rate(t0 - 42 * DAY, t0 - 14 * DAY - 1);
  Object.entries(before).forEach(([id, q]) => {
    const r0 = q / 28, r1 = (recent[id] || 0) / 14, p = pm[id];
    if (!p || r0 < 1 || stockOf(p, sc.storeId) <= 0) return;
    if (r1 < r0 * 0.4) out.push({ kind: 'product_drop', severity: 'warn', productId: id, title: `"${p.name}" sotuvi tushdi`, text: `Kunlik sotuv ${round(r0, 1)} dan ${round(r1, 1)} ${p.unit}ga kamaydi, zaxira esa bor. Narx, joylashuv yoki raqobatni tekshiring.`, value: r1, expected: r0 });
  });
  const k = compare(ds, sc);
  if (k.cur.returnRate > 3 && k.cur.returnRate > k.prev.returnRate * 1.5) out.push({ kind: 'returns', severity: 'warn', title: 'Qaytarishlar ko\'paydi', text: `Qaytarish ulushi ${round(k.cur.returnRate, 1)}% (oldingi davrda ${round(k.prev.returnRate, 1)}%). Kassirlar va mahsulot sifatini tekshiring.`, value: k.cur.returnRate, expected: k.prev.returnRate });
  if (k.cur.revenue && k.cur.discount / k.cur.revenue > 0.05 && k.cur.discount > k.prev.discount * 1.5) out.push({ kind: 'discount', severity: 'warn', title: 'Chegirmalar ko\'paydi', text: `Chegirmalar tushumning ${round((k.cur.discount / k.cur.revenue) * 100, 1)}% ini tashkil qildi — chegirma siyosatini nazorat qiling.`, value: k.cur.discount, expected: k.prev.discount });
  const rank = { risk: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || (b.day || 0) - (a.day || 0)).slice(0, 40);
}

// ---------- Ma'lumot sifati (hisobot to'g'riligi uchun) ----------
export type DQIssue = { code: string; severity: 'risk' | 'warn' | 'info'; title: string; count: number; examples: string[]; fix: string };
export function dataQuality(ds: Dataset, sc: Scope, now = Date.now()): { score: number; issues: DQIssue[] } {
  const pm = pmapOf(ds);
  const ss = salesIn(ds.sales, sc.from, sc.to, sc.storeId);
  const issues: DQIssue[] = [];
  const push = (i: DQIssue) => { if (i.count) issues.push(i); };
  const noCost = ds.products.filter((p) => !(p.buy > 0));
  push({ code: 'no_cost', severity: 'warn', title: "Tannarxi kiritilmagan mahsulotlar", count: noCost.length, examples: noCost.slice(0, 5).map((p) => p.name), fix: "Mahsulotlar bo'limida xarid narxini kiriting — aks holda foyda taxminiy hisoblanadi." });
  const loss = ds.products.filter((p) => p.buy > 0 && p.sell > 0 && p.buy > p.sell);
  push({ code: 'negative_margin', severity: 'warn', title: 'Xarid narxi sotuv narxidan yuqori', count: loss.length, examples: loss.slice(0, 5).map((p) => p.name), fix: "Narxlarni tekshiring: bu mahsulotlar zararga sotilmoqda yoki narx noto'g'ri kiritilgan." });
  const unknown = new Set<string>();
  ss.forEach((s) => s.items.forEach((i) => { if (!pm[i.p]) unknown.add(i.p); }));
  push({ code: 'unknown_products', severity: 'risk', title: "Katalogda yo'q mahsulotlar bo'yicha savdo", count: unknown.size, examples: [...unknown].slice(0, 5), fix: "Integratsiyada mahsulot kodlari moslashtirilmagan. Integratsiyalar bo'limida mahsulotlarni import qiling yoki mos kodlarni bog'lang." });
  const neg = ds.products.filter((p) => Object.values(p.stock).some((v) => v < 0));
  push({ code: 'negative_stock', severity: 'warn', title: 'Manfiy qoldiq', count: neg.length, examples: neg.slice(0, 5).map((p) => p.name), fix: "Ombor kirimlari to'liq kiritilmagan. Inventarizatsiya o'tkazing." });
  const zeroPrice = ss.filter((s) => s.items.some((i) => i.pr <= 0));
  push({ code: 'zero_price', severity: 'info', title: "Narxi 0 bo'lgan savdo qatorlari", count: zeroPrice.length, examples: zeroPrice.slice(0, 3).map((s) => `#${s.no}`), fix: "Kassada narxsiz mahsulot sotilmoqda — narxlarni to'ldiring." });
  const future = ss.filter((s) => s.t > now + 3600000);
  push({ code: 'future', severity: 'risk', title: 'Kelajak sanasidagi savdolar', count: future.length, examples: future.slice(0, 3).map((s) => `#${s.no} ${dayKey(s.t)}`), fix: "Kassa yoki integratsiya qurilmasining soati noto'g'ri — sana/vaqtni to'g'rilang." });
  const dupKey: Record<string, number> = {};
  ss.forEach((s) => { if (s.no) { const k = `${s.s}|${dayKey(s.t)}|${s.no}`; dupKey[k] = (dupKey[k] || 0) + 1; } });
  const dups = Object.entries(dupKey).filter(([, n]) => n > 1);
  push({ code: 'duplicate_receipts', severity: 'warn', title: 'Takrorlangan chek raqamlari', count: dups.length, examples: dups.slice(0, 3).map(([k]) => k.split('|').slice(1).join(' #')), fix: 'Bir chek ikki marta import qilingan bo\'lishi mumkin — integratsiya sozlamasida takrorlanishni tekshiring.' });
  // savdo bo'lmagan kunlar (faol filialda, davr ichida)
  const stores = ALL(sc.storeId) ? ds.stores.filter((s) => s.active) : ds.stores.filter((s) => s.id === sc.storeId);
  const gaps: string[] = [];
  const end = Math.min(sc.to, startOfDay(now) - 1);
  for (const st of stores) {
    const days = new Set(ss.filter((s) => s.s === st.id).map((s) => dayKey(s.t)));
    if (!days.size) continue;
    const first = Math.min(...ss.filter((s) => s.s === st.id).map((s) => s.t));
    for (let d = startOfDay(Math.max(sc.from, first)); d <= end; d += DAY) { const k = dayKey(d + 3 * 3600000); if (!days.has(k)) gaps.push(`${st.name}: ${k}`); }
  }
  push({ code: 'gaps', severity: 'warn', title: "Savdo qayd etilmagan kunlar", count: gaps.length, examples: gaps.slice(0, 5), fix: "Bu kunlarda do'kon yopiq bo'lmagan bo'lsa, ma'lumot kelmay qolgan: integratsiya jurnalini tekshiring yoki ma'lumotni qayta import qiling." });
  const w = { risk: 15, warn: 6, info: 2 };
  const score = Math.max(0, 100 - sumBy(issues, (i) => w[i.severity] * Math.min(3, Math.ceil(Math.log10(i.count + 1) * 2))));
  return { score, issues };
}

// ---------- Matnli xulosalar ("AI tahlilchi") ----------
export type Insight = { severity: 'good' | 'info' | 'warn' | 'risk'; title: string; text: string; action?: string };
const fmtN = (n: number) => { const s = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '); return n < 0 ? '-' + s : s; };
const som = (n: number) => `${fmtN(n)} so'm`;
export function insights(ds: Dataset, sc: Scope, now = Date.now()): Insight[] {
  const out: Insight[] = [];
  const { cur, prev, delta } = compare(ds, sc);
  if (!cur.receipts) return [{ severity: 'info', title: "Ma'lumot yetarli emas", text: "Tanlangan davrda savdo yo'q. Kassa orqali savdo qiling yoki integratsiya ulang." }];
  out.push({ severity: delta.revenue >= 0 ? 'good' : delta.revenue < -10 ? 'risk' : 'warn', title: `Tushum ${delta.revenue >= 0 ? "o'sdi" : 'kamaydi'}: ${delta.revenue >= 0 ? '+' : ''}${round(delta.revenue, 1)}%`, text: `Davr tushumi ${som(cur.revenue)} (oldingi davr: ${som(prev.revenue)}). Cheklar soni ${delta.receipts >= 0 ? '+' : ''}${round(delta.receipts, 1)}%, o'rtacha chek ${delta.avgCheck >= 0 ? '+' : ''}${round(delta.avgCheck, 1)}%.`,
    action: delta.revenue < 0 ? (delta.receipts < delta.avgCheck ? "Xaridorlar oqimi kamaygan — reklama va aksiyalar bilan tashrifni oshiring." : "O'rtacha chek kamaygan — kassada qo'shimcha mahsulot taklif qiling (kross-savdo).") : undefined });
  if (cur.margin < 15) out.push({ severity: 'warn', title: `Yalpi marja past: ${round(cur.margin, 1)}%`, text: `Har 100 so'm savdodan ${round(cur.margin, 1)} so'm yalpi foyda qolmoqda.`, action: "Kam marjali mahsulotlar narxini qayta ko'rib chiqing yoki yetkazib beruvchi bilan chegirma kelishing." });
  else out.push({ severity: 'good', title: `Yalpi marja: ${round(cur.margin, 1)}%`, text: `Yalpi foyda ${som(cur.grossProfit)}${cur.opex ? `, xarajatlardan keyin sof foyda ${som(cur.netProfit)}` : ''}.` });
  const stores = byStore(ds, sc);
  if (ALL(sc.storeId) && stores.length > 1) {
    const best = stores[0], worst = stores[stores.length - 1];
    out.push({ severity: 'info', title: `Eng yaxshi filial: ${best.name}`, text: `${best.name} umumiy tushumning ${round(best.share, 1)}% ini berdi (${som(best.revenue)}, ${best.delta >= 0 ? '+' : ''}${round(best.delta, 1)}%). Eng past: ${worst.name} — ${round(worst.share, 1)}%.`,
      action: worst.delta < -5 ? `${worst.name} filialida tushum ${round(-worst.delta, 1)}% kamaygan — assortiment, xodimlar va ish vaqtini tekshiring.` : undefined });
  }
  const abc = abcXyz(ds, sc);
  const A = abc.filter((r) => r.abc === 'A');
  if (abc.length) out.push({ severity: 'info', title: `${A.length} ta mahsulot tushumning 80% ini beradi`, text: `A guruhi: ${A.slice(0, 4).map((r) => r.name).join(', ')}${A.length > 4 ? '…' : ''}. Bu mahsulotlar hech qachon tugab qolmasligi kerak.` });
  const sh = stockHealth(ds, sc.storeId, now);
  const aIds = new Set(A.map((r) => r.id));
  const risky = sh.filter((r) => (r.status === 'risk' || r.status === 'stockout') && aIds.has(r.id));
  if (risky.length) out.push({ severity: 'risk', title: `${risky.length} ta asosiy (A) mahsulot tugash arafasida`, text: risky.slice(0, 4).map((r) => `${r.name} — ${r.status === 'stockout' ? 'tugagan' : `${r.daysCover} kunga yetadi`}`).join('; '), action: "Agentlarga buyurtma yuboring yoki xarid qiling — bu mahsulotlarsiz tushum yo'qoladi." });
  const frozen = sumBy(sh, (r) => r.frozen);
  if (frozen > 0) out.push({ severity: 'warn', title: `Muzlagan kapital: ${som(frozen)}`, text: `${sh.filter((r) => r.status === 'dead').length} ta mahsulot 30 kundan beri sotilmagan, ${sh.filter((r) => r.status === 'overstock').length} tasi 90 kundan ortiq zaxirada.`, action: "Sotilmayotgan mahsulotlarga chegirma qiling yoki yetkazib beruvchiga qaytaring." });
  const hm = heatmap(ds, sc);
  if (hm.best.v > 0) out.push({ severity: 'info', title: `Eng gavjum vaqt: ${WEEKDAYS_SHORT[hm.best.wd]}, ${hm.best.h}:00–${hm.best.h + 1}:00`, text: "Bu vaqtda kassada yetarli xodim bo'lishi va tovar javonlarda to'liq turishi kerak." });
  const fc = forecast(ds, { storeId: sc.storeId, now });
  if (fc.history.length >= 14) out.push({ severity: fc.weeklyTrend >= 0 ? 'good' : 'warn', title: `Keyingi 14 kun prognozi: ${som(fc.total)}`, text: `Trend: haftasiga ${fc.weeklyTrend >= 0 ? '+' : ''}${fc.weeklyTrend}%.${fc.mape !== null ? ` Model aniqligi (oxirgi 7 kun bo'yicha xato): ±${fc.mape}%.` : ''}` });
  if (cur.unknownCost > cur.revenue * 0.05) out.push({ severity: 'warn', title: 'Foyda taxminiy hisoblangan', text: `Savdoning ${round((cur.unknownCost / cur.revenue) * 100, 1)}% i tannarxi noma'lum mahsulotlarga to'g'ri keladi.`, action: "Mahsulotlarning xarid narxini kiriting — hisobot aniq bo'ladi." });
  const order = { risk: 0, warn: 1, good: 2, info: 3 };
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}

// ---------- Foyda va zarar hisoboti (P&L) ----------
export type PnlRow = { key: string; label: string; values: number[]; total: number; kind: 'money' | 'pct'; level: 0 | 1 | 2 };
export type Pnl = { by: 'month' | 'store'; columns: { key: string; label: string }[]; rows: PnlRow[]; unknownCostShare: number };
/**
 * Tushum (chegirmagacha) − chegirma − qaytarish = sof tushum; − tannarx = yalpi foyda; − xarajatlar (turi bo'yicha) = sof foyda.
 * Ustunlar: oylar yoki filiallar. Tannarx — mahsulotning xarid narxi (noma'lum bo'lsa sotuv narxining 75% i, ulushi alohida ko'rsatiladi).
 */
export function pnl(ds: Dataset, sc: Scope, by: 'month' | 'store' = 'month'): Pnl {
  const pm = pmapOf(ds);
  const cols: { key: string; label: string; from: number; to: number; storeId?: string }[] = [];
  if (by === 'store') {
    for (const st of ds.stores.filter((s) => ALL(sc.storeId) || s.id === sc.storeId)) cols.push({ key: st.id, label: st.name, from: sc.from, to: sc.to, storeId: st.id });
  } else {
    let d = new Date(sc.from); d = new Date(d.getFullYear(), d.getMonth(), 1);
    while (d.getTime() <= sc.to) {
      const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      cols.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, from: Math.max(sc.from, d.getTime()), to: Math.min(sc.to, next.getTime() - 1), storeId: sc.storeId });
      d = next;
    }
  }
  const expCats = [...new Set((ds.expenses || []).filter((e) => e.t >= sc.from && e.t <= sc.to && (ALL(sc.storeId) || e.s === sc.storeId)).map((e) => e.category))].sort();
  let unknown = 0, revAll = 0;
  const calc = cols.map((c) => {
    let gross = 0, disc = 0, ret = 0, cogs = 0;
    for (const s of salesIn(ds.sales, c.from, c.to, c.storeId)) {
      if (s.ret) ret += -s.total; else { gross += s.total + (s.disc || 0); disc += s.disc || 0; }
      for (const i of s.items) { const p = pm[i.p]; if (p && p.buy > 0) cogs += i.q * p.buy; else { cogs += i.q * i.pr * 0.75; unknown += Math.abs(i.q * i.pr); } }
    }
    const net = gross - disc - ret;
    revAll += Math.abs(net);
    const ex: Record<string, number> = {};
    for (const e of ds.expenses || []) if (e.t >= c.from && e.t <= c.to && (ALL(c.storeId) || e.s === c.storeId)) ex[e.category] = (ex[e.category] || 0) + e.amount;
    const opex = sumBy(Object.values(ex), (x) => x);
    return { gross, disc, ret, net, cogs, gp: net - cogs, ex, opex, np: net - cogs - opex };
  });
  const row = (key: string, label: string, f: (x: typeof calc[number]) => number, level: 0 | 1 | 2 = 1, kind: 'money' | 'pct' = 'money'): PnlRow => {
    const values = calc.map(f);
    return { key, label, values, total: kind === 'money' ? sumBy(values, (x) => x) : 0, kind, level };
  };
  const T = (f: (x: typeof calc[number]) => number) => sumBy(calc, f);
  const pctRow = (key: string, label: string, num: (x: typeof calc[number]) => number): PnlRow => {
    const r = row(key, label, (x) => (x.net ? (num(x) / x.net) * 100 : 0), 2, 'pct');
    r.total = T((x) => x.net) ? (T(num) / T((x) => x.net)) * 100 : 0;
    return r;
  };
  const rows: PnlRow[] = [
    row('gross', "Tushum (chegirmagacha)", (x) => x.gross, 1),
    row('discount', 'Chegirmalar', (x) => -x.disc, 2),
    row('returns', 'Qaytarishlar', (x) => -x.ret, 2),
    row('net', 'Sof tushum', (x) => x.net, 0),
    row('cogs', 'Sotilgan tovar tannarxi', (x) => -x.cogs, 1),
    row('gp', 'Yalpi foyda', (x) => x.gp, 0),
    pctRow('gm', 'Yalpi marja, %', (x) => x.gp),
    ...expCats.map((c) => row(`exp:${c}`, c, (x) => -(x.ex[c] || 0), 2)),
    row('opex', 'Operatsion xarajatlar jami', (x) => -x.opex, 1),
    row('np', 'Sof foyda (zarar)', (x) => x.np, 0),
    pctRow('nm', 'Sof foyda marjasi, %', (x) => x.np),
  ];
  return { by, columns: cols.map(({ key, label }) => ({ key, label })), rows, unknownCostShare: revAll ? round((unknown / revAll) * 100, 1) : 0 };
}

/** To'liq hisobot — UI, PDF va MCP uchun yagona tuzilma */
export function fullReport(ds: Dataset, sc: Scope, now = Date.now()) {
  const sorted = { ...ds, sales: sortSales(ds.sales) };
  return {
    scope: sc,
    generatedAt: now,
    kpis: compare(sorted, sc),
    stores: byStore(sorted, sc),
    categories: byCategory(sorted, sc),
    abc: abcXyz(sorted, sc),
    heatmap: heatmap(sorted, sc),
    forecast: forecast(sorted, { storeId: sc.storeId, now }),
    stock: stockHealth(sorted, sc.storeId, now),
    anomalies: anomalies(sorted, sc, now),
    quality: dataQuality(sorted, sc, now),
    insights: insights(sorted, sc, now),
  };
}
export type FullReport = ReturnType<typeof fullReport>;
