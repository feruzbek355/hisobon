import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../../theme';
import { Badge, Btn, Card, Grid, Icon, KV, PageHeader, Pager, RankDot, Screen, Sheet, StatCard, T, Table, usePaged } from '../../components/ui';
import { BarChart, DonutLegend, LineChart } from '../../components/charts';
import { buckets, exportCSV, fmt, fmtDate, fmtTime, groupSum, pctChange, printPage, short, som, startOfDay, DAY, WEEKDAYS } from '../../utils';
import { PAY_COLOR, PAY_ICON, PAY_LABEL, storeName, useMetrics } from './metrics';
import { PosModal } from './Pos';
import { Sale } from '../../types';

export function Sales() {
  const t = useTheme();
  const { d, ctx, nav, period, cur, prev } = useMetrics();
  const [pos, setPos] = useState(nav.params.action === 'new');
  const [all, setAll] = useState(false);
  const [view, setView] = useState<Sale | null>(null);
  useEffect(() => nav.clearParams(), []);

  const bs = useMemo(() => buckets(period.from, period.to), [period]);
  const ser = useMemo(() => ctx.series(bs), [ctx, bs]);
  const ps = useMemo(() => ctx.salesIn(period.from, period.to), [ctx, period]);
  const today = startOfDay(Date.now());
  const tod = ctx.summary(today, today + DAY - 1);
  const payG = groupSum(ps, (s) => s.pay, (s) => s.total);
  const top = ctx.topProducts(period.from, period.to, 'sum').slice(0, 5);
  const hours = Array.from({ length: 7 }, (_, i) => 8 + i * 2);
  const hourly = hours.map((h) => ps.filter((s) => { const x = new Date(s.t).getHours(); return x >= h && x < h + 2; }).reduce((a, s) => a + s.total, 0));
  const recent = [...ps].reverse();
  const pg = usePaged(recent, 10);

  const exportRows = () => exportCSV('savdolar', ['Chek', 'Sana', 'Vaqt', "Do'kon", "To'lov", 'Mahsulot soni', 'Summa'],
    recent.map((s) => [s.no, fmtDate(s.t), fmtTime(s.t), storeName(d, s.s), PAY_LABEL[s.pay], s.items.reduce((a, i) => a + i.q, 0), s.total]));

  const cols = [
    { key: 'i', title: '#', width: 44, render: (_: Sale, i: number) => String(i + 1) },
    { key: 'time', title: 'Vaqt', flex: 1, render: (s: Sale) => <View><T size={13} w="600">{fmtTime(s.t)}</T><T size={11} sub>{fmtDate(s.t)}</T></View> },
    { key: 'no', title: 'Chek raqami', flex: 1, render: (s: Sale) => `#${String(s.no).padStart(6, '0')}` },
    ...(nav.storeId === 'all' ? [{ key: 'st', title: "Do'kon", flex: 1.2, render: (s: Sale) => storeName(d, s.s) }] : []),
    { key: 'pay', title: "To'lov turi", flex: 1.1, render: (s: Sale) => <Badge text={PAY_LABEL[s.pay]} color={PAY_COLOR[s.pay]} icon={PAY_ICON[s.pay]} /> },
    { key: 'sum', title: 'Summa', flex: 1.1, render: (s: Sale) => <T w="700" size={13}>{som(s.total)}</T> },
    { key: 'n', title: 'Mahsulot soni', flex: 0.9, align: 'center' as const, render: (s: Sale) => `${s.items.reduce((a, i) => a + i.q, 0)} ta` },
  ];

  return (
    <Screen>
      <PageHeader icon="cart-outline" title="Savdo (Kassa)" subtitle="Do'kon bo'yicha savdo natijalari, tushumlar va tranzaksiyalarni kuzating."
        actions={<>
          <Btn title="Yangi savdo" icon="cart-plus" variant="success" onPress={() => setPos(true)} />
          <Btn title="Excel" icon="download" variant="ghost" onPress={exportRows} />
          <Btn title="PDF" icon="file-pdf-box" variant="ghost" onPress={printPage} />
        </>} />
      <Grid min={210}>
        <StatCard icon="database-outline" color={t.green} label="Jami savdo (tushum)" value={som(cur.revenue)} delta={pctChange(cur.revenue, prev.revenue)} spark={ser.map((s) => s.revenue)} />
        <StatCard icon="shopping-outline" color={t.blue} label="Transaksiyalar soni" value={`${fmt(cur.count)} ta`} delta={pctChange(cur.count, prev.count)} spark={ser.map((s) => s.count)} />
        <StatCard icon="receipt" color={t.primary2} label="O'rtacha chek" value={som(cur.avgCheck)} delta={pctChange(cur.avgCheck, prev.avgCheck)} spark={ser.map((s) => s.avgCheck)} />
        <StatCard icon="chart-bar" color={t.yellow} label="Sotuvlar soni (mahsulot)" value={`${fmt(cur.units)} dona`} delta={pctChange(cur.units, prev.units)} spark={ser.map((s) => s.units)} />
      </Grid>
      <Grid min={280}>
        <Card title="Savdo dinamikasi" basis={480} grow={2}>
          <LineChart labels={bs.map((b) => b.label)} series={[{ name: 'Savdo', data: ser.map((s) => s.revenue), color: t.primary2, area: true }]} />
        </Card>
        <Card title="Bugungi savdo" icon="calendar-today" basis={260}>
          <T sub size={12.5} style={{ marginBottom: 6 }}>{new Date().getDate()}-{['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'][new Date().getMonth()]}, {WEEKDAYS[new Date().getDay()]}</T>
          <KV icon="database-outline" color={t.green} k="Tushum:" v={som(tod.revenue)} />
          <KV icon="receipt" color={t.primary2} k="Transaksiyalar:" v={`${tod.count} ta`} />
          <KV icon="shopping-outline" color={t.blue} k="Sotuvlar:" v={`${tod.units} dona`} />
          <KV icon="trending-up" color={t.yellow} k="Yalpi foyda:" v={som(tod.revenue - tod.cogs)} />
        </Card>
        <Card title="To'lov turlari bo'yicha" basis={300}>
          <DonutLegend size={140} center={short(cur.revenue)} centerSub="so'm" format={som}
            data={(['naqd', 'karta', 'qr', 'hisobdan'] as const).map((k) => ({ label: PAY_LABEL[k], value: payG[k] || 0, color: PAY_COLOR[k] }))} />
        </Card>
      </Grid>
      <Grid min={300}>
        <Card title="So'nggi tranzaksiyalar" basis={560} grow={2.2} right={<Btn small title={all ? 'Qisqartirish' : 'Barcha tranzaksiyalar'} iconRight="arrow-right" variant="ghost" onPress={() => setAll(!all)} />}>
          <Table columns={cols} data={all ? pg.slice : recent.slice(0, 6)} startIndex={all ? pg.offset : 0} rowKey={(s) => s.id} onRowPress={setView} />
          {all && <View style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <T sub size={12.5}>Jami: {fmt(recent.length)} ta tranzaksiya</T><Pager page={pg.page} pages={pg.pages} onChange={pg.setPage} />
          </View>}
        </Card>
        <View style={{ gap: 14 }} {...({ basis: 300 } as any)}>
          <Card title="Eng ko'p sotilgan (summa bo'yicha)" icon="trophy-outline">
            {top.map((x, i) => (
              <View key={x.p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                <RankDot n={i + 1} /><T size={18}>{x.p.icon}</T><T size={13} style={{ flex: 1 }} numberOfLines={1}>{x.p.name}</T><T w="700" size={13}>{som(x.sum)}</T>
              </View>
            ))}
          </Card>
          <Card title="Soatlik savdo" icon="clock-outline">
            <BarChart height={170} labels={hours.map((h) => `${String(h).padStart(2, '0')}:00`)} series={[{ name: 'Savdo', data: hourly, color: t.primary2 }]} />
          </Card>
        </View>
      </Grid>
      <PosModal visible={pos} onClose={() => setPos(false)} />
      <Sheet visible={!!view} onClose={() => setView(null)} title={view ? `Chek #${String(view.no).padStart(6, '0')}` : ''} subtitle={view ? `${fmtDate(view.t)} ${fmtTime(view.t)} · ${storeName(d, view.s)}` : ''} width={440}>
        {view && <>
          {view.items.map((i) => {
            const p = ctx.pmap[i.p];
            return (
              <View key={i.p} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                <T size={20}>{p?.icon}</T><T style={{ flex: 1 }}>{p?.name}</T><T sub>{i.q} x {fmt(i.pr)}</T><T w="700">{fmt(i.q * i.pr)}</T>
              </View>
            );
          })}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: t.border }}>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name={PAY_ICON[view.pay]} size={18} color={PAY_COLOR[view.pay]} /><T>{PAY_LABEL[view.pay]}</T></View>
            <T w="800" size={17}>{som(view.total)}</T>
          </View>
        </>}
      </Sheet>
    </Screen>
  );
}
