import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Btn, Card, Grid, Icon, IconBox, PageHeader, Pills, Progress, Screen, StatCard, T, Table, Tip } from '../../components/ui';
import { DonutLegend, Legend, LineChart } from '../../components/charts';
import { DAY, exportCSV, fmt, fmtDate, groupSum, lastMonths, pctChange, printPage, short, som, startOfDay, startOfMonth, sumBy } from '../../utils';
import { CAT_COLOR, PAY_LABEL, STATUS_META, statusOf, stockOf, storeName, useMetrics } from './metrics';

type Rep = { title: string; headers: string[]; rows: (string | number)[][] };

export function Reports() {
  const t = useTheme();
  const { d, ctx, nav, period, cur, prev } = useMetrics();
  const [tab, setTab] = useState('general');
  const ms = useMemo(() => lastMonths(6), []);
  const mser = useMemo(() => ctx.series(ms), [ctx, ms]);
  const revByCat = Object.entries(groupSum(ctx.salesIn(period.from, period.to).flatMap((s) => s.items), (i) => ctx.pmap[i.p]?.category || 'Boshqa', (i) => i.q * i.pr)).sort((a, b) => b[1] - a[1]);

  const build = (key: string, from = period.from, to = period.to): Rep => {
    switch (key) {
      case 'sales': {
        const top = ctx.topProducts(from, to, 'sum');
        return { title: 'Savdo hisoboti', headers: ['Mahsulot', 'Kategoriya', 'Sotildi', 'Tushum', 'Yalpi foyda'], rows: top.map((x) => [x.p.name, x.p.category, `${x.qty} ${x.p.unit}`, fmt(x.sum), fmt(x.profit)]) };
      }
      case 'stock':
        return { title: 'Ombor hisoboti', headers: ['Mahsulot', 'Zona', 'Qoldiq', 'Minimal', 'Holat', 'Qiymat'], rows: d.products.map((p) => [p.name, p.zone, `${stockOf(p, nav.storeId)} ${p.unit}`, p.min, STATUS_META[statusOf(p, nav.storeId)].label, fmt(stockOf(p, nav.storeId) * p.buy)]) };
      case 'expenses':
        return { title: 'Xarajatlar hisoboti', headers: ['Sana', 'Nomi', 'Kategoriya', "Do'kon", 'Summa'], rows: ctx.expIn(from, to).sort((a, b) => b.t - a.t).map((e) => [fmtDate(e.t), e.name, e.category, storeName(d, e.s), fmt(e.amount)]) };
      case 'pl': {
        const s = ctx.summary(from, to);
        const br = ctx.expenseBreakdown(from, to, false);
        return { title: 'Foyda va zarar (P&L)', headers: ["Ko'rsatkich", "Summa (so'm)"], rows: [['Savdo tushumi', fmt(s.revenue)], ['Sotilgan tovar tannarxi', `-${fmt(s.cogs)}`], ['Yalpi foyda', fmt(s.revenue - s.cogs)], ...br.map((b) => [`  ${b.label}`, `-${fmt(b.value)}`]), ['Operatsion xarajatlar jami', `-${fmt(s.opex)}`], ['SOF FOYDA', fmt(s.profit)], ['Foyda marjasi', `${s.margin.toFixed(1)}%`]] };
      }
      case 'debt':
        return { title: 'Qarzdorlik hisoboti', headers: ['Tur', 'Nomi', 'Telefon', 'Qarz', 'Muddati'], rows: [...d.customers.filter((c) => c.debt).map((c) => ['Mijoz', c.name, c.phone, fmt(c.debt), c.due ? fmtDate(c.due) : '']), ...d.suppliers.filter((s) => s.debt).map((s) => ['Yetkazib beruvchi', s.name, s.phone, fmt(-s.debt), s.due ? fmtDate(s.due) : ''])] };
      case 'staff':
        return { title: 'Xodimlar hisoboti', headers: ['Xodim', 'Lavozim', "Do'kon", 'Maosh', 'Bonus', 'Jarima', 'Davomat'], rows: d.employees.map((e) => [e.name, e.role, storeName(d, e.s), fmt(e.salary), fmt(e.bonus), fmt(e.fine), `${e.worked}/${e.total}`]) };
      case 'suppliers':
        return { title: 'Yetkazib beruvchilar hisoboti', headers: ['Nomi', 'Kategoriya', 'Jami yetkazib olish', 'Qarz', 'Holat'], rows: d.suppliers.map((s) => [s.name, s.category, fmt(s.totalSupplied), fmt(s.debt), s.status]) };
      case 'cash': {
        const ss = ctx.salesIn(from, to);
        const g = groupSum(ss, (s) => s.pay, (s) => s.total);
        const ex = groupSum(ctx.expIn(from, to), (e) => e.pay, (e) => e.amount);
        const pur = sumBy(ctx.purIn(from, to), (p) => p.paid);
        return { title: 'Pul oqimi (Cash Flow)', headers: ['Yo\'nalish', 'Turi', 'Summa'], rows: [...Object.entries(g).map(([k, v]) => ['Kirim', PAY_LABEL[k], fmt(v)]), ...Object.entries(ex).map(([k, v]) => ['Chiqim (xarajat)', PAY_LABEL[k], fmt(-v)]), ['Chiqim (xarid)', 'Yetkazib beruvchilar', fmt(-pur)], ['SOF OQIM', '', fmt(sumBy(Object.values(g), (x) => x) - sumBy(Object.values(ex), (x) => x) - pur)]] };
      }
      default:
        return { title: 'Umumiy hisobot', headers: ["Ko'rsatkich", 'Joriy davr', "O'tgan davr", "O'sish"], rows: [['Daromad', fmt(cur.revenue), fmt(prev.revenue), `${pctChange(cur.revenue, prev.revenue).toFixed(1)}%`], ['Xarajat', fmt(cur.expense), fmt(prev.expense), `${pctChange(cur.expense, prev.expense).toFixed(1)}%`], ['Sof foyda', fmt(cur.profit), fmt(prev.profit), `${pctChange(cur.profit, prev.profit).toFixed(1)}%`], ['Cheklar soni', cur.count, prev.count, `${pctChange(cur.count, prev.count).toFixed(1)}%`]] };
    }
  };
  const exp = (key: string, from?: number, to?: number, suffix = '') => { const r = build(key, from, to); exportCSV(`${r.title}${suffix}`.replace(/[^\w\-а-яё ]/gi, '').trim().replace(/\s+/g, '-').toLowerCase() || 'hisobot', r.headers, r.rows); };

  const tabs = [['general', 'Umumiy hisobot'], ['sales', 'Savdo hisoboti'], ['stock', 'Ombor hisoboti'], ['expenses', 'Xarajatlar hisoboti'], ['pl', 'Foyda va zarar'], ['debt', 'Qarzdorlik'], ['staff', 'Xodimlar'], ['suppliers', 'Yetkazib beruvchilar']];
  const now = Date.now();
  const quick: [string, string, () => void][] = [
    ['calendar-today', 'Kunlik hisobot', () => exp('general', startOfDay(now), now, '-kunlik')],
    ['calendar-week', 'Haftalik hisobot', () => exp('sales', now - 7 * DAY, now, '-haftalik')],
    ['calendar-month', 'Oylik hisobot', () => exp('pl', startOfMonth(now), now, '-oylik')],
    ['calendar-range', 'Yillik hisobot', () => exp('pl', new Date(new Date().getFullYear(), 0, 1).getTime(), now, '-yillik')],
    ['scale-balance', 'Foyda va zarar (P&L)', () => exp('pl')],
    ['cash-sync', "Pul oqimi (Cash Flow)", () => exp('cash')],
    ['cube-outline', "Ombor qoldig'i", () => exp('stock')],
    ['account-cash-outline', 'Qarzdorlik hisoboti', () => exp('debt')],
    ['account-group-outline', "Xodimlar bo'yicha hisobot", () => exp('staff')],
  ];
  const finRows = [
    { icon: 'database-outline', c: t.green, k: 'Daromad', a: cur.revenue, b: prev.revenue, bar: 1 },
    { icon: 'layers-outline', c: t.red, k: 'Xarajat', a: cur.expense, b: prev.expense, bar: cur.revenue ? cur.expense / cur.revenue : 0, inv: true },
    { icon: 'chart-bar', c: t.blue, k: 'Sof foyda', a: cur.profit, b: prev.profit, bar: cur.revenue ? cur.profit / cur.revenue : 0 },
  ];
  const rep = build(tab);

  return (
    <Screen>
      <PageHeader icon="file-chart-outline" title="Hisobotlar" subtitle="Biznesingiz bo'yicha barcha moliyaviy va operatsion hisobotlar."
        actions={<>
          <Btn title="Hisobot yaratish" icon="plus" onPress={() => exp(tab === 'general' ? 'pl' : tab)} />
          <Btn title="Excel" icon="microsoft-excel" variant="ghost" onPress={() => exp(tab)} />
          <Btn title="PDF" icon="file-pdf-box" variant="ghost" onPress={printPage} />
          <Btn title="Chop etish" icon="printer-outline" variant="ghost" onPress={printPage} />
        </>} />
      <Pills value={tab} onChange={setTab} items={tabs.map(([k, l]) => ({ key: k, label: l }))} />
      <Grid min={200}>
        <StatCard icon="database-outline" color={t.green} label="Jami daromad" value={som(cur.revenue)} delta={pctChange(cur.revenue, prev.revenue)} />
        <StatCard icon="layers-outline" color={t.red} label="Jami xarajat" value={som(cur.expense)} delta={pctChange(cur.expense, prev.expense)} invert />
        <StatCard icon="chart-bar" color={t.blue} label="Sof foyda" value={som(cur.profit)} delta={pctChange(cur.profit, prev.profit)} />
        <StatCard icon="percent" color={t.primary2} label="Foyda marjasi" value={`${cur.margin.toFixed(1)}%`} sub={`${(cur.margin - prev.margin >= 0 ? '+' : '')}${(cur.margin - prev.margin).toFixed(1)} p.p.`} />
        <StatCard icon="cart-outline" color={t.yellow} label="Jami savdo" value={`${fmt(cur.count)} ta`} delta={pctChange(cur.count, prev.count)} />
      </Grid>
      {tab === 'general' ? (
        <>
          <Grid min={300}>
            <Card title="Daromad, xarajat va foyda dinamikasi" basis={460} grow={1.8} right={<Legend items={[{ name: 'Daromad', color: t.green }, { name: 'Xarajat', color: t.red }, { name: 'Sof foyda', color: t.primary2 }]} />}>
              <LineChart labels={ms.map((m) => m.label)} series={[{ name: 'Daromad', data: mser.map((s) => s.revenue), color: t.green }, { name: 'Xarajat', data: mser.map((s) => s.expense), color: t.red }, { name: 'Sof foyda', data: mser.map((s) => s.profit), color: t.primary2 }]} />
            </Card>
            <Card title="Daromad tarkibi" basis={300}>
              <DonutLegend size={130} center={short(cur.revenue)} centerSub="so'm" showValue={false} data={revByCat.map(([c, v]) => ({ label: c, value: v, color: CAT_COLOR[c] || '#94A3B8' }))} />
            </Card>
            <Card title="Tezkor hisobotlar" basis={260}>
              {quick.map(([i, l, on]) => (
                <Pressable key={l} onPress={on} style={({ hovered }: any) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9, borderRadius: 10, marginBottom: 5, borderWidth: 1, borderColor: t.border, backgroundColor: hovered ? t.card2 : 'transparent' })}>
                  <Icon name={i} size={18} color={t.primary2} /><T size={13} style={{ flex: 1 }}>{l}</T><Icon name="download" size={16} color={t.sub} />
                </Pressable>
              ))}
            </Card>
          </Grid>
          <Card title={`Moliyaviy hisobot (${period.label})`}>
            <View style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderColor: t.border }}>
              {["Ko'rsatkich", "Summa (so'm)", "O'tgan davr", "O'sish", 'Taqqoslash'].map((h, i) => <T key={h} sub size={12} w="600" style={{ flex: i === 4 ? 2 : 1 }}>{h}</T>)}
            </View>
            {[...finRows,
              { icon: 'percent', c: t.primary2, k: 'Foyda marjasi', a: cur.margin, b: prev.margin, pct: true },
              { icon: 'cart-outline', c: t.yellow, k: 'Jami savdo (son)', a: cur.count, b: prev.count, cnt: true },
              { icon: 'receipt', c: t.blue, k: "O'rtacha chek", a: cur.avgCheck, b: prev.avgCheck }].map((r: any) => {
              const g = r.pct ? r.a - r.b : pctChange(r.a, r.b);
              const good = r.inv ? g <= 0 : g >= 0;
              return (
                <View key={r.k} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderColor: alpha(t.border, 0.5) }}>
                  <View style={{ flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center' }}><IconBox icon={r.icon} color={r.c} size={26} radius={7} solid={false} /><T size={13}>{r.k}</T></View>
                  <T size={13} w="700" style={{ flex: 1 }}>{r.pct ? `${r.a.toFixed(1)}%` : r.cnt ? `${fmt(r.a)} ta` : fmt(r.a)}</T>
                  <T size={13} sub style={{ flex: 1 }}>{r.pct ? `${r.b.toFixed(1)}%` : r.cnt ? `${fmt(r.b)} ta` : fmt(r.b)}</T>
                  <T size={13} w="700" color={good ? t.green : t.red} style={{ flex: 1 }}>{g >= 0 ? '+' : ''}{g.toFixed(1)}{r.pct ? ' p.p.' : '%'}</T>
                  <View style={{ flex: 2, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {r.bar !== undefined ? <><View style={{ flex: 1 }}><Progress value={r.bar} color={r.c} height={10} /></View><T size={12} sub style={{ width: 50 }}>{(r.bar * 100).toFixed(1)}%</T></> : null}
                  </View>
                </View>
              );
            })}
          </Card>
          <Tip title="Xulosa" icon="chart-box-outline" text={`${period.label} davomida daromad ${pctChange(cur.revenue, prev.revenue).toFixed(1)}% ga, sof foyda esa ${pctChange(cur.profit, prev.profit).toFixed(1)}% ga ${cur.profit >= prev.profit ? 'oshgan' : "o'zgargan"}. Foyda marjasi ${cur.margin.toFixed(1)}% ni tashkil etmoqda.`}
            action={<Btn small title="Batafsil tahlil" iconRight="arrow-right" variant="soft" onPress={() => nav.navigate('analytics')} />} />
        </>
      ) : (
        <Card title={rep.title} right={<Btn small title="Excel" icon="download" variant="soft" onPress={() => exp(tab)} />}>
          <Table minWidth={720} data={rep.rows} rowKey={(_, i) => String(i)}
            columns={rep.headers.map((h, i) => ({ key: String(i), title: h, flex: i === 0 ? 1.6 : 1, render: (r: (string | number)[]) => {
              const v = String(r[i]);
              const bold = /^(SOF|Yalpi)/.test(String(r[0]));
              return <T size={13} w={bold ? '800' : '400'} color={v.startsWith('-') && i > 0 ? t.red : undefined} numberOfLines={1}>{v}</T>;
            } }))} />
        </Card>
      )}
    </Screen>
  );
}
