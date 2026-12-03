// Agentlar: kam qolgan mahsulotlarni aniqlash, o'rtacha olib kelish miqdorini hisoblash va agentga xabar yuborish
import { Platform } from 'react-native';
import { api, getApiBase } from '../../api';
import { Agent, AgentOrder, AgentOrderItem, BizData, Product, Sale, Supplier, SupplierItem } from '../../types';
import { DAY, uid } from '../../utils';
import { statusOf } from './metrics';

export const AGENT_STATUS: Record<string, { label: string; color: string; icon: string }> = {
  yuborildi: { label: 'Yuborildi', color: '#3B82F6', icon: 'send-outline' },
  tasdiqlandi: { label: 'Agent tasdiqladi', color: '#F59E0B', icon: 'check-decagram-outline' },
  rad: { label: 'Rad etildi', color: '#EF4444', icon: 'close-circle-outline' },
  yetkazildi: { label: 'Yetkazildi', color: '#22C55E', icon: 'truck-check-outline' },
  bekor: { label: 'Bekor qilindi', color: '#94A3B8', icon: 'cancel' },
};
export const OPEN_STATUSES = ['yuborildi', 'tasdiqlandi'];

/** Mahsulotning yetkazib beruvchisi: belgilangan → oxirgi xarid → kategoriya bo'yicha */
export function supplierOf(d: BizData, p: Product): string | undefined {
  if (p.supplierId) return p.supplierId;
  // katalogida shu mahsulot faol bo'lgan yetkazib beruvchi (eng arzon narx)
  const byCatalog = d.suppliers.filter((s) => s.status !== 'nofaol' && s.catalog?.some((c) => c.p === p.id && c.active))
    .sort((a, b) => (a.catalog!.find((c) => c.p === p.id)!.price || 0) - (b.catalog!.find((c) => c.p === p.id)!.price || 0))[0];
  if (byCatalog) return byCatalog.id;
  let last: { t: number; s: string } | null = null;
  for (const pu of d.purchases) if ((!last || pu.t > last.t) && pu.items.some((i) => i.p === p.id)) last = { t: pu.t, s: pu.supplierId };
  if (last) return last.s;
  return d.suppliers.find((s) => s.category === p.category)?.id;
}

/** Oxirgi N kundagi o'rtacha kunlik sotuv: kalit `${productId}|${storeId}` */
export function dailySales(sales: Sale[], days = 30, now = Date.now()) {
  const from = now - days * DAY;
  const m: Record<string, number> = {};
  for (let i = sales.length - 1; i >= 0; i--) {
    const s = sales[i];
    if (s.t < from) break;
    if (s.t > now) continue;
    for (const it of s.items) m[`${it.p}|${s.s}`] = (m[`${it.p}|${s.s}`] || 0) + it.q;
  }
  Object.keys(m).forEach((k) => (m[k] = m[k] / days));
  return m;
}

/** Har bir mahsulot bo'yicha o'rtacha bir martalik xarid (olib kelish) miqdori */
export function avgPurchaseQty(d: BizData) {
  const sum: Record<string, number> = {}, cnt: Record<string, number> = {};
  d.purchases.forEach((pu) => pu.items.forEach((i) => { sum[i.p] = (sum[i.p] || 0) + i.q; cnt[i.p] = (cnt[i.p] || 0) + 1; }));
  const out: Record<string, number> = {};
  Object.keys(sum).forEach((k) => (out[k] = Math.round(sum[k] / cnt[k])));
  return out;
}

const roundUp = (n: number, step: number) => Math.ceil(n / step) * step;

/** Tavsiya etilgan olib kelish miqdori: (kunlik sotuv × zaxira kunlari) + minimal qoldiq − joriy qoldiq */
export function suggestQty(avgDaily: number, cover: number, min: number, stock: number, avgPurchase: number) {
  const need = avgDaily * cover + min - Math.max(0, stock);
  const base = Math.max(need, min, avgPurchase ? avgPurchase * 0.5 : 0);
  return Math.max(1, roundUp(base, base > 50 ? 10 : 5));
}

/** Agent yetkazadigan va hozir kam qolgan (yoki tugagan) mahsulotlar — ochiq buyurtmada bo'lganlari chiqarib tashlanadi */
export function lowItemsFor(d: BizData, sales: Sale[], agent: Agent, opts: { skipOpen?: boolean; daily?: Record<string, number>; avgP?: Record<string, number> } = {}): AgentOrderItem[] {
  const daily = opts.daily || dailySales(sales);
  const avgP = opts.avgP || avgPurchaseQty(d);
  const cover = d.settings.agentCoverDays || 14;
  const open = new Set<string>();
  if (opts.skipOpen) (d.agentOrders || []).filter((o) => OPEN_STATUSES.includes(o.status)).forEach((o) => o.items.forEach((i) => open.add(`${i.p}|${i.s}`)));
  const out: AgentOrderItem[] = [];
  for (const p of d.products) {
    const supOk = supplierOf(d, p) === agent.supplierId || !!d.suppliers.find((s) => s.id === agent.supplierId)?.catalog?.some((c) => c.p === p.id && c.active);
    if (!supOk) continue;
    for (const st of d.stores) {
      if (!st.active) continue;
      if (!(st.id in p.stock)) continue;
      const status = statusOf(p, st.id);
      if (status !== 'low' && status !== 'out') continue;
      const key = `${p.id}|${st.id}`;
      if (open.has(key)) continue;
      const stock = p.stock[st.id] || 0;
      const avgDaily = Math.round((daily[key] || 0) * 10) / 10;
      const avgPurchase = avgP[p.id] || 0;
      const ci = catalogItem(d, agent.supplierId, p.id);
      out.push({ p: p.id, s: st.id, name: p.name, unit: p.unit, stock, min: p.min, avgDaily, avgPurchase, suggested: fitToCatalog(suggestQty(avgDaily, cover, p.min, stock, avgPurchase), ci), pr: ci?.price || p.buy });
    }
  }
  return out.sort((a, b) => a.stock - a.min - (b.stock - b.min));
}

// ---------- Yetkazib beruvchi katalogi va buyurtma ----------
export const catalogItem = (d: BizData, supplierId: string, pid: string): SupplierItem | undefined => d.suppliers.find((s) => s.id === supplierId)?.catalog?.find((c) => c.p === pid);
/** Miqdorni katalog shartlariga moslash: minimal miqdor va qadoqqa karrali */
export function fitToCatalog(q: number, ci?: SupplierItem) {
  if (q <= 0) return 0;
  let n = Math.max(q, ci?.minQty || 0);
  if (ci?.pack && ci.pack > 1) n = Math.ceil(n / ci.pack) * ci.pack;
  return Math.round(n * 1000) / 1000;
}
/** Buyurtma bugun berilsa, taxminan qachon keladi: leadDays dan keyingi birinchi yetkazish kuni */
export function expectedDelivery(sup: Supplier, from = Date.now()) {
  const days = sup.deliveryDays?.length ? sup.deliveryDays : [0, 1, 2, 3, 4, 5, 6];
  const d = new Date(from);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + Math.max(0, sup.leadDays ?? 1));
  for (let i = 0; i < 8 && !days.includes(d.getDay()); i++) d.setDate(d.getDate() + 1);
  return d.getTime();
}
/** Katalogdagi barcha mahsulotlar bo'yicha buyurtma qatorlari (tanlangan filial uchun): qoldiq, sotuv tezligi va tavsiya */
export function orderLines(d: BizData, sales: Sale[], supplierId: string, storeId: string, opts: { daily?: Record<string, number>; avgP?: Record<string, number> } = {}): AgentOrderItem[] {
  const sup = d.suppliers.find((s) => s.id === supplierId);
  if (!sup) return [];
  const daily = opts.daily || dailySales(sales);
  const avgP = opts.avgP || avgPurchaseQty(d);
  const cover = d.settings.agentCoverDays || 14;
  const out: AgentOrderItem[] = [];
  for (const ci of sup.catalog || []) {
    if (!ci.active) continue;
    const p = d.products.find((x) => x.id === ci.p);
    if (!p) continue;
    const key = `${p.id}|${storeId}`;
    const stock = p.stock[storeId] || 0;
    const avgDaily = Math.round((daily[key] || 0) * 10) / 10;
    const avgPurchase = avgP[p.id] || 0;
    const st = statusOf(p, storeId);
    const need = st === 'low' || st === 'out' || (avgDaily > 0 && stock / avgDaily < cover);
    out.push({ p: p.id, s: storeId, name: p.name, unit: p.unit, stock, min: p.min, avgDaily, avgPurchase, suggested: need ? fitToCatalog(suggestQty(avgDaily, cover, p.min, stock, avgPurchase), ci) : 0, pr: ci.price || p.buy });
  }
  return out.sort((a, b) => (b.suggested > 0 ? 1 : 0) - (a.suggested > 0 ? 1 : 0) || a.name.localeCompare(b.name));
}
/**
 * Qo'lda tuzilgan buyurtmani yuborish. Kanal: agent (kabinet/SMS/Telegram + kompaniya API bo'lsa u ham) →
 * faqat kompaniya API → hech biri yo'q bo'lsa "qo'lda" (yetkazib beruvchiga o'zingiz qo'ng'iroq qilasiz).
 */
export async function placeSupplierOrder(d: BizData, sup: Supplier, agent: Agent | undefined, items: AgentOrderItem[], storeId: string, hasApi: boolean): Promise<AgentOrder> {
  const base = { supplierId: sup.id, items, createdAt: Date.now(), manual: true, storeId, expectedAt: expectedDelivery(sup) };
  if (agent || hasApi) {
    const a: Agent = agent || { id: '', name: sup.name, phone: '', supplierId: sup.id, sms: false, tg: false, auto: false, active: true, createdAt: Date.now() };
    try {
      const o = await sendAgentOrder(d, a, items);
      return { ...o, ...base, id: o.id, agentId: agent?.id || '', channel: agent ? 'agent' : 'api', status: o.status };
    } catch (e) {
      if (agent) throw e; // agent bor, lekin yuborilmadi — xatoni ko'rsatamiz
    }
  }
  return { id: uid(), agentId: '', status: 'yuborildi', channel: 'manual', ...base };
}

/** Agent portali havolasi uchun asos (ilova manzili) */
export function portalBase() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin;
  return getApiBase().replace(/:4000$/, ':8081');
}
export const portalLink = (token?: string) => (token ? `${portalBase()}/?agent=${token}` : '');

/** Serverga yuborish (SMS / Telegram) va buyurtma yozuvini qaytarish */
export async function sendAgentOrder(d: BizData, agent: Agent, items: AgentOrderItem[], auto = false): Promise<AgentOrder> {
  const sup = d.suppliers.find((s) => s.id === agent.supplierId);
  const storeName = (id: string) => d.stores.find((s) => s.id === id)?.name || '';
  const orderId = uid();
  const res = await api<{ id: string; token: string; delivery: { sms?: string; telegram?: string } }>('/agents/notify', {
    body: {
      orderId, company: d.settings.company, portalBase: portalBase(),
      agent: { id: agent.id, name: agent.name, phone: agent.phone, telegram: agent.telegram, sms: agent.sms, tg: agent.tg, supplier: sup?.name, supplierId: agent.supplierId },
      items: items.map((i) => ({ ...i, store: d.stores.length > 1 ? storeName(i.s) : '' })),
    },
  });
  return { id: res.id, token: res.token, agentId: agent.id, supplierId: agent.supplierId, items, status: 'yuborildi', createdAt: Date.now(), auto, delivery: res.delivery };
}

export type ServerOrder = { id: string; token?: string; agentId: string; supplierId?: string; status: string; createdAt: number; items?: AgentOrderItem[]; response: any };
export async function lookupAgents(phones: string[]): Promise<Record<string, string>> {
  try { return (await api<{ registered: Record<string, string> }>('/agents/lookup', { body: { phones } })).registered; } catch { return {}; }
}

/** Serverdagi agent javoblarini lokal buyurtmalarga qo'shish */
export function mergeServerOrders(orders: AgentOrder[], server: ServerOrder[], agents: Agent[] = []) {
  let changed = false;
  const map = new Map(server.map((s) => [s.id, s]));
  // boshqa qurilmadan yoki serverda yaratilgan so'rovlarni ham qo'shamiz (agent bizda bo'lsa)
  const known = new Set(orders.map((o) => o.id));
  const extra: AgentOrder[] = server.filter((s) => !known.has(s.id) && s.items && agents.some((a) => a.id === s.agentId)).map((s) => {
    const conf: Record<string, number> = {};
    (s.response?.items || []).forEach((i: any) => (conf[`${i.p}|${i.s}`] = i.confirmed));
    return {
      id: s.id, token: s.token, agentId: s.agentId, supplierId: s.supplierId || agents.find((a) => a.id === s.agentId)!.supplierId, status: s.status as AgentOrder['status'], createdAt: s.createdAt,
      respondedAt: s.response?.at, deliveryDate: s.response?.deliveryDate, agentNote: s.response?.note,
      items: (s.items || []).map((i) => (`${i.p}|${i.s}` in conf ? { ...i, confirmed: conf[`${i.p}|${i.s}`] } : i)),
    };
  });
  if (extra.length) changed = true;
  const next = orders.map((o) => {
    const s = map.get(o.id);
    if (!s) return o;
    if (o.status === 'yetkazildi' || o.status === 'bekor') return o;
    if (s.status === o.status && (!s.response || o.respondedAt === s.response.at)) return o;
    changed = true;
    const conf: Record<string, number> = {};
    (s.response?.items || []).forEach((i: any) => (conf[`${i.p}|${i.s}`] = i.confirmed));
    return {
      ...o, status: s.status as AgentOrder['status'],
      respondedAt: s.response?.at, deliveryDate: s.response?.deliveryDate, agentNote: s.response?.note,
      items: o.items.map((i) => (`${i.p}|${i.s}` in conf ? { ...i, confirmed: conf[`${i.p}|${i.s}`] } : i)),
    };
  });
  return changed ? [...extra, ...next].sort((a, b) => b.createdAt - a.createdAt) : null;
}
