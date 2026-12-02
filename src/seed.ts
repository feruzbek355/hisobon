import {
  Agent, BizData, Customer, Employee, Expense, PExpense, PIncome, PersonalData, Product, Purchase, Sale, Store, Supplier, PayType,
} from './types';
import { DAY, mulberry32, monthKey, startOfDay, startOfMonth } from './utils';

const now0 = () => Date.now();

export const BIZ_CATEGORIES = ['Ichimliklar', 'Oziq-ovqat', 'Sut mahsulotlari', 'Non mahsulotlari', 'Meva-sabzavot', 'Shirinliklar', 'Maishiy tovarlar'];
export const EXPENSE_CATEGORIES = ['Ijara', 'Kommunal', 'Ish haqi', 'Yetkazib berish', 'Sarf-xarajatlar', 'Soliq', 'Boshqa'];
export const ROLES = ['Kassir', 'Sotuvchi', 'Ombor mudiri', 'Yuk tashuvchi', "Qo'riqchi", 'Tozalovchi', 'Menejer'];
export const ZONES = ['A1', 'A2', 'B1', 'B2', 'C1'];
export const ZONE_NAMES: Record<string, string> = {
  A1: 'Asosiy zona (Oziq-ovqat)', A2: 'Ichimliklar', B1: 'Maishiy tovarlar', B2: "Sovutiladigan (Sut, go'sht)", C1: 'Boshqa tovarlar',
};

type Cat = [string, string, string, string, number, number, string, number | null, string, number, number, number[]];
// id, nom, kategoriya, o'lchov, sotuv, xarid, ikonka, muddat(kun), zona, min, mashhurlik, [s1,s2,s3 qoldiq]
const CATALOG: Cat[] = [
  ['p1', 'Coca-Cola 1.5 l', 'Ichimliklar', 'dona', 14000, 10500, '🥤', 160, 'A2', 50, 10, [124, 80, 66]],
  ['p2', 'Pepsi 1.5 l', 'Ichimliklar', 'dona', 13000, 9800, '🥤', 158, 'A2', 50, 9, [97, 60, 54]],
  ['p3', 'Sut 1 l (3.2%)', 'Sut mahsulotlari', 'dona', 12000, 9500, '🥛', 3, 'B2', 30, 8, [18, 25, 40]],
  ['p4', 'Non (oddiy)', 'Non mahsulotlari', 'dona', 4000, 3000, '🍞', null, 'A1', 40, 9, [65, 50, 45]],
  ['p5', 'Tuxum (10 dona)', 'Oziq-ovqat', 'qadoq', 18000, 15000, '🥚', 6, 'A1', 60, 6, [48, 70, 62]],
  ['p6', 'Banana (1 kg)', 'Meva-sabzavot', 'kg', 22000, 17000, '🍌', 0, 'C1', 20, 5, [6, 0, 24]],
  ['p7', 'Olma (1 kg)', 'Meva-sabzavot', 'kg', 15000, 11000, '🍎', 4, 'C1', 30, 5, [112, 60, 44]],
  ['p8', 'Un "Turon" 5 kg', 'Oziq-ovqat', 'dona', 38000, 32000, '🌾', 139, 'B1', 20, 4, [37, 22, 30]],
  ['p9', 'Shakar 1 kg', 'Oziq-ovqat', 'dona', 14000, 11500, '🍬', 44, 'A1', 30, 4, [9, 24, 31]],
  ['p10', 'Choy "Beta" 100 g', 'Ichimliklar', 'dona', 9000, 6200, '🍵', 200, 'A2', 20, 4, [0, 15, 22]],
  ['p11', 'Mineral suv 0.5 l', 'Ichimliklar', 'dona', 4000, 2800, '💧', 300, 'A2', 50, 7, [76, 120, 90]],
  ['p12', 'Shokolad Alpen Gold', 'Shirinliklar', 'dona', 12000, 8500, '🍫', 180, 'A1', 20, 4, [0, 14, 30]],
  ['p13', 'Makaron 400 g', 'Oziq-ovqat', 'dona', 8000, 6000, '🍝', 260, 'A1', 20, 1, [80, 40, 35]],
  ['p14', 'Konserva (baliq)', 'Oziq-ovqat', 'dona', 15000, 11000, '🐟', -3, 'C1', 15, 1, [42, 18, 20]],
  ['p15', 'Ketchup 300 g', 'Oziq-ovqat', 'dona', 11000, 8000, '🍅', 120, 'A1', 15, 1, [38, 20, 18]],
  ['p16', "Yog' 1 l", 'Oziq-ovqat', 'dona', 24000, 20000, '🫒', 210, 'A1', 20, 3, [44, 28, 35]],
  ['p17', 'Qahva 250 g', 'Ichimliklar', 'dona', 45000, 30000, '☕', 330, 'A2', 10, 2, [23, 12, 9]],
  ['p18', 'Guruch 1 kg', 'Oziq-ovqat', 'dona', 16000, 13000, '🍚', 250, 'A1', 30, 3, [70, 52, 48]],
  ['p19', 'Sovun', 'Maishiy tovarlar', 'dona', 6000, 4200, '🧼', null, 'B1', 20, 2, [60, 30, 40]],
  ['p20', 'Kir yuvish kukuni', 'Maishiy tovarlar', 'dona', 35000, 27000, '🧺', null, 'B1', 10, 1, [25, 8, 14]],
  ['p21', 'Sharbat 1 l', 'Ichimliklar', 'dona', 16000, 12000, '🧃', 90, 'A2', 20, 3, [5, 33, 28]],
  ['p22', 'Pishloq (kg)', 'Sut mahsulotlari', 'kg', 70000, 56000, '🧀', -1, 'B2', 5, 1, [8, 4, 6]],
];

export function catalogProducts(storeIds: string[], now = now0()): Product[] {
  return CATALOG.map(([id, name, category, unit, sell, buy, icon, exp, zone, min, w, st]) => ({
    id, name, category, unit, sell, buy: Math.round((buy * 0.92) / 100) * 100, icon, zone, min, w,
    barcode: String(4780000000000 + Number(id.slice(1)) * 12345679).slice(0, 13),
    expiry: exp === null ? null : startOfDay(now) + exp * DAY,
    stock: Object.fromEntries(storeIds.map((s, i) => [s, st[i] ?? st[0]])),
  }));
}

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

function demoStores(): Store[] {
  return [
    { id: 's1', name: 'Termiz Market', city: 'Termiz sh.', address: "At-Termiz ko'chasi, 15", phone: '+998 90 123 45 67', manager: 'AI Storm', active: true, main: true },
    { id: 's2', name: 'Storm Minimarket', city: "Jarqo'rg'on t.", address: "Markaz ko'chasi, 8", phone: '+998 91 222 33 44', manager: 'Sardor K.', active: true },
    { id: 's3', name: 'Sohil Supermarket', city: "Qumqo'rg'on t.", address: "Istiqbol ko'chasi, 3", phone: '+998 93 555 66 77', manager: 'Dilshod A.', active: true },
  ];
}

const EMP: [string, string, string, number][] = [
  ['s1', 'Alisher Karimov', 'Kassir', 3000000], ['s1', "Dilnoza Yo'ldosheva", 'Sotuvchi', 2800000], ['s1', 'Sardor Raxmonov', 'Ombor mudiri', 4000000],
  ['s1', 'Bekzod Nurmatov', 'Yuk tashuvchi', 2500000], ['s1', "Madina Jo'rayeva", 'Sotuvchi', 2800000],
  ['s2', 'Ikrom Xasanov', 'Kassir', 3000000], ['s2', 'Otabek Sarimsoqov', "Qo'riqchi", 2600000], ['s2', "Ravshan To'xtayev", 'Tozalovchi', 2200000], ['s2', 'Nodira Aliyeva', 'Sotuvchi', 2700000],
  ['s3', 'Jasur Qodirov', 'Kassir', 2900000], ['s3', 'Malika Umarova', 'Sotuvchi', 2600000], ['s3', 'Shoxrux Ergashev', 'Ombor mudiri', 3500000],
];

function payrollMonth(now: number) {
  return new Date(now).getDate() < 10 ? startOfMonth(now, -1) : startOfMonth(now);
}

export function demoBiz(now = now0()): BizData {
  const stores = demoStores();
  const products = catalogProducts(stores.map((s) => s.id), now);
  const today = startOfDay(now);
  const pm = monthKey(payrollMonth(now));
  const r = mulberry32(42);

  const employees: Employee[] = EMP.map(([s, name, role, salary], i) => {
    const paid: string[] = [];
    for (let k = 1; k <= 8; k++) {
      const mk = monthKey(startOfMonth(now, -k));
      if (mk < pm) paid.push(mk);
    }
    return {
      id: `e${i + 1}`, s, name, role, salary, phone: `+998 90 ${100 + i * 7} ${10 + i} ${20 + i}`,
      worked: 26 - (i % 4 === 3 ? 2 : i % 5 === 1 ? 1 : 0), total: 26,
      bonus: [200000, 100000, 300000, 0, 100000, 200000, 0, 0, 150000, 0, 50000, 100000][i],
      fine: i === 2 || i === 3 ? 50000 : 0, hired: today - (200 + i * 40) * DAY, paid, status: i === 10 ? 'tatilda' : 'ishda',
    };
  });

  const expenses: Expense[] = [];
  const rent: Record<string, number> = { s1: 2000000, s2: 1500000, s3: 1800000 };
  for (let m = 6; m >= 0; m--) {
    const ms = startOfMonth(now, -m);
    stores.forEach((st) => {
      const mult = st.id === 's1' ? 1 : 0.7;
      const list: [string, string, number, number, Expense['pay'], string, boolean?][] = [
        ["Do'kon ijara haqi", 'Ijara', 1, rent[st.id], 'bank', 'Oylik ijara', true],
        ['Elektr energiyasi', 'Kommunal', 5, 350000 * mult, 'karta', 'Oylik hisob', true],
        ["Suv ta'minoti", 'Kommunal', 5, 120000 * mult, 'karta', "Oylik to'lov", true],
        ["Gaz ta'minoti", 'Kommunal', 7, 130000 * mult, 'bank', "Oylik to'lov"],
        ['Mahsulot yetkazib berish', 'Yetkazib berish', 10, 400000 * mult, 'naqd', 'Yetkazib berish xizmati'],
        ['Qadoqlash materiallari', 'Sarf-xarajatlar', 12, 160000 * mult, 'naqd', "Paket, skotch, qog'oz"],
        ["Tozalik va xo'jalik", 'Sarf-xarajatlar', 18, 100000 * mult, 'naqd', 'Tozalik vositalari'],
        ["Uskuna ta'miri", 'Boshqa', 25, Math.round((200000 + r() * 800000) * mult / 1000) * 1000, 'bank', "Kassa uskunasi ta'miri"],
      ];
      list.forEach(([name, category, day, amount, pay, note, recurring], i) => {
        const t = ms + (day - 1) * DAY + 11 * 3600000;
        if (t > now) return;
        expenses.push({ id: `x${m}_${st.id}_${i}`, s: st.id, name, category, t, amount: Math.round(amount), pay, note, recurring: !!recurring });
      });
      // o'tgan oy ish haqi shu oyning 5-sanasida
      const salT = ms + 4 * DAY + 10 * 3600000;
      const salMonth = monthKey(startOfMonth(ms, -1));
      if (salT <= now) {
        const sum = employees.filter((e) => e.s === st.id && e.paid.includes(salMonth)).reduce((a, e) => a + e.salary, 0);
        if (sum) expenses.push({ id: `sal${m}_${st.id}`, s: st.id, name: `Ish haqi (${salMonth})`, category: 'Ish haqi', t: salT, amount: sum, pay: 'bank', note: 'Xodimlar oyligi' });
      }
    });
  }

  const suppliers: Supplier[] = [
    { id: 'u1', name: 'UzFood Trade LLC', category: 'Oziq-ovqat', phone: '+998 90 123 45 67', address: 'Toshkent, Yakkasaroy tumani', contract: 'UF-2026/014', since: today - 620 * DAY, totalSupplied: 0, debt: 12600000, due: today + 2 * DAY, status: 'faol' },
    { id: 'u2', name: 'Sanoat Market', category: 'Maishiy tovar', phone: '+998 91 765 43 21', address: 'Samarqand sh.', contract: 'SM-2026/007', since: today - 400 * DAY, totalSupplied: 0, debt: 8400000, due: today + 6 * DAY, status: 'faol' },
    { id: 'u3', name: 'Mega Distribyutor', category: 'Ichimliklar', phone: '+998 93 456 78 90', address: 'Termiz sh.', contract: 'MD-2025/031', since: today - 300 * DAY, totalSupplied: 0, debt: 0, due: null, status: 'faol' },
    { id: 'u4', name: 'Agro Optom', category: 'Meva-sabzavot', phone: '+998 90 987 65 43', address: 'Denov t.', contract: 'AO-2026/002', since: today - 250 * DAY, totalSupplied: 0, debt: 6200000, due: today - 3 * DAY, status: 'faol' },
    { id: 'u5', name: 'Alpen Distribution', category: 'Shirinliklar', phone: '+998 91 234 56 78', address: 'Toshkent sh.', contract: 'AD-2026/019', since: today - 180 * DAY, totalSupplied: 0, debt: 2700000, due: today + 4 * DAY, status: 'faol' },
    { id: 'u6', name: "Sut va Non Ta'minot", category: 'Sut mahsulotlari', phone: '+998 93 111 22 33', address: 'Termiz sh.', contract: 'SN-2026/005', since: today - 150 * DAY, totalSupplied: 0, debt: 0, due: null, status: 'faol' },
    { id: 'u7', name: 'Plastik Servis', category: 'Qadoqlash', phone: '+998 90 555 66 77', address: 'Qarshi sh.', contract: 'PS-2025/011', since: today - 500 * DAY, totalSupplied: 0, debt: 0, due: null, status: 'vaqtincha' },
  ];
  const supCat: Record<string, string> = { 'Oziq-ovqat': 'u1', 'Maishiy tovarlar': 'u2', Ichimliklar: 'u3', 'Meva-sabzavot': 'u4', Shirinliklar: 'u5', 'Sut mahsulotlari': 'u6', 'Non mahsulotlari': 'u6' };

  const purchases: Purchase[] = [];
  for (let d = 90; d >= 0; d -= 2) {
    const t = today - d * DAY + 9 * 3600000 + Math.floor(r() * 3600000 * 3);
    if (t > now) continue;
    const st = stores[Math.floor(r() * 3)];
    const sid = ['u1', 'u3', 'u4', 'u6', 'u2', 'u5'][Math.floor(r() * 6)];
    const cands = products.filter((p) => supCat[p.category] === sid);
    const items = cands.slice(0, 2 + Math.floor(r() * 4)).map((p) => ({ p: p.id, q: 10 + Math.floor(r() * 40), pr: p.buy }));
    const total = items.reduce((a, i) => a + i.q * i.pr, 0);
    if (!total) continue;
    purchases.push({ id: `pu${d}`, s: st.id, t, supplierId: sid, items, total, paid: total, status: 'qabul' });
  }
  suppliers.forEach((s) => {
    s.totalSupplied = purchases.filter((p) => p.supplierId === s.id).reduce((a, p) => a + p.total, 0) + s.debt;
  });

  const cust: [string, string, number, number, number | null][] = [
    ['Aziz Karimov', '+998 90 123 45 67', 56400000, 3200000, -3], ["Dilshod Yo'ldoshev", '+998 91 765 43 21', 42800000, 1500000, 8],
    ['Madina Saidova', '+998 93 456 78 90', 27300000, 0, null], ['Baxrom Qurbonov', '+998 90 987 65 43', 18900000, 2480000, -1],
    ['Sarvar Normatov', '+998 91 234 56 78', 15600000, 800000, 10], ['Zilola Ibodullayeva', '+998 93 111 22 33', 12400000, 0, null],
    ["Oybek To'xtayev", '+998 90 555 66 77', 11900000, 1200000, 12], ['Nargiza Murodova', '+998 91 888 77 66', 10800000, 0, null],
    ['Diyor Aliyev', '+998 99 321 54 76', 9400000, 4500000, 1], ['Dilnoza Karimova', '+998 97 456 12 34', 7200000, 2800000, 3],
  ];
  const customers: Customer[] = cust.map(([name, phone, totalSales, debt, due], i) => ({
    id: `c${i + 1}`, name, phone, totalSales, debt, due: due === null ? null : today + due * DAY + 12 * 3600000, paidMonth: Math.round(totalSales * 0.08),
  }));

  return {
    kind: 'biz', variant: 'corp', demo: true, stores, products, sales: [], purchases, expenses, customers, suppliers, employees, agents: demoAgents(today), agentOrders: [],
    reminders: [
      { id: 'r1', title: '"UzFood Trade" ga to\'lov', amount: 3500000, t: today + 12 * 3600000, done: false, kind: 'tolash' },
      { id: 'r2', title: 'Diyor Aliyev qarzini undirish', amount: 4500000, t: today + DAY + 12 * 3600000, done: false, kind: 'olish' },
      { id: 'r3', title: 'Dilnoza Karimova qarzi', amount: 2800000, t: today + 3 * DAY + 12 * 3600000, done: false, kind: 'olish' },
      { id: 'r4', title: '"Alpen Distribution" ga to\'lov', amount: 2700000, t: today + 4 * DAY + 12 * 3600000, done: false, kind: 'tolash' },
      { id: 'r5', title: 'Soliq hisobotini topshirish', amount: 0, t: today - 2 * DAY, done: true, kind: 'boshqa' },
    ],
    settings: {
      theme: 'dark', company: 'AI Storm Group MChJ', inn: '310123456', phone: '+998 90 123 45 67', email: 'group@aistorm.uz',
      address: "Termiz shahar, A. Navoiy ko'chasi, 15-uy", currency: "So'm (UZS)", fiscalStart: '1-yanvar', vat: 12, vatOn: false,
      notif: { lowStock: true, debtDue: true, bigExpense: true, dailyReport: true },
      integrations: { '1C Buxgalteriya': false, 'Telegram bot': true, 'SMS xabarnoma': true, "Online to'lov (Click, Payme)": true },
      payMethods: { 'Naqd pul': true, 'Bank karta': true, 'Click / Payme': true, 'Humo / Uzcard': false },
      receipt: { logo: true, inn: true, qr: true, autoPrint: false },
      plan: 'business', planUntil: new Date(2027, 0, 1).getTime(), autoBackup: true, lastBackup: today + 9 * 3600000,
      users: [
        { id: 'u1', name: 'AI Storm', role: 'Tadbirkor', active: true }, { id: 'u2', name: 'Sardor K.', role: 'Buxgalter', active: true },
        { id: 'u3', name: 'Dilshod A.', role: 'Omborchi', active: true }, { id: 'u4', name: 'Nigora T.', role: 'Kassir', active: true },
      ],
    },
  };
}

/** Demo agentlar — yetkazib beruvchi kompaniyalar xodimlari */
export function demoAgents(today = startOfDay(Date.now())): Agent[] {
  const a: [string, string, string, string, boolean][] = [
    ['ag1', 'Jasur Rahimov', '+998 90 111 22 44', 'u3', true],
    ['ag2', 'Bobur Toshmatov', '+998 91 222 33 55', 'u1', true],
    ['ag3', 'Kamola Yusupova', '+998 93 333 44 66', 'u6', true],
    ['ag4', 'Sherzod Aliyev', '+998 90 444 55 77', 'u4', false],
    ['ag5', 'Otabek Nazarov', '+998 97 555 66 88', 'u5', false],
    ['ag6', 'Rustam Qodirov', '+998 99 666 77 99', 'u2', false],
  ];
  return a.map(([id, name, phone, supplierId, auto], i) => ({ id, name, phone, supplierId, sms: true, tg: false, auto, active: true, createdAt: today - (200 - i * 20) * DAY }));
}

/** Tadbirkor (mayda do'kon) demo: bitta do'kon, yorug' tema */
export function demoSmallBiz(now = now0()): BizData {
  const d = demoBiz(now);
  const sid = 's1';
  const store = { ...d.stores[0], name: 'AI Storm Market', city: 'Termiz sh.', address: "Alisher Navoiy ko'chasi, 12-uy", manager: 'AI Storm' };
  return {
    ...d, variant: 'small', stores: [store],
    products: d.products.map((p) => ({ ...p, stock: { [sid]: p.stock[sid] ?? 0 } })),
    employees: d.employees.filter((e) => e.s === sid).slice(0, 3),
    expenses: d.expenses.filter((e) => e.s === sid && !(e.category === 'Ish haqi')).map((e) => ({ ...e })),
    purchases: d.purchases.map((p) => ({ ...p, s: sid })).filter((_, i) => i % 3 === 0),
    customers: d.customers.slice(0, 6),
    settings: {
      ...d.settings, theme: 'light', company: 'AI Storm Market', inn: '', email: 'info@aistorm.uz', address: "Termiz sh., Alisher Navoiy ko'chasi, 12-uy", plan: 'start',
      users: [{ id: 'u1', name: 'AI Storm', role: 'Tadbirkor', active: true }],
    },
  };
}

export function emptyBiz(storeName: string, owner: string, phone: string): BizData {
  const d = demoBiz();
  const st: Store = { id: 's1', name: storeName || "Mening do'konim", city: '', address: '', phone, manager: owner, active: true, main: true };
  return {
    ...d, variant: 'corp', demo: false, stores: [st], products: [], sales: [], purchases: [], expenses: [], customers: [], suppliers: [], employees: [], reminders: [], agents: [], agentOrders: [],
    settings: { ...d.settings, company: storeName || "Mening do'konim", phone, email: '', address: '', inn: '', plan: 'start', users: [{ id: 'u1', name: owner, role: 'Tadbirkor', active: true }] },
  };
}

// ---------- Shaxsiy moliya ----------
export const P_EXP_CATS: { key: string; icon: string; color: string }[] = [
  { key: 'Oziq-ovqat', icon: 'cart-outline', color: '#22C55E' },
  { key: 'Uy-joy', icon: 'home-outline', color: '#3B82F6' },
  { key: 'Transport', icon: 'car-outline', color: '#F59E0B' },
  { key: 'Salomatlik', icon: 'heart-outline', color: '#EF4444' },
  { key: "Ta'lim", icon: 'school-outline', color: '#8B5CF6' },
  { key: 'Kiyim', icon: 'tshirt-crew-outline', color: '#EC4899' },
  { key: "Ko'ngilochar", icon: 'gamepad-variant-outline', color: '#06B6D4' },
  { key: 'Boshqa', icon: 'dots-horizontal', color: '#94A3B8' },
];
export const P_INC_CATS: { key: string; icon: string; color: string }[] = [
  { key: 'Ish haqi', icon: 'briefcase-outline', color: '#22C55E' },
  { key: "Qo'shimcha ish (frilans)", icon: 'laptop', color: '#3B82F6' },
  { key: 'Biznesdan daromad', icon: 'storefront-outline', color: '#8B5CF6' },
  { key: 'Investitsiya / foiz', icon: 'cash-multiple', color: '#F59E0B' },
  { key: 'Boshqa daromad', icon: 'gift-outline', color: '#EC4899' },
];

export function demoPersonal(now = now0()): PersonalData {
  const r = mulberry32(7);
  const incomes: PIncome[] = [];
  const expenses: PExpense[] = [];
  const today = startOfDay(now);
  const expNames: Record<string, string[]> = {
    'Oziq-ovqat': ['Oziq-ovqat (market)', 'Bozor', 'Non va sut', 'Kafe'],
    'Uy-joy': ["Kommunal to'lov (Elektr)", 'Gaz', 'Suv'],
    Transport: ['Transport (Avtobus)', 'Taksi', 'Benzin'],
    Salomatlik: ['Dorilar', 'Shifokor'],
    "Ta'lim": ['Onlayn kurs', 'Kitob'],
    Kiyim: ['Kiyim-kechak'],
    "Ko'ngilochar": ['Kino', "Do'stlar bilan"],
    Boshqa: ['Maishiy tovarlar', "Sovg'a"],
  };
  const weights: [string, number, number][] = [
    ['Oziq-ovqat', 0.4, 38000], ['Uy-joy', 0.06, 60000], ['Transport', 0.2, 12000], ['Salomatlik', 0.06, 35000],
    ["Ta'lim", 0.04, 60000], ['Kiyim', 0.03, 110000], ["Ko'ngilochar", 0.07, 40000], ['Boshqa', 0.14, 30000],
  ];
  for (let m = 6; m >= 0; m--) {
    const ms = startOfMonth(now, -m);
    const g = 1 + (6 - m) * 0.06;
    const add = (name: string, category: string, day: number, amount: number) => {
      const t = ms + (day - 1) * DAY + 9 * 3600000;
      if (t <= now) incomes.push({ id: `i${m}_${name}`, name, category, amount, t });
    };
    add('Oylik maosh', 'Ish haqi', 1, Math.round(1500000 * (m < 3 ? 1 : 0.93) / 10000) * 10000);
    add('Frilans loyihasi', "Qo'shimcha ish (frilans)", 14, Math.round((150000 + r() * 250000) * g / 10000) * 10000);
    add('Depozit foizi', 'Investitsiya / foiz', 25, 100000);
    if (m % 2 === 0) add('Onlayn savdo', 'Biznesdan daromad', 20, Math.round((120000 + r() * 150000) / 10000) * 10000);
    if (m % 3 === 1) add("Sovg'a / bonus", 'Boshqa daromad', 15, 100000);
    // ijara
    const rentT = ms + 4 * DAY + 18 * 3600000;
    if (rentT <= now) expenses.push({ id: `rent${m}`, name: "Ijara to'lovi", category: 'Uy-joy', amount: 300000, t: rentT });
    for (let d = 0; d < 31; d++) {
      const day = ms + d * DAY;
      if (day >= startOfMonth(ms, 1) || day > now) break;
      const n = r() < 0.75 ? 1 + Math.floor(r() * 2) : 0;
      for (let k = 0; k < n; k++) {
        let x = r();
        let cat = weights[0];
        for (const w of weights) {
          if (x < w[1]) { cat = w; break; }
          x -= w[1];
        }
        const names = expNames[cat[0]];
        const t = day + (9 + Math.floor(r() * 12)) * 3600000 + Math.floor(r() * 3600000);
        if (t > now) continue;
        expenses.push({ id: `pe${m}_${d}_${k}`, name: names[Math.floor(r() * names.length)], category: cat[0], amount: Math.round((cat[2] * (0.5 + r()) * g) / 1000) * 1000, t });
      }
    }
  }
  return {
    kind: 'personal', demo: true, incomes, expenses,
    budgets: { 'Oziq-ovqat': 800000, 'Uy-joy': 600000, Transport: 250000, Salomatlik: 200000, "Ta'lim": 200000, Kiyim: 150000, "Ko'ngilochar": 150000, Boshqa: 300000 },
    goals: [
      { id: 'g1', name: 'Uy sotib olish', target: 80000000, saved: 29600000, due: new Date(2027, 11, 1).getTime(), icon: 'home-outline', color: '#3B82F6', history: [] },
      { id: 'g2', name: 'Mashina olish', target: 30000000, saved: 18000000, due: new Date(2027, 5, 1).getTime(), icon: 'car-outline', color: '#22C55E', history: [] },
      { id: 'g3', name: 'Yangi noutbuk', target: 10000000, saved: 7500000, due: new Date(2026, 11, 30).getTime(), icon: 'laptop', color: '#8B5CF6', history: [] },
      { id: 'g4', name: 'Sayohat (Turkiya)', target: 5000000, saved: 3400000, due: new Date(2027, 2, 1).getTime(), icon: 'airplane', color: '#F59E0B', history: [] },
    ].map((g) => ({
      ...g,
      history: Array.from({ length: 6 }, (_, i) => ({ t: startOfMonth(now, -5 + i) + 9 * DAY, amount: Math.round(g.saved / 6 / 10000) * 10000 })),
    })),
    payments: [
      { id: 'rp1', name: 'Ijara (uy-joy)', amount: 500000, day: 5, category: 'Uy-joy', icon: 'home-outline', active: true, paid: [] },
      { id: 'rp2', name: 'Internet (Uztelecom)', amount: 120000, day: 7, category: 'Uy-joy', icon: 'wifi', active: true, paid: [] },
      { id: 'rp3', name: 'Elektr energiyasi', amount: 80000, day: 10, category: 'Uy-joy', icon: 'flash-outline', active: true, paid: [] },
      { id: 'rp4', name: "Suv ta'minoti", amount: 50000, day: 12, category: 'Uy-joy', icon: 'water-outline', active: true, paid: [] },
      { id: 'rp5', name: 'Mobil aloqa', amount: 30000, day: 15, category: 'Boshqa', icon: 'cellphone', active: true, paid: [] },
      { id: 'rp6', name: "Sport zal a'zoligi", amount: 150000, day: 1, category: 'Salomatlik', icon: 'dumbbell', active: true, paid: [monthKey(now)] },
    ],
    reminders: [
      { id: 'pr1', title: "Kredit to'lovini amalga oshirish", t: today + 8 * DAY + 10 * 3600000, done: false },
      { id: 'pr2', title: "Sug'urta muddatini uzaytirish", t: today + 18 * DAY + 9 * 3600000, done: true },
      { id: 'pr3', title: "Avtomobil texnik ko'rigi", t: today + 26 * DAY + 14 * 3600000, done: false },
    ],
    settings: {
      theme: 'light', currency: "UZS – O'zbekiston so'mi", weekStart: 'Dushanba', dateFormat: 'DD.MM.YYYY',
      notif: { payments: true, budget: true, goals: true, monthly: false },
      security: { twoFA: true, loginAlerts: true }, cloud: true, plan: 'free', savingsGoal: 500000, lastBackup: null,
    },
  };
}

export function emptyPersonal(): PersonalData {
  const d = demoPersonal();
  return { ...d, demo: false, incomes: [], expenses: [], goals: [], reminders: [], payments: [] };
}
