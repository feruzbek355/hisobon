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
export type Sale = {
  id: string;
  s: string; // store
  t: number; // time
  items: SaleItem[];
  total: number;
  pay: PayType;
  customerId?: string;
  no: number;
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
};
export type AgentOrderStatus = 'yuborildi' | 'tasdiqlandi' | 'rad' | 'yetkazildi' | 'bekor';
export type AgentOrder = {
  id: string;
  token?: string;
  agentId: string;
  supplierId: string;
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
  /** small — Tadbirkor (bitta do'kon), corp — Korporativ (ko'p do'kon) */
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
