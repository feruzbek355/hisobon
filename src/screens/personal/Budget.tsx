import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Btn, Card, FormModal, Grid, Icon, IconBox, Input, PageHeader, Progress, Screen, Select, StatCard, T, Tip, useUI } from '../../components/ui';
import { BarChart, DonutLegend, Legend } from '../../components/charts';
import { MONTHS, fmt, monthLabel, short, som, startOfMonth, sumBy } from '../../utils';
import { P_EXP_CATS } from '../../seed';
import { expCat, usePM } from './pm';

export function Budget() {
  const t = useTheme();
  const ui = useUI();
  const { d, set, months, exIn } = usePM();
  const [edit, setEdit] = useState<string | null>(null);
  const [cat, setCat] = useState(P_EXP_CATS[0].key);
  const [amount, setAmount] = useState('');
  const now = Date.now();
  const ms = startOfMonth(now);
  const plan = sumBy(Object.values(d.budgets), (x) => x);
  const rows = Object.entries(d.budgets).filter(([, v]) => v > 0).map(([c, lim]) => {
    const spent = sumBy(exIn(ms, now).filter((e) => e.category === c), (e) => e.amount);
    return { c, lim, spent, left: lim - spent, pct: lim ? spent / lim : 0 };
  });
  const spent = sumBy(rows, (r) => r.spent);
  const exec = plan ? spent / plan : 0;
  const dayFrac = new Date(now).getDate() / new Date(new Date(now).getFullYear(), new Date(now).getMonth() + 1, 0).getDate();
  const over = rows.filter((r) => r.pct > 1);
  const top = [...rows].sort((a, b) => b.spent - a.spent)[0];
  const saved = Math.max(0, sumBy(d.incomes.filter((i) => i.t >= ms), (i) => i.amount) - spent);

  const add = () => {
    const a = Number(amount.replace(/\D/g, ''));
    if (!a) return ui.toast('Summani kiriting', 'err');
    set((x) => ({ ...x, budgets: { ...x.budgets, [cat]: a } }));
    ui.toast(`"${cat}" uchun ${som(a)} byudjet belgilandi`);
    setAmount('');
  };

  return (
    <Screen>
      <PageHeader icon="wallet-outline" title="Byudjet" subtitle={`Oylik moliyaviy reja, xarajatlar nazorati va tejash · ${monthLabel(now)}`} />
      <Grid min={210}>
        <StatCard icon="wallet-outline" color={t.green} label="Oylik reja (byudjet)" value={som(plan)} />
        <StatCard icon="database-outline" color={t.blue} label="Jami sarflangan" value={som(spent)} />
        <StatCard icon="chart-pie" color={t.primary2} label="Qolgan mablag'" value={som(plan - spent)} />
        <StatCard icon="target" color={t.green} label="Byudjet bajarilishi" value={`${(exec * 100).toFixed(0)}%`} sub={<View style={{ marginTop: 6 }}><Progress value={exec} color={exec > 1 ? t.red : t.green} /></View>} />
      </Grid>
      <Grid min={300}>
        <Card title="Byudjet va realizatsiya dinamikasi" basis={400} grow={1.3} right={<Legend items={[{ name: 'Reja (byudjet)', color: t.green }, { name: 'Haqiqiy xarajat', color: t.primary2 }]} />}>
          <BarChart labels={months.labels} series={[{ name: 'Reja', data: months.labels.map(() => plan), color: t.green }, { name: 'Haqiqiy', data: months.exp, color: t.primary2 }]} />
        </Card>
        <Card title="Kategoriyalar bo'yicha byudjet" basis={330}>
          <DonutLegend size={140} center={short(plan)} centerSub="so'm (reja)" showValue={false} data={rows.map((r) => ({ label: r.c, value: r.lim, color: expCat(r.c).color }))} />
        </Card>
        <Card title="Yangi byudjet / limit" icon="plus-box" iconColor={t.primary2} basis={270}>
          <View style={{ gap: 10 }}>
            <Select label="Kategoriya" value={cat} onChange={setCat} options={P_EXP_CATS.map((c) => ({ value: c.key, label: c.key, icon: c.icon, color: c.color }))} />
            <Input label="Oylik limit" value={amount ? fmt(Number(amount)) : ''} onChangeText={(s) => setAmount(s.replace(/\D/g, ''))} placeholder={d.budgets[cat] ? fmt(d.budgets[cat]) : '0'} keyboardType="numeric" right={<T sub size={12}>so'm</T>} />
            <Btn title="Byudjetni saqlash" onPress={add} />
          </View>
        </Card>
      </Grid>
      <Grid min={300}>
        <Card title="Kategoriya bo'yicha byudjet" basis={520} grow={2}>
          <View style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderColor: t.border }}>
            {['Kategoriya', 'Reja', 'Sarflangan', 'Qolgan', 'Bajarilish', ''].map((h, i) => <T key={i} sub size={12} w="600" style={{ flex: i === 0 ? 1.4 : i === 4 ? 1.4 : i === 5 ? 0.4 : 1 }}>{h}</T>)}
          </View>
          {rows.map((r) => {
            const c = expCat(r.c);
            const col = r.pct > 1 ? t.red : r.pct > 0.85 ? t.yellow : t.green;
            return (
              <View key={r.c} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderColor: alpha(t.border, 0.5) }}>
                <View style={{ flex: 1.4, flexDirection: 'row', gap: 8, alignItems: 'center' }}><IconBox icon={c.icon} color={c.color} size={28} radius={8} solid={false} /><T size={13}>{r.c}</T></View>
                <T size={12.5} style={{ flex: 1 }}>{fmt(r.lim)}</T>
                <T size={12.5} style={{ flex: 1 }}>{fmt(r.spent)}</T>
                <T size={12.5} w="600" color={r.left < 0 ? t.red : undefined} style={{ flex: 1 }}>{fmt(r.left)}</T>
                <View style={{ flex: 1.4, flexDirection: 'row', alignItems: 'center', gap: 6 }}><T size={12} w="700" style={{ width: 38 }}>{(r.pct * 100).toFixed(0)}%</T><View style={{ flex: 1 }}><Progress value={r.pct} color={col} /></View></View>
                <Pressable onPress={() => setEdit(r.c)} style={{ flex: 0.4, alignItems: 'center' }}><Icon name="pencil-outline" size={16} color={t.primary2} /></Pressable>
              </View>
            );
          })}
        </Card>
        <View style={{ gap: 14 }} {...({ basis: 280 } as any)}>
          <Card title="Byudjet holati" icon="piggy-bank-outline">
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Icon name={over.length ? 'alert-circle' : 'check-decagram'} size={30} color={over.length ? t.red : t.green} />
              <View style={{ flex: 1 }}>
                <T w="700" color={over.length ? t.red : t.green}>{over.length ? `${over.length} ta kategoriyada limit oshdi!` : exec <= dayFrac + 0.05 ? "Reja bo'yicha harakat qilyapsiz!" : 'Sarflash tezligi rejadan yuqori'}</T>
                <T sub size={12.5}>Hozirgacha byudjetingizning {(exec * 100).toFixed(0)}% i sarflangan (oyning {(dayFrac * 100).toFixed(0)}% i o'tdi).</T>
              </View>
            </View>
          </Card>
          <Card title="Tejash maqsadi" icon="target">
            <T sub size={12.5}>{MONTHS[new Date(now).getMonth()]} oyida {som(d.settings.savingsGoal)} tejash</T>
            <View style={{ marginVertical: 8 }}><Progress value={saved / Math.max(1, d.settings.savingsGoal)} color={t.green} height={12} /></View>
            <T w="700">{som(saved)} / {som(d.settings.savingsGoal)} ({Math.min(999, (saved / Math.max(1, d.settings.savingsGoal)) * 100).toFixed(0)}%)</T>
            <Btn small title="Maqsadni o'zgartirish" variant="ghost" style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={() => setEdit('__savings')} />
          </Card>
        </View>
      </Grid>
      {top && <Tip title="Tavsiya" text={`${top.c} xarajatlaringiz rejaning ${(top.pct * 100).toFixed(0)}% ini tashkil etmoqda. Agar 10% ga qisqartirsangiz, oy oxirigacha qo'shimcha ~${short(top.lim * 0.1)} so'm tejashingiz mumkin.`} />}
      <FormModal visible={!!edit} title={edit === '__savings' ? 'Oylik tejash maqsadi' : `Byudjet: ${edit}`} onClose={() => setEdit(null)}
        initial={{ amount: edit === '__savings' ? d.settings.savingsGoal : edit ? d.budgets[edit] : 0 }}
        onSubmit={(v) => {
          if (edit === '__savings') set((x) => ({ ...x, settings: { ...x.settings, savingsGoal: v.amount } }));
          else if (edit) set((x) => ({ ...x, budgets: { ...x.budgets, [edit]: v.amount } }));
          setEdit(null); ui.toast('Saqlandi');
        }}
        fields={[{ key: 'amount', label: edit === '__savings' ? 'Summa' : 'Oylik limit (0 — o\'chirish)', type: 'money' }]} />
    </Screen>
  );
}
