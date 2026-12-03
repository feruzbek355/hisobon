// Savdolar — alohida server jadvalida (kassa, importlar, integratsiyalar).
// Bu provayder ularni bosqichma-bosqich yuklaydi, keshlaydi va oflayn kassa savdolarini navbat (outbox) orqali yuboradi.
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import { useStore } from './store';
import { BizData, Sale } from './types';

type SalesCtx = {
  /** serverdagi + hali yuborilmagan savdolar (vaqt bo'yicha tartiblangan) */
  sales: Sale[];
  /** yangi savdolarni qo'shish: darhol ko'rinadi, fonda serverga yuboriladi */
  addSales: (list: Sale[]) => void;
  pending: number;
  loading: boolean;
  lastSync: number | null;
  reload: () => Promise<void>;
};
const Ctx = createContext<SalesCtx>({ sales: [], addSales: () => {}, pending: 0, loading: false, lastSync: null, reload: async () => {} });
export const useSales = () => useContext(Ctx);

const kCache = (acc: string) => `hisobon:sales:${acc}`;
const kOutbox = (acc: string) => `hisobon:outbox:${acc}`;

export function SalesProvider({ children }: { children: React.ReactNode }) {
  const { account, data, setData } = useStore();
  const accId = account && data?.kind === 'biz' ? account.id : null;
  const [map, setMap] = useState<Map<string, Sale>>(new Map());
  const [pending, setPending] = useState(0);
  const [loading, setLoading] = useState(false);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const last = useRef(0);
  const outbox = useRef<Sale[]>([]);
  const flushing = useRef(false);
  const retry = useRef<any>(null);
  const accRef = useRef<string | null>(null);

  const merge = useCallback((list: Sale[]) => {
    if (!list.length) return;
    setMap((prev) => {
      const next = new Map(prev);
      for (const s of list) next.set(s.id, s);
      return next;
    });
  }, []);

  const saveCache = useCallback(async (acc: string, m: Map<string, Sale>) => {
    // brauzerda localStorage hajmi cheklangan — sig'masa kesh shunchaki yozilmaydi
    try { await AsyncStorage.setItem(kCache(acc), JSON.stringify({ last: last.current, sales: [...m.values()] })); } catch { /* kesh ixtiyoriy */ }
  }, []);

  const fetchNew = useCallback(async () => {
    const acc = accRef.current;
    if (!acc) return;
    try {
      let more = true, count = -1, reset = false;
      const got: Sale[] = [];
      while (more && accRef.current === acc) {
        const r = await api<{ sales: Sale[]; last: number; more: boolean; count: number }>(`/sales?after=${last.current}`);
        got.push(...r.sales);
        last.current = r.last;
        more = r.more;
        count = r.count;
      }
      if (accRef.current !== acc) return;
      // serverda savdolar o'chirilgan bo'lsa (masalan, demo qayta tiklangan) — kesh eskirgan: to'liq qayta yuklaymiz
      if (count >= 0 && mapSize.current - outbox.current.length > count + got.length) {
        reset = true;
        last.current = 0;
        const all: Sale[] = [];
        let m2 = true;
        while (m2 && accRef.current === acc) { const r = await api<{ sales: Sale[]; last: number; more: boolean }>(`/sales?after=${last.current}`); all.push(...r.sales); last.current = r.last; m2 = r.more; }
        const fresh = new Map<string, Sale>([...all, ...outbox.current].map((x) => [x.id, x]));
        setMap(fresh);
        saveCache(acc, fresh);
      }
      if (!reset && got.length) {
        setMap((prev) => {
          const next = new Map(prev);
          for (const s of got) next.set(s.id, s);
          saveCache(acc, next);
          return next;
        });
      }
      setLastSync(Date.now());
    } catch { /* oflayn — keyingi safar */ }
  }, [saveCache]);

  const flush = useCallback(async () => {
    const acc = accRef.current;
    if (!acc || flushing.current || !outbox.current.length) return;
    flushing.current = true;
    const batch = outbox.current.slice(0, 5000);
    try {
      await api('/sales', { body: { sales: batch } });
      const sent = new Set(batch.map((s) => s.id));
      outbox.current = outbox.current.filter((s) => !sent.has(s.id));
      await AsyncStorage.setItem(kOutbox(acc), JSON.stringify(outbox.current)).catch(() => {});
      setPending(outbox.current.length);
      flushing.current = false;
      if (outbox.current.length) flush();
      else fetchNew();
    } catch {
      flushing.current = false;
      clearTimeout(retry.current);
      retry.current = setTimeout(flush, 10000); // aloqa tiklanganda qayta yuboriladi
    }
  }, [fetchNew]);

  const addSales = useCallback((list: Sale[]) => {
    const acc = accRef.current;
    if (!acc || !list.length) return;
    merge(list);
    outbox.current = [...outbox.current, ...list];
    setPending(outbox.current.length);
    AsyncStorage.setItem(kOutbox(acc), JSON.stringify(outbox.current)).catch(() => {});
    flush();
  }, [merge, flush]);

  // hisob almashganda: keshdan ochish, navbatni tiklash, serverdan yangilarini olish
  useEffect(() => {
    accRef.current = accId;
    setMap(new Map());
    last.current = 0;
    outbox.current = [];
    setPending(0);
    if (!accId) return;
    let stop = false;
    (async () => {
      setLoading(true);
      try {
        const c = JSON.parse((await AsyncStorage.getItem(kCache(accId))) || 'null');
        if (c && !stop) { last.current = c.last || 0; setMap(new Map((c.sales as Sale[]).map((s) => [s.id, s]))); }
        const ob = JSON.parse((await AsyncStorage.getItem(kOutbox(accId))) || '[]') as Sale[];
        if (ob.length && !stop) { outbox.current = ob; setPending(ob.length); merge(ob); flush(); }
      } catch { /* kesh buzilgan — serverdan to'liq yuklanadi */ last.current = 0; }
      await fetchNew();
      if (!stop) setLoading(false);
    })();
    const iv = setInterval(fetchNew, 30000); // integratsiyalardan kelgan savdolar shu orqali ko'rinadi
    return () => { stop = true; clearInterval(iv); clearTimeout(retry.current); };
  }, [accId]);

  // eski hisoblar: hujjat ichidagi savdolar bir marta server jadvaliga ko'chiriladi
  const legacy = data?.kind === 'biz' ? (data as BizData).sales : undefined;
  useEffect(() => {
    if (!accId || !legacy?.length) return;
    addSales(legacy.map((s) => ({ ...s, src: s.src || 'pos' })));
    setData((x) => ({ ...(x as BizData), sales: [] }));
  }, [accId, legacy?.length]);

  const mapSize = useRef(0);
  mapSize.current = map.size;
  const sales = useMemo(() => [...map.values()].sort((a, b) => a.t - b.t), [map]);
  return <Ctx.Provider value={{ sales, addSales, pending, loading, lastSync, reload: fetchNew }}>{children}</Ctx.Provider>;
}
