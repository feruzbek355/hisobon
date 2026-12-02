import React, { useMemo } from 'react';
import { View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Btn, Card, Grid, KV, PageHeader, Screen, StatCard, T, Tip } from '../../components/ui';
import { BarChart, DonutLegend, Legend, LineChart } from '../../components/charts';
import { DAY, MONTHS, buckets, exportCSV, fmt, groupSum, lastMonths, pctChange, printPage, short, som } from '../../utils';
import { CAT_COLOR, useMetrics } from './metrics';

export function Finance() {
  const t = useTheme();
  const { ctx, period, cur, prev } = useMetrics();
  const bs = useMemo(() => buckets(period.from, period.to), [period]);
  const ser = useMemo(() => ctx.series(bs), [ctx, bs]);
  const ms = useMemo(() => lastMonths(6), []);
  const mser = useMemo(() => ctx.series(ms), [ctx, ms]);
  const breakdown = ctx.expenseBreakdown(period.from, period.to);
  const revByCat = Object.entries(groupSum(ctx.salesIn(period.from, period.to).flatMap((s) => s.items), (i) => ctx.pmap[i.p]?.category || 'Boshqa', (i) => i.q * i.pr)).sort((a, b) => b[1] - a[1]);
  const days = Math.max(1, Math.round((Math.min(period.to, Date.now()) - period.from) / DAY));
  const roi = cur.expense ? (cur.profit / cur.expense) * 100 : 0;
  const topProfit = ctx.topProducts(period.from, period.to, 'profit')[0];
  const rent = breakdown.find((b) => b.label === 'Ijara')?.value || 0;

  return (
    <Screen>
      <PageHeader icon="chart-bar" title="Daromad va foyda" subtitle="Biznesingizning daromad, xarajat va foydasini tahlil qiling."
        actions={<>
          <Btn title="Hisobot (PDF)" icon="download" variant="ghost" onPress={printPage} />
          <Btn title="Excel" icon="microsoft-excel" variant="ghost" onPress={() => exportCSV('daromad-foyda', ['Oy', 'Daromad', 'Xarajat', 'Sof foyda', 'Marja'], ms.map((m, i) => [m.label, Math.round(mser[i].revenue), Math.round(mser[i].expense), Math.round(mser[i].profit), mser[i].margin.toFixed(1) + '%']))} />
        </>} />
      <Grid min={220}>
        <StatCard icon="database-outline" color={t.green} label="Jami daromad" value={som(cur.revenue)} delta={pctChange(cur.revenue, prev.revenue)} sub="(o'tgan davrga nisbatan)" />
        <StatCard icon="layers-outline" color={t.red} label="Jami xarajat" value={som(cur.expense)} delta={pctChange(cur.expense, prev.expense)} invert />
        <StatCard icon="chart-bar" color={t.blue} label="Sof foyda" value={som(cur.profit)} delta={pctChange(cur.profit, prev.profit)} />
        <StatCard icon="percent" color={t.primary2} label="Foyda marjasi" value={`${cur.margin.toFixed(1)}%`} sub="(Sof foyda / Daromad)" />
      </Grid>
      <Grid min={300}>
        <Card title="Daromad va xarajat dinamikasi" basis={440} grow={1.5} right={<Legend items={[{ name: 'Daromad', color: t.green }, { name: 'Xarajat', color: t.red }]} />}>
          <LineChart labels={bs.map((b) => b.label)} series={[{ name: 'Daromad', data: ser.map((s) => s.revenue), color: t.green, area: true }, { name: 'Xarajat', data: ser.map((s) => s.expense), color: t.red, area: true }]} />
        </Card>
        <Card title="Sof foyda dinamikasi (oylik)" basis={320}>
          <BarChart labels={ms.map((m) => m.label)} series={[{ name: 'Sof foyda', data: mser.map((s) => s.profit), color: t.primary2 }]} valueLabels highlightLast />
        </Card>
        <Card title="Daromad tuzilmasi" basis={300}>
          <DonutLegend size={130} center={short(cur.revenue)} centerSub="so'm" showValue={false} data={revByCat.map(([c, v]) => ({ label: c, value: v, color: CAT_COLOR[c] || '#94A3B8' }))} />
        </Card>
      </Grid>
      <Grid min={300}>
        <Card title="Oylik moliyaviy natijalar" basis={480} grow={1.6}>
          <View style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderColor: t.border }}>
            {['Oy', 'Daromad', 'Xarajat', 'Sof foyda', 'Marja', "O'sish"].map((h, i) => <T key={h} size={12} sub w="600" style={{ flex: i === 0 ? 1.3 : 1, textAlign: i ? 'right' : 'left' }}>{h}</T>)}
          </View>
          {[...ms].reverse().map((m, ri) => {
            const i = ms.length - 1 - ri;
            const s = mser[i];
            const g = i > 0 ? pctChange(s.profit, mser[i - 1].profit) : null;
            return (
              <View key={m.label} style={{ flexDirection: 'row', paddingVertical: 9, paddingHorizontal: 6, borderRadius: 10, backgroundColor: ri === 0 ? alpha(t.primary, 0.25) : 'transparent' }}>
                <T size={12.5} w={ri === 0 ? '700' : '500'} style={{ flex: 1.3 }}>{MONTHS[new Date(m.from).getMonth()]} {new Date(m.from).getFullYear()}</T>
                <T size={12.5} style={{ flex: 1, textAlign: 'right' }}>{fmt(s.revenue)}</T>
                <T size={12.5} style={{ flex: 1, textAlign: 'right' }}>{fmt(s.expense)}</T>
                <T size={12.5} w="700" color={s.profit >= 0 ? t.green : t.red} style={{ flex: 1, textAlign: 'right' }}>{fmt(s.profit)}</T>
                <T size={12.5} style={{ flex: 1, textAlign: 'right' }}>{s.margin.toFixed(1)}%</T>
                <T size={12.5} w="600" color={g === null ? t.sub : g >= 0 ? t.green : t.red} style={{ flex: 1, textAlign: 'right' }}>{g === null ? '—' : `${g >= 0 ? '↗ +' : '↘ '}${g.toFixed(1)}%`}</T>
              </View>
            );
          })}
        </Card>
        <Card title={`Xarajatlar tarkibi (${short(cur.expense)})`} basis={320}>
          <DonutLegend size={130} center={short(cur.expense)} centerSub="so'm" showValue={false} data={breakdown} />
        </Card>
        <Card title="Asosiy ko'rsatkichlar" basis={280}>
          <KV icon="chart-line" color={t.primary2} k="O'rtacha kunlik daromad" v={som(cur.revenue / days)} />
          <KV icon="layers-outline" color={t.red} k="O'rtacha kunlik xarajat" v={som(cur.expense / days)} />
          <KV icon="percent" color={t.blue} k="O'rtacha kunlik foyda" v={som(cur.profit / days)} />
          <KV icon="cart-outline" color={t.green} k="O'rtacha chek (savdo)" v={som(cur.avgCheck)} />
          <KV icon="trending-up" color={t.green} k="Rentabellik (ROI)" v={`${roi.toFixed(1)}%`} />
        </Card>
      </Grid>
      <Tip text={`${rent ? `Ijara xarajatlari davr xarajatlarining ${((rent / Math.max(1, cur.opex)) * 100).toFixed(0)}% ini tashkil etadi — doimiy xarajatlarni 5–10% ga optimallashtirish foydani oshiradi. ` : ''}${topProfit ? `Eng yuqori foyda "${topProfit.p.name}" mahsulotidan kelmoqda (${som(topProfit.profit)}) — ushbu tovar zaxirasini oshirish tavsiya etiladi.` : ''}`} />
    </Screen>
  );
}
