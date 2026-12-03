import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, FormModal, Grid, Icon, IconBox, Input, KV, PageHeader, Pager, Pills, Screen, StatCard, T, Table, useUI, usePaged } from '../../components/ui';
import { DonutLegend, LineChart } from '../../components/charts';
import { DAY, exportCSV, fmtDate, lastMonths, printPage, short, som, startOfDay, startOfMonth, sumBy, uid } from '../../utils';
import { useMetrics } from './metrics';
import { Supplier } from '../../types';
import { PurchaseModal } from './Purchases';
import { CatalogSheet, OrderSheet } from './SupplierOrder';
import { fmtDate as fmtD } from '../../utils';
import { expectedDelivery } from './agentLogic';
import { SupplierApiSheet, useSupplierApis } from './SupplierApi';

const COLORS = ['#8B5CF6', '#3B82F6', '#06B6D4', '#F59E0B', '#22C55E', '#EC4899', '#94A3B8'];
const ST = { faol: ['Faol', '#22C55E'], vaqtincha: ['Vaqtincha', '#F59E0B'], nofaol: ['Nofaol', '#EF4444'] } as const;

export function Suppliers() {
  const t = useTheme();
  const ui = useUI();
  const { d, set, nav } = useMetrics();
  const [tab, setTab] = useState('all');
  React.useEffect(() => { if (nav.params.action === 'add') { setForm('new'); nav.clearParams(); } }, []);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(d.suppliers[0]?.id);
  const [form, setForm] = useState<Supplier | 'new' | null>(null);
  const [catFor, setCatFor] = useState<string | null>(null);
  const [orderFor, setOrderFor] = useState<string | null>(null);
  const [pay, setPay] = useState<Supplier | null>(null);
  const [buy, setBuy] = useState<string | null>(null);
  const [apiFor, setApiFor] = useState<string | null>(null);
  const supApis = useSupplierApis();
  const today = startOfDay(Date.now());
  const od = (s: Supplier) => s.debt > 0 && !!s.due && s.due < today;
  const rows = d.suppliers.filter((s) => (tab === 'all' || (tab === 'debt' && s.debt > 0) || (tab === 'od' && od(s))) && (!q || s.name.toLowerCase().includes(q.toLowerCase())));
  const pg = usePaged(rows, 10);
  const total = sumBy(d.suppliers, (s) => s.totalSupplied);
  const debt = sumBy(d.suppliers, (s) => s.debt);
  const odDebt = sumBy(d.suppliers.filter(od), (s) => s.debt);
  const ms = lastMonths(6);
  const dyn = ms.map((m) => sumBy(d.purchases.filter((p) => p.t >= m.from && p.t <= m.to), (p) => p.total));
  const monthCount = d.purchases.filter((p) => p.t >= startOfMonth(Date.now())).length;
  const share = [...d.suppliers].sort((a, b) => b.totalSupplied - a.totalSupplied);
  const cur = d.suppliers.find((s) => s.id === sel) || d.suppliers[0];
  const recent = [...d.purchases].sort((a, b) => b.t - a.t).slice(0, 4);
  const name = (id: string) => d.suppliers.find((s) => s.id === id)?.name || '—';

  const cols = [
    { key: 'i', title: '#', width: 36, render: (_: Supplier, i: number) => String(i + 1) },
    { key: 'n', title: 'Yetkazib beruvchi nomi', flex: 1.8, render: (s: Supplier) => <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="truck-outline" size={18} color={t.primary2} /><T size={13} w="600" numberOfLines={1} style={{ flexShrink: 1 }}>{s.name}</T></View> },
    { key: 'c', title: 'Kategoriya', flex: 1.1, render: (s: Supplier) => <Badge text={s.category} color={t.blue} /> },
    { key: 'cat', title: 'Katalog', flex: 0.8, render: (s: Supplier) => <Pressable onPress={() => setCatFor(s.id)}><T size={12.5} color={s.catalog?.length ? t.primary2 : t.muted} w="600">{s.catalog?.length ? `${s.catalog.length} ta mahsulot` : "bo'sh"}</T></Pressable> },
    { key: 'p', title: 'Telefon', flex: 1.2, render: (s: Supplier) => s.phone },
    { key: 'ag', title: 'Agent', flex: 1.1, render: (s: Supplier) => { const ag = (d.agents || []).filter((a) => a.supplierId === s.id); return ag.length ? <T size={12.5} numberOfLines={1}>{ag[0].name}{ag.length > 1 ? ` +${ag.length - 1}` : ''}</T> : <T size={12.5} sub>—</T>; } },
    { key: 'tot', title: 'Jami yetkazib olish', flex: 1.2, render: (s: Supplier) => som(s.totalSupplied) },
    { key: 'd', title: "Qarz qoldig'i", flex: 1.1, render: (s: Supplier) => <T size={12.5} w="700" color={s.debt ? (od(s) ? t.red : t.yellow) : t.sub}>{som(s.debt)}</T> },
    { key: 'h', title: 'Holat', flex: 0.9, render: (s: Supplier) => <Badge text={ST[s.status][0]} color={ST[s.status][1]} solid /> },
    { key: 'a', title: 'Amallar', width: 90, render: (s: Supplier) => (
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Pressable onPress={() => setSel(s.id)} style={{ padding: 6, borderRadius: 8, backgroundColor: alpha(t.blue, 0.15) }}><Icon name="eye-outline" size={16} color={t.blue} /></Pressable>
        <Pressable onPress={() => setForm(s)} style={{ padding: 6, borderRadius: 8, backgroundColor: alpha(t.primary, 0.15) }}><Icon name="pencil-outline" size={16} color={t.primary2} /></Pressable>
      </View>) },
  ];

  const save = (v: Record<string, any>) => {
    if (form === 'new') { const nid = uid(); set((x) => ({ ...x, suppliers: [...x.suppliers, { id: nid, name: v.name, category: v.category, phone: v.phone, address: v.address, contract: v.contract, since: Date.now(), totalSupplied: 0, debt: 0, due: null, status: 'faol', catalog: [], leadDays: 1, deliveryDays: [], minOrder: 0 }] }));
      setTimeout(() => setCatFor(nid), 300); // yangi kompaniya: darhol katalogini (nima olib kelishini) to'ldirish
    }
    else if (form) set((x) => ({ ...x, suppliers: x.suppliers.map((s) => (s.id === form.id ? { ...s, ...v } : s)) }));
    ui.toast('Saqlandi');
    setForm(null);
  };

  return (
    <Screen>
      <PageHeader icon="truck-outline" title="Yetkazib beruvchilar" subtitle="Tovar yetkazib beruvchilar, shartnomalar, qarzlar va yetkazib berish tarixini boshqaring."
        actions={<>
          <Btn title="Yangi yetkazib beruvchi" icon="plus" onPress={() => setForm('new')} />
          <Btn title="Buyurtma berish" icon="cart-arrow-right" variant="success" onPress={() => setOrderFor(cur?.id || '')} />
          <Btn title="Excel" icon="download" variant="ghost" onPress={() => exportCSV('yetkazib-beruvchilar', ['Nomi', 'Kategoriya', 'Telefon', 'Jami', 'Qarz', 'Holat', 'Shartnoma'], d.suppliers.map((s) => [s.name, s.category, s.phone, s.totalSupplied, s.debt, ST[s.status][0], s.contract]))} />
          <Btn title="PDF" icon="file-pdf-box" variant="ghost" onPress={printPage} />
        </>} />
      <Grid min={200}>
        <StatCard icon="account-group-outline" color={t.blue} label="Jami yetkazib beruvchi" value={`${d.suppliers.length} ta`} />
        <StatCard icon="cube-outline" color={t.green} label="Jami yetkazib olingan tovar" value={som(total)} />
        <StatCard icon="truck-fast-outline" color={t.primary2} label="Bu oyda yetkazib berish" value={`${monthCount} ta partiya`} />
        <StatCard icon="wallet-outline" color={t.yellow} label="Yetkazib beruvchilarga qarz" value={som(debt)} onPress={() => setTab('debt')} />
        <StatCard icon="clock-alert-outline" color={t.red} label="Muddati o'tgan qarz" value={som(odDebt)} onPress={() => setTab('od')} />
      </Grid>
      <Grid min={280}>
        <Card title="Yetkazib olish dinamikasi" basis={340}>
          <LineChart height={190} labels={ms.map((m) => m.label)} series={[{ name: 'Yetkazib olish', data: dyn, color: t.primary2, area: true }]} />
        </Card>
        <Card title="Yetkazib beruvchilar bo'yicha ulush" basis={340}>
          <DonutLegend size={130} center={short(total)} centerSub="so'm" showValue={false}
            data={[...share.slice(0, 4).map((s, i) => ({ label: s.name, value: s.totalSupplied, color: COLORS[i] })), { label: 'Boshqalar', value: sumBy(share.slice(4), (s) => s.totalSupplied), color: '#94A3B8' }]} />
        </Card>
        <Card title="Hamkorlik holati" basis={240}>
          {(['faol', 'vaqtincha', 'nofaol'] as const).map((k) => (
            <KV key={k} icon={k === 'faol' ? 'check' : k === 'vaqtincha' ? 'clock-outline' : 'close'} color={ST[k][1]} k={`${ST[k][0]} yetkazib beruvchilar`} v={`${d.suppliers.filter((s) => s.status === k).length} ta`} />
          ))}
        </Card>
      </Grid>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <Pills value={tab} onChange={setTab} items={[{ key: 'all', label: `Barcha (${d.suppliers.length})` }, { key: 'debt', label: `Qarzdorlar (${d.suppliers.filter((s) => s.debt > 0).length})` }, { key: 'od', label: `Muddati o'tgan (${d.suppliers.filter(od).length})`, color: t.red }]} style={{ flexGrow: 0 }} />
        <Input value={q} onChangeText={setQ} placeholder="Yetkazib beruvchi nomini qidirish..." icon="magnify" style={{ flex: 1, minWidth: 200 }} />
      </View>
      <Grid min={300}>
        <Card basis={620} grow={2.4}>
          <Table columns={cols} data={pg.slice} startIndex={pg.offset} rowKey={(s) => s.id} selectedKey={cur?.id} onRowPress={(s) => setSel(s.id)} minWidth={1000} />
          <View style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T sub size={12.5}>Jami: {rows.length} ta yetkazib beruvchi</T><Pager page={pg.page} pages={pg.pages} onChange={pg.setPage} />
          </View>
        </Card>
        <View style={{ gap: 14 }} {...({ basis: 300 } as any)}>
          {cur && (
            <Card title="Tanlangan yetkazib beruvchi">
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 8 }}>
                <IconBox icon="storefront" color={t.primary} size={44} />
                <T w="800" size={15} style={{ flex: 1 }}>{cur.name}</T>
                <Badge text={ST[cur.status][0]} color={ST[cur.status][1]} solid />
              </View>
              <KV icon="phone-outline" k={cur.phone} v="" />
              <KV icon="map-marker-outline" k={cur.address} v="" />
              <KV icon="file-document-outline" k={`Shartnoma: № ${cur.contract}`} v="" />
              <KV icon="calendar" k={`Hamkorlik: ${fmtDate(cur.since)}`} v="" />
              <KV icon="truck-fast-outline" k={`Yetkazish: ${cur.leadDays ?? 1} kunda${cur.deliveryDays?.length ? ` (${cur.deliveryDays.length} kun/hafta)` : ', har kuni'}${cur.minOrder ? ` · min ${som(cur.minOrder)}` : ''}`} v="" />
              <KV icon="calendar-check-outline" k={`Bugun buyurtma bersangiz: ~${fmtD(expectedDelivery(cur))}`} v="" />
              <KV k="Qarz qoldig'i" v={som(cur.debt)} color={cur.debt ? t.red : t.green} bold />
              <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderColor: t.border, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <T w="700" size={13}>Agentlar</T>
                  <Pressable onPress={() => nav.navigate('agents', { supplierId: cur.id })}><T size={12.5} color={t.primary2}>+ Agent qo'shish</T></Pressable>
                </View>
                {(d.agents || []).filter((a) => a.supplierId === cur.id).map((a) => (
                  <Pressable key={a.id} onPress={() => nav.navigate('agents', { tab: 'agents' })} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Icon name="account-tie" size={18} color={a.active ? t.primary2 : t.muted} />
                    <T size={13} style={{ flex: 1 }} numberOfLines={1}>{a.name}</T>
                    <T size={12} sub>{a.phone}</T>
                  </Pressable>
                ))}
                {!(d.agents || []).some((a) => a.supplierId === cur.id) && <T sub size={12}>Agent biriktirilmagan — kam qoldiq haqida xabar yuborilmaydi.</T>}
                {(() => { const api = supApis.list.find((x) => x.supplierId === cur.id); return (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                    <Icon name="cloud-sync-outline" size={18} color={api?.enabled ? t.green : t.muted} />
                    <T size={12.5} style={{ flex: 1 }}>{api?.enabled ? "Kompaniya tizimiga ulangan — buyurtmalar API orqali ham boradi" : "Kompaniya tizimi (API) ulanmagan"}</T>
                    <Btn small title={api ? 'Sozlash' : 'Ulash'} icon="api" variant="soft" onPress={() => setApiFor(cur.id)} />
                  </View>); })()}
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <Btn small title="Buyurtma berish" icon="cart-arrow-right" variant="success" onPress={() => setOrderFor(cur.id)} />
                <Btn small title={`Katalog (${cur.catalog?.length || 0})`} icon="format-list-bulleted" variant="soft" onPress={() => setCatFor(cur.id)} />
                <Btn small title="Yangi xarid" icon="cart-plus" variant="ghost" onPress={() => setBuy(cur.id)} />
                <Btn small title="Qarzni to'lash" icon="cash-minus" variant="success" disabled={!cur.debt} onPress={() => setPay(cur)} />
              </View>
            </Card>
          )}
          <Card title="So'nggi yetkazib berishlar">
            {recent.map((p) => (
              <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                <Icon name="package-variant-closed" size={20} color={t.yellow} />
                <T size={13} style={{ flex: 1 }} numberOfLines={1}>{name(p.supplierId)}</T>
                <T size={12} sub>{fmtDate(p.t)}</T>
                <Badge text={som(p.total)} color={t.green} />
              </View>
            ))}
          </Card>
        </View>
      </Grid>
      <FormModal visible={!!form} title={form === 'new' ? 'Yangi yetkazib beruvchi' : 'Tahrirlash'} onClose={() => setForm(null)} onSubmit={save}
        initial={form && form !== 'new' ? form : { status: 'faol' }}
        fields={[
          { key: 'name', label: 'Nomi', required: true }, { key: 'category', label: 'Kategoriya', half: true, required: true }, { key: 'phone', label: 'Telefon', type: 'phone', half: true },
          { key: 'address', label: 'Manzil', half: true }, { key: 'contract', label: 'Shartnoma raqami', half: true },
          ...(form !== 'new' ? [{ key: 'status', label: 'Holat', type: 'select' as const, options: [{ value: 'faol', label: 'Faol' }, { value: 'vaqtincha', label: "Vaqtincha to'xtatilgan" }, { value: 'nofaol', label: 'Nofaol' }] }] : []),
        ]} />
      <FormModal visible={!!pay} title="Qarzni to'lash" subtitle={pay ? `${pay.name} · qarz: ${som(pay.debt)}` : ''} onClose={() => setPay(null)} initial={{ amount: pay?.debt }}
        onSubmit={(v) => {
          if (!pay) return;
          if (v.amount > pay.debt) return "Summa qarzdan oshmasligi kerak";
          set((x) => ({
            ...x,
            suppliers: x.suppliers.map((s) => (s.id === pay.id ? { ...s, debt: s.debt - v.amount, due: s.debt - v.amount > 0 ? s.due : null } : s)),
            reminders: x.reminders.map((r) => (r.kind === 'tolash' && r.title.includes(pay.name.split(' ')[0]) ? { ...r, done: true } : r)),
          }));
          ui.toast(`${pay.name} ga ${som(v.amount)} to'landi`);
          setPay(null);
        }}
        fields={[{ key: 'amount', label: 'Summa', type: 'money', required: true }]} />
      <PurchaseModal visible={!!buy} onClose={() => setBuy(null)} supplierId={buy || undefined} />
      {catFor && <CatalogSheet supplierId={catFor} onClose={() => setCatFor(null)} onOrder={() => { const id = catFor; setCatFor(null); setOrderFor(id); }} />}
      {orderFor !== null && <OrderSheet supplierId={orderFor || undefined} onClose={() => setOrderFor(null)} onDone={() => nav.navigate('agents', { tab: 'orders' })} />}
      {apiFor && <SupplierApiSheet supplierId={apiFor} name={d.suppliers.find((x) => x.id === apiFor)?.name || ''} current={supApis.list.find((x) => x.supplierId === apiFor)} onClose={() => setApiFor(null)} onSaved={supApis.load} />}
    </Screen>
  );
}
