// Demo savdolar generatori — ilova va server bir xil natija olishi uchun umumiy (deterministik).
import type { PayType, Product, Sale, Store } from '../src/types.ts';
import { DAY, mulberry32, startOfDay } from './core.ts';

const now0 = () => Date.now();

const PAY_W: [PayType, number][] = [['naqd', 0.56], ['karta', 0.28], ['qr', 0.12], ['hisobdan', 0.04]];
const HOUR_W = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 17, 18, 18, 18, 19, 19, 20, 20, 21];

/** Demo savdolar: har kun uchun deterministik (har yuklanganda bir xil) */
export function generateSales(stores: Store[], products: Product[], now = now0(), days = 190): Sale[] {
  const out: Sale[] = [];
  const pool: Product[] = [];
  products.forEach((p) => {
    for (let i = 0; i < (p.w || 1); i++) pool.push(p);
  });
  if (!pool.length) return out;
  const today = startOfDay(now);
  const base = [56, 38, 32];
  let no = 1000;
  for (let d = days; d >= 0; d--) {
    const day = today - d * DAY;
    const dayNum = Math.floor(day / DAY);
    stores.forEach((st, si) => {
      if (!st.active && si > 0) return;
      const r = mulberry32(dayNum * 7919 + si * 104729);
      const wd = new Date(day).getDay();
      const growth = 1 + (days - d) * 0.0018;
      const wk = wd === 0 || wd === 6 ? 1.18 : 1;
      const count = Math.round((base[si % 3] || 18) * growth * wk * (0.82 + r() * 0.36));
      for (let i = 0; i < count; i++) {
        const hour = HOUR_W[Math.floor(r() * HOUR_W.length)];
        const t = day + hour * 3600000 + Math.floor(r() * 3600000);
        if (t > now) continue;
        const n = 1 + Math.floor(r() * 3);
        const items = [];
        let total = 0;
        for (let k = 0; k < n; k++) {
          const p = pool[Math.floor(r() * pool.length)];
          const q = 1 + Math.floor(r() * 3);
          items.push({ p: p.id, q, pr: p.sell });
          total += q * p.sell;
        }
        let x = r();
        let pay: PayType = 'naqd';
        for (const [k, w] of PAY_W) {
          if (x < w) { pay = k; break; }
          x -= w;
        }
        out.push({ id: `d${dayNum}_${si}_${i}`, s: st.id, t, items, total, pay, no: no++ });
      }
    });
  }
  return out.sort((a, b) => a.t - b.t);
}

