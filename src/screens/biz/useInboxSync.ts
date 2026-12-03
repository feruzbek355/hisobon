// Integratsiyalardan (1C, SQL, webhook, CSV) kelgan mahsulot va qoldiq o'zgarishlarini do'kon ma'lumotlariga qo'llash.
// Server do'kon hujjatini o'zi o'zgartirmaydi — o'zgarishlar navbatda turadi, ularni faqat ilova yozadi (to'qnashuv bo'lmaydi).
import { useEffect, useRef } from 'react';
import { api } from '../../api';
import { useBiz } from '../../store';
import { BizData, Product } from '../../types';

type InboxItem = { seq: number; kind: 'product' | 'stock'; id?: string; p?: string; s?: string; qty?: number; name?: string; barcode?: string; category?: string; unit?: string; sell?: number; buy?: number };

export function applyInbox(x: BizData, items: InboxItem[]): BizData {
  const products = [...x.products];
  const idx = new Map(products.map((p, i) => [p.id, i]));
  for (const it of items) {
    if (it.kind === 'product' && it.id) {
      const i = idx.get(it.id);
      const patch: Partial<Product> = {};
      for (const k of ['name', 'barcode', 'category', 'unit', 'sell', 'buy'] as const) if (it[k] !== undefined && it[k] !== null) (patch as any)[k] = it[k];
      if (i !== undefined) products[i] = { ...products[i], ...patch };
      else {
        idx.set(it.id, products.length);
        products.push({ id: it.id, name: it.name || it.id, category: it.category || 'Boshqa', unit: it.unit || 'dona', sell: it.sell || 0, buy: it.buy || 0, icon: '📦', barcode: it.barcode || '', expiry: null, zone: 'A1', min: 5, stock: {} });
      }
    } else if (it.kind === 'stock' && it.p && it.s && typeof it.qty === 'number') {
      const i = idx.get(it.p);
      if (i !== undefined) products[i] = { ...products[i], stock: { ...products[i].stock, [it.s]: it.qty } };
    }
  }
  return { ...x, products };
}

export function useInboxSync() {
  const { set } = useBiz();
  const busy = useRef(false);
  const toAck = useRef(0);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        // oldingi safar qo'llangan yozuvlar endi serverdagi hujjatga saqlangan — navbatdan o'chiriladi
        if (toAck.current) { await api('/inbox/ack', { body: { upto: toAck.current } }); toAck.current = 0; }
        const r = await api<{ items: InboxItem[]; last: number }>('/inbox?after=0');
        if (!stop && r.items.length) {
          set((x) => applyInbox(x, r.items));
          toAck.current = r.last;
        }
      } catch { /* oflayn */ }
      busy.current = false;
    };
    tick();
    const iv = setInterval(tick, 30000);
    return () => { stop = true; clearInterval(iv); };
  }, []);
}
