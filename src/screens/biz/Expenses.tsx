import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, FormModal, Grid, Icon, IconBox, Input, PageHeader, Pager, Pills, RankDot, Screen, Sheet, StatCard, T, Table, useUI, usePaged } from '../../components/ui';
import { DonutLegend, HBar, LineChart } from '../../components/charts';
import { exportCSV, fmtDate, groupSum, lastMonths, pctChange, short, som, sumBy, uid } from '../../utils';
import { EXPENSE_CATEGORIES } from '../../seed';
import { EXP_COLOR, EXP_ICON, PAY_COLOR, PAY_ICON, PAY_LABEL, storeName, useMetrics } from './metrics';
import { Expense } from '../../types';

export function Expenses() {
  const t = useTheme();
  const ui = useUI();
  const { d, set, ctx, nav, period, cur } = useMetrics();
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [form, setForm] = useState<Expense | 'new' | null>(nav.params.action === 'add' ? 'new' : null);
  const [rec, setRec] = useState(false);
  useEffect(() => nav.clearParams(), []);

  const list = useMemo(() => ctx.expIn(period.from, period.to).sort((a, b) => b.t - a.t), [ctx, period]);
  const prevList = ctx.expIn(period.from - (period.to - period.from + 1), period.from - 1);
  const total = sumBy(list, (e) => e.amount);
  const prevTotal = sumBy(prevList, (e) => e.amount);
  const ms = lastMonths(6);
  const monthly = ms.map((m) => sumBy(ctx.expIn(m.from, m.to), (e) => e.amount));
  const avgMonthly = sumBy(monthly.slice(0, -1), (x) => x) / Math.max(1, monthly.length - 1);
  const byCat = Object.entries(groupSum(list, (e) => e.category, (e) => e.amount)).sort((a, b) => b[1] - a[1]);
  const biggest = [...list].sort((a, b) => b.amount - a.amount);
  const filtered = list.filter((e) => (cat === 'all' || e.category === cat) && (!q || e.name.toLowerCase().includes(q.toLowerCase())));
  const pg = usePaged(filtered, 10);
  const recurring = d.expenses.filter((e) => e.recurring && (nav.storeId === 'all' || e.s === nav.storeId));
  const uniqRec = Object.values(Object.fromEntries(recurring.map((e) => [`${e.s}|${e.name}`, e])));

  const save = (v: Record<string, any>) => {
    if (form === 'new') {
      set((x) => ({ ...x, expenses: [...x.expenses, { id: uid(), s: v.s, name: v.name, category: v.category, t: v.t, amount: v.amount, pay: v.pay, note: v.note, recurring: v.recurring }] }));
      ui.toast("Xarajat qo'shildi");
      if (d.settings.notif.bigExpense && v.amount >= 1000000) ui.toast(`Katta xarajat: ${som(v.amount)}`, 'info');
    } else if (form) {
      set((x) => ({ ...x, expenses: x.expenses.map((e) => (e.id === form.id ? { ...e, ...v } : e)) }));
      ui.toast('Xarajat yangilandi');
    }
    setForm(null);
  };
  const del = (e: Expense) => ui.confirm(`"${e.name}" xarajatini o'chirasizmi?`, () => set((x) => ({ ...x, expenses: x.expenses.filter((y) => y.id !== e.id) })), { danger: true, yes: "O'chirish" });

  const cols = [
    { key: 'i', title: '#', width: 36, render: (_: Expense, i: number) => String(i + 1) },
    { key: 'n', title: 'Xarajat nomi', flex: 1.8, render: (e: Expense) => <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name={EXP_ICON[e.category] || 'cash'} size={18} color={EXP_COLOR[e.category]} /><T size={13} numberOfLines={1} style={{ flexShrink: 1 }}>{e.name}</T></View> },
    { key: 'c', title: 'Kategoriya', flex: 1.1, render: (e: Expense) => <Badge text={e.category} color={EXP_COLOR[e.category] || t.primary} /> },
    ...(nav.storeId === 'all' ? [{ key: 'st', title: "Do'kon", flex: 1.1, render: (e: Expense) => storeName(d, e.s) }] : []),
    { key: 't', title: 'Sana', flex: 0.9, render: (e: Expense) => fmtDate(e.t) },
    { key: 'a', title: 'Summa', flex: 1, render: (e: Expense) => <T w="700" size={13}>{som(e.amount)}</T> },
    { key: 'p', title: "To'lov turi", flex: 0.9, render: (e: Expense) => <Badge text={PAY_LABEL[e.pay]} color={PAY_COLOR[e.pay]} icon={PAY_ICON[e.pay]} /> },
    { key: 'note', title: 'Izoh', flex: 1.3, render: (e: Expense) => <T size={12.5} sub numberOfLines={1}>{e.note}</T> },
    { key: 'x', title: '', width: 76, render: (e: Expense) => (
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Pressable onPress={() => setForm(e)} style={{ padding: 6, borderRadius: 8, backgroundColor: alpha(t.primary, 0.15) }}><Icon name="pencil-outline" size={16} color={t.primary2} /></Pressable>
        <Pressable onPress={() => del(e)} style={{ padding: 6, borderRadius: 8, backgroundColor: alpha(t.red, 0.12) }}><Icon name="delete-outline" size={16} color={t.red} /></Pressable>
      </View>) },
  ];

  return (
    <Screen>
      <PageHeader icon="calendar-text-outline" title="Xarajatlar" subtitle="Do'kon faoliyatiga oid barcha xarajatlarni hisobga oling va nazorat qiling."
        actions={<>
          <Btn title="Xarajat qo'shish" icon="plus" onPress={() => setForm('new')} />
          <Btn title="Takroriy xarajatlar" icon="history" variant="ghost" onPress={() => setRec(true)} />
          <Btn title="Hisobot (Excel)" icon="download" variant="ghost" onPress={() => exportCSV('xarajatlar', ['Nomi', 'Kategoriya', "Do'kon", 'Sana', 'Summa', "To'lov", 'Izoh'], filtered.map((e) => [e.name, e.category, storeName(d, e.s), fmtDate(e.t), e.amount, PAY_LABEL[e.pay], e.note]))} />
        </>} />
      <Grid min={200}>
        <StatCard icon="database-outline" color={t.green} label="Jami xarajat (davr)" value={som(total)} delta={pctChange(total, prevTotal)} invert />
        <StatCard icon="calendar-month" color={t.blue} label="Ushbu oy xarajati" value={som(monthly[monthly.length - 1])} />
        <StatCard icon="trending-up" color={t.primary2} label="O'rtacha oylik xarajat" value={som(avgMonthly)} />
        <StatCard icon="percent" color={t.yellow} label="Xarajat ulushi (daromadga)" value={`${cur.revenue ? ((total / cur.revenue) * 100).toFixed(1) : 0}%`} />
        <StatCard icon="arrow-top-right-bold-box-outline" color={t.red} label="Eng katta xarajat" value={biggest[0] ? `${biggest[0].category}: ${short(biggest[0].amount)}` : '—'} />
      </Grid>
      <Grid min={280}>
        <Card title="Xarajatlar dinamikasi (6 oy)" basis={400} grow={1.4}>
          <LineChart height={210} labels={ms.map((m) => m.label)} series={[{ name: 'Xarajat', data: monthly, color: t.primary2, area: true }]} />
        </Card>
        <Card title="Xarajatlar tarkibi" basis={320}>
          <DonutLegend size={140} center={short(total)} centerSub="so'm" showValue={false} data={byCat.map(([c, v]) => ({ label: c, value: v, color: EXP_COLOR[c] || '#94A3B8' }))} />
        </Card>
        <Card title="Eng katta xarajatlar" icon="crown" iconColor={t.yellow} basis={260}>
          {biggest.slice(0, 3).map((e, i) => (
            <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
              <RankDot n={i + 1} /><IconBox icon={EXP_ICON[e.category] || 'cash'} color={EXP_COLOR[e.category] || t.primary} size={30} radius={8} />
              <T size={13} style={{ flex: 1 }} numberOfLines={1}>{e.name}</T><T w="700" size={13}>{som(e.amount)}</T>
            </View>
          ))}
        </Card>
      </Grid>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <Pills value={cat} onChange={setCat} items={[{ key: 'all', label: 'Barcha xarajatlar' }, ...EXPENSE_CATEGORIES.map((c) => ({ key: c, label: c }))]} style={{ flexShrink: 1 }} />
        <Input value={q} onChangeText={setQ} placeholder="Xarajat nomi bo'yicha qidirish..." icon="magnify" style={{ flex: 1, minWidth: 200 }} />
      </View>
      <Grid min={300}>
        <Card basis={620} grow={2.4}>
          <Table columns={cols} data={pg.slice} startIndex={pg.offset} rowKey={(e) => e.id} minWidth={940} empty="Bu davrda xarajat yo'q" />
          <View style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <T sub size={12.5}>Jami: {filtered.length} ta xarajat</T>
            <Pager page={pg.page} pages={pg.pages} onChange={pg.setPage} />
            <Badge text={`Jami xarajat: ${som(sumBy(filtered, (e) => e.amount))}`} color={t.primary} solid />
          </View>
        </Card>
        <View style={{ gap: 14 }} {...({ basis: 280 } as any)}>
          <Card title="Xarajatlar bo'yicha tahlil">
            {byCat.map(([c, v]) => <HBar key={c} label={c} value={v} max={total} color={EXP_COLOR[c] || t.primary} right={`${som(v)} · ${((v / Math.max(1, total)) * 100).toFixed(1)}%`} />)}
          </Card>
          <Pressable onPress={() => setRec(true)}>
            <Card>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <IconBox icon="sync" color={t.primary} size={44} />
                <View style={{ flex: 1 }}><T w="700">Takroriy xarajatlar</T><T sub size={12.5}>{uniqRec.length} ta doimiy xarajat mavjud</T></View>
                <Icon name="arrow-right" size={20} />
              </View>
            </Card>
          </Pressable>
        </View>
      </Grid>
      <FormModal visible={!!form} title={form === 'new' ? 'Yangi xarajat' : 'Xarajatni tahrirlash'} onClose={() => setForm(null)} onSubmit={save}
        initial={form && form !== 'new' ? form : { s: nav.storeId === 'all' ? d.stores[0]?.id : nav.storeId, category: EXPENSE_CATEGORIES[0], pay: 'naqd', t: Date.now() }}
        fields={[
          { key: 'name', label: 'Xarajat nomi', required: true },
          { key: 'category', label: 'Kategoriya', type: 'select', half: true, options: EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c, icon: EXP_ICON[c], color: EXP_COLOR[c] })) },
          { key: 's', label: "Do'kon", type: 'select', half: true, options: d.stores.map((s) => ({ value: s.id, label: s.name })) },
          { key: 'amount', label: 'Summa', type: 'money', required: true, half: true }, { key: 't', label: 'Sana', type: 'date', half: true },
          { key: 'pay', label: "To'lov turi", type: 'select', options: ['naqd', 'karta', 'bank'].map((k) => ({ value: k, label: PAY_LABEL[k], icon: PAY_ICON[k] })) },
          { key: 'note', label: 'Izoh' }, { key: 'recurring', label: 'Har oy takrorlanadi', type: 'toggle' },
        ]} />
      <Sheet visible={rec} onClose={() => setRec(false)} title="Takroriy xarajatlar" subtitle="Har oy qaytariladigan doimiy xarajatlar" width={560}>
        {uniqRec.length === 0 ? <T sub>Takroriy xarajat yo'q</T> : uniqRec.map((e) => (
          <View key={e.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 8 }}>
            <IconBox icon={EXP_ICON[e.category] || 'cash'} color={EXP_COLOR[e.category] || t.primary} size={36} solid={false} />
            <View style={{ flex: 1 }}><T w="600">{e.name}</T><T sub size={12}>{storeName(d, e.s)} · har oy {new Date(e.t).getDate()}-sana</T></View>
            <T w="700">{som(e.amount)}</T>
            <Btn small title="Bu oy kiritish" variant="soft" onPress={() => {
              set((x) => ({ ...x, expenses: [...x.expenses, { ...e, id: uid(), t: Date.now(), recurring: true }] }));
              ui.toast(`"${e.name}" bu oy uchun kiritildi`);
            }} />
          </View>
        ))}
      </Sheet>
    </Screen>
  );
}
