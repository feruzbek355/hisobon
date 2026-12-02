import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, FormModal, Grid, Icon, IconBox, Input, PageHeader, Pills, Screen, StatCard, T, useUI } from '../../components/ui';
import { DonutLegend, LineChart } from '../../components/charts';
import { buckets, fmt, pctChange, short, som, uid } from '../../utils';
import { makeCtx, useMetrics } from './metrics';
import { PosModal } from './Pos';
import { Store } from '../../types';

export function Stores() {
  const t = useTheme();
  const ui = useUI();
  const { d, sales, set, nav, period, cur, prev } = useMetrics();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string>(nav.params.id || d.stores[0]?.id);
  const [form, setForm] = useState<Store | 'new' | null>(nav.params.action === 'add' ? 'new' : null);
  const [tab, setTab] = useState('umumiy');
  const [pos, setPos] = useState(false);
  useEffect(() => nav.clearParams(), []);

  const stats = useMemo(() => d.stores.map((s) => {
    const c = makeCtx(d, sales, s.id);
    const a = c.summary(period.from, period.to);
    const b = c.summary(period.from - (period.to - period.from + 1), period.from - 1);
    return { s, c, a, dRev: pctChange(a.revenue, b.revenue), dProf: pctChange(a.profit, b.profit), emps: d.employees.filter((e) => e.s === s.id).length };
  }), [d, sales, period]);
  const all = useMemo(() => {
    const c = makeCtx(d, sales, 'all');
    return { a: c.summary(period.from, period.to), b: c.summary(period.from - (period.to - period.from + 1), period.from - 1) };
  }, [d, sales, period]);
  const list = stats.filter((x) => x.s.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.a.revenue - a.a.revenue);
  const cs = stats.find((x) => x.s.id === sel) || stats[0];
  const bs = useMemo(() => buckets(period.from, period.to), [period]);

  const save = (v: Record<string, any>) => {
    if (form === 'new') {
      const id = uid();
      set((x) => ({ ...x, stores: [...x.stores, { id, name: v.name, city: v.city, address: v.address, phone: v.phone, manager: v.manager, active: true }], products: x.products.map((p) => ({ ...p, stock: { ...p.stock, [id]: 0 } })) }));
      setSel(id);
      ui.toast("Yangi do'kon qo'shildi");
    } else if (form) {
      set((x) => ({ ...x, stores: x.stores.map((s) => (s.id === form.id ? { ...s, ...v } : s)) }));
      ui.toast("Do'kon ma'lumotlari yangilandi");
    }
    setForm(null);
  };

  return (
    <Screen>
      <PageHeader icon="storefront-outline" title="Do'konlarim" subtitle="Barcha do'konlaringizni boshqaring, natijalarini taqqoslang va nazorat qiling."
        actions={<Btn title="Yangi do'kon qo'shish" icon="plus" onPress={() => setForm('new')} />} />
      <Grid min={200}>
        <StatCard icon="storefront-outline" color={t.primary2} label="Jami do'konlar" value={`${d.stores.length} ta`} sub={`${d.stores.filter((s) => s.active).length} ta faol`} />
        <StatCard icon="database-outline" color={t.green} label="Umumiy savdo" value={som(all.a.revenue)} delta={pctChange(all.a.revenue, all.b.revenue)} />
        <StatCard icon="trending-up" color={t.blue} label="Sof foyda" value={som(all.a.profit)} delta={pctChange(all.a.profit, all.b.profit)} />
        <StatCard icon="cart-outline" color={t.pink} label="Jami xarajat" value={som(all.a.expense)} delta={pctChange(all.a.expense, all.b.expense)} invert />
        <StatCard icon="account-group-outline" color={t.yellow} label="Jami xodim" value={`${d.employees.length} nafar`} />
      </Grid>
      <Grid min={320}>
        <Card title={`Do'konlar ro'yxati (${d.stores.length})`} basis={420} grow={1.1}>
          <Input value={q} onChangeText={setQ} placeholder="Do'kon nomini qidirish..." icon="magnify" style={{ marginBottom: 12 }} />
          <View style={{ gap: 10 }}>
            {list.map((x) => {
              const on = x.s.id === cs?.s.id;
              return (
                <Pressable key={x.s.id} onPress={() => setSel(x.s.id)} style={{ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: on ? t.primary2 : t.border, backgroundColor: on ? alpha(t.primary, 0.12) : t.dark ? t.card2 : t.card, gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <IconBox icon="storefront" color={x.s.main ? t.primary : t.blue} size={48} />
                    <View style={{ flex: 1 }}>
                      <T w="800" size={15}>{x.s.name}</T>
                      <T sub size={12}>📍 {x.s.city}, {x.s.address}</T>
                      <View style={{ marginTop: 4 }}><Badge text={x.s.active ? 'Faol' : 'Nofaol'} color={x.s.active ? t.green : t.muted} icon={x.s.active ? 'star' : undefined} /></View>
                    </View>
                    <Icon name="chevron-right" size={20} color={t.sub} />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    {[['Savdo', short(x.a.revenue) + " so'm", x.dRev], ['Sof foyda', short(x.a.profit) + " so'm", x.dProf]].map(([l, v, dd]) => (
                      <View key={String(l)} style={{ flex: 1 }}>
                        <T sub size={11.5}>{l}</T><T w="700" size={13.5}>{v}</T>
                        <T size={11.5} w="600" color={(dd as number) >= 0 ? t.green : t.red}>{(dd as number) >= 0 ? '↗ +' : '↘ '}{(dd as number).toFixed(1)}%</T>
                      </View>
                    ))}
                    <View style={{ flex: 0.8 }}><T sub size={11.5}>Xodimlar</T><T w="700" size={13.5}>{x.emps} nafar</T></View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </Card>
        {cs && (
          <Card basis={420} grow={1.2} style={{ borderColor: alpha(t.primary2, 0.6) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <IconBox icon="storefront" color={t.primary} size={56} radius={16} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><T w="800" size={19}>{cs.s.name}</T><Badge text={cs.s.active ? 'Faol' : 'Nofaol'} color={cs.s.active ? t.green : t.muted} /></View>
                <T sub size={12.5}>📍 {cs.s.city}, {cs.s.address}</T>
                <T sub size={12.5}>📞 {cs.s.phone}   👤 Mas'ul: {cs.s.manager}</T>
              </View>
              <Btn small icon="pencil-outline" variant="ghost" onPress={() => setForm(cs.s)} />
            </View>
            <Pills value={tab} onChange={setTab} items={[{ key: 'umumiy', label: 'Umumiy' }, { key: 'savdo', label: 'Savdo' }, { key: 'xarajat', label: 'Xarajatlar' }]} style={{ marginBottom: 12 }} />
            {tab === 'umumiy' && (
              <View style={{ gap: 12 }}>
                <T w="600" size={13}>Savdo dinamikasi</T>
                <LineChart height={180} labels={bs.map((b) => b.label)} series={[{ name: 'Savdo', data: cs.c.series(bs).map((s) => s.revenue), color: t.primary2, area: true }]} />
                <DonutLegend size={130} center={short(cs.a.revenue)} centerSub="so'm" format={som}
                  data={[{ label: 'Sof foyda', value: Math.max(0, cs.a.profit), color: t.green }, { label: 'Tannarx', value: cs.a.cogs, color: t.primary2 }, { label: 'Xarajatlar', value: cs.a.opex, color: t.blue }]} />
              </View>
            )}
            {tab === 'savdo' && (
              <View style={{ gap: 6 }}>
                {cs.c.topProducts(period.from, period.to).slice(0, 8).map((x, i) => (
                  <View key={x.p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
                    <T sub w="700" style={{ width: 20 }}>{i + 1}</T><T size={18}>{x.p.icon}</T>
                    <T size={13} style={{ flex: 1 }}>{x.p.name}</T><T sub size={12}>{x.qty} {x.p.unit}</T><T w="700" size={13}>{som(x.sum)}</T>
                  </View>
                ))}
              </View>
            )}
            {tab === 'xarajat' && (
              <DonutLegend size={130} center={short(cs.a.opex)} centerSub="so'm" format={som} data={cs.c.expenseBreakdown(period.from, period.to, false)} />
            )}
            <Grid min={120} gap={10} style={{ marginTop: 14 }}>
              {[['cube-outline', 'Mahsulotlar', `${fmt(d.products.reduce((a, p) => a + (p.stock[cs.s.id] || 0), 0))} dona`, t.primary2],
                ['account-group-outline', 'Xodimlar', `${cs.emps} nafar`, t.blue],
                ['wallet-outline', 'Xarajatlar', short(cs.a.opex), t.pink],
                ['percent', 'Foyda marjasi', `${cs.a.margin.toFixed(1)}%`, t.green]].map(([i, l, v, c]) => (
                <View key={l} style={{ padding: 10, borderRadius: 12, borderWidth: 1, borderColor: t.border, flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <IconBox icon={i} color={c} size={32} radius={9} />
                  <View><T sub size={11}>{l}</T><T w="700" size={13}>{v}</T></View>
                </View>
              ))}
            </Grid>
            <T w="700" style={{ marginTop: 14, marginBottom: 8 }}>Tezkor amallar</T>
            <Grid min={110} gap={8}>
              {[['cart-plus', 'Yangi savdo', t.green, () => setPos(true)], ['cube-outline', "Mahsulot qo'shish", t.primary, () => nav.navigate('products', { action: 'add' })],
                ['account-plus-outline', "Xodim qo'shish", t.blue, () => nav.navigate('employees', { action: 'add' })], ['file-document-edit-outline', 'Xarajat kiritish', t.yellow, () => nav.navigate('expenses', { action: 'add' })],
                ['chart-bar', 'Hisobot olish', t.primary2, () => nav.navigate('reports')]].map(([i, l, c, on]) => (
                <Pressable key={l as string} onPress={() => { nav.setStoreId(cs.s.id); (on as () => void)(); }} style={{ padding: 12, borderRadius: 12, alignItems: 'center', gap: 6, backgroundColor: alpha(c as string, 0.14), borderWidth: 1, borderColor: alpha(c as string, 0.4) }}>
                  <Icon name={i} size={24} color={c as string} /><T size={12} w="600" center>{l as string}</T>
                </Pressable>
              ))}
            </Grid>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <Btn small title={cs.s.active ? 'Nofaol qilish' : 'Faollashtirish'} variant="ghost" onPress={() => set((x) => ({ ...x, stores: x.stores.map((s) => (s.id === cs.s.id ? { ...s, active: !s.active } : s)) }))} />
              {!cs.s.main && <Btn small title="O'chirish" icon="delete-outline" variant="soft" color={t.red} onPress={() => ui.confirm(`"${cs.s.name}" do'konini o'chirasizmi?`, () => {
                set((x) => ({ ...x, stores: x.stores.filter((s) => s.id !== cs.s.id) }));
                setSel(d.stores[0].id);
                if (nav.storeId === cs.s.id) nav.setStoreId('all');
              }, { danger: true, yes: "O'chirish" })} />}
            </View>
          </Card>
        )}
      </Grid>
      <FormModal visible={!!form} title={form === 'new' ? "Yangi do'kon" : "Do'konni tahrirlash"} initial={form && form !== 'new' ? form : {}} onClose={() => setForm(null)} onSubmit={save}
        fields={[
          { key: 'name', label: "Do'kon nomi", required: true, icon: 'storefront-outline' },
          { key: 'city', label: 'Shahar / tuman', half: true, required: true }, { key: 'address', label: 'Manzil', half: true },
          { key: 'phone', label: 'Telefon', type: 'phone', half: true }, { key: 'manager', label: "Mas'ul shaxs", half: true },
        ]} />
      <PosModal visible={pos} onClose={() => setPos(false)} />
    </Screen>
  );
}
