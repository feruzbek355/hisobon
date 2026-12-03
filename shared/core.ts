// Ilova (Metro) va server (Node 24, TypeScript to'g'ridan-to'g'ri) uchun umumiy sof funksiyalar.
// Bu yerda React Native yoki Node'ga xos import bo'lmasligi kerak.

export const DAY = 86400000;
export const HOUR = 3600000;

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
export const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function sumBy<T>(arr: readonly T[], f: (x: T) => number) {
  let s = 0;
  for (const x of arr) s += f(x);
  return s;
}

export function groupSum<T>(arr: readonly T[], key: (x: T) => string, val: (x: T) => number) {
  const m: Record<string, number> = {};
  for (const x of arr) {
    const k = key(x);
    m[k] = (m[k] || 0) + val(x);
  }
  return m;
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

export const mean = (a: readonly number[]) => (a.length ? sumBy(a, (x) => x) / a.length : 0);
export const stdev = (a: readonly number[]) => {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(sumBy(a, (x) => (x - m) ** 2) / (a.length - 1));
};
export const round = (n: number, d = 0) => Math.round(n * 10 ** d) / 10 ** d;
