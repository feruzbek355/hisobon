import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Account, AccountType, AppData, BizData, BizVariant, PersonalData, Sale } from './types';
import { demoBiz, demoPersonal, demoSmallBiz, emptyBiz, emptyPersonal, generateSales } from './seed';
import { api, ApiError, errMsg, loadApiBase, setToken } from './api';
import { useSales } from './sales';

const K_TOKEN = 'hisobon:token';
const K_CACHE = 'hisobon:cache';

export const DEMO_BIZ = { phone: '+998901234567', password: 'demo1234' };
export const DEMO_AGENT = { phone: '+998901112244', password: 'demo1234' };
export const DEMO_PERSONAL = { phone: '+998907654321', password: 'demo1234' };
export const DEMO_SMALL = { phone: '+998901112233', password: 'demo1234' };

export const normPhone = (p: string) => {
  const d = p.replace(/\D/g, '');
  if (d.length === 9) return `+998${d}`;
  if (d.length === 12 && d.startsWith('998')) return `+${d}`;
  return p.trim();
};

export type SyncState = 'saved' | 'saving' | 'offline';
export type SessionPayload = { token: string; account: Account; data: AppData | null; version?: number };
export type RegisterInput = { name: string; phone: string; email?: string; password: string; type: AccountType; variant?: BizVariant; verifyToken: string; ref?: string };

type Ctx = {
  ready: boolean;
  account: Account | null;
  data: AppData | null;
  sync: SyncState;
  login: (login: string, password: string) => Promise<string | null>;
  openSession: (p: SessionPayload) => Promise<void>;
  register: (input: RegisterInput, opts: { demo: boolean; storeName?: string }) => Promise<string | null>;
  logout: () => void;
  setData: (fn: (d: AppData) => AppData) => void;
  /** Serverdan kelgan yangi ma'lumotni qabul qilish (to'lov, promokod va h.k.) */
  applyServerData: (d: AppData) => void;
  setAccount: (a: Account) => void;
  updateAccount: (patch: { name?: string; email?: string }) => Promise<string | null>;
  changePassword: (oldPw: string, newPw: string) => Promise<string | null>;
  resetData: (demo: boolean) => void;
  deleteAccount: () => Promise<string | null>;
};

const StoreCtx = createContext<Ctx>(null as any);
export const useStore = () => useContext(StoreCtx);

/** Hisob turi bo'yicha boshlang'ich ma'lumot */
export function initialData(acc: { name: string; phone: string; type: AccountType; variant?: BizVariant }, demo: boolean, storeName = ''): AppData {
  if (acc.type === 'agent') return { kind: 'agent', demo, settings: { theme: 'dark', supplier: storeName || (demo ? 'Mega Distribyutor' : ''), region: demo ? 'Surxondaryo viloyati' : '', notif: { newOrder: true, telegram: true } } };
  if (acc.type === 'personal') return demo ? demoPersonal() : emptyPersonal();
  if (acc.variant === 'small') {
    if (demo) {
      const d = demoSmallBiz();
      return storeName ? { ...d, stores: d.stores.map((s) => ({ ...s, name: storeName })), settings: { ...d.settings, company: storeName } } : d;
    }
    const e = emptyBiz(storeName, acc.name, acc.phone);
    return { ...e, variant: 'small', settings: { ...e.settings, theme: 'light' } };
  }
  const d = demo ? demoBiz() : emptyBiz(storeName, acc.name, acc.phone);
  return { ...d, variant: 'corp' };
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [account, setAccountState] = useState<Account | null>(null);
  const [data, setDataState] = useState<AppData | null>(null);
  const [sync, setSync] = useState<SyncState>('saved');
  const pending = useRef<AppData | null>(null);
  const timer = useRef<any>(null);
  const accRef = useRef<Account | null>(null);

  const cache = (acc: Account, d: AppData | null) => AsyncStorage.setItem(K_CACHE, JSON.stringify({ account: acc, data: d })).catch(() => {});

  const push = useCallback(async () => {
    const d = pending.current;
    if (!d || !accRef.current) return;
    setSync('saving');
    try {
      await api('/data', { method: 'PUT', body: { data: d } });
      if (pending.current === d) { pending.current = null; setSync('saved'); }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return;
      setSync('offline');
      clearTimeout(timer.current);
      timer.current = setTimeout(push, 5000); // aloqa tiklanganda qayta urinish
    }
  }, []);

  const schedule = useCallback((d: AppData) => {
    pending.current = d;
    setSync('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(push, 600);
  }, [push]);

  const openSession = useCallback(async (p: SessionPayload) => {
    setToken(p.token);
    await AsyncStorage.setItem(K_TOKEN, p.token);
    accRef.current = p.account;
    let d = p.data;
    if (!d) {
      // serverda ma'lumot yo'q (yangi demo hisob) — yaratib, serverga yuboramiz
      d = initialData(p.account, p.account.id.startsWith('demo-'));
      schedule(d);
    } else setSync('saved');
    setAccountState(p.account);
    setDataState(d);
    cache(p.account, d);
  }, [schedule]);

  // ilova ochilganda sessiyani tiklash
  useEffect(() => {
    (async () => {
      try {
        await loadApiBase(); // foydalanuvchi kiritgan server manzili
        const tok = await AsyncStorage.getItem(K_TOKEN);
        if (tok) {
          setToken(tok);
          try {
            const me = await api<{ account: Account; data: AppData | null }>('/me');
            await openSession({ token: tok, account: me.account, data: me.data });
          } catch (e) {
            if (e instanceof ApiError && e.status === 401) {
              await AsyncStorage.multiRemove([K_TOKEN, K_CACHE]);
              setToken(null);
            } else {
              // oflayn: keshdan ochamiz, aloqa tiklanganda sinxronlanadi
              const c = JSON.parse((await AsyncStorage.getItem(K_CACHE)) || 'null');
              if (c?.account && c?.data) {
                accRef.current = c.account;
                setAccountState(c.account);
                setDataState(c.data);
                setSync('offline');
              }
            }
          }
        }
      } catch (e) {
        console.warn('Yuklashda xato', e);
      }
      setReady(true);
    })();
  }, []);

  const login: Ctx['login'] = async (loginId, password) => {
    try {
      const r = await api<SessionPayload>('/auth/login', { body: { login: loginId, password } });
      await openSession(r);
      return null;
    } catch (e) { return errMsg(e); }
  };

  const register: Ctx['register'] = async (input, opts) => {
    try {
      const d = initialData({ name: input.name, phone: input.phone, type: input.type, variant: input.variant }, opts.demo, opts.storeName);
      const r = await api<SessionPayload>('/auth/register', { body: { ...input, data: d } });
      await openSession(r);
      return null;
    } catch (e) { return errMsg(e); }
  };

  const logout = () => {
    api('/auth/logout', { method: 'POST', body: {} }).catch(() => {});
    clearTimeout(timer.current);
    if (pending.current) push();
    setToken(null);
    accRef.current = null;
    AsyncStorage.multiRemove([K_TOKEN, K_CACHE]);
    setAccountState(null);
    setDataState(null);
  };

  const setData = useCallback((fn: (d: AppData) => AppData) => {
    setDataState((prev) => {
      if (!prev || !accRef.current) return prev;
      const next = fn(prev);
      schedule(next);
      cache(accRef.current, next);
      return next;
    });
  }, [schedule]);

  const applyServerData = useCallback((d: AppData) => {
    pending.current = null;
    setDataState(d);
    setSync('saved');
    if (accRef.current) cache(accRef.current, d);
  }, []);

  const setAccount = (a: Account) => { accRef.current = a; setAccountState(a); };

  const updateAccount: Ctx['updateAccount'] = async (patch) => {
    try {
      const r = await api<{ account: Account }>('/me', { method: 'PATCH', body: patch });
      setAccount(r.account);
      return null;
    } catch (e) { return errMsg(e); }
  };

  const changePassword: Ctx['changePassword'] = async (oldPw, newPw) => {
    try { await api('/me/password', { body: { old: oldPw, new: newPw } }); return null; } catch (e) { return errMsg(e); }
  };

  const resetData = (demo: boolean) => {
    const acc = accRef.current;
    if (!acc) return;
    setData((cur) => initialData({ ...acc, variant: cur.kind === 'biz' ? cur.variant || 'corp' : undefined }, demo));
  };

  const deleteAccount = async () => {
    try {
      await api('/me', { method: 'DELETE', body: {} });
      pending.current = null;
      logout();
      return null;
    } catch (e) { return errMsg(e); }
  };

  return (
    <StoreCtx.Provider value={{ ready, account, data, sync, login, openSession, register, logout, setData, applyServerData, setAccount, updateAccount, changePassword, resetData, deleteAccount }}>
      {children}
    </StoreCtx.Provider>
  );
}

/** Biznes ma'lumotlari + savdolar (server jadvali + demo generator) birlashtirilgan */
export function useBiz() {
  const { data, setData } = useStore();
  const { sales: stored, addSales } = useSales();
  const d = data as BizData;
  const demoSales = useMemo(() => (d?.demo ? generateSales(d.stores, d.products) : []), [d?.demo, d?.stores, d?.products.length]);
  const sales: Sale[] = useMemo(
    () => (demoSales.length ? [...demoSales, ...stored].sort((a, b) => a.t - b.t) : stored),
    [demoSales, stored],
  );
  const set = useCallback((fn: (d: BizData) => BizData) => setData((x) => fn(x as BizData)), [setData]);
  return { d, sales, set, addSales };
}

export function usePersonal() {
  const { data, setData } = useStore();
  const set = useCallback((fn: (d: PersonalData) => PersonalData) => setData((x) => fn(x as PersonalData)), [setData]);
  return { d: data as PersonalData, set };
}

export type { AccountType };
