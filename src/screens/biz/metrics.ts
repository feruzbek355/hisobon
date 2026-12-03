import { useMemo } from 'react';
import { BizData, Expense, Product, Purchase, Sale } from '../../types';
import { Bucket, DAY, groupSum, lastMonths, startOfDay, sumBy } from '../../utils';
import { useBiz } from '../../store';
import { useNav } from '../../nav';

export const PAY_LABEL: Record<string, string> = { naqd: 'Naqd', karta: 'Karta', qr: "QR to'lov", hisobdan: 'Hisobdan (qarz)', bank: 'Bank' };
export const PAY_ICON: Record<string, string> = { naqd: 'cash', karta: 'credit-card-outline', qr: 'qrcode', hisobdan: 'wallet-outline', bank: 'bank-outline' };
export const PAY_COLOR: Record<string, string> = { naqd: '#22C55E', karta: '#3B82F6', qr: '#14B8A6', hisobdan: '#F59E0B', bank: '#8B5CF6' };
export const EXP_COLOR: Record<string, string> = {
  'Mahsulot xaridi': '#8B5CF6', Ijara: '#EF4444', Kommunal: '#06B6D4', 'Ish haqi': '#EC4899', 'Yetkazib berish': '#F59E0B', 'Sarf-xarajatlar': '#A855F7', Soliq: '#14B8A6', Boshqa: '#6366F1',
};
export const EXP_ICON: Record<string, string> = {
  Ijara: 'home-city-outline', Kommunal: 'flash-outline', 'Ish haqi': 'account-cash-outline', 'Yetkazib berish': 'truck-outline', 'Sarf-xarajatlar': 'package-variant', Soliq: 'bank-outline', Boshqa: 'tools',
};
export const CAT_COLOR: Record<string, string> = {
  Ichimliklar: '#3B82F6', 'Oziq-ovqat': '#F59E0B', 'Sut mahsulotlari': '#06B6D4', 'Non mahsulotlari': '#F97316', 'Meva-sabzavot': '#22C55E', Shirinliklar: '#EC4899', 'Maishiy tovarlar': '#8B5CF6',
};

export type Summary = { revenue: number; cogs: number; opex: number; expense: number; profit: number; margin: number; count: number; avgCheck: number; units: number };

export function stockOf(p: Product, storeId: string) {
  if (storeId === 'all') return sumBy(Object.values(p.stock), (x) => x);
  return p.stock[storeId] || 0;
}

export type StockStatus = 'ok' | 'low' | 'out' | 'expired';
export function statusOf(p: Product, storeId: string, now = Date.now()): StockStatus {
  const q = stockOf(p, storeId);
  if (q <= 0) return 'out';
  if (p.expiry !== null && p.expiry < startOfDay(now)) return 'expired';
  const min = storeId === 'all' ? p.min * Math.max(1, Object.keys(p.stock).length) : p.min;
  if (q < min * 0.6) return 'low';
  return 'ok';
}
export const STATUS_META: Record<StockStatus, { label: string; color: string; icon: string }> = {
  ok: { label: 'Yaxshi', color: '#22C55E', icon: 'check-circle' },
  low: { label: 'Kam qoldi', color: '#F59E0B', icon: 'alert' },
  out: { label: 'Tugagan', color: '#EF4444', icon: 'close' },
  expired: { label: "Muddati o'tgan", color: '#A855F7', icon: 'calendar-remove' },
};

export function makeCtx(d: BizData, sales: Sale[], storeId: string) {
  const pmap: Record<string, Product> = {};
  d.products.forEach((p) => (pmap[p.id] = p));
  const sSales = storeId === 'all' ? sales : sales.filter((s) => s.s === storeId);
  const sExp = storeId === 'all' ? d.expenses : d.expenses.filter((e) => e.s === storeId);
  const sPur = storeId === 'all' ? d.purchases : d.purchases.filter((e) => e.s === storeId);
  const salesIn = (from: number, to: number) => {
    // savdolar vaqt bo'yicha tartiblangan — ikkilik qidiruv
    let lo = 0, hi = sSales.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sSales[m].t < from) lo = m + 1; else hi = m; }
    const out: Sale[] = [];
    for (let i = lo; i < sSales.length; i++) {
      if (sSales[i].t > to) break;
      out.push(sSales[i]);
    }
    return out;
  };
  const expIn = (from: number, to: number): Expense[] => sExp.filter((e) => e.t >= from && e.t <= to);
  const purIn = (from: number, to: number): Purchase[] => sPur.filter((e) => e.t >= from && e.t <= to);
  const cogsOf = (ss: Sale[]) => sumBy(ss, (s) => sumBy(s.items, (i) => i.q * (pmap[i.p]?.buy ?? i.pr * 0.75)));
  const summary = (from: number, to: number): Summary => {
    const ss = salesIn(from, to);
    const revenue = sumBy(ss, (s) => s.total);
    const cogs = cogsOf(ss);
    const opex = sumBy(expIn(from, to), (e) => e.amount);
    const expense = cogs + opex;
    const profit = revenue - expense;
    return { revenue, cogs, opex, expense, profit, margin: revenue ? (profit / revenue) * 100 : 0, count: ss.filter((s) => !s.ret).length, avgCheck: ss.length ? revenue / Math.max(1, ss.filter((s) => !s.ret).length) : 0, units: sumBy(ss, (s) => sumBy(s.items, (i) => i.q)) };
  };
  const series = (bs: Bucket[]) => bs.map((b) => summary(b.from, b.to));
  const months = (n: number) => {
    const bs = lastMonths(n);
    return { labels: bs.map((b) => b.label), data: series(bs), buckets: bs };
  };
  const topProducts = (from: number, to: number, by: 'qty' | 'sum' | 'profit' = 'sum') => {
    const m: Record<string, { p: Product; qty: number; sum: number; profit: number }> = {};
    salesIn(from, to).forEach((s) => s.items.forEach((i) => {
      const p = pmap[i.p];
      if (!p) return;
      const r = (m[i.p] ||= { p, qty: 0, sum: 0, profit: 0 });
      r.qty += i.q;
      r.sum += i.q * i.pr;
      r.profit += i.q * (i.pr - p.buy);
    }));
    return Object.values(m).sort((a, b) => b[by] - a[by]);
  };
  const expenseBreakdown = (from: number, to: number, withCogs = true) => {
    const g = groupSum(expIn(from, to), (e) => e.category, (e) => e.amount);
    const arr = Object.entries(g).map(([label, value]) => ({ label, value, color: EXP_COLOR[label] || '#94A3B8' }));
    if (withCogs) arr.unshift({ label: 'Mahsulot xaridi', value: cogsOf(salesIn(from, to)), color: EXP_COLOR['Mahsulot xaridi'] });
    return arr.sort((a, b) => b.value - a.value);
  };
  return { pmap, sSales, salesIn, expIn, purIn, summary, series, months, topProducts, expenseBreakdown, cogsOf };
}

export type BizCtx = ReturnType<typeof makeCtx>;

/** Joriy do'kon/davr uchun barcha hisob-kitoblar */
export function useMetrics() {
  const { d, sales, set } = useBiz();
  const nav = useNav();
  const ctx = useMemo(() => makeCtx(d, sales, nav.storeId), [d, sales, nav.storeId]);
  const p = nav.period;
  const prevLen = p.to - p.from + 1;
  const cur = useMemo(() => ctx.summary(p.from, p.to), [ctx, p.from, p.to]);
  const prev = useMemo(() => ctx.summary(p.from - prevLen, p.from - 1), [ctx, p.from, prevLen]);
  return { d, sales, set, ctx, nav, period: p, cur, prev, prevFrom: p.from - prevLen };
}

export const storeName = (d: BizData, id: string) => d.stores.find((s) => s.id === id)?.name || '—';
export const todayRange = () => { const f = startOfDay(Date.now()); return { from: f, to: f + DAY - 1 }; };
