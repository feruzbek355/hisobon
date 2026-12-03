import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, Grid, Icon, Input, PageHeader, Pager, Screen, Select, Sheet, StatCard, T, Table, useUI, usePaged } from '../../components/ui';
import { BarChart, DonutLegend, HBar, Legend } from '../../components/charts';
import { DAY, buckets, exportCSV, fmt, fmtDate, groupSum, pctChange, short, som, startOfMonth, sumBy, uid } from '../../utils';
import { CAT_COLOR, storeName, useMetrics } from './metrics';
import { Purchase } from '../../types';
import { OrderSheet } from './SupplierOrder';

const COLORS = ['#8B5CF6', '#3B82F6', '#22C55E', '#F59E0B', '#EC4899', '#06B6D4', '#94A3B8'];

export function PurchaseModal({ visible, onClose, supplierId }: { visible: boolean; onClose: () => void; supplierId?: string }) {
  const t = useTheme();
  const ui = useUI();
  const { d, set, nav } = useMetrics();
  const [sup, setSup] = useState('');
  const [store, setStore] = useState('');
  const [lines, setLines] = useState<{ p: string; q: string; pr: string }[]>([]);
  const [paid, setPaid] = useState('');
  useEffect(() => {
    if (!visible) return;
    setSup(supplierId || d.suppliers[0]?.id || '');
    setStore(nav.storeId === 'all' ? d.stores[0]?.id : nav.storeId);
    setLines([{ p: d.products[0]?.id || '', q: '10', pr: String(d.products[0]?.buy || 0) }]);
    setPaid('');
  }, [visible]);
  const total = sumBy(lines, (l) => (Number(l.q) || 0) * (Number(l.pr) || 0));
  const paidN = paid === '' ? total : Math.min(total, Number(paid) || 0);
  const save = () => {
    if (!sup) return ui.toast('Yetkazib beruvchini tanlang', 'err');
    const items = lines.filter((l) => l.p && Number(l.q) > 0).map((l) => ({ p: l.p, q: Number(l.q), pr: Number(l.pr) || 0 }));
    if (!items.length) return ui.toast("Kamida bitta mahsulot qo'shing", 'err');
    const pu: Purchase = { id: uid(), s: store, t: Date.now(), supplierId: sup, items, total, paid: paidN, status: 'qabul' };
    set((x) => ({
      ...x,
      purchases: [...x.purchases, pu],
      products: x.products.map((p) => {
        const it = items.filter((i) => i.p === p.id);
        if (!it.length) return p;
        const q = sumBy(it, (i) => i.q);
        return { ...p, buy: it[it.length - 1].pr || p.buy, stock: { ...p.stock, [store]: (p.stock[store] || 0) + q } };
      }),
      suppliers: x.suppliers.map((s) => s.id === sup ? { ...s, totalSupplied: s.totalSupplied + total, debt: s.debt + (total - paidN), due: total > paidN ? (s.due || Date.now() + 14 * DAY) : s.due } : s),
    }));
    ui.toast(`Xarid saqlandi: ${som(total)}. Omborga ${sumBy(items, (i) => i.q)} birlik qo'shildi`);
    onClose();
  };
  const upd = (i: number, k: 'p' | 'q' | 'pr', v: string) => setLines((ls) => ls.map((l, j) => {
    if (j !== i) return l;
    const n = { ...l, [k]: v };
    if (k === 'p') n.pr = String(d.products.find((p) => p.id === v)?.buy || 0);
    return n;
  }));
  return (
    <Sheet visible={visible} onClose={onClose} title="Yangi xarid" subtitle="Yetkazib beruvchidan tovar qabul qilish" width={760}
      footer={<><Btn title="Bekor qilish" variant="ghost" onPress={onClose} /><Btn title="Xaridni saqlash" icon="check" onPress={save} /></>}>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Select label="Yetkazib beruvchi" value={sup} onChange={setSup} options={d.suppliers.map((s) => ({ value: s.id, label: s.name }))} style={{ flex: 1, minWidth: 220 }} />
        <Select label="Do'kon (ombor)" value={store} onChange={setStore} options={d.stores.map((s) => ({ value: s.id, label: s.name }))} style={{ flex: 1, minWidth: 200 }} />
      </View>
      <T w="700" style={{ marginTop: 14, marginBottom: 8 }}>Mahsulotlar</T>
      {lines.map((l, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', marginBottom: 8, flexWrap: 'wrap' }}>
          <Select value={l.p} onChange={(v) => upd(i, 'p', v)} options={d.products.map((p) => ({ value: p.id, label: `${p.icon} ${p.name}` }))} style={{ flex: 2, minWidth: 200 }} compact />
          <Input value={l.q} onChangeText={(v) => upd(i, 'q', v.replace(/\D/g, ''))} placeholder="Miqdor" keyboardType="numeric" style={{ width: 90 }} />
          <Input value={l.pr} onChangeText={(v) => upd(i, 'pr', v.replace(/\D/g, ''))} placeholder="Narx" keyboardType="numeric" style={{ width: 120 }} />
          <T w="700" style={{ width: 110, textAlign: 'right', paddingBottom: 12 }}>{fmt((Number(l.q) || 0) * (Number(l.pr) || 0))}</T>
          <Pressable onPress={() => setLines(lines.filter((_, j) => j !== i))} style={{ padding: 10 }}><Icon name="delete-outline" size={20} color={t.red} /></Pressable>
        </View>
      ))}
      <Btn small title="Qator qo'shish" icon="plus" variant="soft" style={{ alignSelf: 'flex-start' }} onPress={() => setLines([...lines, { p: d.products[0].id, q: '10', pr: String(d.products[0].buy) }])} />
      <View style={{ marginTop: 16, padding: 14, borderRadius: 12, backgroundColor: alpha(t.primary, 0.1), gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="600">Jami summa:</T><T w="800" size={18} color={t.primary2}>{som(total)}</T></View>
        <Input label="To'langan summa (bo'sh = to'liq)" value={paid} onChangeText={(v) => setPaid(v.replace(/\D/g, ''))} keyboardType="numeric" placeholder={fmt(total)} />
        {total - paidN > 0 && <T color={t.yellow} size={13}>Yetkazib beruvchiga qarz: {som(total - paidN)}</T>}
      </View>
    </Sheet>
  );
}

export function Purchases() {
  const t = useTheme();
  const { d, ctx, nav, period } = useMetrics();
  const [open, setOpen] = useState(nav.params.action === 'add');
  const [all, setAll] = useState(false);
  const [view, setView] = useState<Purchase | null>(null);
  const [ordering, setOrdering] = useState(false);
  useEffect(() => nav.clearParams(), []);
  const now = Date.now();
  const list = useMemo(() => ctx.purIn(period.from, period.to).sort((a, b) => b.t - a.t), [ctx, period]);
  const prevList = ctx.purIn(period.from - (period.to - period.from + 1), period.from - 1);
  const total = sumBy(list, (p) => p.total);
  const prevTotal = sumBy(prevList, (p) => p.total);
  const ms = startOfMonth(now);
  const month = ctx.purIn(ms, now);
  const prevMonth = ctx.purIn(startOfMonth(now, -1), ms - 1);
  const bs = useMemo(() => buckets(period.from, period.to), [period]);
  const bySum = bs.map((b) => sumBy(ctx.purIn(b.from, b.to), (p) => p.total));
  const byCnt = bs.map((b) => ctx.purIn(b.from, b.to).length);
  const supName = (id: string) => d.suppliers.find((s) => s.id === id)?.name || '—';
  const bySup = Object.entries(groupSum(list, (p) => p.supplierId, (p) => p.total)).sort((a, b) => b[1] - a[1]);
  const byCat = Object.entries(groupSum(list.flatMap((p) => p.items), (i) => ctx.pmap[i.p]?.category || 'Boshqa', (i) => i.q * i.pr)).sort((a, b) => b[1] - a[1]);
  const pg = usePaged(list, 10);
  const units = sumBy(list.filter((p) => p.t >= now - DAY), (p) => sumBy(p.items, (i) => i.q));

  const cols = [
    { key: 'id', title: '#', width: 80, render: (p: Purchase) => `X-${p.id.slice(-4).toUpperCase()}` },
    { key: 't', title: 'Sana', flex: 0.9, render: (p: Purchase) => fmtDate(p.t) },
    { key: 's', title: 'Yetkazib beruvchi', flex: 1.5, render: (p: Purchase) => <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="truck-outline" size={18} color={t.primary2} /><T size={13} numberOfLines={1}>{supName(p.supplierId)}</T></View> },
    ...(nav.storeId === 'all' ? [{ key: 'st', title: "Do'kon", flex: 1.1, render: (p: Purchase) => storeName(d, p.s) }] : []),
    { key: 'n', title: 'Tovarlar (soni)', flex: 1.2, render: (p: Purchase) => `${p.items.length} ta tur (${sumBy(p.items, (i) => i.q)} ta)` },
    { key: 'sum', title: 'Jami summa', flex: 1, render: (p: Purchase) => <T w="700" size={13}>{som(p.total)}</T> },
    { key: 'h', title: 'Holat', flex: 1, render: (p: Purchase) => p.paid < p.total ? <Badge text="Qarz bilan" color={t.yellow} icon="clock-outline" /> : <Badge text="Qabul qilingan" color={t.green} icon="check" /> },
  ];

  return (
    <Screen>
      <PageHeader icon="basket-outline" title="Xaridlar" subtitle="Yetkazib beruvchilardan tovar xaridlarini nazorat qilish"
        actions={<>
          <Btn title="Yetkazib beruvchidan buyurtma" icon="cart-arrow-right" variant="success" onPress={() => setOrdering(true)} />
          <Btn title="Xaridni kiritish" icon="plus" variant="soft" onPress={() => setOpen(true)} />
          <Btn title="Excel/PDF export" icon="download" variant="ghost" onPress={() => exportCSV('xaridlar', ['Sana', 'Yetkazib beruvchi', "Do'kon", 'Tovarlar', 'Summa', "To'langan"], list.map((p) => [fmtDate(p.t), supName(p.supplierId), storeName(d, p.s), p.items.length, p.total, p.paid]))} />
        </>} />
      <Grid min={210}>
        <StatCard icon="cube-outline" color={t.primary2} label="Jami xarid (davr)" value={som(total)} delta={pctChange(total, prevTotal)} invert />
        <StatCard icon="cart-outline" color={t.green} label="Xaridlar soni" value={`${list.length} ta`} delta={pctChange(list.length, prevList.length)} />
        <StatCard icon="package-variant" color={t.blue} label="Oylik jami xarid" value={som(sumBy(month, (p) => p.total))} delta={pctChange(sumBy(month, (p) => p.total), sumBy(prevMonth, (p) => p.total))} invert />
        <StatCard icon="truck-outline" color={t.pink} label="Yetkazib beruvchilar" value={`${d.suppliers.length} ta`} sub={<Pressable onPress={() => nav.navigate('suppliers')}><T size={12} color={t.primary2} style={{ marginTop: 4 }}>Ro'yxatni ko'rish →</T></Pressable>} />
      </Grid>
      <Grid min={300}>
        <Card title="Xaridlar dinamikasi" basis={480} grow={2} right={<Legend items={[{ name: 'Xarid summasi', color: t.primary2 }, { name: 'Xaridlar soni', color: t.violet }]} />}>
          <BarChart labels={bs.map((b) => b.label)} series={[{ name: 'Xarid summasi', data: bySum, color: t.primary2 }]} />
          <T sub size={11.5} style={{ marginTop: 4 }}>Davr bo'yicha xaridlar soni: {sumBy(byCnt, (x) => x)} ta</T>
        </Card>
        <Card title="Xarid manbalari" basis={320}>
          <DonutLegend size={140} center={short(total)} centerSub="so'm" format={som}
            data={bySup.slice(0, 5).map(([id, v], i) => ({ label: supName(id), value: v, color: COLORS[i] }))} />
        </Card>
      </Grid>
      <Grid min={300}>
        <Card title="So'nggi xaridlar" basis={560} grow={2} right={<Btn small variant="ghost" title={all ? 'Qisqartirish' : "Barchasini ko'rish"} iconRight="arrow-right" onPress={() => setAll(!all)} />}>
          <Table columns={cols} data={all ? pg.slice : list.slice(0, 6)} rowKey={(p) => p.id} onRowPress={setView} minWidth={760} />
          {all && <View style={{ marginTop: 10, alignItems: 'flex-end' }}><Pager page={pg.page} pages={pg.pages} onChange={pg.setPage} /></View>}
        </Card>
        <View style={{ gap: 14 }} {...({ basis: 300 } as any)}>
          <Card title="Xarid bo'yicha tahlil">
            {byCat.map(([c, v]) => <HBar key={c} label={c} value={v} max={total} color={CAT_COLOR[c] || t.primary} right={`${((v / Math.max(1, total)) * 100).toFixed(0)}%`} sub={som(v)} />)}
          </Card>
          <Card title="Omborga ta'siri" icon="cube-scan" iconColor={t.green}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <T sub size={13}>Oxirgi 24 soatdagi xaridlar natijasida ombor qoldig'i:</T>
              <Badge text={`+${fmt(units)} ta`} color={t.green} solid />
            </View>
          </Card>
        </View>
      </Grid>
      <PurchaseModal visible={open} onClose={() => setOpen(false)} />
      {ordering && <OrderSheet onClose={() => setOrdering(false)} onDone={() => nav.navigate('agents', { tab: 'orders' })} />}
      <Sheet visible={!!view} onClose={() => setView(null)} title="Xarid tafsilotlari" subtitle={view ? `${supName(view.supplierId)} · ${fmtDate(view.t)}` : ''} width={480}>
        {view && <>
          {view.items.map((i) => (
            <View key={i.p} style={{ flexDirection: 'row', gap: 10, paddingVertical: 6, alignItems: 'center' }}>
              <T size={20}>{ctx.pmap[i.p]?.icon}</T><T style={{ flex: 1 }}>{ctx.pmap[i.p]?.name}</T><T sub>{i.q} x {fmt(i.pr)}</T><T w="700">{fmt(i.q * i.pr)}</T>
            </View>
          ))}
          <View style={{ borderTopWidth: 1, borderColor: t.border, marginTop: 10, paddingTop: 10, gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>Jami</T><T w="800">{som(view.total)}</T></View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T sub>To'langan</T><T>{som(view.paid)}</T></View>
          </View>
        </>}
      </Sheet>
    </Screen>
  );
}
