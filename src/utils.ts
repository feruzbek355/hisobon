import { Platform, Share } from 'react-native';

export const DAY = 86400000;

export const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
export const MONTHS_SHORT = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyun', 'Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
export const WEEKDAYS = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];

let NUM_SEP = ' ';
/** Raqam formati: 'space' — 1 000 000, 'comma' — 1,000,000, 'dot' — 1.000.000 */
export const setNumberFormat = (f?: string) => { NUM_SEP = f === 'comma' ? ',' : f === 'dot' ? '.' : ' '; };
export const fmt = (n: number) => {
  const s = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NUM_SEP);
  return (n < 0 ? '-' : '') + s;
};
export const som = (n: number) => `${fmt(n)} so'm`;
export const signed = (n: number) => (n > 0 ? '+' : '') + fmt(n);

export const short = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e9) return `${(n / 1e9).toFixed(2)} mlrd`;
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e8 ? 0 : 1).replace('.0', '')} mln`;
  if (a >= 1e3) return `${Math.round(n / 1e3)} ming`;
  return String(Math.round(n));
};

export const pctChange = (cur: number, prev: number) => (prev ? ((cur - prev) / Math.abs(prev)) * 100 : cur ? 100 : 0);
export const pctStr = (v: number, digits = 1) => `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`;
export const share = (part: number, total: number) => (total ? (part / total) * 100 : 0);

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const startOfDay = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const startOfMonth = (t: number, offset = 0) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth() + offset, 1).getTime();
};
export const monthKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export const monthLabel = (t: number) => {
  const d = new Date(t);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

const p2 = (n: number) => String(n).padStart(2, '0');
export const fmtDate = (t: number) => {
  const d = new Date(t);
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`;
};
export const fmtISO = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};
export const fmtTime = (t: number) => {
  const d = new Date(t);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
export const fmtDM = (t: number) => {
  const d = new Date(t);
  return `${d.getDate()}-${MONTHS_SHORT[d.getMonth()].toLowerCase()}`;
};
export const fmtDayMonth = (t: number) => {
  const d = new Date(t);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
};
/** "2026-12-05" yoki "05.12.2026" -> timestamp */
export const parseDate = (s: string): number | null => {
  if (!s) return null;
  let m = s.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], 12).getTime();
  m = s.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], 12).getTime();
  return null;
};
export const daysBetween = (a: number, b: number) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);

// ---------- Davrlar ----------
export type PeriodKey = 'today' | '7d' | '30d' | 'month' | 'lastMonth' | 'quarter' | 'year';
export type Period = { key: PeriodKey; label: string; from: number; to: number };

export const PERIOD_KEYS: PeriodKey[] = ['today', '7d', '30d', 'month', 'lastMonth', 'quarter', 'year'];

export function getPeriod(key: PeriodKey, now = Date.now()): Period {
  const today = startOfDay(now);
  const end = today + DAY - 1;
  const d = new Date(now);
  switch (key) {
    case 'today':
      return { key, label: `Bugun (${fmtDayMonth(now)})`, from: today, to: end };
    case '7d':
      return { key, label: 'Oxirgi 7 kun', from: today - 6 * DAY, to: end };
    case '30d':
      return { key, label: 'Oxirgi 30 kun', from: today - 29 * DAY, to: end };
    case 'month':
      return { key, label: `Bu oy (${monthLabel(now)})`, from: startOfMonth(now), to: end };
    case 'lastMonth': {
      const from = startOfMonth(now, -1);
      return { key, label: `O'tgan oy (${monthLabel(from)})`, from, to: startOfMonth(now) - 1 };
    }
    case 'quarter':
      return { key, label: 'Oxirgi 3 oy', from: startOfMonth(now, -2), to: end };
    case 'year':
      return { key, label: `Bu yil (${d.getFullYear()})`, from: new Date(d.getFullYear(), 0, 1).getTime(), to: end };
  }
}

export function prevPeriod(p: Period): { from: number; to: number } {
  if (p.key === 'month' || p.key === 'lastMonth') {
    const from = startOfMonth(p.from, -1);
    const len = p.to - p.from;
    return { from, to: Math.min(from + len, startOfMonth(p.from) - 1) };
  }
  const len = p.to - p.from + 1;
  return { from: p.from - len, to: p.from - 1 };
}

export type Bucket = { label: string; from: number; to: number };

/** Davrni kunlik yoki oylik bo'laklarga ajratish */
export function buckets(from: number, to: number): Bucket[] {
  const days = Math.ceil((to - from + 1) / DAY);
  const out: Bucket[] = [];
  if (days <= 1) {
    for (let h = 8; h <= 22; h += 2) out.push({ label: `${p2(h)}:00`, from: from + h * 3600000, to: from + (h + 2) * 3600000 - 1 });
    return out;
  }
  if (days <= 45) {
    for (let t = startOfDay(from); t <= to; t += DAY) out.push({ label: fmtDM(t), from: t, to: t + DAY - 1 });
    return out;
  }
  for (let t = startOfMonth(from); t <= to; t = startOfMonth(t, 1)) {
    out.push({ label: MONTHS_SHORT[new Date(t).getMonth()], from: t, to: startOfMonth(t, 1) - 1 });
  }
  return out;
}

/** Oxirgi n oy bo'laklari */
export function lastMonths(n: number, now = Date.now()): Bucket[] {
  const out: Bucket[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const from = startOfMonth(now, -i);
    out.push({ label: MONTHS_SHORT[new Date(from).getMonth()], from, to: startOfMonth(now, -i + 1) - 1 });
  }
  return out;
}

export function sumBy<T>(arr: T[], f: (x: T) => number) {
  let s = 0;
  for (const x of arr) s += f(x);
  return s;
}

export function groupSum<T>(arr: T[], key: (x: T) => string, val: (x: T) => number) {
  const m: Record<string, number> = {};
  for (const x of arr) {
    const k = key(x);
    m[k] = (m[k] || 0) + val(x);
  }
  return m;
}

/** Oddiy chiziqli regressiya asosida prognoz */
export function forecast(values: number[], ahead: number) {
  const n = values.length;
  if (n < 2) return Array(ahead).fill(values[0] || 0);
  const xs = values.map((_, i) => i);
  const mx = sumBy(xs, (x) => x) / n;
  const my = sumBy(values, (y) => y) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (values[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  const b = den ? num / den : 0;
  const a = my - b * mx;
  return Array.from({ length: ahead }, (_, k) => Math.max(0, a + b * (n + k)));
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Eksport ----------
function download(name: string, content: string, mime: string) {
  const blob = new Blob(['﻿' + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportCSV(name: string, headers: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers, ...rows].map((r) => r.map(esc).join(';')).join('\n');
  if (Platform.OS === 'web') {
    download(`${name}.csv`, csv, 'text/csv;charset=utf-8');
  } else {
    await Share.share({ title: name, message: csv });
  }
}

export async function exportJSON(name: string, data: unknown) {
  const text = JSON.stringify(data, null, 2);
  if (Platform.OS === 'web') download(`${name}.json`, text, 'application/json');
  else await Share.share({ title: name, message: text });
}

export function printPage() {
  if (Platform.OS === 'web') window.print();
}

export async function copyText(text: string) {
  if (Platform.OS === 'web' && navigator.clipboard) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  await Share.share({ message: text });
  return true;
}
