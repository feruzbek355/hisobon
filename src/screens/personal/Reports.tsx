import React, { useState } from 'react';
import { View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Btn, Card, Grid, IconBox, PageHeader, Screen, Select, StatCard, T } from '../../components/ui';
import { BarChart, DonutLegend, HBar, Legend } from '../../components/charts';
import { MONTHS, exportCSV, fmt, fmtDate, groupSum, pctChange, printPage, short, som, startOfMonth, sumBy } from '../../utils';
import { expCat, usePM } from './pm';

export function PReports() {
  const t = useTheme();
  const { d, period, cur, prev, months, exIn, inIn } = usePM();
  const [type, setType] = useState('general');
  const [range, setRange] = useState('month');
  const net = cur.inc - cur.exp;
  const prevNet = prev.inc - prev.exp;
  const rate = cur.inc ? (net / cur.inc) * 100 : 0;
  const prevRate = prev.inc ? (prevNet / prev.inc) * 100 : 0;
  const goalsSaved = sumBy(d.goals.flatMap((g) => g.history).filter((h) => h.t >= period.from && h.t <= period.to), (h) => h.amount);
  const prevGoals = sumBy(d.goals.flatMap((g) => g.history).filter((h) => h.t < period.from && h.t >= period.from - (period.to - period.from)), (h) => h.amount);
  const byCat = Object.entries(groupSum(exIn(period.from, period.to), (e) => e.category, (e) => e.amount)).sort((a, b) => b[1] - a[1]);
  const ms = startOfMonth(Date.now());
  const budgetRows = Object.entries(d.budgets).filter(([, v]) => v).map(([c, lim]) => ({ c, lim, spent: sumBy(exIn(ms, Date.now()).filter((e) => e.category === c), (e) => e.amount) }));
  const y0 = new Date(new Date().getFullYear(), 0, 1).getTime();
  const yInc = sumBy(inIn(y0, Date.now()), (x) => x.amount);
  const yExp = sumBy(exIn(y0, Date.now()), (x) => x.amount);

  const generate = () => {
    const now = Date.now();
    const from = range === 'month' ? startOfMonth(now) : range === 'quarter' ? startOfMonth(now, -2) : range === 'year' ? y0 : 0;
    if (type === 'expenses') exportCSV('xarajatlar-hisoboti', ['Sana', 'Nomi', 'Kategoriya', 'Summa'], exIn(from, now).map((e) => [fmtDate(e.t), e.name, e.category, e.amount]));
    else if (type === 'incomes') exportCSV('daromadlar-hisoboti', ['Sana', 'Nomi', 'Kategoriya', 'Summa'], inIn(from, now).map((e) => [fmtDate(e.t), e.name, e.category, e.amount]));
    else if (type === 'budget') exportCSV('byudjet-hisoboti', ['Kategoriya', 'Reja', 'Sarflangan', 'Qolgan', '%'], budgetRows.map((r) => [r.c, r.lim, r.spent, r.lim - r.spent, ((r.spent / r.lim) * 100).toFixed(0)]));
    else exportCSV('umumiy-moliyaviy-hisobot', ['Oy', 'Daromad', 'Xarajat', 'Sof natija'], months.labels.map((l, i) => [l, months.inc[i], months.exp[i], months.inc[i] - months.exp[i]]));
  };

  const ind = [
    { icon: 'wallet-outline', c: t.green, k: 'Daromad', a: som(cur.inc), ch: pctChange(cur.inc, prev.inc), good: true },
    { icon: 'cart-outline', c: t.red, k: 'Xarajat', a: som(cur.exp), ch: pctChange(cur.exp, prev.exp), good: false },
    { icon: 'database-outline', c: t.blue, k: 'Sof natija', a: som(net), ch: pctChange(net, prevNet), good: true },
    { icon: 'piggy-bank-outline', c: t.primary2, k: "Jamg'arma", a: som(goalsSaved), ch: pctChange(goalsSaved, prevGoals), good: true },
    { icon: 'target', c: t.yellow, k: 'Tejash darajasi', a: `${rate.toFixed(1)}%`, ch: rate - prevRate, good: true, pp: true },
  ];

  return (
    <Screen>
      <PageHeader icon="file-chart-outline" title="Hisobotlar" subtitle="Daromad, xarajat, byudjet va jamg'arma bo'yicha batafsil hisobotlar." />
      <Grid min={200}>
        <StatCard icon="wallet-outline" color={t.green} label="Jami daromad" value={som(cur.inc)} delta={pctChange(cur.inc, prev.inc)} />
        <StatCard icon="cart-outline" color={t.red} label="Jami xarajat" value={som(cur.exp)} delta={pctChange(cur.exp, prev.exp)} invert />
        <StatCard icon="database-outline" color={t.blue} label="Sof natija" value={som(net)} />
        <StatCard icon="piggy-bank-outline" color={t.primary2} label="Jamg'arma" value={som(goalsSaved)} />
        <StatCard icon="target" color={t.yellow} label="Tejash darajasi" value={`${rate.toFixed(1)}%`} />
      </Grid>
      <Grid min={300}>
        <Card title="Oylik moliyaviy hisobot" basis={380} grow={1.3} right={<Legend items={[{ name: 'Daromad', color: t.green }, { name: 'Xarajat', color: t.pink }]} />}>
          <BarChart labels={months.labels} series={[{ name: 'Daromad', data: months.inc, color: t.green }, { name: 'Xarajat', data: months.exp, color: t.pink }]} />
        </Card>
        <Card title="Xarajatlar taqsimoti" basis={320}>
          <DonutLegend size={140} center={short(cur.exp)} centerSub="so'm" showValue={false} data={byCat.map(([c, v]) => ({ label: c, value: v, color: expCat(c).color }))} />
        </Card>
        <View style={{ gap: 14 }} {...({ basis: 260 } as any)}>
          <Card title="Hisobot sozlamalari" icon="filter-variant">
            <View style={{ gap: 10 }}>
              <Select label="Hisobot turi" value={type} onChange={setType} options={[{ value: 'general', label: 'Umumiy moliyaviy hisobot' }, { value: 'incomes', label: 'Daromadlar' }, { value: 'expenses', label: 'Xarajatlar' }, { value: 'budget', label: 'Byudjet ijrosi' }]} />
              <Select label="Davr" value={range} onChange={setRange} options={[{ value: 'month', label: 'Oylik' }, { value: 'quarter', label: 'Choraklik' }, { value: 'year', label: 'Yillik' }, { value: 'all', label: 'Butun davr' }]} />
              <Btn title="Hisobotni yaratish" icon="chart-bar" onPress={generate} />
            </View>
          </Card>
          <Card title="Eksport qilish" icon="download">
            <View style={{ gap: 8 }}>
              <Btn title="Excel (.csv)" icon="microsoft-excel" variant="soft" color={t.green} onPress={generate} />
              <Btn title="PDF (.pdf)" icon="file-pdf-box" variant="soft" color={t.red} onPress={printPage} />
              <Btn title="Chop etish" icon="printer-outline" variant="soft" onPress={printPage} />
            </View>
          </Card>
        </View>
      </Grid>
      <Grid min={300}>
        <Card title="Asosiy ko'rsatkichlar" basis={360}>
          <View style={{ flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderColor: t.border }}>
            <T sub size={12} w="600" style={{ flex: 1.3 }}>Ko'rsatkich</T><T sub size={12} w="600" style={{ flex: 1 }}>Summa</T><T sub size={12} w="600" style={{ flex: 1, textAlign: 'right' }}>O'tgan davrga nisbatan</T>
          </View>
          {ind.map((r) => (
            <View key={r.k} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderColor: alpha(t.border, 0.5) }}>
              <View style={{ flex: 1.3, flexDirection: 'row', gap: 8, alignItems: 'center' }}><IconBox icon={r.icon} color={r.c} size={28} radius={8} solid={false} /><T size={13}>{r.k}</T></View>
              <T size={13} w="700" style={{ flex: 1 }}>{r.a}</T>
              <T size={13} w="700" color={(r.good ? r.ch >= 0 : r.ch <= 0) ? t.green : t.red} style={{ flex: 1, textAlign: 'right' }}>{r.ch >= 0 ? '+' : ''}{r.ch.toFixed(1)}{r.pp ? ' pp' : '%'}</T>
            </View>
          ))}
        </Card>
        <Card title="Oylik byudjet ijrosi" basis={360}>
          {budgetRows.map((r) => <HBar key={r.c} label={r.c} value={r.spent} max={r.lim} color={r.spent > r.lim ? t.red : expCat(r.c).color} right={`${fmt(r.spent)} / ${fmt(r.lim)} · ${((r.spent / r.lim) * 100).toFixed(0)}%`} />)}
          {!budgetRows.length && <T sub>Byudjet belgilanmagan</T>}
        </Card>
      </Grid>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
          <IconBox icon="calendar-range" color={t.primary} size={48} />
          <T w="800" size={17} color={t.primary2}>Yillik hisobot ({new Date().getFullYear()})</T>
          {[['Jami daromad', som(yInc)], ['Jami xarajat', som(yExp)], ['Sof natija', som(yInc - yExp)], ["O'rtacha tejash", `${yInc ? (((yInc - yExp) / yInc) * 100).toFixed(1) : 0}%`]].map(([k, v]) => (
            <View key={k}><T sub size={12}>{k}</T><T w="800" size={15}>{v}</T></View>
          ))}
          <View style={{ flex: 1 }} />
          <Btn title="Batafsil yillik hisobot" iconRight="arrow-right" variant="outline" onPress={() => exportCSV(`yillik-hisobot-${new Date().getFullYear()}`, ['Oy', 'Daromad', 'Xarajat', 'Sof natija'],
            Array.from({ length: new Date().getMonth() + 1 }, (_, m) => { const f = new Date(new Date().getFullYear(), m, 1).getTime(); const to = startOfMonth(f, 1) - 1; const a = sumBy(inIn(f, to), (x) => x.amount); const b = sumBy(exIn(f, to), (x) => x.amount); return [MONTHS[m], a, b, a - b]; }))} />
        </View>
      </Card>
    </Screen>
  );
}
