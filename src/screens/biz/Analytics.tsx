import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Card, Grid, Icon, PageHeader, Pills, RankDot, Screen, StatCard, T } from '../../components/ui';
import { Donut, Legend, LineChart, BarChart, HBar } from '../../components/charts';
import { MONTHS_SHORT, MONTHS, fmt, forecast, lastMonths, pctChange, short, som, startOfDay, startOfMonth, sumBy, groupSum } from '../../utils';
import { CAT_COLOR, EXP_COLOR, statusOf, useMetrics } from './metrics';

export function Analytics() {
  const t = useTheme();
  const { d, ctx, nav, period, cur, prev } = useMetrics();
  const [tab, setTab] = useState('general');
  const ms = useMemo(() => lastMonths(7).slice(0, 6), []); // to'liq oylar
  const mser = useMemo(() => ctx.series(ms), [ctx, ms]);
  const rev = mser.map((s) => s.revenue);
  const exp = mser.map((s) => s.expense);
  const fRev = forecast(rev, 3);
  const fExp = forecast(exp, 3);
  const now = Date.now();
  const fLabels = [1, 2, 3].map((k) => MONTHS_SHORT[new Date(startOfMonth(now, k - 1)).getMonth()] + '*');
  const topQty = ctx.topProducts(period.from, period.to, 'qty').slice(0, 5);
  const byMargin = [...d.products].map((p) => ({ p, m: ((p.sell - p.buy) / p.sell) * 100 })).sort((a, b) => b.m - a.m).slice(0, 5);
  const st = { ok: 0, low: 0, out: 0, expired: 0 } as Record<string, number>;
  d.products.forEach((p) => st[statusOf(p, nav.storeId)]++);
  const okPct = (st.ok / Math.max(1, d.products.length)) * 100;
  const breakdown = ctx.expenseBreakdown(period.from, period.to, false);
  const topExp = breakdown[0];
  const today = startOfDay(now);
  const odCust = d.customers.filter((c) => c.debt > 0 && c.due && c.due < today);
  const expGrowth = pctChange(cur.expense, prev.expense);
  const revGrowth = pctChange(cur.revenue, prev.revenue);
  const slow = ctx.topProducts(period.from, period.to, 'qty').slice(-3);
  const nextRev = fRev[0];
  const lastRev = rev[rev.length - 1];
  const insights = [
    topQty[0] && `"${topQty[0].p.name}" eng ko'p sotilmoqda (${topQty[0].qty} ${topQty[0].p.unit}) — zaxirani 20% ga oshiring.`,
    topExp && `Xarajatlarda "${topExp.label}" ulushi yuqori (${((topExp.value / Math.max(1, cur.opex)) * 100).toFixed(1)}%) — optimallashtirish tavsiya etiladi.`,
    `Kelgusi oyda daromad ${pctChange(nextRev, lastRev) >= 0 ? `${pctChange(nextRev, lastRev).toFixed(0)}% ga o'sishi` : `${Math.abs(pctChange(nextRev, lastRev)).toFixed(0)}% ga pasayishi`} kutilmoqda.`,
    slow.length && `Kam aylanadigan tovarlar: ${slow.map((x) => x.p.name).join(', ')} — aksiyalar yoki chegirma qo'llang.`,
  ].filter(Boolean) as string[];
  const risks = [
    st.low + st.out > 0 && { icon: 'alert', color: t.yellow, text: `${st.low + st.out} ta mahsulot zaxirasi kam yoki tugagan.`, route: 'warehouse' },
    odCust.length > 0 && { icon: 'alert-octagon', color: t.red, text: `${odCust.length} ta mijozda muddati o'tgan qarz (${short(sumBy(odCust, (c) => c.debt))} so'm).`, route: 'customers' },
    { icon: 'information', color: t.blue, text: `Xarajatlar o'sish sur'ati (${expGrowth.toFixed(1)}%) daromaddan ${expGrowth > revGrowth ? 'yuqori ⚠' : 'past ✓'} (${revGrowth.toFixed(1)}%).`, route: 'expenses' },
    st.expired > 0 && { icon: 'calendar-remove', color: t.primary2, text: `${st.expired} ta mahsulotning yaroqlilik muddati o'tgan.`, route: 'products' },
  ].filter(Boolean) as { icon: string; color: string; text: string; route: string }[];

  // prognoz grafigi: oxirgi 4 haqiqiy + 3 prognoz
  const actual = rev.slice(-4);
  const fcLabels = [...ms.slice(-4).map((m) => m.label), ...fLabels];
  const fcData = [...actual, ...fRev];

  return (
    <Screen>
      <PageHeader icon="chart-timeline-variant" title="Tahlil va prognoz" subtitle="Biznesingiz samaradorligini tahlil qiling va kelajak natijalarini prognoz qiling." />
      <Pills value={tab} onChange={setTab} items={[['general', 'Umumiy tahlil'], ['sales', 'Savdo tahlili'], ['products', 'Mahsulotlar tahlili'], ['expenses', 'Xarajatlar tahlili'], ['forecast', 'Prognoz'], ['ai', 'AI tavsiyalar']].map(([k, l]) => ({ key: k, label: l }))} />
      <Grid min={200}>
        <StatCard icon="database-outline" color={t.green} label="Jami daromad" value={som(cur.revenue)} delta={revGrowth} />
        <StatCard icon="layers-outline" color={t.red} label="Jami xarajat" value={som(cur.expense)} delta={expGrowth} invert />
        <StatCard icon="chart-bar" color={t.blue} label="Sof foyda" value={som(cur.profit)} delta={pctChange(cur.profit, prev.profit)} />
        <StatCard icon="percent" color={t.primary2} label="Foyda marjasi" value={`${cur.margin.toFixed(1)}%`} sub={`${cur.margin - prev.margin >= 0 ? '↗ +' : '↘ '}${(cur.margin - prev.margin).toFixed(1)} p.p.`} />
        <StatCard icon="cart-outline" color={t.yellow} label="Jami savdo" value={`${fmt(cur.count)} ta`} delta={pctChange(cur.count, prev.count)} />
      </Grid>
      {(tab === 'general' || tab === 'forecast') && (
        <Grid min={320}>
          <Card title="Asosiy ko'rsatkichlar dinamikasi" basis={420} right={<Legend items={[{ name: 'Daromad', color: t.green }, { name: 'Xarajat', color: t.red }, { name: 'Sof foyda', color: t.primary2 }]} />}>
            <LineChart labels={ms.map((m) => m.label)} series={[{ name: 'Daromad', data: rev, color: t.green }, { name: 'Xarajat', data: exp, color: t.red }, { name: 'Sof foyda', data: mser.map((s) => s.profit), color: t.primary2 }]} />
          </Card>
          <Card title="Kelgusi oylarga prognoz" basis={420} right={<Legend items={[{ name: 'Haqiqiy natija', color: t.primary2 }, { name: 'Prognoz', color: t.primary2, dashed: true }]} />}>
            <LineChart labels={fcLabels} series={[{ name: 'Daromad', data: fcData, color: t.primary2, area: true, forecastFrom: actual.length - 1 }]} />
            <View style={{ marginTop: 8, flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Badge text={`Prognoz (${fLabels[2]}): ${short(fRev[2])} so'm`} color={t.primary2} />
              <Badge text={`${pctChange(fRev[2], lastRev) >= 0 ? '↗ +' : '↘ '}${pctChange(fRev[2], lastRev).toFixed(1)}%`} color={pctChange(fRev[2], lastRev) >= 0 ? t.green : t.red} />
            </View>
          </Card>
        </Grid>
      )}
      {(tab === 'general' || tab === 'sales' || tab === 'products') && (
        <Grid min={240}>
          <Card title="Savdo tahlili" icon="cart-outline" basis={240}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><T size={24} w="800">{fmt(cur.count)} ta</T><Badge text={`${pctChange(cur.count, prev.count) >= 0 ? '+' : ''}${pctChange(cur.count, prev.count).toFixed(1)}%`} color={t.green} /></View>
            <T sub size={13} style={{ marginTop: 6 }}>O'rtacha chek: {som(cur.avgCheck)}</T>
            <T sub size={13}>Sotilgan birlik: {fmt(cur.units)}</T>
          </Card>
          <Card title="Eng ko'p sotilgan mahsulotlar" icon="medal-outline" basis={280}>
            {topQty.slice(0, 3).map((x, i) => (
              <View key={x.p.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 5 }}><RankDot n={i + 1} /><T size={13} style={{ flex: 1 }}>{x.p.name}</T><T w="700" size={13}>{x.qty} ta</T></View>
            ))}
          </Card>
          <Card title="Eng yuqori foyda keltirgan tovarlar" icon="chart-bar" basis={280}>
            {byMargin.slice(0, 3).map((x, i) => (
              <View key={x.p.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 5 }}><RankDot n={i + 1} /><T size={13} style={{ flex: 1 }}>{x.p.name}</T><T w="700" size={13}>{x.m.toFixed(1)}%</T></View>
            ))}
          </Card>
          <Card title="Zaxira va ombor tahlili" icon="cube-outline" basis={280}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Donut size={96} thickness={12} center={`${okPct.toFixed(0)}%`} data={[{ label: 'Mavjud', value: st.ok, color: t.green }, { label: 'Kam', value: st.low, color: t.yellow }, { label: 'Tugash', value: st.out + st.expired, color: t.red }]} />
              <View style={{ flex: 1, gap: 6 }}>
                {[['Mavjud zaxira', st.ok, t.green], ['Kam qolganlar', st.low, t.yellow], ['Tugagan / muddati o\'tgan', st.out + st.expired, t.red]].map(([l, v, c]) => (
                  <View key={String(l)} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c as string }} /><T size={12} style={{ flex: 1 }}>{l}</T><T size={12} w="700">{v}</T></View>
                ))}
              </View>
            </View>
          </Card>
        </Grid>
      )}
      {tab === 'products' && (
        <Card title="Kategoriyalar bo'yicha tushum">
          {Object.entries(groupSum(ctx.salesIn(period.from, period.to).flatMap((s) => s.items), (i) => ctx.pmap[i.p]?.category || 'Boshqa', (i) => i.q * i.pr)).sort((a, b) => b[1] - a[1]).map(([c, v], _, arr) => (
            <HBar key={c} label={c} value={v} max={arr[0][1]} color={CAT_COLOR[c] || t.primary} right={som(v)} />
          ))}
        </Card>
      )}
      {tab === 'expenses' && (
        <Card title="Xarajatlar tuzilmasi va o'sish">
          <BarChart labels={breakdown.map((b) => b.label.slice(0, 9))} series={[{ name: 'Xarajat', data: breakdown.map((b) => b.value), color: t.red }]} valueLabels />
          {breakdown.map((b) => <HBar key={b.label} label={b.label} value={b.value} max={breakdown[0]?.value || 1} color={EXP_COLOR[b.label] || t.primary} right={som(b.value)} />)}
        </Card>
      )}
      {(tab === 'general' || tab === 'ai' || tab === 'forecast') && (
        <Grid min={300}>
          <Card title="AI tahlil va tavsiyalar" icon="robot-outline" basis={340} right={<Badge text="AI" color={t.primary2} solid />}>
            {insights.map((s) => (
              <View key={s} style={{ flexDirection: 'row', gap: 8, paddingVertical: 5 }}><Icon name="check-circle" size={18} color={t.green} /><T size={13} style={{ flex: 1, lineHeight: 19 }}>{s}</T></View>
            ))}
          </Card>
          <Card title="Prognoz natijalari (keyingi 3 oy)" icon="target" basis={360}>
            <View style={{ flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderColor: t.border }}>
              <T sub size={12} w="600" style={{ flex: 1.2 }}>Ko'rsatkich</T>
              {[0, 1, 2].map((k) => { const dt = new Date(startOfMonth(now, k)); return <T key={k} sub size={12} w="600" style={{ flex: 1, textAlign: 'right' }}>{MONTHS[dt.getMonth()].slice(0, 3)} {dt.getFullYear()}</T>; })}
            </View>
            {[['Daromad', fRev, t.green, false], ['Xarajat', fExp, t.red, false], ['Sof foyda', fRev.map((v, i) => v - fExp[i]), t.blue, false], ['Foyda marjasi', fRev.map((v, i) => (v ? ((v - fExp[i]) / v) * 100 : 0)), t.primary2, true]].map(([l, arr, c, p]) => (
              <View key={l as string} style={{ flexDirection: 'row', paddingVertical: 9, alignItems: 'center' }}>
                <View style={{ flex: 1.2, flexDirection: 'row', gap: 6, alignItems: 'center' }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c as string }} /><T size={12.5}>{l as string}</T></View>
                {(arr as number[]).map((v, i) => <T key={i} size={12.5} w="600" style={{ flex: 1, textAlign: 'right' }}>{p ? `${v.toFixed(1)}%` : fmt(v)}</T>)}
              </View>
            ))}
          </Card>
          <Card title="Xavf va ogohlantirishlar" icon="alert" iconColor={t.red} basis={300} style={{ borderColor: alpha(t.red, 0.45) }}>
            {risks.map((r) => (
              <Pressable key={r.text} onPress={() => nav.navigate(r.route)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 10, marginBottom: 6, borderRadius: 10, backgroundColor: alpha(r.color, 0.1), borderWidth: 1, borderColor: alpha(r.color, 0.35) }}>
                <Icon name={r.icon} size={20} color={r.color} /><T size={12.5} style={{ flex: 1 }}>{r.text}</T><Icon name="chevron-right" size={18} color={t.sub} />
              </Pressable>
            ))}
          </Card>
        </Grid>
      )}
    </Screen>
  );
}
