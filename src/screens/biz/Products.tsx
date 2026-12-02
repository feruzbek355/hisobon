import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, FormModal, Grid, Icon, Input, PageHeader, Pager, Progress, RankDot, Screen, Select, StatCard, T, Table, useUI, usePaged } from '../../components/ui';
import { DonutLegend } from '../../components/charts';
import { exportCSV, fmt, fmtDate, printPage, som, startOfDay, startOfMonth, uid, DAY, parseDate, fmtISO } from '../../utils';
import { BIZ_CATEGORIES, ZONES } from '../../seed';
import { CAT_COLOR, STATUS_META, StockStatus, statusOf, stockOf, useMetrics } from './metrics';
import { Product } from '../../types';

const ICONS = ['🥤', '🥛', '🍞', '🥚', '🍌', '🍎', '🌾', '🍬', '🍵', '💧', '🍫', '🍝', '🐟', '🍅', '🫒', '☕', '🍚', '🧼', '🧺', '🧃', '🧀', '📦'];

export function Products() {
  const t = useTheme();
  const ui = useUI();
  const { d, set, ctx, nav } = useMetrics();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [st, setSt] = useState('all');
  const [sort, setSort] = useState('sales');
  const [per, setPer] = useState('10');
  const [form, setForm] = useState<Product | 'new' | null>(nav.params.action === 'add' ? 'new' : null);
  const [icon, setIcon] = useState('📦');
  useEffect(() => nav.clearParams(), []);
  useEffect(() => { if (form) setIcon(form === 'new' ? '📦' : form.icon); }, [form]);

  const now = Date.now();
  const sold = useMemo(() => {
    const m: Record<string, number> = {};
    ctx.salesIn(now - 30 * DAY, now).forEach((s) => s.items.forEach((i) => (m[i.p] = (m[i.p] || 0) + i.q)));
    return m;
  }, [ctx]);
  const maxSold = Math.max(1, ...Object.values(sold));
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    let r = d.products.filter((p) => (!s || p.name.toLowerCase().includes(s) || p.barcode.includes(s)) && (cat === 'all' || p.category === cat) && (st === 'all' || statusOf(p, nav.storeId) === st));
    r = [...r].sort((a, b) => sort === 'sales' ? (sold[b.id] || 0) - (sold[a.id] || 0) : sort === 'name' ? a.name.localeCompare(b.name) : sort === 'stock' ? stockOf(a, nav.storeId) - stockOf(b, nav.storeId) : b.sell - a.sell);
    return r;
  }, [d.products, q, cat, st, sort, sold, nav.storeId]);
  const pg = usePaged(rows, Number(per));
  const counts: Record<StockStatus, number> = { ok: 0, low: 0, out: 0, expired: 0 };
  d.products.forEach((p) => counts[statusOf(p, nav.storeId)]++);
  const total = d.products.length;
  const top = [...d.products].sort((a, b) => (sold[b.id] || 0) - (sold[a.id] || 0));
  const passive = [...d.products].sort((a, b) => (sold[a.id] || 0) - (sold[b.id] || 0)).slice(0, 3);
  const expired = d.products.filter((p) => statusOf(p, nav.storeId) === 'expired');
  const expiredVal = expired.reduce((a, p) => a + stockOf(p, nav.storeId) * p.buy, 0);

  const save = (v: Record<string, any>) => {
    const storeKey = nav.storeId === 'all' ? d.stores[0].id : nav.storeId;
    if (v.buy > v.sell) return "Xarid narxi sotuv narxidan yuqori bo'lmasligi kerak";
    if (v.expiry && !parseDate(v.expiry)) return "Muddat formati noto'g'ri (YYYY-MM-DD)";
    v.expiry = v.expiry ? parseDate(v.expiry) : null;
    if (form === 'new') {
      const p: Product = {
        id: uid(), supplierId: v.supplierId || undefined, name: v.name, category: v.category, unit: v.unit, sell: v.sell, buy: v.buy, icon, barcode: v.barcode || String(4780000000000 + Math.floor(Math.random() * 1e8)),
        expiry: v.expiry || null, zone: v.zone, min: v.min || 10, stock: Object.fromEntries(d.stores.map((s) => [s.id, s.id === storeKey ? v.qty || 0 : 0])),
      };
      set((x) => ({ ...x, products: [...x.products, p] }));
      ui.toast(`"${p.name}" qo'shildi`);
    } else if (form) {
      set((x) => ({ ...x, products: x.products.map((p) => p.id === form.id ? { ...p, supplierId: v.supplierId || undefined, name: v.name, category: v.category, unit: v.unit, sell: v.sell, buy: v.buy, icon, barcode: v.barcode, expiry: v.expiry || null, zone: v.zone, min: v.min, stock: { ...p.stock, [storeKey]: v.qty } } : p) }));
      ui.toast('Mahsulot yangilandi');
    }
    setForm(null);
  };
  /** CSV/Excel import: eksport qilingan fayl formatida (Nomi;Kategoriya;Shtrix-kod;O'lchov;Sotuv narxi;Xarid narxi;Qoldiq) */
  const importFile = () => {
    if (Platform.OS !== 'web') return ui.toast('Import veb-versiyada mavjud', 'info');
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.csv,text/csv';
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      const text = (await f.text()).replace(/^\uFEFF/, '');
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) return ui.toast("Fayl bo'sh", 'err');
      const sep = lines[0].includes(';') ? ';' : ',';
      const head = lines[0].split(sep).map((h) => h.trim().toLowerCase());
      const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h.includes(n)));
      const ci = { name: col('nomi', 'name'), cat: col('kategor'), bar: col('shtrix', 'barcode'), unit: col("o'lchov", 'olchov', 'unit'), sell: col('sotuv'), buy: col('xarid'), qty: col('qoldiq', 'qty') };
      if (ci.name < 0 || ci.sell < 0) return ui.toast('Ustunlar topilmadi: kamida "Nomi" va "Sotuv narxi" kerak', 'err');
      const storeKey = nav.storeId === 'all' ? d.stores[0].id : nav.storeId;
      const num = (v?: string) => Number(String(v || '').replace(/[^\d.]/g, '')) || 0;
      let added = 0, updated = 0;
      set((x) => {
        const products = [...x.products];
        lines.slice(1).forEach((l) => {
          const c = l.split(sep).map((v) => v.trim().replace(/^"|"$/g, ''));
          const name = c[ci.name];
          if (!name) return;
          const bar = ci.bar >= 0 ? c[ci.bar] : '';
          const i = products.findIndex((p) => (bar && p.barcode === bar) || p.name.toLowerCase() === name.toLowerCase());
          const sell = num(c[ci.sell]);
          const buy = ci.buy >= 0 ? num(c[ci.buy]) : Math.round(sell * 0.75);
          const qty = ci.qty >= 0 ? num(c[ci.qty]) : 0;
          if (i >= 0) {
            products[i] = { ...products[i], sell: sell || products[i].sell, buy: buy || products[i].buy, stock: { ...products[i].stock, [storeKey]: ci.qty >= 0 ? qty : products[i].stock[storeKey] || 0 } };
            updated++;
          } else {
            products.push({ id: uid(), name, category: (ci.cat >= 0 && c[ci.cat]) || 'Oziq-ovqat', unit: (ci.unit >= 0 && c[ci.unit]) || 'dona', sell, buy, icon: '📦', barcode: bar || String(4780000000000 + Math.floor(Math.random() * 1e8)), expiry: null, zone: 'A1', min: 10, stock: Object.fromEntries(x.stores.map((s) => [s.id, s.id === storeKey ? qty : 0])) });
            added++;
          }
        });
        return { ...x, products };
      });
      setTimeout(() => ui.toast(`Import yakunlandi: ${added} ta yangi, ${updated} ta yangilandi`), 50);
    };
    inp.click();
  };
  const del = (p: Product) => ui.confirm(`"${p.name}" mahsulotini o'chirasizmi?`, () => { set((x) => ({ ...x, products: x.products.filter((y) => y.id !== p.id) })); ui.toast("O'chirildi"); }, { danger: true, yes: "O'chirish" });
  const fk = form && form !== 'new' ? form : null;
  const storeKey = nav.storeId === 'all' ? d.stores[0]?.id : nav.storeId;

  const cols = [
    { key: 'i', title: '#', width: 40, render: (_: Product, i: number) => String(i + 1) },
    { key: 'name', title: 'Mahsulot nomi', flex: 2.2, render: (p: Product) => (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <T size={24}>{p.icon}</T>
        <View style={{ flexShrink: 1 }}><T size={13} w="600" numberOfLines={1}>{p.name}</T><T size={11} sub>Shtrix: {p.barcode}</T></View>
      </View>) },
    { key: 'cat', title: 'Kategoriya', flex: 1.2, render: (p: Product) => <Badge text={p.category} color={CAT_COLOR[p.category] || t.primary} /> },
    { key: 'q', title: 'Qoldiq', flex: 0.8, render: (p: Product) => { const s = statusOf(p, nav.storeId); return <T size={13} w="700" color={s === 'ok' ? t.green : STATUS_META[s].color}>{stockOf(p, nav.storeId)} {p.unit}</T>; } },
    { key: 'sold', title: 'Sotuv (30 kun)', flex: 1.1, render: (p: Product) => <View style={{ gap: 4, width: '90%' }}><T size={12.5}>{fmt(sold[p.id] || 0)} {p.unit}</T><Progress value={(sold[p.id] || 0) / maxSold} color={t.green} height={5} /></View> },
    { key: 'price', title: 'Narx', flex: 1, render: (p: Product) => <View><T size={12.5} w="600">{fmt(p.sell)}</T><T size={11} sub>xarid: {fmt(p.buy)}</T></View> },
    { key: 'st', title: 'Holat', flex: 1.1, render: (p: Product) => { const m = STATUS_META[statusOf(p, nav.storeId)]; return <Badge text={m.label} color={m.color} icon={m.icon} />; } },
    { key: 'exp', title: 'Muddati', flex: 0.9, render: (p: Product) => p.expiry ? fmtDate(p.expiry) : '—' },
    { key: 'a', title: 'Amal', width: 80, render: (p: Product) => (
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Pressable onPress={() => setForm(p)} style={{ padding: 6, borderRadius: 8, backgroundColor: alpha(t.primary, 0.15) }}><Icon name="pencil-outline" size={16} color={t.primary2} /></Pressable>
        <Pressable onPress={() => del(p)} style={{ padding: 6, borderRadius: 8, backgroundColor: alpha(t.red, 0.12) }}><Icon name="delete-outline" size={16} color={t.red} /></Pressable>
      </View>) },
  ];

  return (
    <Screen>
      <PageHeader icon="cube-outline" title="Mahsulotlar" subtitle="Barcha mahsulotlar, qoldiq, sotuv, muddati va holatini nazorat qiling."
        actions={<>
          <Btn title="Yangi mahsulot" icon="plus" onPress={() => setForm('new')} />
<Btn title="Import (Excel)" icon="upload" variant="ghost" onPress={importFile} />
          <Btn title="Export (Excel)" icon="download" variant="ghost" onPress={() => exportCSV('mahsulotlar', ['Nomi', 'Kategoriya', 'Shtrix-kod', "O'lchov", 'Sotuv narxi', 'Xarid narxi', 'Qoldiq', 'Holat', 'Muddati'],
            rows.map((p) => [p.name, p.category, p.barcode, p.unit, p.sell, p.buy, stockOf(p, nav.storeId), STATUS_META[statusOf(p, nav.storeId)].label, p.expiry ? fmtDate(p.expiry) : '']))} />
          <Btn title="PDF" icon="file-pdf-box" variant="ghost" onPress={printPage} />
        </>} />
      <Grid min={200}>
        <StatCard icon="database-outline" color={t.green} label="Jami mahsulot" value={`${total} tur`} sub={`${fmt(d.products.reduce((a, p) => a + stockOf(p, nav.storeId), 0))} birlik`} />
        <StatCard icon="trending-up" color={t.blue} label="Faol mahsulot" value={`${counts.ok} tur`} sub={`${((counts.ok / Math.max(1, total)) * 100).toFixed(1)}%`} />
        <StatCard icon="alert-outline" color={t.yellow} label="Kam qoldi" value={`${counts.low} tur`} onPress={() => setSt('low')} />
        <StatCard icon="close" color={t.red} label="Tugagan" value={`${counts.out} tur`} onPress={() => setSt('out')} />
        <StatCard icon="calendar-remove" color={t.primary2} label="Muddati o'tgan" value={`${counts.expired} tur`} onPress={() => setSt('expired')} />
        <StatCard icon="star" color={t.orange} label="Eng ko'p sotilgan" value={top[0]?.name || '—'} sub={top[0] ? `${fmt(sold[top[0].id] || 0)} ${top[0].unit}` : ''} />
      </Grid>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Input value={q} onChangeText={setQ} placeholder="Mahsulot nomi yoki shtrix-kod..." icon="magnify" style={{ flex: 2, minWidth: 220 }} />
        <Select compact value={cat} onChange={setCat} style={{ flex: 1, minWidth: 160 }} options={[{ value: 'all', label: 'Barcha kategoriya' }, ...BIZ_CATEGORIES.map((c) => ({ value: c, label: c }))]} />
        <Select compact value={st} onChange={setSt} style={{ flex: 1, minWidth: 150 }} options={[{ value: 'all', label: 'Barcha holat' }, ...(['ok', 'low', 'out', 'expired'] as StockStatus[]).map((k) => ({ value: k, label: STATUS_META[k].label }))]} />
        <Select compact value={sort} onChange={setSort} icon="sort" style={{ flex: 1, minWidth: 190 }} options={[{ value: 'sales', label: "Sotuv (ko'pdan kamga)" }, { value: 'name', label: 'Nomi (A-Z)' }, { value: 'stock', label: 'Qoldiq (kamdan)' }, { value: 'price', label: 'Narx (qimmatdan)' }]} />
      </View>
      <Grid min={300}>
        <Card basis={640} grow={3} style={{ borderColor: alpha(t.primary2, t.dark ? 0.5 : 0.25) }}>
          <Table columns={cols} data={pg.slice} startIndex={pg.offset} minWidth={980} rowKey={(p) => p.id} empty="Mahsulot topilmadi" />
          <View style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Select compact value={per} onChange={setPer} options={['10', '20', '50'].map((x) => ({ value: x, label: `${x} qator` }))} style={{ width: 120 }} />
              <T sub size={12.5}>Jami: {rows.length} mahsulot</T>
            </View>
            <Pager page={pg.page} pages={pg.pages} onChange={pg.setPage} />
          </View>
        </Card>
        <View style={{ gap: 14 }} {...({ basis: 300 } as any)}>
          <Card title="Mahsulotlar holati">
            <DonutLegend size={120} center={String(total)} centerSub="tur" showValue={false}
              data={(['ok', 'low', 'out', 'expired'] as StockStatus[]).map((k) => ({ label: STATUS_META[k].label, value: counts[k], color: STATUS_META[k].color }))} />
          </Card>
          <Card title="Eng ko'p sotilgan mahsulotlar" icon="crown" iconColor={t.yellow}>
            {top.slice(0, 3).map((p, i) => (
              <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 }}>
                <RankDot n={i + 1} /><T size={18}>{p.icon}</T><T size={13} style={{ flex: 1 }} numberOfLines={1}>{p.name}</T><T w="700" size={13}>{fmt(sold[p.id] || 0)} {p.unit}</T>
              </View>
            ))}
          </Card>
          <Card title="Eng kam sotilgan (passiv)" icon="sleep">
            {passive.map((p, i) => (
              <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 }}>
                <RankDot n={i + 1} /><T size={18}>{p.icon}</T><T size={13} style={{ flex: 1 }} numberOfLines={1}>{p.name}</T><T w="700" size={13}>{fmt(sold[p.id] || 0)} {p.unit}</T>
              </View>
            ))}
          </Card>
          <Pressable onPress={() => setSt('expired')} style={{ padding: 14, borderRadius: 16, backgroundColor: alpha(t.red, 0.18), borderWidth: 1, borderColor: alpha(t.red, 0.5), flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Icon name="calendar-alert" size={30} color={t.red} />
            <View style={{ flex: 1 }}><T w="800">Muddati o'tgan mahsulotlar ({expired.length})</T><T sub size={12.5}>Umumiy qiymati: {som(expiredVal)}</T></View>
            <Icon name="arrow-right" size={20} />
          </Pressable>
        </View>
      </Grid>
      <FormModal visible={!!form} title={form === 'new' ? 'Yangi mahsulot' : 'Mahsulotni tahrirlash'} onClose={() => setForm(null)} onSubmit={save} width={620}
        subtitle={`Qoldiq "${d.stores.find((s) => s.id === storeKey)?.name}" do'koni uchun`}
        initial={fk ? { ...fk, supplierId: fk.supplierId || '', qty: fk.stock[storeKey] || 0, expiry: fk.expiry ? fmtISO(fk.expiry) : '' } : { category: BIZ_CATEGORIES[0], unit: 'dona', zone: 'A1', min: 10, expiry: '' }}
        fields={[
          { key: 'name', label: 'Mahsulot nomi', required: true },
          { key: 'category', label: 'Kategoriya', type: 'select', half: true, options: BIZ_CATEGORIES.map((c) => ({ value: c, label: c })) },
          { key: 'unit', label: "O'lchov", type: 'select', half: true, options: ['dona', 'kg', 'l', 'qadoq', 'quti'].map((c) => ({ value: c, label: c })) },
          { key: 'sell', label: 'Sotuv narxi', type: 'money', half: true, required: true }, { key: 'buy', label: 'Xarid narxi', type: 'money', half: true, required: true },
          { key: 'qty', label: 'Qoldiq', type: 'number', half: true }, { key: 'min', label: 'Minimal qoldiq', type: 'number', half: true },
          { key: 'barcode', label: 'Shtrix-kod', half: true, icon: 'barcode' },
          { key: 'zone', label: 'Ombor zonasi', type: 'select', half: true, options: ZONES.map((z) => ({ value: z, label: z })) },
          { key: 'supplierId', label: 'Yetkazib beruvchi (agentga xabar uchun)', type: 'select', options: [{ value: '', label: 'Avtomatik (oxirgi xarid / kategoriya)' }, ...d.suppliers.map((s) => ({ value: s.id, label: s.name }))] },
          { key: 'expiry', label: "Yaroqlilik muddati (ixtiyoriy, YYYY-MM-DD)", placeholder: fmtISO(Date.now() + 90 * DAY) },
        ]}>
        <T sub size={12.5} style={{ marginTop: 12, marginBottom: 6 }}>Ikonka</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {ICONS.map((i) => (
            <Pressable key={i} onPress={() => setIcon(i)} style={{ width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: icon === i ? t.primary2 : t.border, backgroundColor: icon === i ? alpha(t.primary, 0.18) : 'transparent' }}>
              <T size={20}>{i}</T>
            </Pressable>
          ))}
        </View>
      </FormModal>
    </Screen>
  );
}
