import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

/** Backend manzili: EXPO_PUBLIC_API_URL > brauzer xosti > Expo dev-server xosti */
function resolveBase() {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env.replace(/\/$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.protocol}//${window.location.hostname}:4000`;
  const host = (Constants.expoConfig?.hostUri || '').split(':')[0];
  if (host) return `http://${host}:4000`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';
}
/** Standart manzil (yig'ish vaqtidagi). Foydalanuvchi ilovada boshqa server manzilini kiritishi mumkin. */
export const DEFAULT_API_BASE = resolveBase();
let base = DEFAULT_API_BASE;
const K_API = 'hisobon:api';
export const getApiBase = () => base;
/** Saqlangan server manzilini yuklash (ilova ishga tushganda bir marta) */
export async function loadApiBase() {
  try { const v = await AsyncStorage.getItem(K_API); if (v) base = v; } catch { /* standart manzil qoladi */ }
  return base;
}
/** "192.168.1.5", "192.168.1.5:4000" yoki "http://..." ko'rinishidagi manzilni to'liq URL'ga keltirish */
export function normalizeApiBase(input: string) {
  let v = input.trim().replace(/\/+$/, '').replace(/\/api$/, '');
  if (!v) return DEFAULT_API_BASE;
  if (!/^https?:\/\//i.test(v)) v = `http://${v}`;
  if (!/:\d+$/.test(v.replace(/^https?:\/\//i, '')) && v.startsWith('http://')) v = `${v}:4000`;
  return v;
}
export async function setApiBase(input: string) {
  base = normalizeApiBase(input);
  if (base === DEFAULT_API_BASE) await AsyncStorage.removeItem(K_API); else await AsyncStorage.setItem(K_API, base);
  return base;
}
/** Server javob beradimi (sozlamada "Tekshirish" tugmasi uchun) */
export async function pingApi(url: string) {
  const ctrl = new AbortController();
  const tm = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(`${normalizeApiBase(url)}/api/health`, { signal: ctrl.signal });
    const j = await r.json();
    return !!j?.ok;
  } catch { return false; } finally { clearTimeout(tm); }
}

let token: string | null = null;
export const setToken = (t: string | null) => { token = t; };
export const getToken = () => token;

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${base}/api${path}`, {
      method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, `Server bilan aloqa yo'q (${base}). Backend ishga tushirilganini va server manzilini tekshiring`);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, json.error || `Xato (${res.status})`);
  return json as T;
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
