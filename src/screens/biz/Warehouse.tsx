import { OrderSheet } from './SupplierOrder';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, FormModal, Grid, Icon, Input, PageHeader, Pager, Pills, Screen, StatCard, T, Table, Tip, useUI, usePaged } from '../../components/ui';
import { DonutLegend, HBar, Legend, LineChart } from '../../components/charts';
import { DAY, buckets, exportCSV, fmt, fmtDate, som, sumBy, uid } from '../../utils';
import { ZONES, ZONE_NAMES } from '../../seed';
import { STATUS_META, statusOf, stockOf, useMetrics } from './metrics';
import { Product } from '../../types';

type Op = 'kirim' | 'chiqim' | 'kochirish' | 'inventar' | null;

export function Warehouse() {
  const t = useTheme();
  const ui = useUI();
  const { d, set, ctx, nav, period } = useMetrics();
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [op, setOp] = useState<Op>(null);
  const [ordering, setOrdering] = useState(false);
  const sid = nav.storeId;
  const now = Date.now();

  const sold30 = useMemo(() => {
    const m: Record<string, number> = {};
    ctx.salesIn(now - 30 * DAY, now).forEach((s) => s.items.forEach((i) => (m[i.p] = (m[i.p] || 0) + i.q)));
    return m;
  }, [ctx]);
  const isPassive = (p: Product) => (sold30[p.id] || 0) < 15 && stockOf(p, sid) > 0;
  const value = sumBy(d.products, (p) => stockOf(p, sid) * p.buy);
  const units = sumBy(d.products, (p) => stockOf(p, sid));
  const cogs30 = ctx.cogsOf(ctx.salesIn(now - 30 * DAY, now));
  const turnover = value ? (cogs30 / value) * 100 : 0;
  const cnt = { ok: 0, low: 0, out: 0, expired: 0 } as Record<string, number>;
  d.products.forEach((p) => cnt[statusOf(p, sid)]++);
  const passive = d.products.filter(isPassive);

  const bs = useMemo(() => buckets(period.from, period.to), [period]);
  const kirim = bs.map((b) => sumBy(ctx.purIn(b.from, b.to), (p) => p.total));
  const chiqim = bs.map((b) => ctx.cogsOf(ctx.salesIn(b.from, b.to)));
  const zoneVal = ZONES.map((z) => ({ z, v: sumBy(d.products.filter((p) => p.zone === z), (p) => stockOf(p, sid)) }));
  const zoneTotal = Math.max(1, sumBy(zoneVal, (x) => x.v));

  const rows = d.products.filter((p) => {
    const s = statusOf(p, sid);
    if (q && !p.name.toLowerCase().includes(q.toLowerCase()) && !p.barcode.includes(q)) return false;
    if (tab === 'all') return true;
    if (tab === 'passive') return isPassive(p);
    return s === tab;
  });
  const pg = usePaged(rows, 10);

  const storeKey = sid === 'all' ? d.stores[0].id : sid;
  const prodOpts = d.products.map((p) => ({ value: p.id, label: `${p.icon} ${p.name} (${stockOf(p, storeKey)} ${p.unit})` }));
  const storeOpts = d.stores.map((s) => ({ value: s.id, label: s.name }));

  const doOp = (v: Record<string, any>) => {
    const p = d.products.find((x) => x.id === v.product);
    if (!p) return 'Mahsulotni tanlang';
    const qty = Number(v.qty) || 0;
    const st = v.store || storeKey;
    if (op !== 'inventar' && qty <= 0) return "Miqdor 0 dan katta bo'lishi kerak";
    const cur = p.stock[st] || 0;
    if ((op === 'chiqim' || op === 'kochirish') && qty > cur) return `Omborda faqat ${cur} ${p.unit} bor`;
    if (op === 'kochirish' && v.to === st) return "Boshqa do'konni tanlang";
    set((x) => {
      const products = x.products.map((y) => {
        if (y.id !== p.id) return y;
        const stock = { ...y.stock };
        if (op === 'kirim') stock[st] = cur + qty;
        if (op === 'chiqim') stock[st] = cur - qty;
        if (op === 'inventar') stock[st] = qty;
        if (op === 'kochirish') { stock[st] = cur - qty; stock[v.to] = (stock[v.to] || 0) + qty; }
        return { ...y, stock };
      });
      const purchases = op === 'kirim' && v.supplier
        ? [...x.purchases, { id: uid(), s: st, t: Date.now(), supplierId: v.supplier, items: [{ p: p.id, q: qty, pr: p.buy }], total: qty * p.buy, paid: qty * p.buy, status: 'qabul' as const }]
        : x.purchases;
      const expenses = op === 'chiqim' && v.reason === 'Yaroqsiz / shikastlangan'
        ? [...x.expenses, { id: uid(), s: st, name: `Hisobdan chiqarish: ${p.name}`, category: 'Boshqa', t: Date.now(), amount: qty * p.buy, pay: 'naqd' as const, note: v.reason }]
        : x.expenses;
      return { ...x, products, purchases, expenses };
    });
    ui.toast({ kirim: 'Kirim qabul qilindi', chiqim: 'Chiqim rasmiylashtirildi', kochirish: "Mahsulot ko'chirildi", inventar: 'Qoldiq yangilandi' }[op!] + `: ${p.name}`);
    setOp(null);
  };

  const opFields: Record<string, any[]> = {
    kirim: [{ key: 'store', label: "Do'kon", type: 'select', options: storeOpts, half: true }, { key: 'product', label: 'Mahsulot', type: 'select', options: prodOpts, half: true },
      { key: 'qty', label: 'Miqdor', type: 'number', required: true, half: true }, { key: 'supplier', label: 'Yetkazib beruvchi (ixtiyoriy)', type: 'select', half: true, options: [{ value: '', label: '— Yo\'q —' }, ...d.suppliers.map((s) => ({ value: s.id, label: s.name }))] }],
    chiqim: [{ key: 'store', label: "Do'kon", type: 'select', options: storeOpts, half: true }, { key: 'product', label: 'Mahsulot', type: 'select', options: prodOpts, half: true },
      { key: 'qty', label: 'Miqdor', type: 'number', required: true, half: true }, { key: 'reason', label: 'Sabab', type: 'select', half: true, options: ['Yaroqsiz / shikastlangan', 'Ichki ehtiyoj', 'Qaytarish (yetkazib beruvchiga)', 'Boshqa'].map((x) => ({ value: x, label: x })) }],
    kochirish: [{ key: 'store', label: "Qayerdan", type: 'select', options: storeOpts, half: true }, { key: 'to', label: 'Qayerga', type: 'select', options: storeOpts, half: true },
      { key: 'product', label: 'Mahsulot', type: 'select', options: prodOpts }, { key: 'qty', label: 'Miqdor', type: 'number', required: true }],
    inventar: [{ key: 'store', label: "Do'kon", type: 'select', options: storeOpts, half: true }, { key: 'product', label: 'Mahsulot', type: 'select', options: prodOpts, half: true },
      { key: 'qty', label: 'Haqiqiy qoldiq (sanalgan)', type: 'number', required: true }],
  };

  const cols = [
    { key: 'i', title: '#', width: 36, render: (_: Product, i: number) => String(i + 1) },
    { key: 'n', title: 'Mahsulot nomi', flex: 2, render: (p: Product) => <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><T size={20}>{p.icon}</T><T size={13} w="600" numberOfLines={1} style={{ flexShrink: 1 }}>{p.name}</T></View> },
    { key: 'c', title: 'Kategoriya', flex: 1.2, render: (p: Product) => p.category },
    { key: 'q', title: 'Qoldiq', flex: 0.9, render: (p: Product) => { const s = statusOf(p, sid); return <Badge text={`${stockOf(p, sid)} ${p.unit}`} color={s === 'ok' ? t.green : STATUS_META[s].color} />; } },
    { key: 'm', title: 'Minimal qoldiq', flex: 0.9, render: (p: Product) => `${p.min} ${p.unit}` },
    { key: 's', title: 'Holat', flex: 1.1, render: (p: Product) => { const m = STATUS_META[statusOf(p, sid)]; return <Badge text={m.label} color={m.color} icon={m.icon} />; } },
    { key: 'e', title: 'Yaroqlilik', flex: 1, render: (p: Product) => p.expiry ? fmtDate(p.expiry) : '—' },
    { key: 'z', title: 'Zona', width: 60, render: (p: Product) => <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: t.blue }}><T size={11.5} w="800" color="#fff">{p.zone}</T></View> },
    { key: 'v', title: "Qiymat (so'm)", flex: 1.1, align: 'right' as const, render: (p: Product) => fmt(stockOf(p, sid) * p.buy) },
  ];

  const low = d.products.filter((p) => ['low', 'out'].includes(statusOf(p, sid)));
  return (
    <Screen>
      <PageHeader icon="layers-outline" title="Ombor" subtitle="Mahsulotlar qoldig'i, kirim-chiqim, joylashuvi va aylanishini nazorat qiling." />
      <Grid min={200}>
        <StatCard icon="cube-outline" color={t.green} label="Jami zaxira" value={`${fmt(units)} birlik`} />
        <StatCard icon="layers-outline" color={t.blue} label="Ombor qiymati" value={som(value)} />
        <StatCard icon="sync" color={t.primary2} label="Oylik aylanma" value={`${turnover.toFixed(1)}%`} sub="tannarx / zaxira" />
        <StatCard icon="alert-outline" color={t.yellow} label="Kam qolgan" value={`${cnt.low} tur`} onPress={() => setTab('low')} />
        <StatCard icon="close" color={t.red} label="Tugagan" value={`${cnt.out} tur`} onPress={() => setTab('out')} />
        <StatCard icon="calendar-remove" color={t.pink} label="Muddat o'tgan" value={`${cnt.expired} tur`} onPress={() => setTab('expired')} />
        <StatCard icon="chart-line-variant" color={t.indigo} label="Passiv mahsulot" value={`${passive.length} tur`} onPress={() => setTab('passive')} />
      </Grid>
      <Grid min={280}>
        <Card title="Ombor dinamikasi" basis={420} grow={1.6} right={<Legend items={[{ name: 'Kirim', color: t.primary2 }, { name: 'Chiqim', color: t.blue }]} />}>
          <LineChart height={210} labels={bs.map((b) => b.label)} showLastPills={false}
            series={[{ name: 'Kirim', data: kirim, color: t.primary2, area: true }, { name: 'Chiqim (tannarx)', data: chiqim, color: t.blue, area: true }]} />
        </Card>
        <Card title="Mahsulotlar holati" basis={300}>
          <DonutLegend size={130} center={String(d.products.length)} centerSub="tur" showValue={false}
            data={[...(['ok', 'low', 'out', 'expired'] as const).map((k) => ({ label: STATUS_META[k].label, value: cnt[k], color: STATUS_META[k].color })), { label: 'Passiv', value: passive.length, color: t.blue }]} />
        </Card>
        <Card title="Ombor joylashuvi (zona)" basis={280}>
          {zoneVal.map(({ z, v }) => (
            <View key={z} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 34, paddingVertical: 4, borderRadius: 6, backgroundColor: t.blue, alignItems: 'center' }}><T size={11.5} w="800" color="#fff">{z}</T></View>
              <View style={{ flex: 1 }}><HBar label={ZONE_NAMES[z]} value={v} max={zoneTotal} color={t.primary2} right={`${Math.round((v / zoneTotal) * 100)}%`} /></View>
            </View>
          ))}
        </Card>
      </Grid>
      <Pills value={tab} onChange={setTab} items={[
        { key: 'all', label: 'Barcha mahsulotlar' }, { key: 'low', label: `Kam qolgan (${cnt.low})` }, { key: 'out', label: `Tugagan (${cnt.out})` },
        { key: 'expired', label: `Muddat o'tgan (${cnt.expired})` }, { key: 'passive', label: `Passiv (${passive.length})` },
      ]} />
      <Grid min={300}>
        <Card basis={640} grow={3}>
          <Input value={q} onChangeText={setQ} placeholder="Mahsulot nomi, shtrix-kod..." icon="magnify" style={{ marginBottom: 10 }} />
          <Table columns={cols} data={pg.slice} startIndex={pg.offset} minWidth={900} rowKey={(p) => p.id} />
          <View style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <T sub size={12.5}>Jami: {rows.length} mahsulot</T><Pager page={pg.page} pages={pg.pages} onChange={pg.setPage} />
          </View>
        </Card>
        <View style={{ gap: 14 }} {...({ basis: 300 } as any)}>
          <Card title="Tezkor amallar">
            <Grid min={90} gap={8}>
              {([['download', 'Kirim', '(Qabul qilish)', t.green, 'kirim'], ['upload', 'Chiqim', '(Berish)', t.primary, 'chiqim'], ['swap-horizontal', "Ko'chirish", '(Zona/do\'kon)', t.blue, 'kochirish'],
                ['barcode-scan', 'Inventarizatsiya', '(Hisoblash)', t.primary2, 'inventar'], ['pencil-box-outline', 'Qoldiqni tuzatish', '(Korreksiya)', t.indigo, 'inventar'], ['file-document-outline', 'Ombor hisoboti', '(Excel)', t.pink, 'report']] as const).map(([i, l, s, c, k]) => (
                <Pressable key={l} onPress={() => k === 'report'
                  ? exportCSV('ombor-hisoboti', ['Mahsulot', 'Kategoriya', 'Zona', 'Qoldiq', 'Minimal', 'Holat', 'Qiymat'], d.products.map((p) => [p.name, p.category, p.zone, stockOf(p, sid), p.min, STATUS_META[statusOf(p, sid)].label, stockOf(p, sid) * p.buy]))
                  : setOp(k as Op)}
                  style={{ padding: 10, borderRadius: 12, alignItems: 'center', gap: 4, backgroundColor: alpha(c, 0.15), borderWidth: 1, borderColor: alpha(c, 0.45), minHeight: 84, justifyContent: 'center' }}>
                  <Icon name={i} size={22} color={c} /><T size={12} w="700" center>{l}</T><T size={10.5} sub center>{s}</T>
                </Pressable>
              ))}
            </Grid>
          </Card>
          <Tip title="AI tavsiya" icon="robot-outline"
            text={low.length ? `${low.length} ta mahsulot bo'yicha zaxirani to'ldirish tavsiya etiladi: ${low.slice(0, 3).map((p) => p.name).join(', ')}${low.length > 3 ? '…' : ''}.` : "Barcha mahsulotlar zaxirasi yetarli. Ajoyib!"}
            action={low.length ? <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}><Btn small title="Buyurtma berish" icon="cart-arrow-right" variant="success" onPress={() => setOrdering(true)} /><Btn small title="Agentga buyurtma" icon="account-tie" variant="soft" onPress={() => nav.navigate('agents', { tab: 'need' })} /><Btn small title="Kirim" icon="download" onPress={() => setOp('kirim')} /></View> : undefined} />
        </View>
      </Grid>
      <FormModal visible={!!op} onClose={() => setOp(null)} onSubmit={doOp}
        title={{ kirim: 'Kirim (qabul qilish)', chiqim: 'Chiqim (hisobdan chiqarish)', kochirish: "Do'konlar orasida ko'chirish", inventar: 'Inventarizatsiya / qoldiqni tuzatish' }[op || 'kirim']}
        initial={{ store: storeKey, to: d.stores.find((s) => s.id !== storeKey)?.id, product: (low[0] || d.products[0])?.id, supplier: '' }}
        fields={op ? opFields[op] : []} />
      {ordering && <OrderSheet onClose={() => setOrdering(false)} onDone={() => nav.navigate('agents', { tab: 'orders' })} />}
    </Screen>
  );
}
