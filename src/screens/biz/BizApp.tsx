import React, { useMemo, useState } from 'react';
import { SafeAreaView, View } from 'react-native';
import { Nav, NavCtx } from '../../nav';
import { NavItem, Notice, Shell } from '../../components/Shell';
import { PeriodKey, getPeriod, startOfDay, DAY, som, fmtDate } from '../../utils';
import { useBiz } from '../../store';
import { useTheme } from '../../theme';
import { statusOf } from './metrics';
import { BizHome } from './Home';
import { Stores } from './Stores';
import { Sales } from './Sales';
import { Products } from './Products';
import { Warehouse } from './Warehouse';
import { Purchases } from './Purchases';
import { Employees } from './Employees';
import { Expenses } from './Expenses';
import { Finance } from './Finance';
import { Customers } from './Customers';
import { Suppliers } from './Suppliers';
import { Debts } from './Debts';
import { Reports } from './Reports';
import { AiTahlil } from './AiTahlil';
import { BizSettingsScreen } from './Settings';
import { Tariff } from './Tariff';
import { Agents } from './Agents';
import { Kassa } from './Kassa';
import { useAgentSync } from './useAgentSync';
import { useInboxSync } from './useInboxSync';
import { Integrations } from './Integrations';

const SCREENS: Record<string, React.ComponentType> = {
  home: BizHome, stores: Stores, sales: Sales, products: Products, warehouse: Warehouse, purchases: Purchases, employees: Employees,
  expenses: Expenses, finance: Finance, customers: Customers, suppliers: Suppliers, debts: Debts, reports: Reports, analytics: AiTahlil,
  settings: BizSettingsScreen, tariff: Tariff, agents: Agents, kassa: Kassa, integrations: Integrations,
};

const PLAN_NAMES: Record<string, string> = { start: 'Start tarif', standard: 'Standard tarif', business: 'Business tarif', enterprise: 'Enterprise' };

export function BizApp() {
  const t = useTheme();
  const { d } = useBiz();
  const [route, setRoute] = useState('home');
  const [params, setParams] = useState<Record<string, any>>({});
  const [periodKey, setPeriodKey] = useState<PeriodKey>('30d');
  const [storeIdState, setStoreId] = useState('all');
  // bitta filial bo'lsa — filtr kerak emas
  const single = d.stores.filter((s) => s.active).length <= 1;
  const storeId = single ? d.stores[0]?.id || 'all' : storeIdState;
  const period = useMemo(() => getPeriod(periodKey), [periodKey]);

  const nav: NavCtx = {
    route, params, period, setPeriodKey, storeId,
    setStoreId,
    navigate: (r, p) => { setRoute(r); setParams(p || {}); },
    clearParams: () => setParams({}),
  };

  useAgentSync();
  useInboxSync();
  const agentConfirmed = (d.agentOrders || []).filter((o) => o.status === 'tasdiqlandi');
  const agentBadge = agentConfirmed.length ? String(agentConfirmed.length) : undefined;
  const small = d.variant === 'small';
  const corpItems: NavItem[] = [
    { key: 'home', label: 'Bosh sahifa', icon: 'home-outline' },
    { key: 'analytics', label: 'AI tahlil', icon: 'robot-outline', badge: 'AI', badgeNew: true },
    { key: 'integrations', label: 'Integratsiyalar', icon: 'api' },
    { key: 'stores', label: 'Filiallar', icon: 'storefront-outline', badge: String(d.stores.length) },
    { key: 'kassa', label: 'Kassa', icon: 'cash-register' },
    { key: 'sales', label: 'Savdolar', icon: 'cart-outline' },
    { key: 'products', label: 'Mahsulotlar', icon: 'cube-outline' },
    { key: 'warehouse', label: 'Ombor', icon: 'layers-outline' },
    { key: 'purchases', label: 'Xaridlar', icon: 'basket-outline' },
    { key: 'employees', label: 'Xodimlar va ish haqi', icon: 'account-group-outline' },
    { key: 'expenses', label: 'Xarajatlar', icon: 'calendar-text-outline' },
    { key: 'finance', label: 'Daromad va foyda', icon: 'chart-bar' },
    { key: 'customers', label: 'Mijozlar va qarzdorlik', icon: 'account-cash-outline' },
    { key: 'suppliers', label: 'Yetkazib beruvchilar', icon: 'truck-outline' },
    { key: 'agents', label: 'Agentlar', icon: 'account-tie', badge: agentBadge },
    { key: 'debts', label: "To'lovlar va eslatmalar", icon: 'calendar-clock' },
    { key: 'reports', label: 'Hisobotlar', icon: 'file-chart-outline' },
    { key: 'settings', label: 'Sozlamalar', icon: 'cog-outline' },
    { key: 'tariff', label: 'Tarif va hamkorlik', icon: 'crown-outline' },
  ];
  // Tadbirkor (do'kon egasi): soddalashtirilgan menyu — kundalik savdo va tahlil
  const KEEP_SMALL = ['home', 'analytics', 'kassa', 'sales', 'products', 'purchases', 'suppliers', 'agents', 'integrations', 'finance', 'reports', 'debts', 'settings', 'tariff'];
  const smallItems: NavItem[] = KEEP_SMALL.map((k) => corpItems.find((i) => i.key === k)!).map((i) => (i.key === 'products' ? { ...i, label: 'Tovarlar (Ombor)' } : i.key === 'finance' ? { ...i, label: 'Moliyaviy natija' } : i));
  if (small && d.stores.length > 1) smallItems.splice(2, 0, corpItems.find((i) => i.key === 'stores')!);
  const items = small ? smallItems : corpItems;

  const notices = useMemo<Notice[]>(() => {
    const out: Notice[] = [];
    const today = startOfDay(Date.now());
    const low = d.products.filter((p) => statusOf(p, 'all') === 'low');
    const outS = d.products.filter((p) => statusOf(p, 'all') === 'out');
    if (low.length && d.settings.notif.lowStock) out.push({ icon: 'package-variant', color: t.yellow, title: 'Omborda kam qoldiq', text: `${low.slice(0, 2).map((p) => `"${p.name}"`).join(', ')}${low.length > 2 ? ` va yana ${low.length - 2} ta` : ''} kam qoldi.`, route: 'warehouse' });
    if (outS.length) out.push({ icon: 'close-circle-outline', color: t.red, title: 'Tugagan mahsulotlar', text: `${outS.length} ta mahsulot omborda tugagan.`, route: 'products' });
    const overdue = d.customers.filter((c) => c.debt > 0 && c.due && c.due < today);
    if (overdue.length && d.settings.notif.debtDue) out.push({ icon: 'alert-circle-outline', color: t.red, title: "Muddati o'tgan qarzlar", text: `${overdue.length} ta mijozda muddati o'tgan qarz: ${som(overdue.reduce((a, c) => a + c.debt, 0))}`, route: 'customers' });
    agentConfirmed.forEach((o) => out.push({ icon: 'truck-check-outline', color: t.green, title: `Agent tasdiqladi: ${(d.agents || []).find((a) => a.id === o.agentId)?.name || ''}`, text: `${o.items.length} ta mahsulot · yetkazish: ${o.deliveryDate || "ko'rsatilmagan"}. Omborga qabul qiling.`, route: 'agents' }));
    (d.agentOrders || []).filter((o) => o.status === 'rad').slice(0, 2).forEach((o) => out.push({ icon: 'close-circle-outline', color: t.red, title: `Agent rad etdi: ${(d.agents || []).find((a) => a.id === o.agentId)?.name || ''}`, text: o.agentNote || 'Boshqa agent yoki yetkazib beruvchini tanlang.', route: 'agents' }));
    d.reminders.filter((r) => !r.done && r.t < today + 2 * DAY).forEach((r) => out.push({ icon: 'bell-ring-outline', color: t.primary2, title: r.title, text: `${r.amount ? som(r.amount) + ' · ' : ''}${fmtDate(r.t)}`, route: 'debts' }));
    return out;
  }, [d, t]);

  const Comp = SCREENS[route] || BizHome;
  const title = items.find((i) => i.key === route)?.label || (route === 'tariff' ? 'Tariflar' : '');
  const st = d.settings;
  return (
    <Nav.Provider value={nav}>
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
        <Shell
          title={title}
          items={items}
          brand={small ? { title: 'HISOBON', sub: "Tadbirkor · do'kon uchun", icon: 'storefront' } : { title: 'HISOBON', sub: 'Korporativ · AI tahlil', icon: 'chart-bar' }}
          plan={{ title: PLAN_NAMES[st.plan], sub: `Faol: ${fmtDate(st.planUntil)} gacha`, cta: 'Tarifni yangilash', route: 'tariff' }}
          stores={single ? undefined : d.stores.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name, sub: s.city }))}
          notices={notices}
        >
          <View style={{ flex: 1 }} key={route}>
            <Comp />
          </View>
        </Shell>
      </SafeAreaView>
    </Nav.Provider>
  );
}
