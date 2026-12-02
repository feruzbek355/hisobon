// Agent kabineti — yetkazib beruvchi kompaniya xodimi uchun.
// Do'kon egalari agentni shu telefon raqami bilan qo'shgan bo'lsa, ularning barcha so'rovlari shu yerga keladi.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Pressable, SafeAreaView, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Nav, NavCtx, useNav } from '../../nav';
import { NavItem, Notice, Shell } from '../../components/Shell';
import { Badge, Btn, Card, Empty, FormModal, Grid, IconBox, Input, KV, PageHeader, Pills, Screen, Select, Sheet, StatCard, T, Table, Tip, Toggle, useUI } from '../../components/ui';
import { HBar } from '../../components/charts';
import { TelegramSheet } from '../../components/Connect';
import { api, errMsg } from '../../api';
import { useStore } from '../../store';
import { LANGS, Lang, useLang } from '../../i18n';
import { AgentData, ThemeMode } from '../../types';
import { PeriodKey, exportCSV, fmt, fmtDate, fmtTime, getPeriod, startOfDay, startOfMonth, sumBy } from '../../utils';
import { AGENT_STATUS } from '../biz/agentLogic';

export type AItem = { p: string; s: string; name: string; unit: string; store?: string; stock: number; min: number; avgDaily: number; avgPurchase: number; suggested: number };
export type AOrder = {
  id: string; company: string; ownerId: string; ownerPhone: string; supplier: string; status: string; createdAt: number; updatedAt: number;
  items: AItem[]; response: { items: { p: string; s: string; confirmed: number }[]; deliveryDate: string; note: string; at: number } | null;
};

type ACtx = { orders: AOrder[]; loading: boolean; error: string; refresh: () => Promise<void>; open: (o: AOrder) => void };
const AgentCtx = createContext<ACtx>(null as any);
const useAgent = () => useContext(AgentCtx);
const qtyOf = (o: AOrder, i: AItem) => o.response?.items.find((x) => x.p === i.p && x.s === i.s)?.confirmed ?? i.suggested;
const unitsOf = (o: AOrder) => sumBy(o.items, (i) => (o.response ? qtyOf(o, i) : i.suggested));
const isOpen = (o: AOrder) => o.status === 'yuborildi' || o.status === 'tasdiqlandi';
const WHEN = ['Bugun', 'Ertaga', '2 kun ichida', 'Shu hafta'];

function useAgentData() {
  const { data, setData } = useStore();
  const d = data as AgentData;
  const set = (fn: (s: AgentData['settings']) => AgentData['settings']) => setData((x) => ({ ...(x as AgentData), settings: fn((x as AgentData).settings) }));
  return { d, set };
}

const SCREENS: Record<string, React.ComponentType> = { home: AgentHome, orders: AgentOrders, clients: AgentClients, settings: AgentSettings };

export function AgentApp() {
  const t = useTheme();
  const ui = useUI();
  const { d } = useAgentData();
  const [route, setRoute] = useState('home');
  const [params, setParams] = useState<Record<string, any>>({});
  const [periodKey, setPeriodKey] = useState<PeriodKey>('30d');
  const period = useMemo(() => getPeriod(periodKey), [periodKey]);
  const [orders, setOrders] = useState<AOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sel, setSel] = useState<AOrder | null>(null);
  const nav: NavCtx = {
    route, params, period, setPeriodKey, storeId: 'all', setStoreId: () => {},
    navigate: (r, p) => { setRoute(r); setParams(p || {}); }, clearParams: () => setParams({}),
  };

  const refresh = useCallback(async () => {
    try {
      const r = await api<{ orders: AOrder[] }>('/agent/orders');
      setOrders((prev) => {
        const known = new Set(prev.map((o) => o.id));
        const fresh = r.orders.filter((o) => o.status === 'yuborildi' && !known.has(o.id));
        if (prev.length && fresh.length) setTimeout(() => ui.toast(`Yangi so'rov: ${fresh[0].company} — ${fresh[0].items.length} ta mahsulot`, 'info'), 0);
        return r.orders;
      });
      setError('');
    } catch (e) { setError(errMsg(e)); }
    setLoading(false);
  }, []);
  useEffect(() => {
    refresh();
    const iv = setInterval(refresh, 15000);
    return () => clearInterval(iv);
  }, [refresh]);

  const newCount = orders.filter((o) => o.status === 'yuborildi').length;
  const items: NavItem[] = [
    { key: 'home', label: 'Bosh sahifa', icon: 'home-outline' },
    { key: 'orders', label: "So'rovlar", icon: 'clipboard-list-outline', badge: newCount ? String(newCount) : undefined },
    { key: 'clients', label: "Mijoz do'konlar", icon: 'storefront-outline' },
    { key: 'settings', label: 'Sozlamalar', icon: 'cog-outline' },
  ];
  const notices: Notice[] = useMemo(() => [
    ...orders.filter((o) => o.status === 'yuborildi').slice(0, 5).map((o) => ({ icon: 'package-variant', color: t.yellow, title: `Yangi so'rov: ${o.company}`, text: `${o.items.length} ta mahsulot kam qoldi · ${fmtDate(o.createdAt)} ${fmtTime(o.createdAt)}`, route: 'orders' })),
    ...orders.filter((o) => o.status === 'tasdiqlandi').slice(0, 3).map((o) => ({ icon: 'truck-fast-outline', color: t.primary2, title: `Yetkazish kerak: ${o.company}`, text: `${fmt(unitsOf(o))} birlik · ${o.response?.deliveryDate || ''}`, route: 'orders' })),
  ], [orders, t]);

  const Comp = SCREENS[route] || AgentHome;
  return (
    <Nav.Provider value={nav}>
      <AgentCtx.Provider value={{ orders, loading, error, refresh, open: setSel }}>
        <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
          <Shell title={items.find((i) => i.key === route)?.label || ''} items={items} notices={notices}
            brand={{ title: 'HISOBON', sub: 'Agent kabineti', icon: 'account-tie' }}
            plan={{ title: d.settings.supplier || 'Agent', sub: "Yetkazib beruvchi agenti · bepul", cta: "So'rovlarni ko'rish", route: 'orders' }}>
            <View style={{ flex: 1 }} key={route}><Comp /></View>
          </Shell>
          <OrderSheet order={sel} onClose={() => setSel(null)} onDone={() => { setSel(null); refresh(); }} />
        </SafeAreaView>
      </AgentCtx.Provider>
    </Nav.Provider>
  );
}

// ---------- So'rovni ko'rish va javob berish ----------
function OrderSheet({ order, onClose, onDone }: { order: AOrder | null; onClose: () => void; onDone: () => void }) {
  const t = useTheme();
  const ui = useUI();
  const [qty, setQty] = useState<Record<string, string>>({});
  const [when, setWhen] = useState('Ertaga');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!order) return;
    setQty(Object.fromEntries(order.items.map((i) => [`${i.p}|${i.s}`, String(qtyOf(order, i))])));
    setWhen(order.response?.deliveryDate || 'Ertaga');
    setNote(order.response?.note || '');
  }, [order]);
  if (!order) return null;
  const editable = isOpen(order);
  const respond = async (status: 'tasdiqlandi' | 'rad') => {
    setBusy(true);
    try {
      await api('/agent/respond', { body: { id: order.id, status, deliveryDate: when, note, items: order.items.map((i) => ({ p: i.p, s: i.s, confirmed: Number(qty[`${i.p}|${i.s}`]) || 0 })) } });
      ui.toast(status === 'rad' ? "So'rov rad etildi" : "Tasdiqlandi! Do'kon egasiga xabar yuborildi");
      onDone();
    } catch (e) { ui.toast(errMsg(e), 'err'); }
    setBusy(false);
  };
  const m = AGENT_STATUS[order.status];
  return (
    <Sheet visible onClose={onClose} title={order.company} subtitle={`So'rov: ${fmtDate(order.createdAt)} ${fmtTime(order.createdAt)}${order.ownerPhone ? ' · tel: ' + order.ownerPhone : ''}`} width={640}
      footer={editable ? <>
        <Btn title="Rad etish" icon="close" variant="ghost" disabled={busy} onPress={() => ui.confirm("So'rovni rad etasizmi? Do'kon egasi boshqa yetkazib beruvchini tanlaydi.", () => respond('rad'), { danger: true, yes: 'Rad etish' })} />
        <Btn title={order.status === 'tasdiqlandi' ? 'Tasdiqni yangilash' : 'Tasdiqlash'} icon="check" variant="success" loading={busy} onPress={() => respond('tasdiqlandi')} />
      </> : undefined}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <Badge text={m.label} color={m.color} icon={m.icon} />
        <Badge text={`${order.items.length} ta mahsulot`} color={t.blue} />
      </View>
      {order.items.map((i) => {
        const k = `${i.p}|${i.s}`;
        return (
          <View key={k} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: alpha(t.border, 0.6), gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1 }}><T w="700" size={14}>{i.name}</T>{i.store ? <T sub size={11.5}>{i.store}</T> : null}</View>
              <Badge text={i.stock <= 0 ? 'Tugagan' : 'Kam qoldi'} color={i.stock <= 0 ? t.red : t.yellow} />
            </View>
            <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <Mini k="Qoldiq" v={`${fmt(i.stock)} / ${fmt(i.min)} ${i.unit}`} />
              <Mini k="Kunlik sotuv" v={`${i.avgDaily} ${i.unit}`} />
              <Mini k="O'rtacha olib kelish" v={i.avgPurchase ? `${fmt(i.avgPurchase)} ${i.unit}` : '—'} />
              <Mini k="Tavsiya" v={`${fmt(i.suggested)} ${i.unit}`} hl />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
                {editable
                  ? <Input value={qty[k] || ''} onChangeText={(v) => setQty({ ...qty, [k]: v.replace(/\D/g, '') })} keyboardType="numeric" style={{ width: 92 }} />
                  : <T w="800" color={t.green}>{fmt(qtyOf(order, i))}</T>}
                <T sub size={12}>{i.unit}</T>
              </View>
            </View>
          </View>
        );
      })}
      {editable ? (
        <View style={{ marginTop: 14, gap: 10 }}>
          <T sub size={12.5}>Qachon olib borasiz?</T>
          <Pills value={when} onChange={setWhen} items={WHEN.map((w) => ({ key: w, label: w }))} />
          <Input label="Izoh (ixtiyoriy)" value={note} onChangeText={setNote} placeholder="Masalan: ertaga soat 10:00 da" />
        </View>
      ) : (
        <View style={{ marginTop: 12 }}>
          {order.response?.deliveryDate ? <KV icon="calendar-clock" k="Yetkazish vaqti" v={order.response.deliveryDate} /> : null}
          {order.response?.note ? <KV icon="message-text-outline" k="Izoh" v={order.response.note} /> : null}
          <T sub size={12.5} style={{ marginTop: 6 }}>{order.status === 'yetkazildi' ? "Do'kon tovarni omborga qabul qildi." : order.status === 'rad' ? 'Siz bu so\'rovni rad etgansiz.' : "So'rov do'kon egasi tomonidan yopilgan."}</T>
        </View>
      )}
    </Sheet>
  );
}

function Mini({ k, v, hl }: { k: string; v: string; hl?: boolean }) {
  const t = useTheme();
  return <View style={{ minWidth: 90 }}><T sub size={11}>{k}</T><T w={hl ? '800' : '600'} size={13} color={hl ? t.primary2 : undefined}>{v}</T></View>;
}

function OrderRow({ o }: { o: AOrder }) {
  const t = useTheme();
  const { open } = useAgent();
  const m = AGENT_STATUS[o.status];
  return (
    <Pressable onPress={() => open(o)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderColor: alpha(t.border, 0.6) }}>
      <IconBox icon="storefront-outline" color={m.color} size={38} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T w="700" size={13.5} numberOfLines={1}>{o.company}</T>
        <T sub size={11.5} numberOfLines={1}>{o.items.map((i) => i.name).join(', ')}</T>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Badge text={m.label} color={m.color} />
        <T sub size={11}>{fmtDate(o.createdAt)}</T>
      </View>
    </Pressable>
  );
}

// ---------- Bosh sahifa ----------
function AgentHome() {
  const t = useTheme();
  const nav = useNav();
  const { account } = useStore();
  const { d } = useAgentData();
  const { orders, loading, error } = useAgent();
  const ms = startOfMonth(Date.now());
  const fresh = orders.filter((o) => o.status === 'yuborildi');
  const toDeliver = orders.filter((o) => o.status === 'tasdiqlandi');
  const doneMonth = orders.filter((o) => o.status === 'yetkazildi' && o.updatedAt >= ms);
  const clients = new Set(orders.map((o) => o.ownerId)).size;
  const answered = orders.filter((o) => o.response);
  const avgAnswerH = answered.length ? sumBy(answered, (o) => (o.response!.at - o.createdAt) / 3600000) / answered.length : 0;
  const top = useMemo(() => {
    const m: Record<string, number> = {};
    orders.filter((o) => o.status !== 'rad' && o.status !== 'bekor').forEach((o) => o.items.forEach((i) => (m[i.name] = (m[i.name] || 0) + (o.response ? qtyOf(o, i) : i.suggested))));
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [orders]);
  return (
    <Screen>
      <PageHeader icon="account-tie" title={`Xush kelibsiz, ${account?.name?.split(' ')[0] || 'agent'}!`} subtitle={`${d.settings.supplier || 'Yetkazib beruvchi'} agenti · do'konlardagi kam qolgan mahsulotlar bo'yicha so'rovlar`} />
      {error ? <Tip title="Server bilan aloqa yo'q" text={error} icon="cloud-off-outline" color={t.red} /> : null}
      <Grid min={200}>
        <StatCard icon="bell-ring-outline" color={t.yellow} label="Yangi so'rovlar" value={`${fresh.length} ta`} sub="javob kutilmoqda" onPress={() => nav.navigate('orders', { tab: 'yuborildi' })} />
        <StatCard icon="truck-fast-outline" color={t.primary2} label="Yetkazish kerak" value={`${toDeliver.length} ta`} sub={`${fmt(sumBy(toDeliver, unitsOf))} birlik`} onPress={() => nav.navigate('orders', { tab: 'tasdiqlandi' })} />
        <StatCard icon="truck-check-outline" color={t.green} label="Bu oy yetkazildi" value={`${doneMonth.length} ta`} sub={`${fmt(sumBy(doneMonth, unitsOf))} birlik`} />
        <StatCard icon="storefront-outline" color={t.blue} label="Mijoz do'konlar" value={`${clients} ta`} onPress={() => nav.navigate('clients')} />
        <StatCard icon="timer-outline" color={t.cyan} label="O'rtacha javob vaqti" value={answered.length ? `${avgAnswerH.toFixed(1)} soat` : '—'} />
      </Grid>
      <Grid min={300}>
        <Card title="Javob kutayotgan so'rovlar" icon="bell-ring-outline" iconColor={t.yellow} basis={420} grow={2}
          right={<Btn small variant="ghost" title="Barchasi" iconRight="arrow-right" onPress={() => nav.navigate('orders')} />}>
          {loading ? <T sub>Yuklanmoqda...</T> : fresh.length ? fresh.slice(0, 6).map((o) => <OrderRow key={o.id} o={o} />) : <Empty text="Yangi so'rov yo'q. Do'konlarda mahsulot kamaysa, shu yerda paydo bo'ladi." icon="check-circle-outline" />}
        </Card>
        <Card title="Eng ko'p so'ralgan mahsulotlar" icon="chart-bar" basis={300}>
          {top.length ? top.map(([n, v]) => <HBar key={n} label={n} value={v} max={top[0][1]} color={t.primary2} right={`${fmt(v)}`} />) : <Empty />}
        </Card>
      </Grid>
      {toDeliver.length > 0 && (
        <Card title="Yetkazib berish rejasi" icon="truck-fast-outline">
          {toDeliver.map((o) => <OrderRow key={o.id} o={o} />)}
        </Card>
      )}
      <Tip title="Qanday ishlaydi?" icon="information-outline" text={`Do'kon egalari sizni HISOBON'da agent sifatida ${account?.phone || ''} raqami bilan qo'shadi. Mahsulot kamaysa, so'rov avtomatik shu kabinetga (va SMS/Telegram'ga) keladi. Miqdorni tasdiqlang — do'kon egasi tovarni qabul qilganda holat "Yetkazildi"ga o'tadi.`} />
    </Screen>
  );
}

// ---------- So'rovlar ----------
function AgentOrders() {
  const t = useTheme();
  const nav = useNav();
  const ui = useUI();
  const { orders, open, refresh } = useAgent();
  const [tab, setTab] = useState<string>(nav.params.tab || 'all');
  const [q, setQ] = useState('');
  useEffect(() => nav.clearParams(), []);
  const inPeriod = orders.filter((o) => isOpen(o) || (o.createdAt >= nav.period.from && o.createdAt <= nav.period.to));
  const rows = inPeriod.filter((o) => (tab === 'all' || o.status === tab) && (!q || `${o.company} ${o.items.map((i) => i.name).join(' ')}`.toLowerCase().includes(q.toLowerCase())));
  const cnt = (s: string) => inPeriod.filter((o) => o.status === s).length;
  const cols = [
    { key: 't', title: 'Sana', flex: 0.9, render: (o: AOrder) => <View><T size={13}>{fmtDate(o.createdAt)}</T><T size={11} sub>{fmtTime(o.createdAt)}</T></View> },
    { key: 'c', title: "Do'kon / kompaniya", flex: 1.4, render: (o: AOrder) => <View><T size={13} w="700" numberOfLines={1}>{o.company}</T><T size={11} sub numberOfLines={1}>{o.ownerPhone}</T></View> },
    { key: 'i', title: 'Mahsulotlar', flex: 1.6, render: (o: AOrder) => <T size={12.5} numberOfLines={2}>{o.items.map((i) => i.name).join(', ')}</T> },
    { key: 'u', title: 'Miqdor', flex: 0.8, render: (o: AOrder) => `${fmt(unitsOf(o))} birlik` },
    { key: 'd', title: 'Yetkazish', flex: 0.8, render: (o: AOrder) => o.response?.deliveryDate || '—' },
    { key: 's', title: 'Holat', flex: 1.1, render: (o: AOrder) => { const m = AGENT_STATUS[o.status]; return <Badge text={m.label} color={m.color} icon={m.icon} />; } },
  ];
  return (
    <Screen>
      <PageHeader icon="clipboard-list-outline" title="So'rovlar" subtitle="Do'konlardan kelgan buyurtma so'rovlari: tasdiqlang, miqdorni o'zgartiring yoki rad eting."
        actions={<>
          <Btn title="Yangilash" icon="refresh" variant="ghost" onPress={async () => { await refresh(); ui.toast("So'rovlar yangilandi", 'info'); }} />
          <Btn title="Excel" icon="download" variant="ghost" onPress={() => exportCSV('agent-sorovlar', ['Sana', 'Kompaniya', 'Mahsulot', "Do'kon", 'Qoldiq', 'Tavsiya', 'Tasdiqlangan', 'Yetkazish', 'Holat'],
            rows.flatMap((o) => o.items.map((i) => [fmtDate(o.createdAt), o.company, i.name, i.store || '', i.stock, i.suggested, o.response ? qtyOf(o, i) : '', o.response?.deliveryDate || '', AGENT_STATUS[o.status].label])))} />
        </>} />
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <Pills value={tab} onChange={setTab} items={[
          { key: 'all', label: `Barchasi (${inPeriod.length})` },
          { key: 'yuborildi', label: `Yangi (${cnt('yuborildi')})`, color: t.yellow },
          { key: 'tasdiqlandi', label: `Tasdiqlangan (${cnt('tasdiqlandi')})` },
          { key: 'yetkazildi', label: `Yetkazildi (${cnt('yetkazildi')})`, color: t.green },
          { key: 'rad', label: `Rad etilgan (${cnt('rad')})`, color: t.red },
        ]} style={{ flexGrow: 0 }} />
        <Input value={q} onChangeText={setQ} placeholder="Do'kon yoki mahsulot..." icon="magnify" style={{ flex: 1, minWidth: 200 }} />
      </View>
      <Card>
        <Table columns={cols} data={rows} rowKey={(o) => o.id} onRowPress={open} minWidth={860} empty="So'rov topilmadi" />
      </Card>
    </Screen>
  );
}

// ---------- Mijoz do'konlar ----------
function AgentClients() {
  const t = useTheme();
  const nav = useNav();
  const { orders } = useAgent();
  const list = useMemo(() => {
    const m: Record<string, { id: string; company: string; phone: string; total: number; delivered: number; units: number; open: number; last: number }> = {};
    orders.forEach((o) => {
      const r = (m[o.ownerId] ||= { id: o.ownerId, company: o.company, phone: o.ownerPhone, total: 0, delivered: 0, units: 0, open: 0, last: 0 });
      r.total++;
      if (o.status === 'yetkazildi') { r.delivered++; r.units += unitsOf(o); }
      if (isOpen(o)) r.open++;
      if (o.createdAt > r.last) { r.last = o.createdAt; r.company = o.company; }
    });
    return Object.values(m).sort((a, b) => b.last - a.last);
  }, [orders]);
  return (
    <Screen>
      <PageHeader icon="storefront-outline" title="Mijoz do'konlar" subtitle="Sizni agent sifatida qo'shgan do'konlar va ular bilan ishlash tarixi." />
      {list.length === 0 ? <Card><Empty text="Hali birorta do'kon sizni agent sifatida qo'shmagan" icon="storefront-outline" /></Card> : (
        <Grid min={280}>
          {list.map((c) => (
            <Card key={c.id}>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 8 }}>
                <IconBox icon="storefront" color={t.primary} size={42} />
                <View style={{ flex: 1 }}><T w="800" size={15} numberOfLines={1}>{c.company}</T><T sub size={12}>{c.phone}</T></View>
                {c.open > 0 && <Badge text={`${c.open} ochiq`} color={t.yellow} solid />}
              </View>
              <KV icon="clipboard-list-outline" k="Jami so'rovlar" v={`${c.total} ta`} />
              <KV icon="truck-check-outline" k="Yetkazilgan" v={`${c.delivered} ta · ${fmt(c.units)} birlik`} color={t.green} />
              <KV icon="calendar" k="Oxirgi so'rov" v={fmtDate(c.last)} />
              <Btn small title="So'rovlarni ko'rish" icon="arrow-right" variant="soft" style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={() => nav.navigate('orders')} />
            </Card>
          ))}
        </Grid>
      )}
    </Screen>
  );
}

// ---------- Sozlamalar ----------
function AgentSettings() {
  const t = useTheme();
  const ui = useUI();
  const { account, updateAccount, changePassword, deleteAccount, logout } = useStore();
  const { d, set } = useAgentData();
  const { lang, setLang } = useLang();
  const [prof, setProf] = useState(false);
  const [pw, setPw] = useState(false);
  const [tg, setTg] = useState(false);
  const s = d.settings;
  return (
    <Screen>
      <PageHeader icon="cog-outline" title="Sozlamalar" subtitle="Profil, kompaniya, xabarnomalar va xavfsizlik" />
      <Grid min={300}>
        <Card title="Profil" icon="account-outline">
          <KV icon="account" k="Ism" v={account?.name || ''} />
          <KV icon="phone" k="Telefon (agent ID)" v={account?.phone || ''} />
          <KV icon="email-outline" k="Email" v={account?.email || '—'} />
          <T sub size={12} style={{ marginTop: 6 }}>Do'kon egalari sizni aynan shu telefon raqami bilan agent sifatida qo'shishi kerak.</T>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <Btn small title="Tahrirlash" icon="pencil-outline" variant="outline" onPress={() => setProf(true)} />
            <Btn small title="Parolni o'zgartirish" icon="lock-reset" variant="ghost" onPress={() => setPw(true)} />
          </View>
        </Card>
        <Card title="Kompaniya" icon="truck-outline">
          <Input label="Yetkazib beruvchi kompaniya" value={s.supplier} onChangeText={(v) => set((x) => ({ ...x, supplier: v }))} icon="domain" />
          <Input label="Hudud" value={s.region || ''} onChangeText={(v) => set((x) => ({ ...x, region: v }))} icon="map-marker-outline" style={{ marginTop: 10 }} />
        </Card>
        <Card title="Xabarnomalar" icon="bell-outline">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
            <T style={{ flex: 1 }}>Yangi so'rov haqida ilovada xabar</T>
            <Toggle value={s.notif.newOrder !== false} onChange={(v) => set((x) => ({ ...x, notif: { ...x.notif, newOrder: v } }))} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
            <T style={{ flex: 1 }}>Telegram orqali xabar</T>
            <Btn small title={account?.telegramLinked ? 'Ulangan' : 'Ulash'} icon="send" variant={account?.telegramLinked ? 'success' : 'soft'} onPress={() => setTg(true)} />
          </View>
        </Card>
        <Card title="Ko'rinish" icon="palette-outline">
          <T sub size={12.5} style={{ marginBottom: 6 }}>Mavzu</T>
          <Pills value={s.theme} onChange={(v) => set((x) => ({ ...x, theme: v as ThemeMode }))} items={[{ key: 'dark', label: "Qorong'i" }, { key: 'light', label: "Yorug'" }, { key: 'system', label: 'Tizim' }]} />
          <T sub size={12.5} style={{ marginTop: 12, marginBottom: 6 }}>Til</T>
          <Select value={lang} onChange={(v) => setLang(v as Lang)} options={LANGS} />
        </Card>
      </Grid>
      <Card title="Hisob" icon="shield-account-outline">
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Btn title="Chiqish" icon="logout" variant="outline" onPress={logout} />
          <Btn title="Hisobni o'chirish" icon="delete-outline" variant="danger" onPress={() => ui.confirm("Hisobingiz butunlay o'chiriladi. Davom etasizmi?", async () => { const e = await deleteAccount(); if (e) ui.toast(e, 'err'); }, { danger: true, yes: "O'chirish" })} />
        </View>
      </Card>
      <FormModal visible={prof} title="Profilni tahrirlash" onClose={() => setProf(false)} initial={{ name: account?.name, email: account?.email }}
        onSubmit={async (v) => { const e = await updateAccount({ name: v.name, email: v.email || '' }); if (e) return e; setProf(false); ui.toast('Profil yangilandi'); }}
        fields={[{ key: 'name', label: 'Ism-familiya', required: true }, { key: 'email', label: 'Email', type: 'email' }]} />
      <FormModal visible={pw} title="Parolni o'zgartirish" onClose={() => setPw(false)}
        onSubmit={async (v) => { if (v.new !== v.new2) return 'Yangi parollar mos emas'; const e = await changePassword(v.old, v.new); if (e) return e; setPw(false); ui.toast("Parol o'zgartirildi"); }}
        fields={[{ key: 'old', label: 'Joriy parol', type: 'password', required: true }, { key: 'new', label: 'Yangi parol', type: 'password', required: true }, { key: 'new2', label: 'Yangi parolni takrorlang', type: 'password', required: true }]} />
      <TelegramSheet visible={tg} onClose={() => setTg(false)} />
    </Screen>
  );
}
