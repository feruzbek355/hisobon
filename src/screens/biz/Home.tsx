import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '../../theme';
import { Avatar, Btn, Card, Grid, Icon, IconBox, ListRow, Screen, StatCard, T, useWide } from '../../components/ui';
import { DonutLegend, LineChart } from '../../components/charts';
import { useStore } from '../../store';
import { buckets, exportCSV, fmt, fmtDate, lastMonths, pctChange, short, som, startOfMonth } from '../../utils';
import { makeCtx, statusOf, useMetrics } from './metrics';
import { PosModal } from './Pos';

export function BizHome() {
  const t = useTheme();
  const { phone } = useWide();
  const { account } = useStore();
  const { d, sales, ctx, nav, period, cur, prev } = useMetrics();
  const [pos, setPos] = useState(false);
  const bs = useMemo(() => buckets(period.from, period.to), [period]);
  const ser = useMemo(() => ctx.series(bs), [ctx, bs]);
  const salaryFund = d.employees.filter((e) => nav.storeId === 'all' || e.s === nav.storeId).reduce((a, e) => a + e.salary + e.bonus - e.fine, 0);
  const emps = d.employees.filter((e) => nav.storeId === 'all' || e.s === nav.storeId);
  const breakdown = useMemo(() => ctx.expenseBreakdown(period.from, period.to), [ctx, period]);
  const storeStats = useMemo(() => d.stores.map((s) => {
    const c = makeCtx(d, sales, s.id);
    const a = c.summary(period.from, period.to);
    const b = c.summary(period.from - (period.to - period.from + 1), period.from - 1);
    return { s, a, delta: pctChange(a.revenue, b.revenue) };
  }), [d, sales, period]);
  const statusCount = { ok: 0, low: 0, out: 0, expired: 0 } as Record<string, number>;
  d.products.forEach((p) => statusCount[statusOf(p, nav.storeId)]++);
  const totalUnits = d.products.reduce((a, p) => a + (nav.storeId === 'all' ? Object.values(p.stock).reduce((x, y) => x + y, 0) : p.stock[nav.storeId] || 0), 0);
  const spark = (k: 'revenue' | 'profit' | 'expense') => ser.map((s) => s[k]);

  const quick = [
    { icon: 'cart-plus', label: 'Yangi savdo (Kassa)', on: () => setPos(true) },
    { icon: 'package-variant-plus', label: "Mahsulot qo'shish", on: () => nav.navigate('products', { action: 'add' }) },
    { icon: 'account-plus-outline', label: "Xodim qo'shish", on: () => nav.navigate('employees', { action: 'add' }) },
    { icon: 'file-document-edit-outline', label: 'Xarajat kiritish', on: () => nav.navigate('expenses', { action: 'add' }) },
  ];

  const monthReport = () => {
    const ms = lastMonths(6);
    const rows = ms.map((m) => { const s = ctx.summary(m.from, m.to); return [m.label, Math.round(s.revenue), Math.round(s.expense), Math.round(s.profit), s.margin.toFixed(1) + '%', s.count]; });
    exportCSV('oylik-hisobot', ['Oy', 'Daromad', 'Xarajat', 'Sof foyda', 'Marja', 'Cheklar'], rows);
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <Avatar name={account?.name || ''} size={phone ? 44 : 54} color="#7C3AED" />
        <View style={{ flex: 1, minWidth: 200 }}>
          <T size={phone ? 19 : 24} w="800">Xush kelibsiz, {account?.name}! 👋</T>
          <T sub size={13}>{d.variant === 'small' ? `${d.stores[0]?.name} • ${period.label}` : `Korporativ • ${d.stores.length} ta do'kon • ${period.label}`}</T>
        </View>
        <Btn title="Yangi operatsiya" icon="plus" onPress={() => setPos(true)} />
      </View>

      <Grid min={220}>
        <StatCard icon="database-outline" color={t.green} label="Umumiy savdo" value={som(cur.revenue)} delta={pctChange(cur.revenue, prev.revenue)} spark={spark('revenue')} />
        <StatCard icon="trending-up" color={t.blue} label="Sof foyda" value={som(cur.profit)} delta={pctChange(cur.profit, prev.profit)} spark={spark('profit')} />
        <StatCard icon="cart-outline" color={t.primary2} label="Xarajatlar" value={som(cur.expense)} delta={pctChange(cur.expense, prev.expense)} invert spark={spark('expense')} />
        <StatCard icon="account-group-outline" color={t.yellow} label="Ish haqi (xodimlar)" value={som(salaryFund)} sub={`(${emps.length} xodim)`} />
      </Grid>

      <Grid min={300}>
        <Card title="Savdo dinamikasi" basis={460} grow={2}>
          <LineChart labels={bs.map((b) => b.label)} series={[{ name: 'Savdo', data: ser.map((s) => s.revenue), color: t.primary2, area: true }]} />
        </Card>
        <Card title="Xarajatlar tarkibi" basis={340}>
          <DonutLegend data={breakdown.slice(0, 6)} center={short(cur.expense)} centerSub="so'm" format={som} showValue={false} />
        </Card>
        <Card title="Tezkor amallar" icon="lightning-bolt" iconColor={t.yellow} basis={240}>
          <View style={{ gap: 8 }}>
            {quick.map((q) => (
              <Pressable key={q.label} onPress={q.on} style={({ hovered }: any) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: t.border, backgroundColor: hovered ? t.card2 : 'transparent' })}>
                <IconBox icon={q.icon} color={t.primary} size={34} solid={false} radius={10} />
                <T size={13.5} w="600" style={{ flex: 1 }}>{q.label}</T>
                <Icon name="chevron-right" size={18} color={t.sub} />
              </Pressable>
            ))}
          </View>
        </Card>
      </Grid>

      <Grid min={260}>
        {d.variant === 'small' ? (
          <Card title="Eng ko'p sotilgan tovarlar" icon="trophy-outline" basis={380} grow={1.4}>
            {ctx.topProducts(period.from, period.to, 'qty').slice(0, 5).map((x, i) => (
              <View key={x.p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                <T sub w="700" style={{ width: 18 }}>{i + 1}</T><T size={20}>{x.p.icon}</T>
                <T size={13.5} style={{ flex: 1 }}>{x.p.name}</T><T sub size={12}>{x.qty} {x.p.unit}</T><T w="700" size={13}>{som(x.sum)}</T>
              </View>
            ))}
          </Card>
        ) : <Card title="Do'konlarim" basis={380} grow={1.4} right={<Btn small title="Yangi do'kon" icon="plus" onPress={() => nav.navigate('stores', { action: 'add' })} />}>
          {storeStats.map(({ s, a, delta }) => (
            <Pressable key={s.id} onPress={() => nav.navigate('stores', { id: s.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
              <IconBox icon="storefront" color={s.main ? t.primary : t.blue} size={42} />
              <View style={{ flex: 1 }}>
                <T w="700" size={14}>{s.name}</T>
                <T sub size={12}>{s.city} · Savdo: {short(a.revenue)} so'm</T>
              </View>
              <T size={12.5} w="700" color={delta >= 0 ? t.green : t.red}>{delta >= 0 ? '↗' : '↘'} {delta > 0 ? '+' : ''}{delta.toFixed(1)}%</T>
              <Icon name="chevron-right" size={18} color={t.sub} />
            </Pressable>
          ))}
        </Card>}
        <Card title="Xodimlar" basis={240}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ alignItems: 'center' }}><IconBox icon="account-group" color={t.primary} size={48} /><T w="800" size={18} style={{ marginTop: 6 }}>{emps.length} nafar</T><T sub size={11.5}>Faol xodimlar</T></View>
            <View style={{ flex: 1, gap: 6 }}>
              {[['Ishda', 'ishda', t.green], ["Ta'tilda", 'tatilda', t.yellow], ['Kasal', 'kasal', t.muted]].map(([l, k, c]) => (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} /><T size={13} style={{ flex: 1 }}>{l}</T>
                  <T w="700">{emps.filter((e) => e.status === k).length}</T>
                </View>
              ))}
            </View>
          </View>
        </Card>
        <Card title="Ombor" basis={240}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ alignItems: 'center' }}><IconBox icon="cube-outline" color={t.blue} size={48} /><T w="800" size={18} style={{ marginTop: 6 }}>{fmt(totalUnits)}</T><T sub size={11.5}>Jami birlik</T></View>
            <View style={{ flex: 1, gap: 6 }}>
              {[['Yetarli', statusCount.ok, t.green], ['Kam', statusCount.low, t.yellow], ['Tugagan', statusCount.out, t.red], ["Muddati o'tgan", statusCount.expired, t.primary2]].map(([l, v, c]) => (
                <View key={String(l)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c as string }} /><T size={13} style={{ flex: 1 }}>{l}</T><T w="700">{v}</T>
                </View>
              ))}
            </View>
          </View>
        </Card>
      </Grid>

      <Grid min={300}>
        <Card basis={420} grow={2}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <IconBox icon="file-chart-outline" color={t.primary} size={46} />
            <View style={{ flex: 1, minWidth: 180 }}>
              <T w="700" size={15}>Oylik hisobot</T>
              <T sub size={12.5}>Savdo, xarajat, foyda va boshqa ko'rsatkichlar (oxirgi 6 oy)</T>
            </View>
            <Btn title="Hisobotni yuklab olish" icon="download" variant="soft" onPress={monthReport} />
          </View>
        </Card>
        <Card title="So'nggi savdolar" basis={300} right={<Pressable onPress={() => nav.navigate('sales')}><T size={12.5} color={t.primary2}>Hammasi →</T></Pressable>}>
          {ctx.sSales.slice(-4).reverse().map((s) => (
            <ListRow key={s.id} icon="receipt" color={t.green} title={`Chek #${String(s.no).padStart(6, '0')}`} sub={`${fmtDate(s.t)} · ${s.items.length} ta mahsulot`} right={som(s.total)} />
          ))}
        </Card>
      </Grid>
      <PosModal visible={pos} onClose={() => setPos(false)} />
    </Screen>
  );
}

export const monthStart = startOfMonth;
