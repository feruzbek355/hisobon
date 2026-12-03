import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, FormModal, Grid, Icon, IconBox, Input, KV, PageHeader, Pills, Screen, Select, Sheet, StatCard, T, Table, Tip, Toggle, useUI } from '../../components/ui';
import { DAY, copyText, exportCSV, fmt, fmtDate, fmtTime, som, startOfMonth, sumBy, uid } from '../../utils';
import { api, errMsg } from '../../api';
import { useMetrics, storeName, statusOf } from './metrics';
import { Agent, AgentOrder, AgentOrderItem, BizData, Purchase } from '../../types';
import { OrderSheet } from './SupplierOrder';
import { AGENT_STATUS, OPEN_STATUSES, avgPurchaseQty, dailySales, lookupAgents, lowItemsFor, mergeServerOrders, portalLink, sendAgentOrder, supplierOf } from './agentLogic';

/** Agent tasdiqlagan buyurtmani omborga qabul qilish: har bir do'kon uchun alohida xarid yaratiladi */
export function receiveOrder(x: BizData, o: AgentOrder, qty: Record<string, number>, paidFull: boolean): BizData {
  const byStore: Record<string, { p: string; q: number; pr: number }[]> = {};
  o.items.forEach((i) => {
    const q = qty[`${i.p}|${i.s}`] || 0;
    if (q <= 0) return;
    const pr = i.pr || x.products.find((p) => p.id === i.p)?.buy || 0; // katalog (kompaniya) narxi
    (byStore[i.s] ||= []).push({ p: i.p, q, pr });
  });
  const purchases: Purchase[] = Object.entries(byStore).map(([s, items]) => {
    const total = sumBy(items, (i) => i.q * i.pr);
    return { id: uid(), s, t: Date.now(), supplierId: o.supplierId, items, total, paid: paidFull ? total : 0, status: 'qabul' };
  });
  const total = sumBy(purchases, (p) => p.total);
  return {
    ...x,
    purchases: [...x.purchases, ...purchases],
    products: x.products.map((p) => {
      const add: Record<string, number> = {};
      Object.entries(byStore).forEach(([s, items]) => items.filter((i) => i.p === p.id).forEach((i) => (add[s] = (add[s] || 0) + i.q)));
      if (!Object.keys(add).length) return p;
      const stock = { ...p.stock };
      Object.entries(add).forEach(([s, q]) => (stock[s] = (stock[s] || 0) + q));
      return { ...p, stock };
    }),
    suppliers: x.suppliers.map((s) => (s.id === o.supplierId ? { ...s, totalSupplied: s.totalSupplied + total, debt: s.debt + (paidFull ? 0 : total), due: paidFull ? s.due : s.due || Date.now() + 14 * DAY } : s)),
    agentOrders: (x.agentOrders || []).map((y) => (y.id === o.id ? { ...y, status: 'yetkazildi', purchaseId: purchases[0]?.id, items: y.items.map((i) => ({ ...i, confirmed: qty[`${i.p}|${i.s}`] || 0 })) } : y)),
  };
}

export function Agents() {
  const t = useTheme();
  const ui = useUI();
  const { d, set, sales, nav } = useMetrics();
  const agents = d.agents || [];
  const orders = d.agentOrders || [];
  const [tab, setTab] = useState<string>(nav.params.tab || 'need');
  const [form, setForm] = useState<Agent | 'new' | null>(nav.params.supplierId ? 'new' : null);
  const [presetSup] = useState<string | undefined>(nav.params.supplierId);
  const [view, setView] = useState<AgentOrder | null>(null);
  const [recv, setRecv] = useState<AgentOrder | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [ordering, setOrdering] = useState(false);
  useEffect(() => nav.clearParams(), []);

  const supName = (id: string) => d.suppliers.find((s) => s.id === id)?.name || '—';
  const agentOf = (id: string) => agents.find((a) => a.id === id);
  const daily = useMemo(() => dailySales(sales), [sales]);
  const avgP = useMemo(() => avgPurchaseQty(d), [d.purchases]);
  const need = useMemo(() => agents.filter((a) => a.active).map((a) => ({ a, items: lowItemsFor(d, sales, a, { skipOpen: true, daily, avgP }) })).filter((x) => x.items.length), [d, sales, daily, avgP]);
  const lowAll = useMemo(() => {
    const out: { name: string; sup?: string }[] = [];
    d.products.forEach((p) => d.stores.forEach((s) => { if (s.id in p.stock && ['low', 'out'].includes(statusOf(p, s.id))) out.push({ name: p.name, sup: supplierOf(d, p) }); }));
    return out;
  }, [d]);
  const covered = new Set(agents.filter((a) => a.active).map((a) => a.supplierId));
  const orphan = lowAll.filter((x) => !x.sup || !covered.has(x.sup));
  const open = orders.filter((o) => OPEN_STATUSES.includes(o.status));
  const confirmed = orders.filter((o) => o.status === 'tasdiqlandi');
  const delivered = orders.filter((o) => o.status === 'yetkazildi' && (o.respondedAt || o.createdAt) >= startOfMonth(Date.now()));

  const refresh = async (silent = false) => {
    try {
      const r = await api<{ orders: any[] }>('/agents/orders');
      let changed = false;
      set((x) => { const m = mergeServerOrders(x.agentOrders || [], r.orders, x.agents || []); if (!m) return x; changed = true; return { ...x, agentOrders: m }; });
      if (!silent) ui.toast(changed ? 'Agent javoblari yangilandi' : "Yangi javob yo'q", 'info');
    } catch (e) { if (!silent) ui.toast(errMsg(e), 'err'); }
  };
  useEffect(() => { refresh(true); }, []);
  // HISOBON'da shaxsiy agent kabineti borlarini aniqlash (telefon bo'yicha)
  const [cabinets, setCabinets] = useState<Record<string, string>>({});
  const phonesKey = agents.map((a) => a.phone).join(',');
  useEffect(() => { lookupAgents(agents.map((a) => a.phone)).then(setCabinets); }, [phonesKey]);
  const normP = (p: string) => { const x = p.replace(/\D/g, ''); return x.length === 9 ? `+998${x}` : x.length === 12 ? `+${x}` : ''; };
  const hasCabinet = (a: { phone: string }) => !!cabinets[normP(a.phone)];

  const send = async (a: Agent, items: AgentOrderItem[]) => {
    if (!items.length) return ui.toast(`${a.name} uchun kam qolgan mahsulot yo'q`, 'info');
    setBusy(a.id);
    try {
      const o = await sendAgentOrder(d, a, items);
      set((x) => ({ ...x, agentOrders: [o, ...(x.agentOrders || [])] }));
      const ch = [o.delivery?.sms && 'SMS', o.delivery?.telegram && 'Telegram'].filter(Boolean).join(' va ');
      ui.toast(`${a.name} ga ${items.length} ta mahsulot bo'yicha xabar yuborildi (${ch})`);
    } catch (e) { ui.toast(errMsg(e), 'err'); }
    setBusy(null);
  };
  const sendAll = async () => {
    if (!need.length) return ui.toast("Hozircha xabar yuborish kerak bo'lgan agent yo'q", 'info');
    for (const x of need) await send(x.a, x.items);
  };
  const cancel = (o: AgentOrder) => ui.confirm("So'rovni bekor qilasizmi? Agent havolasi yopiladi.", async () => {
    if (o.channel !== 'manual') try { await api('/agents/orders/status', { body: { id: o.id, status: 'bekor' } }); } catch { /* oflayn bo'lsa ham lokal yopiladi */ }
    set((x) => ({ ...x, agentOrders: (x.agentOrders || []).map((y) => (y.id === o.id ? { ...y, status: 'bekor' } : y)) }));
    setView(null);
    ui.toast("So'rov bekor qilindi");
  }, { danger: true, yes: 'Bekor qilish' });

  const saveAgent = (v: Record<string, any>) => {
    if (!v.supplierId) return 'Yetkazib beruvchi kompaniyani tanlang';
    if (v.tg && !/^-?\d{4,}$/.test(String(v.telegram || ''))) return "Telegram chat ID noto'g'ri (faqat raqamlar)";
    if (!v.sms && !v.tg && !hasCabinet(v as any)) return "Kamida bitta xabar kanalini yoqing (SMS yoki Telegram) yoki agent HISOBON'da agent kabinetini ochsin";
    const base = { name: v.name, phone: v.phone, supplierId: v.supplierId, telegram: v.telegram || '', sms: !!v.sms, tg: !!v.tg, auto: !!v.auto, active: v.active !== false };
    if (form === 'new') set((x) => ({ ...x, agents: [...(x.agents || []), { id: uid(), createdAt: Date.now(), ...base }] }));
    else if (form) set((x) => ({ ...x, agents: (x.agents || []).map((a) => (a.id === form.id ? { ...a, ...base } : a)) }));
    ui.toast(form === 'new' ? "Agent qo'shildi" : 'Agent yangilandi');
    setForm(null);
  };
  const del = (a: Agent) => ui.confirm(`${a.name} agentini o'chirasizmi?`, () => { set((x) => ({ ...x, agents: (x.agents || []).filter((y) => y.id !== a.id) })); ui.toast("O'chirildi"); }, { danger: true, yes: "O'chirish" });

  const itemCols = [
    { key: 'n', title: 'Mahsulot', flex: 1.6, render: (i: AgentOrderItem) => <T size={13} w="600" numberOfLines={1}>{d.products.find((p) => p.id === i.p)?.icon} {i.name}</T> },
    ...(d.stores.length > 1 ? [{ key: 's', title: "Do'kon", flex: 1.1, render: (i: AgentOrderItem) => storeName(d, i.s) }] : []),
    { key: 'q', title: 'Qoldiq / min', flex: 1, render: (i: AgentOrderItem) => <T size={13} w="700" color={i.stock <= 0 ? t.red : t.yellow}>{fmt(i.stock)} / {fmt(i.min)} {i.unit}</T> },
    { key: 'd', title: "Kunlik sotuv (o'rt.)", flex: 1, render: (i: AgentOrderItem) => `${i.avgDaily} ${i.unit}` },
    { key: 'ap', title: "O'rtacha olib kelish", flex: 1, render: (i: AgentOrderItem) => (i.avgPurchase ? `${fmt(i.avgPurchase)} ${i.unit}` : '—') },
    { key: 'sg', title: 'Tavsiya', flex: 0.9, render: (i: AgentOrderItem) => <Badge text={`${fmt(i.suggested)} ${i.unit}`} color={t.primary2} /> },
  ];
  const agentCols = [
    { key: 'n', title: 'Agent', flex: 1.4, render: (a: Agent) => (
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <IconBox icon="account-tie" color={a.active ? t.primary : t.muted} size={30} radius={9} />
        <View style={{ flexShrink: 1 }}><T size={13} w="700" numberOfLines={1}>{a.name}</T><T size={11} sub numberOfLines={1}>{a.phone}</T></View>
        {hasCabinet(a) && <Badge text="Kabinet" color={t.green} icon="check-decagram" />}
      </View>) },
    { key: 'c', title: 'Kompaniya', flex: 1.3, render: (a: Agent) => <T size={13} numberOfLines={1}>{supName(a.supplierId)}</T> },
    { key: 'ch', title: 'Kanal', flex: 0.9, render: (a: Agent) => <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>{a.sms && <Badge text="SMS" color={t.blue} />}{a.tg && <Badge text="Telegram" color={t.cyan} />}</View> },
    { key: 'au', title: 'Avto xabar', flex: 0.8, render: (a: Agent) => <Toggle value={a.auto} onChange={(v) => set((x) => ({ ...x, agents: (x.agents || []).map((y) => (y.id === a.id ? { ...y, auto: v } : y)) }))} /> },
    { key: 'lw', title: 'Kam mahsulot', flex: 0.8, render: (a: Agent) => { const n = lowItemsFor(d, sales, a, { daily, avgP }).length; return <T size={13} w="700" color={n ? t.yellow : t.green}>{n} ta</T>; } },
    { key: 'h', title: 'Holat', flex: 0.7, render: (a: Agent) => <Badge text={a.active ? 'Faol' : 'Nofaol'} color={a.active ? t.green : t.muted} /> },
    { key: 'a', title: 'Amal', width: 112, render: (a: Agent) => (
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Pressable onPress={() => send(a, lowItemsFor(d, sales, a, { skipOpen: true, daily, avgP }))} style={{ padding: 6, borderRadius: 8, backgroundColor: alpha(t.green, 0.15) }}><Icon name="send-outline" size={16} color={t.green} /></Pressable>
        <Pressable onPress={() => setForm(a)} style={{ padding: 6, borderRadius: 8, backgroundColor: alpha(t.primary, 0.15) }}><Icon name="pencil-outline" size={16} color={t.primary2} /></Pressable>
        <Pressable onPress={() => del(a)} style={{ padding: 6, borderRadius: 8, backgroundColor: alpha(t.red, 0.12) }}><Icon name="delete-outline" size={16} color={t.red} /></Pressable>
      </View>) },
  ];
  const orderCols = [
    { key: 't', title: 'Sana', flex: 1, render: (o: AgentOrder) => <View><T size={13}>{fmtDate(o.createdAt)}</T><T size={11} sub>{fmtTime(o.createdAt)}{o.auto ? ' · avto' : ''}</T></View> },
    { key: 'a', title: 'Agent', flex: 1.3, render: (o: AgentOrder) => <View><T size={13} w="600" numberOfLines={1}>{agentOf(o.agentId)?.name || (o.channel === 'api' ? 'Kompaniya tizimi' : o.channel === 'manual' ? "Qo'lda buyurtma" : '—')}</T><T size={11} sub numberOfLines={1}>{supName(o.supplierId)}</T></View> },
    { key: 'n', title: 'Mahsulotlar', flex: 1, render: (o: AgentOrder) => `${o.items.length} ta (${fmt(sumBy(o.items, (i) => i.confirmed ?? i.suggested))} birlik)` },
    { key: 'dd', title: 'Yetkazish', flex: 1, render: (o: AgentOrder) => o.deliveryDate || (o.expectedAt ? `~${fmtDate(o.expectedAt)}` : '—') },
    { key: 's', title: 'Holat', flex: 1.1, render: (o: AgentOrder) => { const m = AGENT_STATUS[o.status]; return <Badge text={m.label} color={m.color} icon={m.icon} />; } },
  ];

  return (
    <Screen>
      <PageHeader icon="account-tie" title="Agentlar" subtitle="Yetkazib beruvchi kompaniyalar agentlari: kam qolgan mahsulotlar haqida avtomatik xabar va buyurtmani tasdiqlash."
        actions={<>
          <Btn title="Buyurtma berish" icon="cart-arrow-right" variant="success" onPress={() => setOrdering(true)} />
          <Btn title="Yangi agent" icon="plus" variant="ghost" onPress={() => setForm('new')} />
          <Btn title="Barchasiga xabar" icon="send" variant="success" loading={busy === 'all'} onPress={async () => { setBusy('all'); await sendAll(); setBusy(null); }} />
          <Btn title="Javoblarni yangilash" icon="refresh" variant="ghost" onPress={() => refresh()} />
          <Btn title="Excel" icon="download" variant="ghost" onPress={() => exportCSV('agent-sorovlari', ['Sana', 'Agent', 'Kompaniya', 'Mahsulot', "Do'kon", 'Qoldiq', 'Tavsiya', 'Tasdiqlangan', 'Holat'],
            orders.flatMap((o) => o.items.map((i) => [fmtDate(o.createdAt), agentOf(o.agentId)?.name || '', supName(o.supplierId), i.name, storeName(d, i.s), i.stock, i.suggested, i.confirmed ?? '', AGENT_STATUS[o.status].label])))} />
        </>} />
      <Grid min={200}>
        <StatCard icon="account-tie" color={t.primary2} label="Faol agentlar" value={`${agents.filter((a) => a.active).length} ta`} sub={`${new Set(agents.map((a) => a.supplierId)).size} ta kompaniya`} onPress={() => setTab('agents')} />
        <StatCard icon="package-variant" color={t.yellow} label="Xabar kutayotgan mahsulotlar" value={`${sumBy(need, (x) => x.items.length)} ta`} sub={`${need.length} ta agent`} onPress={() => setTab('need')} />
        <StatCard icon="send-clock-outline" color={t.blue} label="Ochiq so'rovlar" value={`${open.length} ta`} onPress={() => setTab('orders')} />
        <StatCard icon="check-decagram-outline" color={t.orange} label="Tasdiqlangan (yo'lda)" value={`${confirmed.length} ta`} onPress={() => setTab('orders')} />
        <StatCard icon="truck-check-outline" color={t.green} label="Bu oy yetkazildi" value={`${delivered.length} ta`} />
      </Grid>
      <Pills value={tab} onChange={setTab} items={[
        { key: 'need', label: `Xabar kerak (${need.length})`, color: t.yellow },
        { key: 'agents', label: `Agentlar (${agents.length})` },
        { key: 'orders', label: `So'rovlar (${orders.length})` },
      ]} />

      {tab === 'need' && <>
        <Card title="Avtomatik xabar sozlamalari" icon="robot-outline">
          <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', flex: 1, minWidth: 240 }}>
              <Toggle value={d.settings.notif.agentAuto !== false} onChange={(v) => set((x) => ({ ...x, settings: { ...x.settings, notif: { ...x.settings.notif, agentAuto: v } } }))} />
              <T size={13} style={{ flex: 1 }}>Mahsulot kamayishi bilan "Avto xabar" yoqilgan agentlarga darhol xabar yuborilsin</T>
            </View>
            <Select compact label="Tavsiya: necha kunlik zaxira" value={String(d.settings.agentCoverDays || 14)} onChange={(v) => set((x) => ({ ...x, settings: { ...x.settings, agentCoverDays: Number(v) } }))}
              options={['7', '14', '21', '30'].map((x) => ({ value: x, label: `${x} kun` }))} style={{ width: 200 }} />
          </View>
          <T sub size={12} style={{ marginTop: 10 }}>Tavsiya = o'rtacha kunlik sotuv (oxirgi 30 kun) × zaxira kunlari + minimal qoldiq − joriy qoldiq. "O'rtacha olib kelish" — avvalgi xaridlardagi o'rtacha partiya hajmi.</T>
        </Card>
        {orphan.length > 0 && (
          <Tip title="Agent biriktirilmagan mahsulotlar" icon="account-alert-outline" color={t.red}
            text={`${orphan.length} ta kam qolgan mahsulot uchun agent yo'q (${[...new Set(orphan.map((x) => x.name))].slice(0, 3).join(', ')}${orphan.length > 3 ? '...' : ''}). Yetkazib beruvchiga agent qo'shing.`}
            action={<Btn small title="Agent qo'shish" icon="plus" onPress={() => setForm('new')} />} />
        )}
        {need.length === 0 ? (
          <Card><View style={{ alignItems: 'center', padding: 20, gap: 8 }}><Icon name="check-circle-outline" size={40} color={t.green} /><T w="700">Barcha agentlarga xabar yuborilgan yoki kam qolgan mahsulot yo'q</T><T sub size={12.5}>Ochiq so'rovlar "So'rovlar" bo'limida.</T></View></Card>
        ) : need.map(({ a, items }) => (
          <Card key={a.id} title={`${a.name} · ${supName(a.supplierId)}`} icon="account-tie"
            right={<Btn small title={`Xabar yuborish (${items.length})`} icon="send" variant="success" loading={busy === a.id} onPress={() => send(a, items)} />}>
            <Table columns={itemCols} data={items} rowKey={(i) => `${i.p}|${i.s}`} minWidth={760} />
            <T sub size={12} style={{ marginTop: 8 }}>{a.phone}{a.tg && a.telegram ? ` · Telegram: ${a.telegram}` : ''}{a.auto ? ' · avto xabar yoqilgan' : ''}</T>
          </Card>
        ))}
      </>}

      {tab === 'agents' && (
        <Card>
          <Table columns={agentCols} data={agents} rowKey={(a) => a.id} minWidth={900} empty="Hali agent qo'shilmagan" />
        </Card>
      )}

      {tab === 'orders' && (
        <Card right={<T sub size={12}>Agent javob berganda holat avtomatik yangilanadi</T>} title="Agentlarga yuborilgan so'rovlar">
          <Table columns={orderCols} data={[...orders].sort((a, b) => b.createdAt - a.createdAt)} rowKey={(o) => o.id} onRowPress={setView} minWidth={760} empty="Hali so'rov yuborilmagan" />
        </Card>
      )}

      <FormModal visible={!!form} title={form === 'new' ? 'Yangi agent' : 'Agentni tahrirlash'} subtitle="Agent — yetkazib beruvchi kompaniyaning tovar olib keluvchi xodimi" onClose={() => setForm(null)} onSubmit={saveAgent}
        initial={form && form !== 'new' ? form : { supplierId: presetSup || d.suppliers[0]?.id, sms: true, tg: false, auto: true, active: true }}
        fields={[
          { key: 'name', label: 'Agent ismi', required: true, icon: 'account-outline' },
          { key: 'phone', label: 'Telefon', type: 'phone', required: true, half: true },
          { key: 'supplierId', label: 'Kompaniya (yetkazib beruvchi)', type: 'select', half: true, options: d.suppliers.map((s) => ({ value: s.id, label: s.name })) },
          { key: 'telegram', label: 'Telegram chat ID (ixtiyoriy)', placeholder: '123456789', icon: 'send-outline' },
          { key: 'sms', label: 'SMS orqali xabar', type: 'toggle', half: true },
          { key: 'tg', label: 'Telegram orqali xabar', type: 'toggle', half: true },
          { key: 'auto', label: 'Kam qoldiqda avtomatik xabar', type: 'toggle', half: true },
          { key: 'active', label: 'Faol', type: 'toggle', half: true },
        ]} />

      <Sheet visible={!!view} onClose={() => setView(null)} title="So'rov tafsilotlari" width={600}
        subtitle={view ? `${agentOf(view.agentId)?.name || ''} · ${supName(view.supplierId)} · ${fmtDate(view.createdAt)} ${fmtTime(view.createdAt)}` : ''}
        footer={view ? <>
          {OPEN_STATUSES.includes(view.status) && <Btn title="Bekor qilish" variant="ghost" onPress={() => cancel(view)} />}
          {view.status === 'rad' && agentOf(view.agentId) && <Btn title="Qayta yuborish" icon="send" variant="soft" onPress={() => { const a = agentOf(view.agentId)!; setView(null); send(a, lowItemsFor(d, sales, a, { skipOpen: true, daily, avgP })); }} />}
          {OPEN_STATUSES.includes(view.status) && <Btn title="Omborga qabul qilish" icon="truck-check-outline" variant="success" onPress={() => { setRecv(view); setView(null); }} />}
        </> : null}>
        {view && <>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <Badge text={AGENT_STATUS[view.status].label} color={AGENT_STATUS[view.status].color} icon={AGENT_STATUS[view.status].icon} />
            {view.delivery?.sms && <Badge text={`SMS: ${view.delivery.sms === 'dev' ? 'test rejim' : view.delivery.sms}`} color={t.blue} />}
            {(view.delivery as any)?.api && <Badge text={`Kompaniya tizimi: ${(view.delivery as any).api === 'answered' ? 'avtomatik javob berdi' : (view.delivery as any).api === 'sent' ? 'yetkazildi' : 'xato'}`} color={(view.delivery as any).api === 'failed' ? t.red : t.green} icon="cloud-sync-outline" />}
            {view.delivery?.telegram && <Badge text={`Telegram: ${view.delivery.telegram === 'dev' ? 'test rejim' : view.delivery.telegram}`} color={t.blue} />}
          </View>
          {view.items.map((i) => (
            <View key={`${i.p}|${i.s}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, borderBottomWidth: 1, borderColor: alpha(t.border, 0.6) }}>
              <T size={20}>{d.products.find((p) => p.id === i.p)?.icon}</T>
              <View style={{ flex: 1 }}><T size={13} w="600">{i.name}</T><T size={11} sub>{d.stores.length > 1 ? `${storeName(d, i.s)} · ` : ''}qoldiq {fmt(i.stock)} {i.unit} · kunlik {i.avgDaily}</T></View>
              <View style={{ alignItems: 'flex-end' }}><T size={12} sub>Tavsiya: {fmt(i.suggested)}</T>{i.confirmed !== undefined && <T size={13} w="800" color={t.green}>Tasdiq: {fmt(i.confirmed)} {i.unit}</T>}</View>
            </View>
          ))}
          {(view.deliveryDate || view.agentNote) && <View style={{ marginTop: 10 }}>
            {view.deliveryDate ? <KV icon="calendar-clock" k="Yetkazish vaqti" v={view.deliveryDate} /> : null}
            {view.agentNote ? <KV icon="message-text-outline" k="Agent izohi" v={view.agentNote} /> : null}
          </View>}
          {view.token && OPEN_STATUSES.includes(view.status) && (
            <View style={{ marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: alpha(t.primary, 0.1), gap: 8 }}>
              <T size={12.5} sub>Agent uchun tasdiqlash havolasi (SMS/Telegram xabarida yuborilgan):</T>
              <T size={12} w="600" numberOfLines={2}>{portalLink(view.token)}</T>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <Btn small title="Nusxalash" icon="content-copy" variant="soft" onPress={async () => { await copyText(portalLink(view.token)); ui.toast('Havola nusxalandi'); }} />
                <Btn small title="Agent sahifasini ochish" icon="open-in-new" variant="ghost" onPress={() => (Platform.OS === 'web' ? window.open(portalLink(view.token), '_blank') : Linking.openURL(portalLink(view.token)))} />
              </View>
            </View>
          )}
        </>}
      </Sheet>
      <ReceiveSheet order={recv} onClose={() => setRecv(null)} />
      {ordering && <OrderSheet onClose={() => setOrdering(false)} onDone={() => setTab('orders')} />}
    </Screen>
  );
}

function ReceiveSheet({ order, onClose }: { order: AgentOrder | null; onClose: () => void }) {
  const t = useTheme();
  const ui = useUI();
  const { d, set } = useMetrics();
  const [qty, setQty] = useState<Record<string, string>>({});
  const [pay, setPay] = useState('full');
  useEffect(() => {
    if (order) setQty(Object.fromEntries(order.items.map((i) => [`${i.p}|${i.s}`, String(i.confirmed ?? i.suggested)])));
  }, [order]);
  if (!order) return null;
  const price = (p: string) => order.items.find((i) => i.p === p)?.pr || d.products.find((x) => x.id === p)?.buy || 0;
  const total = sumBy(order.items, (i) => (Number(qty[`${i.p}|${i.s}`]) || 0) * price(i.p));
  const save = async () => {
    const q = Object.fromEntries(Object.entries(qty).map(([k, v]) => [k, Number(v) || 0]));
    if (!Object.values(q).some((x) => x > 0)) return ui.toast('Kamida bitta mahsulot miqdorini kiriting', 'err');
    set((x) => receiveOrder(x, order, q, pay === 'full'));
    if (order.channel !== 'manual') try { await api('/agents/orders/status', { body: { id: order.id, status: 'yetkazildi' } }); } catch { /* oflayn */ }
    ui.toast(`Qabul qilindi: ${som(total)}. Ombor qoldig'i yangilandi`);
    onClose();
  };
  return (
    <Sheet visible onClose={onClose} title="Omborga qabul qilish" subtitle={`${d.suppliers.find((s) => s.id === order.supplierId)?.name || ''} · agent tasdiqlagan buyurtma`} width={600}
      footer={<><Btn title="Bekor qilish" variant="ghost" onPress={onClose} /><Btn title="Qabul qilish" icon="check" variant="success" onPress={save} /></>}>
      {order.items.map((i) => {
        const k = `${i.p}|${i.s}`;
        return (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
            <View style={{ flex: 1 }}><T size={13} w="600">{i.name}</T><T size={11} sub>{d.stores.length > 1 ? `${storeName(d, i.s)} · ` : ''}narx {fmt(price(i.p))} · tasdiq {fmt(i.confirmed ?? 0)}</T></View>
            <Input value={qty[k] || ''} onChangeText={(v) => setQty({ ...qty, [k]: v.replace(/\D/g, '') })} keyboardType="numeric" style={{ width: 100 }} />
            <T size={12} sub style={{ width: 40 }}>{i.unit}</T>
          </View>
        );
      })}
      <View style={{ marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: alpha(t.primary, 0.1), gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="600">Jami summa:</T><T w="800" size={17} color={t.primary2}>{som(total)}</T></View>
        <Pills value={pay} onChange={setPay} items={[{ key: 'full', label: "To'liq to'landi" }, { key: 'debt', label: 'Qarzga (keyin to\'lanadi)' }]} />
      </View>
    </Sheet>
  );
}
