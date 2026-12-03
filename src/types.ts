export type AccountType = 'biz' | 'personal' | 'agent';

export type Account = {
  id: string;
  name: string;
  phone: string;
  email?: string;
  type: AccountType;
  variant?: 'small' | 'corp';
  createdAt: number;
  telegramLinked?: boolean;
  refCode?: string;
};

export type ThemeMode = 'dark' | 'light' | 'system';

export type Store = {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  manager: string;
  active: boolean;
  main?: boolean;
};

export type Product = {
  id: string;
  name: string;
  category: string;
  unit: string;
  sell: number;
  buy: number;
  icon: string;
  barcode: string;
  expiry: number | null;
  zone: string;
  min: number;
  stock: Record<string, number>;
  /** asosiy yetkazib beruvchi (bo'lmasa oxirgi xarid yoki kategoriya bo'yicha aniqlanadi) */
  supplierId?: string;
  w?: number; // demo sotuv ehtimoli
};

export type SaleItem = { p: string; q: number; pr: number };
export type PayType = 'naqd' | 'karta' | 'qr' | 'hisobdan';
/** Savdo manbai: o'z kassamiz, demo yoki integratsiya (csv, 1c, sql, webhook) */
export type SaleSource = 'pos' | 'demo' | 'csv' | '1c' | 'sql' | 'webhook' | 'rest' | 'manual';
export type Sale = {
  id: string;
  s: string; // filial (store) ID
  t: number; // vaqt
  items: SaleItem[]; // qaytarishda q manfiy
  total: number; // chegirmadan keyingi yakuniy summa (qaytarishda manfiy)
  pay: PayType; // asosiy to'lov turi
  customerId?: string;
  no: number; // chek raqami
  /** aralash to'lov: [{ k: 'naqd', a: 50000 }, { k: 'karta', a: 30000 }] */
  pays?: { k: PayType; a: number }[];
  disc?: number; // chek bo'yicha chegirma summasi
  ret?: boolean; // qaytarish cheki
  ref?: string; // qaytarishda asl chek ID
  shift?: string; // kassa smenasi
  cashier?: string; // kassir ismi
  src?: SaleSource;
  ext?: string; // tashqi tizimdagi ID (integratsiya)
};

/** Kassa smenasi (X/Z hisobot) */
export type CashOp = { t: number; kind: 'kirim' | 'chiqim'; amount: number; note: string };
export type Shift = {
  id: string;
  s: string; // filial
  no: number;
  cashier: string;
  openedAt: number;
  closedAt?: number;
  openCash: number; // smena boshidagi naqd
  closeCash?: number; // yopishda sanalgan naqd
  ops: CashOp[];
};

export type Purchase = {
  id: string;
  s: string;
  t: number;
  supplierId: string;
  items: { p: string; q: number; pr: number }[];
  total: number;
  paid: number;
  status: 'qabul' | 'kutilmoqda';
};

export type Expense = {
  id: string;
  s: string;
  name: string;
  category: string;
  t: number;
  amount: number;
  pay: 'naqd' | 'karta' | 'bank';
  note: string;
  recurring?: boolean;
};

export type Customer = {
  id: string;
  name: string;
  phone: string;
  totalSales: number;
  debt: number;
  due: number | null;
  paidMonth: number;
};

export type Supplier = {
  id: string;
  name: string;
  category: string;
  phone: string;
  address: string;
  contract: string;
  since: number;
  totalSupplied: number;
  debt: number;
  due: number | null;
  status: 'faol' | 'vaqtincha' | 'nofaol';
  /** yetkazib beruvchi katalogi: nima olib keladi, qaysi narxda va qanday miqdorda */
  catalog?: SupplierItem[];
  /** buyurtmadan keyin necha kunda olib keladi */
  leadDays?: number;
  /** qaysi hafta kunlari yetkazadi (0 — yakshanba … 6 — shanba); bo'sh — har kuni */
  deliveryDays?: number[];
  /** minimal buyurtma summasi (so'm) */
  minOrder?: number;
};

/** Yetkazib beruvchi katalogidagi mahsulot */
export type SupplierItem = {
  p: string; // bizning mahsulot ID
  price: number; // kompaniya narxi (bizning xarid narximiz)
  minQty?: number; // minimal buyurtma miqdori
  pack?: number; // qadoq (karobka) hajmi — miqdor shunga karrali bo'ladi
  active: boolean; // hozir olib kela oladimi
};

/** Agent — yetkazib beruvchi kompaniyaning xodimi (tovarni olib keladi) */
export type Agent = {
  id: string;
  name: string;
  phone: string;
  supplierId: string;
  telegram?: string; // Telegram chat ID
  sms: boolean;
  tg: boolean;
  /** kam qoldiq paydo bo'lganda avtomatik xabar yuborish */
  auto: boolean;
  active: boolean;
  createdAt: number;
};
export type AgentOrderItem = {
  p: string; s: string; name: string; unit: string;
  stock: number; min: number; avgDaily: number; avgPurchase: number; suggested: number; confirmed?: number;
  pr?: number; // kompaniya narxi (katalogdan)
};
export type AgentOrderStatus = 'yuborildi' | 'tasdiqlandi' | 'rad' | 'yetkazildi' | 'bekor';
export type AgentOrder = {
  id: string;
  token?: string;
  agentId: string; // bo'sh — agentsiz (kompaniya tizimi yoki qo'lda)
  supplierId: string;
  /** qo'lda tuzilgan buyurtma (katalogdan tanlangan); 'manual' kanal — hech qayerga yuborilmagan, telefon orqali kelishiladi */
  manual?: boolean;
  channel?: 'agent' | 'api' | 'manual';
  storeId?: string;
  expectedAt?: number;
  items: AgentOrderItem[];
  status: AgentOrderStatus;
  createdAt: number;
  auto?: boolean;
  delivery?: { sms?: string; telegram?: string };
  respondedAt?: number;
  deliveryDate?: string;
  agentNote?: string;
  purchaseId?: string;
};

export type Employee = {
  id: string;
  s: string;
  name: string;
  role: string;
  phone: string;
  salary: number;
  worked: number;
  total: number;
  bonus: number;
  fine: number;
  hired: number;
  paid: string[]; // oy kalitlari: 2026-11
  status: 'ishda' | 'tatilda' | 'kasal';
};

export type Reminder = {
  id: string;
  title: string;
  amount: number;
  t: number;
  done: boolean;
  kind: 'olish' | 'tolash' | 'boshqa';
};

export type BizSettings = {
  theme: ThemeMode;
  company: string;
  inn: string;
  phone: string;
  email: string;
  address: string;
  currency: string;
  fiscalStart: string;
  vat: number;
  vatOn: boolean;
  notif: Record<string, boolean>;
  integrations: Record<string, boolean>;
  payMethods: Record<string, boolean>;
  receipt: Record<string, boolean>;
  /** chek printeri lentasi kengligi (mm) */
  receiptWidth?: 58 | 80;
  /** fiskal modul (OFD) — hozircha ulanmagan, keyin sertifikatlangan provayder ulanadi */
  fiscal?: { enabled: boolean; provider: string; deviceId: string };
  plan: 'start' | 'standard' | 'business' | 'enterprise';
  planUntil: number;
  autoBackup: boolean;
  lastBackup: number | null;
  posDevice?: string;
  numberFormat?: 'space' | 'comma' | 'dot';
  /** agent tavsiyasi necha kunlik zaxira uchun hisoblanadi */
  agentCoverDays?: number;
  users: { id: string; name: string; role: string; active: boolean }[];
};

export type BizVariant = 'small' | 'corp';

export type BizData = {
  kind: 'biz';
  /** small — Tadbirkor (do'kon egasi, soddalashtirilgan menyu), corp — Korporativ (to'liq menyu). Ikkalasida ham filiallar soni cheklanmagan */
  variant?: BizVariant;
  demo: boolean;
  stores: Store[];
  products: Product[];
  sales: Sale[];
  purchases: Purchase[];
  expenses: Expense[];
  customers: Customer[];
  suppliers: Supplier[];
  employees: Employee[];
  reminders: Reminder[];
  agents?: Agent[];
  agentOrders?: AgentOrder[];
  shifts?: Shift[];
  settings: BizSettings;
};

export type PIncome = { id: string; name: string; category: string; amount: number; t: number; note?: string };
export type PExpense = { id: string; name: string; category: string; amount: number; t: number; note?: string };
export type Goal = { id: string; name: string; target: number; saved: number; due: number; icon: string; color: string; history: { t: number; amount: number }[] };
export type RecPayment = { id: string; name: string; amount: number; day: number; category: string; icon: string; active: boolean; paid: string[] };
export type PReminder = { id: string; title: string; t: number; done: boolean };

export type PersonalSettings = {
  theme: ThemeMode;
  currency: string;
  weekStart: string;
  dateFormat: string;
  notif: Record<string, boolean>;
  security: Record<string, boolean>;
  cloud: boolean;
  plan: 'free' | 'premium' | 'pro';
  savingsGoal: number;
  numberFormat?: 'space' | 'comma' | 'dot';
  cards?: { id: string; last4: string; holder: string; bank: string }[];
  lastBackup: number | null;
};

export type PersonalData = {
  kind: 'personal';
  demo: boolean;
  incomes: PIncome[];
  expenses: PExpense[];
  budgets: Record<string, number>;
  goals: Goal[];
  payments: RecPayment[];
  reminders: PReminder[];
  settings: PersonalSettings;
};


/** Agent kabineti: so'rovlar serverda (telefon raqami bo'yicha), bu yerda faqat sozlamalar */
export type AgentSettings = {
  theme: ThemeMode;
  numberFormat?: 'space' | 'comma' | 'dot';
  supplier: string; // agent ishlaydigan kompaniya
  region?: string;
  notif: Record<string, boolean>;
};
export type AgentData = { kind: 'agent'; demo: boolean; settings: AgentSettings };

export type AppData = BizData | PersonalData | AgentData;
