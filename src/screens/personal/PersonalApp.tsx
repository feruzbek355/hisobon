import React, { useMemo, useState } from 'react';
import { SafeAreaView, View } from 'react-native';
import { Nav, NavCtx } from '../../nav';
import { NavItem, Notice, Shell } from '../../components/Shell';
import { DAY, PeriodKey, getPeriod, monthKey, som, startOfDay, startOfMonth, sumBy, fmtDate } from '../../utils';
import { usePersonal } from '../../store';
import { useTheme } from '../../theme';
import { PHome } from './Home';
import { Flow } from './Flow';
import { Budget } from './Budget';
import { PAnalytics } from './Analytics';
import { Goals } from './Goals';
import { PReports } from './Reports';
import { Payments } from './Payments';
import { PSettings } from './Settings';
import { Premium } from './Premium';

const Incomes = () => <Flow kind="income" />;
const Expenses = () => <Flow kind="expense" />;

const SCREENS: Record<string, React.ComponentType> = {
  home: PHome, incomes: Incomes, expenses: Expenses, budget: Budget, analytics: PAnalytics, goals: Goals, reports: PReports, payments: Payments, settings: PSettings, premium: Premium,
};

export function PersonalApp() {
  const t = useTheme();
  const { d } = usePersonal();
  const [route, setRoute] = useState('home');
  const [params, setParams] = useState<Record<string, any>>({});
  const [periodKey, setPeriodKey] = useState<PeriodKey>('month');
  const period = useMemo(() => getPeriod(periodKey), [periodKey]);
  const nav: NavCtx = {
    route, params, period, setPeriodKey, storeId: 'all', setStoreId: () => {},
    navigate: (r, p) => { setRoute(r); setParams(p || {}); }, clearParams: () => setParams({}),
  };
  const items: NavItem[] = [
    { key: 'home', label: 'Bosh sahifa', icon: 'home-outline' },
    { key: 'incomes', label: 'Daromadlar', icon: 'tray-arrow-down' },
    { key: 'expenses', label: 'Xarajatlar', icon: 'cart-outline' },
    { key: 'budget', label: 'Byudjet (Limitlar)', icon: 'wallet-outline' },
    { key: 'analytics', label: 'Moliya tahlili', icon: 'chart-bar' },
    { key: 'goals', label: 'Maqsadlar', icon: 'bullseye-arrow' },
    { key: 'reports', label: 'Hisobotlar', icon: 'file-chart-outline' },
    { key: 'payments', label: "To'lovlar va eslatmalar", icon: 'calendar-clock' },
    { key: 'settings', label: 'Sozlamalar', icon: 'cog-outline' },
    { key: 'premium', label: 'Tariflar (Premium)', icon: 'crown-outline' },
  ];
  const notices = useMemo<Notice[]>(() => {
    const out: Notice[] = [];
    const now = Date.now();
    const today = startOfDay(now);
    const mk = monthKey(now);
    const day = new Date(now).getDate();
    d.payments.filter((p) => p.active && !p.paid.includes(mk) && p.day - day <= 3).forEach((p) => out.push({
      icon: 'calendar-alert', color: p.day < day ? t.red : t.yellow, title: `${p.name} to'lovi`, text: `${som(p.amount)} · ${p.day < day ? "muddati o'tgan" : `${p.day - day} kun qoldi`}`, route: 'payments',
    }));
    const ms = startOfMonth(now);
    Object.entries(d.budgets).forEach(([c, lim]) => {
      const spent = sumBy(d.expenses.filter((e) => e.category === c && e.t >= ms), (e) => e.amount);
      if (lim && spent > lim * 0.9 && d.settings.notif.budget) out.push({ icon: 'alert-circle-outline', color: t.red, title: `Byudjet limiti: ${c}`, text: `${som(spent)} / ${som(lim)} sarflandi`, route: 'budget' });
    });
    d.reminders.filter((r) => !r.done && r.t < today + 3 * DAY).forEach((r) => out.push({ icon: 'bell-ring-outline', color: t.primary2, title: r.title, text: fmtDate(r.t), route: 'payments' }));
    return out;
  }, [d, t]);
  const Comp = SCREENS[route] || PHome;
  const planName = { free: 'Bepul tarif', premium: 'Premium', pro: 'Pro' }[d.settings.plan];
  return (
    <Nav.Provider value={nav}>
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
        <Shell title={items.find((i) => i.key === route)?.label || ''} items={items} notices={notices}
          brand={{ title: 'HISOBON', sub: 'Shaxsiy moliya', icon: 'wallet' }}
          plan={d.settings.plan === 'free'
            ? { title: 'Premium', sub: "Qo'shimcha imkoniyatlar", cta: "Premiumga o'tish", route: 'premium', perks: ['Cheksiz yozuvlar', 'Kengaytirilgan tahlil', 'Zaxira nusxa (bulutda)'] }
            : { title: planName, sub: 'Faol obuna', cta: 'Tarifni boshqarish', route: 'premium' }}>
          <View style={{ flex: 1 }} key={route}><Comp /></View>
        </Shell>
      </SafeAreaView>
    </Nav.Provider>
  );
}
