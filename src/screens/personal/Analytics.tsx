import React from 'react';
import { View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Card, Grid, Icon, IconBox, PageHeader, Progress, Screen, StatCard, T } from '../../components/ui';
import { BarChart, DonutLegend, Legend, LineChart } from '../../components/charts';
import { MONTHS, MONTHS_SHORT, forecast, groupSum, pctChange, short, som, startOfMonth, sumBy } from '../../utils';
import { expCat, usePM } from './pm';

export function PAnalytics() {
  const t = useTheme();
  const { d, period, cur, prev, months, exIn, prevFrom, prevTo } = usePM();
  const net = cur.inc - cur.exp;
  const prevNet = prev.inc - prev.exp;
  const rate = cur.inc ? (net / cur.inc) * 100 : 0;
  const ms = startOfMonth(Date.now());
  const budgetTotal = sumBy(Object.values(d.budgets), (x) => x);
  const monthSpent = sumBy(exIn(ms, Date.now()), (e) => e.amount);
  const compliance = budgetTotal ? Math.max(0, Math.min(100, 100 - Math.max(0, ((monthSpent - budgetTotal) / budgetTotal) * 100))) : 100;
  const curCat = groupSum(exIn(period.from, period.to), (e) => e.category, (e) => e.amount);
  const prevCat = groupSum(exIn(prevFrom, prevTo), (e) => e.category, (e) => e.amount);
  const cats = Object.keys({ ...curCat, ...prevCat }).sort((a, b) => (curCat[b] || 0) - (curCat[a] || 0));
  const netSeries = months.inc.map((v, i) => v - months.exp[i]);
  // to'liq oylar bo'yicha prognoz
  const fullInc = months.inc.slice(0, -1);
  const fullExp = months.exp.slice(0, -1);
  const fInc = forecast(fullInc, 3);
  const fExp = forecast(fullExp, 3);
  const now = Date.now();
  const fLabels = [0, 1, 2].map((k) => new Date(startOfMonth(now, k)));
  const trendLabels = [...months.labels.slice(0, -1), ...fLabels.map((d) => MONTHS_SHORT[d.getMonth()] + '*')];
  const trendData = [...fullInc, ...fInc];
  const food = curCat['Oziq-ovqat'] || 0;
  const tips = [
    food && `Oziq-ovqat xarajatlarini 10–15% ga qisqartirish mumkin (${som(food * 0.12)}).`,
    `Har oy kamida ${som(Math.max(300000, Math.round((cur.inc * 0.2) / 10000) * 10000))} zaxira jamg'arib boring.`,
    (curCat['Transport'] || 0) <= (prevCat['Transport'] || 0) ? 'Transport xarajatlari barqaror — yaxshi.' : `Transport xarajatlari ${pctChange(curCat['Transport'] || 0, prevCat['Transport'] || 0).toFixed(0)}% ga oshdi.`,
    rate < 30 ? `Tejash darajasini ${Math.ceil(35 - rate)}% ga oshirish tavsiya etiladi.` : "Tejash darajangiz a'lo — davom eting!",
  ].filter(Boolean) as string[];

  return (
    <Screen>
      <PageHeader icon="chart-bar" title="Moliya tahlili" subtitle="Moliyaviy holatingizni tahlil qiling, tendensiyalarni ko'ring va prognoz oling." />
      <Grid min={200}>
        <StatCard icon="wallet-outline" color={t.green} label="Jami daromad" value={som(cur.inc)} delta={pctChange(cur.inc, prev.inc)} />
        <StatCard icon="cart-outline" color={t.red} label="Jami xarajat" value={som(cur.exp)} delta={pctChange(cur.exp, prev.exp)} invert />
        <StatCard icon="database-outline" color={t.blue} label="Sof natija (tejam)" value={som(net)} delta={pctChange(net, prevNet)} />
        <StatCard icon="speedometer" color={t.primary2} label="Tejash darajasi" value={`${rate.toFixed(1)}%`} sub={<View style={{ marginTop: 6 }}><Progress value={rate / 100} color={t.green} /></View>} />
        <StatCard icon="target" color={t.yellow} label="Byudjetga rioya" value={`${compliance.toFixed(0)}%`} sub={<View style={{ marginTop: 6 }}><Progress value={compliance / 100} color={t.green} /></View>} />
      </Grid>
      <Grid min={300}>
        <Card title="Daromad va xarajatlar dinamikasi" basis={400} grow={1.3} right={<Legend items={[{ name: 'Daromad', color: t.green }, { name: 'Xarajat', color: t.pink }, { name: 'Sof natija', color: t.blue }]} />}>
          <BarChart labels={months.labels} series={[{ name: 'Daromad', data: months.inc, color: t.green }, { name: 'Xarajat', data: months.exp, color: t.pink }]} line={{ name: 'Sof natija', data: netSeries, color: t.blue }} />
        </Card>
        <Card title="Xarajatlar tarkibi" basis={320}>
          <DonutLegend size={140} center={short(cur.exp)} centerSub="so'm" showValue={false} data={cats.filter((c) => curCat[c]).map((c) => ({ label: c, value: curCat[c], color: expCat(c).color }))} />
        </Card>
        <Card title="Asosiy xulosalar" icon="star-four-points" basis={260}>
          {[`Bu davrda ${som(net)} ${net >= 0 ? 'tejadingiz' : 'kamomad'} (${rate.toFixed(1)}%).`, `Daromad o'tgan davrga nisbatan ${pctChange(cur.inc, prev.inc).toFixed(0)}% ga ${cur.inc >= prev.inc ? 'oshgan' : 'kamaygan'}.`,
            `Xarajatlar o'zgarishi ${pctChange(cur.exp, prev.exp).toFixed(0)}% ni tashkil etdi.`, `Byudjetga rioya qilish darajasi — ${compliance.toFixed(0)}%.`].map((s) => (
            <View key={s} style={{ flexDirection: 'row', gap: 8, paddingVertical: 5 }}><Icon name="checkbox-marked" size={18} color={t.green} /><T size={12.5} style={{ flex: 1 }}>{s}</T></View>
          ))}
        </Card>
      </Grid>
      <Grid min={300}>
        <Card title="Moliyaviy holat ko'rsatkichlari" basis={380}>
          <Grid min={110} gap={10}>
            {[['chart-bar', 'Tejash miqdori', som(net), t.primary2], ['percent', 'Tejash darajasi', `${rate.toFixed(1)}%`, t.yellow], ['scale-balance', 'Daromad/Xarajat', `${(cur.exp ? cur.inc / cur.exp : 0).toFixed(2)}x`, t.blue], ['trending-up', "O'sish (daromad)", `${pctChange(cur.inc, prev.inc) >= 0 ? '+' : ''}${pctChange(cur.inc, prev.inc).toFixed(0)}%`, t.green]].map(([i, l, v, c]) => (
              <View key={l} style={{ padding: 12, borderRadius: 14, alignItems: 'center', gap: 6, backgroundColor: alpha(c, 0.08), borderWidth: 1, borderColor: alpha(c, 0.3) }}>
                <Icon name={i} size={24} color={c} /><T size={11.5} sub center>{l}</T><T w="800" size={14} center>{v}</T>
              </View>
            ))}
          </Grid>
        </Card>
        <Card title="6 oylik trend va prognoz" basis={400} grow={1.3} right={<Legend items={[{ name: 'Haqiqiy natija', color: t.primary2 }, { name: 'Prognoz', color: t.primary2, dashed: true }]} />}>
          <LineChart height={190} labels={trendLabels} series={[{ name: 'Daromad', data: trendData, color: t.primary2, area: true, forecastFrom: fullInc.length - 1 }]} />
        </Card>
      </Grid>
      <Grid min={300}>
        <Card title="Kategoriyalar bo'yicha o'zgarish" basis={300}>
          {cats.map((c) => {
            const ch = pctChange(curCat[c] || 0, prevCat[c] || 0);
            const k = expCat(c);
            return (
              <View key={c} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                <IconBox icon={k.icon} color={k.color} size={28} radius={8} solid={false} /><T size={13} style={{ flex: 1 }}>{c}</T>
                <T w="700" size={13} color={Math.abs(ch) < 1 ? t.sub : ch > 0 ? t.red : t.green}>{ch > 0 ? '+' : ''}{ch.toFixed(0)}% {Math.abs(ch) < 1 ? '–' : ch > 0 ? '▲' : '▼'}</T>
              </View>
            );
          })}
        </Card>
        <Card title="Prognoz (keyingi 3 oy)" basis={380} grow={1.3}>
          <View style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderColor: t.border }}>
            {['Oy', 'Kutiladigan daromad', 'Kutiladigan xarajat', 'Kutiladigan tejash'].map((h, i) => <T key={h} sub size={12} w="600" style={{ flex: i ? 1.2 : 0.8 }}>{h}</T>)}
          </View>
          {fLabels.map((dt, i) => (
            <View key={i} style={{ flexDirection: 'row', paddingVertical: 10, borderBottomWidth: 1, borderColor: alpha(t.border, 0.5) }}>
              <T size={13} style={{ flex: 0.8 }}>{MONTHS[dt.getMonth()]}</T>
              <T size={13} style={{ flex: 1.2 }}>{som(fInc[i])}</T>
              <T size={13} style={{ flex: 1.2 }}>{som(fExp[i])}</T>
              <T size={13} w="700" color={fInc[i] - fExp[i] >= 0 ? t.green : t.red} style={{ flex: 1.2 }}>{som(fInc[i] - fExp[i])}</T>
            </View>
          ))}
        </Card>
        <Card title="AI tavsiyalar" icon="robot-outline" basis={280}>
          {tips.map((s) => <View key={s} style={{ flexDirection: 'row', gap: 8, paddingVertical: 5 }}><Icon name="lightbulb-on" size={17} color={t.yellow} /><T size={12.5} style={{ flex: 1 }}>{s}</T></View>)}
        </Card>
      </Grid>
    </Screen>
  );
}
